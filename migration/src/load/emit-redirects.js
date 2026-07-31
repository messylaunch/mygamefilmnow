/* ============================================================
   load/emit-redirects.js — old WordPress URLs keep working.

   Every permalink a customer ever bookmarked, texted to a grandparent,
   or that Google indexed must land somewhere sensible on the new
   platform. Four merged Eagles team pages all point at the ONE new team
   page — that is the visible proof the merge happened correctly.

   Emits the same map in every shape www might end up being served by:

     out/redirects.csv          old_path,new_path,status_code,note
     out/redirects/.htaccess    Apache (SiteGround today)
     out/redirects/nginx.conf   Nginx / OpenResty
     out/redirects/_redirects   Netlify / Cloudflare Pages
     out/redirects/vercel.json  Vercel
     out/redirects/redirects.json  raw, for anything else

   Rules enforced here:
     • one target per old path — a duplicate with a different target is a
       blocker, because a coin-flip redirect is worse than none
     • no self-redirects, no two-hop chains (A→B→C is collapsed to A→C)
     • the WordPress absolute form is matched as well as the path, since
       old links in texts carry the full https://www.mygamefilmnow.com/…
   ============================================================ */

import { writeFileAtomic, ensureDir, writeJson } from '../lib/fsx.js';
import { stringify as toCsv } from '../lib/csv.js';
import {
  addIssue, ctxLog, ctxNowIso, ctxOut, ctxRunId, loadConfig, readCanonical,
} from './_common.js';

export const descriptor = {
  name: 'redirects',
  requires: ['canonical'],
  writes: ['redirects.csv', 'redirects/*'],
};

/**
 * CONTRACTS §4.4
 * @returns {Promise<{written:number, files:string[], redirects:object[]}>}
 */
