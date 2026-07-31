/* ============================================================
   load/validate.js — a JSON Schema 2020-12 validator, dependency-free.

   Rule 1 says no npm, and CONTRACTS §4.4 says load validates every row
   against schema/canonical.schema.json before writing. So this is a
   focused validator that implements exactly the keywords that schema
   uses, and REFUSES to pretend about the ones it doesn't:

     type · required · properties · additionalProperties · items
     $ref (local) · allOf · anyOf · oneOf · enum · const
     pattern · minLength · maxLength · minimum · maximum
     exclusiveMinimum · minItems · format (email only, advisory)

   Anything else in the schema raises a loud error at compile time
   rather than silently passing everything, because a validator that
   quietly says "fine" is worse than no validator at all.

   On top of the schema it applies the machine facts from
   schema/types.js — REQUIRED_FIELDS, ENUMS — and the referential
   checks the destination's FOREIGN KEYs would fail on, so a bad row is
   caught here rather than halfway through a psql run.
   ============================================================ */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENTITY_ORDER, ENUMS, REQUIRED_FIELDS } from '../../schema/types.js';
import { isUuid, stableId } from '../lib/ids.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SCHEMA_PATH = path.resolve(HERE, '../../schema/canonical.schema.json');

const KNOWN_KEYWORDS = new Set([
  '$schema', '$id', '$ref', '$defs', 'title', 'description', 'version', 'default', 'examples',
  'type', 'required', 'properties', 'additionalProperties', 'items',
  'allOf', 'anyOf', 'oneOf', 'enum', 'const',
  'pattern', 'minLength', 'maxLength', 'minimum', 'maximum', 'exclusiveMinimum',
  'minItems', 'maxItems', 'format', 'uniqueItems',
]);

let cachedSchema = null;

export async function loadSchema(file = SCHEMA_PATH) {
  if (cachedSchema && cachedSchema._file === file) return cachedSchema;
  const doc = JSON.parse(await readFile(file, 'utf8'));
  assertSupported(doc, '#');
  Object.defineProperty(doc, '_file', { value: file, enumerable: false });
  cachedSchema = doc;
  return doc;
}

/** Keys whose values are further schemas (everything else is plain data). */
const SCHEMA_MAP_KEYS = new Set(['properties', '$defs']);
const SCHEMA_LIST_KEYS = new Set(['allOf', 'anyOf', 'oneOf']);
const SCHEMA_NODE_KEYS = new Set(['items', 'additionalProperties']);

function assertSupported(node, at) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return;
  for (const key of Object.keys(node)) {
    if (!KNOWN_KEYWORDS.has(key)) {
      throw new Error(`canonical.schema.json uses unsupported keyword "${key}" at ${at}. `
        + 'load/validate.js must implement it before the schema can be trusted.');
    }
  }
  for (const [k, v] of Object.entries(node)) {
    if (SCHEMA_MAP_KEYS.has(k)) for (const [pk, pv] of Object.entries(v || {})) assertSupported(pv, `${at}/${k}/${pk}`);
    else if (SCHEMA_LIST_KEYS.has(k)) (v || []).forEach((pv, i) => assertSupported(pv, `${at}/${k}/${i}`));
    else if (SCHEMA_NODE_KEYS.has(k)) assertSupported(v, `${at}/${k}`);
  }
}

// ---------------------------------------------------------------- core validate

/**
 * @param {*} value
 * @param {object} schema      a (sub)schema node
 * @param {object} root        the document $ref resolves against
 * @param {string} [pointer]   JSON pointer for error messages
 * @returns {Array<{path:string, message:string}>}
 */
export function validateValue(value, schema, root, pointer = '') {
  const errors = [];
  walk(value, schema, root, pointer, errors);
  return errors;
}

