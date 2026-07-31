/* ============================================================
   extract/index.js — the source-agnostic front door.

   Four ways to read the owner's WordPress site, because we do not yet
   know which one he can give us access to. This module decides which
   to use per stream, or runs several and merges them with a documented
   precedence, recording WHERE EVERY FIELD CAME FROM so the report can
   answer "why does this game have that date?".

   ── PRECEDENCE, and why ───────────────────────────────────────────
   posts · terms · media · comments   sqldump > wxr > wp
       The dump has the `_`-prefixed meta REST refuses to show, plus
       drafts and trashed rows. WXR has nearly all of it. REST has the
       least, and is the only one that can be blocked by a plugin.
   users                              sqldump > wp > wxr
       ONLY the dump carries password hashes. REST at least has the
       full account list; WXR has authors alone.
   products · orders                  woo > sqldump > wxr
       Woo computes refund totals, variation structure and line-item
       detail that raw meta only implies. Where Woo is silent (hidden
       meta such as _gfn_game_id on an old product) the dump fills in.
   options                            sqldump only
   ──────────────────────────────────────────────────────────────────

   Merging is field-level, not record-level: the winner supplies a
   field only if it actually HAS one, so a blank in the best source
   falls through to the next instead of erasing good data. `meta` is
   merged key by key, which is what lets a REST-visible field and a
   dump-only field end up on the same record.
   ============================================================ */

import { writeJson } from '../lib/fsx.js';
import {
  addIssue, createMemorySink, createSink, ctxLog, ctxNowIso, ctxOut, isBlank,
  recordKey,
} from './_common.js';
import * as probeMod from './probe.js';
import * as wpRest from './wp-rest.js';
import * as wooRest from './woo-rest.js';
import * as wxr from './wxr.js';
import * as sqlDump from './sql-dump.js';

export { probeSite, loadFingerprint, guessSemantic } from './probe.js';

/** Streams, in the order they are produced. One .jsonl per stream. */
export const STREAMS = ['terms', 'users', 'posts', 'media', 'products', 'orders', 'comments', 'menus', 'options'];

/** Per-stream source precedence, best first. */
export const PRECEDENCE = Object.freeze({
  terms: ['sqldump', 'wxr', 'wp'],
  users: ['sqldump', 'wp', 'wxr'],
  posts: ['sqldump', 'wxr', 'wp'],
  media: ['sqldump', 'wp', 'wxr'],
  products: ['woo', 'sqldump', 'wxr'],
  orders: ['woo', 'sqldump', 'wxr'],
  comments: ['sqldump', 'wxr', 'wp'],
  menus: ['wp'],
  options: ['sqldump'],
});

/** `data` keys merged key-by-key rather than winner-takes-all. */
const DEEP_KEYS = new Set(['meta', 'metaDecoded', 'billing', 'shipping', 'capabilities']);

/** Which module implements which (source, stream) pair. */
const IMPL = {
  wp: { posts: wpRest.extractPosts, terms: wpRest.extractTerms, users: wpRest.extractUsers, media: wpRest.extractMedia, comments: wpRest.extractComments, menus: wpRest.extractMenus },
  woo: { products: wooRest.extractProducts, orders: wooRest.extractOrders, customers: wooRest.extractCustomers, coupons: wooRest.extractCoupons },
  wxr: { posts: wxr.extractPosts, terms: wxr.extractTerms, users: wxr.extractUsers, media: wxr.extractMedia, comments: wxr.extractComments, products: wxr.extractProducts, orders: wxr.extractOrders },
  sqldump: { posts: sqlDump.extractPosts, terms: sqlDump.extractTerms, users: sqlDump.extractUsers, media: sqlDump.extractMedia, comments: sqlDump.extractComments, products: sqlDump.extractProducts, orders: sqlDump.extractOrders, options: sqlDump.extractOptions },
};

/** Sources that can produce every one of their streams in a single file pass. */
const BULK = { wxr: wxr.extractAll, sqldump: sqlDump.extractAll };

export const descriptor = {
  name: 'extract',
  sources: ['wp', 'woo', 'wxr', 'sqldump'],
  requires: [],
  streams: STREAMS,
};

/** One descriptor per emitted file, for a CLI that builds its plan from these. */
export const descriptors = STREAMS.map(name => ({
  name,
  sources: PRECEDENCE[name],
  requires: name === 'posts' ? ['terms'] : [],
  run: (ctx, opts) => extractStream(ctx, name, opts),
}));

// ---------------------------------------------------------------- planning

/**
 * What can we actually read, right now, with this config?
 * @returns {{available:string[], byStream:Record<string,string[]>, notes:string[]}}
 */
