/* ============================================================
   load/columns.js — canonical entity → PostgreSQL column mapping.

   One table drives emit-sql.js (INSERT … ON CONFLICT DO UPDATE), the
   \copy CSVs, and the ops CSV exports, so the three can never drift
   apart. It mirrors schema/canonical.sql exactly:

     • `_source` (one ref, or many after a merge) flattens to
       source_system / source_type / source_id / source_url. The FIRST
       ref wins — refs are ordered oldest-first, and the oldest row is
       the one whose permalink customers still have bookmarked.
     • `_confidence` → confidence, `content_hash` → content_hash.
     • squads.division_norm explodes into the five division_* columns,
       because the destination indexes on division_key.

   Columns the DDL defaults (created_at, updated_at, granted_at,
   checked_at) are deliberately absent: letting Postgres own them keeps
   a re-run from rewriting timestamps and making every row look changed.
   ============================================================ */

import { ENTITY_ORDER } from '../../schema/types.js';
import { firstSource } from './_common.js';

const src = (field) => (row) => firstSource(row)?.[field] ?? null;
const plain = (field) => (row) => row[field] ?? null;
const conf = (row) => (typeof row._confidence === 'number' ? row._confidence : 1);
const div = (field) => (row) => row.division_norm?.[field] ?? null;

/** `[column, getter, type]` — type drives literal rendering in emit-sql.js. */
const PROVENANCE = [
  ['source_system', src('system'), 'text'],
  ['source_type', src('type'), 'text'],
  ['source_id', src('id'), 'text'],
  ['source_url', src('url'), 'text'],
  ['confidence', conf, 'num'],
  ['content_hash', plain('content_hash'), 'text'],
];

const PROVENANCE_NO_URL = PROVENANCE.filter(c => c[0] !== 'source_url');
const PROVENANCE_LEAN = PROVENANCE_NO_URL.filter(c => c[0] !== 'content_hash');

