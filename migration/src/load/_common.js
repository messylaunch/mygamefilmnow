/* ============================================================
   load/_common.js — the plumbing every load/report emitter shares.

   Ownership: src/load/**. Imports only from src/lib and schema/, never
   from another stage (CONTRACTS.md §1).

   Load runs LAST, against files other stages wrote, so every accessor
   here degrades instead of throwing: a half-built ctx (a `--only=load`
   re-run, a smoke test) must still produce artifacts.
   ============================================================ */

import path from 'node:path';
import { outPaths, readJsonl, exists, listFiles } from '../lib/fsx.js';
import { nullLogger } from '../lib/log.js';
import { toIso, DEFAULT_TZ } from '../lib/dates.js';
import { ENTITY_ORDER, ENTITY_FILES } from '../../schema/types.js';

// ---------------------------------------------------------------- ctx adapters

export function ctxLog(ctx, scope) {
  const base = ctx?.log ?? nullLogger;
  return scope && typeof base.child === 'function' ? base.child(scope) : base;
}

export function ctxOut(ctx) {
  return ctx?.out ?? outPaths(ctx?.config?.out?.dir ?? path.resolve('./out'));
}

export function ctxTz(ctx) {
  return ctx?.config?.site?.timezone || DEFAULT_TZ;
}

/** ONE timestamp for the whole run (CONTRACTS §2). Never `new Date()` inline. */
export function ctxNow(ctx) {
  return ctx?.now instanceof Date ? ctx.now : new Date();
}

export function ctxNowIso(ctx) {
  return toIso(ctxNow(ctx), ctxTz(ctx));
}

export function ctxRunId(ctx) {
  return ctx?.runId ?? ctxNow(ctx).toISOString().replace(/[:.]/g, '-');
}

export function isDryRun(ctx) {
  return ctx?.dryRun ?? ctx?.config?.run?.dryRun ?? true;
}

/** Never throws — a broken collector must not cost us the artifacts. */
export function addIssue(ctx, issue) {
  const rec = { severity: 'warn', ...issue };
  try {
    if (ctx?.issues?.add) ctx.issues.add(rec);
    else stash(ctx, rec);
  } catch { /* fall through to the log */ }
  const log = ctxLog(ctx, rec.area || 'load');
  const line = `${rec.message}${rec.suggested_fix ? ` — fix: ${rec.suggested_fix}` : ''}`;
  if (rec.severity === 'blocker') log.error(line, rec.context);
  else if (rec.severity === 'warn') log.warn(line, rec.context);
  else log.debug(line, rec.context);
  return rec;
}

function stash(ctx, rec) {
  if (!ctx?.cache?.set) return;
  const list = ctx.cache.get('load:issues') || [];
  list.push(rec);
  ctx.cache.set('load:issues', list);
}

export function countUp(ctx, name, n = 1) {
  try { ctx?.log?.count?.(name, n); } catch { /* counters are best-effort */ }
}

/** Config sub-tree with defaults, so a config written before this stage existed still works. */
export function loadConfig(ctx) {
  const c = ctx?.config || {};
  const load = c.load || {};
  return {
    maxDestructivePercent: num(load.maxDestructivePercent, 5),
    force: Boolean(load.force),
    sqlMode: load.sqlMode || 'auto',            // auto | full | delta
    bundleMaxRows: num(load.bundleMaxRows, 50000),
    copyCsv: load.copyCsv !== false,
    csvBom: c.review?.csvBom !== false,
    currency: c.site?.currency || 'USD',
    timezone: c.site?.timezone || DEFAULT_TZ,
    newBase: (c.redirects?.newBase || 'https://app.mygamefilmnow.com').replace(/\/+$/, ''),
    oldBase: (c.redirects?.oldBase || c.source?.wpUrl || '').replace(/\/+$/, ''),
    statusCode: num(c.redirects?.statusCode, 301),
    ghl: {
      tagIdStyle: c.ghl?.tagIdStyle || 'uuid',   // uuid | short | slug
      requireExplicitOptIn: Boolean(c.ghl?.requireExplicitOptIn),
      includeGuests: c.ghl?.includeGuests !== false,
    },
    grantOnStatuses: c.entitlements?.grantOnStatuses || ['completed', 'processing'],
    quiet: c.quiet?.suppressNotifications !== false,
  };
}

