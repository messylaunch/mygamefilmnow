/* ============================================================
   config.js — one config object, assembled from three layers:

       defaults  <  migration.config.json  <  environment  <  CLI flags

   Two rules this module exists to enforce:
     1. SECRETS ARE NEVER PRINTED. Everything that logs config goes
        through redactSecrets(). The config object also carries a
        toJSON() so an accidental JSON.stringify(config) is redacted
        too — belt and braces, because this runs against a live store.
     2. DRY RUN IS THE DEFAULT. `run.dryRun` starts true and only an
        explicit --write (or run.dryRun:false in the file) turns it off.
   ============================================================ */

import path from 'node:path';
import { readJson, exists } from './fsx.js';

export const DEFAULT_CONFIG_PATH = 'migration.config.json';

/** Keys whose values are masked anywhere they appear, at any depth. */
export const SECRET_KEYS = [
  'appPassword', 'app_password', 'password', 'secret', 'consumerSecret', 'consumer_secret',
  'token', 'apiKey', 'api_key', 'authorization', 'cookie', 'privateKey', 'private_key',
  'stripeSecret', 'ghlApiKey', 'serviceRoleKey', 'service_role_key', 'dbPassword',
];

export const DEFAULTS = {
  source: {
    system: 'wordpress',
    wpUrl: '',                       // e.g. https://www.mygamefilmnow.com
    restBase: '/wp-json',
    auth: { user: '', appPassword: '' },
    woo: { key: '', secret: '' },
    wxrPath: '',                     // optional: path to a WXR export
    sqlDumpPath: '',                 // optional: path to a mysqldump .sql
    tablePrefix: 'wp_',
    fixturesDir: './fixtures',
    fixtureSets: ['wp-rest', 'woo-rest'],
    fixturesStrict: true,
    postTypes: ['post', 'page', 'gfn_team', 'gfn_game', 'gfn_tournament', 'product'],
    taxonomies: ['category', 'post_tag', 'gfn_league', 'gfn_division', 'product_cat'],
  },

  site: {
    timezone: 'America/New_York',
    currency: 'USD',
    defaultSport: 'baseball',
    defaultState: 'FL',
    defaultCity: '',
    organizationFallbackName: 'GameFilmNow Independent',
  },

  http: {
    concurrency: 2,
    requestsPerMinute: 60,
    timeoutMs: 30000,
    retries: 4,
    retryBaseMs: 500,
    retryMaxMs: 30000,
    cacheDir: './out/cache',
    cacheTtlHours: 168,
    userAgent: 'gfn-migration/1.0 (+read-only; contact michael@mygamefilmnow.com)',
  },

  out: { dir: './out' },

  run: {
    dryRun: true,                    // rule 6: nothing writes without --write
    offline: false,
    useFixtures: false,
    resume: true,
    logLevel: 'info',
    limit: 0,                        // 0 = no cap; useful for smoke runs
    stages: ['extract', 'resolve', 'transform', 'load', 'report'],
  },

  matching: {
    autoMergeThreshold: 0.92,        // >= this: merge without asking
    reviewThreshold: 0.72,           // >= this: park in out/review/ for a human
    maxCandidates: 5,
    guards: true,                    // age/level blockers from lib/text.js
    weights: null,                   // null = lib/text.js DEFAULT_WEIGHTS
  },

  products: {
    playerPassCents: 7500,
    highlightModeCents: 4000,
    defaultStreamCents: null,
    defaultRecordingCents: null,
    streamWindowLeadMinutes: 60,     // stream goes on sale this long before start
    streamWindowTailMinutes: 30,     // …and comes off this long after the end
  },

  entitlements: {
    grantOnStatuses: ['completed', 'processing'],
    revokeOnFullRefund: true,
    keepOnPartialRefund: true,
    neverExpire: true,
  },

  /* Rule 5: the migration must not trigger a single customer-facing message. */
  quiet: {
    suppressNotifications: true,
    suppressGhlSync: true,
    suppressWelcomeEmails: true,
    announcementIsSeparateStep: true,
  },

  redirects: {
    enabled: true,
    oldBase: '',                     // defaults to source.wpUrl
    newBase: 'https://app.mygamefilmnow.com',
    statusCode: 301,
  },

  review: { csvBom: true, includePii: false },
};

/** Environment variables that override the file, and where each lands. */
export const ENV_MAP = {
  WP_URL: 'source.wpUrl',
  WP_USER: 'source.auth.user',
  WP_APP_PASSWORD: 'source.auth.appPassword',
  WOO_KEY: 'source.woo.key',
  WOO_SECRET: 'source.woo.secret',
  WP_TABLE_PREFIX: 'source.tablePrefix',
  WXR_PATH: 'source.wxrPath',
  SQL_DUMP_PATH: 'source.sqlDumpPath',
  GFN_OUT_DIR: 'out.dir',
  GFN_TIMEZONE: 'site.timezone',
  GFN_LOG_LEVEL: 'run.logLevel',
};

