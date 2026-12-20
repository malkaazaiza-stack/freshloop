-- FRESHLOOP database schema (PostgreSQL 18, Neon).
-- Mirrors the data the MVP keeps in localStorage today (js/storage.js), so the
-- backend can move it to the server without changing the product rules.
--
-- Run it once on each Neon branch (production, then dev is branched from it).
-- It is safe to run again: every object is created only if it is missing.

-- Accounts (spec §4). Passwords are hashed on the server (e.g. bcrypt/argon2);
-- the plain password is never stored.
CREATE TABLE IF NOT EXISTS users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email           text NOT NULL UNIQUE CHECK (email = lower(email) AND position('@' IN email) > 1),
  name            text NOT NULL DEFAULT '' CHECK (length(name) <= 40),
  password_hash   text NOT NULL,
  notifications   boolean NOT NULL DEFAULT true,          -- each user chooses (spec §4)
  lang            text NOT NULL DEFAULT 'he' CHECK (lang IN ('he', 'en', 'ar', 'ru')),
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Scanned receipts (spec §15.2–15.3). Kept to measure how well OCR works.
CREATE TABLE IF NOT EXISTS receipts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scanned_at      timestamptz NOT NULL,
  confirmed_at    timestamptz,                             -- null until the user approves the items
  review_seconds  integer CHECK (review_seconds >= 0),
  recognized      integer NOT NULL DEFAULT 0 CHECK (recognized >= 0),
  removed         integer NOT NULL DEFAULT 0 CHECK (removed >= 0)
);

-- The personal inventory (spec §6, §15.4–15.7).
CREATE TABLE IF NOT EXISTS items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  quantity        numeric(10, 3) NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  unit            text NOT NULL DEFAULT 'pcs' CHECK (unit IN ('pcs', 'g', 'kg', 'ml', 'l', 'pack')),
  price           numeric(10, 2) CHECK (price >= 0),
  expiry_date     date,
  -- "Use by" (safety) vs "Best before" (quality) — spec §7.
  date_type       text NOT NULL DEFAULT 'use_by' CHECK (date_type IN ('use_by', 'best_before')),
  -- Who set the date. 'estimated' is reserved for later AI estimates and must
  -- never be shown as a certain date (spec §5).
  date_source     text CHECK (date_source IN ('user', 'estimated')),
  source          text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'receipt')),
  receipt_id      uuid REFERENCES receipts(id) ON DELETE SET NULL,
  notified_soon   boolean NOT NULL DEFAULT false,          -- reminder 3 days before was sent
  notified_today  boolean NOT NULL DEFAULT false,          -- reminder on the day was sent
  last_qty_check  timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  -- A date and its source go together.
  CHECK ((expiry_date IS NULL) = (date_source IS NULL))
);
-- Items are never deleted automatically when they expire (spec §15.8):
-- there is deliberately no job or trigger that removes expired rows.
CREATE INDEX IF NOT EXISTS items_user_expiry ON items (user_id, expiry_date);

-- Items the user finished, with the optional reason (spec §6).
CREATE TABLE IF NOT EXISTS history (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id         uuid,                                    -- the item row is gone by then
  name            text NOT NULL,
  quantity        numeric(10, 3) NOT NULL,
  unit            text NOT NULL,
  price           numeric(10, 2),
  outcome         text NOT NULL CHECK (outcome IN ('consumed', 'thrown')),
  at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS history_user_at ON history (user_id, at DESC);

-- Expiry reminders shown in the app (spec §15.8).
CREATE TABLE IF NOT EXISTS notifications (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id         uuid REFERENCES items(id) ON DELETE SET NULL,
  item_name       text NOT NULL,
  kind            text NOT NULL CHECK (kind IN ('soon', 'today')),
  days            integer NOT NULL,
  read            boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_created ON notifications (user_id, created_at DESC);