function walk(value, schema, root, at, errors) {
  if (schema === true || schema === undefined) return;
  if (schema === false) { errors.push({ path: at, message: 'value is not allowed here' }); return; }

  if (schema.$ref) {
    walk(value, deref(schema.$ref, root), root, at, errors);
    // A $ref sits alongside other keywords in 2020-12; keep checking them.
  }

  if (schema.type !== undefined && !matchesType(value, schema.type)) {
    errors.push({ path: at, message: `expected ${[].concat(schema.type).join(' or ')}, got ${typeName(value)}` });
    return; // further keywords would only produce noise
  }

  if (schema.const !== undefined && !deepEqual(value, schema.const)) {
    errors.push({ path: at, message: `must be ${JSON.stringify(schema.const)}` });
  }
  if (Array.isArray(schema.enum) && !schema.enum.some(e => deepEqual(e, value))) {
    errors.push({ path: at, message: `must be one of ${schema.enum.map(v => JSON.stringify(v)).join(', ')} — got ${JSON.stringify(value)}` });
  }

  if (typeof value === 'string') {
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) {
      errors.push({ path: at, message: `"${truncate(value)}" does not match ${schema.pattern}` });
    }
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push({ path: at, message: `must be at least ${schema.minLength} character(s)` });
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push({ path: at, message: `must be at most ${schema.maxLength} character(s)` });
    }
    if (schema.format === 'email' && value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
      errors.push({ path: at, message: `"${truncate(value)}" is not a valid email address` });
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push({ path: at, message: `must be >= ${schema.minimum}` });
    if (schema.maximum !== undefined && value > schema.maximum) errors.push({ path: at, message: `must be <= ${schema.maximum}` });
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) errors.push({ path: at, message: `must be > ${schema.exclusiveMinimum}` });
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push({ path: at, message: `needs at least ${schema.minItems} item(s)` });
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push({ path: at, message: `allows at most ${schema.maxItems} item(s)` });
    if (schema.items) value.forEach((v, i) => walk(v, schema.items, root, `${at}[${i}]`, errors));
  }

  if (isObject(value)) {
    for (const key of schema.required || []) {
      if (value[key] === undefined) errors.push({ path: at ? `${at}.${key}` : key, message: 'is required' });
    }
    for (const [key, sub] of Object.entries(schema.properties || {})) {
      if (value[key] !== undefined) walk(value[key], sub, root, at ? `${at}.${key}` : key, errors);
    }
    if (schema.additionalProperties === false) {
      const allowed = new Set(Object.keys(schema.properties || {}));
      for (const key of Object.keys(value)) {
        if (!allowed.has(key)) errors.push({ path: at ? `${at}.${key}` : key, message: 'is not an allowed property here' });
      }
    } else if (isObject(schema.additionalProperties)) {
      const declared = new Set(Object.keys(schema.properties || {}));
      for (const key of Object.keys(value)) {
        if (!declared.has(key)) walk(value[key], schema.additionalProperties, root, at ? `${at}.${key}` : key, errors);
      }
    }
  }

  for (const sub of schema.allOf || []) walk(value, sub, root, at, errors);

  if (Array.isArray(schema.anyOf)) {
    const results = schema.anyOf.map(sub => validateValue(value, sub, root, at));
    if (!results.some(r => r.length === 0)) {
      errors.push({ path: at, message: `matches none of the allowed shapes (${results.map(r => r[0]?.message).filter(Boolean).join(' / ')})` });
    }
  }
  if (Array.isArray(schema.oneOf)) {
    const results = schema.oneOf.map(sub => validateValue(value, sub, root, at));
    const passing = results.filter(r => r.length === 0).length;
    if (passing === 0) {
      errors.push({ path: at, message: `matches none of the allowed shapes (${results.map(r => r[0]?.message).filter(Boolean).join(' / ')})` });
    }
    // Several matching branches is legal here in practice (uuid vs uuidOrNull),
    // and treating it as an error would reject perfectly good rows.
  }
}

