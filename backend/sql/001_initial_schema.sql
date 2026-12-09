CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN CREATE TYPE role_name_enum AS ENUM ('seller', 'collector', 'recycler', 'admin'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE verification_status_enum AS ENUM ('pending', 'approved', 'rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE waste_category_enum AS ENUM ('smartphone', 'laptop', 'battery', 'charger_cable', 'television', 'monitor', 'small_appliance', 'large_appliance', 'desktop_component', 'printer_peripheral', 'other'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE item_condition_enum AS ENUM ('working', 'repairable', 'broken', 'scrap'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE listing_status_enum AS ENUM ('active', 'requested', 'collected', 'recycled', 'cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE pickup_status_enum AS ENUM ('requested', 'accepted', 'on_the_way', 'collected', 'delivered', 'cancelled', 'rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE delivery_status_enum AS ENUM ('in_transit', 'received', 'verified', 'processed', 'rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE chat_mode_enum AS ENUM ('rag', 'agent'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE message_role_enum AS ENUM ('user', 'assistant', 'tool', 'system'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name role_name_enum NOT NULL UNIQUE,
  description VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30),
  avatar_url VARCHAR(500),
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seller_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  default_address TEXT,
  default_location GEOGRAPHY(POINT, 4326),
  eco_points INTEGER NOT NULL DEFAULT 0,
  total_co2_saved_kg NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  total_earnings_inr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_seller_profiles_loc ON seller_profiles USING GIST (default_location);

CREATE TABLE IF NOT EXISTS collector_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  vehicle_type VARCHAR(80),
  vehicle_number VARCHAR(40),
  license_number VARCHAR(60),
  service_radius_km NUMERIC(6, 2) NOT NULL DEFAULT 10.00,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  verification_status verification_status_enum NOT NULL DEFAULT 'pending',
  base_address TEXT,
  current_location GEOGRAPHY(POINT, 4326),
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 0.00,
  total_reviews INTEGER NOT NULL DEFAULT 0,
  total_pickups INTEGER NOT NULL DEFAULT 0,
  total_earnings_inr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_collector_profiles_loc ON collector_profiles USING GIST (current_location);

CREATE TABLE IF NOT EXISTS recycler_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  company_name VARCHAR(200) NOT NULL,
  registration_number VARCHAR(100),
  cpcb_certification_id VARCHAR(120),
  certifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  accepted_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  monthly_capacity_kg NUMERIC(12, 2) NOT NULL DEFAULT 1000.00,
  address TEXT,
  location GEOGRAPHY(POINT, 4326),
  verification_status verification_status_enum NOT NULL DEFAULT 'pending',
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 0.00,
  total_reviews INTEGER NOT NULL DEFAULT 0,
  total_recycled_kg NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_recycler_profiles_loc ON recycler_profiles USING GIST (location);

CREATE TABLE IF NOT EXISTS listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  category waste_category_enum NOT NULL,
  brand VARCHAR(100),
  model_name VARCHAR(120),
  condition item_condition_enum NOT NULL,
  approx_weight_kg NUMERIC(8, 2) NOT NULL,
  estimated_price_inr NUMERIC(10, 2),
  ai_detected_metadata JSONB,
  photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  pickup_address TEXT NOT NULL,
  pickup_location GEOGRAPHY(POINT, 4326) NOT NULL,
  preferred_pickup_start TIMESTAMPTZ,
  preferred_pickup_end TIMESTAMPTZ,
  status listing_status_enum NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_listings_loc ON listings USING GIST (pickup_location);

CREATE TABLE IF NOT EXISTS pickup_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  collector_id UUID REFERENCES users(id) ON DELETE SET NULL,
  status pickup_status_enum NOT NULL DEFAULT 'requested',
  quoted_price_inr NUMERIC(10, 2),
  final_price_inr NUMERIC(10, 2),
  actual_weight_kg NUMERIC(8, 2),
  scheduled_at TIMESTAMPTZ,
  collected_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pickup_request_id UUID NOT NULL REFERENCES pickup_requests(id) ON DELETE CASCADE,
  previous_status pickup_status_enum,
  new_status pickup_status_enum NOT NULL,
  changed_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  notes TEXT,
  location_snapshot GEOGRAPHY(POINT, 4326),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pickup_request_id UUID NOT NULL UNIQUE REFERENCES pickup_requests(id) ON DELETE CASCADE,
  collector_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  recycler_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status delivery_status_enum NOT NULL DEFAULT 'in_transit',
  verified_weight_kg NUMERIC(8, 2),
  payout_amount_inr NUMERIC(10, 2),
  co2_saved_kg NUMERIC(10, 2),
  verification_notes TEXT,
  delivered_at TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS price_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recycler_profile_id UUID NOT NULL REFERENCES recycler_profiles(id) ON DELETE CASCADE,
  category waste_category_enum NOT NULL,
  price_per_kg_inr NUMERIC(10, 2) NOT NULL CHECK (price_per_kg_inr >= 0),
  min_weight_kg NUMERIC(8, 2) NOT NULL DEFAULT 0.50,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (recycler_profile_id, category)
);

CREATE TABLE IF NOT EXISTS certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_number VARCHAR(64) NOT NULL UNIQUE,
  delivery_id UUID NOT NULL UNIQUE REFERENCES deliveries(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  recycler_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  category waste_category_enum NOT NULL,
  recycled_weight_kg NUMERIC(8, 2) NOT NULL,
  co2_saved_kg NUMERIC(10, 2) NOT NULL,
  eco_points_awarded INTEGER NOT NULL DEFAULT 0,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  pdf_url VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pickup_request_id UUID NOT NULL REFERENCES pickup_requests(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (pickup_request_id, reviewer_id, reviewee_id)
);

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  source_path VARCHAR(500) NOT NULL UNIQUE,
  file_type VARCHAR(32) NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  token_count INTEGER NOT NULL DEFAULT 0,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  embedding VECTOR(1536) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id, chunk_index)
);
CREATE INDEX IF NOT EXISTS ix_doc_chunks_embedding_hnsw
  ON document_chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);

CREATE TABLE IF NOT EXISTS chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL DEFAULT 'New conversation',
  mode chat_mode_enum NOT NULL DEFAULT 'agent',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role message_role_enum NOT NULL,
  content TEXT NOT NULL,
  tool_calls JSONB,
  citations JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO roles (name, description) VALUES
  ('seller', 'Individual or household disposing or selling e-waste'),
  ('collector', 'Verified pickup agent collecting e-waste from sellers'),
  ('recycler', 'CPCB-certified e-waste recycling facility'),
  ('admin', 'Platform administrator managing verifications and oversight')
ON CONFLICT (name) DO NOTHING;