import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const url = new URL(request.url);
    const district = url.searchParams.get('district') || '';
    const type = url.searchParams.get('type') || '';
    const sql = getSql(env);

    const rows = await sql`
      SELECT
        sz.*,
        (SELECT COUNT(*)::int FROM safe_zone_images szi WHERE szi.safe_zone_id = sz.id) AS image_count,
        (SELECT szi.image_url FROM safe_zone_images szi WHERE szi.safe_zone_id = sz.id ORDER BY szi.created_at DESC LIMIT 1) AS cover_image
      FROM safe_zones sz
      WHERE (${district} = '' OR sz.district = ${district})
        AND (${type} = '' OR sz.type = ${type})
      ORDER BY
        CASE sz.status WHEN 'active' THEN 1 WHEN 'full' THEN 2 ELSE 3 END,
        sz.id ASC
    `;
    return json({ safeZones: rows });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load safe zones', 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    const district = String(body.district || '').trim();
    const address = String(body.address || '').trim();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);

    if (!name || !district || !address || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return errorJson('กรุณากรอกชื่อจุดปลอดภัย อำเภอ ที่อยู่ และพิกัดให้ครบถ้วน', 400);
    }

    const sql = getSql(env);
    const [created] = await sql`
      INSERT INTO safe_zones (
        name, type, status, capacity, occupied, district, subdistrict,
        address, latitude, longitude, contact_name, contact_phone, details
      ) VALUES (
        ${name},
        ${String(body.type || 'shelter')},
        ${String(body.status || 'active')},
        ${Number(body.capacity || 0)},
        ${Number(body.occupied || 0)},
        ${district},
        ${body.subdistrict ? String(body.subdistrict) : null},
        ${address},
        ${latitude},
        ${longitude},
        ${body.contact_name ? String(body.contact_name) : null},
        ${body.contact_phone ? String(body.contact_phone) : null},
        ${body.details ? String(body.details) : null}
      )
      RETURNING *
    `;
    return json({ safeZone: created }, 201);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to create safe zone', 500);
  }
};
