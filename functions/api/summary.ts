import { getSql, json, errorJson, type Env } from '../_lib/db';
import { withEdgeCache } from '../_lib/cache';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  return withEdgeCache(request, 20, 60, async () => {
    try {
      const sql = getSql(env);
      const [helpStats] = await sql`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status IN ('pending', 'verified'))::int AS waiting,
          COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
          COUNT(*) FILTER (WHERE status = 'resolved')::int AS resolved
        FROM help_requests
        WHERE status <> 'canceled'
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
      const [lotStats] = await sql`
        SELECT
          COUNT(*) FILTER (WHERE status = 'in_warehouse' AND remaining_qty > 0 AND expires_at IS NOT NULL AND expires_at < CURRENT_DATE)::int AS expired_lots,
          COUNT(*) FILTER (WHERE status = 'in_warehouse' AND remaining_qty > 0 AND expires_at IS NOT NULL AND expires_at >= CURRENT_DATE AND expires_at <= CURRENT_DATE + INTERVAL '7 days')::int AS expiring_soon_lots
        FROM inventory_lots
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
        inventory: { ...inventoryStats, ...lotStats },
        water: waterStats,
      });
    } catch (err) {
      return errorJson(err instanceof Error ? err.message : 'Failed to load summary', 500);
    }
  });
};
