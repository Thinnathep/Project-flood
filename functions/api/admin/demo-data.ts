import { getSql, json, errorJson, type Env } from '../../_lib/db';
import { getSessionUser } from '../../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเป็นผู้ดูแลระบบเท่านั้น', 403);
  }

  try {
    const sql = getSql(env);
    const [counts] = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM help_requests WHERE is_demo = TRUE) AS help_requests,
        (SELECT COUNT(*)::int FROM safe_zones WHERE is_demo = TRUE) AS safe_zones,
        (SELECT COUNT(*)::int FROM donation_requests WHERE is_demo = TRUE) AS donation_requests,
        (SELECT COUNT(*)::int FROM donations WHERE is_demo = TRUE) AS donations,
        (SELECT COUNT(*)::int FROM water_reports WHERE is_demo = TRUE) AS water_reports,
        (SELECT COUNT(*)::int FROM volunteers WHERE is_demo = TRUE) AS volunteers,
        (SELECT COUNT(*)::int FROM inventory_items WHERE is_demo = TRUE) AS inventory_items,
        (SELECT COUNT(*)::int FROM forum_posts WHERE is_demo = TRUE) AS forum_posts,
        (SELECT COUNT(*)::int FROM contact_messages WHERE is_demo = TRUE) AS contact_messages
    `;

    const total = Object.values(counts).reduce((sum, n) => sum + Number(n || 0), 0);
    return json({ counts, total });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to count demo data', 500);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเป็นผู้ดูแลระบบเท่านั้น', 403);
  }

  try {
    const sql = getSql(env);
    await sql`DELETE FROM donations WHERE is_demo = TRUE`;
    await sql`DELETE FROM donation_requests WHERE is_demo = TRUE`;
    await sql`DELETE FROM inventory_items WHERE is_demo = TRUE`;
    await sql`DELETE FROM help_requests WHERE is_demo = TRUE`;
    await sql`DELETE FROM safe_zones WHERE is_demo = TRUE`;
    await sql`DELETE FROM water_reports WHERE is_demo = TRUE`;
    await sql`DELETE FROM volunteers WHERE is_demo = TRUE`;
    await sql`DELETE FROM forum_posts WHERE is_demo = TRUE`;
    await sql`DELETE FROM contact_messages WHERE is_demo = TRUE`;

    return json({ ok: true, message: 'ล้างข้อมูลทดลอง (Demo) ออกจากระบบเรียบร้อยแล้ว' });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to purge demo data', 500);
  }
};
