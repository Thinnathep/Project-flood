import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';
import { hashIp } from '../_lib/security';
import { assessSubmissionRisk } from '../_lib/antifraud';
import { writeAuditLog } from '../_lib/audit';
import { withEdgeCache } from '../_lib/cache';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);

  const handler = async () => {
    try {
      const sql = getSql(env);
      const [stats] = await sql`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status IN ('approved', 'deployed'))::int AS active,
          COUNT(*) FILTER (WHERE status = 'deployed')::int AS deployed,
          COUNT(*) FILTER (WHERE has_boat = TRUE AND status IN ('approved', 'deployed'))::int AS boats,
          COUNT(*) FILTER (WHERE has_vehicle = TRUE AND status IN ('approved', 'deployed'))::int AS vehicles
        FROM volunteers
      `;

      const byDistrict = await sql`
        SELECT district, COUNT(*)::int AS count
        FROM volunteers
        WHERE status IN ('approved', 'deployed', 'pending')
        GROUP BY district
        ORDER BY count DESC, district ASC
      `;

      if (user?.role === 'admin') {
        const volunteers = await sql`
          SELECT *
          FROM volunteers
          ORDER BY
            CASE status WHEN 'pending' THEN 1 WHEN 'deployed' THEN 2 WHEN 'approved' THEN 3 ELSE 4 END,
            created_at DESC
          LIMIT 250
        `;
        return json({ summary: { ...stats, byDistrict }, volunteers });
      }

      return json({ summary: { ...stats, byDistrict } });
    } catch (err) {
      return errorJson(err instanceof Error ? err.message : 'Failed to load volunteers', 500);
    }
  };

  if (user?.role === 'admin') return handler();
  return withEdgeCache(request, 25, 60, handler);
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await getSessionUser(request, env);
    const body = (await request.json()) as Record<string, unknown>;

    const fullName = String(body.full_name || user?.name || '').trim();
    const phone = String(body.phone || '').trim();
    const email = body.email ? String(body.email).trim() : user?.email || null;
    const district = String(body.district || '').trim();
    const skills = String(body.skills || '').trim();
    const availability = String(body.availability || '').trim();
    const hasBoat = Boolean(body.has_boat);
    const hasVehicle = Boolean(body.has_vehicle);
    const note = body.note ? String(body.note).trim() : null;

    if (!fullName || !phone || !district || !skills || !availability) {
      return errorJson('กรุณากรอกชื่อ เบอร์โทร อำเภอ ทักษะ และช่วงเวลาที่สะดวกให้ครบถ้วน', 400);
    }

    const sql = getSql(env);
    const ipHash = await hashIp(request, env);

    // Block exact duplicate phone registration within 24h to prevent spam
    const dupPhone = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM volunteers
      WHERE phone = ${phone} AND created_at >= NOW() - INTERVAL '24 hours'
    `;
    if (Number(dupPhone[0]?.cnt || 0) > 0) {
      return errorJson('เบอร์โทรศัพท์นี้ลงทะเบียนอาสาสมัครไว้แล้วใน 24 ชั่วโมงที่ผ่านมา', 409);
    }

    const dupIp = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM volunteers
      WHERE ip_hash = ${ipHash} AND created_at >= NOW() - INTERVAL '15 minutes'
    `;

    const risk = assessSubmissionRisk({
      body,
      phone,
      textToScan: `${fullName} ${skills} ${note || ''}`,
      isAuthenticated: Boolean(user),
      recentDuplicateCount: Number(dupIp[0]?.cnt || 0),
    });

    if (risk.blocked) {
      return errorJson(risk.blockReason || 'ไม่สามารถลงทะเบียนได้', 400);
    }

    const [created] = await sql`
      INSERT INTO volunteers (
        user_id, full_name, phone, email, district, skills, availability,
        has_boat, has_vehicle, note, risk_score, risk_flags, ip_hash, is_demo
      ) VALUES (
        ${user ? user.id : null},
        ${fullName},
        ${phone},
        ${email},
        ${district},
        ${skills},
        ${availability},
        ${hasBoat},
        ${hasVehicle},
        ${note},
        ${risk.riskScore},
        ${JSON.stringify(risk.riskFlags)}::jsonb,
        ${ipHash},
        FALSE
      )
      RETURNING *
    `;

    await writeAuditLog(sql, env, request, {
      actor: user,
      actorNameOverride: fullName,
      action: 'volunteer.register',
      entityType: 'volunteer',
      entityId: Number(created.id),
      summary: `สมัครอาสาสมัคร: ${fullName} อ.${district} (${skills.slice(0, 60)})`,
      afterData: { district, has_boat: hasBoat, has_vehicle: hasVehicle, risk_score: risk.riskScore },
    });

    return json({ volunteer: created }, 201);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to register volunteer', 500);
  }
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isFinite(id)) return errorJson('Invalid volunteer id', 400);

    const status = body.status ? String(body.status) : null;
    const note = body.note !== undefined ? String(body.note || '').trim() : null;
    const validStatuses = ['pending', 'approved', 'deployed', 'inactive'];
    if (status && !validStatuses.includes(status)) {
      return errorJson('สถานะอาสาสมัครไม่ถูกต้อง', 400);
    }

    const sql = getSql(env);
    const existing = await sql`SELECT full_name, status FROM volunteers WHERE id = ${id} LIMIT 1`;
    if (existing.length === 0) return errorJson('ไม่พบข้อมูลอาสาสมัคร', 404);

    const [updated] = await sql`
      UPDATE volunteers
      SET
        status = COALESCE(${status}, status),
        note = COALESCE(${note}, note),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    await writeAuditLog(sql, env, request, {
      actor: user,
      action: 'volunteer.status_change',
      entityType: 'volunteer',
      entityId: id,
      summary: `ปรับสถานะอาสา ${existing[0].full_name}: ${existing[0].status} -> ${updated.status}`,
      beforeData: { status: existing[0].status },
      afterData: { status: updated.status },
    });

    return json({ volunteer: updated });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update volunteer', 500);
  }
};