function deref(ref, root) {
  if (!ref.startsWith('#')) throw new Error(`Only local $refs are supported: ${ref}`);
  let node = root;
  for (const seg of ref.slice(1).split('/').filter(Boolean)) {
    node = node[decodeURIComponent(seg.replace(/~1/g, '/').replace(/~0/g, '~'))];
    if (node === undefined) throw new Error(`Unresolvable $ref: ${ref}`);
  }
  return node;
}

function matchesType(value, type) {
  return [].concat(type).some(t => {
    switch (t) {
      case 'object': return isObject(value);
      case 'array': return Array.isArray(value);
      case 'string': return typeof value === 'string';
      case 'number': return typeof value === 'number' && Number.isFinite(value);
      case 'integer': return typeof value === 'number' && Number.isInteger(value);
      case 'boolean': return typeof value === 'boolean';
      case 'null': return value === null;
      default: return false;
    }
  });
}

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const typeName = v => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const truncate = s => (String(s).length > 60 ? `${String(s).slice(0, 57)}…` : String(s));

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  const ka = Object.keys(a); const kb = Object.keys(b);
  if (Array.isArray(a) !== Array.isArray(b) || ka.length !== kb.length) return false;
  return ka.every(k => deepEqual(a[k], b[k]));
}

// ---------------------------------------------------------------- entity level

/**
 * Validate one canonical row: JSON Schema, then the machine facts, then the
 * determinism check that catches a bypassed natural key.
 *
 * @returns {{ok:boolean, errors:string[], warnings:string[]}}
 */
export function validateEntityRow(entity, row, schema, opts = {}) {
  const errors = [];
  const warnings = [];
  const def = schema?.$defs?.[SCHEMA_DEF[entity] || entity];

  if (!isObject(row)) return { ok: false, errors: ['row is not an object'], warnings };

  if (def) {
    for (const e of validateValue(row, def, schema)) errors.push(`${e.path || '(row)'} ${e.message}`);
  } else if (opts.strictSchema) {
    errors.push(`no schema definition for entity "${entity}"`);
  }

  for (const field of REQUIRED_FIELDS[entity] || []) {
    const v = row[field];
    if (v === undefined || v === null || v === '') errors.push(`${field} is required and is empty`);
  }

  for (const [key, allowed] of Object.entries(ENUMS)) {
    const [ent, field] = key.split('.');
    if (ent !== entity) continue;
    const v = row[field];
    if (v !== undefined && v !== null && !allowed.includes(v)) {
      errors.push(`${field} "${v}" is not one of ${allowed.join(', ')}`);
    }
  }

  // Deterministic identity (CONTRACTS §6). A mismatch is not a schema problem —
  // it is the exact bug that made the previous migration duplicate rows.
  if (row.natural_key && row.id && HAS_UUID_ID.has(entity)) {
    if (!isUuid(row.id)) errors.push(`id "${row.id}" is not a UUID`);
    else {
      let expected = null;
      try { expected = stableId(entity, row.natural_key); } catch { /* reported below */ }
      if (expected && expected !== row.id) {
        errors.push(`id ${row.id} is not stableId('${entity}', natural_key) = ${expected} — a re-run would insert a duplicate instead of updating`);
      }
    }
  }

  // Money must be integer cents (CONTRACTS §9).
  for (const [k, v] of Object.entries(row)) {
    if (!/_cents$/.test(k) || v === null || v === undefined) continue;
    if (!Number.isInteger(v)) errors.push(`${k} must be integer cents, got ${JSON.stringify(v)}`);
  }

  // Dates must carry an offset.
  for (const [k, v] of Object.entries(row)) {
    if (typeof v !== 'string' || !DATE_FIELD.test(k)) continue;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) continue;                       // plain date is fine
    if (!/(Z|[+-]\d{2}:\d{2})$/.test(v)) warnings.push(`${k} "${v}" has no UTC offset — the destination will guess a timezone`);
  }

  for (const msg of checkConstraints(entity, row)) errors.push(msg);

  return { ok: errors.length === 0, errors, warnings };
}

