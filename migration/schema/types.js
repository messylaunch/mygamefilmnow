/* ============================================================
   schema/types.js — the canonical GFN data model, as JS.

   Three artifacts describe the same model and MUST stay in sync:
     schema/canonical.schema.json  — validation (JSON Schema 2020-12)
     schema/canonical.sql          — the real Postgres/Supabase DDL
     schema/types.js               — this file: editor types + machine facts

   This module has ZERO imports on purpose: anything in the pipeline can
   import it without pulling in a dependency graph.
   ============================================================ */

// ---------------------------------------------------------------- enums

export const ORG_KINDS = ['league', 'program', 'school', 'association'];
export const EVENT_KINDS = ['season', 'tournament'];
export const GAME_STATUSES = ['scheduled', 'live', 'processing', 'published', 'cancelled'];
export const MEDIA_KINDS = ['youtube', 'vimeo', 'bunny_vod', 'bunny_live', 'file', 'other'];
export const MEDIA_ROLES = ['full_recording', 'live_stream', 'clip', 'highlight', 'thumbnail', 'bracket_photo'];
export const MEDIA_VISIBILITY = ['public', 'unlisted', 'private', 'entitled'];
export const PRODUCT_KINDS = [
  'live_stream', 'recording', 'bundle', 'team_pass', 'tournament_pass',
  'player_pass', 'highlight_mode', 'merch', 'sponsor', 'other',
];
/** `md5` is not in GAMEPLAN but WordPress really does still store bare md5
    hashes for pre-2.5 accounts and for some import tools. Carrying it lets
    those users log in once and be transparently re-hashed. */
export const PASSWORD_SCHEMES = ['phpass', 'wp_bcrypt', 'bcrypt', 'md5', 'none'];
export const ROLES = [
  'gfn_admin', 'editor', 'recorder', 'uploader', 'coach', 'player', 'parent', 'fan', 'scout',
];
export const SCOPE_TYPES = ['global', 'team', 'squad', 'event'];
export const ENTITLEMENT_SCOPES = ['game', 'squad_season', 'event', 'player_pass', 'highlight_mode'];
export const ENTITLEMENT_SOURCES = ['woocommerce', 'stripe', 'manual', 'comp', 'inferred'];
export const ORDER_SOURCES = ['woocommerce', 'stripe', 'manual', 'comp'];
export const ORDER_STATUSES = [
  'pending', 'processing', 'on_hold', 'completed', 'cancelled',
  'refunded', 'partially_refunded', 'failed',
];
export const FOLLOW_TARGETS = ['team', 'squad', 'player'];
export const FAMILY_LINK_STATUSES = ['pending', 'active', 'declined', 'revoked'];
export const CONSENT_STATUSES = ['not_required', 'pending', 'granted', 'revoked'];
export const GENDERS = ['boys', 'girls', 'coed', 'unknown'];
export const ISSUE_SEVERITIES = ['blocker', 'warn', 'info'];
export const SOURCE_SYSTEMS = ['wp', 'woo', 'wxr', 'sqldump', 'csv', 'manual'];

// ---------------------------------------------------------------- envelopes

/**
 * @typedef {object} SourceRef
 * @property {'wp'|'woo'|'wxr'|'sqldump'|'csv'|'manual'} system  which extractor produced this
 * @property {string} type   source-side type, e.g. 'gfn_team', 'product', 'shop_order', 'wp_users'
 * @property {string} id     source-side primary key, as a string, e.g. '1042'
 * @property {string} [url]  original permalink / REST URL, used for the redirect map
 */

/**
 * Every canonical entity carries these. `_confidence` is 1 for facts read
 * straight out of the source and < 1 for anything a resolver inferred.
 * @typedef {object} EntityMeta
 * @property {string} id            deterministic UUIDv5 from ids.entityId()
 * @property {string} natural_key   dedupe key; unique per entity table
 * @property {SourceRef|SourceRef[]} _source
 * @property {number} _confidence   0..1
 * @property {string} [content_hash]
 */

/**
 * The envelope every extractor yields. `data` is the normalized-ish payload
 * the transform stage reads; `raw` is the untouched original, kept so a
 * mis-parse can be diagnosed without re-hitting the live site.
 * @typedef {object} RawRecord
 * @property {'wp'|'woo'|'wxr'|'sqldump'|'csv'|'manual'} source
 * @property {string} type
 * @property {string} id
 * @property {string} [url]
 * @property {string} fetchedAt   ISO 8601
 * @property {object} data
 * @property {*} [raw]
 */

/**
 * @typedef {object} Issue
 * @property {'blocker'|'warn'|'info'} severity
 * @property {string} area          'extract'|'resolve:teams'|'transform:games'|...
 * @property {SourceRef|string} source_ref
 * @property {string} message
 * @property {string} [suggested_fix]
 * @property {object} [context]
 * @property {boolean} [resolved]
 */

