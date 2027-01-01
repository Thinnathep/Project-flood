import { getSql, json, errorJson, maskPhone, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';
import { generateTaggedCode } from '../_lib/security';
import { computeDaysUntilExpiry, computeExpiryState } from '../_lib/shippingRules';
import { writeAuditLog } from '../_lib/audit';
import { withEdgeCache } from '../_lib/cache';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  const isAdmin = user?.role === 'admin';

  const handler = async () => {
    try {
      const sql = getSql(env);
      const [items, lots, movements] = await Promise.all([
        sql`
          SELECT
            i.*,
            (
              SELECT MIN(l.expires_at)
              FROM inventory_lots l
              WHERE l.inventory_item_id = i.id
                AND l.status = 'in_warehouse'
                AND l.remaining_qty > 0
                AND l.expires_at IS NOT NULL
            ) AS earliest_expiry,
            (
              SELECT COUNT(*)::int
              FROM inventory_lots l
              WHERE l.inventory_item_id = i.id
                AND l.status = 'in_warehouse'
                AND l.remaining_qty > 0
            ) AS active_lot_count,
            (
              SELECT COALESCE(SUM(l.remaining_qty), 0)::int
              FROM inventory_lots l
              WHERE l.inventory_item_id = i.id
                AND l.status = 'in_warehouse'
                AND l.remaining_qty > 0
                AND l.expires_at IS NOT NULL
                AND l.expires_at < CURRENT_DATE
            ) AS expired_qty,
            (
              SELECT COALESCE(SUM(l.remaining_qty), 0)::int
              FROM inventory_lots l
              WHERE l.inventory_item_id = i.id
                AND l.status = 'in_warehouse'
                AND l.remaining_qty > 0
                AND l.expires_at IS NOT NULL
                AND l.expires_at >= CURRENT_DATE
                AND l.expires_at <= CURRENT_DATE + INTERVAL '7 days'
            ) AS expiring_soon_qty
          FROM inventory_items i
          ORDER BY
            CASE WHEN i.quantity <= i.min_threshold THEN 0 ELSE 1 END,
            i.category ASC,
            i.name ASC
        `,
        sql`
          SELECT
            l.*,
            i.name AS item_name,
            i.unit AS unit,
            i.category AS category,
            d.tracking_code AS donation_tracking_code,
            d.donor_name AS donor_name,
            d.donor_phone AS donor_phone
          FROM inventory_lots l
          JOIN inventory_items i ON i.id = l.inventory_item_id
          LEFT JOIN donations d ON d.id = l.donation_id
          ORDER BY
            CASE l.status WHEN 'in_warehouse' THEN 1 WHEN 'quarantine' THEN 2 WHEN 'expired' THEN 3 ELSE 4 END,
            l.expires_at ASC NULLS LAST,
            l.created_at DESC
          LIMIT 200
        `,
        sql`
          SELECT
            m.*,
            i.name AS item_name,
            i.unit AS unit,
            sz.name AS safe_zone_name,
            hr.tracking_code AS help_tracking_code,
            d.tracking_code AS donation_tracking_code,
            u.name AS actor_name
          FROM inventory_movements m
          JOIN inventory_items i ON i.id = m.inventory_item_id
          LEFT JOIN safe_zones sz ON sz.id = m.safe_zone_id
          LEFT JOIN help_requests hr ON hr.id = m.help_request_id
          LEFT JOIN donations d ON d.id = m.donation_id
          LEFT JOIN users u ON u.id = m.actor_id
          ORDER BY m.created_at DESC
          LIMIT 100
        `,
      ]);

      const enrichedLots = lots.map((l) => {
        const expStr = l.expires_at ? String(l.expires_at).slice(0, 10) : null;
        return {
          ...l,
          expires_at: expStr,
          days_until_expiry: computeDaysUntilExpiry(expStr),
          expiry_state: computeExpiryState(expStr),
          donor_phone: isAdmin ? l.donor_phone : l.donor_phone ? maskPhone(String(l.donor_phone)) : null,
        };
      });

      const enrichedItems = items.map((it) => {
        const earliest = it.earliest_expiry ? String(it.earliest_expiry).slice(0, 10) : null;
        return {
          ...it,
          earliest_expiry: earliest,
          expiry_state: computeExpiryState(earliest),
        };
      });

      return json({ items: enrichedItems, lots: enrichedLots, movements });
    } catch (err) {
      return errorJson(err instanceof Error ? err.message : 'Failed to load inventory', 500);
    }
  };

  if (isAdmin) return handler();
  return withEdgeCache(request, 15, 45, handler);
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    const category = String(body.category || 'food_water');
    const unit = String(body.unit || 'ชุด').trim();
    const quantity = Math.max(0, Math.floor(Number(body.quantity || 0)));
    const minThreshold = Math.max(0, Math.floor(Number(body.min_threshold ?? 10)));
    const storageLocation = String(body.storage_location || 'คลังกลาง ศาลากลาง จ.เชียงราย').trim();
    const expiresAt = body.expires_at ? String(body.expires_at).slice(0, 10) : null;
    const perishability = String(
      body.perishability ||
        (category === 'medicine' ? 'medicine' : category === 'food_water' ? 'shelf_stable' : 'non_perishable')
    );
    const originScope = String(body.origin_scope || 'chiang_rai');
    const originCountry = originScope === 'international' ? String(body.origin_country || 'ต่างประเทศ') : 'Thailand';

    if (!name || !unit) {
      return errorJson('กรุณากรอกชื่อรายการสิ่งของและหน่วยนับ', 400);
    }

    const sql = getSql(env);
    const [item] = await sql`
      INSERT INTO inventory_items (name, category, unit, quantity, min_threshold, storage_location, is_demo)
      VALUES (${name}, ${category}, ${unit}, ${quantity}, ${minThreshold}, ${storageLocation}, FALSE)
      RETURNING *
    `;

    let lot = null;
    if (quantity > 0) {
      const lotCode = generateTaggedCode('LOT');
      const [createdLot] = await sql`
        INSERT INTO inventory_lots (
          lot_code, inventory_item_id, warehouse_location, origin_scope, origin_country,
          perishability, initial_qty, remaining_qty, expires_at, status, received_by, note, is_demo
        ) VALUES (
          ${lotCode}, ${item.id}, ${storageLocation}, ${originScope}, ${originCountry},
          ${perishability}, ${quantity}, ${quantity}, ${expiresAt}, 'in_warehouse', ${user.id},
          'ยอดรับเข้าเริ่มต้นเมื่อสร้างรายการ', FALSE
        )
        RETURNING *
      `;
      lot = createdLot;

      await sql`
        INSERT INTO inventory_movements (
          inventory_item_id, movement_type, quantity, recipient_name, recipient_district,
          lot_id, lot_code, destination_type, reason, actor_id
        ) VALUES (
          ${item.id}, 'in', ${quantity}, ${storageLocation}, 'เมืองเชียงราย',
          ${createdLot.id}, ${lotCode}, 'warehouse', 'เพิ่มรายการและยอดรับเข้าเริ่มต้น', ${user.id}
        )
      `;
    }

    await writeAuditLog(sql, env, request, {
      actor: user,
      action: 'inventory.item_create',
      entityType: 'inventory_item',
      entityId: Number(item.id),
      trackingRef: lot ? String(lot.lot_code) : null,
      summary: `เพิ่มรายการคลังใหม่: ${name} (${quantity} ${unit}${expiresAt ? `, หมดอายุ ${expiresAt}` : ''})`,
      afterData: { name, category, quantity, unit, lot_code: lot?.lot_code || null, expires_at: expiresAt },
    });

    return json({ item, lot }, 201);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to create inventory item', 500);
  }
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const sql = getSql(env);

    // Special Action: Quarantine / Dispose expired lot
    if (body.action === 'dispose_lot' || body.action === 'quarantine_lot') {
      const lotId = Number(body.lot_id);
      if (!Number.isFinite(lotId)) return errorJson('กรุณาระบุ Lot ที่ต้องการจัดการ', 400);
      const targetStatus = body.action === 'quarantine_lot' ? 'quarantine' : 'expired';
      const reason = String(body.reason || (targetStatus === 'expired' ? 'คัดแยกของหมดอายุออกจากคลังพร้อมจ่าย' : 'กักกันเพื่อตรวจสอบคุณภาพ')).trim();

      const lotRows = await sql`
        SELECT l.*, i.name AS item_name
        FROM inventory_lots l
        JOIN inventory_items i ON i.id = l.inventory_item_id
        WHERE l.id = ${lotId}
        LIMIT 1
      `;
      if (lotRows.length === 0) return errorJson('ไม่พบ Lot นี้ในระบบ', 404);
      const lot = lotRows[0];
      const deductQty = lot.status === 'in_warehouse' ? Number(lot.remaining_qty || 0) : 0;

      const [updatedLot] = await sql`
        UPDATE inventory_lots
        SET status = ${targetStatus}, remaining_qty = 0, note = COALESCE(note, '') || ' | ' || ${reason}, updated_at = NOW()
        WHERE id = ${lotId}
        RETURNING *
      `;

      if (deductQty > 0) {
        await sql`
          UPDATE inventory_items
          SET quantity = GREATEST(0, quantity - ${deductQty}), updated_at = NOW()
          WHERE id = ${Number(lot.inventory_item_id)}
        `;
        const handoverCode = generateTaggedCode('DSP');
        await sql`
          INSERT INTO inventory_movements (
            inventory_item_id, movement_type, quantity, recipient_name, recipient_district,
            lot_id, lot_code, destination_type, handover_code, reason, actor_id
          ) VALUES (
            ${Number(lot.inventory_item_id)}, 'out', ${deductQty}, 'คัดแยก/ทำลายของหมดอายุ',
            'เมืองเชียงราย', ${lotId}, ${String(lot.lot_code)}, 'expired_disposal', ${handoverCode},
            ${reason}, ${user.id}
          )
        `;
      }

      await writeAuditLog(sql, env, request, {
        actor: user,
        action: `inventory.${targetStatus}`,
        entityType: 'inventory_lot',
        entityId: lotId,
        trackingRef: String(lot.lot_code),
        summary: `คัดแยกล็อต ${lot.lot_code} (${lot.item_name}) จำนวน ${deductQty} — ${reason}`,
        beforeData: { status: lot.status, remaining_qty: lot.remaining_qty },
        afterData: { status: targetStatus, remaining_qty: 0 },
      });

      return json({ lot: updatedLot, deducted: deductQty });
    }

    const itemId = Number(body.inventory_item_id);
    const movementType = body.movement_type === 'out' ? 'out' : 'in';
    const quantity = Math.floor(Number(body.quantity || 0));
    const recipientName = body.recipient_name ? String(body.recipient_name).trim() : null;
    const recipientDistrict = body.recipient_district ? String(body.recipient_district).trim() : null;
    const safeZoneId =
      body.safe_zone_id !== undefined && body.safe_zone_id !== null && body.safe_zone_id !== ''
        ? Number(body.safe_zone_id)
        : null;
    const helpRequestId =
      body.help_request_id !== undefined && body.help_request_id !== null && body.help_request_id !== ''
        ? Number(body.help_request_id)
        : null;
    const reason = body.reason ? String(body.reason).trim() : null;

    if (!Number.isFinite(itemId) || quantity < 1) {
      return errorJson('กรุณาระบุรายการสิ่งของและจำนวนอย่างน้อย 1', 400);
    }

    const itemRows = await sql`SELECT * FROM inventory_items WHERE id = ${itemId} LIMIT 1`;
    if (itemRows.length === 0) return errorJson('ไม่พบรายการสิ่งของในคลัง', 404);
    const targetItem = itemRows[0];

    // STOCK IN -> create a new tracked warehouse Lot
    if (movementType === 'in') {
      const expiresAt = body.expires_at ? String(body.expires_at).slice(0, 10) : null;
      if (expiresAt && (computeDaysUntilExpiry(expiresAt) ?? 0) < 0) {
        return errorJson('ไม่สามารถรับเข้าคลังได้ เนื่องจากวันหมดอายุผ่านไปแล้ว', 400);
      }

      const warehouseLocation = String(body.warehouse_location || targetItem.storage_location).trim();
      const originScope = String(body.origin_scope || 'chiang_rai');
      const originCountry = originScope === 'international' ? String(body.origin_country || 'ต่างประเทศ') : 'Thailand';
      const perishability = String(
        body.perishability ||
          (targetItem.category === 'medicine'
            ? 'medicine'
            : targetItem.category === 'food_water'
            ? 'shelf_stable'
            : 'non_perishable')
      );
      const lotCode = generateTaggedCode('LOT');

      const [updatedItem] = await sql`
        UPDATE inventory_items
        SET quantity = quantity + ${quantity}, updated_at = NOW()
        WHERE id = ${itemId}
        RETURNING *
      `;

      const [lot] = await sql`
        INSERT INTO inventory_lots (
          lot_code, inventory_item_id, warehouse_location, origin_scope, origin_country,
          perishability, initial_qty, remaining_qty, expires_at, status, received_by, note, is_demo
        ) VALUES (
          ${lotCode}, ${itemId}, ${warehouseLocation}, ${originScope}, ${originCountry},
          ${perishability}, ${quantity}, ${quantity}, ${expiresAt}, 'in_warehouse', ${user.id},
          ${reason || 'รับเข้าคลังกลาง'}, FALSE
        )
        RETURNING *
      `;

      const [movement] = await sql`
        INSERT INTO inventory_movements (
          inventory_item_id, movement_type, quantity, recipient_name,
          recipient_district, lot_id, lot_code, destination_type, reason, actor_id
        ) VALUES (
          ${itemId}, 'in', ${quantity}, ${recipientName || warehouseLocation},
          ${recipientDistrict || 'เมืองเชียงราย'}, ${lot.id}, ${lotCode}, 'warehouse', ${reason}, ${user.id}
        )
        RETURNING *
      `;

      await writeAuditLog(sql, env, request, {
        actor: user,
        action: 'inventory.lot_in',
        entityType: 'inventory_lot',
        entityId: Number(lot.id),
        trackingRef: lotCode,
        summary: `รับเข้าคลัง ${lotCode}: ${targetItem.name} +${quantity} ${targetItem.unit}${expiresAt ? ` (หมดอายุ ${expiresAt})` : ''}`,
        afterData: { lot_code: lotCode, quantity, expires_at: expiresAt, origin_scope: originScope },
      });

      return json({ item: updatedItem, lot, movement });
    }

    // STOCK OUT -> Strict FEFO (First Expired, First Out) & Never Dispatch Expired Lots
    const specificLotId = body.lot_id ? Number(body.lot_id) : null;
    const candidateLots = specificLotId
      ? await sql`
          SELECT * FROM inventory_lots
          WHERE id = ${specificLotId}
            AND inventory_item_id = ${itemId}
            AND status = 'in_warehouse'
            AND remaining_qty > 0
            AND (expires_at IS NULL OR expires_at >= CURRENT_DATE)
        `
      : await sql`
          SELECT * FROM inventory_lots
          WHERE inventory_item_id = ${itemId}
            AND status = 'in_warehouse'
            AND remaining_qty > 0
            AND (expires_at IS NULL OR expires_at >= CURRENT_DATE)
          ORDER BY expires_at ASC NULLS LAST, created_at ASC
        `;

    const totalUsable = candidateLots.reduce((sum, l) => sum + Number(l.remaining_qty || 0), 0);
    if (totalUsable < quantity) {
      return errorJson(
        `ยอดพร้อมจ่าย (ยังไม่หมดอายุ) มีเพียง ${totalUsable} ${targetItem.unit} ไม่พอตัดจ่าย ${quantity} ${targetItem.unit} — กรุณาตรวจล็อตที่หมดอายุในคลัง`,
        400
      );
    }

    const handoverCode = generateTaggedCode('DSP');
    const destinationType = Number.isFinite(safeZoneId as number)
      ? 'safe_zone'
      : Number.isFinite(helpRequestId as number)
      ? 'help_request'
      : 'district_hub';

    let remainingToDeduct = quantity;
    const usedLots: { lot_code: string; qty: number; expires_at: string | null }[] = [];
    const createdMovements = [];

    for (const lot of candidateLots) {
      if (remainingToDeduct <= 0) break;
      const avail = Number(lot.remaining_qty);
      const take = Math.min(avail, remainingToDeduct);
      const nextRem = avail - take;
      const nextStatus = nextRem === 0 ? 'depleted' : 'in_warehouse';

      await sql`
        UPDATE inventory_lots
        SET remaining_qty = ${nextRem}, status = ${nextStatus}, updated_at = NOW()
        WHERE id = ${Number(lot.id)}
      `;

      const [mv] = await sql`
        INSERT INTO inventory_movements (
          inventory_item_id, movement_type, quantity, recipient_name,
          recipient_district, safe_zone_id, help_request_id, lot_id, lot_code,
          destination_type, handover_code, reason, actor_id
        ) VALUES (
          ${itemId},
          'out',
          ${take},
          ${recipientName},
          ${recipientDistrict},
          ${Number.isFinite(safeZoneId as number) ? safeZoneId : null},
          ${Number.isFinite(helpRequestId as number) ? helpRequestId : null},
          ${Number(lot.id)},
          ${String(lot.lot_code)},
          ${destinationType},
          ${handoverCode},
          ${reason},
          ${user.id}
        )
        RETURNING *
      `;
      createdMovements.push(mv);
      usedLots.push({
        lot_code: String(lot.lot_code),
        qty: take,
        expires_at: lot.expires_at ? String(lot.expires_at).slice(0, 10) : null,
      });
      remainingToDeduct -= take;
    }

    const [updatedItem] = await sql`
      UPDATE inventory_items
      SET quantity = GREATEST(0, quantity - ${quantity}), updated_at = NOW()
      WHERE id = ${itemId}
      RETURNING *
    `;

    await writeAuditLog(sql, env, request, {
      actor: user,
      action: 'inventory.lot_dispatch_fefo',
      entityType: 'inventory_movement',
      entityId: createdMovements[0] ? Number(createdMovements[0].id) : null,
      trackingRef: handoverCode,
      summary: `จ่ายของแบบ FEFO (${handoverCode}): ${targetItem.name} -${quantity} ${targetItem.unit} -> ${recipientName || 'พื้นที่'} อ.${recipientDistrict || '-'} (จาก ${usedLots.map((u) => `${u.lot_code}:${u.qty}`).join(', ')})`,
      afterData: {
        handover_code: handoverCode,
        item_name: targetItem.name,
        quantity,
        recipient_name: recipientName,
        recipient_district: recipientDistrict,
        safe_zone_id: safeZoneId,
        help_request_id: helpRequestId,
        lots_used: usedLots,
      },
    });

    return json({
      item: updatedItem,
      handover_code: handoverCode,
      lots_used: usedLots,
      movement: createdMovements[0] || null,
    });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update inventory', 500);
  }
};
