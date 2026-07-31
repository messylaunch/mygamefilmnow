/* ============================================================
   common.js — the plumbing every resolver in this folder shares.

   Nothing here is clever. It exists so that org/team/squad/event/game
   resolution all score, cluster, explain and escalate THE SAME WAY —
   which is what makes the review queue readable and the re-run idempotent.
   ============================================================ */

import { cleanField, normalizeName, slugify, doubleMetaphone, truncate } from '../lib/text.js';
import { sourceKey as libSourceKey } from '../lib/ids.js';

/* ------------------------------------------------------------------ config */

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/**
 * Thresholds, with the defaults the owner signed off on.
 *  - autoMerge  (0.92) two NAMES are the same thing; merge without asking.
 *  - autoAccept (0.86) a decision is safe to apply without a human, but it is
 *                      still logged. Below it, the decision joins the review queue.
 *  - review     (0.72) below this it is simply a different entity, not a question.
 */
export function resolveConfig(ctx) {
  const m = ctx?.config?.matching ?? {};
  return {
    autoMerge: num(m.autoMergeThreshold, 0.92),
    autoAccept: num(m.autoAcceptThreshold, 0.86),
    review: num(m.reviewThreshold, 0.72),
    maxCandidates: num(m.maxCandidates, 5),
    guards: m.guards !== false,
    weights: m.weights || undefined,
    fallbackOrgName: ctx?.config?.site?.organizationFallbackName || 'GameFilmNow Independent',
    defaultSport: ctx?.config?.site?.defaultSport || 'baseball',
    defaultState: ctx?.config?.site?.defaultState || null,
    timezone: ctx?.config?.site?.timezone || 'America/New_York',
  };
}

/** ctx.issues may not exist in a unit test; never let that take the run down. */
export function addIssue(ctx, issue) {
  try { ctx?.issues?.add?.(issue); } catch { /* issue collection is never fatal */ }
  return issue;
}

export function countUp(ctx, name, n = 1) {
  try { ctx?.log?.count?.(name, n); } catch { /* counters are never fatal */ }
}

/* ------------------------------------------------------------------ keys */

export function sourceKeyOf(candidate) {
  if (candidate?.key) return String(candidate.key);
  const s = candidate?.source || {};
  return libSourceKey(s.system || candidate?.system || 'manual', s.type || candidate?.type || 'row', s.id ?? candidate?.id ?? '');
}

/**
 * The id a human decision is filed under. It must be STABLE across runs —
 * that is the whole reason `decisions.json` keeps working after a re-extract.
 */
export function decisionKey(area, ...parts) {
  const flat = parts.flat().filter(p => p !== null && p !== undefined && p !== '').map(String);
  return `${area}|${[...flat].sort().join('~')}`;
}

/* ------------------------------------------------------------------ sets */

export function toSet(list, norm = normalizeName) {
  const s = new Set();
  for (const v of list || []) {
    const n = norm(v);
    if (n) s.add(n);
  }
  return s;
}