function num(v, d) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}

// ---------------------------------------------------------------- canonical input

/**
 * Read out/canonical/<entity>.jsonl for every entity, in ENTITY_ORDER.
 * `opts.entities` short-circuits the read (used when load runs in the same
 * process as transform and already holds the rows).
 * @returns {Promise<Record<string, object[]>>}
 */
export async function readCanonical(ctx, opts = {}) {
  if (opts.entities) return normalizeEntityMap(opts.entities);
  const cached = ctx?.cache?.get?.('transform:entities');
  if (cached) return normalizeEntityMap(cached);

  const out = ctxOut(ctx);
  const result = {};
  for (const entity of ENTITY_ORDER) {
    const file = out.canonical(ENTITY_FILES[entity]);
    if (!(await exists(file))) { result[entity] = []; continue; }
    const rows = [];
    for await (const row of readJsonl(file, {
      onBadLine: ({ lineNo, error }) => addIssue(ctx, {
        severity: 'blocker', area: 'load:canonical', source_ref: `${entity}.jsonl:${lineNo}`,
        message: `out/canonical/${entity}.jsonl line ${lineNo} is not valid JSON (${error.message}) — that row cannot be loaded.`,
        suggested_fix: 'Re-run the transform stage; a crash mid-append leaves a truncated last line.',
      }),
    })) rows.push(row);
    result[entity] = rows;
  }
  return result;
}

function normalizeEntityMap(input) {
  const src = input instanceof Map ? Object.fromEntries(input) : input;
  const out = {};
  for (const entity of ENTITY_ORDER) out[entity] = Array.isArray(src[entity]) ? src[entity] : [];
  return out;
}

/** Read out/issues.jsonl (every stage appends to it as it runs). */
export async function readIssues(ctx) {
  const out = ctxOut(ctx);
  const rows = [];
  const inMemory = ctx?.issues?.all?.();
  if (Array.isArray(inMemory) && inMemory.length) rows.push(...inMemory);
  if (!rows.length && await exists(out.issues)) {
    for await (const r of readJsonl(out.issues, { onBadLine: () => {} })) rows.push(r);
  }
  return rows;
}

/** Every out/raw/*.jsonl file that exists, keyed by stream name. */
export async function rawStreams(ctx) {
  const out = ctxOut(ctx);
  const files = await listFiles(out.raw(), { ext: '.jsonl' });
  const map = {};
  for (const f of files) map[path.basename(f, '.jsonl')] = f;
  return map;
}

/** Deterministic key order, so a re-run produces byte-identical JSONL. */
export function stableRow(row) {
  if (row === null || typeof row !== 'object') return row;
  if (Array.isArray(row)) return row.map(stableRow);
  const out = {};
  for (const k of Object.keys(row).sort()) {
    if (row[k] === undefined) continue;
    out[k] = stableRow(row[k]);
  }
  return out;
}

/** `_source` is one ref or many. Always give callers an array. */
export function sourceRefs(row) {
  const s = row?._source;
  if (!s) return [];
  const list = Array.isArray(s) ? s : [s];
  return list.filter(r => r && r.system && r.type !== undefined && r.id !== undefined)
    .map(r => ({ system: String(r.system), type: String(r.type), id: String(r.id), url: r.url ?? null }));
}

export function firstSource(row) {
  return sourceRefs(row)[0] || null;
}

export function pct(part, whole) {
  if (!whole) return 0;
  return Math.round((part / whole) * 10000) / 100;
}