// ---------------------------------------------------------------- entities

/**
 * @typedef {EntityMeta & {
 *   name: string, slug: string,
 *   kind: 'league'|'program'|'school'|'association',
 *   city?: string|null, state?: string|null, website?: string|null
 * }} Organization
 */

/**
 * @typedef {EntityMeta & {
 *   org_id: string|null, name: string, slug: string,
 *   city?: string|null, state?: string|null,
 *   color_primary?: string|null, color_secondary?: string|null,
 *   abbr?: string|null, logo_url?: string|null, home_venue?: string|null
 * }} Team
 */

/**
 * The structured division. `key` is what the natural key uses, so "12U",
 * "12-U" and "12 and Under" all produce key "12u" and collapse to one squad.
 * @typedef {object} DivisionNorm
 * @property {string} key        canonical slug: '12u', 'varsity', 'jv', 'majors', 'g8'
 * @property {number|null} age_min
 * @property {number|null} age_max
 * @property {string|null} level 'varsity'|'jv'|'majors'|'minors'|'coach-pitch'|...
 * @property {number|null} grade
 */

/**
 * @typedef {EntityMeta & {
 *   team_id: string, division_label: string, division_norm: DivisionNorm,
 *   season_year: number|null, gender: 'boys'|'girls'|'coed'|'unknown',
 *   sport: string, slug: string
 * }} Squad
 */

/**
 * @typedef {EntityMeta & {
 *   org_id: string|null, kind: 'season'|'tournament',
 *   name: string, slug: string,
 *   start_date: string|null, end_date: string|null,
 *   venue?: string|null, bracket_photo_url?: string|null,
 *   season_year?: number|null
 * }} GfnEvent
 */

/**
 * @typedef {EntityMeta & {
 *   event_id: string, squad_id: string,
 *   tournament_pass_price_cents?: number|null,
 *   team_pass_price_cents?: number|null,
 *   seed?: number|null
 * }} EventSquad
 */

/**
 * Tournaments are rounds/days. Never brackets. `day_index` groups rounds that
 * happen on the same calendar day; `sort` orders them inside the event.
 * @typedef {EntityMeta & {
 *   event_id: string, label: string, day_index: number|null, sort: number,
 *   round_date?: string|null
 * }} EventRound
 */

/**
 * @typedef {EntityMeta & {
 *   event_id: string, round_id: string|null,
 *   home_squad_id: string, away_squad_id: string|null, away_name_text: string|null,
 *   starts_at: string|null, time_is_estimated: boolean,
 *   venue?: string|null,
 *   status: 'scheduled'|'live'|'processing'|'published'|'cancelled',
 *   home_score: number|null, away_score: number|null,
 *   stream_window_start: string|null, stream_window_end: string|null,
 *   is_stream_enabled: boolean, is_recording_enabled: boolean,
 *   slug: string, title?: string|null
 * }} Game
 */

/**
 * @typedef {EntityMeta & {
 *   game_id: string,
 *   kind: 'youtube'|'vimeo'|'bunny_vod'|'bunny_live'|'file'|'other',
 *   provider_id: string|null, url: string,
 *   role: 'full_recording'|'live_stream'|'clip'|'highlight'|'thumbnail'|'bracket_photo',
 *   duration_s: number|null,
 *   visibility: 'public'|'unlisted'|'private'|'entitled',
 *   start_offset_s?: number|null, is_dead_link?: boolean
 * }} MediaAsset
 */

/**
 * @typedef {EntityMeta & {
 *   kind: string, slug: string, name: string,
 *   game_id: string|null, squad_id: string|null, event_id: string|null,
 *   price_cents: number|null, currency: string,
 *   on_sale_from: string|null, on_sale_until: string|null, active: boolean,
 *   parent_product_id?: string|null, sku?: string|null
 * }} Product
 */

/**
 * `password_hash` is carried over verbatim so nobody has to reset anything.
 * See lib/hash.js for how each scheme is verified on first login.
 * @typedef {EntityMeta & {
 *   email: string|null, phone: string|null,
 *   first_name: string|null, last_name: string|null, display_name: string|null,
 *   password_hash: string|null,
 *   password_scheme: 'phpass'|'wp_bcrypt'|'bcrypt'|'md5'|'none',
 *   created_at: string|null, is_minor: boolean, parent_user_id: string|null,
 *   marketing_opt_in: boolean, sms_opt_in: boolean,
 *   ghl_contact_id: string|null, wp_user_id: number|null,
 *   suppress_notifications: boolean,
 *   city?: string|null, state?: string|null
 * }} User
 */

