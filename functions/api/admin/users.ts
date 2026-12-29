import { getSql, json, errorJson, type Env } from '../../_lib/db';
import { getSessionUser } from '../../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const sql = getSql(env);
    const users = await sql`
      SELECT id, name, email, phone, role, is_banned, created_at
      FROM users
      ORDER BY created_at DESC
      LIMIT 200
    `;
    return json({ users });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load users', 500);
  }
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env }) => {
  const actor = await getSessionUser(request, env);
  if (!actor || actor.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isFinite(id)) return errorJson('Invalid user id', 400);
    if (id === actor.id && (body.is_banned === true || body.role === 'member')) {
      return errorJson('ไม่สามารถระงับหรือลดสิทธิ์บัญชีแอดมินของตัวเองได้', 400);
    }

    const role = body.role === 'admin' || body.role === 'member' ? body.role : null;
    const isBanned = typeof body.is_banned === 'boolean' ? body.is_banned : null;

    const sql = getSql(env);
    const [updated] = await sql`
      UPDATE users
      SET
        role = COALESCE(${role}, role),
        is_banned = COALESCE(${isBanned}, is_banned)
      WHERE id = ${id}
      RETURNING id, name, email, phone, role, is_banned, created_at
    `;
    if (!updated) return errorJson('ไม่พบผู้ใช้นี้', 404);
    return json({ user: updated });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update user', 500);
  }
};