export const TABLES = Object.freeze({
  organizations: {
    table: 'organizations', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['name', plain('name'), 'text'], ['slug', plain('slug'), 'text'], ['kind', plain('kind'), 'text'],
      ['city', plain('city'), 'text'], ['state', plain('state'), 'text'], ['website', plain('website'), 'text'],
      ...PROVENANCE,
    ],
    touchUpdatedAt: true,
  },

  users: {
    table: 'users', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['email', plain('email'), 'text'], ['phone', plain('phone'), 'text'],
      ['first_name', plain('first_name'), 'text'], ['last_name', plain('last_name'), 'text'],
      ['display_name', plain('display_name'), 'text'],
      ['password_hash', plain('password_hash'), 'text'],
      ['password_scheme', r => r.password_scheme || 'none', 'text'],
      ['city', plain('city'), 'text'], ['state', plain('state'), 'text'],
      ['is_minor', r => Boolean(r.is_minor), 'bool'],
      ['parent_user_id', plain('parent_user_id'), 'uuid'],
      ['marketing_opt_in', r => Boolean(r.marketing_opt_in), 'bool'],
      ['sms_opt_in', r => Boolean(r.sms_opt_in), 'bool'],
      // Rule 5. Never emitted as anything but TRUE.
      ['suppress_notifications', () => true, 'bool'],
      ['ghl_contact_id', plain('ghl_contact_id'), 'text'],
      ['wp_user_id', plain('wp_user_id'), 'int'],
      ['created_at', plain('created_at'), 'ts'],
      ...PROVENANCE,
    ],
    touchUpdatedAt: true,
  },

  user_roles: {
    table: 'user_roles', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['user_id', plain('user_id'), 'uuid'], ['role', plain('role'), 'text'],
      ['scope_type', r => r.scope_type || 'global', 'text'], ['scope_id', plain('scope_id'), 'uuid'],
      ...PROVENANCE_LEAN,
    ],
  },

  teams: {
    table: 'teams', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['org_id', plain('org_id'), 'uuid'], ['name', plain('name'), 'text'], ['slug', plain('slug'), 'text'],
      ['city', plain('city'), 'text'], ['state', plain('state'), 'text'],
      ['color_primary', plain('color_primary'), 'text'], ['color_secondary', plain('color_secondary'), 'text'],
      ['abbr', plain('abbr'), 'text'], ['logo_url', plain('logo_url'), 'text'],
      ['home_venue', plain('home_venue'), 'text'],
      ...PROVENANCE,
    ],
    touchUpdatedAt: true,
  },

  squads: {
    table: 'squads', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['team_id', plain('team_id'), 'uuid'],
      ['division_label', plain('division_label'), 'text'],
      ['division_key', div('key'), 'text'],
      ['division_age_min', div('age_min'), 'int'],
      ['division_age_max', div('age_max'), 'int'],
      ['division_level', div('level'), 'text'],
      ['division_grade', div('grade'), 'int'],
      ['season_year', plain('season_year'), 'int'],
      ['gender', r => r.gender || 'unknown', 'text'],
      ['sport', r => r.sport || 'baseball', 'text'],
      ['slug', plain('slug'), 'text'],
      ...PROVENANCE,
    ],
    touchUpdatedAt: true,
  },

  player_profiles: {
    table: 'player_profiles', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['user_id', plain('user_id'), 'uuid'], ['squad_id', plain('squad_id'), 'uuid'],
      ['jersey_number', plain('jersey_number'), 'text'], ['position', plain('position'), 'text'],
      ['display_name', plain('display_name'), 'text'],
      ['consent_status', r => r.consent_status || 'pending', 'text'],
      ...PROVENANCE_LEAN,
    ],
    touchUpdatedAt: true,
  },

  events: {
    table: 'events', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['org_id', plain('org_id'), 'uuid'], ['kind', plain('kind'), 'text'],
      ['name', plain('name'), 'text'], ['slug', plain('slug'), 'text'],
      ['season_year', plain('season_year'), 'int'],
      ['start_date', plain('start_date'), 'date'], ['end_date', plain('end_date'), 'date'],
      ['venue', plain('venue'), 'text'], ['bracket_photo_url', plain('bracket_photo_url'), 'text'],
      ...PROVENANCE,
    ],
    touchUpdatedAt: true,
  },

  event_squads: {
    table: 'event_squads', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['event_id', plain('event_id'), 'uuid'], ['squad_id', plain('squad_id'), 'uuid'],
      ['tournament_pass_price_cents', plain('tournament_pass_price_cents'), 'int'],
      ['team_pass_price_cents', plain('team_pass_price_cents'), 'int'],
      ['seed', plain('seed'), 'int'],
      ...PROVENANCE_LEAN,
    ],
  },

  event_rounds: {
    table: 'event_rounds', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['event_id', plain('event_id'), 'uuid'], ['label', plain('label'), 'text'],
      ['day_index', plain('day_index'), 'int'], ['round_date', plain('round_date'), 'date'],
      ['sort', r => (Number.isFinite(r.sort) ? r.sort : 0), 'int'],
      ...PROVENANCE_LEAN,
    ],
  },

  games: {
    table: 'games', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['event_id', plain('event_id'), 'uuid'], ['round_id', plain('round_id'), 'uuid'],
      ['home_squad_id', plain('home_squad_id'), 'uuid'], ['away_squad_id', plain('away_squad_id'), 'uuid'],
      ['away_name_text', plain('away_name_text'), 'text'],
      ['slug', plain('slug'), 'text'], ['title', plain('title'), 'text'],
      ['starts_at', plain('starts_at'), 'ts'],
      ['time_is_estimated', r => Boolean(r.time_is_estimated), 'bool'],
      ['venue', plain('venue'), 'text'], ['status', r => r.status || 'scheduled', 'text'],
      ['home_score', plain('home_score'), 'int'], ['away_score', plain('away_score'), 'int'],
      ['stream_window_start', plain('stream_window_start'), 'ts'],
      ['stream_window_end', plain('stream_window_end'), 'ts'],
      ['is_stream_enabled', r => Boolean(r.is_stream_enabled), 'bool'],
      ['is_recording_enabled', r => Boolean(r.is_recording_enabled), 'bool'],
      ...PROVENANCE,
    ],
    touchUpdatedAt: true,
  },

  media_assets: {
    table: 'media_assets', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['game_id', plain('game_id'), 'uuid'], ['kind', plain('kind'), 'text'],
      ['provider_id', plain('provider_id'), 'text'], ['url', plain('url'), 'text'],
      ['role', plain('role'), 'text'], ['duration_s', plain('duration_s'), 'int'],
      ['start_offset_s', plain('start_offset_s'), 'int'],
      ['visibility', r => r.visibility || 'entitled', 'text'],
      ['is_dead_link', r => Boolean(r.is_dead_link), 'bool'],
      ['checked_at', plain('checked_at'), 'ts'],
      ...PROVENANCE_LEAN,
    ],
    touchUpdatedAt: true,
  },

  products: {
    table: 'products', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['kind', plain('kind'), 'text'], ['slug', plain('slug'), 'text'], ['name', plain('name'), 'text'],
      ['game_id', plain('game_id'), 'uuid'], ['squad_id', plain('squad_id'), 'uuid'],
      ['event_id', plain('event_id'), 'uuid'], ['parent_product_id', plain('parent_product_id'), 'uuid'],
      ['sku', plain('sku'), 'text'], ['price_cents', plain('price_cents'), 'int'],
      ['currency', r => r.currency || 'USD', 'text'],
      ['on_sale_from', plain('on_sale_from'), 'ts'], ['on_sale_until', plain('on_sale_until'), 'ts'],
      ['active', r => r.active !== false, 'bool'],
      ...PROVENANCE,
    ],
    touchUpdatedAt: true,
    /** Self-FK: parents must be inserted before their variations. */
    sort: (a, b) => Number(Boolean(a.parent_product_id)) - Number(Boolean(b.parent_product_id)),
  },

  orders: {
    table: 'orders', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['user_id', plain('user_id'), 'uuid'],
      ['source', r => r.source || 'woocommerce', 'text'],
      ['source_order_id', plain('source_order_id'), 'text'],
      ['placed_at', plain('placed_at'), 'ts'], ['status', plain('status'), 'text'],
      ['subtotal_cents', r => intOr0(r.subtotal_cents), 'int'],
      ['total_cents', r => intOr0(r.total_cents), 'int'],
      ['refunded_cents', r => intOr0(r.refunded_cents), 'int'],
      ['currency', r => r.currency || 'USD', 'text'],
      ['billing_email', plain('billing_email'), 'text'], ['billing_name', plain('billing_name'), 'text'],
      ['is_guest', r => Boolean(r.is_guest), 'bool'],
      ['source_url', src('url'), 'text'],
      ['confidence', conf, 'num'], ['content_hash', plain('content_hash'), 'text'],
    ],
    touchUpdatedAt: true,
  },

  order_items: {
    table: 'order_items', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['order_id', plain('order_id'), 'uuid'], ['product_id', plain('product_id'), 'uuid'],
      ['source_line_id', plain('source_line_id'), 'text'], ['name_text', plain('name_text'), 'text'],
      ['qty', r => (Number.isFinite(Number(r.qty)) ? Number(r.qty) : 1), 'num'],
      ['unit_price_cents', r => intOr0(r.unit_price_cents), 'int'],
      ['total_cents', r => intOr0(r.total_cents), 'int'],
      ['is_orphan', r => Boolean(r.is_orphan), 'bool'],
      ['confidence', conf, 'num'],
    ],
  },

  entitlements: {
    table: 'entitlements', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['user_id', plain('user_id'), 'uuid'], ['scope_type', plain('scope_type'), 'text'],
      ['scope_id', plain('scope_id'), 'uuid'],
      ['granted_by_order_id', plain('granted_by_order_id'), 'uuid'],
      ['granted_at', plain('granted_at'), 'ts'], ['expires_at', plain('expires_at'), 'ts'],
      ['revoked_at', plain('revoked_at'), 'ts'],
      ['source', r => r.source || 'woocommerce', 'text'],
      ['confidence', conf, 'num'],
    ],
  },

  follows: {
    table: 'follows', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['user_id', plain('user_id'), 'uuid'], ['target_type', plain('target_type'), 'text'],
      ['target_id', plain('target_id'), 'uuid'], ['confidence', conf, 'num'],
    ],
  },

  family_links: {
    table: 'family_links', conflict: ['natural_key'],
    columns: [
      ['id', plain('id'), 'uuid'], ['natural_key', plain('natural_key'), 'text'],
      ['user_id', plain('user_id'), 'uuid'], ['relative_user_id', plain('relative_user_id'), 'uuid'],
      ['relationship', plain('relationship'), 'text'],
      ['status', r => r.status || 'pending', 'text'], ['confidence', conf, 'num'],
    ],
  },

  redirects: {
    table: 'redirects', conflict: ['old_path'], keyField: 'old_path',
    columns: [
      ['old_path', plain('old_path'), 'text'], ['new_path', plain('new_path'), 'text'],
      ['status_code', r => Number(r.status_code) || 301, 'int'], ['note', plain('note'), 'text'],
    ],
  },

  idmap: {
    table: 'idmap', conflict: ['source_system', 'source_type', 'source_id'],
    keyField: null,
    columns: [
      ['source_system', plain('source_system'), 'text'], ['source_type', plain('source_type'), 'text'],
      ['source_id', plain('source_id'), 'text'], ['target_type', plain('target_type'), 'text'],
      ['target_id', plain('target_id'), 'uuid'], ['content_hash', plain('content_hash'), 'text'],
      ['first_seen_at', plain('first_seen_at'), 'ts'], ['last_seen_at', plain('last_seen_at'), 'ts'],
    ],
    /** A row that already exists keeps its first_seen_at — that is the point of it. */
    neverUpdate: ['first_seen_at'],
  },

  migration_issues: {
    table: 'migration_issues', conflict: ['id'], keyField: 'id',
    columns: [
      ['id', plain('id'), 'uuid'], ['severity', plain('severity'), 'text'], ['area', plain('area'), 'text'],
      ['source_ref', r => (typeof r.source_ref === 'object' && r.source_ref !== null
        ? `${r.source_ref.system}:${r.source_ref.type}:${r.source_ref.id}` : r.source_ref ?? null), 'text'],
      ['message', plain('message'), 'text'], ['suggested_fix', plain('suggested_fix'), 'text'],
      ['context', plain('context'), 'json'],
      ['resolved', r => Boolean(r.resolved), 'bool'],
    ],
  },
});

function intOr0(v) {
  return Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0;
}

/** Columns that are never overwritten by an upsert (they describe the FIRST load). */
export const NEVER_UPDATE = new Set(['id', 'created_at', 'first_seen_at']);

export function tableFor(entity) {
  return TABLES[entity] || null;
}

/** Values for one row, in column order. */
export function rowValues(entity, row) {
  const def = TABLES[entity];
  if (!def) return [];
  return def.columns.map(([, get]) => {
    try { return get(row); } catch { return null; }
  });
}

export function columnNames(entity) {
  return (TABLES[entity]?.columns || []).map(([name]) => name);
}

export function columnTypes(entity) {
  return Object.fromEntries((TABLES[entity]?.columns || []).map(([name, , type]) => [name, type]));
}

/** ENTITY_ORDER filtered to what we can actually emit SQL for. */
export const SQL_ENTITIES = Object.freeze(ENTITY_ORDER.filter(e => TABLES[e]));