/**
 * @typedef {EntityMeta & {
 *   user_id: string, role: string,
 *   scope_type: 'global'|'team'|'squad'|'event', scope_id: string|null
 * }} UserRole
 */

/**
 * A roster entry. `user_id` is null for players who never had an account —
 * they still need a profile so film-room tagging works on day one.
 * @typedef {EntityMeta & {
 *   user_id: string|null, squad_id: string,
 *   jersey_number: string|null, position: string|null, display_name: string,
 *   consent_status: 'not_required'|'pending'|'granted'|'revoked'
 * }} PlayerProfile
 */

/**
 * @typedef {EntityMeta & {
 *   user_id: string|null, source: 'woocommerce'|'stripe'|'manual'|'comp',
 *   source_order_id: string, placed_at: string|null, status: string,
 *   subtotal_cents: number, total_cents: number, currency: string,
 *   refunded_cents: number,
 *   billing_email?: string|null, billing_name?: string|null, is_guest: boolean
 * }} Order
 */

/**
 * @typedef {EntityMeta & {
 *   order_id: string, product_id: string|null, source_line_id: string,
 *   qty: number, unit_price_cents: number, total_cents: number,
 *   name_text?: string|null, is_orphan: boolean
 * }} OrderItem
 */

/**
 * The whole point of the purchase-history migration: a parent who bought in
 * 2025 must be able to press play on day one.
 * @typedef {EntityMeta & {
 *   user_id: string,
 *   scope_type: 'game'|'squad_season'|'event'|'player_pass'|'highlight_mode',
 *   scope_id: string|null, granted_by_order_id: string|null,
 *   granted_at: string, expires_at: string|null,
 *   source: 'woocommerce'|'stripe'|'manual'|'comp'|'inferred'
 * }} Entitlement
 */

/** @typedef {EntityMeta & { user_id: string, target_type: 'team'|'squad'|'player', target_id: string }} Follow */

/**
 * @typedef {EntityMeta & {
 *   user_id: string, relative_user_id: string, relationship: string|null,
 *   status: 'pending'|'active'|'declined'|'revoked'
 * }} FamilyLink
 */

/** @typedef {{ old_path: string, new_path: string, status_code: number, note?: string|null }} Redirect */

/**
 * @typedef {object} IdMapEntry
 * @property {string} source_system
 * @property {string} source_type
 * @property {string} source_id
 * @property {string} target_type    canonical entity name, e.g. 'teams'
 * @property {string} target_id      UUID
 * @property {string} content_hash
 * @property {string} first_seen_at
 * @property {string} last_seen_at
 */

/**
 * @typedef {object} MigrationIssue
 * @property {string} id
 * @property {'blocker'|'warn'|'info'} severity
 * @property {string} area
 * @property {string} source_ref
 * @property {string} message
 * @property {string} [suggested_fix]
 * @property {boolean} resolved
 */

// ---------------------------------------------------------------- machine facts

/**
 * FK-safe insert order. Load MUST write/insert in exactly this sequence.
 * (`users.parent_user_id` is self-referential; the SQL declares that FK
 * DEFERRABLE INITIALLY DEFERRED so parents and children can land together.)
 * @type {readonly string[]}
 */
export const ENTITY_ORDER = Object.freeze([
  'organizations',
  'users',
  'user_roles',
  'teams',
  'squads',
  'player_profiles',
  'events',
  'event_squads',
  'event_rounds',
  'games',
  'media_assets',
  'products',
  'orders',
  'order_items',
  'entitlements',
  'follows',
  'family_links',
  'redirects',
  'idmap',
  'migration_issues',
]);

/**
 * Dedupe key per entity — the thing that makes re-running the pipeline a
 * no-op instead of a duplicate-row factory.
 *
 * Syntax (resolved by ids.buildNaturalKey):
 *   'field'          read entity.field
 *   'a.b'            dotted path
 *   'a|b|c'          first non-empty of a, b, c
 *   'a+b'            concatenate a and b with ':' (used for composite fallbacks)
 * Values are lower-cased and squished before joining with '|'. A part that
 * resolves to null/undefined becomes '', which is allowed — but a key whose
 * parts are ALL empty throws, because that would collide with every other row.
 * @type {Readonly<Record<string, readonly string[]>>}
 */
