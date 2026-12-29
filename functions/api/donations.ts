import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user) return errorJson('กรุณาเข้าสู่ระบบเพื่อดูรายการบริจาค', 401);

  try {
    const url = new URL(request.url);
    const mine = url.searchParams.get('mine') === '1';
    const sql = getSql(env);

    if (user.role === 'admin' && !mine) {
      const rows = await sql`
        SELECT d.*, dr.title AS request_title
        FROM donations d
        LEFT JOIN donation_requests dr ON dr.id = d.donation_request_id
        ORDER BY d.created_at DESC
        LIMIT 100
      `;
      return json({ donations: rows });
    }

    const rows = await sql`
      SELECT d.*, dr.title AS request_title
      FROM donations d
      LEFT JOIN donation_requests dr ON dr.id = d.donation_request_id
      WHERE d.user_id = ${user.id}
      ORDER BY d.created_at DESC
    `;
    return json({ donations: rows });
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
    const quantity = Math.max(1, Number(body.quantity || 1));

    if (!donorName || !donorPhone || !itemsSummary) {
      return errorJson('กรุณากรอกชื่อผู้บริจาค เบอร์ติดต่อ และรายการสิ่งของให้ครบถ้วน', 400);
    }

    const reqId = body.donation_request_id ? Number(body.donation_request_id) : null;
    const sql = getSql(env);
    const [created] = await sql`
      INSERT INTO donations (
        donation_request_id, user_id, donor_name, donor_phone,
        items_summary, quantity, delivery_method, status, note
      ) VALUES (
        ${Number.isFinite(reqId) ? reqId : null},
        ${user ? user.id : null},
        ${donorName},
        ${donorPhone},
        ${itemsSummary},
        ${quantity},
        ${String(body.delivery_method || 'dropoff')},
        'pledged',
        ${body.note ? String(body.note) : null}
      )
      RETURNING *
    `;
    return json({ donation: created }, 201);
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
    if (!Number.isFinite(id) || !newStatus) {
      return errorJson('Invalid donation update', 400);
    }

    const sql = getSql(env);
    const existingRows = await sql`SELECT * FROM donations WHERE id = ${id} LIMIT 1`;
    if (existingRows.length === 0) return errorJson('ไม่พบรายการบริจาค', 404);
    const existing = existingRows[0];

    const [updated] = await sql`
      UPDATE donations
      SET status = ${newStatus}, updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    if (
      existing.status !== 'received' &&
      newStatus === 'received' &&
      existing.donation_request_id
    ) {
      await sql`
        UPDATE donation_requests
        SET
          received_qty = received_qty + ${Number(existing.quantity)},
          status = CASE
            WHEN received_qty + ${Number(existing.quantity)} >= target_qty THEN 'fulfilled'
            ELSE status
          END,
          updated_at = NOW()
        WHERE id = ${Number(existing.donation_request_id)}
      `;
    }

    return json({ donation: updated });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update donation', 500);
  }
};
