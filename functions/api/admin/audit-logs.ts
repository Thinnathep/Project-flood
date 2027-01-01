import { getSql, json, errorJson, type Env } from '../../_lib/db';
import { getSessionUser } from '../../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const url = new URL(request.url);
    const entityType = (url.searchParams.get('entity_type') || '').trim();
    const actionPrefix = (url.searchParams.get('action') || '').trim();
    const q = (url.searchParams.get('q') || '').trim();
    const likePattern = q ? `%${q}%` : '';
    const actionPattern = actionPrefix ? `${actionPrefix}%` : '';
    const limit = Math.min(200, Math.max(10, Number(url.searchParams.get('limit') || 100)));

    const sql = getSql(env);
    const [logs, stats] = await Promise.all([
      sql`
        SELECT id, actor_id, actor_name, actor_role, action, entity_type, entity_id,
               tracking_ref, summary, before_data, after_data,
               LEFT(ip_hash, 12) AS ip_short, user_agent, created_at
        FROM audit_logs
        WHERE (${entityType} = '' OR entity_type = ${entityType})
          AND (${actionPattern} = '' OR action LIKE ${actionPattern})
          AND (
            ${likePattern} = ''
            OR summary ILIKE ${likePattern}
            OR actor_name ILIKE ${likePattern}
            OR COALESCE(tracking_ref, '') ILIKE ${likePattern}
            OR action ILIKE ${likePattern}
          )
        ORDER BY created_at DESC
        LIMIT ${limit}
      `,
      sql`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours')::int AS last_24h,
          COUNT(*) FILTER (WHERE action LIKE 'security.%' OR action = 'auth.login_failed')::int AS security_events
        FROM audit_logs
      `,
    ]);

    return json({ logs, stats: stats[0] || { total: 0, last_24h: 0, security_events: 0 } });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load audit logs', 500);
  }
};
