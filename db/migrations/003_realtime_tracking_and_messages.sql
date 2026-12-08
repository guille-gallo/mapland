-- Migration: 003_realtime_tracking_and_messages
-- Description: Tables for Neon Realtime live queries (replace Supabase broadcast channels)
-- Created: 2026-12-06
-- Note: RLS must stay OFF on these tables (Realtime rejects live queries on RLS tables);
--       access is enforced in the API routes that seal the queries.

-- Latest known position per tracked user/device (one row per user, upserted every ping)
CREATE TABLE IF NOT EXISTS user_locations (
  user_id       TEXT PRIMARY KEY,
  display_name  TEXT NOT NULL,
  avatar        TEXT,
  device_type   TEXT,
  latitude      DOUBLE PRECISION NOT NULL,
  longitude     DOUBLE PRECISION NOT NULL,
  accuracy      DOUBLE PRECISION,
  altitude      DOUBLE PRECISION,
  heading       DOUBLE PRECISION,
  speed         DOUBLE PRECISION,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'sos')),
  current_zones JSONB,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Chat messages between backoffice and mobile users
CREATE TABLE IF NOT EXISTS messages (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type         TEXT NOT NULL CHECK (type IN ('text', 'command')),
  content      TEXT,
  command      JSONB,
  sender_id    TEXT NOT NULL,
  sender_name  TEXT NOT NULL,
  sender_type  TEXT NOT NULL CHECK (sender_type IN ('backoffice', 'mobile')),
  recipient_id TEXT NOT NULL,           -- mobile user id, or 'backoffice'
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS messages_sender_idx ON messages (sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS messages_recipient_idx ON messages (recipient_id, created_at DESC);
