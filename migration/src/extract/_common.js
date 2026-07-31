/* ============================================================
   extract/_common.js — the plumbing every extractor shares.

   Nothing here is source-specific. It exists so that wp-rest.js,
   woo-rest.js, wxr.js and sql-dump.js all behave identically on the
   four things that decide whether a migration is trustworthy:

     • the RawRecord envelope           (CONTRACTS.md §3)
     • append-only, resumable output    (out/raw/<name>.jsonl)
     • Issues instead of exceptions     (CONTRACTS.md §5)
     • operator-facing remediation text when a request is refused

   Ownership: src/extract/**. Imports only from src/lib and schema.
   ============================================================ */

import path from 'node:path';
import { appendJsonl, readJsonl, readJson, writeJson, exists, removeFile, outPaths, ensureDir, assertInsideOut } from '../lib/fsx.js';
import { cleanField, repairMojibake } from '../lib/text.js';
import { decodeEntities } from '../lib/xml.js';
import { contentHash } from '../lib/hash.js';
import { toIso, DEFAULT_TZ } from '../lib/dates.js';
import { nullLogger } from '../lib/log.js';
import { HttpError, OfflineMissError } from '../lib/http.js';
import { SOURCE_SYSTEMS } from '../../schema/types.js';

const SOURCES = new Set(SOURCE_SYSTEMS);

// ---------------------------------------------------------------- ctx adapters
/* Extractors must run under the real CLI-built ctx AND standalone (smoke runs,
   a single-module re-run). These accessors degrade instead of throwing so a
   half-built ctx never costs us an extraction. */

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

/** ONE timestamp for the whole run — determinism depends on it (CONTRACTS §2). */
export function ctxNowIso(ctx) {
  const now = ctx?.now instanceof Date ? ctx.now : new Date();
  return toIso(now, ctxTz(ctx));
}

export function isResume(ctx) {
  return ctx?.config?.run?.resume !== false;
}

export function runLimit(ctx, opts = {}) {
  const n = Number(opts.limit ?? ctx?.config?.run?.limit ?? 0);
  return Number.isFinite(n) && n > 0 ? n : Infinity;
}

/**
 * `--limit=N` for an extractor that produces several streams from one file
 * pass. Capping the TOTAL would mean a smoke run of a SQL dump returned 5 users
 * and nothing else; capping per stream gives 5 of each, which is what makes a
 * smoke run useful. Returns null once every stream is full.
 */
export function streamLimiter(limit, stopWhenFull = []) {
  const counts = new Map();
  return {
    take(stream) {
      const n = counts.get(stream) || 0;
      if (n >= limit) return false;
      counts.set(stream, n + 1);
      return true;
    },
    /**
     * True only when the named streams are ALL at the cap. Used to abandon a
     * streaming read early; the list must be streams the source always has,
     * otherwise a site with no comments would cut the read short.
     */
    get exhausted() {
      return limit !== Infinity && stopWhenFull.length > 0
        && stopWhenFull.every(s => (counts.get(s) || 0) >= limit);
    },
    counts,
  };
}

/**
 * Add an Issue. Never throws — a broken issue collector must not take down an
 * extraction that is otherwise fine.
 */
export function addIssue(ctx, issue) {
  const rec = { severity: 'warn', ...issue };
  try {
    if (ctx?.issues?.add) ctx.issues.add(rec);
    else (ctx?.cache?.get?.('extract:issues') ?? stashIssue(ctx, rec));
  } catch { /* fall through to the log */ }
  const log = ctxLog(ctx, rec.area || 'extract');
  const line = `${rec.message}${rec.suggested_fix ? ` — fix: ${rec.suggested_fix}` : ''}`;
  if (rec.severity === 'blocker') log.error(line, rec.context);
  else if (rec.severity === 'warn') log.warn(line, rec.context);
  else log.debug(line, rec.context);
  return rec;
}