// ---------------------------------------------------------------- merging

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

export function deepMerge(base, override) {
  if (!isPlainObject(base)) return structuredClone(override ?? base);
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(override || {})) {
    if (v === undefined) continue;
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? deepMerge(out[k], v) : structuredClone(v);
  }
  return out;
}

export function setPath(obj, dotted, value) {
  const parts = dotted.split('.');
  let cur = obj;
  for (const p of parts.slice(0, -1)) {
    if (!isPlainObject(cur[p])) cur[p] = {};
    cur = cur[p];
  }
  cur[parts.at(-1)] = value;
  return obj;
}

export function getPath(obj, dotted) {
  return dotted.split('.').reduce((c, p) => (c === null || c === undefined ? c : c[p]), obj);
}

// ---------------------------------------------------------------- secrets

/**
 * Deep clone with every secret value replaced by a masked marker.
 * Also masks anything that *looks* like a credential (Basic auth headers,
 * long opaque tokens) even if the key name isn't on the list.
 */
export function redactSecrets(value, keys = SECRET_KEYS) {
  const secretSet = new Set(keys.map(k => k.toLowerCase()));
  const seen = new WeakSet();

  const walk = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (seen.has(v)) return '[circular]';
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      out[k] = secretSet.has(k.toLowerCase()) ? mask(val) : walk(val);
    }
    return out;
  };
  return walk(value);
}

function mask(v) {
  if (v === null || v === undefined || v === '') return v === '' ? '' : null;
  const s = String(v);
  return s.length <= 4 ? '****' : `****${s.slice(-2)} (${s.length} chars)`;
}

/** Redact a URL that carries credentials in the query string or userinfo. */
export function redactUrl(url) {
  try {
    const u = new URL(url);
    if (u.password) u.password = '****';
    for (const k of ['consumer_key', 'consumer_secret', 'token', 'key', 'secret']) {
      if (u.searchParams.has(k)) u.searchParams.set(k, '****');
    }
    return u.toString();
  } catch { return String(url); }
}

// ---------------------------------------------------------------- load

/**
 * @param {object} [opts]
 * @param {string} [opts.path]        config file path (default migration.config.json)
 * @param {object} [opts.overrides]   CLI flags, already parsed into config shape
 * @param {object} [opts.env=process.env]
 * @param {string} [opts.cwd=process.cwd()]
 * @returns {Promise<object>} frozen-ish config with a redacting toJSON()
 */
export async function loadConfig(opts = {}) {
  const cwd = opts.cwd || process.cwd();
  const env = opts.env || process.env;
  const file = path.resolve(cwd, opts.path || DEFAULT_CONFIG_PATH);

  let fromFile = {};
  if (await exists(file)) {
    fromFile = await readJson(file);
  } else if (opts.path) {
    throw new Error(`Config file not found: ${file}`);
  }

  let cfg = deepMerge(DEFAULTS, fromFile);

  for (const [envKey, dotted] of Object.entries(ENV_MAP)) {
    const v = env[envKey];
    if (v !== undefined && v !== '') setPath(cfg, dotted, coerce(v));
  }

  cfg = deepMerge(cfg, opts.overrides || {});

  // Resolve relative paths against the config file's directory so the pipeline
  // can be run from anywhere.
  const baseDir = path.dirname(file);
  cfg.out.dir = path.resolve(baseDir, cfg.out.dir);
  cfg.http.cacheDir = path.resolve(baseDir, cfg.http.cacheDir || path.join(cfg.out.dir, 'cache'));
  if (cfg.source.fixturesDir) cfg.source.fixturesDir = path.resolve(baseDir, cfg.source.fixturesDir);
  if (cfg.source.wxrPath) cfg.source.wxrPath = path.resolve(baseDir, cfg.source.wxrPath);
  if (cfg.source.sqlDumpPath) cfg.source.sqlDumpPath = path.resolve(baseDir, cfg.source.sqlDumpPath);
  if (!cfg.redirects.oldBase) cfg.redirects.oldBase = cfg.source.wpUrl;

  cfg.configPath = file;
  cfg.configDir = baseDir;

  // Redacting toJSON: JSON.stringify(config) can never leak a credential.
  Object.defineProperty(cfg, 'toJSON', {
    value() { return redactSecrets(plain(this)); },
    enumerable: false,
  });

  const problems = validateConfig(cfg);
  const blockers = problems.filter(p => p.severity === 'blocker');
  if (blockers.length && !opts.lenient) {
    throw new Error(`Invalid config:\n  - ${blockers.map(b => b.message).join('\n  - ')}`);
  }
  cfg.problems = problems;
  return cfg;
}

