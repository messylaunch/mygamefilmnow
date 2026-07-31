-- =============================================================================
-- GameFilmNow — canonical schema (PostgreSQL / Supabase)
-- schema version 1.0.0   ·   pairs with schema/types.js and canonical.schema.json
--
-- This is the fix for the season/tournament silo problem in GAMEPLAN.md §4:
--
--     organization
--       └─ team                     "Lakeland Eagles"
--            └─ squad               "12U" — players attach HERE, per season
--                 └─ event_squads   the squad's entry in a SEASON or a TOURNAMENT
--                      └─ games     every game belongs to exactly ONE event
--
-- A team's page can therefore show season games and tournament games together,
-- because both hang off the same squad through the same join table.
--
-- IDENTITY / IDEMPOTENCY
--   Every table has a uuid PK that the migration computes deterministically
--   (UUIDv5 over the natural key — see src/lib/ids.js) plus a `natural_key`
--   text column with a UNIQUE constraint. Loading is therefore:
--       INSERT ... ON CONFLICT (natural_key) DO UPDATE SET ...
--   Re-running the whole pipeline updates rows in place and can never
--   duplicate them. That is the direct fix for "it did not convert/overwrite".
--
-- PROVENANCE
--   source_system/source_type/source_id/source_url record where each row came
--   from; `confidence` is 1.0 for facts read straight out of WordPress and
--   lower for anything a resolver inferred. `content_hash` powers change
--   detection between runs.
--
-- Apply with:  psql "$DATABASE_URL" -f schema/canonical.sql
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS citext;     -- case-insensitive email

-- -----------------------------------------------------------------------------
-- Shared columns, as a reminder rather than as inheritance (Supabase-friendly):
--   id             uuid  PK, deterministic UUIDv5
--   natural_key    text  UNIQUE, the dedupe key
--   source_system  text  'wp' | 'woo' | 'wxr' | 'sqldump' | 'csv' | 'manual'
--   source_type    text  e.g. 'gfn_team', 'product', 'shop_order'
--   source_id      text  the WordPress/Woo primary key, as text
--   source_url     text  the old permalink (feeds the redirect map)
--   confidence     numeric(4,3)
--   content_hash   text
--   created_at / updated_at  timestamptz
-- -----------------------------------------------------------------------------


-- =============================================================================
-- ORGANIZATIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS organizations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key    text NOT NULL,
  name           text NOT NULL,
  slug           text NOT NULL,
  kind           text NOT NULL DEFAULT 'league',
  city           text,
  state          char(2),
  website        text,
  source_system  text,
  source_type    text,
  source_id      text,
  source_url     text,
  confidence     numeric(4,3) NOT NULL DEFAULT 1.0,
  content_hash   text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organizations_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT organizations_slug_uq        UNIQUE (slug),
  CONSTRAINT organizations_kind_ck        CHECK (kind IN ('league','program','school','association')),
  CONSTRAINT organizations_confidence_ck  CHECK (confidence >= 0 AND confidence <= 1)
);
COMMENT ON TABLE  organizations IS 'A league, an independent program, a school, or an association. The top of the spine. Games and teams that have no discoverable league land under the configured fallback organization rather than being orphaned.';
COMMENT ON COLUMN organizations.natural_key IS 'slug. Upsert target.';


-- =============================================================================
-- USERS  (created before teams so coach/owner FKs resolve in one pass)
-- =============================================================================
CREATE TABLE IF NOT EXISTS users (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key        text NOT NULL,
  email              citext,
  phone              text,
  first_name         text,
  last_name          text,
  display_name       text,
  password_hash      text,
  password_scheme    text NOT NULL DEFAULT 'none',
  city               text,
  state              char(2),
  is_minor           boolean NOT NULL DEFAULT false,
  parent_user_id     uuid,
  marketing_opt_in   boolean NOT NULL DEFAULT false,
  sms_opt_in         boolean NOT NULL DEFAULT false,
  suppress_notifications boolean NOT NULL DEFAULT true,
  ghl_contact_id     text,
  wp_user_id         bigint,
  last_login_at      timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  source_system      text,
  source_type        text,
  source_id          text,
  source_url         text,
  confidence         numeric(4,3) NOT NULL DEFAULT 1.0,
  content_hash       text,
  CONSTRAINT users_natural_key_uq   UNIQUE (natural_key),
  CONSTRAINT users_email_uq         UNIQUE (email),
  CONSTRAINT users_wp_user_id_uq    UNIQUE (wp_user_id),
  CONSTRAINT users_password_scheme_ck CHECK (password_scheme IN ('phpass','wp_bcrypt','bcrypt','md5','none')),
  CONSTRAINT users_parent_fk        FOREIGN KEY (parent_user_id) REFERENCES users(id)
                                    ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED,
  -- A minor must not be reachable directly. Everything routes through a parent.
  CONSTRAINT users_minor_needs_parent_ck CHECK (NOT is_minor OR parent_user_id IS NOT NULL OR confidence < 1.0),
  CONSTRAINT users_confidence_ck    CHECK (confidence >= 0 AND confidence <= 1)
);
COMMENT ON TABLE  users IS 'One account, many hats (roles live in user_roles). Migrated accounts keep their WordPress password hash so nobody is forced to reset.';
COMMENT ON COLUMN users.password_hash IS 'Verbatim WordPress hash. $P$/$H$ = phpass (verify in app, see lib/hash.js). $wp$2y$ = WP 6.8 bcrypt over base64(hmac-sha384(password,''wp-sha384'')). 32 hex = legacy bare md5 — force a re-hash on first login.';
COMMENT ON COLUMN users.suppress_notifications IS 'Rule 5: TRUE on every migrated row. The launch announcement is a separate, deliberate step — nothing here may fire an email or SMS.';
COMMENT ON COLUMN users.is_minor IS 'Set by the migration when a display name looks like a child or a Player Pass is attached. Minors are never emailed; the parent is.';

