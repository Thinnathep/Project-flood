import { getSql, type Env } from './db';
import type { SessionUser } from './auth';
import { hashIp } from './security';

export interface AuditEntry {
  actor?: SessionUser | null;
  actorNameOverride?: string;
  action: string;
  entityType: string;
  entityId?: number | null;
  trackingRef?: string | null;
  summary: string;
  beforeData?: unknown;
  afterData?: unknown;
}

type SqlClient = ReturnType<typeof getSql>;

export async function writeAuditLog(
  sql: SqlClient,
  env: Env,
  request: Request,
  entry: AuditEntry
): Promise<void> {
  try {
    const ipHash = await hashIp(request, env);
    const ua = (request.headers.get('User-Agent') || '').slice(0, 190) || null;
    const actorId = entry.actor?.id ?? null;
    const actorName = entry.actor?.name || entry.actorNameOverride || 'ประชาชน/ระบบ';
    const actorRole = entry.actor?.role || 'guest';

    await sql`
      INSERT INTO audit_logs (
        actor_id, actor_name, actor_role, action, entity_type, entity_id,
        tracking_ref, summary, before_data, after_data, ip_hash, user_agent
      ) VALUES (
        ${actorId},
        ${actorName},
        ${actorRole},
        ${entry.action},
        ${entry.entityType},
        ${entry.entityId ?? null},
        ${entry.trackingRef ?? null},
        ${entry.summary},
        ${entry.beforeData !== undefined ? JSON.stringify(entry.beforeData) : null}::jsonb,
        ${entry.afterData !== undefined ? JSON.stringify(entry.afterData) : null}::jsonb,
        ${ipHash},
        ${ua}
      )
    `;
  } catch {
    // Audit logging must never block emergency or primary operations
  }
}