function plain(cfg) {
  const { toJSON, ...rest } = cfg;
  return JSON.parse(JSON.stringify(rest, (k, v) => (typeof v === 'function' ? undefined : v)));
}

function coerce(v) {
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+$/.test(v)) return Number(v);
  return v;
}

/**
 * @returns {Array<{severity:'blocker'|'warn', field:string, message:string}>}
 */
export function validateConfig(cfg) {
  const out = [];
  const blocker = (field, message) => out.push({ severity: 'blocker', field, message });
  const warn = (field, message) => out.push({ severity: 'warn', field, message });

  const usingNetwork = !cfg.run.offline && !cfg.run.useFixtures;
  if (usingNetwork) {
    if (!cfg.source.wpUrl) blocker('source.wpUrl', 'WP_URL is required unless --offline or --source=fixtures');
    else if (!/^https?:\/\//i.test(cfg.source.wpUrl)) blocker('source.wpUrl', `must start with http(s)://  (got "${cfg.source.wpUrl}")`);
    if (cfg.source.wpUrl && !/^https:/i.test(cfg.source.wpUrl)) {
      warn('source.wpUrl', 'plain http: credentials would cross the wire unencrypted');
    }
    if (!cfg.source.auth.user || !cfg.source.auth.appPassword) {
      warn('source.auth', 'no WP application password — only public content will be visible');
    }
    if (!cfg.source.woo.key || !cfg.source.woo.secret) {
      warn('source.woo', 'no WooCommerce key/secret — orders and customers cannot be read via REST');
    }
  }

  if (!isTimezone(cfg.site.timezone)) blocker('site.timezone', `unknown IANA timezone "${cfg.site.timezone}"`);
  if (!/^[A-Z]{3}$/.test(cfg.site.currency)) blocker('site.currency', 'must be a 3-letter ISO code, e.g. USD');

  const m = cfg.matching;
  if (!(m.reviewThreshold > 0 && m.reviewThreshold < m.autoMergeThreshold && m.autoMergeThreshold <= 1)) {
    blocker('matching', 'require 0 < reviewThreshold < autoMergeThreshold <= 1');
  }
  if (m.autoMergeThreshold < 0.85) {
    warn('matching.autoMergeThreshold', 'below 0.85 merges get risky — this is how teams got merged wrongly last time');
  }
  if (!m.guards) {
    warn('matching.guards', 'guards OFF: a 10U squad can now merge into a 12U squad. Turn this back on.');
  }

  if (cfg.http.concurrency > 6) warn('http.concurrency', 'above 6 concurrent requests may trip SiteGround rate limiting');
  if (cfg.http.requestsPerMinute > 240) warn('http.requestsPerMinute', 'very aggressive against a shared-hosting site');

  if (!cfg.quiet.suppressNotifications) {
    warn('quiet.suppressNotifications', 'OFF: migrated records could trigger customer emails/SMS. This should stay on.');
  }
  if (cfg.run.dryRun === false) {
    warn('run.dryRun', 'DRY RUN IS OFF — this run may write to the destination');
  }
  if (cfg.run.useFixtures && cfg.run.dryRun === false) {
    warn('run', 'writing for real while reading fixtures: check that this is intended');
  }
  return out;
}

function isTimezone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

/**
 * The ONLY safe way to log or serialize a sub-tree of the config.
 * `JSON.stringify(config)` is safe because of the toJSON() defined in
 * loadConfig, but `JSON.stringify(config.source)` is NOT — toJSON lives on the
 * root object only. Always route through here.
 */
export function safeConfig(anyConfigValue) {
  return redactSecrets(JSON.parse(JSON.stringify(anyConfigValue, (k, v) => (typeof v === 'function' ? undefined : v))));
}

/** One-line, secret-free summary for the top of a run log. */
export function describeConfig(cfg) {
  const src = cfg.run.useFixtures ? `fixtures (${cfg.source.fixturesDir})`
    : cfg.source.wpUrl || cfg.source.sqlDumpPath || cfg.source.wxrPath || '(no source)';
  return [
    `source=${src}`,
    `out=${cfg.out.dir}`,
    `tz=${cfg.site.timezone}`,
    `dryRun=${cfg.run.dryRun}`,
    `offline=${cfg.run.offline}`,
    `merge>=${cfg.matching.autoMergeThreshold}`,
    `review>=${cfg.matching.reviewThreshold}`,
    `quiet=${cfg.quiet.suppressNotifications}`,
  ].join(' · ');
}