export function planSources(ctx) {
  const cfg = ctx.config || {};
  const s = cfg.source || {};
  const fixtures = Boolean(cfg.run?.useFixtures);
  const available = [];
  const notes = [];

  if (s.sqlDumpPath) available.push('sqldump');
  if (s.wxrPath) available.push('wxr');
  if (s.wpUrl && (fixtures || !cfg.run?.offline || true)) available.push('wp');
  if (s.wpUrl && (fixtures || (s.woo?.key && s.woo?.secret))) available.push('woo');

  if (!available.includes('sqldump')) {
    notes.push('No SQL dump configured: password hashes, `_`-prefixed meta and Woo order line items cannot be read. Customers would have to reset their passwords.');
  }
  if (!available.length) {
    notes.push('No source is configured at all. Set source.wpUrl, source.sqlDumpPath or source.wxrPath.');
  }

  const byStream = {};
  for (const stream of STREAMS) {
    byStream[stream] = PRECEDENCE[stream].filter(sys => available.includes(sys) && (BULK[sys] || IMPL[sys]?.[stream]));
  }
  return { available, byStream, notes };
}

// ---------------------------------------------------------------- one stream

/**
 * Extract one stream from the best available source, or from all of them
 * merged. Yields RawRecords; also writes out/raw/<stream>.jsonl unless
 * `opts.write === false`.
 * @returns {AsyncGenerator<import('../../schema/types.js').RawRecord>}
 */
export async function* extractStream(ctx, stream, opts = {}) {
  const log = ctxLog(ctx, `extract:${stream}`);
  const plan = planSources(ctx);
  const sources = opts.sources?.length ? opts.sources.filter(s => plan.byStream[stream].includes(s)) : plan.byStream[stream];

  if (!sources.length) {
    addIssue(ctx, {
      severity: 'info', area: `extract:${stream}`, source_ref: stream,
      message: `No configured source can produce "${stream}".`,
      suggested_fix: `Sources that could: ${PRECEDENCE[stream].join(' > ')}. Configure one of them.`,
    });
    return;
  }

  const merge = opts.merge ?? ctx.config?.source?.mergeSources ?? false;
  if (!merge || sources.length === 1) {
    const winner = sources[0];
    log.debug(`source: ${winner}${sources.length > 1 ? ` (also available: ${sources.slice(1).join(', ')})` : ''}`);
    yield* IMPL[winner][stream](ctx, opts);
    return;
  }

  // ---- merge mode --------------------------------------------------------
  // Every source is read into memory for this stream, then reconciled field by
  // field. Opt-in (source.mergeSources) because it costs one stream's worth of
  // RAM; the default single-source path streams straight to disk.
  const perSource = new Map();
  for (const sys of sources) {
    const mem = createMemorySink(stream);
    for await (const _rec of IMPL[sys][stream](ctx, { ...opts, sink: mem, write: false })) { /* drained into mem */ }
    perSource.set(sys, mem);
    log.debug(`${sys}: ${mem.stats.written} record(s)`);
  }

  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, stream, opts));
  const keys = new Set();
  for (const mem of perSource.values()) for (const rec of mem.values()) keys.add(recordKey(rec));

  for (const key of keys) {
    const contributors = sources
      .map(sys => ({ sys, rec: perSource.get(sys).get(key) }))
      .filter(c => c.rec);
    const merged = mergeRecords(contributors);
    if (!sink || await sink.write(merged)) yield merged;
  }
  await sink?.close();
}

/**
 * Field-level merge. Contributors arrive best-first.
 * The result carries `_provenance` (field → source) and `_sources` (every
 * source row that contributed), so nothing about the merge is a mystery.
 */
export function mergeRecords(contributors) {
  const [best, ...rest] = contributors;
  if (!rest.length) return best.rec;

  const data = {};
  const provenance = {};
  const keys = new Set(contributors.flatMap(c => Object.keys(c.rec.data || {})));

  for (const key of keys) {
    if (DEEP_KEYS.has(key)) {
      const merged = {};
      // Walk worst → best so the best source overwrites last.
      for (const c of [...contributors].reverse()) {
        const v = c.rec.data?.[key];
        if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
        for (const [k, val] of Object.entries(v)) {
          if (isEmptyValue(val)) continue;
          merged[k] = val;
          provenance[`${key}.${k}`] = c.sys;
        }
      }
      if (Object.keys(merged).length) data[key] = merged;
      continue;
    }
    for (const c of contributors) {
      const v = c.rec.data?.[key];
      if (isEmptyValue(v)) continue;
      data[key] = v;
      provenance[key] = c.sys;
      break;
    }
    if (!(key in data)) {
      data[key] = best.rec.data?.[key] ?? null;
      provenance[key] = best.sys;
    }
  }

  return {
    source: best.rec.source,
    type: best.rec.type,
    id: best.rec.id,
    ...(best.rec.url || contributors.find(c => c.rec.url) ? { url: best.rec.url || contributors.find(c => c.rec.url).rec.url } : {}),
    fetchedAt: best.rec.fetchedAt,
    data: {
      ...data,
      _provenance: provenance,
      _sources: contributors.map(c => ({ system: c.rec.source, type: c.rec.type, id: c.rec.id, url: c.rec.url ?? null })),
    },
    ...(best.rec.raw !== undefined ? { raw: best.rec.raw } : {}),
  };
}

function isEmptyValue(v) {
  if (isBlank(v)) return true;
  if (Array.isArray(v)) return v.length === 0;
  if (v && typeof v === 'object') return Object.keys(v).length === 0;
  return false;
}