CREATE INDEX IF NOT EXISTS users_parent_idx ON users(parent_user_id) WHERE parent_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_source_idx ON users(source_system, source_type, source_id);
CREATE INDEX IF NOT EXISTS users_name_idx   ON users(lower(display_name));


-- =============================================================================
-- USER ROLES  (scoped: global, or per team / squad / event)
-- =============================================================================
CREATE TABLE IF NOT EXISTS user_roles (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key   text NOT NULL,
  user_id       uuid NOT NULL,
  role          text NOT NULL,
  scope_type    text NOT NULL DEFAULT 'global',
  scope_id      uuid,
  granted_at    timestamptz NOT NULL DEFAULT now(),
  source_system text,
  source_type   text,
  source_id     text,
  confidence    numeric(4,3) NOT NULL DEFAULT 1.0,
  CONSTRAINT user_roles_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT user_roles_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT user_roles_role_ck CHECK (role IN ('gfn_admin','editor','recorder','uploader','coach','player','parent','fan','scout')),
  CONSTRAINT user_roles_scope_type_ck CHECK (scope_type IN ('global','team','squad','event')),
  CONSTRAINT user_roles_scope_id_ck   CHECK ((scope_type = 'global') = (scope_id IS NULL))
);
COMMENT ON TABLE user_roles IS 'One person can be coach of one squad, parent of a player, and a fan of another team — all at once. WordPress roles map here: administrator->gfn_admin, shop_manager->editor, gfn_coach->coach, customer/subscriber->fan.';

CREATE INDEX IF NOT EXISTS user_roles_user_idx  ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS user_roles_scope_idx ON user_roles(scope_type, scope_id);


-- =============================================================================
-- TEAMS
-- =============================================================================
CREATE TABLE IF NOT EXISTS teams (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key      text NOT NULL,
  org_id           uuid,
  name             text NOT NULL,
  slug             text NOT NULL,
  city             text,
  state            char(2),
  color_primary    text,
  color_secondary  text,
  abbr             text,
  logo_url         text,
  home_venue       text,
  source_system    text,
  source_type      text,
  source_id        text,
  source_url       text,
  confidence       numeric(4,3) NOT NULL DEFAULT 1.0,
  content_hash     text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teams_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT teams_org_slug_uq    UNIQUE (org_id, slug),
  -- Losing a league must not delete the team; it becomes independent.
  CONSTRAINT teams_org_fk         FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE SET NULL,
  CONSTRAINT teams_color1_ck      CHECK (color_primary   IS NULL OR color_primary   ~ '^#[0-9a-fA-F]{6}$'),
  CONSTRAINT teams_color2_ck      CHECK (color_secondary IS NULL OR color_secondary ~ '^#[0-9a-fA-F]{6}$'),
  CONSTRAINT teams_confidence_ck  CHECK (confidence >= 0 AND confidence <= 1)
);
COMMENT ON TABLE  teams IS 'The club/program identity, WITHOUT an age group. "Winter Haven Storm" is ONE team with a 10U squad and a 12U squad. "Lakeland Dreadnaughts" (HS) and "Lakeland Little League Dreadnaughts" are TWO teams — see the match guards in src/lib/text.js.';
COMMENT ON COLUMN teams.natural_key IS 'org_id|slug. Two teams with the same name in different organizations stay distinct.';

CREATE INDEX IF NOT EXISTS teams_org_idx  ON teams(org_id);
CREATE INDEX IF NOT EXISTS teams_name_idx ON teams(lower(name));


