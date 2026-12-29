-- Project-flood v2 — Neon PostgreSQL Schema
-- Run this file on a fresh Neon PostgreSQL database.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS safe_zones (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'shelter' CHECK (type IN ('shelter', 'hospital', 'supply_hub')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'full', 'inactive')),
  capacity INTEGER NOT NULL DEFAULT 0,
  occupied INTEGER NOT NULL DEFAULT 0,
  district TEXT NOT NULL,
  subdistrict TEXT,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  contact_name TEXT,
  contact_phone TEXT,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS help_requests (
  id SERIAL PRIMARY KEY,
  tracking_code TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reporter_name TEXT NOT NULL,
  reporter_phone TEXT NOT NULL,
  emergency_type TEXT NOT NULL DEFAULT 'flood' CHECK (emergency_type IN ('flood', 'landslide', 'medical', 'evacuation', 'other')),
  urgency_level INTEGER NOT NULL DEFAULT 3 CHECK (urgency_level BETWEEN 1 AND 5),
  people_count INTEGER NOT NULL DEFAULT 1 CHECK (people_count >= 1),
  district TEXT NOT NULL,
  subdistrict TEXT,
  location_text TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'in_progress', 'resolved', 'canceled')),
  response_note TEXT,
  responded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS donation_requests (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'food_water' CHECK (category IN ('food_water', 'medicine', 'clothing', 'equipment', 'boat_rescue', 'other')),
  urgency TEXT NOT NULL DEFAULT 'medium' CHECK (urgency IN ('low', 'medium', 'high', 'critical')),
  target_qty INTEGER NOT NULL DEFAULT 1 CHECK (target_qty >= 1),
  received_qty INTEGER NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  unit TEXT NOT NULL DEFAULT 'ชุด',
  location_name TEXT NOT NULL,
  district TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fulfilled', 'closed')),
  description TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS donations (
  id SERIAL PRIMARY KEY,
  donation_request_id INTEGER REFERENCES donation_requests(id) ON DELETE SET NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  donor_name TEXT NOT NULL,
  donor_phone TEXT NOT NULL,
  items_summary TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  delivery_method TEXT NOT NULL DEFAULT 'dropoff' CHECK (delivery_method IN ('dropoff', 'pickup', 'shipping')),
  status TEXT NOT NULL DEFAULT 'pledged' CHECK (status IN ('pledged', 'in_transit', 'received', 'canceled')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS request_logs (
  id SERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('help_request', 'donation')),
  entity_id INTEGER NOT NULL,
  old_status TEXT,
  new_status TEXT NOT NULL,
  note TEXT,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_help_requests_status ON help_requests(status, urgency_level DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_help_requests_tracking ON help_requests(tracking_code);
CREATE INDEX IF NOT EXISTS idx_safe_zones_district ON safe_zones(district, status);
CREATE INDEX IF NOT EXISTS idx_donation_requests_status ON donation_requests(status, urgency);
