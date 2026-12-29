import { getSql, json, errorJson, type Env } from '../../../_lib/db';
import { getSessionUser } from '../../../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  try {
    const safeZoneId = Number(params.id);
    if (!Number.isFinite(safeZoneId)) return errorJson('Invalid safe zone id', 400);

    const sql = getSql(env);
    const images = await sql`
      SELECT *
      FROM safe_zone_images
      WHERE safe_zone_id = ${safeZoneId}
      ORDER BY created_at DESC
    `;
    return json({ images });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load images', 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ params, request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const safeZoneId = Number(params.id);
    if (!Number.isFinite(safeZoneId)) return errorJson('Invalid safe zone id', 400);

    const body = (await request.json()) as Record<string, unknown>;
    const imageUrl = String(body.image_url || '').trim();
    const caption = body.caption ? String(body.caption).trim() : null;

    if (!imageUrl) return errorJson('กรุณาเลือกรูปภาพหรือใส่ URL รูปภาพ', 400);
    if (imageUrl.length > 350_000) {
      return errorJson('รูปภาพมีขนาดใหญ่เกินกำหนด กรุณาบีบอัดหรือเลือกรูปที่เล็กลง', 400);
    }

    const sql = getSql(env);
    const [image] = await sql`
      INSERT INTO safe_zone_images (safe_zone_id, image_url, caption)
      VALUES (${safeZoneId}, ${imageUrl}, ${caption})
      RETURNING *
    `;
    return json({ image }, 201);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to add image', 500);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ params, request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const safeZoneId = Number(params.id);
    const url = new URL(request.url);
    const imageId = Number(url.searchParams.get('image_id'));
    if (!Number.isFinite(safeZoneId) || !Number.isFinite(imageId)) {
      return errorJson('Invalid id', 400);
    }

    const sql = getSql(env);
    await sql`
      DELETE FROM safe_zone_images
      WHERE id = ${imageId} AND safe_zone_id = ${safeZoneId}
    `;
    return json({ ok: true });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to delete image', 500);
  }
};