-- =============================================================================
-- SQUADS  (team + division + season) — players attach HERE
-- =============================================================================
CREATE TABLE IF NOT EXISTS squads (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key       text NOT NULL,
  team_id           uuid NOT NULL,
  division_label    text NOT NULL,
  division_key      text NOT NULL,
  division_age_min  smallint,
  division_age_max  smallint,
  division_level    text,
  division_grade    smallint,
  season_year       smallint,
  gender            text NOT NULL DEFAULT 'unknown',
  sport             text NOT NULL DEFAULT 'baseball',
  slug              text NOT NULL,
  source_system     text,
  source_type       text,
  source_id         text,
  source_url        text,
  confidence        numeric(4,3) NOT NULL DEFAULT 1.0,
  content_hash      text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT squads_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT squads_identity_uq    UNIQUE (team_id, division_key, season_year),
  CONSTRAINT squads_team_fk        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  CONSTRAINT squads_gender_ck      CHECK (gender IN ('boys','girls','coed','unknown')),
  CONSTRAINT squads_age_ck         CHECK (division_age_min IS NULL OR division_age_max IS NULL
                                          OR division_age_min <= division_age_max),
  CONSTRAINT squads_year_ck        CHECK (season_year IS NULL OR (season_year BETWEEN 1990 AND 2100)),
  CONSTRAINT squads_confidence_ck  CHECK (confidence >= 0 AND confidence <= 1)
);
COMMENT ON TABLE  squads IS 'A team''s age group for a season. THE fix for the division tangle: "12U", "12-U", "12 and Under" and "12u" all normalize to division_key ''12u'' and collapse into one squad.';
COMMENT ON COLUMN squads.division_label IS 'What the source actually said, kept verbatim for display and for auditing a bad merge.';
COMMENT ON COLUMN squads.division_key   IS 'Canonical form: 12u, 10u, varsity, jv, majors, minors, coach-pitch, g8 (8th grade). Part of the uniqueness constraint.';
COMMENT ON COLUMN squads.season_year    IS 'NULL means the source never said. Distinct season years are distinct squads — a 2025 12U roster is not a 2026 12U roster.';

CREATE INDEX IF NOT EXISTS squads_team_idx ON squads(team_id);
CREATE INDEX IF NOT EXISTS squads_div_idx  ON squads(division_key, season_year);


-- =============================================================================
-- PLAYER PROFILES  (roster rows; user_id NULL = no account yet)
-- =============================================================================
CREATE TABLE IF NOT EXISTS player_profiles (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key    text NOT NULL,
  user_id        uuid,
  squad_id       uuid NOT NULL,
  jersey_number  text,
  position       text,
  display_name   text NOT NULL,
  consent_status text NOT NULL DEFAULT 'pending',
  source_system  text,
  source_type    text,
  source_id      text,
  confidence     numeric(4,3) NOT NULL DEFAULT 1.0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT player_profiles_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT player_profiles_user_fk  FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE SET NULL,
  CONSTRAINT player_profiles_squad_fk FOREIGN KEY (squad_id) REFERENCES squads(id) ON DELETE CASCADE,
  CONSTRAINT player_profiles_consent_ck CHECK (consent_status IN ('not_required','pending','granted','revoked'))
);
COMMENT ON TABLE  player_profiles IS 'A roster entry. Exists even when the kid has no login, so film-room tagging works from day one. Kids never receive outbound messages — see users.suppress_notifications.';
COMMENT ON COLUMN player_profiles.consent_status IS 'No consent, no film room. Migrated rows land as ''pending'' unless the source proves otherwise.';

CREATE INDEX IF NOT EXISTS player_profiles_squad_idx ON player_profiles(squad_id);
CREATE INDEX IF NOT EXISTS player_profiles_user_idx  ON player_profiles(user_id) WHERE user_id IS NOT NULL;


-- =============================================================================
-- EVENTS  (season OR tournament — one table, one spine)
-- =============================================================================
CREATE TABLE IF NOT EXISTS events (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key        text NOT NULL,
  org_id             uuid,
  kind               text NOT NULL,
  name               text NOT NULL,
  slug               text NOT NULL,
  season_year        smallint,
  start_date         date,
  end_date           date,
  venue              text,
  bracket_photo_url  text,
  source_system      text,
  source_type        text,
  source_id          text,
  source_url         text,
  confidence         numeric(4,3) NOT NULL DEFAULT 1.0,
  content_hash       text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT events_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT events_slug_uq        UNIQUE (org_id, kind, slug),
  CONSTRAINT events_org_fk         FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE SET NULL,
  CONSTRAINT events_kind_ck        CHECK (kind IN ('season','tournament')),
  CONSTRAINT events_dates_ck       CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date),
  CONSTRAINT events_confidence_ck  CHECK (confidence >= 0 AND confidence <= 1)
);
COMMENT ON TABLE  events IS 'Seasons and tournaments in ONE table. This is the specific thing the old site got wrong: they were separate silos, so a team''s tournament games were invisible from its season page.';
COMMENT ON COLUMN events.bracket_photo_url IS 'Tournaments are organized by rounds/days, never auto-brackets. Snap a photo of the paper bracket and upload it — that is the whole feature.';

