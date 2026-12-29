import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await getSessionUser(request, env);
    const sql = getSql(env);

    const [stats] = await sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status IN ('approved', 'deployed'))::int AS active,
        COUNT(*) FILTER (WHERE status = 'deployed')::int AS deployed,
        COUNT(*) FILTER (WHERE has_boat = TRUE AND status IN ('approved', 'deployed'))::int AS boats,
        COUNT(*) FILTER (WHERE has_vehicle = TRUE AND status IN ('approved', 'deployed'))::int AS vehicles
      FROM volunteers
    `;

    const byDistrict = await sql`
      SELECT district, COUNT(*)::int AS count
      FROM volunteers
      WHERE status IN ('approved', 'deployed', 'pending')
      GROUP BY district
      ORDER BY count DESC, district ASC
    `;

    if (user?.role === 'admin') {
      const volunteers = await sql`
        SELECT *
        FROM volunteers
        ORDER BY
          CASE status WHEN 'pending' THEN 1 WHEN 'deployed' THEN 2 WHEN 'approved' THEN 3 ELSE 4 END,
          created_at DESC
        LIMIT 200
      `;
      return json({ summary: { ...stats, byDistrict }, volunteers });
    }

    return json({ summary: { ...stats, byDistrict } });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load volunteers', 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await getSessionUser(request, env);
    const body = (await request.json()) as Record<string, unknown>;

    const fullName = String(body.full_name || user?.name || '').trim();
    const phone = String(body.phone || '').trim();
    const email = body.email ? String(body.email).trim() : user?.email || null;
    const district = String(body.district || '').trim();
    const skills = String(body.skills || '').trim();
    const availability = String(body.availability || '').trim();
    const hasBoat = Boolean(body.has_boat);
    const hasVehicle = Boolean(body.has_vehicle);
    const note = body.note ? String(body.note).trim() : null;

    if (!fullName || !phone || !district || !skills || !availability) {
      return errorJson('กรุณากรอกชื่อ เบอร์โทร อำเภอ ทักษะ และช่วงเวลาที่สะดวกให้ครบถ้วน', 400);
    }

    const sql = getSql(env);
    const [created] = await sql`
      INSERT INTO volunteers (
        user_id, full_name, phone, email, district, skills, availability,
        has_boat, has_vehicle, note
      ) VALUES (
        ${user ? user.id : null},
        ${fullName},
        ${phone},
        ${email},
        ${district},
        ${skills},
        ${availability},
        ${hasBoat},
        ${hasVehicle},
        ${note}
      )
      RETURNING *
    `;

    return json({ volunteer: created }, 201);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to register volunteer', 500);
  }
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isFinite(id)) return errorJson('Invalid volunteer id', 400);

    const status = body.status ? String(body.status) : null;
    const note = body.note !== undefined ? String(body.note || '').trim() : null;
    const validStatuses = ['pending', 'approved', 'deployed', 'inactive'];
    if (status && !validStatuses.includes(status)) {
      return errorJson('สถานะอาสาสมัครไม่ถูกต้อง', 400);
    }

    const sql = getSql(env);
    const [updated] = await sql`
      UPDATE volunteers
      SET
        status = COALESCE(${status}, status),
        note = COALESCE(${note}, note),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;
    if (!updated) return errorJson('ไม่พบข้อมูลอาสาสมัคร', 404);
    return json({ volunteer: updated });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update volunteer', 500);
  }
};
