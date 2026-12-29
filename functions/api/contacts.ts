import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const sql = getSql(env);
    const messages = await sql`
      SELECT *
      FROM contact_messages
      ORDER BY
        CASE status WHEN 'pending' THEN 1 WHEN 'in_progress' THEN 2 ELSE 3 END,
        created_at DESC
      LIMIT 100
    `;
    return json({ messages });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load messages', 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    const phone = body.phone ? String(body.phone).trim() : null;
    const email = body.email ? String(body.email).trim() : null;
    const subject = String(body.subject || '').trim();
    const message = String(body.message || '').trim();

    if (!name || !subject || !message) {
      return errorJson('กรุณากรอกชื่อ หัวข้อ และรายละเอียดข้อความให้ครบถ้วน', 400);
    }

    const sql = getSql(env);
    const [created] = await sql`
      INSERT INTO contact_messages (name, phone, email, subject, message)
      VALUES (${name}, ${phone}, ${email}, ${subject}, ${message})
      RETURNING *
    `;
    return json({ message: created }, 201);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to send message', 500);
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
    if (!Number.isFinite(id)) return errorJson('Invalid message id', 400);

    const status = body.status ? String(body.status) : null;
    const adminReply = body.admin_reply !== undefined ? String(body.admin_reply || '').trim() : null;

    const sql = getSql(env);
    const [updated] = await sql`
      UPDATE contact_messages
      SET
        status = COALESCE(${status}, status),
        admin_reply = COALESCE(${adminReply}, admin_reply),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;
    if (!updated) return errorJson('ไม่พบข้อความนี้', 404);
    return json({ message: updated });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update message', 500);
  }
};
