-- OQVELLA PostgreSQL Schema (Neon / Cloud SQL compatible)
-- Creates all required tables and default settings row with no sample products.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'viewer',
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  aliexpress_product_id TEXT,
  source_url TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  specifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_url TEXT NOT NULL DEFAULT '',
  price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  original_price NUMERIC(12, 2),
  discount_percent INTEGER,
  currency TEXT NOT NULL DEFAULT 'USD',
  rating NUMERIC(3, 2),
  order_count INTEGER,
  affiliate_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  locked_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  price_updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_status ON products (status);
CREATE INDEX IF NOT EXISTS idx_products_featured ON products (status, is_featured);

CREATE TABLE IF NOT EXISTS product_images (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON product_images (product_id);

CREATE TABLE IF NOT EXISTS clicks (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  referrer TEXT NOT NULL DEFAULT '',
  device_type TEXT NOT NULL DEFAULT 'desktop',
  clicked_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clicks_product_id ON clicks (product_id);
CREATE INDEX IF NOT EXISTS idx_clicks_clicked_at ON clicks (clicked_at);

CREATE TABLE IF NOT EXISTS subscribers (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  subscribed_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rate_events (
  id SERIAL PRIMARY KEY,
  bucket TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS rate_events_bucket_idx ON rate_events (bucket, created_at);

CREATE TABLE IF NOT EXISTS settings (
  id SERIAL PRIMARY KEY,
  site_name TEXT NOT NULL DEFAULT 'OQVELLA',
  logo_url TEXT NOT NULL DEFAULT '',
  announcement_text TEXT NOT NULL DEFAULT 'CURATED OBJECTS FOR QUIET STUDY & THOUGHTFUL LIVING — EXPLORE THE ARCHIVE',
  announcement_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  hero_title TEXT NOT NULL DEFAULT 'Objects of Quiet Permanence',
  hero_subtitle TEXT NOT NULL DEFAULT 'An editorial curation of writing instruments, brass study lamps, hand-stitched folios, and timeless analog companions.',
  hero_image_url TEXT NOT NULL DEFAULT '/src/assets/images/hero_cream_study_1797165717013.webp',
  hero_cta_text TEXT NOT NULL DEFAULT 'SHOP NOW!',
  hero_cta_link TEXT NOT NULL DEFAULT '/catalog',
  social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
  aliexpress_tracking_id TEXT NOT NULL DEFAULT '',
  target_currency TEXT NOT NULL DEFAULT 'USD',
  target_language TEXT NOT NULL DEFAULT 'EN',
  updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW()
);

INSERT INTO settings (
  site_name,
  logo_url,
  announcement_text,
  announcement_enabled,
  hero_title,
  hero_subtitle,
  hero_image_url,
  hero_cta_text,
  hero_cta_link,
  social_links,
  aliexpress_tracking_id,
  target_currency,
  target_language
)
SELECT
  'OQVELLA',
  '',
  'CURATED OBJECTS FOR QUIET STUDY & THOUGHTFUL LIVING — EXPLORE THE ARCHIVE',
  TRUE,
  'Objects of Quiet Permanence',
  'An editorial curation of writing instruments, warm brass study lamps, hand-stitched folios, and analog desk companions.',
  '/src/assets/images/hero_cream_study_1797165717013.webp',
  'SHOP NOW!',
  '/catalog',
  '{}'::jsonb,
  '',
  'USD',
  'EN'
WHERE NOT EXISTS (SELECT 1 FROM settings);
