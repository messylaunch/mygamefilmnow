/* ============================================================
   transform/_common.js — the plumbing every transform module shares.

   One job above all others: stamp an entity so that re-running the
   pipeline produces the SAME id, and two source rows that describe the
   same thing land on ONE row instead of two. That is the specific
   failure this rebuild exists to fix, so it lives in one place and
   every module goes through it.
   ============================================================ */

import { keyFor } from '../lib/ids.js';
import { contentHash } from '../lib/hash.js';
import { cleanField, slugify, truncate } from '../lib/text.js';
import { toIso, parseWpDate, DEFAULT_TZ } from '../lib/dates.js';

/* ------------------------------------------------------------------ ctx */

export function tzOf(ctx) {
  return ctx?.config?.site?.timezone || DEFAULT_TZ;
}

export function currencyOf(ctx) {
  return String(ctx?.config?.site?.currency || 'USD').toUpperCase();
}

/** The ONE timestamp for the run. Never new Date() inside a stage. */
export function nowOf(ctx) {
  return ctx?.now instanceof Date ? ctx.now : new Date(0);
}

export function nowIso(ctx) {
  return toIso(nowOf(ctx), tzOf(ctx));
}

export function addIssue(ctx, issue) {
  try { ctx?.issues?.add?.(issue); } catch { /* issue collection is never fatal */ }
  return issue;
}

/**
 * Mark an earlier stage's issue as answered.
 *
 * resolve raises a blocker when it cannot bind a product to a game; transform
 * can sometimes bind it anyway (a bundle inherits its children's game). Leaving
 * the stale blocker at the top of the report teaches the owner to ignore
 * blockers, which is the one habit this pipeline cannot afford.
 *
 * `resolved` is part of the Issue shape in schema/types.js, so this is the
 * contract's own mechanism, not a side channel.
 * @returns {number} how many issues were marked
 */
export function markIssueResolved(ctx, predicate, note) {
  let n = 0;
  try {
    for (const issue of ctx?.issues?.all?.() || []) {
      if (issue.resolved || !predicate(issue)) continue;
      issue.resolved = true;
      issue.resolved_note = note;
      n++;
    }
  } catch { /* never fatal */ }
  return n;
}

export function countUp(ctx, name, n = 1) {
  try { ctx?.log?.count?.(name, n); } catch { /* counters are never fatal */ }
}

export function logOf(ctx, scope) {
  const l = ctx?.log;
  if (l?.child) return l.child(scope);
  return l || { info() {}, warn() {}, debug() {}, error() {}, count() {} };
}

/* ------------------------------------------------------------------ values */