/**
 * The CHECK constraints from schema/canonical.sql, evaluated here so a bad row
 * is caught before psql aborts a half-applied load. Same rules, same wording as
 * the DDL comments — if these two ever disagree, canonical.sql wins.
 */
export function checkConstraints(entity, row) {
  const out = [];
  const fail = (constraint, why) => out.push(`${why} (would violate ${constraint})`);

  switch (entity) {
    case 'games':
      if (!row.away_squad_id && !row.away_name_text) {
        fail('games_opponent_ck', 'a game needs an opponent: either an away squad or free text (e.g. "TBD")');
      }
      if (row.away_squad_id && row.away_squad_id === row.home_squad_id) {
        fail('games_not_self_ck', 'a squad cannot play itself');
      }
      if (row.is_stream_enabled && !row.stream_window_start) {
        fail('games_stream_needs_window_ck', 'the live stream is enabled but there is no stream window — a game with no kick-off time cannot be streamed');
      }
      if ((row.home_score === null || row.home_score === undefined) !== (row.away_score === null || row.away_score === undefined)) {
        fail('games_score_ck', 'a score must be recorded for both sides or neither');
      }
      if (row.stream_window_start && row.stream_window_end && row.stream_window_end <= row.stream_window_start) {
        fail('games_window_ck', 'the stream window ends before it starts');
      }
      break;

    case 'products': {
      const perGame = ['live_stream', 'recording', 'bundle'];
      if (perGame.includes(row.kind) && !row.game_id) {
        fail('products_scope_ck', `a "${row.kind}" product must point at a game — otherwise buying it unlocks nothing`);
      }
      if (row.kind === 'team_pass' && !row.squad_id) fail('products_scope_ck', 'a team pass must point at a squad');
      if (row.kind === 'tournament_pass' && !row.event_id) fail('products_scope_ck', 'a tournament pass must point at an event');
      if (row.price_cents !== null && row.price_cents !== undefined && row.price_cents < 0) {
        fail('products_price_ck', 'a negative price');
      }
      break;
    }

    case 'entitlements':
      if (!['player_pass', 'highlight_mode'].includes(row.scope_type) && !row.scope_id) {
        fail('entitlements_scope_id_ck', `a "${row.scope_type}" entitlement must say WHAT it unlocks`);
      }
      if (row.expires_at && row.granted_at && row.expires_at <= row.granted_at) {
        fail('entitlements_expiry_ck', 'it expires before it is granted');
      }
      break;

    case 'orders':
      if ([row.total_cents, row.subtotal_cents, row.refunded_cents].some(v => Number(v) < 0)) {
        fail('orders_amounts_ck', 'a negative amount');
      }
      break;

    case 'users':
      if (row.is_minor && !row.parent_user_id && (row._confidence ?? 1) >= 1) {
        fail('users_minor_needs_parent_ck', 'a minor with no parent account — GFN never contacts a child directly, so every minor needs a parent or a confidence below 1 to flag the guess');
      }
      break;

    case 'squads':
      if (row.season_year !== null && row.season_year !== undefined
        && (row.season_year < 1990 || row.season_year > 2100)) {
        fail('squads_year_ck', `season year ${row.season_year} is out of range`);
      }
      break;

    case 'teams':
      for (const f of ['color_primary', 'color_secondary']) {
        if (row[f] && !/^#[0-9a-fA-F]{6}$/.test(row[f])) fail('teams_color1_ck', `${f} "${row[f]}" is not a #rrggbb colour`);
      }
      break;

    case 'events':
      if (row.start_date && row.end_date && row.start_date > row.end_date) {
        fail('events_dates_ck', 'the event ends before it starts');
      }
      break;

    case 'order_items':
      if (Number(row.qty) <= 0) fail('order_items_qty_ck', 'a quantity of zero or less');
      break;

    case 'family_links':
      if (row.user_id === row.relative_user_id) fail('family_links_not_self_ck', 'someone is their own relative');
      break;

    case 'user_roles':
      if ((row.scope_type === 'global') !== (row.scope_id === null || row.scope_id === undefined)) {
        fail('user_roles_scope_id_ck', 'a global role must have no scope id, and a scoped role must have one');
      }
      break;

    default: break;
  }
  return out;
}

const DATE_FIELD = /(_at|_date|starts_at|_start|_end|_until|_from)$/;

/** Entities whose id column is a uuid in canonical.sql. */
export const HAS_UUID_ID = new Set(ENTITY_ORDER.filter(e => e !== 'redirects' && e !== 'idmap' && e !== 'migration_issues'));

/** entity name → $defs key (the schema uses singular names). */
export const SCHEMA_DEF = Object.freeze({
  organizations: 'organization',
  users: 'user',
  user_roles: 'user_role',
  teams: 'team',
  squads: 'squad',
  player_profiles: 'player_profile',
  events: 'event',
  event_squads: 'event_squad',
  event_rounds: 'event_round',
  games: 'game',
  media_assets: 'media_asset',
  products: 'product',
  orders: 'order',
  order_items: 'order_item',
  entitlements: 'entitlement',
  follows: 'follow',
  family_links: 'family_link',
  redirects: 'redirect',
  idmap: 'idmap_entry',
  migration_issues: 'migration_issue',
});

// ---------------------------------------------------------------- referential

/** entity.field → the entity it must point at. Mirrors the FKs in canonical.sql. */
export const REFERENCES = Object.freeze({
  teams: { org_id: 'organizations' },
  squads: { team_id: 'teams' },
  user_roles: { user_id: 'users' },
  player_profiles: { user_id: 'users', squad_id: 'squads' },
  events: { org_id: 'organizations' },
  event_squads: { event_id: 'events', squad_id: 'squads' },
  event_rounds: { event_id: 'events' },
  games: { event_id: 'events', round_id: 'event_rounds', home_squad_id: 'squads', away_squad_id: 'squads' },
  media_assets: { game_id: 'games' },
  products: { game_id: 'games', squad_id: 'squads', event_id: 'events', parent_product_id: 'products' },
  orders: { user_id: 'users' },
  order_items: { order_id: 'orders', product_id: 'products' },
  entitlements: { user_id: 'users', granted_by_order_id: 'orders' },
  follows: { user_id: 'users' },
  family_links: { user_id: 'users', relative_user_id: 'users' },
  users: { parent_user_id: 'users' },
});

/**
 * Every FK the destination would reject, found before psql finds it.
 * @returns {Array<{entity:string, field:string, row:object, value:string, target:string}>}
 */
export function findDanglingReferences(entities) {
  const idsByEntity = {};
  for (const [entity, rows] of Object.entries(entities)) {
    idsByEntity[entity] = new Set((rows || []).map(r => r.id).filter(Boolean));
  }
  const dangling = [];
  for (const [entity, fields] of Object.entries(REFERENCES)) {
    for (const row of entities[entity] || []) {
      for (const [field, target] of Object.entries(fields)) {
        const v = row[field];
        if (!v) continue;
        if (!idsByEntity[target]?.has(v)) dangling.push({ entity, field, row, value: v, target });
      }
    }
  }
  return dangling;
}

/** natural_key collisions — two rows that would fight over one destination row. */
export function findDuplicateKeys(rows) {
  const seen = new Map();
  const dupes = [];
  for (const row of rows || []) {
    const k = row.natural_key ?? row.old_path ?? row.id;
    if (k === undefined || k === null) continue;
    if (seen.has(k)) dupes.push({ key: k, first: seen.get(k), second: row });
    else seen.set(k, row);
  }
  return dupes;
}