export async function emitRedirects(ctx, opts = {}) {
  const log = ctxLog(ctx, 'load:redirects');
  const out = ctxOut(ctx);
  const cfg = loadConfig(ctx);

  const entities = await readCanonical(ctx, opts);
  const input = opts.redirects || entities.redirects || [];
  const { rows, conflicts, dropped } = normalize(input, cfg);

  for (const c of conflicts) {
    addIssue(ctx, {
      severity: 'blocker', area: 'load:redirects', source_ref: c.old_path,
      message: `The old URL ${c.old_path} is mapped to two different destinations (${c.a} and ${c.b}) — a visitor would get whichever one the server saw last.`,
      suggested_fix: 'Decide which page the old URL should land on and fix it in transform. Merged pages must all point at the surviving page.',
      context: c,
    });
  }
  for (const d of dropped.slice(0, 20)) {
    addIssue(ctx, {
      severity: 'warn', area: 'load:redirects', source_ref: d.old_path || '(blank)',
      message: `Skipped a redirect: ${d.reason}.`,
      suggested_fix: 'Old links to this page will 404 unless the destination is filled in.',
      context: d,
    });
  }

  const files = [];
  const dir = out.root('redirects');
  await ensureDir(dir);

  const csvFile = out.redirects;
  await writeFileAtomic(csvFile, toCsv(
    rows.map(r => ({ old_path: r.old_path, new_path: r.new_path, status_code: r.status_code, note: r.note ?? '' })),
    { columns: ['old_path', 'new_path', 'status_code', 'note'], bom: cfg.csvBom, sanitizeFormulas: false },
  ));
  files.push(csvFile);

  const head = (comment) => [
    `${comment} GameFilmNow redirect map — generated ${ctxNowIso(ctx)} (run ${ctxRunId(ctx)})`,
    `${comment} ${rows.length} redirect(s). Old WordPress URLs → the new GFN platform.`,
    `${comment} Generated file: re-run the migration rather than editing it by hand.`,
    '',
  ].join('\n');

  const htaccess = out.root('redirects', '.htaccess');
  await writeFileAtomic(htaccess, [
    head('#'),
    '# Drop this in the WordPress document root ABOVE the WordPress block, or',
    '# replace the site with it entirely once the new platform is live.',
    '#',
    '# Rules with a RewriteCond match an old-style WordPress URL whose identity',
    "# lives in the query string (`/?post_type=gfn_game&p=210`). Those need the",
    '# condition — the path alone is just "/".',
    '<IfModule mod_rewrite.c>',
    'RewriteEngine On',
    '',
    ...rows.flatMap(r => {
      const { path: p, query } = splitPath(r.old_path);
      const target = r.status_code === 410 ? '-' : escapeApacheTarget(r.new_path);
      const flags = r.status_code === 410 ? '[G,L]' : `[R=${r.status_code},L,NE${query ? '' : ',QSA'}]`;
      const rule = `RewriteRule ${apachePattern(p)} ${target} ${flags}`;
      return query ? [`RewriteCond %{QUERY_STRING} ^${escapeRegex(query)}$`, rule, ''] : [rule];
    }),
    '</IfModule>',
    '',
  ].join('\n'));
  files.push(htaccess);

  // A `map` on $request_uri, because $request_uri includes the query string —
  // `location =` does not, and half these URLs are identified by their query.
  const nginx = out.root('redirects', 'nginx.conf');
  await writeFileAtomic(nginx, [
    head('#'),
    '# 1. put the map block in the http { } context',
    '# 2. put the server block (or just the `if`) in the server { } for the old domain',
    '',
    'map $request_uri $gfn_redirect {',
    '    default "";',
    ...rows.filter(r => r.status_code !== 410).map(r => `    "${r.old_path}" "${nginxTarget(r.new_path)}";`),
    '}',
    '',
    'server {',
    '    # server_name www.mygamefilmnow.com;',
    '    if ($gfn_redirect != "") { return 301 $gfn_redirect; }',
    ...rows.filter(r => r.status_code === 410).map(r => `    location = ${splitPath(r.old_path).path} { return 410; }`),
    '}',
    '',
  ].join('\n'));
  files.push(nginx);

  const netlify = out.root('redirects', '_redirects');
  await writeFileAtomic(netlify, [
    head('#'),
    ...rows.map(r => `${r.old_path}\t${r.new_path}\t${r.status_code}`),
    '',
  ].join('\n'));
  files.push(netlify);

  const vercel = out.root('redirects', 'vercel.json');
  await writeJson(vercel, {
    '//': `GameFilmNow redirect map, ${rows.length} entries, generated ${ctxNowIso(ctx)}. Query-identified URLs use "has" conditions — Vercel's "source" matches the path only.`,
    redirects: rows.filter(r => r.status_code !== 410).map(r => {
      const { path: p, query } = splitPath(r.old_path);
      const has = [...new URLSearchParams(query)].map(([key, value]) => ({ type: 'query', key, value }));
      return {
        source: p,
        destination: r.new_path,
        permanent: r.status_code === 301 || r.status_code === 308,
        ...(has.length ? { has } : {}),
      };
    }),
  });
  files.push(vercel);

  const json = out.root('redirects', 'redirects.json');
  await writeJson(json, { generatedAt: ctxNowIso(ctx), runId: ctxRunId(ctx), count: rows.length, redirects: rows });
  files.push(json);

  log.info(`redirects written — ${rows.length} path(s)${conflicts.length ? `, ${conflicts.length} conflict(s)` : ''}`);
  return { written: rows.length, files, redirects: rows, conflicts, dropped };
}

/* ------------------------------------------------------------------ normalize */

