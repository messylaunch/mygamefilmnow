/* Customer database (Postgres on Neon — see docs/DATABASE-PLAN.md).
   Connection: env DATABASE_URL (set by the Neon integration; POSTGRES_URL also works).
   Tables are created on first use, so a new empty database just works. */
const { Pool } = require('pg');

/* also accepts a prefixed name (Vercel's "custom prefix" when connecting, e.g. STORAGE_DATABASE_URL) */
const URL_ = process.env.DATABASE_URL || process.env.POSTGRES_URL ||
  process.env[Object.keys(process.env).find(k => /_DATABASE_URL$/.test(k)) || Object.keys(process.env).find(k => /_POSTGRES_URL$/.test(k)) || ''] || '';
let pool = null, ready = null;

const SCHEMA_VERSION = 4;
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS gfn_meta (k text PRIMARY KEY, v text NOT NULL)`,
  /* people — role: fan | player (a parent/guardian family account) | coach | scout | admin.
     Only staff (or a purchase) change role; a customer can't make themselves a coach. */
  `CREATE TABLE IF NOT EXISTS accounts (
     id text PRIMARY KEY, email text NOT NULL UNIQUE, name text NOT NULL, phone text NOT NULL DEFAULT '',
     role text NOT NULL DEFAULT 'fan', coach_of text[] NOT NULL DEFAULT '{}', title text NOT NULL DEFAULT '',
     pw_hash text NOT NULL, pw_salt text NOT NULL DEFAULT '', pw_kind text NOT NULL DEFAULT 'scrypt',
     wp_user_id bigint, email_verified_at timestamptz, last_login_at timestamptz, disabled_at timestamptz,
     created_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS devices (
     id text NOT NULL, account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     name text NOT NULL DEFAULT 'Device', icon text NOT NULL DEFAULT '💻',
     created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(), removed_at timestamptz,
     PRIMARY KEY (account_id, id))`,
  `CREATE TABLE IF NOT EXISTS sessions (
     id text PRIMARY KEY, account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, device_id text NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, revoked_at timestamptz)`,
  `CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account_id)`,
  `CREATE TABLE IF NOT EXISTS follows (
     account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, target text NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (account_id, target))`,
  /* money — written only by the Stripe webhook, a staff grant or the old-site import (Phase 2/4), never by a browser */
  `CREATE TABLE IF NOT EXISTS purchases (
     id text PRIMARY KEY, account_id text NOT NULL REFERENCES accounts(id), product_key text NOT NULL,
     amount_cents integer NOT NULL DEFAULT 0, source text NOT NULL, stripe_session_id text UNIQUE, wp_order_id text,
     note text NOT NULL DEFAULT '', created_by text, refunded_at timestamptz, created_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS purchases_account ON purchases(account_id)`,
  /* kids: no phone, no email, no address — everything goes to the parent */
  `CREATE TABLE IF NOT EXISTS players (
     id text PRIMARY KEY, slug text NOT NULL UNIQUE, team_id text NOT NULL, parent_account_id text NOT NULL REFERENCES accounts(id),
     status text NOT NULL DEFAULT 'consent_pending', via text NOT NULL DEFAULT '', pass_key text NOT NULL DEFAULT '',
     created_at timestamptz NOT NULL DEFAULT now())`,
  /* one-time codes that carry a sign-in to the other two sites (good for 60 seconds, once) */
  `CREATE TABLE IF NOT EXISTS handoffs (
     id text PRIMARY KEY, session_id text NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
     expires_at timestamptz NOT NULL, used_at timestamptz)`,
  `CREATE TABLE IF NOT EXISTS audit_log (
     id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), who text, action text NOT NULL, target text, detail jsonb)`,
  `CREATE INDEX IF NOT EXISTS audit_target ON audit_log(target, at)`,
  /* v2 — live games: one stream at a time per account, live chat, reports, warnings */
  `CREATE TABLE IF NOT EXISTS live_watch (
     account_id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, device_id text NOT NULL, game_id text NOT NULL,
     beat_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
     id bigserial PRIMARY KEY, game_id text NOT NULL, account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     name text NOT NULL, text text NOT NULL, at timestamptz NOT NULL DEFAULT now(), hidden_at timestamptz, hidden_why text)`,
  `CREATE INDEX IF NOT EXISTS chat_game ON chat_messages(game_id, id)`,
  `CREATE TABLE IF NOT EXISTS chat_reports (
     id bigserial PRIMARY KEY, message_id bigint NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE, reporter_id text NOT NULL,
     at timestamptz NOT NULL DEFAULT now(), ai_verdict text, ai_reason text, status text NOT NULL DEFAULT 'open',
     decided_by text, decided_at timestamptz, UNIQUE (message_id, reporter_id))`,
  `CREATE TABLE IF NOT EXISTS chat_strikes (
     account_id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, warnings integer NOT NULL DEFAULT 0,
     muted_at timestamptz, last_at timestamptz NOT NULL DEFAULT now())`,
  /* v3 — parent consent + policy acceptance record (which Terms version, when, from where) */
  `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS terms_version text`,
  `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS terms_at timestamptz`,
  `ALTER TABLE players ADD COLUMN IF NOT EXISTS privacy text NOT NULL DEFAULT 'family'`,
  `ALTER TABLE players ADD COLUMN IF NOT EXISTS display_name text NOT NULL DEFAULT ''`,
  `ALTER TABLE players ADD COLUMN IF NOT EXISTS birth_year integer`,
  `CREATE TABLE IF NOT EXISTS consents (
     id bigserial PRIMARY KEY, player_slug text NOT NULL, parent_account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     terms_version text NOT NULL, privacy text NOT NULL, under13 boolean NOT NULL, signed_name text NOT NULL,
     ip text, user_agent text, at timestamptz NOT NULL DEFAULT now())`,
  /* v4 — the parent PIN (game-day intros: only a parent can approve what goes on air). Four numbers, kept hashed */
  `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS parent_pin_hash text`,
  `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS parent_pin_salt text`,
  `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS parent_pin_fails integer NOT NULL DEFAULT 0`,
  `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS parent_pin_locked_until timestamptz`
];

function configured() { return !!URL_; }

function getPool() {
  if (!pool) {
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(URL_);
    pool = new Pool({ connectionString: URL_, max: 3, idleTimeoutMillis: 10000, ssl: local ? false : { rejectUnauthorized: false } });
  }
  return pool;
}

async function ensure() {
  if (!ready) ready = (async () => {
    const p = getPool();
    let v = 0;
    try { const r = await p.query(`SELECT v FROM gfn_meta WHERE k='schema'`); v = r.rows[0] ? +r.rows[0].v : 0; } catch (e) { v = 0; }
    if (v >= SCHEMA_VERSION) return;
    for (const s of SCHEMA) await p.query(s);
    await p.query(`INSERT INTO gfn_meta(k,v) VALUES('schema',$1) ON CONFLICT (k) DO UPDATE SET v=EXCLUDED.v`, [String(SCHEMA_VERSION)]);
  })().catch(e => { ready = null; throw e; });
  return ready;
}

async function q(text, params) { await ensure(); return (await getPool().query(text, params)).rows; }
async function one(text, params) { return (await q(text, params))[0] || null; }

module.exports = { configured, ensure, q, one };