CREATE INDEX IF NOT EXISTS events_org_idx  ON events(org_id);
CREATE INDEX IF NOT EXISTS events_kind_idx ON events(kind, season_year);


-- =============================================================================
-- EVENT_SQUADS  (a squad's participation, and its pass pricing, per event)
-- =============================================================================
CREATE TABLE IF NOT EXISTS event_squads (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key                 text NOT NULL,
  event_id                    uuid NOT NULL,
  squad_id                    uuid NOT NULL,
  tournament_pass_price_cents integer,
  team_pass_price_cents       integer,
  seed                        smallint,
  source_system               text,
  source_type                 text,
  source_id                   text,
  confidence                  numeric(4,3) NOT NULL DEFAULT 1.0,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT event_squads_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT event_squads_pair_uq  UNIQUE (event_id, squad_id),
  CONSTRAINT event_squads_event_fk FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  CONSTRAINT event_squads_squad_fk FOREIGN KEY (squad_id) REFERENCES squads(id) ON DELETE CASCADE,
  CONSTRAINT event_squads_tp_ck    CHECK (tournament_pass_price_cents IS NULL OR tournament_pass_price_cents >= 0),
  CONSTRAINT event_squads_mp_ck    CHECK (team_pass_price_cents       IS NULL OR team_pass_price_cents       >= 0)
);
COMMENT ON TABLE event_squads IS 'The join that makes a team page show season AND tournament games together. Tournament pass price is per-squad, set when the tournament is created.';

CREATE INDEX IF NOT EXISTS event_squads_squad_idx ON event_squads(squad_id);


-- =============================================================================
-- EVENT_ROUNDS  (tournaments = rounds/days; NEVER auto-brackets)
-- =============================================================================
CREATE TABLE IF NOT EXISTS event_rounds (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key   text NOT NULL,
  event_id      uuid NOT NULL,
  label         text NOT NULL,
  day_index     smallint,
  round_date    date,
  sort          integer NOT NULL DEFAULT 0,
  source_system text,
  source_type   text,
  source_id     text,
  confidence    numeric(4,3) NOT NULL DEFAULT 1.0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT event_rounds_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT event_rounds_label_uq UNIQUE (event_id, label),
  CONSTRAINT event_rounds_event_fk FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);
COMMENT ON TABLE  event_rounds IS 'Named rounds/days inside a tournament, e.g. "Round 1 - Sat Jun 27". Deliberately dumb: no seeding tree, no winner propagation. The owner asked for rounds and a bracket photo, not a bracket engine.';
COMMENT ON COLUMN event_rounds.day_index IS 'Groups rounds played on the same calendar day so the UI can bucket them.';

CREATE INDEX IF NOT EXISTS event_rounds_event_idx ON event_rounds(event_id, sort);


-- =============================================================================
-- GAMES
-- =============================================================================
CREATE TABLE IF NOT EXISTS games (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key          text NOT NULL,
  event_id             uuid NOT NULL,
  round_id             uuid,
  home_squad_id        uuid NOT NULL,
  away_squad_id        uuid,
  away_name_text       text,
  slug                 text NOT NULL,
  title                text,
  starts_at            timestamptz,
  time_is_estimated    boolean NOT NULL DEFAULT false,
  venue                text,
  status               text NOT NULL DEFAULT 'scheduled',
  home_score           smallint,
  away_score           smallint,
  stream_window_start  timestamptz,
  stream_window_end    timestamptz,
  is_stream_enabled    boolean NOT NULL DEFAULT false,
  is_recording_enabled boolean NOT NULL DEFAULT false,
  source_system        text,
  source_type          text,
  source_id            text,
  source_url           text,
  confidence           numeric(4,3) NOT NULL DEFAULT 1.0,
  content_hash         text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT games_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT games_event_fk FOREIGN KEY (event_id)      REFERENCES events(id)       ON DELETE CASCADE,
  CONSTRAINT games_round_fk FOREIGN KEY (round_id)      REFERENCES event_rounds(id) ON DELETE SET NULL,
  CONSTRAINT games_home_fk  FOREIGN KEY (home_squad_id) REFERENCES squads(id)       ON DELETE CASCADE,
  CONSTRAINT games_away_fk  FOREIGN KEY (away_squad_id) REFERENCES squads(id)       ON DELETE SET NULL,
  CONSTRAINT games_status_ck CHECK (status IN ('scheduled','live','processing','published','cancelled')),
  -- An opponent is either a GFN squad or free text. Never neither.
  CONSTRAINT games_opponent_ck CHECK (away_squad_id IS NOT NULL OR away_name_text IS NOT NULL),
  CONSTRAINT games_not_self_ck CHECK (away_squad_id IS NULL OR away_squad_id <> home_squad_id),
  CONSTRAINT games_window_ck   CHECK (stream_window_start IS NULL OR stream_window_end IS NULL
                                      OR stream_window_end > stream_window_start),
  CONSTRAINT games_stream_needs_window_ck CHECK (NOT is_stream_enabled OR stream_window_start IS NOT NULL),
  CONSTRAINT games_score_ck    CHECK ((home_score IS NULL) = (away_score IS NULL)),
  CONSTRAINT games_confidence_ck CHECK (confidence >= 0 AND confidence <= 1)
);
COMMENT ON TABLE  games IS 'Exactly ONE event per game. A squad + a free-text opponent covers non-GFN teams — those show as plain text in the UI and are not purchasable, which answers "which teams are actually on GFN?".';
COMMENT ON COLUMN games.away_name_text IS 'Non-GFN opponent, or "TBD". Set when away_squad_id is NULL.';
COMMENT ON COLUMN games.time_is_estimated IS 'TRUE when the source gave a date but no time and the pipeline supplied a default. Surfaces in the review report so the owner can fix real kickoff times.';
COMMENT ON COLUMN games.stream_window_end IS 'The live-stream product comes OFF sale here, automatically, and the page forwards buyers to the recording. No more manual takedowns.';

CREATE INDEX IF NOT EXISTS games_event_idx  ON games(event_id, starts_at);
CREATE INDEX IF NOT EXISTS games_home_idx   ON games(home_squad_id, starts_at DESC);
CREATE INDEX IF NOT EXISTS games_away_idx   ON games(away_squad_id, starts_at DESC) WHERE away_squad_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS games_status_idx ON games(status, starts_at);
CREATE INDEX IF NOT EXISTS games_window_idx ON games(stream_window_start, stream_window_end) WHERE is_stream_enabled;


-- =============================================================================
-- MEDIA ASSETS
-- =============================================================================
CREATE TABLE IF NOT EXISTS media_assets (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key     text NOT NULL,
  game_id         uuid NOT NULL,
  kind            text NOT NULL,
  provider_id     text,
  url             text NOT NULL,
  role            text NOT NULL,
  duration_s      integer,
  start_offset_s  integer,
  visibility      text NOT NULL DEFAULT 'entitled',
  is_dead_link    boolean NOT NULL DEFAULT false,
  checked_at      timestamptz,
  source_system   text,
  source_type     text,
  source_id       text,
  confidence      numeric(4,3) NOT NULL DEFAULT 1.0,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_assets_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT media_assets_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  CONSTRAINT media_assets_kind_ck CHECK (kind IN ('youtube','vimeo','bunny_vod','bunny_live','file','other')),
  CONSTRAINT media_assets_role_ck CHECK (role IN ('full_recording','live_stream','clip','highlight','thumbnail','bracket_photo')),
  CONSTRAINT media_assets_vis_ck  CHECK (visibility IN ('public','unlisted','private','entitled')),
  CONSTRAINT media_assets_dur_ck  CHECK (duration_s IS NULL OR duration_s >= 0)
);
COMMENT ON TABLE  media_assets IS 'Where the film lives. YouTube links arrive in every shape (watch?v=, youtu.be/, /embed/, /live/, with &t= and &list=); provider_id holds the extracted video id so the same video under two URLs is one asset.';
COMMENT ON COLUMN media_assets.visibility IS '''entitled'' = only buyers/pass-holders can play it. Unlisted YouTube links migrate as ''unlisted'' and should be moved to signed Bunny URLs in Phase 1.';
COMMENT ON COLUMN media_assets.is_dead_link IS 'Set by the optional link-check pass. Dead links are kept, never deleted — the owner decides what to re-upload.';

CREATE INDEX IF NOT EXISTS media_assets_game_idx     ON media_assets(game_id, role);
CREATE INDEX IF NOT EXISTS media_assets_provider_idx ON media_assets(kind, provider_id);


-- =============================================================================
-- PRODUCTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS products (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key        text NOT NULL,
  kind               text NOT NULL,
  slug               text NOT NULL,
  name               text NOT NULL,
  game_id            uuid,
  squad_id           uuid,
  event_id           uuid,
  parent_product_id  uuid,
  sku                text,
  price_cents        integer,
  currency           char(3) NOT NULL DEFAULT 'USD',
  on_sale_from       timestamptz,
  on_sale_until      timestamptz,
  active             boolean NOT NULL DEFAULT true,
  source_system      text,
  source_type        text,
  source_id          text,
  source_url         text,
  confidence         numeric(4,3) NOT NULL DEFAULT 1.0,
  content_hash       text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT products_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT products_slug_uq        UNIQUE (slug),
  CONSTRAINT products_game_fk   FOREIGN KEY (game_id)  REFERENCES games(id)  ON DELETE CASCADE,
  CONSTRAINT products_squad_fk  FOREIGN KEY (squad_id) REFERENCES squads(id) ON DELETE CASCADE,
  CONSTRAINT products_event_fk  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  CONSTRAINT products_parent_fk FOREIGN KEY (parent_product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT products_kind_ck   CHECK (kind IN ('live_stream','recording','bundle','team_pass','tournament_pass',
                                                'player_pass','highlight_mode','merch','sponsor','other')),
  CONSTRAINT products_price_ck  CHECK (price_cents IS NULL OR price_cents >= 0),
  CONSTRAINT products_window_ck CHECK (on_sale_from IS NULL OR on_sale_until IS NULL OR on_sale_until > on_sale_from),
  -- Per-game products must point at a game; passes must point at a squad or event.
  CONSTRAINT products_scope_ck  CHECK (
    (kind IN ('live_stream','recording','bundle')        AND game_id  IS NOT NULL) OR
    (kind = 'team_pass'                                  AND squad_id IS NOT NULL) OR
    (kind = 'tournament_pass'                            AND event_id IS NOT NULL) OR
    (kind IN ('player_pass','highlight_mode','merch','sponsor','other'))
  )
);
COMMENT ON TABLE  products IS 'What is for sale. Woo products link to games only through a title string on the old site, so this table is the output of the fuzzy title->game match — check confidence before trusting a row.';
COMMENT ON COLUMN products.on_sale_until IS 'For live_stream this equals the game''s stream_window_end: the product removes itself, which is the manual chore the owner wanted gone.';
COMMENT ON COLUMN products.parent_product_id IS 'Woo variable-product variations and grouped/bundle children point at their parent.';

CREATE INDEX IF NOT EXISTS products_game_idx  ON products(game_id)  WHERE game_id  IS NOT NULL;
CREATE INDEX IF NOT EXISTS products_squad_idx ON products(squad_id) WHERE squad_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS products_event_idx ON products(event_id) WHERE event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS products_kind_idx  ON products(kind, active);


-- =============================================================================
-- ORDERS + ORDER ITEMS  (purchase history carries over)
-- =============================================================================
CREATE TABLE IF NOT EXISTS orders (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key      text NOT NULL,
  user_id          uuid,
  source           text NOT NULL,
  source_order_id  text NOT NULL,
  placed_at        timestamptz,
  status           text NOT NULL,
  subtotal_cents   integer NOT NULL DEFAULT 0,
  total_cents      integer NOT NULL DEFAULT 0,
  refunded_cents   integer NOT NULL DEFAULT 0,
  currency         char(3) NOT NULL DEFAULT 'USD',
  billing_email    citext,
  billing_name     text,
  is_guest         boolean NOT NULL DEFAULT false,
  source_url       text,
  confidence       numeric(4,3) NOT NULL DEFAULT 1.0,
  content_hash     text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT orders_source_uq UNIQUE (source, source_order_id),
  -- Deleting a user must not destroy the financial record.
  CONSTRAINT orders_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT orders_source_ck CHECK (source IN ('woocommerce','stripe','manual','comp')),
  CONSTRAINT orders_status_ck CHECK (status IN ('pending','processing','on_hold','completed',
                                                'cancelled','refunded','partially_refunded','failed')),
  CONSTRAINT orders_amounts_ck CHECK (total_cents >= 0 AND subtotal_cents >= 0 AND refunded_cents >= 0),
  CONSTRAINT orders_guest_ck   CHECK (NOT is_guest OR billing_email IS NOT NULL OR confidence < 1.0)
);
COMMENT ON TABLE  orders IS 'Every historical WooCommerce order. A parent who bought a stream in 2025 must be able to press play on day one — that is what entitlements below are derived from.';
COMMENT ON COLUMN orders.is_guest IS 'Woo guest checkout: no user account. Matched to a user by billing email during resolve; unmatched guests keep the order and get an invite, never an auto-created login.';
COMMENT ON COLUMN orders.refunded_cents IS 'Positive magnitude. Full refund revokes the entitlement; partial refund does not (config.entitlements).';

CREATE INDEX IF NOT EXISTS orders_user_idx   ON orders(user_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS orders_email_idx  ON orders(billing_email);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status, placed_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key       text NOT NULL,
  order_id          uuid NOT NULL,
  product_id        uuid,
  source_line_id    text NOT NULL,
  name_text         text,
  qty               numeric(10,3) NOT NULL DEFAULT 1,
  unit_price_cents  integer NOT NULL DEFAULT 0,
  total_cents       integer NOT NULL DEFAULT 0,
  is_orphan         boolean NOT NULL DEFAULT false,
  confidence        numeric(4,3) NOT NULL DEFAULT 1.0,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_items_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT order_items_line_uq UNIQUE (order_id, source_line_id),
  CONSTRAINT order_items_order_fk   FOREIGN KEY (order_id)   REFERENCES orders(id)   ON DELETE CASCADE,
  -- Product deleted in WordPress? Keep the line, mark it orphan.
  CONSTRAINT order_items_product_fk FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  CONSTRAINT order_items_qty_ck     CHECK (qty > 0)
);
COMMENT ON COLUMN order_items.is_orphan IS 'TRUE when the purchased product no longer exists in WordPress. name_text preserves what the customer actually bought so support can still answer the phone.';

CREATE INDEX IF NOT EXISTS order_items_order_idx   ON order_items(order_id);
CREATE INDEX IF NOT EXISTS order_items_product_idx ON order_items(product_id) WHERE product_id IS NOT NULL;


-- =============================================================================
-- ENTITLEMENTS  (the "day one, it just works" table)
-- =============================================================================
CREATE TABLE IF NOT EXISTS entitlements (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key         text NOT NULL,
  user_id             uuid NOT NULL,
  scope_type          text NOT NULL,
  scope_id            uuid,
  granted_by_order_id uuid,
  granted_at          timestamptz NOT NULL DEFAULT now(),
  expires_at          timestamptz,
  source              text NOT NULL DEFAULT 'woocommerce',
  revoked_at          timestamptz,
  confidence          numeric(4,3) NOT NULL DEFAULT 1.0,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT entitlements_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT entitlements_unique_grant UNIQUE (user_id, scope_type, scope_id),
  CONSTRAINT entitlements_user_fk  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT entitlements_order_fk FOREIGN KEY (granted_by_order_id) REFERENCES orders(id) ON DELETE SET NULL,
  CONSTRAINT entitlements_scope_ck  CHECK (scope_type IN ('game','squad_season','event','player_pass','highlight_mode')),
  CONSTRAINT entitlements_source_ck CHECK (source IN ('woocommerce','stripe','manual','comp','inferred')),
  CONSTRAINT entitlements_scope_id_ck CHECK (
    (scope_type IN ('player_pass','highlight_mode')) OR scope_id IS NOT NULL
  ),
  CONSTRAINT entitlements_expiry_ck CHECK (expires_at IS NULL OR expires_at > granted_at)
);
COMMENT ON TABLE  entitlements IS 'Derived from orders. This is what the player button checks. Migrated purchases never expire (config.entitlements.neverExpire) — a 2025 buyer keeps their game forever.';
COMMENT ON COLUMN entitlements.scope_id IS 'game_id / squad_id / event_id depending on scope_type. NULL for player_pass and highlight_mode, which are account-level.';
COMMENT ON COLUMN entitlements.revoked_at IS 'Set instead of deleting, so a refund is auditable. NULL = active.';

CREATE INDEX IF NOT EXISTS entitlements_user_idx  ON entitlements(user_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS entitlements_scope_idx ON entitlements(scope_type, scope_id) WHERE revoked_at IS NULL;


-- =============================================================================
-- FOLLOWS + FAMILY LINKS
-- =============================================================================
CREATE TABLE IF NOT EXISTS follows (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key text NOT NULL,
  user_id     uuid NOT NULL,
  target_type text NOT NULL,
  target_id   uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  confidence  numeric(4,3) NOT NULL DEFAULT 1.0,
  CONSTRAINT follows_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT follows_unique UNIQUE (user_id, target_type, target_id),
  CONSTRAINT follows_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT follows_target_ck CHECK (target_type IN ('team','squad','player'))
);
COMMENT ON TABLE follows IS 'Drives the "because you follow Zachary Riddle" feed. target_id is polymorphic (teams/squads/player_profiles), so no FK — the load stage validates it.';

CREATE TABLE IF NOT EXISTS family_links (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  natural_key      text NOT NULL,
  user_id          uuid NOT NULL,
  relative_user_id uuid NOT NULL,
  relationship     text,
  status           text NOT NULL DEFAULT 'pending',
  created_at       timestamptz NOT NULL DEFAULT now(),
  confidence       numeric(4,3) NOT NULL DEFAULT 1.0,
  CONSTRAINT family_links_natural_key_uq UNIQUE (natural_key),
  CONSTRAINT family_links_pair_uq UNIQUE (user_id, relative_user_id),
  CONSTRAINT family_links_user_fk     FOREIGN KEY (user_id)          REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT family_links_relative_fk FOREIGN KEY (relative_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT family_links_status_ck   CHECK (status IN ('pending','active','declined','revoked')),
  CONSTRAINT family_links_not_self_ck CHECK (user_id <> relative_user_id)
);
COMMENT ON TABLE family_links IS 'The family list. Migrated links land as ''pending'' — confirming a family relationship would require notifying people, and this migration sends nothing.';


-- =============================================================================
-- REDIRECTS  (old WordPress URLs keep working)
-- =============================================================================
CREATE TABLE IF NOT EXISTS redirects (
  old_path     text PRIMARY KEY,
  new_path     text NOT NULL,
  status_code  smallint NOT NULL DEFAULT 301,
  note         text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT redirects_status_ck CHECK (status_code IN (301,302,307,308,410))
);
COMMENT ON TABLE redirects IS 'Every old permalink -> its new GFN URL. Also emitted as out/redirects.csv and as .htaccess / Nginx / Vercel formats so it can be deployed wherever www ends up pointing.';


-- =============================================================================
-- IDMAP  (the source -> target ledger; THE idempotency record)
-- =============================================================================
CREATE TABLE IF NOT EXISTS idmap (
  id            bigserial PRIMARY KEY,
  source_system text NOT NULL,
  source_type   text NOT NULL,
  source_id     text NOT NULL,
  target_type   text NOT NULL,
  target_id     uuid NOT NULL,
  content_hash  text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT idmap_source_uq UNIQUE (source_system, source_type, source_id)
);
COMMENT ON TABLE idmap IS 'One row per SOURCE record. Many source rows may point at one target (that is a merge). Re-running the pipeline looks here first, so nothing is ever inserted twice — this is the concrete fix for the previous attempt that "did not convert/overwrite".';

CREATE INDEX IF NOT EXISTS idmap_target_idx ON idmap(target_type, target_id);


-- =============================================================================
-- MIGRATION ISSUES  (the punch list the owner actually reads)
-- =============================================================================
CREATE TABLE IF NOT EXISTS migration_issues (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  severity      text NOT NULL,
  area          text NOT NULL,
  source_ref    text,
  message       text NOT NULL,
  suggested_fix text,
  context       jsonb,
  resolved      boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT migration_issues_severity_ck CHECK (severity IN ('blocker','warn','info'))
);
COMMENT ON TABLE migration_issues IS 'blocker = go-live is unsafe until a human decides. warn = migrated, but verify. info = a note. Rendered into out/report.html grouped by area.';

CREATE INDEX IF NOT EXISTS migration_issues_sev_idx ON migration_issues(severity, area) WHERE NOT resolved;


-- =============================================================================
-- updated_at maintenance
-- =============================================================================
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['organizations','users','teams','squads','player_profiles','events',
                           'games','media_assets','products','orders']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_set_updated_at', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
                   t || '_set_updated_at', t);
  END LOOP;
END $$;


-- =============================================================================
-- Convenience views (read models the store and film room actually query)
--
-- DROP then CREATE, not CREATE OR REPLACE: Postgres refuses to REPLACE a view
-- whose column list has changed, which would make re-running this file fail the
-- moment a column is added. This file must stay re-appliable.
-- =============================================================================

-- Everything a team page needs: season AND tournament games, one list.
DROP VIEW IF EXISTS v_squad_schedule;
CREATE VIEW v_squad_schedule AS
SELECT
  s.id                AS squad_id,
  t.id                AS team_id,
  t.name              AS team_name,
  s.division_label,
  s.season_year,
  e.id                AS event_id,
  e.kind              AS event_kind,
  e.name              AS event_name,
  r.label             AS round_label,
  g.id                AS game_id,
  g.starts_at,
  g.time_is_estimated,
  g.status,
  -- The division matters in the label: "Winter Haven Storm 12U" is a different
  -- opponent from "Winter Haven Storm 10U", even though it is the same team.
  COALESCE(NULLIF(TRIM(CONCAT_WS(' ', aw.name, asq.division_label)), ''), g.away_name_text) AS opponent,
  (g.away_squad_id IS NOT NULL)       AS opponent_is_on_gfn,
  g.away_squad_id     AS opponent_squad_id,
  g.home_score, g.away_score,
  g.is_stream_enabled, g.stream_window_start, g.stream_window_end
FROM squads s
JOIN teams  t ON t.id = s.team_id
JOIN games  g ON g.home_squad_id = s.id OR g.away_squad_id = s.id
JOIN events e ON e.id = g.event_id
LEFT JOIN event_rounds r ON r.id = g.round_id
LEFT JOIN squads asq ON asq.id = g.away_squad_id
LEFT JOIN teams  aw  ON aw.id = asq.team_id;
COMMENT ON VIEW v_squad_schedule IS 'One query behind "where are my tournament games?" — season and tournament rows side by side, grouped by event.';

-- What a given user can watch right now.
DROP VIEW IF EXISTS v_user_access;
CREATE VIEW v_user_access AS
SELECT
  en.user_id,
  g.id AS game_id,
  en.scope_type,
  en.granted_at,
  o.source_order_id
FROM entitlements en
LEFT JOIN orders o ON o.id = en.granted_by_order_id
JOIN games g ON (
     (en.scope_type = 'game'         AND g.id = en.scope_id)
  OR (en.scope_type = 'squad_season' AND (g.home_squad_id = en.scope_id OR g.away_squad_id = en.scope_id))
  OR (en.scope_type = 'event'        AND g.event_id = en.scope_id)
)
WHERE en.revoked_at IS NULL
  AND (en.expires_at IS NULL OR en.expires_at > now());
COMMENT ON VIEW v_user_access IS 'Day-one proof that purchase history carried over: every (user, game) pair that a migrated order unlocks.';

COMMIT;
