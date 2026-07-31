/* ============================================================
   extract/probe.js — RUN THIS FIRST, against any WordPress site.

   Everything else in the migration is adaptive because of this file.
   Nothing downstream hard-codes "gfn_team" or "jet_division"; it reads
   out/raw/site-fingerprint.json and works with whatever the site
   actually has.

   What it discovers, with no prior knowledge of the site:
     • WordPress version, home/site URL, timezone, language
     • whether the REST API is reachable at all, and under what auth
     • every registered post type (custom or not) with a row count
     • every taxonomy, its terms, and which post types use it
     • whether WooCommerce + its REST API are present and authorized
     • which custom-field / page-builder plugin is in use — ACF vs
       JetEngine (Crocoblock) vs Pods vs Toolset vs Meta Box — sniffed
       from /wp-json namespaces, from meta-key shape, and from the
       plugin paths in the homepage HTML
     • the permalink structure and each post type's rewrite base
       (this is what the 301 map is built from)
     • THE META-KEY CENSUS: for a sample of posts of each type, every
       meta key with its frequency, example values, and an inferred
       semantic guess ("looks like a YouTube URL", "looks like a price")

   Read-only. Degrades on every failure — a site that blocks half its
   REST routes still produces a useful fingerprint.
   ============================================================ */

import { writeJson, writeFileAtomic, readJson, exists } from '../lib/fsx.js';
import { streamRows, readSchemas, streamStatements, detectTablePrefix, isSerializedPhp } from '../lib/sqldump.js';
import { streamElements, postmetaToMap, first, textOf } from '../lib/xml.js';
import { parseWpDate, parseDateRange } from '../lib/dates.js';
import { repairMojibake } from '../lib/text.js';
import {
  addIssue, ctxLog, ctxNowIso, ctxOut, restRoot, tryHttp, uniq, asId, cleanText,
} from './_common.js';

export const descriptor = {
  name: 'site-fingerprint',
  sources: ['wp', 'sqldump', 'wxr'],
  requires: [],
  streams: [],
  writes: ['raw/site-fingerprint.json', 'raw/site-fingerprint.md'],
};

const WP_V2 = 'wp/v2';

/**
 * @param {object} ctx
 * @param {{sampleSize?:number, maxTerms?:number, skipHtml?:boolean}} [opts]
 * @returns {Promise<object>} the fingerprint (also written to out/raw/)
 */
export async function probeSite(ctx, opts = {}) {
  const log = ctxLog(ctx, 'extract:probe');
  const out = ctxOut(ctx);
  const cfg = ctx.config;
  const sampleSize = opts.sampleSize ?? 25;

  const fp = {
    generatedAt: ctxNowIso(ctx),
    runId: ctx?.runId ?? null,
    target: cfg?.source?.wpUrl || null,
    mode: cfg?.run?.useFixtures ? 'fixtures' : cfg?.run?.offline ? 'offline-cache' : 'live',
    sources: {
      rest: Boolean(cfg?.source?.wpUrl),
      sqlDump: Boolean(cfg?.source?.sqlDumpPath),
      wxr: Boolean(cfg?.source?.wxrPath),
      wooCredentials: Boolean(cfg?.source?.woo?.key && cfg?.source?.woo?.secret),
      wpCredentials: Boolean(cfg?.source?.auth?.user && cfg?.source?.auth?.appPassword),
    },
    wordpress: {
      version: null, versionSource: null, homeUrl: null, siteUrl: null,
      name: null, description: null, timezone: null, gmtOffset: null, language: null,
      permalinkStructure: null, permalinkEvidence: [],
    },
    rest: { reachable: false, base: restRoot(cfg), authenticated: null, namespaces: [], routeCount: null, routes: [], notes: [] },
    postTypes: [],
    taxonomies: [],
    woocommerce: {
      present: false, restV3: false, authorized: null, version: null,
      orderStorage: 'unknown', counts: {}, notes: [],
    },
    plugins: { customFields: null, pageBuilder: null, detected: [], evidence: [] },
    metaCensus: { sampledFrom: [], byType: {} },
    database: null,
    totals: {},
    checks: [],
    recommendations: [],
  };

  const check = (name, ok, detail) => { fp.checks.push({ name, ok, detail: detail ?? null }); return ok; };

  // ---- 1. the site itself -------------------------------------------------
  if (fp.sources.rest && !cfg?.run?.useFixtures) await probeHomepage(ctx, fp, check, opts);

  // ---- 2. the REST root ---------------------------------------------------
  await probeRestRoot(ctx, fp, check);

  // ---- 3. post types + counts --------------------------------------------
  await probePostTypes(ctx, fp, check);

  // ---- 4. taxonomies + terms ---------------------------------------------
  await probeTaxonomies(ctx, fp, check, opts);

  // ---- 5. the database, when we were given one ---------------------------
  // Before WooCommerce, because only the table list can answer "HPOS or posts?".
  if (cfg?.source?.sqlDumpPath) await probeSqlDump(ctx, fp, check);

  // ---- 6. WooCommerce -----------------------------------------------------
  await probeWoo(ctx, fp, check);

  // ---- 7. the meta-key census (the payload) ------------------------------
  await censusFromRest(ctx, fp, sampleSize);
  if (cfg?.source?.sqlDumpPath) await censusFromSqlDump(ctx, fp, sampleSize);
  if (cfg?.source?.wxrPath) await censusFromWxr(ctx, fp, sampleSize);
  scoreCensus(fp);
  computeOrderStorage(fp);   // the census is what fills in the per-table row counts

  // ---- 8. who built the custom fields ------------------------------------
  sniffPlugins(fp);

  // ---- 9. what the owner should do about all this ------------------------
  buildRecommendations(ctx, fp);

  fp.totals = {
    postTypes: fp.postTypes.length,
    taxonomies: fp.taxonomies.length,
    knownPosts: fp.postTypes.reduce((n, t) => n + (t.count || 0), 0),
    metaKeys: Object.values(fp.metaCensus.byType).reduce((n, t) => n + t.keys.length, 0),
    checksFailed: fp.checks.filter(c => !c.ok).length,
  };

  await writeJson(out.raw('site-fingerprint.json'), fp);
  await writeFileAtomic(out.raw('site-fingerprint.md'), renderFingerprintMarkdown(fp));
  log.info(`fingerprint written — ${fp.totals.postTypes} post types, ${fp.totals.taxonomies} taxonomies, ${fp.totals.metaKeys} meta keys`);
  return fp;
}

/** Read a fingerprint a previous probe wrote. Extractors use it to stay adaptive. */
export async function loadFingerprint(ctx) {
  const out = ctxOut(ctx);
  const p = out.raw('site-fingerprint.json');
  return (await exists(p)) ? readJson(p, null) : null;
}

// ---------------------------------------------------------------- 1. homepage

