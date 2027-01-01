import { getSql, json, errorJson, type Env } from '../../_lib/db';
import {
  buildLogoutCookie,
  buildSessionCookie,
  getSessionUser,
  hashPassword,
  signSessionToken,
  verifyPassword,
} from '../../_lib/auth';
import { hashIp } from '../../_lib/security';
import { writeAuditLog } from '../../_lib/audit';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export const onRequestGet: PagesFunction<Env> = async ({ params, request, env }) => {
  if (params.action === 'me') {
    const sessionUser = await getSessionUser(request, env);
    if (!sessionUser) return json({ user: null });
    // Re-check ban status cleanly
    try {
      const sql = getSql(env);
      const rows = await sql`
        SELECT id, name, email, role, is_banned FROM users WHERE id = ${sessionUser.id} LIMIT 1
      `;
      if (rows.length === 0 || rows[0].is_banned) {
        return json({ user: null });
      }
      return json({
        user: {
          id: Number(rows[0].id),
          name: String(rows[0].name),
          email: String(rows[0].email),
          role: rows[0].role as 'member' | 'admin',
        },
      });
    } catch {
      return json({ user: sessionUser });
    }
  }
  return errorJson('Not found', 404);
};

export const onRequestPost: PagesFunction<Env> = async ({ params, request, env }) => {
  const action = params.action;
  const isSecure = new URL(request.url).protocol === 'https:';

  if (action === 'logout') {
    const user = await getSessionUser(request, env);
    if (user) {
      const sql = getSql(env);
      await writeAuditLog(sql, env, request, {
        actor: user,
        action: 'auth.logout',
        entityType: 'user',
        entityId: user.id,
        summary: `ออกจากระบบ (${user.email})`,
      });
    }
    return json({ ok: true }, 200, { 'Set-Cookie': buildLogoutCookie(isSecure) });
  }

  try {
    const body = (await request.json()) as Record<string, string>;
    const sql = getSql(env);

    // Invisible Honeypot check
    if (body._hp && String(body._hp).trim().length > 0) {
      return errorJson('ไม่สามารถดำเนินการได้', 400);
    }

    if (action === 'register') {
      const name = (body.name || '').trim();
      const email = (body.email || '').trim().toLowerCase();
      const phone = (body.phone || '').trim();
      const password = body.password || '';

      if (!name || !email || password.length < 6) {
        return errorJson('กรุณากรอกชื่อ อีเมล และรหัสผ่านอย่างน้อย 6 ตัวอักษร', 400);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return errorJson('รูปแบบอีเมลไม่ถูกต้อง', 400);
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

      await writeAuditLog(sql, env, request, {
        actor: user,
        action: 'auth.register',
        entityType: 'user',
        entityId: user.id,
        summary: `สมัครสมาชิกใหม่ (${user.email})`,
      });

      const token = await signSessionToken(user, env);
      return json({ user }, 201, { 'Set-Cookie': buildSessionCookie(token, isSecure) });
    }

    if (action === 'login') {
      const email = (body.email || '').trim().toLowerCase();
      const password = body.password || '';
      if (!email || !password) {
        return errorJson('กรุณากรอกอีเมลและรหัสผ่าน', 400);
      }

      const ipHash = await hashIp(request, env);
      const lockKey = `${ipHash}:${email}`;

      // Check distributed brute-force lockout
      const lockRows = await sql`
        SELECT failed_attempts, locked_until
        FROM auth_lockouts
        WHERE lock_key = ${lockKey}
        LIMIT 1
      `;
      if (lockRows.length > 0 && lockRows[0].locked_until) {
        const lockedUntil = new Date(String(lockRows[0].locked_until));
        if (lockedUntil.getTime() > Date.now()) {
          const remainMin = Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 60000));
          return errorJson(
            `ลองเข้าสู่ระบบผิดเกินกำหนด บัญชีถูกล็อกชั่วคราวจากเครื่องนี้ กรุณารอ ${remainMin} นาที`,
            429
          );
        }
      }

      const rows = await sql`
        SELECT id, name, email, password_hash, role, is_banned
        FROM users
        WHERE email = ${email}
        LIMIT 1
      `;

      const recordFailure = async (reason: string) => {
        const prevAttempts = lockRows.length > 0 ? Number(lockRows[0].failed_attempts || 0) : 0;
        const nextAttempts = prevAttempts + 1;
        const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
        await sql`
          INSERT INTO auth_lockouts (lock_key, failed_attempts, locked_until, updated_at)
          VALUES (
            ${lockKey},
            ${shouldLock ? 0 : nextAttempts},
            ${shouldLock ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000).toISOString() : null},
            NOW()
          )
          ON CONFLICT (lock_key) DO UPDATE SET
            failed_attempts = EXCLUDED.failed_attempts,
            locked_until = EXCLUDED.locked_until,
            updated_at = NOW()
        `;
        await writeAuditLog(sql, env, request, {
          actorNameOverride: email,
          action: 'auth.login_failed',
          entityType: 'user',
          summary: `เข้าสู่ระบบไม่สำเร็จ (${email}) — ${reason} (ครั้งที่ ${nextAttempts})`,
        });
      };

      if (rows.length === 0) {
        await recordFailure('ไม่พบบัญชี');
        return errorJson('อีเมลหรือรหัสผ่านไม่ถูกต้อง', 401);
      }

      const row = rows[0];
      if (row.is_banned) {
        await writeAuditLog(sql, env, request, {
          actorNameOverride: email,
          action: 'auth.login_blocked_banned',
          entityType: 'user',
          entityId: Number(row.id),
          summary: `พยายามเข้าสู่ระบบด้วยบัญชีที่ถูกระงับ (${email})`,
        });
        return errorJson('บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ', 403);
      }

      const valid = await verifyPassword(password, String(row.password_hash));
      if (!valid) {
        await recordFailure('รหัสผ่านผิด');
        return errorJson('อีเมลหรือรหัสผ่านไม่ถูกต้อง', 401);
      }

      // Reset lockout counter on success
      await sql`DELETE FROM auth_lockouts WHERE lock_key = ${lockKey}`;

      const user = {
        id: Number(row.id),
        name: String(row.name),
        email: String(row.email),
        role: row.role as 'member' | 'admin',
      };

      await writeAuditLog(sql, env, request, {
        actor: user,
        action: 'auth.login',
        entityType: 'user',
        entityId: user.id,
        summary: `เข้าสู่ระบบสำเร็จ (${user.role}: ${user.email})`,
      });

      const token = await signSessionToken(user, env);
      return json({ user }, 200, { 'Set-Cookie': buildSessionCookie(token, isSecure) });
    }

    return errorJson('Not found', 404);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Auth error', 500);
  }
};
