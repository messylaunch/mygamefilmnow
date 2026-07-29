/* ============================================================
   ids.js — deterministic identity.

   THE idempotency mechanism. Every canonical row's UUID is derived
   from (entity, natural key), so:
     • re-running the pipeline produces byte-identical IDs
     • a re-extract of the same WordPress row upserts instead of
       inserting a duplicate
     • two source records that resolve to the same entity converge
       on one UUID without any database round-trip

   UUIDv5 (SHA-1, RFC 4122 §4.3) implemented over node:crypto.
   ============================================================ */

import { createHash, randomUUID } from 'node:crypto';
import { NATURAL_KEYS } from '../../schema/types.js';

/** RFC 4122 §Appendix C — the DNS namespace. */
export const DNS_NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

/**
 * Root namespace for everything GameFilmNow:
 *   uuidv5('gamefilmnow.com', DNS_NAMESPACE)
 * Reproduce it any time with `node -e` — it is not a magic number.
 * NEVER change this value; it would re-key the entire migration.
 */
export const GFN_NAMESPACE = 'd2625a38-0a7d-55e6-8a2e-a3f23202a22e';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(s) {
  return typeof s === 'string' && UUID_RE.test(s);
}

function uuidToBytes(uuid) {
  const hex = String(uuid).replace(/-/g, '');
  if (hex.length !== 32) throw new TypeError(`Not a UUID: ${uuid}`);
  const out = Buffer.alloc(16);
  for (let i = 0; i < 16; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function bytesToUuid(buf) {
  const h = buf.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/** RFC 4122 v5: SHA-1 over (namespace bytes || name), version/variant stamped. */
export function uuidv5(name, namespace = GFN_NAMESPACE) {
  const hash = createHash('sha1')
    .update(uuidToBytes(namespace))
    .update(Buffer.from(String(name), 'utf8'))
    .digest();
  const bytes = hash.subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;   // version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80;   // RFC 4122 variant
  return bytesToUuid(bytes);
}

/* Namespace UUIDs are themselves derived, and memoized so the per-row cost is
   one SHA-1 instead of two. */
const nsCache = new Map();
export function namespaceFor(name) {
  let ns = nsCache.get(name);
  if (!ns) { ns = uuidv5(`gfn:ns:${name}`, GFN_NAMESPACE); nsCache.set(name, ns); }
  return ns;
}

/**
 * The one function everything else uses.
 *   stableId('teams', 'org-abc|lakeland-eagles')
 * Same inputs → same UUID, in this process, in the next process, next year.
 */
export function stableId(namespace, naturalKey) {
  if (!namespace) throw new TypeError('stableId: namespace required');
  const key = String(naturalKey ?? '');
  if (!key.trim()) throw new TypeError(`stableId(${namespace}): empty natural key`);
  return uuidv5(key, namespaceFor(namespace));
}

/** Join key parts the canonical way: lowercase, squished, '|'-delimited. */
export function naturalKey(...parts) {
  return parts
    .flat()
    .map(p => (p === null || p === undefined ? '' : String(p)))
    .map(p => p.replace(/\s+/g, ' ').trim().toLowerCase())
    .join('|');
}

// ---------------------------------------------------------------- entity keys

function readPath(obj, path) {
  let cur = obj;
  for (const seg of path.split('.')) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[seg];
  }
  return cur;
}

function isEmpty(v) {
  return v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v));
}

/** Resolve one NATURAL_KEYS spec part against a row. Supports 'a.b', 'a|b', 'a+b'. */
function resolvePart(row, spec) {
  for (const branch of spec.split('|')) {
    const pieces = branch.split('+').map(p => readPath(row, p.trim()));
    if (pieces.every(isEmpty)) continue;
    return pieces.map(p => (isEmpty(p) ? '' : String(p))).join(':');
  }
  return '';
}

/**
 * Build the dedupe key for an entity row, per schema/types.js NATURAL_KEYS.
 * Throws when every part is empty — that would silently collide all rows,
 * which is exactly the class of bug that wrecked the first migration.
 */
export function buildNaturalKey(entity, row) {
  const spec = NATURAL_KEYS[entity];
  if (!spec) throw new TypeError(`buildNaturalKey: unknown entity '${entity}'`);
  const parts = spec.map(s => resolvePart(row, s));
  if (parts.every(p => !String(p).trim())) {
    throw new Error(`buildNaturalKey(${entity}): every key part is empty — ${JSON.stringify(spec)}`);
  }
  return naturalKey(...parts);
}

/**
 * One call from a transform module:
 *   const { id, natural_key } = keyFor('teams', team);
 */
export function keyFor(entity, row) {
  const key = buildNaturalKey(entity, row);
  return { natural_key: key, id: stableId(entity, key) };
}

/** Convenience: stamp id + natural_key onto a row in place and return it. */
export function withId(entity, row) {
  const { id, natural_key } = keyFor(entity, row);
  row.natural_key = natural_key;
  row.id = id;
  return row;
}

/** Deterministic id for a source record, used as the idmap key. */
export function sourceKey(system, type, id) {
  return naturalKey(system, type, id);
}

/**
 * Non-deterministic UUID. Present so nobody hand-rolls one — but it should
 * never appear in canonical output. If you need an ID, you need a natural key.
 */
export function randomId() {
  return randomUUID();
}

/** Short, human-quotable handle for review CSVs and issue refs (not an ID). */
export function shortRef(uuid) {
  return String(uuid).replace(/-/g, '').slice(0, 8);
}
