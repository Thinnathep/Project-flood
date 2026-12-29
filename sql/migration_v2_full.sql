-- Project-flood v2 Full Upgrade Migration (Idempotent)
-- Target: Neon PostgreSQL (project-flood-v2)

-- 1. Enhance existing tables
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE help_requests ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 2. Safe zone multi-images
CREATE TABLE IF NOT EXISTS safe_zone_images (
  id SERIAL PRIMARY KEY,
  safe_zone_id INTEGER NOT NULL REFERENCES safe_zones(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Community & admin water level reports
CREATE TABLE IF NOT EXISTS water_reports (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reporter_name TEXT NOT NULL,
  district TEXT NOT NULL,
  location TEXT NOT NULL,
  water_source_type TEXT NOT NULL DEFAULT 'river' CHECK (water_source_type IN ('river', 'flood_area')),
  water_source_name TEXT NOT NULL,
  water_level DOUBLE PRECISION NOT NULL CHECK (water_level >= 0),
  status TEXT NOT NULL DEFAULT 'normal' CHECK (status IN ('normal', 'warning', 'danger')),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  description TEXT,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Volunteer registry (Zero-Friction or member-linked)
CREATE TABLE IF NOT EXISTS volunteers (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  district TEXT NOT NULL,
  skills TEXT NOT NULL,
  availability TEXT NOT NULL,
  has_boat BOOLEAN NOT NULL DEFAULT FALSE,
  has_vehicle BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'deployed', 'inactive')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Relief inventory & stock movements (Stock-In / Stock-Out / Dispatch)
CREATE TABLE IF NOT EXISTS inventory_items (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'food_water' CHECK (category IN ('food_water', 'medicine', 'clothing', 'equipment', 'boat_rescue', 'other')),
  unit TEXT NOT NULL DEFAULT 'ชุด',
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  min_threshold INTEGER NOT NULL DEFAULT 10 CHECK (min_threshold >= 0),
  storage_location TEXT NOT NULL DEFAULT 'คลังกลาง ศาลากลาง จ.เชียงราย',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id SERIAL PRIMARY KEY,
  inventory_item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('in', 'out')),
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  recipient_name TEXT,
  recipient_district TEXT,
  safe_zone_id INTEGER REFERENCES safe_zones(id) ON DELETE SET NULL,
  donation_id INTEGER REFERENCES donations(id) ON DELETE SET NULL,
  reason TEXT,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Forum, Official News & Alerts
CREATE TABLE IF NOT EXISTS forum_posts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  post_type TEXT NOT NULL DEFAULT 'forum' CHECK (post_type IN ('news', 'alert', 'forum')),
  district TEXT,
  image_url TEXT,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS forum_comments (
  id SERIAL PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS forum_post_likes (
  id SERIAL PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (post_id, user_id)
);

-- 7. Public Contact / Tip-off Inbox
CREATE TABLE IF NOT EXISTS contact_messages (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'resolved')),
  admin_reply TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Configurable Site Settings (Emergency Banner & Hotline)
CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_safe_zone_images_zone ON safe_zone_images(safe_zone_id);
CREATE INDEX IF NOT EXISTS idx_water_reports_created ON water_reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_volunteers_status_district ON volunteers(status, district);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_item ON inventory_movements(inventory_item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_forum_posts_type_pin ON forum_posts(post_type, is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_forum_comments_post ON forum_comments(post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON contact_messages(status, created_at DESC);
