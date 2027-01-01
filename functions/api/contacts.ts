import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';
import { hashIp } from '../_lib/security';
import { assessSubmissionRisk } from '../_lib/antifraud';
import { writeAuditLog } from '../_lib/audit';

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
      LIMIT 120
    `;
    return json({ messages });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load messages', 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await getSessionUser(request, env);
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
    const ipHash = await hashIp(request, env);
    const dupRows = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM contact_messages
      WHERE ip_hash = ${ipHash} AND created_at >= NOW() - INTERVAL '15 minutes'
    `;

    const risk = assessSubmissionRisk({
      body,
      phone: phone || undefined,
      textToScan: `${subject} ${message}`,
      isAuthenticated: Boolean(user),
      recentDuplicateCount: Number(dupRows[0]?.cnt || 0),
    });

    if (risk.blocked) {
      return errorJson(risk.blockReason || 'ไม่สามารถส่งข้อความได้', 400);
    }

    const [created] = await sql`
      INSERT INTO contact_messages (
        name, phone, email, subject, message, risk_score, risk_flags, ip_hash, is_demo
      ) VALUES (
        ${name}, ${phone}, ${email}, ${subject}, ${message},
        ${risk.riskScore}, ${JSON.stringify(risk.riskFlags)}::jsonb, ${ipHash}, FALSE
      )
      RETURNING *
    `;

    await writeAuditLog(sql, env, request, {
      actor: user,
      actorNameOverride: name,
      action: 'contact.create',
      entityType: 'contact_message',
      entityId: Number(created.id),
      summary: `ส่งข้อความติดต่อศูนย์: ${subject.slice(0, 80)}`,
    });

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

    await writeAuditLog(sql, env, request, {
      actor: user,
      action: 'contact.reply',
      entityType: 'contact_message',
      entityId: id,
      summary: `ตอบกลับ/ปิดเคสข้อความ #${id} (${updated.status})`,
      afterData: { status: updated.status, admin_reply: updated.admin_reply },
    });

    return json({ message: updated });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update message', 500);
  }
};
