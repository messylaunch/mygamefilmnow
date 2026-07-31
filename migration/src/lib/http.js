/* ============================================================
   http.js — the ONLY way this pipeline talks to the live site.

   Non-negotiables baked in here:
     • READ-ONLY. request() refuses any method other than GET/HEAD
       unless the caller passes allowUnsafe:true, which nothing in
       the extract stage ever does.
     • Polite. Bounded concurrency + a per-host minimum interval, so
       we never look like an attack to SiteGround's firewall.
     • Cached to disk, keyed by method+URL. A re-run costs zero
       requests, which is what makes iterating on the transform code
       safe against a production site.
     • --offline serves cache only and throws on a miss, so the
       fixtures/ dataset (and a captured cache) can drive the whole
       pipeline with the network unplugged.
     • Fixture mode resolves requests against the index.json in each
       fixtures subdirectory, so the same extractor code runs
       unchanged against synthetic data.
   ============================================================ */

import path from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ensureDir, readJson, writeJson, exists, readJsonSync } from './fsx.js';
import { nullLogger } from './log.js';

const SAFE_METHODS = new Set(['GET', 'HEAD']);

export class HttpError extends Error {
  constructor(message, { status, url, body, retryable } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status ?? 0;
    this.url = url;
    this.body = body;
    this.retryable = Boolean(retryable);
  }
}

export class OfflineMissError extends HttpError {
  constructor(url) {
    super(`offline: no cached response for ${url}`, { url, status: 0 });
    this.name = 'OfflineMissError';
  }
}

/** Deterministic cache key: method + normalized URL (query params sorted). */
export function cacheKeyFor(method, url) {
  const u = new URL(url);
  const params = [...u.searchParams.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  u.search = params.length ? `?${params.map(([k, v]) => `${enc(k)}=${enc(v)}`).join('&')}` : '';
  const canonical = `${method.toUpperCase()} ${u.origin}${u.pathname}${u.search}`;
  return { canonical, hash: createHash('sha256').update(canonical).digest('hex') };
}
const enc = s => encodeURIComponent(s).replace(/%20/g, '+');

/** Simple counting semaphore. */
function createLimiter(max) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= max || !queue.length) return;
    active++;
    queue.shift()();
  };
  return async function run(fn) {
    await new Promise(res => { queue.push(res); next(); });
    try { return await fn(); } finally { active--; next(); }
  };
}

