-- Project Flood v2.3 Migration:
-- 1. Anti-Fraud Risk Scoring & PDPA-safe IP Hashing
-- 2. Auth Brute-Force Lockout
-- 3. Warehouse Escrow, Lots/Batches, Expiry Dates & Domestic/International Shipping Rules
-- 4. Full Traceability & Append-Only Immutable Audit Logs
-- Safe & Idempotent (IF NOT EXISTS)

-- =========================================================
-- 1. Anti-Fraud & Risk Columns across public submission tables
-- =========================================================
ALTER TABLE help_requests
  ADD COLUMN IF NOT EXISTS risk_score SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS risk_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ip_hash VARCHAR(64);

ALTER TABLE donations
  ADD COLUMN IF NOT EXISTS risk_score SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS risk_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ip_hash VARCHAR(64),
  ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(32),
  ADD COLUMN IF NOT EXISTS item_category VARCHAR(32) NOT NULL DEFAULT 'food_water',
  ADD COLUMN IF NOT EXISTS perishability VARCHAR(24) NOT NULL DEFAULT 'shelf_stable',
  ADD COLUMN IF NOT EXISTS origin_scope VARCHAR(24) NOT NULL DEFAULT 'chiang_rai',
  ADD COLUMN IF NOT EXISTS origin_country VARCHAR(64) NOT NULL DEFAULT 'Thailand',
  ADD COLUMN IF NOT EXISTS estimated_transit_days SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS expires_at DATE,
  ADD COLUMN IF NOT EXISTS warehouse_hub VARCHAR(120),
  ADD COLUMN IF NOT EXISTS verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_donations_tracking_code
  ON donations(tracking_code) WHERE tracking_code IS NOT NULL;

-- Backfill tracking codes for any existing donations that don't have one
UPDATE donations
SET tracking_code = 'DON-2027-' || LPAD(id::text, 4, '0')
WHERE tracking_code IS NULL;

ALTER TABLE water_reports
  ADD COLUMN IF NOT EXISTS risk_score SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS risk_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ip_hash VARCHAR(64);

ALTER TABLE volunteers
  ADD COLUMN IF NOT EXISTS risk_score SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS risk_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ip_hash VARCHAR(64);

ALTER TABLE contact_messages
  ADD COLUMN IF NOT EXISTS risk_score SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS risk_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ip_hash VARCHAR(64);

-- =========================================================
-- 2. Warehouse Lots / Batches with Expiry & FEFO Support
-- =========================================================
CREATE TABLE IF NOT EXISTS inventory_lots (
  id SERIAL PRIMARY KEY,
  lot_code VARCHAR(32) NOT NULL UNIQUE,
  inventory_item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  donation_id INTEGER REFERENCES donations(id) ON DELETE SET NULL,
  warehouse_location TEXT NOT NULL DEFAULT 'คลังกลาง ศาลากลาง จ.เชียงราย',
  origin_scope VARCHAR(24) NOT NULL DEFAULT 'chiang_rai'
    CHECK (origin_scope IN ('chiang_rai', 'domestic_th', 'international')),
  origin_country VARCHAR(64) NOT NULL DEFAULT 'Thailand',
  perishability VARCHAR(24) NOT NULL DEFAULT 'shelf_stable'
    CHECK (perishability IN ('fresh_cooked', 'perishable_short', 'shelf_stable', 'medicine', 'non_perishable')),
  initial_qty INTEGER NOT NULL CHECK (initial_qty >= 1),
  remaining_qty INTEGER NOT NULL CHECK (remaining_qty >= 0),
  manufactured_at DATE,
  expires_at DATE,
  status VARCHAR(24) NOT NULL DEFAULT 'in_warehouse'
    CHECK (status IN ('in_warehouse', 'depleted', 'expired', 'quarantine')),
  received_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  note TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_lots_fefo
  ON inventory_lots(inventory_item_id, status, expires_at ASC NULLS LAST, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_inventory_lots_code ON inventory_lots(lot_code);
CREATE INDEX IF NOT EXISTS idx_inventory_lots_donation ON inventory_lots(donation_id);

-- Backfill initial lots for existing inventory_items that have quantity > 0 and no lots yet
INSERT INTO inventory_lots (
  lot_code, inventory_item_id, warehouse_location, origin_scope, origin_country,
  perishability, initial_qty, remaining_qty, expires_at, status, note, is_demo
)
SELECT
  'LOT-INIT-' || LPAD(i.id::text, 4, '0'),
  i.id,
  i.storage_location,
  'chiang_rai',
  'Thailand',
  CASE
    WHEN i.category = 'medicine' THEN 'medicine'
    WHEN i.category = 'food_water' THEN 'shelf_stable'
    ELSE 'non_perishable'
  END,
  i.quantity,
  i.quantity,
  CASE
    WHEN i.category = 'medicine' THEN (CURRENT_DATE + INTERVAL '180 days')::date
    WHEN i.category = 'food_water' THEN (CURRENT_DATE + INTERVAL '90 days')::date
    ELSE NULL
  END,
  'in_warehouse',
  'ยอดตั้งต้นจากคลังหลัก (Backfilled v2.3)',
  i.is_demo
FROM inventory_items i
WHERE i.quantity > 0
  AND NOT EXISTS (SELECT 1 FROM inventory_lots l WHERE l.inventory_item_id = i.id);

-- =========================================================
-- 3. Enhance inventory_movements for Full End-to-End Traceability
-- =========================================================
ALTER TABLE inventory_movements
  ADD COLUMN IF NOT EXISTS lot_id INTEGER REFERENCES inventory_lots(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS lot_code VARCHAR(32),
  ADD COLUMN IF NOT EXISTS help_request_id INTEGER REFERENCES help_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS destination_type VARCHAR(24) NOT NULL DEFAULT 'warehouse',
  ADD COLUMN IF NOT EXISTS handover_code VARCHAR(32);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_lot ON inventory_movements(lot_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_handover
  ON inventory_movements(handover_code) WHERE handover_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inventory_movements_help_req ON inventory_movements(help_request_id);

-- =========================================================
-- 4. Immutable Append-Only Audit Logs
-- =========================================================
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL DEFAULT 'ระบบ/ผู้ใช้งานทั่วไป',
  actor_role VARCHAR(24) NOT NULL DEFAULT 'guest',
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id INTEGER,
  tracking_ref VARCHAR(40),
  summary TEXT NOT NULL,
  before_data JSONB,
  after_data JSONB,
  ip_hash VARCHAR(64),
  user_agent VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tracking ON audit_logs(tracking_ref) WHERE tracking_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);

-- =========================================================
-- 5. Distributed Auth Brute-Force Lockout Table
-- =========================================================
CREATE TABLE IF NOT EXISTS auth_lockouts (
  lock_key TEXT PRIMARY KEY,
  failed_attempts SMALLINT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helpful risk & duplicate indexes
CREATE INDEX IF NOT EXISTS idx_help_requests_risk ON help_requests(risk_score DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_help_requests_ip_created ON help_requests(ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_donations_risk ON donations(risk_score DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_donations_ip_created ON donations(ip_hash, created_at DESC);
