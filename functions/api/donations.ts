import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';
import { generateTaggedCode, hashIp } from '../_lib/security';
import { assessSubmissionRisk } from '../_lib/antifraud';
import {
  DEFAULT_TRANSIT_DAYS,
  toIsoDate,
  validateDonationShippingAndExpiry,
  type OriginScope,
  type PerishabilityType,
} from '../_lib/shippingRules';
import { writeAuditLog } from '../_lib/audit';

const VALID_PERISHABILITY = new Set<PerishabilityType>([
  'fresh_cooked',
  'perishable_short',
  'shelf_stable',
  'medicine',
  'non_perishable',
]);

const VALID_ORIGINS = new Set<OriginScope>(['chiang_rai', 'domestic_th', 'international']);

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user) return errorJson('กรุณาเข้าสู่ระบบเพื่อดูรายการบริจาค', 401);

  try {
    const url = new URL(request.url);
    const mine = url.searchParams.get('mine') === '1';
    const sql = getSql(env);

    if (user.role === 'admin' && !mine) {
      const rows = await sql`
        SELECT
          d.*,
          dr.title AS request_title,
          (SELECT l.lot_code FROM inventory_lots l WHERE l.donation_id = d.id ORDER BY l.created_at DESC LIMIT 1) AS lot_code
        FROM donations d
        LEFT JOIN donation_requests dr ON dr.id = d.donation_request_id
        ORDER BY
          CASE d.status WHEN 'pledged' THEN 1 WHEN 'in_transit' THEN 2 WHEN 'received' THEN 3 ELSE 4 END,
          d.created_at DESC
        LIMIT 150
      `;
      return json({
        donations: rows.map((r) => ({ ...r, expires_at: toIsoDate(r.expires_at) })),
      });
    }

    const rows = await sql`
      SELECT
        d.*,
        dr.title AS request_title,
        (SELECT l.lot_code FROM inventory_lots l WHERE l.donation_id = d.id ORDER BY l.created_at DESC LIMIT 1) AS lot_code
      FROM donations d
      LEFT JOIN donation_requests dr ON dr.id = d.donation_request_id
      WHERE d.user_id = ${user.id}
      ORDER BY d.created_at DESC
    `;
    return json({
      donations: rows.map((r) => ({ ...r, expires_at: toIsoDate(r.expires_at) })),
    });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load donations', 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await getSessionUser(request, env);
    const body = (await request.json()) as Record<string, unknown>;
    const donorName = String(body.donor_name || '').trim();
    const donorPhone = String(body.donor_phone || '').trim();
    const itemsSummary = String(body.items_summary || '').trim();
    const quantity = Math.max(1, Math.floor(Number(body.quantity || 1)));

    if (!donorName || !donorPhone || !itemsSummary) {
      return errorJson('กรุณากรอกชื่อผู้บริจาค เบอร์ติดต่อ และรายการสิ่งของให้ครบถ้วน', 400);
    }

    const rawPerish = String(body.perishability || 'shelf_stable') as PerishabilityType;
    const perishability: PerishabilityType = VALID_PERISHABILITY.has(rawPerish)
      ? rawPerish
      : 'shelf_stable';

    const rawOrigin = String(body.origin_scope || 'chiang_rai') as OriginScope;
    const originScope: OriginScope = VALID_ORIGINS.has(rawOrigin) ? rawOrigin : 'chiang_rai';
    const originCountry =
      originScope === 'international'
        ? String(body.origin_country || 'ต่างประเทศ').trim().slice(0, 64)
        : 'Thailand';

    const estimatedTransitDays = Math.max(
      1,
      Math.min(60, Math.round(Number(body.estimated_transit_days || DEFAULT_TRANSIT_DAYS[originScope])))
    );
    const expiresAt = body.expires_at ? String(body.expires_at).slice(0, 10) : null;
    const itemCategory = String(body.item_category || 'food_water');
    const warehouseHub = String(body.warehouse_hub || 'คลังกลาง ศาลากลาง จ.เชียงราย').trim();

    // Enforce domestic/international shipping + expiry date safety rules
    const shippingCheck = validateDonationShippingAndExpiry({
      perishability,
      originScope,
      estimatedTransitDays,
      expiresAt,
    });
    if (!shippingCheck.allowed) {
      return errorJson(shippingCheck.message, 400);
    }

    const sql = getSql(env);
    const ipHash = await hashIp(request, env);

    const dupRows = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM donations
      WHERE created_at >= NOW() - INTERVAL '15 minutes'
        AND (ip_hash = ${ipHash} OR donor_phone = ${donorPhone})
    `;

    const risk = assessSubmissionRisk({
      body,
      phone: donorPhone,
      textToScan: `${donorName} ${itemsSummary} ${body.note || ''}`,
      quantity,
      isAuthenticated: Boolean(user),
      recentDuplicateCount: Number(dupRows[0]?.cnt || 0),
    });

    if (risk.blocked) {
      return errorJson(risk.blockReason || 'ไม่สามารถบันทึกรายการบริจาคได้', 400);
    }

    const reqId = body.donation_request_id ? Number(body.donation_request_id) : null;
    const trackingCode = generateTaggedCode('DON');

    const [created] = await sql`
      INSERT INTO donations (
        tracking_code, donation_request_id, user_id, donor_name, donor_phone,
        items_summary, item_category, perishability, origin_scope, origin_country,
        estimated_transit_days, expires_at, warehouse_hub,
        quantity, delivery_method, status, note,
        risk_score, risk_flags, ip_hash, is_demo
      ) VALUES (
        ${trackingCode},
        ${Number.isFinite(reqId) ? reqId : null},
        ${user ? user.id : null},
        ${donorName},
        ${donorPhone},
        ${itemsSummary},
        ${itemCategory},
        ${perishability},
        ${originScope},
        ${originCountry},
        ${estimatedTransitDays},
        ${expiresAt},
        ${warehouseHub},
        ${quantity},
        ${String(body.delivery_method || 'dropoff')},
        'pledged',
        ${body.note ? String(body.note) : null},
        ${risk.riskScore},
        ${JSON.stringify(risk.riskFlags)}::jsonb,
        ${ipHash},
        FALSE
      )
      RETURNING *
    `;

    await writeAuditLog(sql, env, request, {
      actor: user,
      actorNameOverride: donorName,
      action: 'donation.pledge',
      entityType: 'donation',
      entityId: Number(created.id),
      trackingRef: trackingCode,
      summary: `แจ้งบริจาค ${trackingCode}: ${itemsSummary} ×${quantity} (${originScope}/${originCountry}${expiresAt ? `, หมดอายุ ${expiresAt}` : ''})`,
      afterData: {
        tracking_code: trackingCode,
        quantity,
        origin_scope: originScope,
        origin_country: originCountry,
        expires_at: expiresAt,
        risk_score: risk.riskScore,
      },
    });

    return json({ donation: created, shippingCheck }, 201);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to submit donation', 500);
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
    const newStatus = String(body.status || '');
    const validStatuses = ['pledged', 'in_transit', 'received', 'canceled'];
    if (!Number.isFinite(id) || !validStatuses.includes(newStatus)) {
      return errorJson('ข้อมูลอัปเดตสถานะบริจาคไม่ถูกต้อง', 400);
    }

    const sql = getSql(env);
    const existingRows = await sql`SELECT * FROM donations WHERE id = ${id} LIMIT 1`;
    if (existingRows.length === 0) return errorJson('ไม่พบรายการบริจาค', 404);
    const existing = existingRows[0];

    const warehouseLocation = String(
      body.warehouse_location || existing.warehouse_hub || 'คลังกลาง ศาลากลาง จ.เชียงราย'
    ).trim();
    const overrideExpiresAt =
      body.expires_at !== undefined
        ? toIsoDate(body.expires_at)
        : toIsoDate(existing.expires_at);

    const [updated] = await sql`
      UPDATE donations
      SET
        status = ${newStatus},
        warehouse_hub = ${warehouseLocation},
        expires_at = ${overrideExpiresAt},
        verified_by = CASE WHEN ${newStatus} = 'received' THEN ${user.id} ELSE verified_by END,
        verified_at = CASE WHEN ${newStatus} = 'received' THEN NOW() ELSE verified_at END,
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    let createdLot = null;

    // Escrow Intake: ONLY when admin verifies receipt into central warehouse
    if (existing.status !== 'received' && newStatus === 'received') {
      const qty = Math.max(1, Number(existing.quantity || 1));

      if (existing.donation_request_id) {
        await sql`
          UPDATE donation_requests
          SET
            received_qty = received_qty + ${qty},
            status = CASE
              WHEN received_qty + ${qty} >= target_qty THEN 'fulfilled'
              ELSE status
            END,
            updated_at = NOW()
          WHERE id = ${Number(existing.donation_request_id)}
        `;
      }

      // Auto-create / link inventory item & tracked Lot in warehouse escrow
      const shouldCreateLot = body.create_lot !== false;
      if (shouldCreateLot) {
        let invItemId = body.inventory_item_id ? Number(body.inventory_item_id) : null;
        if (!invItemId || !Number.isFinite(invItemId)) {
          const matched = await sql`
            SELECT id FROM inventory_items
            WHERE LOWER(name) = LOWER(${String(existing.items_summary)})
            LIMIT 1
          `;
          if (matched.length > 0) {
            invItemId = Number(matched[0].id);
          } else {
            const [newItem] = await sql`
              INSERT INTO inventory_items (name, category, unit, quantity, min_threshold, storage_location, is_demo)
              VALUES (
                ${String(existing.items_summary)},
                ${String(existing.item_category || 'food_water')},
                'ชุด/ชิ้น',
                0,
                10,
                ${warehouseLocation},
                FALSE
              )
              RETURNING id
            `;
            invItemId = Number(newItem.id);
          }
        }

        const lotCode = generateTaggedCode('LOT');
        const [lot] = await sql`
          INSERT INTO inventory_lots (
            lot_code, inventory_item_id, donation_id, warehouse_location,
            origin_scope, origin_country, perishability,
            initial_qty, remaining_qty, expires_at, status, received_by, note, is_demo
          ) VALUES (
            ${lotCode},
            ${invItemId},
            ${id},
            ${warehouseLocation},
            ${String(existing.origin_scope || 'chiang_rai')},
            ${String(existing.origin_country || 'Thailand')},
            ${String(existing.perishability || 'shelf_stable')},
            ${qty},
            ${qty},
            ${overrideExpiresAt},
            'in_warehouse',
            ${user.id},
            ${`รับเข้าคลังตัวกลางจาก ${existing.tracking_code || `DON-${id}`} (${existing.donor_name})`},
            FALSE
          )
          RETURNING *
        `;
        createdLot = lot;

        await sql`
          UPDATE inventory_items
          SET quantity = quantity + ${qty}, updated_at = NOW()
          WHERE id = ${invItemId}
        `;

        await sql`
          INSERT INTO inventory_movements (
            inventory_item_id, movement_type, quantity, recipient_name,
            recipient_district, donation_id, lot_id, lot_code, destination_type, reason, actor_id
          ) VALUES (
            ${invItemId},
            'in',
            ${qty},
            ${warehouseLocation},
            'เมืองเชียงราย',
            ${id},
            ${Number(lot.id)},
            ${lotCode},
            'warehouse',
            ${`รับบริจาคเข้าคลังตัวกลาง (${existing.tracking_code || `DON-${id}`})`},
            ${user.id}
          )
        `;
      }
    }

    await writeAuditLog(sql, env, request, {
      actor: user,
      action:
        newStatus === 'received'
          ? 'donation.receive_to_warehouse'
          : newStatus === 'canceled'
          ? 'donation.cancel_or_reject'
          : 'donation.status_change',
      entityType: 'donation',
      entityId: id,
      trackingRef: String(existing.tracking_code || `DON-${id}`),
      summary: `อัปเดตบริจาค ${existing.tracking_code || `#${id}`}: ${existing.status} -> ${newStatus}${createdLot ? ` (สร้างล็อต ${createdLot.lot_code})` : ''}`,
      beforeData: { status: existing.status },
      afterData: {
        status: newStatus,
        warehouse_hub: warehouseLocation,
        lot_code: createdLot ? createdLot.lot_code : null,
      },
    });

    return json({ donation: updated, lot: createdLot });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update donation', 500);
  }
};
