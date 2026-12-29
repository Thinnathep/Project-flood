import { getSql, json, errorJson, type Env } from '../_lib/db';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const sql = getSql(env);
    const [helpStats] = await sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status IN ('pending', 'verified'))::int AS waiting,
        COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
        COUNT(*) FILTER (WHERE status = 'resolved')::int AS resolved
      FROM help_requests
    `;
    const [zoneStats] = await sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'active')::int AS active_zones,
        COALESCE(SUM(GREATEST(capacity - occupied, 0)) FILTER (WHERE status = 'active'), 0)::int AS available_slots
      FROM safe_zones
    `;
    const [donationStats] = await sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'open')::int AS open_needs,
        COUNT(*) FILTER (WHERE status = 'open' AND urgency IN ('high', 'critical'))::int AS urgent_needs
      FROM donation_requests
    `;
    const [volunteerStats] = await sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status IN ('approved', 'deployed'))::int AS active,
        COUNT(*) FILTER (WHERE has_boat = TRUE AND status IN ('approved', 'deployed'))::int AS boats
      FROM volunteers
    `;
    const [inventoryStats] = await sql`
      SELECT
        COUNT(*)::int AS total_items,
        COUNT(*) FILTER (WHERE quantity <= min_threshold)::int AS low_stock,
        COALESCE(SUM(quantity), 0)::int AS total_units
      FROM inventory_items
    `;
    const [waterStats] = await sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'danger')::int AS danger_reports,
        COUNT(*) FILTER (WHERE status = 'warning')::int AS warning_reports
      FROM water_reports
    `;

    return json({
      help: helpStats,
      safeZones: zoneStats,
      donations: donationStats,
      volunteers: volunteerStats,
      inventory: inventoryStats,
      water: waterStats,
    });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load summary', 500);
  }
};