// ---------------------------------------------------------------- the stage

/**
 * The whole extract stage: probe, then every stream, then reconciliation.
 * @param {object} ctx
 * @param {{only?:string[], probe?:boolean, merge?:boolean}} [opts]
 * @returns {Promise<{counts:Record<string,number>, plan:object, files:string[]}>}
 */
export async function runExtract(ctx, opts = {}) {
  const log = ctxLog(ctx, 'extract');
  const out = ctxOut(ctx);
  await out.ensureAll?.();

  const plan = planSources(ctx);
  for (const note of plan.notes) {
    addIssue(ctx, {
      severity: note.startsWith('No source') ? 'blocker' : 'warn',
      area: 'extract', source_ref: 'config.source', message: note,
      suggested_fix: 'See migration/README.md → Quick start → "Point it at the real site" for how to obtain each source, and out/raw/site-fingerprint.md for what this particular site exposes.',
    });
  }
  log.info(`sources available: ${plan.available.join(', ') || 'none'}`);

  // ---- probe -------------------------------------------------------------
  let fingerprint = await probeMod.loadFingerprint(ctx);
  if (opts.probe !== false && (!fingerprint || opts.probe === true)) {
    fingerprint = await probeMod.probeSite(ctx, opts.probeOpts || {});
  }

  const wanted = opts.only?.length ? STREAMS.filter(s => opts.only.includes(s)) : STREAMS;
  const merge = opts.merge ?? ctx.config?.source?.mergeSources ?? false;
  const counts = {};
  const usedBy = {};

  // ---- bulk sources first (one file pass each) ---------------------------
  if (!merge) {
    for (const [sys, runAll] of Object.entries(BULK)) {
      const streams = wanted.filter(s => plan.byStream[s]?.[0] === sys);
      if (!streams.length) continue;
      const got = await runAll(ctx, { ...opts, streams });
      // Mark every stream this pass OWNED, not just the ones that produced
      // rows — otherwise an empty stream (no comments, no attachments) would be
      // re-run on its own and read the whole dump again for nothing.
      for (const s of streams) { counts[s] = (counts[s] || 0) + (got[s] || 0); usedBy[s] = sys; }
    }
  }

  // ---- everything else, stream by stream ---------------------------------
  for (const stream of wanted) {
    if (!merge && usedBy[stream]) continue;
    const sources = plan.byStream[stream];
    if (!sources.length) continue;
    let n = 0;
    for await (const _rec of extractStream(ctx, stream, { ...opts, merge })) n++;
    counts[stream] = (counts[stream] || 0) + n;
    usedBy[stream] = merge && sources.length > 1 ? `merged(${sources.join('+')})` : sources[0];
  }

  // ---- store reconciliation ---------------------------------------------
  let reconciliation = null;
  if (plan.available.includes('woo') && (wanted.includes('orders') || wanted.includes('products'))) {
    reconciliation = await wooRest.reconcile(ctx, opts);
  }

  const summary = {
    generatedAt: ctxNowIso(ctx),
    runId: ctx?.runId ?? null,
    mode: ctx.config?.run?.useFixtures ? 'fixtures' : ctx.config?.run?.offline ? 'offline' : 'live',
    sourcesAvailable: plan.available,
    precedence: PRECEDENCE,
    sourceUsedPerStream: usedBy,
    counts,
    fingerprint: fingerprint ? {
      postTypes: fingerprint.postTypes?.length ?? 0,
      taxonomies: fingerprint.taxonomies?.length ?? 0,
      customFields: fingerprint.plugins?.customFields?.detected ?? 'unknown',
      orderStorage: fingerprint.woocommerce?.orderStorage ?? 'unknown',
    } : null,
    reconciliation: reconciliation ? { mismatches: reconciliation.mismatches } : null,
    http: ctx.http?.stats?.() ?? null,
    notes: plan.notes,
  };
  await writeJson(out.raw('_extract-summary.json'), summary);
  log.info(`extract done — ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(' ') || 'nothing'}`);

  return { counts, plan, summary, files: wanted.map(s => out.raw(`${s}.jsonl`)) };
}

// ---------------------------------------------------------------- contract API

/* The six generator names CONTRACTS.md §4.1 names, source-agnostic. */
export const extractPosts = (ctx, opts) => extractStream(ctx, 'posts', opts);
export const extractTerms = (ctx, opts) => extractStream(ctx, 'terms', opts);
export const extractUsers = (ctx, opts) => extractStream(ctx, 'users', opts);
export const extractProducts = (ctx, opts) => extractStream(ctx, 'products', opts);
export const extractOrders = (ctx, opts) => extractStream(ctx, 'orders', opts);
export const extractMedia = (ctx, opts) => extractStream(ctx, 'media', opts);
export const extractComments = (ctx, opts) => extractStream(ctx, 'comments', opts);
export const extractMenus = (ctx, opts) => extractStream(ctx, 'menus', opts);
export const extractOptions = (ctx, opts) => extractStream(ctx, 'options', opts);