function stashIssue(ctx, rec) {
  if (!ctx || !ctx.cache || typeof ctx.cache.set !== 'function') return;
  const list = ctx.cache.get('extract:issues') || [];
  list.push(rec);
  ctx.cache.set('extract:issues', list);
}

export function countUp(ctx, name, n = 1) {
  try { ctx?.log?.count?.(name, n); } catch { /* counters are best-effort */ }
}

// ---------------------------------------------------------------- text

/**
 * A value straight off the wire, made safe for a canonical field later:
 * mojibake repaired, punctuation normalized, whitespace squished.
 * `decode` is for sources that HTML-encode their strings (WP REST renders
 * titles: `Chain O&#8217; Lakes`). WXR CDATA and SQL columns are already
 * literal, so decoding them again could corrupt a genuine "&amp;".
 */
export function cleanText(s, { decode = false } = {}) {
  if (s === null || s === undefined) return '';
  const str = String(s);
  return cleanField(decode ? decodeEntities(str) : str);
}

/**
 * A META value. Encoding damage is repaired (`AndrÃ©` → `André`) and, for
 * sources that render HTML, entities are decoded — but punctuation is NOT
 * normalized and whitespace is NOT squished.
 *
 * That restraint is deliberate. `Jun 27–29, 2026` and `Chain O’ Lakes Park`
 * must reach the transform stage byte-for-byte as the owner typed them; it is
 * transform's job to interpret them, and `cleanField` would quietly rewrite the
 * en dash and the smart quote first. Extract fixes corruption, nothing else.
 *
 * @param {*} v         string, array or plain object
 * @param {{decode?:boolean, onRepair?:(before:string, after:string)=>void}} [opts]
 */
export function cleanMeta(v, { decode = false, onRepair } = {}) {
  if (typeof v === 'string') {
    const decoded = decode ? decodeEntities(v) : v;
    const fixed = repairMojibake(decoded);
    if (onRepair && fixed !== decoded) onRepair(decoded, fixed);
    return fixed;
  }
  if (Array.isArray(v)) return v.map(x => cleanMeta(x, { decode, onRepair }));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = cleanMeta(val, { decode, onRepair });
    return out;
  }
  return v;
}

/**
 * Collect mojibake repairs and report them as ONE `info` issue per area rather
 * than one per field — a site with a bad encoding has thousands of them.
 */
export function repairReporter(ctx, area) {
  const seen = [];
  return {
    note(ref, key, before, after) { if (seen.length < 5000) seen.push({ ref, key, before, after }); },
    get count() { return seen.length; },
    flush() {
      if (!seen.length) return;
      addIssue(ctx, {
        severity: 'info', area, source_ref: area,
        message: `Repaired Windows-1252 mojibake in ${seen.length} field(s) (e.g. ${seen.slice(0, 3).map(s => `${s.ref}.${s.key}: "${s.before}" → "${s.after}"`).join('; ')}).`,
        suggested_fix: 'No action needed — the original bytes are still in the source. Verify a couple of accented names in the report before go-live.',
        context: { count: seen.length, examples: seen.slice(0, 20) },
      });
    },
  };
}

/** Body HTML: repair encoding, keep the markup and the line breaks intact. */
export function cleanHtml(s, { decode = false } = {}) {
  if (s === null || s === undefined) return '';
  const str = repairMojibake(String(s));
  return (decode ? decodeEntities(str) : str).trim();
}

