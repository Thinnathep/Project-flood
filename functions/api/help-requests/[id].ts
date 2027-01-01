import { getSql, json, errorJson, type Env } from '../../_lib/db';
import { getSessionUser } from '../../_lib/auth';
import { writeAuditLog } from '../../_lib/audit';

export const onRequestPatch: PagesFunction<Env> = async ({ params, request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  const id = Number(params.id);
  if (!Number.isFinite(id)) return errorJson('Invalid ID', 400);

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const newStatus = String(body.status || '').trim();
    const responseNote = body.response_note !== undefined ? String(body.response_note) : null;

    const validStatuses = ['pending', 'verified', 'in_progress', 'resolved', 'canceled'];
    if (newStatus && !validStatuses.includes(newStatus)) {
      return errorJson('สถานะเคสไม่ถูกต้อง', 400);
    }

    const sql = getSql(env);
    const existing = await sql`
      SELECT id, tracking_code, status, response_note, district
      FROM help_requests
      WHERE id = ${id}
      LIMIT 1
    `;
    if (existing.length === 0) return errorJson('ไม่พบคำร้องขอความช่วยเหลือนี้', 404);
    const oldRow = existing[0];
    const oldStatus = String(oldRow.status);

    const [updated] = await sql`
      UPDATE help_requests
      SET
        status = COALESCE(NULLIF(${newStatus}, ''), status),
        response_note = COALESCE(${responseNote}, response_note),
        responded_by = ${user.id},
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    if (newStatus && newStatus !== oldStatus) {
      await sql`
        INSERT INTO request_logs (entity_type, entity_id, old_status, new_status, note, actor_id)
        VALUES ('help_request', ${id}, ${oldStatus}, ${newStatus}, ${responseNote}, ${user.id})
      `;
    }

    await writeAuditLog(sql, env, request, {
      actor: user,
      action: newStatus === 'canceled' ? 'help.flag_spam_or_cancel' : 'help.status_change',
      entityType: 'help_request',
      entityId: id,
      trackingRef: String(oldRow.tracking_code),
      summary: `อัปเดตเคส ${oldRow.tracking_code}: ${oldStatus} -> ${updated.status}${responseNote ? ` (${responseNote.slice(0, 80)})` : ''}`,
      beforeData: { status: oldStatus, response_note: oldRow.response_note },
      afterData: { status: updated.status, response_note: updated.response_note },
    });

    return json({ request: updated });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update help request', 500);
  }
};