async function probeHomepage(ctx, fp, check, opts) {
  if (opts.skipHtml) return;
  const res = await tryHttp(ctx, { area: 'extract:probe', what: 'the site homepage', severity: 'info' },
    () => ctx.http.get(ctx.config.source.wpUrl, { headers: { accept: 'text/html' } }));
  if (!res.ok) { check('homepage reachable', false, res.error.message); return; }
  check('homepage reachable', true);

  const html = String(res.value.body || '');
  const gen = html.match(/<meta[^>]+name=["']generator["'][^>]+content=["']WordPress\s*([0-9.]+)?/i);
  if (gen) { fp.wordpress.version = gen[1] || 'unknown'; fp.wordpress.versionSource = 'generator meta tag'; }

  const apiLink = html.match(/<link[^>]+rel=["']https:\/\/api\.w\.org\/["'][^>]+href=["']([^"']+)["']/i);
  if (apiLink) { fp.rest.base = apiLink[1].replace(/\/+$/, ''); fp.rest.notes.push(`REST base advertised by the site: ${fp.rest.base}`); }

  // /wp-content/plugins/<slug>/ in asset URLs is the most reliable plugin census
  // that does not require an authenticated /wp/v2/plugins call.
  const slugs = new Set();
  for (const m of html.matchAll(/\/wp-content\/plugins\/([a-z0-9][a-z0-9._-]*)\//gi)) slugs.add(m[1].toLowerCase());
  for (const m of html.matchAll(/\/wp-content\/themes\/([a-z0-9][a-z0-9._-]*)\//gi)) fp.plugins.evidence.push({ kind: 'theme', value: m[1] });
  for (const s of slugs) fp.plugins.evidence.push({ kind: 'plugin-asset', value: s });

  const server = res.value.headers?.server;
  if (server) fp.rest.notes.push(`server: ${server}`);
}

// ---------------------------------------------------------------- 2. REST root

async function probeRestRoot(ctx, fp, check) {
  const root = fp.rest.base || restRoot(ctx.config);
  const res = await tryHttp(ctx, { area: 'extract:probe', what: 'the REST API root (/wp-json)', severity: 'info' },
    () => ctx.http.getJson(root, { auth: 'wp' }));

  if (res.ok && res.value.json) {
    const j = res.value.json;
    fp.rest.reachable = true;
    fp.rest.namespaces = j.namespaces || [];
    fp.rest.routeCount = j.routes ? Object.keys(j.routes).length : null;
    fp.rest.routes = j.routes ? Object.keys(j.routes).slice(0, 400) : [];
    fp.rest.authenticated = Boolean(j.authentication && Object.keys(j.authentication).length);
    fp.wordpress.name = cleanText(j.name, { decode: true }) || null;
    fp.wordpress.description = cleanText(j.description, { decode: true }) || null;
    fp.wordpress.homeUrl = j.home || null;
    fp.wordpress.siteUrl = j.url || null;
    fp.wordpress.timezone = j.timezone_string || null;
    fp.wordpress.gmtOffset = j.gmt_offset ?? null;
    fp.wordpress.language = j.site_logo !== undefined ? (j.language || null) : (j.language || null);
    check('REST root readable', true, `${fp.rest.namespaces.length} namespaces`);
  } else {
    check('REST root readable', false, res.ok ? 'no JSON body' : res.error.message);
    fp.rest.notes.push('The /wp-json index was not readable. Some hosts block it while leaving the sub-routes open, so the probe keeps going.');
  }

  // Even without the index, /wp/v2/types proves the REST API is alive.
  const types = await tryHttp(ctx, { area: 'extract:probe', what: '/wp/v2/types', severity: 'warn' },
    () => ctx.http.getJson(`${root}/${WP_V2}/types`, { auth: 'wp' }));
  if (types.ok && types.value.json) {
    fp.rest.reachable = true;
    ctx.cache?.set?.('probe:types', types.value.json);
    check('/wp/v2/types readable', true, `${Object.keys(types.value.json).length} types`);
  } else {
    check('/wp/v2/types readable', false, types.ok ? 'empty' : types.error.message);
  }
}

// ---------------------------------------------------------------- 3. post types

const REST_BASE_GUESS = { category: 'categories', post_tag: 'tags', nav_menu: 'menus', attachment: 'media', post: 'posts', page: 'pages' };

async function probePostTypes(ctx, fp, check) {
  const root = fp.rest.base || restRoot(ctx.config);
  const types = ctx.cache?.get?.('probe:types') || null;
  const configured = ctx.config?.source?.postTypes || [];

  /** @type {Array<{slug:string,name:string,restBase:string|null,taxonomies:string[],hierarchical:boolean}>} */
  let list = [];
  if (types && typeof types === 'object') {
    list = Object.entries(types).map(([slug, t]) => ({
      slug,
      name: cleanText(t?.name, { decode: true }) || slug,
      restBase: t?.rest_base ?? (t?.rest_namespace === false ? null : slug),
      taxonomies: Array.isArray(t?.taxonomies) ? t.taxonomies : [],
      hierarchical: Boolean(t?.hierarchical),
      viewable: t?.viewable ?? null,
      restNamespace: t?.rest_namespace ?? WP_V2,
    }));
  } else {
    list = configured.map(slug => ({ slug, name: slug, restBase: REST_BASE_GUESS[slug] || slug, taxonomies: [], hierarchical: false, viewable: null, restNamespace: WP_V2 }));
    fp.rest.notes.push('Post types came from config.source.postTypes because /wp/v2/types was unreadable. Anything the owner added that is NOT in that list will be missed — get /wp/v2/types working, or supply a SQL dump.');
  }

  for (const t of list) {
    const entry = { ...t, count: null, countSource: null, rewriteBase: null, sampleIds: [], readable: null, note: null };
    if (!t.restBase) {
      entry.note = 'no REST base — this type is not exposed over the REST API (WooCommerce orders are like this). Use the SQL dump or the Woo REST API.';
      fp.postTypes.push(entry);
      continue;
    }
    const url = `${root}/${t.restNamespace || WP_V2}/${t.restBase}`;
    const res = await tryHttp(ctx, { area: 'extract:probe', what: `post type "${t.slug}"`, severity: 'info' },
      () => ctx.http.getJson(url, { auth: 'wp', query: { page: 1, per_page: 5, orderby: 'id', order: 'asc' } }));
    if (res.ok) {
      entry.readable = true;
      const total = res.value.headers?.['x-wp-total'];
      entry.count = total !== undefined ? Number(total) : (Array.isArray(res.value.json) ? res.value.json.length : null);
      entry.countSource = total !== undefined ? 'X-WP-Total' : 'page length (no header)';
      const items = Array.isArray(res.value.json) ? res.value.json : [];
      entry.sampleIds = items.map(i => asId(i.id)).slice(0, 5);
      const link = items.find(i => i.link)?.link;
      if (link) {
        const inferred = inferRewriteBase(link, items.find(i => i.link)?.slug);
        entry.rewriteBase = inferred.base;
        if (t.slug === 'post' && inferred.structure) {
          fp.wordpress.permalinkStructure = inferred.structure;
          fp.wordpress.permalinkEvidence.push(link);
        }
      }
    } else {
      entry.readable = false;
      entry.note = res.error.remediation;
    }
    fp.postTypes.push(entry);
  }
  check('post types enumerated', fp.postTypes.length > 0, `${fp.postTypes.length} types`);
}

/**
 * `https://site/team/lakeland-eagles-12u/` + slug → rewrite base `team`.
 * `https://site/2024/09/some-post/`        → `/%year%/%monthnum%/%postname%/`
 */
export function inferRewriteBase(link, slug) {
  let p;
  try { p = new URL(link).pathname; } catch { return { base: null, structure: null }; }
  const parts = p.split('/').filter(Boolean);
  if (!parts.length) return { base: null, structure: null };
  const last = parts[parts.length - 1];
  const lead = parts.slice(0, -1);
  let structure = null;
  if (lead.length) {
    const tokens = lead.map(seg => (/^\d{4}$/.test(seg) ? '%year%' : /^\d{2}$/.test(seg) ? '%monthnum%' : seg));
    structure = `/${tokens.join('/')}/%postname%/`;
  } else {
    structure = '/%postname%/';
  }
  const base = lead.length && !/^%/.test(lead[0]) && !/^\d{4}$/.test(lead[0]) ? lead.join('/') : null;
  return { base, structure, slugMatchesLast: slug ? last === slug : null };
}

// ---------------------------------------------------------------- 4. taxonomies

async function probeTaxonomies(ctx, fp, check, opts) {
  const root = fp.rest.base || restRoot(ctx.config);
  const maxTerms = opts.maxTerms ?? 200;

  const res = await tryHttp(ctx, { area: 'extract:probe', what: '/wp/v2/taxonomies', severity: 'info' },
    () => ctx.http.getJson(`${root}/${WP_V2}/taxonomies`, { auth: 'wp' }));

  let taxes = [];
  if (res.ok && res.value.json && typeof res.value.json === 'object') {
    taxes = Object.entries(res.value.json).map(([slug, t]) => ({
      slug, name: cleanText(t?.name, { decode: true }) || slug,
      restBase: t?.rest_base || REST_BASE_GUESS[slug] || slug,
      types: t?.types || [], hierarchical: Boolean(t?.hierarchical),
    }));
  } else {
    // Fall back to the union of what the post types declare + what config knows.
    const declared = uniq([
      ...fp.postTypes.flatMap(t => t.taxonomies || []),
      ...(ctx.config?.source?.taxonomies || []),
    ]);
    taxes = declared.map(slug => ({
      slug, name: slug, restBase: REST_BASE_GUESS[slug] || slug,
      types: fp.postTypes.filter(t => (t.taxonomies || []).includes(slug)).map(t => t.slug),
      hierarchical: false,
    }));
    if (taxes.length) fp.rest.notes.push('Taxonomy list inferred from the post-type declarations (the /wp/v2/taxonomies route was unreadable).');
  }

  for (const t of taxes) {
    const entry = { ...t, termCount: null, sampleTerms: [], readable: null, note: null };
    const r = await tryHttp(ctx, { area: 'extract:probe', what: `taxonomy "${t.slug}"`, severity: 'info' },
      () => ctx.http.getJson(`${root}/${WP_V2}/${t.restBase}`, { auth: 'wp', query: { page: 1, per_page: 100, hide_empty: false } }));
    if (r.ok) {
      entry.readable = true;
      const total = r.value.headers?.['x-wp-total'];
      const items = Array.isArray(r.value.json) ? r.value.json : [];
      entry.termCount = total !== undefined ? Number(total) : items.length;
      entry.sampleTerms = items.slice(0, maxTerms).map(term => ({
        id: asId(term.id), name: cleanText(term.name, { decode: true }), slug: term.slug,
        count: term.count ?? null, parent: term.parent ?? 0,
        description: cleanText(term.description, { decode: true }) || null,
        // The single most valuable probe hint for THIS migration: a "league"
        // term whose name carries a year and whose description talks in days is
        // a TOURNAMENT wearing a league costume (fixtures/README.md #6).
        looksLikeEvent: looksLikeEventTerm(term),
      }));
    } else {
      entry.readable = false;
      entry.note = r.error.remediation;
    }
    fp.taxonomies.push(entry);
  }
  check('taxonomies enumerated', fp.taxonomies.length > 0, `${fp.taxonomies.length} taxonomies`);
}

export function looksLikeEventTerm(term) {
  const name = String(term?.name || '');
  const desc = String(term?.description || '');
  const hasYear = /\b(19|20)\d{2}\b/.test(name);
  const eventWord = /\b(classic|tournament|invitational|championship|cup|showcase|jamboree|series|open|shootout)\b/i.test(name);
  const dayWord = /\b(day|days|round|rounds|bracket|pool play|dates?)\b/i.test(desc);
  const score = (hasYear ? 0.4 : 0) + (eventWord ? 0.4 : 0) + (dayWord ? 0.3 : 0);
  return score >= 0.7 ? { verdict: 'tournament', score: Math.min(1, score), signals: { hasYear, eventWord, dayWord } } : null;
}

// ---------------------------------------------------------------- 5. WooCommerce

async function probeWoo(ctx, fp, check) {
  const root = fp.rest.base || restRoot(ctx.config);
  const w = fp.woocommerce;

  w.present = fp.rest.namespaces.some(n => /^wc\//.test(n))
    || fp.postTypes.some(t => t.slug === 'product' || t.slug === 'shop_order')
    || fp.plugins.evidence.some(e => /woocommerce/i.test(e.value));
  w.restV3 = fp.rest.namespaces.includes('wc/v3');

  if (!w.present) { check('WooCommerce detected', false, 'no wc/* namespace, no product post type'); return; }
  check('WooCommerce detected', true, w.restV3 ? 'wc/v3 namespace present' : 'store present, wc/v3 not advertised');

  const probeCount = async (label, path, query = {}) => {
    const r = await tryHttp(ctx, { area: 'extract:probe', what: `WooCommerce ${label}`, kind: 'woo', severity: 'info' },
      () => ctx.http.getJson(`${root}/wc/v3/${path}`, { auth: 'woo', query: { page: 1, per_page: 1, ...query } }));
    if (!r.ok) {
      if (r.error.status === 401 || r.error.status === 403) w.authorized = false;
      w.notes.push(`${label}: ${r.error.message}`);
      return null;
    }
    w.authorized = w.authorized === false ? false : true;
    const total = r.value.headers?.['x-wp-total'];
    return total !== undefined ? Number(total) : (Array.isArray(r.value.json) ? r.value.json.length : null);
  };

  w.counts.products = await probeCount('products', 'products');
  w.counts.orders = await probeCount('orders', 'orders', { status: 'any' });
  w.counts.customers = await probeCount('customers', 'customers', { role: 'all' });
  w.counts.coupons = await probeCount('coupons', 'coupons');

  computeOrderStorage(fp);
  if (w.authorized === false) {
    w.notes.push('The WooCommerce REST credentials were rejected. Orders and refunds are the one thing REST does best — without them we fall back to the SQL dump, which has every line item but not the Woo-computed refund totals.');
  }
}

/**
 * HPOS or legacy? Modern WooCommerce keeps orders in `wp_wc_orders`, not in
 * `wp_posts` — a migration that reads only wp_posts finds zero orders on such a
 * site. Only the database can answer this; REST hides the difference entirely.
 */
function computeOrderStorage(fp) {
  if (!fp.database?.tables) return;
  const t = new Set(fp.database.tables.map(x => String(x).toLowerCase()));
  const p = fp.database.tablePrefix;
  const hasHpos = t.has(`${p}wc_orders`.toLowerCase());
  const counts = fp.database.rowCounts || {};
  const hposRows = counts[`${p}wc_orders`] || 0;
  const postRows = counts[`${p}posts:shop_order`] || 0;
  fp.woocommerce.orderStorage = hasHpos && hposRows
    ? (postRows ? 'hpos+posts (sync mode)' : 'hpos')
    : postRows ? 'posts'
      : hasHpos ? 'hpos (empty)'
        : t.has(`${p}posts`.toLowerCase()) ? 'posts (no orders found)' : 'unknown';
}

// ---------------------------------------------------------------- 6. the dump

async function probeSqlDump(ctx, fp, check) {
  const p = ctx.config.source.sqlDumpPath;
  const log = ctxLog(ctx, 'extract:probe');
  const db = { path: p, tables: [], tablePrefix: 'wp_', rowCounts: {}, hasDdl: false, engineNotes: [] };
  try {
    const schemas = await readSchemas(p);
    db.hasDdl = schemas.size > 0;
    db.tables = [...schemas.keys()];
    if (!db.tables.length) {
      // --no-create-info export: recover the table list from the INSERTs, cheaply
      // (head-of-statement regex only, no value parsing).
      const seen = new Set();
      for await (const stmt of streamStatements(p)) {
        const m = stmt.match(/^\s*(?:INSERT|REPLACE)\s+(?:[A-Z_]+\s+)*INTO\s+[`"]?([A-Za-z0-9_$]+)[`"]?/i);
        if (m) seen.add(m[1]);
      }
      db.tables = [...seen];
      db.engineNotes.push('This dump has no CREATE TABLE statements (exported with --no-create-info). Column names are recovered from the INSERT column lists, or from the built-in WordPress column map.');
    }
    db.tablePrefix = ctx.config?.source?.tablePrefix && ctx.config.source.tablePrefix !== 'wp_'
      ? ctx.config.source.tablePrefix
      : detectTablePrefix(db.tables);
    fp.database = db;
    check('SQL dump readable', true, `${db.tables.length} tables, prefix "${db.tablePrefix}"`);
  } catch (err) {
    addIssue(ctx, {
      severity: 'blocker', area: 'extract:probe', source_ref: p,
      message: `Could not read the SQL dump: ${err.message}`,
      suggested_fix: 'Check the path in source.sqlDumpPath. If the file is gzipped, gunzip it first — this pipeline reads plain .sql only (by design: no dependencies).',
    });
    check('SQL dump readable', false, err.message);
    log.warn('probe: sql dump unreadable', { message: err.message });
  }
}

// ---------------------------------------------------------------- 7. census

/**
 * Census from the REST API. Honest about its blind spot: WordPress never
 * exposes `_`-prefixed meta over REST, and only exposes meta registered with
 * show_in_rest. That gap is the strongest argument for the SQL dump, and the
 * fingerprint says so out loud.
 */
async function censusFromRest(ctx, fp, sampleSize) {
  if (!fp.rest.reachable) return;
  const root = fp.rest.base || restRoot(ctx.config);
  fp.metaCensus.sampledFrom.push('wp-rest');

  for (const t of fp.postTypes) {
    if (!t.restBase || t.readable === false) continue;
    const r = await tryHttp(ctx, { area: 'extract:probe', what: `meta sample for "${t.slug}"`, severity: 'info' },
      () => ctx.http.getJson(`${root}/${t.restNamespace || WP_V2}/${t.restBase}`, {
        auth: 'wp', query: { page: 1, per_page: Math.min(100, sampleSize), orderby: 'id', order: 'asc' },
      }));
    if (!r.ok || !Array.isArray(r.value.json)) continue;
    const bucket = ensureBucket(fp, t.slug);
    for (const item of r.value.json) {
      bucket.sampled++;
      for (const [k, v] of Object.entries(item.meta || {})) recordMetaKey(bucket, k, v, 'wp-rest');
      // Woo-style meta_data arrays live outside `meta`.
      for (const m of item.meta_data || []) recordMetaKey(bucket, m.key, m.value, 'wp-rest');
    }
  }
}

async function censusFromSqlDump(ctx, fp, sampleSize) {
  const p = ctx.config.source.sqlDumpPath;
  const prefix = fp.database?.tablePrefix || ctx.config?.source?.tablePrefix || 'wp_';
  const postsTable = `${prefix}posts`.toLowerCase();
  const metaTable = `${prefix}postmeta`.toLowerCase();
  fp.metaCensus.sampledFrom.push('sqldump');

  const typeById = new Map();
  const perType = new Map();
  const rowCounts = {};

  try {
    for await (const rec of streamRows(p)) {
      if (!rec.row) continue;
      const table = rec.table.toLowerCase();
      rowCounts[rec.table] = (rowCounts[rec.table] || 0) + 1;
      if (table === postsTable) {
        const id = asId(rec.row.ID ?? rec.row.id ?? rec.row.c0);
        const type = String(rec.row.post_type ?? rec.row.c11 ?? 'post');
        typeById.set(id, type);
        rowCounts[`${rec.table}:${type}`] = (rowCounts[`${rec.table}:${type}`] || 0) + 1;
      } else if (table === metaTable) {
        const postId = asId(rec.row.post_id ?? rec.row.c1);
        const key = rec.row.meta_key ?? rec.row.c2;
        const value = rec.row.meta_value ?? rec.row.c3;
        if (!key) continue;
        if (!perType.has(postId)) perType.set(postId, []);
        perType.get(postId).push([String(key), value]);
      }
    }
  } catch (err) {
    addIssue(ctx, {
      severity: 'warn', area: 'extract:probe', source_ref: p,
      message: `Meta census from the SQL dump stopped early: ${err.message}`,
      suggested_fix: 'The dump may be truncated. Re-export it from phpMyAdmin with "Custom" → uncheck compression, and check the file ends with "Dump completed".',
    });
  }

  const sampledPerType = new Map();
  for (const [postId, pairs] of perType) {
    const type = typeById.get(postId) || 'unknown';
    const n = sampledPerType.get(type) || 0;
    if (n >= sampleSize) continue;
    sampledPerType.set(type, n + 1);
    const bucket = ensureBucket(fp, type);
    bucket.sampled++;
    for (const [k, v] of pairs) recordMetaKey(bucket, k, v, 'sqldump');
  }
  if (fp.database) fp.database.rowCounts = { ...(fp.database.rowCounts || {}), ...rowCounts };
}

async function censusFromWxr(ctx, fp, sampleSize) {
  const p = ctx.config.source.wxrPath;
  fp.metaCensus.sampledFrom.push('wxr');
  const sampled = new Map();
  try {
    for await (const item of streamElements(p, 'item')) {
      const type = textOf(first(item, 'wp:post_type')) || 'post';
      const n = sampled.get(type) || 0;
      if (n >= sampleSize) continue;
      sampled.set(type, n + 1);
      const bucket = ensureBucket(fp, type);
      bucket.sampled++;
      for (const [k, v] of Object.entries(postmetaToMap(item))) {
        for (const one of Array.isArray(v) ? v : [v]) recordMetaKey(bucket, k, one, 'wxr');
      }
    }
  } catch (err) {
    addIssue(ctx, {
      severity: 'warn', area: 'extract:probe', source_ref: p,
      message: `Meta census from the WXR export stopped early: ${err.message}`,
      suggested_fix: 'Re-export from Tools → Export → All content. A truncated WXR usually means the export timed out; export one post type at a time instead.',
    });
  }
}

function ensureBucket(fp, type) {
  if (!fp.metaCensus.byType[type]) fp.metaCensus.byType[type] = { sampled: 0, keys: [], _index: {} };
  return fp.metaCensus.byType[type];
}

function recordMetaKey(bucket, key, value, source) {
  const k = String(key);
  let e = bucket._index[k];
  if (!e) {
    e = bucket._index[k] = {
      key: k, count: 0, distinct: 0, examples: [], sources: [],
      hiddenFromRest: k.startsWith('_'),
      _values: new Set(),
    };
  }
  e.count++;
  if (!e.sources.includes(source)) e.sources.push(source);
  const v = value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (e._values.size < 40) e._values.add(v);
  if (e.examples.length < 3 && v !== '' && !e.examples.includes(truncateValue(v))) e.examples.push(truncateValue(v));
}

function truncateValue(v) {
  const s = String(v).replace(/\s+/g, ' ');
  return s.length > 120 ? `${s.slice(0, 117)}…` : s;
}

function scoreCensus(fp) {
  for (const [type, bucket] of Object.entries(fp.metaCensus.byType)) {
    const keys = Object.values(bucket._index);
    for (const e of keys) {
      const values = [...e._values];
      e.distinct = values.length;
      const g = guessSemantic(e.key, values);
      e.guess = g.guess;
      e.guessLabel = g.label;
      e.guessConfidence = g.confidence;
      // Show encoding damage where it lives, in the field list, so the owner can
      // see which of his fields were corrupted before anything touched them.
      e.hasMojibake = values.some(v => repairMojibake(v) !== v);
      if (e.hasMojibake) e.guessLabel += ' — **contains Windows-1252 mojibake**, repaired on extraction';
      e.coverage = bucket.sampled ? Number((e.count / bucket.sampled).toFixed(3)) : null;
      delete e._values;
    }
    keys.sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
    bucket.keys = keys;
    // Which keys does the SQL dump see that REST does not? (fixtures/README #4)
    bucket.restBlindSpots = keys
      .filter(e => e.sources.includes('sqldump') && !e.sources.includes('wp-rest'))
      .map(e => e.key);
    delete bucket._index;
    fp.metaCensus.byType[type] = bucket;
  }
}

// ---------------------------------------------------------------- the guesser

const YOUTUBE_RE = /(?:youtube\.com|youtu\.be)\//i;
const VIMEO_RE = /vimeo\.com\//i;
const VIDEO_FILE_RE = /\.(mp4|m4v|mov|m3u8|mpd|webm)(\?|$)/i;
const IMAGE_FILE_RE = /\.(jpe?g|png|gif|webp|avif|svg)(\?|$)/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const PHONE_RE = /^\+?[\d][\d\s().-]{6,}\d$/;
const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const MONEY_RE = /^\s*[$€£]?\s*-?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\s*$|^\s*[$€£]?\s*-?\d+(?:\.\d{1,2})?\s*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?/;
const US_DATE_RE = /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/;
const TIME_RE = /^\d{1,2}:\d{2}\s*(am|pm)?$|^\d{1,2}\s*(am|pm)$/i;
const BOOLISH = new Set(['0', '1', 'yes', 'no', 'true', 'false', 'on', 'off', '']);
const DIVISION_RE = /^\s*(\d{1,2}\s*-?\s*u|u-?\d{1,2}|\d{1,2}\s*(and|&)\s*under|varsity|jv|junior varsity|majors|minors|coach\s*pitch|tee\s*ball|senior league|freshman|\d{1,2}(st|nd|rd|th)\s*grade)\s*$/i;
const ACF_KEY_RE = /^field_[0-9a-f]{10,}$/i;

/**
 * Infer what a meta key MEANS from its name and a sample of its values.
 * Majority rule: a guess needs ≥60% of non-empty sample values to agree, so a
 * single stray value cannot mislabel a field. Returns a machine `guess`, a
 * plain-English `label` for the markdown, and a confidence.
 *
 * @param {string} key
 * @param {string[]} values
 * @returns {{guess:string, label:string, confidence:number}}
 */
export function guessSemantic(key, values = []) {
  const k = String(key).toLowerCase();
  const vals = values.map(v => (v === null || v === undefined ? '' : String(v))).filter(v => v !== '');
  const n = vals.length;
  const share = pred => (n ? vals.filter(pred).length / n : 0);
  const out = (guess, label, confidence) => ({ guess, label, confidence: Number(Math.min(1, confidence).toFixed(2)) });

  if (!n) return out('empty', 'always empty in the sample — probably dead', 0.5);

  // Structural first: these are unambiguous.
  if (share(v => ACF_KEY_RE.test(v)) >= 0.6) {
    return out('acf_field_key', 'an ACF field-key companion — confirms the sibling field is ACF-managed, but carries NO data of its own', 0.98);
  }
  if (share(isSerializedPhp) >= 0.6) return out('php_serialized', 'a PHP-serialized value (unserialize before reading it)', 0.95);
  if (share(v => /^[[{]/.test(v.trim()) && isJson(v)) >= 0.6) return out('json', 'a JSON blob', 0.9);

  // Media and links — the single most valuable class for this migration.
  if (share(v => YOUTUBE_RE.test(v)) >= 0.6) return out('youtube_url', 'looks like a YouTube URL', 0.97);
  if (share(v => VIMEO_RE.test(v)) >= 0.6) return out('vimeo_url', 'looks like a Vimeo URL', 0.95);
  if (share(v => VIDEO_FILE_RE.test(v)) >= 0.6) return out('video_url', 'looks like a video file / stream URL', 0.9);
  if (share(v => IMAGE_FILE_RE.test(v)) >= 0.6) return out('image_url', 'looks like an image URL', 0.9);
  if (share(v => /^https?:\/\//i.test(v)) >= 0.6) return out('url', 'looks like a URL', 0.85);

  if (share(v => EMAIL_RE.test(v)) >= 0.6) return out('email', 'looks like an email address', 0.95);
  if (share(v => HEX_COLOR_RE.test(v)) >= 0.6) return out('color_hex', 'looks like a hex colour', 0.95);
  if (share(v => PHONE_RE.test(v) && (v.replace(/\D/g, '').length >= 7)) >= 0.6 && /phone|mobile|cell|tel/.test(k)) {
    return out('phone', 'looks like a phone number', 0.9);
  }

  // Time.
  if (share(v => DATETIME_RE.test(v)) >= 0.6) return out('datetime', 'looks like a date + time', 0.95);
  if (share(v => DATE_RE.test(v)) >= 0.6) return out('date', 'looks like a date (YYYY-MM-DD)', 0.95);
  if (share(v => US_DATE_RE.test(v)) >= 0.6) return out('date_us', 'looks like a US-format date (M/D/YY)', 0.9);
  if (share(v => TIME_RE.test(v)) >= 0.6) return out('time_of_day', 'looks like a time of day', 0.85);
  if (share(v => /^\d{9,11}$/.test(v) && plausibleUnix(v)) >= 0.6) return out('unix_timestamp', 'looks like a Unix timestamp', 0.85);
  if (share(v => Boolean(parseDateRange(v)?.start)) >= 0.6 && share(v => /[-–—]|\bto\b/i.test(v)) >= 0.6) {
    return out('date_range', 'looks like a date RANGE written in prose (e.g. "Jun 27–29, 2026")', 0.85);
  }

  // Money — key name matters, because "9.99" alone could be anything.
  const moneyKey = /price|cost|amount|total|fee|subtotal|revenue|payout|_tax/.test(k);
  if (share(v => MONEY_RE.test(v)) >= 0.6 && moneyKey) {
    const grouped = share(v => /,\d{3}/.test(v));
    return out('price', `looks like a price${grouped ? ' — note the thousands separator; parse with money.parseMoneyToCents, never parseFloat' : ''}`, 0.9);
  }

  if (share(v => BOOLISH.has(v.toLowerCase())) >= 0.9) return out('boolean', 'looks like a yes/no flag', 0.85);

  // References to other rows — the thing that stitches a WordPress site together.
  const idKey = /(^|_)(id|ids|post|parent|game|team|event|product|variation|order|user|author|attachment|thumbnail)(_id|_ids)?$/.test(k);
  if (share(v => /^\d+$/.test(v)) >= 0.8 && (idKey || /_id$/.test(k))) {
    return out('post_id_reference', 'looks like a reference to another post ID', /_id$/.test(k) ? 0.9 : 0.7);
  }
  if (share(v => /^[\d,\s]+$/.test(v) && /\d,\s*\d/.test(v)) >= 0.6 && /ids$/.test(k)) {
    return out('post_id_list', 'looks like a comma-separated list of post IDs', 0.8);
  }

  if (share(v => DIVISION_RE.test(v)) >= 0.6) {
    return out('division', 'looks like a division / age group (12U, Varsity, Majors, 8th Grade)', 0.9);
  }
  if (share(v => /^-?\d+$/.test(v)) >= 0.8) {
    return /score|runs|points|goals/.test(k)
      ? out('score', 'looks like a score', 0.8)
      : out('integer', 'a whole number', 0.75);
  }
  if (share(v => /^-?\d*\.\d+$/.test(v)) >= 0.8) return out('decimal', 'a decimal number', 0.75);
  if (share(v => /<\/?(p|div|br|span|img|a|h[1-6])\b/i.test(v)) >= 0.6) return out('html', 'looks like an HTML fragment', 0.85);

  const distinct = new Set(vals.map(v => v.toLowerCase()));
  if (distinct.size <= 6 && vals.every(v => v.length <= 32)) {
    return out('enum', `looks like a fixed set of values (${[...distinct].slice(0, 6).join(' | ')})`, 0.7);
  }
  if (vals.every(v => v.length <= 80)) return out('short_text', 'short free text', 0.6);
  return out('text', 'free text', 0.5);
}

function isJson(v) { try { JSON.parse(v); return true; } catch { return false; } }
function plausibleUnix(v) {
  const d = parseWpDate(Number(v));
  const y = d ? d.getUTCFullYear() : 0;
  return y >= 1995 && y <= 2100;
}

// ---------------------------------------------------------------- 8. plugins

const CF_SIGNATURES = [
  // ACF's fingerprint is in the VALUES, not the keys: every real field has a
  // `_`-prefixed twin whose value is a `field_xxxxxxxxxxxxx` key.
  { id: 'acf', name: 'Advanced Custom Fields', namespaces: [/^acf\//], plugins: [/^advanced-custom-fields/], metaKey: null, metaValueGuess: 'acf_field_key', metaCompanion: true },
  { id: 'jetengine', name: 'JetEngine (Crocoblock)', namespaces: [/^jet-engine/, /^jet-cct/, /^jet-/], plugins: [/^jet-engine/, /^jet-/, /^crocoblock/], metaKey: /^_?jet_/i },
  { id: 'pods', name: 'Pods', namespaces: [/^pods\//], plugins: [/^pods/], metaKey: null },
  { id: 'toolset', name: 'Toolset Types', namespaces: [/^toolset/, /^wpcf/], plugins: [/^types$/, /^wp-types/, /^toolset/], metaKey: /^wpcf-/i },
  { id: 'metabox', name: 'Meta Box', namespaces: [/^meta-box/, /^mb\//], plugins: [/^meta-box/], metaKey: null },
  { id: 'carbon', name: 'Carbon Fields', namespaces: [], plugins: [/^carbon-fields/], metaKey: /^_?crb_/i },
];

const BUILDER_SIGNATURES = [
  { id: 'elementor', name: 'Elementor', plugins: [/^elementor/], metaKey: /^_elementor_/ },
  { id: 'divi', name: 'Divi Builder', plugins: [/^divi/, /^et-/], metaKey: /^_et_pb_/ },
  { id: 'beaver', name: 'Beaver Builder', plugins: [/^beaver-builder/, /^bb-plugin/], metaKey: /^_fl_builder/ },
  { id: 'wpbakery', name: 'WPBakery', plugins: [/^js_composer/], metaKey: /^_wpb_/ },
  { id: 'bricks', name: 'Bricks', plugins: [/^bricks/], metaKey: /^_bricks_/ },
];

function sniffPlugins(fp) {
  const assetSlugs = fp.plugins.evidence.filter(e => e.kind === 'plugin-asset').map(e => e.value);
  const namespaces = fp.rest.namespaces || [];
  const allKeys = Object.values(fp.metaCensus.byType).flatMap(b => b.keys);
  const allMetaKeys = allKeys.map(k => k.key);

  const score = (sig) => {
    const evidence = [];
    let s = 0;
    for (const re of sig.namespaces || []) if (namespaces.some(n => re.test(n))) { s += 0.5; evidence.push(`REST namespace matching ${re}`); }
    for (const re of sig.plugins || []) if (assetSlugs.some(p => re.test(p))) { s += 0.4; evidence.push(`plugin asset path matching ${re}`); }
    if (sig.metaKey) {
      const hits = allMetaKeys.filter(k => sig.metaKey.test(k));
      if (hits.length) { s += Math.min(0.5, 0.15 + hits.length * 0.05); evidence.push(`${hits.length} meta key(s) shaped like ${sig.metaKey} (e.g. ${hits.slice(0, 3).join(', ')})`); }
    }
    if (sig.metaValueGuess) {
      const hits = allKeys.filter(k => k.guess === sig.metaValueGuess);
      if (hits.length) { s += Math.min(0.5, 0.2 + hits.length * 0.05); evidence.push(`${hits.length} key(s) whose VALUES are ${sig.metaValueGuess} (e.g. ${hits.slice(0, 3).map(h => h.key).join(', ')})`); }
    }
    if (sig.metaCompanion) {
      // ACF's tell: every real field has a `_`-prefixed twin whose value is a field key.
      const pairs = allMetaKeys.filter(k => !k.startsWith('_') && allMetaKeys.includes(`_${k}`));
      if (pairs.length) { s += Math.min(0.4, 0.1 + pairs.length * 0.05); evidence.push(`${pairs.length} field/_field companion pair(s) — the ACF storage signature (e.g. ${pairs.slice(0, 3).join(', ')})`); }
    }
    return { id: sig.id, name: sig.name, confidence: Number(Math.min(1, s).toFixed(2)), evidence };
  };

  const cf = CF_SIGNATURES.map(score).filter(r => r.confidence > 0).sort((a, b) => b.confidence - a.confidence);
  const pb = BUILDER_SIGNATURES.map(score).filter(r => r.confidence > 0).sort((a, b) => b.confidence - a.confidence);

  fp.plugins.customFields = cf.length
    ? { detected: cf[0].id, name: cf[0].name, confidence: cf[0].confidence, evidence: cf[0].evidence, alsoSeen: cf.slice(1) }
    : { detected: 'unknown', name: null, confidence: 0, evidence: [], alsoSeen: [] };
  fp.plugins.pageBuilder = pb.length
    ? { detected: pb[0].id, name: pb[0].name, confidence: pb[0].confidence, evidence: pb[0].evidence, alsoSeen: pb.slice(1) }
    : { detected: 'none-detected', name: null, confidence: 0, evidence: [], alsoSeen: [] };
  fp.plugins.detected = uniq([...cf, ...pb].map(r => r.id));

  // Multiple field plugins with real evidence = the "three eras" problem.
  if (cf.filter(r => r.confidence >= 0.4).length > 1) {
    fp.plugins.eraDrift = {
      note: 'More than one custom-field system has left data behind. Expect the SAME concept stored under two or three different meta keys — the alias table in transform/ must cover all of them.',
      systems: cf.filter(r => r.confidence >= 0.4).map(r => r.name),
    };
  }
}

// ---------------------------------------------------------------- 9. advice

function buildRecommendations(ctx, fp) {
  const rec = (severity, title, why, action) => fp.recommendations.push({ severity, title, why, action });

  if (!fp.sources.sqlDump) {
    rec('blocker',
      'Get the SQL dump — passwords cannot come over without it',
      'WordPress never exposes password hashes over the REST API, at any capability level. Without the dump every customer is forced to reset their password on day one, which breaks the "seamless for the customer" requirement.',
      'SiteGround → Site Tools → MySQL → phpMyAdmin → Export → Custom → SQL, all tables, no compression. Then set source.sqlDumpPath (or SQL_DUMP_PATH) and re-run.');
  }
  if (!fp.sources.wpCredentials && fp.mode === 'live') {
    rec('warn',
      'No WordPress Application Password configured',
      'Only public content is visible. Draft, private and pending posts — including the cancelled game that explains a refund — will be missed.',
      'wp-admin → Users → Profile → Application Passwords, on an Administrator account. Set WP_USER and WP_APP_PASSWORD.');
  }
  if (fp.woocommerce.present && !fp.sources.wooCredentials && fp.mode === 'live') {
    rec('warn',
      'No WooCommerce REST key configured',
      'Refund detail and Woo-computed order totals are best read from the Woo REST API. Without it we fall back to raw order meta in the SQL dump.',
      'WooCommerce → Settings → Advanced → REST API → Add key, permission "Read". Set WOO_KEY and WOO_SECRET.');
  }
  const blind = Object.entries(fp.metaCensus.byType).flatMap(([t, b]) => (b.restBlindSpots || []).map(k => `${t}.${k}`));
  if (blind.length) {
    rec('warn',
      `${blind.length} meta field(s) are invisible to the REST API`,
      'WordPress hides `_`-prefixed and unregistered meta from REST. These fields exist in the database but no REST-only extraction can see them.',
      `Prefer the SQL dump for post data. Affected: ${blind.slice(0, 12).join(', ')}${blind.length > 12 ? `, +${blind.length - 12} more` : ''}.`);
  }
  const eventish = fp.taxonomies.flatMap(t => (t.sampleTerms || []).filter(s => s.looksLikeEvent).map(s => `${t.slug}:${s.name}`));
  if (eventish.length) {
    rec('warn',
      'A taxonomy term looks like a tournament, not a league',
      'GAMEPLAN §4: a tournament is an EVENT, not an organization. Importing it as a league recreates exactly the silo the rebuild exists to fix.',
      `Confirm in out/review/: ${eventish.join(', ')}.`);
  }
  const unreadable = fp.postTypes.filter(t => t.readable === false);
  if (unreadable.length) {
    rec('warn',
      `${unreadable.length} post type(s) could not be read over REST`,
      'Anything unreadable here is data that a REST-only migration silently drops.',
      `Types: ${unreadable.map(t => t.slug).join(', ')}. Fix the credential, or use the SQL dump which needs no API access.`);
  }
  if (fp.plugins.eraDrift) {
    rec('info', 'Two or more custom-field systems left data behind', fp.plugins.eraDrift.note,
      `Systems seen: ${fp.plugins.eraDrift.systems.join(', ')}. The meta census below lists every key so the alias table can be built from evidence, not from memory.`);
  }
  if (fp.woocommerce.orderStorage && /hpos/.test(fp.woocommerce.orderStorage)) {
    rec('info', `WooCommerce orders live in ${fp.woocommerce.orderStorage}`,
      'Modern WooCommerce stores orders in wp_wc_orders instead of wp_posts. Reading only wp_posts would find zero orders on this site.',
      'No action needed — the SQL extractor detects and reports which storage it used.');
  }
}

// ---------------------------------------------------------------- markdown

/** The human-readable twin of site-fingerprint.json. */
export function renderFingerprintMarkdown(fp) {
  const L = [];
  const yn = v => (v === true ? 'yes' : v === false ? 'no' : '—');
  L.push('# Site fingerprint — what the old site actually contains', '');
  L.push(`**Target:** ${fp.target || '(none)'}  ·  **Mode:** ${fp.mode}  ·  **Generated:** ${fp.generatedAt}`, '');

  if (fp.recommendations.length) {
    L.push('## Read this first', '');
    for (const r of fp.recommendations) {
      const tag = r.severity === 'blocker' ? '**BLOCKER**' : r.severity === 'warn' ? '**Check**' : 'Note';
      L.push(`- ${tag} — **${r.title}**`, `  - Why: ${r.why}`, `  - Do: ${r.action}`);
    }
    L.push('');
  }

  L.push('## WordPress', '');
  L.push('| | |', '|---|---|');
  L.push(`| Version | ${fp.wordpress.version || 'unknown'}${fp.wordpress.versionSource ? ` _(${fp.wordpress.versionSource})_` : ''} |`);
  L.push(`| Site name | ${fp.wordpress.name || '—'} |`);
  L.push(`| Home URL | ${fp.wordpress.homeUrl || '—'} |`);
  L.push(`| Timezone | ${fp.wordpress.timezone || '—'} (GMT offset ${fp.wordpress.gmtOffset ?? '—'}) |`);
  L.push(`| Permalinks | ${fp.wordpress.permalinkStructure || 'not inferred'} |`);
  L.push(`| REST reachable | ${yn(fp.rest.reachable)} |`);
  L.push(`| REST namespaces | ${(fp.rest.namespaces || []).join(', ') || '—'} |`);
  L.push('');
  if (fp.rest.notes.length) { L.push('Notes:', ...fp.rest.notes.map(n => `- ${n}`), ''); }

  L.push('## Post types', '');
  L.push('| Type | Name | REST base | Count | Rewrite base | Readable |', '|---|---|---|---:|---|---|');
  for (const t of fp.postTypes) {
    L.push(`| \`${t.slug}\` | ${t.name} | ${t.restBase ? `\`${t.restBase}\`` : '—'} | ${t.count ?? '—'} | ${t.rewriteBase ? `\`/${t.rewriteBase}/\`` : '—'} | ${yn(t.readable)} |`);
  }
  L.push('');
  for (const t of fp.postTypes.filter(x => x.note)) L.push(`- \`${t.slug}\`: ${t.note}`);
  L.push('');

  L.push('## Taxonomies', '');
  L.push('| Taxonomy | Used by | Terms | Sample |', '|---|---|---:|---|');
  for (const t of fp.taxonomies) {
    const sample = (t.sampleTerms || []).slice(0, 6).map(s => `${s.name}${s.looksLikeEvent ? ' ⚑' : ''}`).join(', ');
    L.push(`| \`${t.slug}\` | ${(t.types || []).join(', ') || '—'} | ${t.termCount ?? '—'} | ${sample || '—'} |`);
  }
  L.push('', '⚑ = the name/description says *tournament*, not *league*. That term should become an EVENT, not an organization.', '');

  L.push('## Store', '');
  L.push('| | |', '|---|---|');
  L.push(`| WooCommerce present | ${yn(fp.woocommerce.present)} |`);
  L.push(`| wc/v3 REST | ${yn(fp.woocommerce.restV3)} |`);
  L.push(`| REST authorized | ${yn(fp.woocommerce.authorized)} |`);
  L.push(`| Order storage | ${fp.woocommerce.orderStorage} |`);
  for (const [k, v] of Object.entries(fp.woocommerce.counts || {})) L.push(`| ${k} | ${v ?? '—'} |`);
  L.push('');
  if (fp.woocommerce.notes.length) L.push(...fp.woocommerce.notes.map(n => `- ${n}`), '');

  L.push('## Custom fields / builders', '');
  const cf = fp.plugins.customFields || {};
  L.push(`- **Custom fields:** ${cf.name || cf.detected} (confidence ${cf.confidence ?? 0})`);
  for (const e of cf.evidence || []) L.push(`  - ${e}`);
  for (const alt of cf.alsoSeen || []) L.push(`  - also seen: ${alt.name} (${alt.confidence})`);
  const pb = fp.plugins.pageBuilder || {};
  L.push(`- **Page builder:** ${pb.name || pb.detected} (confidence ${pb.confidence ?? 0})`);
  if (fp.plugins.eraDrift) L.push(`- **Era drift:** ${fp.plugins.eraDrift.note}`);
  L.push('');

  if (fp.database) {
    L.push('## Database dump', '');
    L.push(`- Path: \`${fp.database.path}\``);
    L.push(`- Table prefix: \`${fp.database.tablePrefix}\``);
    L.push(`- Tables: ${fp.database.tables.length}`);
    const counts = Object.entries(fp.database.rowCounts || {}).filter(([k]) => !k.includes(':')).sort((a, b) => b[1] - a[1]).slice(0, 20);
    if (counts.length) {
      L.push('', '| Table | Rows |', '|---|---:|');
      for (const [t, n] of counts) L.push(`| \`${t}\` | ${n} |`);
    }
    for (const n of fp.database.engineNotes || []) L.push(`- ${n}`);
    L.push('');
  }

  L.push('## Meta-key census', '');
  L.push(`Sampled from: ${fp.metaCensus.sampledFrom.join(', ') || '—'}. This is the table the transform stage's key-alias map should be built from.`, '');
  if (fp.metaCensus.sampledFrom.length > 1) {
    L.push(`> Counts are summed across those ${fp.metaCensus.sampledFrom.length} sources, so a post seen in all of them is sampled ${fp.metaCensus.sampledFrom.length} times. Read *coverage* (the ratio), not the raw count. A key that appears under only one source is exactly what the 🔒 list below is about.`, '');
  }
  for (const [type, bucket] of Object.entries(fp.metaCensus.byType)) {
    if (!bucket.keys.length) continue;
    L.push(`### \`${type}\` — ${bucket.sampled} post(s) sampled`, '');
    L.push('| Meta key | Seen | Coverage | Distinct | Looks like | Example |', '|---|---:|---:|---:|---|---|');
    for (const k of bucket.keys) {
      const hidden = k.hiddenFromRest ? ' 🔒' : '';
      L.push(`| \`${k.key}\`${hidden} | ${k.count} | ${k.coverage ?? '—'} | ${k.distinct} | ${k.guessLabel} | ${(k.examples[0] || '').replace(/\|/g, '\\|')} |`);
    }
    if (bucket.restBlindSpots?.length) {
      L.push('', `🔒 invisible to the REST API: \`${bucket.restBlindSpots.join('`, `')}\``);
    }
    L.push('');
  }

  L.push('## Checks', '');
  L.push('| Check | Result | Detail |', '|---|---|---|');
  for (const c of fp.checks) L.push(`| ${c.name} | ${c.ok ? 'ok' : 'FAILED'} | ${(c.detail || '').replace(/\|/g, '\\|').slice(0, 160)} |`);
  L.push('');
  return L.join('\n');
}