/** |A ∩ B| / |A ∪ B|. Returns null when either side is empty (= "no signal"). */
export function jaccard(a, b) {
  const A = a instanceof Set ? a : toSet(a);
  const B = b instanceof Set ? b : toSet(b);
  if (!A.size || !B.size) return null;
  let inter = 0;
  for (const v of A) if (B.has(v)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Fraction of the smaller set contained in the larger. null when empty. */
export function overlap(a, b) {
  const A = a instanceof Set ? a : toSet(a);
  const B = b instanceof Set ? b : toSet(b);
  if (!A.size || !B.size) return null;
  const [small, big] = A.size <= B.size ? [A, B] : [B, A];
  let hit = 0;
  for (const v of small) if (big.has(v)) hit++;
  return hit / small.size;
}

/* ------------------------------------------------------------------ colors */

/** '#1e8a3c' -> [30,138,60]; tolerant of '1e8a3c' and '#abc'. */
export function parseHexColor(s) {
  const m = String(s ?? '').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
}

/** 1 = identical colours, 0 = opposite corners of the cube. null = unknown. */
export function colorSimilarity(a, b) {
  const A = parseHexColor(a), B = parseHexColor(b);
  if (!A || !B) return null;
  const d = Math.sqrt(A.reduce((t, v, i) => t + (v - B[i]) ** 2, 0));
  return Math.max(0, 1 - d / 441.673);          // sqrt(3 * 255^2)
}

/* ------------------------------------------------------------------ tokens */

const NOISE_TOKENS = new Set([
  'the', 'of', 'and', 'a', 'an', 'at', 'in', 'on', 'for', 'vs', 'v',
  'team', 'teams', 'club', 'sports', 'baseball', 'softball', 'football',
  'basketball', 'soccer', 'youth', 'league', 'organization', 'association',
]);

/** Significant tokens of a name, noise words removed. */
export function coreTokens(name) {
  return normalizeName(name).split(' ').filter(t => t && !NOISE_TOKENS.has(t));
}

/** The mascot is, in practice, the last significant token. "Lakeland Eagles" -> "eagles". */
export function mascotToken(name) {
  const t = coreTokens(name);
  return t.length ? t[t.length - 1] : '';
}

/** Blocking keys — two records are only ever compared if they share one. */
export function blockingKeys(name, extra = []) {
  const keys = new Set();
  const mascot = mascotToken(name);
  if (mascot) {
    keys.add(`m:${mascot}`);
    const [p] = doubleMetaphone(mascot);
    if (p) keys.add(`p:${p}`);
  }
  const toks = coreTokens(name);
  if (toks.length) keys.add(`f:${toks[0]}`);
  for (const e of extra) {
    const s = slugify(e);
    if (s) keys.add(`x:${s}`);
  }
  return [...keys];
}

/** Build a comparison index: blocking key -> candidate indexes. */
export function buildBlocks(items, keyFn) {
  const blocks = new Map();
  items.forEach((item, i) => {
    for (const k of keyFn(item, i)) {
      let list = blocks.get(k);
      if (!list) blocks.set(k, (list = []));
      list.push(i);
    }
  });
  return blocks;
}

/** Every unordered pair (i<j) that shares at least one blocking key. */
export function candidatePairs(items, keyFn) {
  const blocks = buildBlocks(items, keyFn);
  const seen = new Set();
  const pairs = [];
  for (const list of blocks.values()) {
    if (list.length < 2 || list.length > 400) continue;    // a 400-wide block is a bad key, not a match
    for (let x = 0; x < list.length; x++) {
      for (let y = x + 1; y < list.length; y++) {
        const i = Math.min(list[x], list[y]), j = Math.max(list[x], list[y]);
        const id = `${i}:${j}`;
        if (seen.has(id)) continue;
        seen.add(id);
        pairs.push([i, j]);
      }
    }
  }
  return pairs;
}

/* ------------------------------------------------------------------ union-find */

/**
 * Union-find that REFUSES a union which would put two blocked records in the
 * same cluster. Without this, A~B and B~C quietly merges A with C even when
 * A and C are hard-blocked — the transitive-merge bug that produced
 * "one team with three age groups" on the first attempt.
 */
export class BlockAwareUnion {
  constructor(size) {
    this.parent = Array.from({ length: size }, (_, i) => i);
    this.members = Array.from({ length: size }, (_, i) => [i]);
    this.blocked = new Map();                   // i -> Set(j)
    this.refused = [];
  }
  find(i) {
    while (this.parent[i] !== i) { this.parent[i] = this.parent[this.parent[i]]; i = this.parent[i]; }
    return i;
  }
  block(i, j, reason) {
    if (!this.blocked.has(i)) this.blocked.set(i, new Set());
    if (!this.blocked.has(j)) this.blocked.set(j, new Set());
    this.blocked.get(i).add(j);
    this.blocked.get(j).add(i);
    if (reason) this.refused.push({ i, j, reason });
  }
  isBlocked(i, j) { return Boolean(this.blocked.get(i)?.has(j)); }
  /** @returns {boolean} true when the union happened. */
  union(i, j) {
    const ri = this.find(i), rj = this.find(j);
    if (ri === rj) return true;
    for (const a of this.members[ri]) {
      for (const b of this.members[rj]) if (this.isBlocked(a, b)) return false;
    }
    const [keep, drop] = this.members[ri].length >= this.members[rj].length ? [ri, rj] : [rj, ri];
    this.parent[drop] = keep;
    this.members[keep] = this.members[keep].concat(this.members[drop]);
    this.members[drop] = [];
    return true;
  }
  /** Clusters as arrays of member indexes, each sorted, ordered by first member. */
  clusters() {
    const out = new Map();
    for (let i = 0; i < this.parent.length; i++) {
      const r = this.find(i);
      if (!out.has(r)) out.set(r, []);
      out.get(r).push(i);
    }
    return [...out.values()].map(c => c.sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]);
  }
}

/* ------------------------------------------------------------------ shapes */

/**
 * @typedef {object} ResolvedGroup
 * @property {string} key         canonical natural key for the merged entity
 * @property {object} canonical   merged field set
 * @property {Array<{record:object, score:number, signals:object, decidedBy:string}>} members
 * @property {number} confidence
 */

/**
 * @typedef {object} Conflict
 * @property {string} id          stable decisionKey()
 * @property {string} reason      'below-auto-threshold'|'blocked'|'ambiguous-tie'|
 *                                'carry-forward'|'aged-up'|'missing-division'|'unbound'
 * @property {object} record
 * @property {Array<{candidate:any,score:number,signals:object,blocked:boolean,reasons:any[]}>} options
 * @property {string} suggested
 */

export function makeConflict({ id, area, reason, record, options = [], suggested, question, context }) {
  return {
    id, area, reason, record,
    options: options.slice(0, 5),
    suggested: suggested ?? (options[0]?.label ?? ''),
    question: question || 'Is this the same thing?',
    context: context || {},
  };
}

/** One line a human can read in a CSV cell. */
export function explainSignals(signals) {
  const bits = [];
  for (const [k, v] of Object.entries(signals || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === 'number') { if (v > 0) bits.push(`${k} ${Math.round(v * 100)}%`); continue; }
    if (v === true) { bits.push(k); continue; }
    if (typeof v === 'string') { bits.push(`${k}: ${truncate(v, 40)}`); continue; }
    if (Array.isArray(v) && v.length) { bits.push(`${k}: ${v.slice(0, 3).join('/')}`); }
  }
  return bits.join(', ');
}

/** Frequency-then-quality pick of the display form of a merged name. */
export function pickRepresentativeName(names) {
  const list = (names || []).map(n => cleanField(n)).filter(Boolean);
  if (!list.length) return '';
  const byNorm = new Map();
  for (const n of list) {
    const k = normalizeName(n);
    if (!byNorm.has(k)) byNorm.set(k, []);
    byNorm.get(k).push(n);
  }
  let best = null;
  for (const [, variants] of byNorm) {
    const score = variants.length;
    if (!best || score > best.score) best = { score, variants };
  }
  // Among equally-normalized spellings prefer proper casing over SHOUTING or lowercase.
  const ranked = best.variants.slice().sort((a, b) => caseQuality(b) - caseQuality(a) || a.localeCompare(b));
  return ranked[0];
}

function caseQuality(s) {
  if (!s) return -1;
  const letters = s.replace(/[^A-Za-z]/g, '');
  if (!letters) return 0;
  const upper = letters.replace(/[^A-Z]/g, '').length;
  if (upper === letters.length) return 0;                    // ALL CAPS
  if (upper === 0) return 1;                                 // all lower
  return /^[A-Z]/.test(s.trim()) ? 3 : 2;                    // Title Case wins
}

export function uniq(list) { return [...new Set(list.filter(v => v !== null && v !== undefined && v !== ''))]; }

export function firstDefined(...vals) {
  for (const v of vals) if (v !== null && v !== undefined && v !== '') return v;
  return null;
}

export function round3(n) { return Math.round((Number(n) || 0) * 1000) / 1000; }
