import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const sql = getSql(env);
    const [items, movements] = await Promise.all([
      sql`
        SELECT *
        FROM inventory_items
        ORDER BY
          CASE WHEN quantity <= min_threshold THEN 0 ELSE 1 END,
          category ASC,
          name ASC
      `,
      sql`
        SELECT
          m.*,
          i.name AS item_name,
          i.unit AS unit,
          sz.name AS safe_zone_name,
          u.name AS actor_name
        FROM inventory_movements m
        JOIN inventory_items i ON i.id = m.inventory_item_id
        LEFT JOIN safe_zones sz ON sz.id = m.safe_zone_id
        LEFT JOIN users u ON u.id = m.actor_id
        ORDER BY m.created_at DESC
        LIMIT 80
      `,
    ]);

    return json({ items, movements });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load inventory', 500);
  }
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

    if (!name || !unit) {
      return errorJson('กรุณากรอกชื่อรายการสิ่งของและหน่วยนับ', 400);
    }

    const sql = getSql(env);
    const [item] = await sql`
      INSERT INTO inventory_items (name, category, unit, quantity, min_threshold, storage_location)
      VALUES (${name}, ${category}, ${unit}, ${quantity}, ${minThreshold}, ${storageLocation})
      RETURNING *
    `;

    if (quantity > 0) {
      await sql`
        INSERT INTO inventory_movements (
          inventory_item_id, movement_type, quantity, recipient_name, recipient_district, reason, actor_id
        ) VALUES (
          ${item.id}, 'in', ${quantity}, ${storageLocation}, 'เมืองเชียงราย', 'เพิ่มรายการและยอดรับเข้าเริ่มต้น', ${user.id}
        )
      `;
    }

    return json({ item }, 201);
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
    const itemId = Number(body.inventory_item_id);
    const movementType = body.movement_type === 'out' ? 'out' : 'in';
    const quantity = Math.floor(Number(body.quantity || 0));
    const recipientName = body.recipient_name ? String(body.recipient_name).trim() : null;
    const recipientDistrict = body.recipient_district ? String(body.recipient_district).trim() : null;
    const safeZoneId =
      body.safe_zone_id !== undefined && body.safe_zone_id !== null && body.safe_zone_id !== ''
        ? Number(body.safe_zone_id)
        : null;
    const reason = body.reason ? String(body.reason).trim() : null;

    if (!Number.isFinite(itemId) || quantity < 1) {
      return errorJson('กรุณาระบุรายการสิ่งของและจำนวนอย่างน้อย 1', 400);
    }

    const sql = getSql(env);

    let updatedItem;
    if (movementType === 'out') {
      const rows = await sql`
        UPDATE inventory_items
        SET quantity = quantity - ${quantity}, updated_at = NOW()
        WHERE id = ${itemId} AND quantity >= ${quantity}
        RETURNING *
      `;
      if (rows.length === 0) {
        return errorJson('ยอดคงเหลือในคลังไม่เพียงพอสำหรับตัดสต็อก', 400);
      }
      updatedItem = rows[0];
    } else {
      const rows = await sql`
        UPDATE inventory_items
        SET quantity = quantity + ${quantity}, updated_at = NOW()
        WHERE id = ${itemId}
        RETURNING *
      `;
      if (rows.length === 0) {
        return errorJson('ไม่พบรายการสิ่งของในคลัง', 404);
      }
      updatedItem = rows[0];
    }

    const [movement] = await sql`
      INSERT INTO inventory_movements (
        inventory_item_id, movement_type, quantity, recipient_name,
        recipient_district, safe_zone_id, reason, actor_id
      ) VALUES (
        ${itemId},
        ${movementType},
        ${quantity},
        ${recipientName},
        ${recipientDistrict},
        ${Number.isFinite(safeZoneId as number) ? safeZoneId : null},
        ${reason},
        ${user.id}
      )
      RETURNING *
    `;

    return json({ item: updatedItem, movement });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update inventory', 500);
  }
};
