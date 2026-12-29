import { getSql, json, errorJson, type Env } from '../../_lib/db';
import {
  buildLogoutCookie,
  buildSessionCookie,
  getSessionUser,
  hashPassword,
  signSessionToken,
  verifyPassword,
} from '../../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ params, request, env }) => {
  if (params.action === 'me') {
    const user = await getSessionUser(request, env);
    return json({ user });
  }
  return errorJson('Not found', 404);
};

export const onRequestPost: PagesFunction<Env> = async ({ params, request, env }) => {
  const action = params.action;
  const isSecure = new URL(request.url).protocol === 'https:';

  if (action === 'logout') {
    return json({ ok: true }, 200, { 'Set-Cookie': buildLogoutCookie(isSecure) });
  }

  try {
    const body = (await request.json()) as Record<string, string>;
    const sql = getSql(env);

    if (action === 'register') {
      const name = (body.name || '').trim();
      const email = (body.email || '').trim().toLowerCase();
      const phone = (body.phone || '').trim();
      const password = body.password || '';

      if (!name || !email || password.length < 6) {
        return errorJson('กรุณากรอกชื่อ อีเมล และรหัสผ่านอย่างน้อย 6 ตัวอักษร', 400);
      }

      const existing = await sql`SELECT id FROM users WHERE email = ${email}`;
      if (existing.length > 0) {
        return errorJson('อีเมลนี้ถูกใช้งานแล้ว', 409);
      }

      const passwordHash = await hashPassword(password);
      const [created] = await sql`
        INSERT INTO users (name, email, phone, password_hash, role)
        VALUES (${name}, ${email}, ${phone || null}, ${passwordHash}, 'member')
        RETURNING id, name, email, role
      `;
      const user = {
        id: Number(created.id),
        name: String(created.name),
        email: String(created.email),
        role: created.role as 'member' | 'admin',
      };
      const token = await signSessionToken(user, env);
      return json({ user }, 201, { 'Set-Cookie': buildSessionCookie(token, isSecure) });
    }

    if (action === 'login') {
      const email = (body.email || '').trim().toLowerCase();
      const password = body.password || '';
      if (!email || !password) {
        return errorJson('กรุณากรอกอีเมลและรหัสผ่าน', 400);
      }

      const rows = await sql`
        SELECT id, name, email, password_hash, role, is_banned
        FROM users
        WHERE email = ${email}
        LIMIT 1
      `;
      if (rows.length === 0) {
        return errorJson('อีเมลหรือรหัสผ่านไม่ถูกต้อง', 401);
      }

      const row = rows[0];
      if (row.is_banned) {
        return errorJson('บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ', 403);
      }
      const valid = await verifyPassword(password, String(row.password_hash));
      if (!valid) {
        return errorJson('อีเมลหรือรหัสผ่านไม่ถูกต้อง', 401);
      }

      const user = {
        id: Number(row.id),
        name: String(row.name),
        email: String(row.email),
        role: row.role as 'member' | 'admin',
      };
      const token = await signSessionToken(user, env);
      return json({ user }, 200, { 'Set-Cookie': buildSessionCookie(token, isSecure) });
    }

    return errorJson('Not found', 404);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Auth error', 500);
  }
};
