import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';

const ALLOWED_KEYS = [
  'alert_banner_active',
  'alert_banner_level',
  'alert_banner_text',
  'hotline_numbers',
  'donation_center_address',
];

async function readSettingsMap(env: Env) {
  const sql = getSql(env);
  const rows = await sql`SELECT key, value FROM site_settings`;
  const map: Record<string, string> = {
    alert_banner_active: 'false',
    alert_banner_level: 'warning',
    alert_banner_text: '',
    hotline_numbers: 'ปภ.เชียงราย 053-177-318 • สายด่วน 1784 • การแพทย์ 1669',
    donation_center_address: 'ศาลากลางจังหวัดเชียงราย',
  };
  for (const r of rows) {
    map[String(r.key)] = String(r.value);
  }
  return map;
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const settings = await readSettingsMap(env);
    return json({ settings });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load settings', 500);
  }
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user || user.role !== 'admin') {
    return errorJson('ต้องเข้าสู่ระบบด้วยสิทธิ์แอดมิน', 403);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const sql = getSql(env);

    for (const key of ALLOWED_KEYS) {
      if (body[key] !== undefined) {
        const val = String(body[key]);
        await sql`
          INSERT INTO site_settings (key, value, updated_at)
          VALUES (${key}, ${val}, NOW())
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
        `;
      }
    }

    const settings = await readSettingsMap(env);
    return json({ settings });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to update settings', 500);
  }
};