export const NATURAL_KEYS = Object.freeze({
  organizations:    Object.freeze(['slug']),
  users:            Object.freeze(['email|_source.system+_source.type+_source.id']),
  user_roles:       Object.freeze(['user_id', 'role', 'scope_type', 'scope_id']),
  teams:            Object.freeze(['org_id', 'slug']),
  squads:           Object.freeze(['team_id', 'division_norm.key', 'season_year']),
  player_profiles:  Object.freeze(['squad_id', 'user_id|display_name', 'jersey_number']),
  events:           Object.freeze(['org_id', 'kind', 'slug']),
  event_squads:     Object.freeze(['event_id', 'squad_id']),
  event_rounds:     Object.freeze(['event_id', 'label']),
  games:            Object.freeze(['event_id', 'home_squad_id', 'away_squad_id|away_name_text', 'starts_at|slug']),
  media_assets:     Object.freeze(['game_id', 'role', 'url']),
  products:         Object.freeze(['kind', 'game_id|squad_id|event_id|slug']),
  orders:           Object.freeze(['source', 'source_order_id']),
  order_items:      Object.freeze(['order_id', 'source_line_id']),
  entitlements:     Object.freeze(['user_id', 'scope_type', 'scope_id']),
  follows:          Object.freeze(['user_id', 'target_type', 'target_id']),
  family_links:     Object.freeze(['user_id', 'relative_user_id']),
  redirects:        Object.freeze(['old_path']),
  idmap:            Object.freeze(['source_system', 'source_type', 'source_id']),
  migration_issues: Object.freeze(['area', 'source_ref', 'message']),
});

/**
 * The one file each entity is written to under out/canonical/.
 * @type {Readonly<Record<string,string>>}
 */
export const ENTITY_FILES = Object.freeze(
  Object.fromEntries(ENTITY_ORDER.map(e => [e, `${e}.jsonl`])),
);

/** Enum whitelist per `entity.field`, mirrored by CHECK constraints in canonical.sql. */
export const ENUMS = Object.freeze({
  'organizations.kind': ORG_KINDS,
  'squads.gender': GENDERS,
  'events.kind': EVENT_KINDS,
  'games.status': GAME_STATUSES,
  'media_assets.kind': MEDIA_KINDS,
  'media_assets.role': MEDIA_ROLES,
  'media_assets.visibility': MEDIA_VISIBILITY,
  'products.kind': PRODUCT_KINDS,
  'users.password_scheme': PASSWORD_SCHEMES,
  'user_roles.role': ROLES,
  'user_roles.scope_type': SCOPE_TYPES,
  'player_profiles.consent_status': CONSENT_STATUSES,
  'orders.source': ORDER_SOURCES,
  'orders.status': ORDER_STATUSES,
  'entitlements.scope_type': ENTITLEMENT_SCOPES,
  'entitlements.source': ENTITLEMENT_SOURCES,
  'follows.target_type': FOLLOW_TARGETS,
  'family_links.status': FAMILY_LINK_STATUSES,
  'migration_issues.severity': ISSUE_SEVERITIES,
});

/** Fields that must never be empty on an emitted entity. Checked by load/validate. */
export const REQUIRED_FIELDS = Object.freeze({
  organizations: ['id', 'natural_key', 'name', 'slug', 'kind'],
  users: ['id', 'natural_key', 'password_scheme'],
  user_roles: ['id', 'natural_key', 'user_id', 'role', 'scope_type'],
  teams: ['id', 'natural_key', 'name', 'slug'],
  squads: ['id', 'natural_key', 'team_id', 'division_label', 'division_norm'],
  player_profiles: ['id', 'natural_key', 'squad_id', 'display_name'],
  events: ['id', 'natural_key', 'kind', 'name', 'slug'],
  event_squads: ['id', 'natural_key', 'event_id', 'squad_id'],
  event_rounds: ['id', 'natural_key', 'event_id', 'label'],
  games: ['id', 'natural_key', 'event_id', 'home_squad_id', 'status'],
  media_assets: ['id', 'natural_key', 'game_id', 'kind', 'url', 'role'],
  products: ['id', 'natural_key', 'kind', 'name', 'currency'],
  orders: ['id', 'natural_key', 'source', 'source_order_id', 'status', 'currency'],
  order_items: ['id', 'natural_key', 'order_id', 'source_line_id'],
  entitlements: ['id', 'natural_key', 'user_id', 'scope_type', 'granted_at', 'source'],
  follows: ['id', 'natural_key', 'user_id', 'target_type', 'target_id'],
  family_links: ['id', 'natural_key', 'user_id', 'relative_user_id', 'status'],
  redirects: ['old_path', 'new_path', 'status_code'],
  idmap: ['source_system', 'source_type', 'source_id', 'target_type', 'target_id'],
  migration_issues: ['id', 'severity', 'area', 'message'],
});

/**
 * Entities that hold PII. `out/review/` CSVs for these get an extra warning
 * banner, and the report never prints their values inline.
 */
export const PII_ENTITIES = Object.freeze(['users', 'player_profiles', 'orders', 'family_links']);

export const SCHEMA_VERSION = '1.0.0';