/** Source ids are ALWAYS strings in a RawRecord (CONTRACTS §3). */
export function asId(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

export function isBlank(v) {
  return v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
}

// ---------------------------------------------------------------- RawRecord

/**
 * The one envelope every extractor yields (CONTRACTS.md §3).
 * Key order is fixed so out/raw/*.jsonl diffs cleanly between runs.
 * @returns {import('../../schema/types.js').RawRecord}
 */
export function makeRecord(ctx, { source, type, id, url, data, raw }) {
  if (!SOURCES.has(source)) throw new TypeError(`makeRecord: unknown source '${source}'`);
  const rec = {
    source,
    type: String(type || 'unknown'),
    id: asId(id),
    ...(url ? { url: String(url) } : {}),
    fetchedAt: ctxNowIso(ctx),
    data: data || {},
  };
  if (raw !== undefined) rec.raw = raw;
  return rec;
}

/** Identity of a record inside one stream, independent of which source read it. */
export function recordKey(rec) {
  return `${rec.type}|${rec.id}`;
}

/** Change detection for resume. `raw` is excluded: it is a diagnostic copy, and
    two sources legitimately disagree about it without the data having changed. */
export function recordHash(rec) {
  return contentHash({ source: rec.source, type: rec.type, id: rec.id, url: rec.url ?? null, data: rec.data });
}

// ---------------------------------------------------------------- sink

/**
 * Append-only writer for out/raw/<name>.jsonl.
 *
 * Resume model, stated plainly because downstream stages depend on it:
 *   • The file is APPEND-ONLY. A re-extract of an unchanged row writes nothing.
 *   • A re-extract of a CHANGED row appends a new line; readers take the LAST
 *     occurrence of a (type,id) key as authoritative.
 *   • `--no-resume` (config.run.resume === false) truncates and starts clean.
 * Existing keys are read back from the file itself rather than from a side
 * ledger, so a run that crashed between the append and the checkpoint write
 * still resumes exactly, with no duplicates.
 */
export async function createSink(ctx, name, opts = {}) {
  const out = ctxOut(ctx);
  // Rule 7, enforced rather than assumed: nothing this pipeline produces may
  // land outside out/. (Extraction still writes under --dry-run: dry-run
  // governs the DESTINATION system, and out/ is our own workspace.)
  const file = assertInsideOut(out.raw(`${name}.jsonl`), out.dir);
  const log = ctxLog(ctx, `extract:${name}`);
  const batchSize = opts.batchSize ?? 500;
  const resume = opts.resume ?? isResume(ctx);

  const known = new Map();   // key -> content hash from a previous run
  const written = new Set(); // keys written during THIS run
  let buffer = [];
  const stats = { written: 0, skipped: 0, superseded: 0, duplicates: 0, existing: 0 };

  await ensureDir(path.dirname(file));
  if (!resume || opts.fresh) {
    await removeFile(file);
  } else if (await exists(file)) {
    for await (const rec of readJsonl(file, { onBadLine: b => log.warn(`ignoring malformed line ${b.lineNo} in ${name}.jsonl`) })) {
      if (!rec || !rec.type) continue;
      known.set(recordKey(rec), recordHash(rec));
      stats.existing++;
    }
    if (stats.existing) log.debug(`resume: ${stats.existing} record(s) already in ${name}.jsonl`);
  }

  async function flush() {
    if (!buffer.length) return 0;
    const n = await appendJsonl(file, buffer);
    buffer = [];
    return n;
  }

  return {
    name,
    file,
    stats,
    /** @returns {Promise<boolean>} true when the record was queued for writing */
    async write(rec) {
      const key = recordKey(rec);
      if (written.has(key)) { stats.duplicates++; countUp(ctx, 'extract:duplicate-suppressed'); return false; }
      const hash = recordHash(rec);
      // CONTRACTS §4.1: consult the idmap before yielding. It is a *second*
      // opinion, never the only one — the idmap's content_hash belongs to the
      // canonical entity transform produced, not to this raw record, so it can
      // only ever say "skip", never cause a false skip. Extract deliberately
      // does NOT write to the idmap: transform owns those rows, and stamping
      // them here would erase the source→target mapping the redirect map needs.
      if (resume && ctx?.idmap?.unchanged?.(rec.source, rec.type, rec.id, hash)) {
        stats.skipped++; written.add(key); countUp(ctx, 'skip');
        return false;
      }
      const prior = known.get(key);
      if (prior !== undefined) {
        if (prior === hash) { stats.skipped++; written.add(key); countUp(ctx, 'skip'); return false; }
        stats.superseded++;
        countUp(ctx, 'extract:superseded');
      }
      written.add(key);
      buffer.push(rec);
      stats.written++;
      countUp(ctx, `extract:${name}`);
      if (buffer.length >= batchSize) await flush();
      return true;
    },
    has(key) { return written.has(key) || known.has(key); },
    async flush() { return flush(); },
    async close() { await flush(); return { ...stats }; },
  };
}

/** A sink that keeps records in memory — used by index.js when merging sources. */
export function createMemorySink(name) {
  const records = new Map();
  return {
    name,
    stats: { written: 0, skipped: 0, superseded: 0, duplicates: 0, existing: 0 },
    async write(rec) { records.set(recordKey(rec), rec); this.stats.written++; return true; },
    has(key) { return records.has(key); },
    get(key) { return records.get(key); },
    values() { return records.values(); },
    async flush() { return 0; },
    async close() { return { ...this.stats }; },
  };
}

// ---------------------------------------------------------------- checkpoint

/**
 * Per-module resume state under out/state/. Small, atomic, human-readable.
 * The sink handles record-level resume; this handles *cursor* level resume
 * (which page / which order date / which table we had reached).
 */
export async function createCheckpoint(ctx, name) {
  const out = ctxOut(ctx);
  const file = assertInsideOut(out.state(`extract-${name}.json`), out.dir);
  const fresh = { module: name, startedAt: ctxNowIso(ctx), updatedAt: null, cursors: {}, counts: {}, done: [] };
  const data = (isResume(ctx) ? await readJson(file, null) : null) || fresh;
  data.module = name;

  return {
    file,
    data,
    get(key, fallback = null) { return data.cursors[key] ?? fallback; },
    set(key, value) { data.cursors[key] = value; return value; },
    isDone(key) { return Array.isArray(data.done) && data.done.includes(key); },
    markDone(key) { if (!data.done.includes(key)) data.done.push(key); },
    count(key, n) { data.counts[key] = (data.counts[key] || 0) + n; },
    async save() {
      data.updatedAt = ctxNowIso(ctx);
      await writeJson(file, data);
      return file;
    },
  };
}

// ---------------------------------------------------------------- http errors

/**
 * Turn a failed request into something the OWNER can act on. This is the
 * difference between "403" and "the Application Password you created belongs to
 * a Subscriber; here is how to make one on an Administrator account".
 * @returns {{status:number, code:string, message:string, remediation:string,
 *            severity:'blocker'|'warn'|'info', fatal:boolean, offline:boolean}}
 */
export function describeHttpError(err, { what = 'the request', kind = 'wp' } = {}) {
  const status = err instanceof HttpError ? err.status : 0;
  const body = parseErrorBody(err?.body);
  const code = body.code || (err?.name === 'AbortError' ? 'timeout' : err?.code || '');
  const msg = body.message || err?.message || String(err);
  const offline = err instanceof OfflineMissError;

  const wpAuth = [
    'Create a WordPress Application Password on an ADMINISTRATOR account:',
    'wp-admin → Users → Profile → Application Passwords → add "GFN migration (read-only)".',
    'Put the username (NOT the email) in source.auth.user / WP_USER and the generated',
    'password — spaces and all — in source.auth.appPassword / WP_APP_PASSWORD.',
  ].join(' ');
  const wooAuth = [
    'WooCommerce → Settings → Advanced → REST API → Add key, permission "Read".',
    'Put the consumer key/secret in source.woo.key / source.woo.secret (or WOO_KEY / WOO_SECRET).',
    'If the host strips the Authorization header (common on Apache/SiteGround), set',
    'source.woo.useQueryAuth: true to send the credentials as query parameters over HTTPS instead.',
  ].join(' ');

  let remediation;
  let severity = 'warn';
  let fatal = false;

  if (offline) {
    remediation = 'Running --offline (or fixtures) and this response is not in out/cache/. Re-run once online to populate the cache, or add a fixture route for this path.';
    severity = 'info';
  } else if (status === 401 || /rest_not_logged_in|incorrect_password|invalid_username|woocommerce_rest_authentication_error/.test(code)) {
    remediation = kind === 'woo' ? wooAuth : wpAuth;
    severity = 'blocker';
    fatal = true;
  } else if (status === 403) {
    remediation = /rest_user_cannot_view|rest_cannot_view|rest_forbidden_context/.test(code)
      ? `The credential works but lacks the capability to read ${what}. ${wpAuth} An Editor cannot read users or private posts — use an Administrator.`
      : `Access to ${what} was refused (${code || 'rest_forbidden'}). Either the credential lacks the capability, or a security plugin (Wordfence / SiteGround Security / "disable REST API") is blocking it. Allow-list this server's IP, or supply a SQL dump instead (source.sqlDumpPath) — the dump needs no API access at all.`;
    severity = 'warn';
  } else if (status === 404 || code === 'rest_no_route') {
    remediation = `${what} has no REST route on this site. The plugin that provides it may be inactive, the REST API may be disabled, or the route name differs. Check out/raw/site-fingerprint.json for the routes that DO exist.`;
    severity = 'warn';
  } else if (status === 429) {
    remediation = 'The host rate-limited us. Lower http.requestsPerMinute (try 30) and http.concurrency (try 1), then re-run — the disk cache means already-fetched pages cost nothing.';
    severity = 'warn';
  } else if (status >= 500) {
    remediation = 'The site returned a server error. On SiteGround this is usually a PHP memory/timeout on a large query — lower the page size (per_page) and retry, or use the SQL dump path.';
    severity = 'warn';
  } else if (status === 400) {
    remediation = /invalid_page_number|rest_post_invalid_page_number/.test(code)
      ? 'Paged past the end of the result set — this is the normal way WordPress says "no more pages".'
      : `The site rejected a parameter for ${what} (${code}). This usually means an older WordPress that does not support one of the query args.`;
    severity = /invalid_page_number/.test(code) ? 'info' : 'warn';
  } else {
    remediation = `Could not reach ${what}. Check source.wpUrl, DNS, and that the site is not behind a maintenance page or Cloudflare challenge.`;
    severity = 'warn';
    fatal = status === 0 && !offline;
  }

  return { status, code, message: msg, remediation, severity, fatal, offline };
}

function parseErrorBody(body) {
  if (!body) return {};
  if (typeof body === 'object') return body;
  try {
    const j = JSON.parse(String(body));
    return { code: j.code, message: j.message, data: j.data };
  } catch { return { message: String(body).slice(0, 200) }; }
}

/**
 * Run a request, and on failure record an Issue with remediation instead of
 * throwing. Extract NEVER dies on one bad route (CONTRACTS §4.1).
 * @returns {Promise<{ok:boolean, value?:any, error?:object}>}
 */
export async function tryHttp(ctx, { area, what, kind = 'wp', severity }, fn) {
  try {
    return { ok: true, value: await fn() };
  } catch (err) {
    const d = describeHttpError(err, { what, kind });
    addIssue(ctx, {
      severity: severity || d.severity,
      area,
      source_ref: what,
      message: `${what}: ${d.status ? `HTTP ${d.status} ` : ''}${d.code ? `(${d.code}) ` : ''}${d.message}`,
      suggested_fix: d.remediation,
      context: { status: d.status, code: d.code },
    });
    return { ok: false, error: d, raw: err };
  }
}

// ---------------------------------------------------------------- misc

/** `https://site/wp-json` with no double slashes, whatever the config looks like. */
export function restRoot(config) {
  const base = String(config?.source?.wpUrl || '').replace(/\/+$/, '');
  const rest = String(config?.source?.restBase || '/wp-json');
  return `${base}${rest.startsWith('/') ? rest : `/${rest}`}`.replace(/\/+$/, '');
}

export function uniq(list) {
  return [...new Set(list.filter(v => v !== undefined && v !== null && v !== ''))];
}