export function asArray(v) {
  if (v === null || v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

export function firstNonEmpty(...vals) {
  for (const v of vals.flat()) {
    if (v === null || v === undefined) continue;
    if (typeof v === 'string' && !v.trim()) continue;
    if (Array.isArray(v) && !v.length) continue;
    return v;
  }
  return null;
}

export function cleanOrNull(v) {
  const s = cleanField(v);
  return s ? s : null;
}

/** Schema slugs are `^[a-z0-9]+(-[a-z0-9]+)*$` — never empty, never trailing '-'. */
export function safeSlug(text, fallback = 'item') {
  const s = slugify(text ?? '');
  if (s) return s;
  const f = slugify(fallback);
  return f || 'item';
}

export function stateCode(v) {
  const s = cleanField(v).toUpperCase().replace(/[^A-Z]/g, '');
  return s.length === 2 ? s : null;
}

export function hexColor(v) {
  const m = String(v ?? '').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  return `#${h.toLowerCase()}`;
}

export function intOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? Math.round(n) : null;
}

const TRUE_WORDS = new Set(['1', 'true', 'yes', 'y', 'on', 'opt-in', 'opted-in', 'subscribed', 'granted']);
const FALSE_WORDS = new Set(['0', 'false', 'no', 'n', 'off', 'unsubscribed', 'revoked', '']);

/**
 * Consent-safe tri-state. `null` means "not recorded" — and a caller that
 * turns null into true has invented consent, which we never do.
 * @returns {boolean|null}
 */
export function boolishOrNull(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean') return v;
  const s = String(v).trim().toLowerCase();
  if (TRUE_WORDS.has(s)) return true;
  if (FALSE_WORDS.has(s)) return false;
  return null;
}

export function isoOrNull(value, ctx, { gmt = false } = {}) {
  const d = parseWpDate(value, { timezone: tzOf(ctx), gmt });
  return d ? toIso(d, tzOf(ctx)) : null;
}

/* ------------------------------------------------------------------ sources */

/** RawRecord -> SourceRef, exactly as schema/canonical.schema.json wants it. */
export function sourceRefOf(raw) {
  if (!raw) return null;
  if (raw.system && raw.type) {
    return { system: raw.system, type: String(raw.type), id: String(raw.id ?? ''), url: raw.url ?? null };
  }
  return { system: raw.source, type: String(raw.type ?? 'row'), id: String(raw.id ?? ''), url: raw.url ?? null };
}

const SYSTEM_RANK = { sqldump: 0, wxr: 1, wp: 2, woo: 3, csv: 4, manual: 5 };

/** Merge source refs, oldest-first, de-duplicated. CONTRACTS §9. */
export function mergeSourceRefs(...refs) {
  const flat = refs.flat().filter(Boolean);
  const seen = new Map();
  for (const r of flat) {
    const k = `${r.system}|${r.type}|${r.id}`;
    if (!seen.has(k)) seen.set(k, r);
    else if (!seen.get(k).url && r.url) seen.set(k, r);
  }
  const list = [...seen.values()].sort((a, b) => {
    const na = Number(a.id), nb = Number(b.id);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return (SYSTEM_RANK[a.system] ?? 9) - (SYSTEM_RANK[b.system] ?? 9)
      || String(a.type).localeCompare(String(b.type))
      || String(a.id).localeCompare(String(b.id));
  });
  return list.length === 1 ? list[0] : list;
}

export function sourceList(source) {
  return Array.isArray(source) ? source : (source ? [source] : []);
}

/* ------------------------------------------------------------------ the bucket */

/**
 * Collects canonical entities, keyed by natural key.
 *
 * Two source rows that produce the same natural key are the SAME entity —
 * their `_source` refs are merged onto one row instead of becoming a duplicate.
 * Losing a row here would be data loss, so nothing is ever dropped silently:
 * every fold is counted and every field disagreement is reported.
 */
export class EntityBucket {
  constructor(ctx) {
    this.ctx = ctx;
    this.rows = new Map();        // entity -> Map(natural_key -> row)
    this.plain = new Map();       // entity -> Map(dedupeKey -> row)   (no-id entities)
    this.folded = 0;
  }

  /** @returns {object|null} the stamped row (existing row when folded) */
  add(entity, row, opts = {}) {
    if (!row) return null;
    let stamped;
    try {
      stamped = stamp(entity, row);
    } catch (err) {
      addIssue(this.ctx, {
        severity: 'blocker', area: `transform:${entity}`,
        source_ref: sourceList(row._source)[0] || entity,
        message: `Could not build a stable key for a ${entity} row: ${err.message}`,
        suggested_fix: 'This row is missing the field its natural key is built from. Fix it at the source, or add it in out/review/ and re-run.',
        context: { entity, row: previewRow(row) },
      });
      return null;
    }

    if (!this.rows.has(entity)) this.rows.set(entity, new Map());
    const table = this.rows.get(entity);
    const existing = table.get(stamped.natural_key);
    if (!existing) {
      table.set(stamped.natural_key, stamped);
      countUp(this.ctx, `transform:${entity}`);
      return stamped;
    }

    this.folded++;
    countUp(this.ctx, `transform:${entity}:folded`);
    foldInto(existing, stamped, entity, this.ctx, opts);
    return existing;
  }

  /** Entities with no id/natural_key of their own (redirects). */
  addPlain(entity, row, dedupeKey) {
    if (!row) return null;
    if (!this.plain.has(entity)) this.plain.set(entity, new Map());
    const table = this.plain.get(entity);
    if (table.has(dedupeKey)) return table.get(dedupeKey);
    table.set(dedupeKey, row);
    countUp(this.ctx, `transform:${entity}`);
    return row;
  }

  list(entity) {
    if (this.rows.has(entity)) return [...this.rows.get(entity).values()];
    if (this.plain.has(entity)) return [...this.plain.get(entity).values()];
    return [];
  }

  has(entity, naturalKey) {
    return Boolean(this.rows.get(entity)?.has(naturalKey));
  }

  counts() {
    const out = {};
    for (const [k, v] of this.rows) out[k] = v.size;
    for (const [k, v] of this.plain) out[k] = v.size;
    return out;
  }
}

function previewRow(row) {
  const out = {};
  for (const k of ['name', 'slug', 'title', 'email', 'display_name', 'source_order_id', 'url']) {
    if (row[k] !== undefined && row[k] !== null) out[k] = truncate(String(row[k]), 60);
  }
  return out;
}

/**
 * Stamp id + natural_key + content_hash. The natural key is computed against a
 * view whose `_source` is a single ref, because NATURAL_KEYS.users falls back to
 * `_source.system+_source.type+_source.id` and a merged array would read as empty.
 */
export function stamp(entity, row) {
  const keyView = Array.isArray(row._source) ? { ...row, _source: row._source[0] } : row;
  const { id, natural_key } = keyFor(entity, keyView);
  row.id = id;
  row.natural_key = natural_key;
  if (row._confidence === undefined || row._confidence === null) row._confidence = 1;
  row._confidence = Math.max(0, Math.min(1, Number(row._confidence) || 0));
  const { content_hash, ...rest } = row;
  row.content_hash = contentHash(rest);
  return row;
}

/** Later row folds into the earlier one: sources merge, confidence takes the min. */
function foldInto(target, incoming, entity, ctx, opts = {}) {
  const before = JSON.stringify(target._source);
  target._source = mergeSourceRefs(sourceList(target._source), sourceList(incoming._source));
  target._confidence = Math.min(target._confidence ?? 1, incoming._confidence ?? 1);
  if (incoming._mergedFrom) {
    target._mergedFrom = [...(target._mergedFrom || []), ...incoming._mergedFrom];
  }

  // Fill blanks from the newcomer, but never overwrite a value that is already there.
  const disagreements = [];
  for (const [k, v] of Object.entries(incoming)) {
    if (k.startsWith('_') || k === 'id' || k === 'natural_key' || k === 'content_hash') continue;
    const cur = target[k];
    if (cur === null || cur === undefined || cur === '') { target[k] = v; continue; }
    if (v === null || v === undefined || v === '') continue;
    if (typeof cur === 'object' || typeof v === 'object') continue;
    if (cur !== v) disagreements.push({ field: k, kept: cur, dropped: v });
  }

  const { content_hash, ...rest } = target;
  target.content_hash = contentHash(rest);

  if (before !== JSON.stringify(target._source) || disagreements.length) {
    addIssue(ctx, {
      severity: disagreements.length ? 'warn' : 'info',
      area: `transform:${entity}`,
      source_ref: sourceList(incoming._source)[0] || entity,
      message: disagreements.length
        ? `Two source rows produced the same ${entity} ("${target.natural_key}") but disagree on ${disagreements.map(d => d.field).join(', ')}. Kept the first value.`
        : `Two source rows produced the same ${entity} ("${target.natural_key}") — folded into one row instead of duplicating it.`,
      suggested_fix: disagreements.length
        ? 'Check the values in out/review/ and correct the loser at the source if the wrong one won.'
        : 'No action needed. All old permalinks 301 to the single new page.',
      context: { natural_key: target.natural_key, disagreements, ...(opts.context || {}) },
    });
  }
}

/* ------------------------------------------------------------------ idmap */

/** Record source -> target so a re-run upserts instead of inserting. */
export function noteIdmap(ctx, entity, row) {
  if (!ctx?.idmap?.set || !row) return;
  for (const ref of sourceList(row._source)) {
    if (!ref?.system) continue;
    try {
      ctx.idmap.set(ref.system, ref.type, String(ref.id), {
        target_type: entity, target_id: row.id, content_hash: row.content_hash,
      });
    } catch { /* the ledger is best-effort inside transform; load re-writes it */ }
  }
}

/* ------------------------------------------------------------------ text */

/** Strip the resolve stage's internal scratch fields off a canonical row. */
export function withoutScratch(obj, keep = new Set(['_mergedFrom'])) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (k.startsWith('_') && !keep.has(k)) continue;
    out[k] = v;
  }
  return out;
}

export { cleanField, slugify, truncate };