/** Token-bucket-ish spacing: at most `perMinute` requests to a host. */
function createPacer(perMinute) {
  const minGap = perMinute > 0 ? 60000 / perMinute : 0;
  const lastByHost = new Map();
  return async function pace(host) {
    if (!minGap) return;
    const now = Date.now();
    const earliest = (lastByHost.get(host) || 0) + minGap;
    lastByHost.set(host, Math.max(now, earliest));
    const wait = earliest - now;
    if (wait > 0) await sleep(wait);
  };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/**
 * @param {object} config  the loaded migration config (see lib/config.js)
 * @param {object} [log]
 * @returns {{get:Function, getJson:Function, request:Function, paginate:Function,
 *            stats:Function, cachePathFor:Function}}
 */
export function createHttp(config, log = nullLogger) {
  const h = config.http || {};
  const run = createLimiter(Math.max(1, h.concurrency ?? 2));
  const pace = createPacer(h.requestsPerMinute ?? 60);
  const cacheDir = h.cacheDir || path.join(config.out?.dir || './out', 'cache');
  const offline = Boolean(config.run?.offline);
  const ttlMs = (h.cacheTtlHours ?? 24 * 7) * 3600_000;
  const fixtures = loadFixtureIndex(config, log);

  const stats = {
    requests: 0, cacheHits: 0, cacheWrites: 0, fixtureHits: 0,
    retries: 0, errors: 0, bytes: 0, ms: 0,
  };

  function cachePathFor(method, url) {
    const { hash } = cacheKeyFor(method, url);
    return path.join(cacheDir, hash.slice(0, 2), `${hash}.json`);
  }

  async function readCache(method, url) {
    const p = cachePathFor(method, url);
    const entry = await readJson(p, null);
    if (!entry) return null;
    if (!offline && ttlMs > 0 && Date.now() - Date.parse(entry.fetchedAt || 0) > ttlMs) return null;
    return entry;
  }

  async function writeCache(method, url, entry) {
    await ensureDir(path.dirname(cachePathFor(method, url)));
    await writeJson(cachePathFor(method, url), entry, { pretty: false });
    stats.cacheWrites++;
  }

  /**
   * @param {string} url
   * @param {object} [opts]
   * @param {string} [opts.method='GET']
   * @param {Record<string,string>} [opts.headers]
   * @param {Record<string,string|number>} [opts.query]
   * @param {'wp'|'woo'|null} [opts.auth]  which credential set to attach
   * @param {boolean} [opts.cache=true]
   * @param {boolean} [opts.allowUnsafe=false]  MUST be true for non-GET/HEAD
   * @param {number} [opts.timeoutMs]
   * @returns {Promise<{status:number, headers:Record<string,string>, body:string,
   *                    url:string, fromCache:boolean, fetchedAt:string}>}
   */
  async function request(url, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    if (!SAFE_METHODS.has(method) && !opts.allowUnsafe) {
      throw new HttpError(
        `Refusing ${method} ${url}: extraction is read-only. Pass allowUnsafe:true only for a deliberate, reviewed write.`,
        { url, status: 0 },
      );
    }

    const full = withQuery(url, opts.query);
    const useCache = opts.cache !== false;

    if (fixtures) {
      const hit = fixtures.resolve(method, full);
      if (hit) {
        stats.fixtureHits++;
        // Fixtures model failures too (403 on a protected route, 429 with
        // Retry-After). Surface them exactly as a live response would, so the
        // extractors' error handling is exercised offline.
        if (hit.status >= 400) {
          stats.errors++;
          throw new HttpError(`HTTP ${hit.status} for ${full}`, {
            status: hit.status, url: full, body: String(hit.body).slice(0, 500),
            retryable: hit.status === 429 || hit.status >= 500,
          });
        }
        return hit;
      }
      if (fixtures.strict) throw new OfflineMissError(`${full} (no fixture route)`);
    }

    if (useCache) {
      const cached = await readCache(method, full);
      if (cached) { stats.cacheHits++; log.debug('cache hit', { url: full }); return { ...cached, fromCache: true }; }
    }
    if (offline) throw new OfflineMissError(full);

    const host = new URL(full).host;
    const maxAttempts = Math.max(1, (h.retries ?? 4) + 1);

    return run(async () => {
      let lastErr;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        await pace(host);
        const t0 = Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? h.timeoutMs ?? 30000);
        try {
          stats.requests++;
          const res = await fetch(full, {
            method,
            headers: { 'user-agent': h.userAgent || 'gfn-migration/1.0 (+read-only)', accept: 'application/json, */*', ...authHeaders(config, opts.auth), ...(opts.headers || {}) },
            signal: controller.signal,
            redirect: 'follow',
          });
          const body = method === 'HEAD' ? '' : await res.text();
          stats.bytes += body.length;
          stats.ms += Date.now() - t0;

          if (res.status === 429 || res.status >= 500) {
            const wait = retryAfterMs(res) ?? backoffMs(attempt, h);
            lastErr = new HttpError(`HTTP ${res.status} for ${full}`, { status: res.status, url: full, body: body.slice(0, 500), retryable: true });
            if (attempt < maxAttempts) {
              stats.retries++;
              log.warn(`HTTP ${res.status} — retry ${attempt}/${maxAttempts - 1} in ${Math.round(wait)}ms`, { url: full });
              await sleep(wait);
              continue;
            }
            throw lastErr;
          }
          if (!res.ok) {
            stats.errors++;
            throw new HttpError(`HTTP ${res.status} for ${full}`, { status: res.status, url: full, body: body.slice(0, 500) });
          }

          const entry = {
            url: full, status: res.status,
            headers: Object.fromEntries([...res.headers.entries()].map(([k, v]) => [k.toLowerCase(), v])),
            body, fetchedAt: new Date().toISOString(),
          };
          if (useCache) await writeCache(method, full, entry);
          return { ...entry, fromCache: false };
        } catch (err) {
          clearTimeout(timer);
          if (err instanceof HttpError && !err.retryable) throw err;
          lastErr = err;
          const isAbort = err.name === 'AbortError';
          if (attempt >= maxAttempts) break;
          stats.retries++;
          const wait = backoffMs(attempt, h);
          log.warn(`${isAbort ? 'timeout' : err.message} — retry ${attempt}/${maxAttempts - 1} in ${Math.round(wait)}ms`, { url: full });
          await sleep(wait);
        } finally {
          clearTimeout(timer);
        }
      }
      stats.errors++;
      throw lastErr instanceof Error ? lastErr : new HttpError(String(lastErr), { url: full });
    });
  }

  async function get(url, opts) { return request(url, { ...opts, method: 'GET' }); }

  async function getJson(url, opts) {
    const res = await get(url, opts);
    try {
      return { ...res, json: res.body ? JSON.parse(res.body) : null };
    } catch (err) {
      throw new HttpError(`Response was not JSON: ${err.message}`, { url: res.url, status: res.status, body: res.body.slice(0, 300) });
    }
  }

  /**
   * WordPress/WooCommerce REST pagination. Honors X-WP-TotalPages when
   * present, otherwise stops on the first short/empty page.
   * @yields {{items:any[], page:number, total:number|null, res:object}}
   */
  async function* paginate(url, opts = {}) {
    const perPage = opts.perPage ?? 100;
    let page = opts.startPage ?? 1;
    let totalPages = null;
    for (;;) {
      const res = await getJson(url, { ...opts, query: { ...(opts.query || {}), page, per_page: perPage } });
      const items = Array.isArray(res.json) ? res.json : (res.json ? [res.json] : []);
      if (totalPages === null) {
        const tp = res.headers['x-wp-totalpages'];
        totalPages = tp ? Number(tp) : null;
      }
      const total = res.headers['x-wp-total'] ? Number(res.headers['x-wp-total']) : null;
      yield { items, page, total, res };
      if (!items.length) return;
      if (totalPages !== null && page >= totalPages) return;
      if (totalPages === null && items.length < perPage) return;
      if (opts.maxPages && page - (opts.startPage ?? 1) + 1 >= opts.maxPages) return;
      page++;
    }
  }

  return { request, get, getJson, paginate, cachePathFor, stats: () => ({ ...stats }) };
}

