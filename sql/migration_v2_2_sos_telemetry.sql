-- Project Flood v2.2 Migration: SOS Telemetry, Offline GPS Sync & Transparent Demo Flags
-- Safe & idempotent (ADD COLUMN IF NOT EXISTS)

ALTER TABLE help_requests
  ADD COLUMN IF NOT EXISTS gps_accuracy REAL,
  ADD COLUMN IF NOT EXISTS battery_level SMALLINT,
  ADD COLUMN IF NOT EXISTS network_type VARCHAR(40),
  ADD COLUMN IF NOT EXISTS device_info TEXT,
  ADD COLUMN IF NOT EXISTS trigger_source VARCHAR(32) NOT NULL DEFAULT 'manual_form',
  ADD COLUMN IF NOT EXISTS offline_captured_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS consent_given BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE safe_zones ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE donation_requests ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE donations ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE water_reports ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_help_requests_trigger_source ON help_requests(trigger_source);
CREATE INDEX IF NOT EXISTS idx_help_requests_is_demo ON help_requests(is_demo);

-- Flag existing seed records honestly as demo data so real records remain distinct
UPDATE help_requests SET is_demo = TRUE WHERE tracking_code LIKE 'CR-2027-%';
UPDATE safe_zones SET is_demo = TRUE WHERE id <= 10 AND created_at < NOW() - INTERVAL '1 minute';
UPDATE donation_requests SET is_demo = TRUE WHERE id <= 10 AND created_at < NOW() - INTERVAL '1 minute';
UPDATE donations SET is_demo = TRUE WHERE id <= 10 AND created_at < NOW() - INTERVAL '1 minute';
UPDATE water_reports SET is_demo = TRUE WHERE id <= 10 AND created_at < NOW() - INTERVAL '1 minute';
UPDATE volunteers SET is_demo = TRUE WHERE id <= 10 AND created_at < NOW() - INTERVAL '1 minute';
UPDATE inventory_items SET is_demo = TRUE WHERE id <= 10 AND created_at < NOW() - INTERVAL '1 minute';
UPDATE forum_posts SET is_demo = TRUE WHERE id <= 10 AND created_at < NOW() - INTERVAL '1 minute';
UPDATE contact_messages SET is_demo = TRUE WHERE id <= 10 AND created_at < NOW() - INTERVAL '1 minute';
