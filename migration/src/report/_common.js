/* ============================================================
   report/_common.js — ctx adapters and readers for the report stage.

   Deliberately a sibling of extract/_common.js and load/_common.js
   rather than an import from either: a stage never reaches into another
   stage's internals (CONTRACTS §1). The report reads out/ — the files —
   exactly like a human would, which is also why it can be re-run on its
   own against an old run directory.
   ============================================================ */

import path from 'node:path';
import { outPaths, readJsonl, readJson, exists, listFiles } from '../lib/fsx.js';
import { nullLogger } from '../lib/log.js';
import { toIso, DEFAULT_TZ } from '../lib/dates.js';
import { ENTITY_ORDER, ENTITY_FILES } from '../../schema/types.js';

export function ctxLog(ctx, scope) {
  const base = ctx?.log ?? nullLogger;
  return scope && typeof base.child === 'function' ? base.child(scope) : base;
}

export function ctxOut(ctx) {
  return ctx?.out ?? outPaths(ctx?.config?.out?.dir ?? path.resolve('./out'));
}

export function ctxNow(ctx) {
  return ctx?.now instanceof Date ? ctx.now : new Date();
}

export function ctxNowIso(ctx) {
  return toIso(ctxNow(ctx), ctx?.config?.site?.timezone || DEFAULT_TZ);
}

export function ctxRunId(ctx) {
  return ctx?.runId ?? ctxNow(ctx).toISOString().replace(/[:.]/g, '-');
}

export function isDryRun(ctx) {
  return ctx?.dryRun ?? ctx?.config?.run?.dryRun ?? true;
}

export function addIssue(ctx, issue) {
  const rec = { severity: 'warn', ...issue };
  try { ctx?.issues?.add?.(rec); } catch { /* never take the report down */ }
  const log = ctxLog(ctx, rec.area || 'report');
  if (rec.severity === 'blocker') log.error(rec.message, rec.context);
  else if (rec.severity === 'warn') log.warn(rec.message, rec.context);
  else log.debug(rec.message, rec.context);
  return rec;
}

export function loadConfig(ctx) {
  const c = ctx?.config || {};
  return {
    currency: c.site?.currency || 'USD',
    timezone: c.site?.timezone || DEFAULT_TZ,
    oldBase: (c.redirects?.oldBase || c.source?.wpUrl || '').replace(/\/+$/, ''),
    newBase: (c.redirects?.newBase || 'https://app.mygamefilmnow.com').replace(/\/+$/, ''),
    grantOnStatuses: c.entitlements?.grantOnStatuses || ['completed', 'processing'],
    autoMergeThreshold: c.matching?.autoMergeThreshold ?? 0.92,
    reviewThreshold: c.matching?.reviewThreshold ?? 0.72,
    wpUrl: c.source?.wpUrl || '',
    useFixtures: Boolean(c.run?.useFixtures),
  };
}

/** out/canonical/<entity>.jsonl for every entity, in ENTITY_ORDER. */
export async function readCanonical(ctx, opts = {}) {
  if (opts.entities) return fill(opts.entities);
  const out = ctxOut(ctx);
  const result = {};
  for (const entity of ENTITY_ORDER) {
    const file = out.canonical(ENTITY_FILES[entity]);
    const rows = [];
    if (await exists(file)) {
      for await (const row of readJsonl(file, { onBadLine: () => {} })) rows.push(row);
    }
    result[entity] = rows;
  }
  return result;
}

function fill(src) {
  const input = src instanceof Map ? Object.fromEntries(src) : src;
  const out = {};
  for (const e of ENTITY_ORDER) out[e] = Array.isArray(input[e]) ? input[e] : [];
  return out;
}

export async function readIssues(ctx) {
  const out = ctxOut(ctx);
  const rows = [];
  if (await exists(out.issues)) {
    for await (const r of readJsonl(out.issues, { onBadLine: () => {} })) rows.push(r);
  }
  const inMemory = ctx?.issues?.all?.();
  if (Array.isArray(inMemory)) {
    // A run that has not flushed yet still has everything in memory; de-dupe on
    // the message so a flushed issue is not listed twice.
    const seen = new Set(rows.map(issueKey));
    for (const r of inMemory) if (!seen.has(issueKey(r))) rows.push(r);
  }
  return rows;
}

export function issueKey(i) {
  return `${i.severity}|${i.area}|${typeof i.source_ref === 'object' ? JSON.stringify(i.source_ref) : i.source_ref}|${i.message}`;
}

export async function rawStreams(ctx) {
  const out = ctxOut(ctx);
  const files = await listFiles(out.raw(), { ext: '.jsonl' });
  const map = {};
  for (const f of files) map[path.basename(f, '.jsonl')] = f;
  return map;
}

export async function readState(ctx, name) {
  const out = ctxOut(ctx);
  return readJson(out.state(`${name}.json`), null);
}

export function pct(part, whole) {
  if (!whole) return 0;
  return Math.round((part / whole) * 10000) / 100;
}

/**
 * Old WordPress URL → the path form the redirect map stores.
 *
 * Must stay in step with `toPath()` in load/emit-redirects.js — the report
 * compares its output against that map, and a site running "ugly permalinks"
 * (`/?post_type=gfn_game&p=210`) would otherwise collapse every page onto "/"
 * and report every redirect as missing.
 */
const IDENTITY_PARAMS = new Set(['p', 'page_id', 'post_type', 'cat', 'tag', 'attachment_id', 'product', 'preview_id']);

export function permalinkPath(url, oldBase = '') {
  if (!url) return null;
  let s = String(url).trim();
  let query = '';
  if (/^https?:\/\//i.test(s)) {
    try { const u = new URL(s); s = u.pathname; query = u.search; } catch { return null; }
  } else {
    if (oldBase && s.startsWith(oldBase)) s = s.slice(oldBase.length);
    const q = s.indexOf('?');
    if (q >= 0) { query = s.slice(q); s = s.slice(0, q); }
  }
  s = s.split('#')[0];
  if (!s.startsWith('/')) s = `/${s}`;
  s = s.replace(/\/{2,}/g, '/');
  if (query) {
    const kept = [...new URLSearchParams(query)].filter(([k]) => IDENTITY_PARAMS.has(k)).map(([k, v]) => `${k}=${v}`);
    if (kept.length) s += `?${kept.join('&')}`;
  }
  return s;
}