// ---------------------------------------------------------------- helpers

function withQuery(url, query) {
  if (!query || !Object.keys(query).length) return url;
  const u = new URL(url);
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    u.searchParams.set(k, String(v));
  }
  return u.toString();
}

/**
 * WP application passwords -> Basic auth. Woo -> Basic auth with key/secret.
 * Nothing here is ever logged; see config.redactSecrets.
 */
function authHeaders(config, which) {
  if (!which) return {};
  const src = config.source || {};
  if (which === 'wp' && src.auth?.user && src.auth?.appPassword) {
    const token = Buffer.from(`${src.auth.user}:${src.auth.appPassword}`).toString('base64');
    return { authorization: `Basic ${token}` };
  }
  if (which === 'woo' && src.woo?.key && src.woo?.secret) {
    const token = Buffer.from(`${src.woo.key}:${src.woo.secret}`).toString('base64');
    return { authorization: `Basic ${token}` };
  }
  return {};
}

function retryAfterMs(res) {
  const ra = res.headers.get('retry-after');
  if (!ra) return null;
  if (/^\d+$/.test(ra)) return Number(ra) * 1000;
  const when = Date.parse(ra);
  return Number.isNaN(when) ? null : Math.max(0, when - Date.now());
}

/** Exponential backoff with full jitter, capped. */
function backoffMs(attempt, h) {
  const base = h.retryBaseMs ?? 500;
  const cap = h.retryMaxMs ?? 30000;
  const exp = Math.min(cap, base * 2 ** (attempt - 1));
  return Math.random() * exp;
}

// ---------------------------------------------------------------- fixtures

/**
 * Fixture mode. `config.source.fixturesDir` points at migration/fixtures; each
 * subdirectory that has an index.json contributes routes:
 *
 *   { "baseUrl": "https://www.mygamefilmnow.com",
 *     "routes": [ { "path": "/wp-json/wp/v2/gfn_team",
 *                   "query": {"page":"1","per_page":"100"},
 *                   "file": "gfn_team-p1.json",
 *                   "status": 200,
 *                   "headers": {"x-wp-total":"12","x-wp-totalpages":"2"} } ] }
 *
 * Matching is exact on path + declared query keys; a route with no `query`
 * matches any query on that path (used for single-page endpoints).
 */
function loadFixtureIndex(config, log) {
  const dir = config.source?.fixturesDir;
  if (!dir || !config.run?.useFixtures) return null;

  const routes = [];
  for (const sub of config.source.fixtureSets || ['wp-rest', 'woo-rest']) {
    const indexPath = path.join(dir, sub, 'index.json');
    let index;
    try { index = readJsonSync(indexPath); } catch { continue; }
    for (const r of index.routes || []) {
      routes.push({ ...r, _dir: path.join(dir, sub), _base: index.baseUrl || config.source.wpUrl });
    }
  }
  if (!routes.length) {
    log.warn('fixtures requested but no index.json found', { dir });
    return null;
  }
  log.info(`fixture mode: ${routes.length} routes from ${dir}`);

  return {
    strict: config.source.fixturesStrict !== false,
    resolve(method, url) {
      const u = new URL(url);
      const candidates = routes.filter(r => r.path === u.pathname && (r.method || 'GET') === method);
      const match = candidates.find(r => r.query && Object.entries(r.query).every(([k, v]) => u.searchParams.get(k) === String(v)))
        || candidates.find(r => !r.query);
      if (!match) return null;
      const body = readFixtureBody(path.join(match._dir, match.file));
      return {
        url, status: match.status ?? 200,
        headers: lower(match.headers || {}),
        body, fetchedAt: new Date().toISOString(), fromCache: true, fromFixture: true,
      };
    },
  };
}

/** Read as text so the JSON stays byte-identical to what a real response holds. */
function readFixtureBody(p) {
  return readFileSync(p, 'utf8');
}

function lower(obj) {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k.toLowerCase(), String(v)]));
}

export async function checkExists(http, url, opts) {
  try { await http.request(url, { ...opts, method: 'HEAD' }); return true; }
  catch (err) { if (err instanceof HttpError && err.status >= 400 && err.status < 500) return false; throw err; }
}
