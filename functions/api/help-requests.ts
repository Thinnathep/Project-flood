import {
  getSql,
  json,
  errorJson,
  maskPhone,
  generateTrackingCode,
  type Env,
} from '../_lib/db';
import { getSessionUser } from '../_lib/auth';
import { hashIp } from '../_lib/security';
import { assessSubmissionRisk } from '../_lib/antifraud';
import { writeAuditLog } from '../_lib/audit';

const VALID_TRIGGER_SOURCES = new Set([
  'manual_form',
  'rapid_tap_sos',
  'volume_key_sos',
  'shake_sos',
  'offline_sync',
]);

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const url = new URL(request.url);
    const trackingCode = (url.searchParams.get('tracking_code') || '').trim().toUpperCase();
    const mine = url.searchParams.get('mine') === '1';
    const status = url.searchParams.get('status') || '';
    const sql = getSql(env);
    const user = await getSessionUser(request, env);
    const isAdmin = user?.role === 'admin';

    if (trackingCode) {
      const rows = await sql`
        SELECT id, tracking_code, reporter_name, reporter_phone, emergency_type,
               urgency_level, people_count, district, subdistrict, location_text,
               latitude, longitude, description, image_url, status, response_note,
               gps_accuracy, battery_level, network_type, device_info,
               trigger_source, offline_captured_at, consent_given,
               risk_score, risk_flags, is_demo,
               created_at, updated_at
        FROM help_requests
        WHERE UPPER(tracking_code) = ${trackingCode}
        LIMIT 1
      `;
      if (rows.length === 0) return errorJson('ไม่พบรหัสติดตามนี้ในระบบ', 404);
      const item = rows[0];
      return json({
        request: {
          ...item,
          reporter_phone: isAdmin ? item.reporter_phone : maskPhone(String(item.reporter_phone)),
          device_info: isAdmin ? item.device_info : null,
          risk_score: isAdmin ? item.risk_score : undefined,
          risk_flags: isAdmin ? item.risk_flags : undefined,
        },
      });
    }

    if (mine) {
      if (!user) return errorJson('กรุณาเข้าสู่ระบบเพื่อดูประวัติของคุณ', 401);
      const rows = await sql`
        SELECT * FROM help_requests
        WHERE user_id = ${user.id}
        ORDER BY created_at DESC
      `;
      return json({ requests: rows });
    }

    const rows = await sql`
      SELECT id, tracking_code, reporter_name, reporter_phone, emergency_type,
             urgency_level, people_count, district, subdistrict, location_text,
             latitude, longitude, description, image_url, status, response_note,
             gps_accuracy, battery_level, network_type, device_info,
             trigger_source, offline_captured_at, consent_given,
             risk_score, risk_flags, is_demo,
             created_at, updated_at
      FROM help_requests
      WHERE (${status} = '' OR status = ${status})
        AND (${isAdmin} = TRUE OR status <> 'canceled')
      ORDER BY
        CASE status WHEN 'pending' THEN 1 WHEN 'verified' THEN 2 WHEN 'in_progress' THEN 3 ELSE 4 END,
        urgency_level DESC,
        created_at DESC
      LIMIT 120
    `;

    const sanitized = rows.map((row) => ({
      ...row,
      reporter_phone: isAdmin ? row.reporter_phone : maskPhone(String(row.reporter_phone)),
      device_info: isAdmin ? row.device_info : null,
      risk_score: isAdmin ? Number(row.risk_score || 0) : undefined,
      risk_flags: isAdmin ? row.risk_flags || [] : undefined,
    }));
    return json({ requests: sanitized });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load help requests', 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await getSessionUser(request, env);
    const body = (await request.json()) as Record<string, unknown>;

    const rawTrigger = String(body.trigger_source || 'manual_form').trim();
    const triggerSource = VALID_TRIGGER_SOURCES.has(rawTrigger) ? rawTrigger : 'manual_form';
    const isRapidSos = triggerSource !== 'manual_form';

    const lat = body.latitude !== '' && body.latitude !== undefined && body.latitude !== null ? Number(body.latitude) : null;
    const lng = body.longitude !== '' && body.longitude !== undefined && body.longitude !== null ? Number(body.longitude) : null;
    const hasValidGps = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);

    const reporterName =
      String(body.reporter_name || '').trim() ||
      (isRapidSos ? user?.name || 'ผู้ประสบภัย (SOS ฉุกเฉิน)' : '');
    const reporterPhone =
      String(body.reporter_phone || '').trim() ||
      (isRapidSos ? 'ไม่ได้ระบุเบอร์ (SOS ด่วน)' : '');
    const district =
      String(body.district || '').trim() ||
      (isRapidSos ? 'เมืองเชียงราย' : '');
    const locationText =
      String(body.location_text || '').trim() ||
      (isRapidSos && hasValidGps
        ? `พิกัด GPS ฉุกเฉิน (${lat!.toFixed(5)}, ${lng!.toFixed(5)})`
        : isRapidSos
        ? 'สัญญาณ SOS ด่วน (รอตรวจสอบพิกัด)'
        : '');
    const description =
      String(body.description || '').trim() ||
      (isRapidSos
        ? `ส่งสัญญาณขอความช่วยเหลือฉุกเฉินอัตโนมัติ (${triggerSource})`
        : '');

    if (!reporterName || !reporterPhone || !district || !locationText || !description) {
      return errorJson('กรุณากรอกชื่อผู้แจ้ง เบอร์ติดต่อ อำเภอ จุดสังเกต และรายละเอียดให้ครบถ้วน', 400);
    }

    const urgency = Math.min(5, Math.max(1, Number(body.urgency_level || (isRapidSos ? 5 : 3))));
    const peopleCount = Math.min(500, Math.max(1, Number(body.people_count || 1)));
    const imageUrl = body.image_url ? String(body.image_url).trim() : null;
    if (imageUrl && imageUrl.length > 350_000) {
      return errorJson('รูปภาพมีขนาดใหญ่เกินกำหนด กรุณาเลือกรูปที่เล็กลง', 400);
    }

    const sql = getSql(env);
    const ipHash = await hashIp(request, env);

    // Check recent duplicates in last 15 minutes by IP hash or phone
    const dupRows = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM help_requests
      WHERE created_at >= NOW() - INTERVAL '15 minutes'
        AND (ip_hash = ${ipHash} OR (reporter_phone = ${reporterPhone} AND reporter_phone NOT LIKE '%SOS%'))
    `;
    const recentDupCount = Number(dupRows[0]?.cnt || 0);

    const risk = assessSubmissionRisk({
      body,
      phone: reporterPhone,
      textToScan: `${reporterName} ${locationText} ${description}`,
      latitude: hasValidGps ? lat : null,
      longitude: hasValidGps ? lng : null,
      isAuthenticated: Boolean(user),
      isRapidSos,
      recentDuplicateCount: recentDupCount,
    });

    if (risk.blocked) {
      await writeAuditLog(sql, env, request, {
        actor: user,
        actorNameOverride: reporterName,
        action: 'security.bot_blocked',
        entityType: 'help_request',
        summary: `บล็อกคำร้อง SOS อัตโนมัติ (${risk.riskFlags.join(', ')})`,
      });
      return errorJson(risk.blockReason || 'ไม่สามารถส่งคำร้องได้', 400);
    }

    const gpsAccRaw = body.gps_accuracy !== undefined && body.gps_accuracy !== null && body.gps_accuracy !== '' ? Number(body.gps_accuracy) : null;
    const batteryRaw = body.battery_level !== undefined && body.battery_level !== null && body.battery_level !== '' ? Math.round(Number(body.battery_level)) : null;
    const networkType = body.network_type ? String(body.network_type).slice(0, 40) : null;
    const deviceInfo = body.device_info ? String(body.device_info).slice(0, 300) : null;
    const offlineCapturedAt = body.offline_captured_at ? String(body.offline_captured_at) : null;
    const consentGiven = Boolean(body.consent_given);

    const trackingCode = generateTrackingCode();

    const [created] = await sql`
      INSERT INTO help_requests (
        tracking_code, user_id, reporter_name, reporter_phone, emergency_type,
        urgency_level, people_count, district, subdistrict, location_text,
        latitude, longitude, description, image_url, status,
        gps_accuracy, battery_level, network_type, device_info,
        trigger_source, offline_captured_at, consent_given,
        risk_score, risk_flags, ip_hash, is_demo
      ) VALUES (
        ${trackingCode},
        ${user ? user.id : null},
        ${reporterName},
        ${reporterPhone},
        ${String(body.emergency_type || (isRapidSos ? 'evacuation' : 'flood'))},
        ${urgency},
        ${peopleCount},
        ${district},
        ${body.subdistrict ? String(body.subdistrict) : null},
        ${locationText},
        ${hasValidGps ? lat : null},
        ${hasValidGps ? lng : null},
        ${description},
        ${imageUrl},
        'pending',
        ${gpsAccRaw !== null && Number.isFinite(gpsAccRaw) ? gpsAccRaw : null},
        ${batteryRaw !== null && Number.isFinite(batteryRaw) ? Math.min(100, Math.max(0, batteryRaw)) : null},
        ${networkType},
        ${deviceInfo},
        ${triggerSource},
        ${offlineCapturedAt},
        ${consentGiven},
        ${risk.riskScore},
        ${JSON.stringify(risk.riskFlags)}::jsonb,
        ${ipHash},
        FALSE
      )
      RETURNING *
    `;

    await writeAuditLog(sql, env, request, {
      actor: user,
      actorNameOverride: reporterName,
      action: 'help.create',
      entityType: 'help_request',
      entityId: Number(created.id),
      trackingRef: trackingCode,
      summary: `แจ้งขอความช่วยเหลือ ${trackingCode} อ.${district} (${peopleCount} คน, ด่วน ${urgency}/5${risk.riskScore >= 30 ? `, Risk ${risk.riskScore}` : ''})`,
      afterData: {
        tracking_code: trackingCode,
        district,
        urgency_level: urgency,
        trigger_source: triggerSource,
        risk_score: risk.riskScore,
        risk_flags: risk.riskFlags,
      },
    });

    return json({ request: created }, 201);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to create help request', 500);
  }
};
