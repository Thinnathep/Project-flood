import { getSql, json, errorJson, type Env } from '../../_lib/db';
import { getSessionUser } from '../../_lib/auth';

export const onRequestPatch: PagesFunction<Env> = async ({ params, request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  const id = Number(params.id);
  if (!Number.isFinite(id)) return errorJson('Invalid ID', 400);

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const sql = getSql(env);
    const [updated] = await sql`
      UPDATE safe_zones
      SET
        status = COALESCE(${body.status ? String(body.status) : null}, status),
        occupied = COALESCE(${body.occupied !== undefined ? Number(body.occupied) : null}, occupied),
        capacity = COALESCE(${body.capacity !== undefined ? Number(body.capacity) : null}, capacity),
        details = COALESCE(${body.details !== undefined ? String(body.details) : null}, details),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;
    if (!updated) return errorJson('ไม่พบจุดปลอดภัยนี้', 404);
    return json({ safeZone: updated });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update safe zone', 500);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ params, request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  const id = Number(params.id);
  if (!Number.isFinite(id)) return errorJson('Invalid ID', 400);

  try {
    const sql = getSql(env);
    await sql`DELETE FROM safe_zones WHERE id = ${id}`;
    return json({ ok: true });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to delete safe zone', 500);
  }
};
