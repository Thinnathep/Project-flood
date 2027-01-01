import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';
import { withEdgeCache } from '../_lib/cache';
import { writeAuditLog } from '../_lib/audit';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  return withEdgeCache(request, 20, 60, async () => {
    try {
      const url = new URL(request.url);
      const district = url.searchParams.get('district') || '';
      const sql = getSql(env);

      const rows = await sql`
        SELECT *
        FROM donation_requests
        WHERE (${district} = '' OR district = ${district})
        ORDER BY
          CASE status WHEN 'open' THEN 1 WHEN 'fulfilled' THEN 2 ELSE 3 END,
          CASE urgency WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END,
          created_at DESC
      `;
      return json({ donationRequests: rows });
    } catch (err) {
      return errorJson(err instanceof Error ? err.message : 'Failed to load donation requests', 500);
    }
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const title = String(body.title || '').trim();
    const locationName = String(body.location_name || '').trim();
    const district = String(body.district || '').trim();
    if (!title || !locationName || !district) {
      return errorJson('กรุณากรอกชื่อรายการสิ่งของ สถานที่ และอำเภอให้ครบถ้วน', 400);
    }

    const sql = getSql(env);
    const [created] = await sql`
      INSERT INTO donation_requests (
        title, category, urgency, target_qty, received_qty, unit,
        location_name, district, status, description, created_by
      ) VALUES (
        ${title},
        ${String(body.category || 'food_water')},
        ${String(body.urgency || 'high')},
        ${Math.max(1, Number(body.target_qty || 10))},
        0,
        ${String(body.unit || 'ชุด')},
        ${locationName},
        ${district},
        'open',
        ${body.description ? String(body.description) : null},
        ${user.id}
      )
      RETURNING *
    `;
    await writeAuditLog(sql, env, request, {
      actor: user,
      action: 'donation_request.create',
      entityType: 'donation_request',
      entityId: Number(created.id),
      summary: `สร้างประกาศต้องการสิ่งของ: ${title} (${Number(body.target_qty || 10)} ${String(body.unit || 'ชุด')}, อ.${district})`,
    });

    return json({ donationRequest: created }, 201);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to create donation request', 500);
  }
};