export function normalize(input, cfg) {
  const byPath = new Map();
  const conflicts = [];
  const dropped = [];

  for (const raw of input) {
    const old_path = toPath(raw.old_path ?? raw.from ?? raw.source, cfg.oldBase);
    const new_path = toTarget(raw.new_path ?? raw.to ?? raw.destination, cfg.newBase);
    const status_code = Number(raw.status_code ?? raw.status ?? cfg.statusCode) || 301;
    const note = raw.note ?? null;

    if (!old_path) { dropped.push({ ...raw, reason: 'the old path is empty' }); continue; }
    if (!new_path && status_code !== 410) { dropped.push({ old_path, reason: 'no destination was resolved for it' }); continue; }
    if (new_path === old_path || new_path === `${cfg.oldBase}${old_path}`) {
      dropped.push({ old_path, reason: 'it points at itself' });
      continue;
    }

    const existing = byPath.get(old_path);
    if (existing) {
      if (existing.new_path !== new_path) conflicts.push({ old_path, a: existing.new_path, b: new_path });
      continue;                                   // first one wins, deterministically
    }
    byPath.set(old_path, { old_path, new_path, status_code, note });
  }

  // Collapse chains: /a → /b and /b → /c becomes /a → /c.
  for (const row of byPath.values()) {
    const seen = new Set([row.old_path]);
    let hop = byPath.get(stripBase(row.new_path, cfg.newBase));
    let guard = 0;
    while (hop && !seen.has(hop.old_path) && guard++ < 8) {
      seen.add(hop.old_path);
      row.new_path = hop.new_path;
      row.note = row.note ? `${row.note}; chain collapsed` : 'chain collapsed';
      hop = byPath.get(stripBase(hop.new_path, cfg.newBase));
    }
  }

  const rows = [...byPath.values()].sort((a, b) => a.old_path.localeCompare(b.old_path));
  return { rows, conflicts, dropped };
}

/**
 * Absolute old URL or path → a leading-slash path.
 *
 * The query string is KEPT when it identifies the post. WordPress sites that
 * never turned pretty permalinks on address everything as
 * `/?post_type=gfn_team&p=101`, so dropping the query would collapse the entire
 * site onto `/` — which is exactly what happened the first time this was tried.
 * Tracking parameters are dropped; identity parameters are not.
 */
const IDENTITY_PARAMS = new Set(['p', 'page_id', 'post_type', 'cat', 'tag', 'attachment_id', 'product', 'preview_id']);

export function toPath(value, oldBase) {
  if (!value) return null;
  let s = String(value).trim();
  if (!s) return null;
  let query = '';
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      s = u.pathname;
      query = u.search;
    } catch { return null; }
  } else {
    if (oldBase && s.startsWith(oldBase)) s = s.slice(oldBase.length);
    const q = s.indexOf('?');
    if (q >= 0) { query = s.slice(q); s = s.slice(0, q); }
  }
  s = s.split('#')[0];
  if (!s.startsWith('/')) s = `/${s}`;
  s = s.replace(/\/{2,}/g, '/');

  if (query) {
    const kept = [];
    for (const [k, v] of new URLSearchParams(query)) {
      if (IDENTITY_PARAMS.has(k)) kept.push(`${k}=${v}`);
    }
    if (kept.length) s += `?${kept.join('&')}`;
  }
  return s;
}

/** Split a stored old_path back into its path and query halves. */
export function splitPath(oldPath) {
  const i = String(oldPath).indexOf('?');
  return i < 0
    ? { path: String(oldPath), query: '' }
    : { path: String(oldPath).slice(0, i), query: String(oldPath).slice(i + 1) };
}

/** Relative target → absolute on the new platform; absolute stays as it is. */
export function toTarget(value, newBase) {
  if (!value) return null;
  const s = String(value).trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  return `${newBase}${s.startsWith('/') ? '' : '/'}${s}`;
}

function stripBase(url, base) {
  if (!url) return null;
  if (base && url.startsWith(base)) return url.slice(base.length) || '/';
  try { return new URL(url).pathname; } catch { return url.startsWith('/') ? url : null; }
}

/** `/team/x/` → `^team/x/?$`, regex-safe. Apache patterns are relative to the root. */
function apachePattern(p) {
  const body = p.replace(/^\//, '').replace(/\/$/, '');
  return `^${escapeRegex(body)}/?$`;
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeApacheTarget(url) {
  return String(url).replace(/\s/g, '%20').replace(/\$/g, '\\$');
}

function nginxTarget(url) {
  // Nginx treats $ specially in a return target; ours are literal.
  return String(url).includes('$') ? `"${String(url).replace(/\$/g, '$$$$')}"` : url;
}
