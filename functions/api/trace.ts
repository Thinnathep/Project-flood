import { getSql, json, errorJson, maskPhone, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';
import { computeDaysUntilExpiry, computeExpiryState } from '../_lib/shippingRules';

/**
 * 2-Tier Public & Admin Traceability Endpoint
 * Supports:
 * - DON-* (Donation -> Warehouse Lot -> Dispatches to Hubs/Safe Zones)
 * - LOT-* (Warehouse Lot -> Origin/Expiry -> All Dispatches)
 * - DSP-* (Dispatch Handover Receipt -> Source Lot -> Destination)
 * - CR-*  (Emergency Help Request -> Status Timeline -> Dispatched Relief Supplies)
 */
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const url = new URL(request.url);
    const code = (url.searchParams.get('code') || '').trim().toUpperCase();
    if (!code || code.length < 4) {
      return errorJson('กรุณากรอกรหัสติดตาม เช่น CR-..., DON-..., LOT-... หรือ DSP-...', 400);
    }

    const sql = getSql(env);
    const user = await getSessionUser(request, env);
    const isAdmin = user?.role === 'admin';

    // 1. Help Request (CR-*)
    if (code.startsWith('CR-')) {
      const rows = await sql`
        SELECT id, tracking_code, reporter_name, reporter_phone, emergency_type,
               urgency_level, people_count, district, subdistrict, location_text,
               description, status, response_note, trigger_source, is_demo, created_at, updated_at
        FROM help_requests
        WHERE UPPER(tracking_code) = ${code}
        LIMIT 1
      `;
      if (rows.length === 0) return errorJson('ไม่พบรหัสเคสขอความช่วยเหลือนี้', 404);
      const hr = rows[0];

      const [logs, supplies] = await Promise.all([
        sql`
          SELECT rl.old_status, rl.new_status, rl.note, rl.created_at, u.name AS actor_name
          FROM request_logs rl
          LEFT JOIN users u ON u.id = rl.actor_id
          WHERE rl.entity_type = 'help_request' AND rl.entity_id = ${Number(hr.id)}
          ORDER BY rl.created_at ASC
        `,
        sql`
          SELECT m.handover_code, m.lot_code, m.quantity, m.recipient_district, m.reason, m.created_at,
                 i.name AS item_name, i.unit AS unit
          FROM inventory_movements m
          JOIN inventory_items i ON i.id = m.inventory_item_id
          WHERE m.help_request_id = ${Number(hr.id)}
          ORDER BY m.created_at ASC
        `,
      ]);

      return json({
        kind: 'help_request',
        code: hr.tracking_code,
        record: {
          ...hr,
          reporter_phone: isAdmin ? hr.reporter_phone : maskPhone(String(hr.reporter_phone)),
        },
        timeline: [
          {
            step: 'received_request',
            title: 'รับแจ้งเหตุเข้าสู่ระบบ',
            detail: `อ.${hr.district} • ${hr.location_text} (${hr.people_count} คน)`,
            at: hr.created_at,
          },
          ...logs.map((l) => ({
            step: `status_${l.new_status}`,
            title: `อัปเดตสถานะเป็น ${l.new_status}`,
            detail: l.note || (l.actor_name ? `โดยเจ้าหน้าที่ ${l.actor_name}` : 'อัปเดตโดยศูนย์บัญชาการ'),
            at: l.created_at,
          })),
          ...supplies.map((s) => ({
            step: 'supply_dispatched',
            title: `จัดส่งสิ่งของบรรเทาทุกข์: ${s.item_name} ×${s.quantity} ${s.unit}`,
            detail: `ใบจ่าย ${s.handover_code || '-'} • ล็อต ${s.lot_code || '-'}`,
            at: s.created_at,
          })),
        ],
      });
    }

    // 2. Donation (DON-*)
    if (code.startsWith('DON-')) {
      const rows = await sql`
        SELECT d.*, dr.title AS request_title, dr.location_name AS request_location
        FROM donations d
        LEFT JOIN donation_requests dr ON dr.id = d.donation_request_id
        WHERE UPPER(d.tracking_code) = ${code}
        LIMIT 1
      `;
      if (rows.length === 0) return errorJson('ไม่พบรหัสการบริจาคนี้ในระบบ', 404);
      const don = rows[0];

      const lots = await sql`
        SELECT l.*, i.name AS item_name, i.unit AS unit
        FROM inventory_lots l
        JOIN inventory_items i ON i.id = l.inventory_item_id
        WHERE l.donation_id = ${Number(don.id)}
        ORDER BY l.created_at ASC
      `;

      const lotIds = lots.map((l) => Number(l.id));
      const dispatches =
        lotIds.length > 0
          ? await sql`
              SELECT m.handover_code, m.lot_code, m.quantity, m.recipient_name, m.recipient_district,
                     m.destination_type, m.reason, m.created_at,
                     sz.name AS safe_zone_name, hr.tracking_code AS help_tracking_code,
                     i.name AS item_name, i.unit AS unit
              FROM inventory_movements m
              JOIN inventory_items i ON i.id = m.inventory_item_id
              LEFT JOIN safe_zones sz ON sz.id = m.safe_zone_id
              LEFT JOIN help_requests hr ON hr.id = m.help_request_id
              WHERE m.movement_type = 'out' AND m.lot_id = ANY(${lotIds})
              ORDER BY m.created_at ASC
            `
          : [];

      const timeline = [
        {
          step: 'pledged',
          title: `แจ้งความประสงค์บริจาค: ${don.items_summary} ×${don.quantity}`,
          detail: `ผู้บริจาค: ${don.donor_name} • ต้นทาง: ${don.origin_country} (${don.origin_scope})`,
          at: don.created_at,
        },
        ...lots.map((l) => ({
          step: 'in_warehouse',
          title: `รับเข้าคลังตัวกลางแล้ว (รหัสล็อต ${l.lot_code})`,
          detail: `${l.warehouse_location} • คงเหลือในคลัง ${l.remaining_qty}/${l.initial_qty} ${l.unit}${
            l.expires_at ? ` • หมดอายุ ${String(l.expires_at).slice(0, 10)}` : ''
          }`,
          at: l.created_at,
        })),
        ...dispatches.map((d) => ({
          step: 'dispatched',
          title: `กระจายของถึงปลายทาง: ${d.item_name} ×${d.quantity} ${d.unit}`,
          detail: `${d.safe_zone_name || d.recipient_name || 'ศูนย์พื้นที่'} (อ.${d.recipient_district || '-'}) • ใบจ่าย ${
            d.handover_code || '-'
          }${d.help_tracking_code ? ` • เคส ${d.help_tracking_code}` : ''}`,
          at: d.created_at,
        })),
      ];

      return json({
        kind: 'donation',
        code: don.tracking_code,
        record: {
          ...don,
          donor_phone: isAdmin ? don.donor_phone : maskPhone(String(don.donor_phone)),
        },
        lots: lots.map((l) => ({
          ...l,
          expires_at: l.expires_at ? String(l.expires_at).slice(0, 10) : null,
          expiry_state: computeExpiryState(l.expires_at ? String(l.expires_at) : null),
          days_until_expiry: computeDaysUntilExpiry(l.expires_at ? String(l.expires_at) : null),
        })),
        dispatches,
        timeline,
      });
    }

    // 3. Warehouse Lot (LOT-*)
    if (code.startsWith('LOT-')) {
      const rows = await sql`
        SELECT l.*, i.name AS item_name, i.unit AS unit, i.category AS category,
               d.tracking_code AS donation_tracking_code, d.donor_name AS donor_name
        FROM inventory_lots l
        JOIN inventory_items i ON i.id = l.inventory_item_id
        LEFT JOIN donations d ON d.id = l.donation_id
        WHERE UPPER(l.lot_code) = ${code}
        LIMIT 1
      `;
      if (rows.length === 0) return errorJson('ไม่พบรหัสล็อตคลังสินค้านี้ในระบบ', 404);
      const lot = rows[0];

      const movements = await sql`
        SELECT m.movement_type, m.quantity, m.recipient_name, m.recipient_district,
               m.handover_code, m.destination_type, m.reason, m.created_at,
               sz.name AS safe_zone_name, hr.tracking_code AS help_tracking_code,
               u.name AS actor_name
        FROM inventory_movements m
        LEFT JOIN safe_zones sz ON sz.id = m.safe_zone_id
        LEFT JOIN help_requests hr ON hr.id = m.help_request_id
        LEFT JOIN users u ON u.id = m.actor_id
        WHERE m.lot_id = ${Number(lot.id)}
        ORDER BY m.created_at ASC
      `;

      const expStr = lot.expires_at ? String(lot.expires_at).slice(0, 10) : null;
      return json({
        kind: 'lot',
        code: lot.lot_code,
        record: {
          ...lot,
          expires_at: expStr,
          days_until_expiry: computeDaysUntilExpiry(expStr),
          expiry_state: computeExpiryState(expStr),
        },
        timeline: [
          {
            step: 'lot_created',
            title: `รับเข้าคลัง: ${lot.item_name} ×${lot.initial_qty} ${lot.unit}`,
            detail: `${lot.warehouse_location} • ต้นทาง ${lot.origin_country}${
              lot.donation_tracking_code ? ` • จากใบบริจาค ${lot.donation_tracking_code}` : ''
            }`,
            at: lot.created_at,
          },
          ...movements
            .filter((m) => m.movement_type === 'out')
            .map((m) => ({
              step: m.destination_type === 'expired_disposal' ? 'disposed' : 'dispatched',
              title:
                m.destination_type === 'expired_disposal'
                  ? `คัดแยกของหมดอายุ ×${m.quantity} ${lot.unit}`
                  : `จ่ายออก ×${m.quantity} ${lot.unit} ไปยัง ${m.safe_zone_name || m.recipient_name || 'พื้นที่'}`,
              detail: `อ.${m.recipient_district || '-'} • ใบจ่าย ${m.handover_code || '-'}${
                m.help_tracking_code ? ` • เคส ${m.help_tracking_code}` : ''
              }${m.reason ? ` • ${m.reason}` : ''}`,
              at: m.created_at,
            })),
        ],
      });
    }

    // 4. Dispatch Handover Receipt (DSP-*)
    if (code.startsWith('DSP-')) {
      const movements = await sql`
        SELECT m.*, i.name AS item_name, i.unit AS unit,
               sz.name AS safe_zone_name, hr.tracking_code AS help_tracking_code,
               u.name AS actor_name
        FROM inventory_movements m
        JOIN inventory_items i ON i.id = m.inventory_item_id
        LEFT JOIN safe_zones sz ON sz.id = m.safe_zone_id
        LEFT JOIN help_requests hr ON hr.id = m.help_request_id
        LEFT JOIN users u ON u.id = m.actor_id
        WHERE UPPER(m.handover_code) = ${code}
        ORDER BY m.created_at ASC
      `;
      if (movements.length === 0) return errorJson('ไม่พบรหัสใบจ่ายสิ่งของนี้ในระบบ', 404);
      const first = movements[0];
      const totalQty = movements.reduce((sum, m) => sum + Number(m.quantity || 0), 0);

      return json({
        kind: 'dispatch',
        code: first.handover_code,
        record: {
          handover_code: first.handover_code,
          item_name: first.item_name,
          unit: first.unit,
          total_quantity: totalQty,
          recipient_name: first.recipient_name,
          recipient_district: first.recipient_district,
          safe_zone_name: first.safe_zone_name,
          help_tracking_code: first.help_tracking_code,
          created_at: first.created_at,
        },
        timeline: movements.map((m) => ({
          step: 'dispatched',
          title: `เบิกจ่ายจากล็อต ${m.lot_code || '-'} จำนวน ${m.quantity} ${m.unit}`,
          detail: `ปลายทาง: ${m.safe_zone_name || m.recipient_name || 'พื้นที่'} (อ.${m.recipient_district || '-'})${
            m.reason ? ` • ${m.reason}` : ''
          }`,
          at: m.created_at,
        })),
      });
    }

    return errorJson('รูปแบบรหัสไม่ถูกต้อง กรุณาขึ้นต้นด้วย CR-, DON-, LOT- หรือ DSP-', 400);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to trace code', 500);
  }
};
