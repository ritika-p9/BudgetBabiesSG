-- ============================================================================
-- BudgetBabies SG — Supabase schema
-- Run this once in your Supabase project (SQL Editor → paste → Run).
-- ----------------------------------------------------------------------------
-- One table. It holds THREE layers per venue:
--   1. curated  (jsonb)      — your editorial data (age, budget, tips, tags…)
--   2. google_* columns      — auto-filled from Google Places (photo, rating,
--                              coordinates, accessibility, stroller/baby guesses)
--   3. manual_* columns      — optional human overrides that always win
-- The /api/activities function merges these into the shape the website expects.
-- ============================================================================

create table if not exists public.activities (
  id                 text primary key,         -- slug, e.g. "singapore-botanic-gardens"
  curated            jsonb not null,           -- your editorial record (see db/curated-activities.json)
  google_query       text,                     -- text used to resolve the venue on Google

  -- ---- Google Places enrichment (filled by /api/enrich) ----
  place_id           text,
  lat                double precision,
  lng                double precision,
  google_rating      numeric(2,1),             -- 0.0–5.0
  google_rating_count integer,
  google_url         text,                     -- maps.google link
  photo              text,                     -- resolved googleusercontent URL (no API key in it)
  photo_attribution  text,                     -- REQUIRED to display near the photo
  wheelchair         boolean,                  -- accessibleEntrance (good stroller proxy)

  -- ---- auto-derived from reviews + accessibility (heuristic) ----
  stroller_auto      boolean,
  stroller_evidence  text,                     -- the keyword/snippet that triggered it
  baby_auto          boolean,
  baby_evidence      text,

  -- ---- human overrides (optional; always take priority) ----
  manual_stroller    boolean,
  manual_baby        boolean,

  enriched_at        timestamptz,
  updated_at         timestamptz not null default now()
);

create index if not exists activities_place_id_idx on public.activities (place_id);

-- ---------------------------------------------------------------------------
-- Row Level Security: public can READ, only the service role can WRITE.
-- The website reads with the anon key; /api/enrich & seed use the service role.
-- ---------------------------------------------------------------------------
alter table public.activities enable row level security;

drop policy if exists "public read" on public.activities;
create policy "public read"
  on public.activities for select
  to anon
  using (true);

-- (writes use the service_role key, which bypasses RLS — no insert/update policy
--  for anon is intentional, so the public can never modify data.)
