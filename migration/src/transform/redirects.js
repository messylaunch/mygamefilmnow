/* ============================================================
   transform/redirects.js — every old link keeps working.

   Bookmarks, Google results, the link a coach texted to forty parents
   in 2024 — all of them point at www.mygamefilmnow.com. If they 404 on
   go-live day, the migration reads to the customer as "the site broke",
   whatever the database says.

   So every source permalink we ever saw gets a 301, INCLUDING the three
   duplicate Eagles pages that merged away: four old URLs, one new page.
   Where the pretty permalink is not knowable we also emit WordPress's
   always-valid `?p=<id>` form, because that one is guaranteed to have
   been shared at some point.

   Outputs (SiteGround runs Apache, but the Nginx form is written too):
     out/canonical/redirects.jsonl   the canonical entity
     out/redirects/redirects.csv     old_path,new_path,status_code,note
     out/redirects/htaccess.txt      paste into .htaccess above WordPress's block
     out/redirects/nginx-map.conf    for the day the site moves off Apache
   ============================================================ */

import { writeFileAtomic, ensureDir } from '../lib/fsx.js';
import { stringify as csvStringify } from '../lib/csv.js';
import { cleanField } from '../lib/text.js';
import { addIssue, nowIso, sourceList } from './_common.js';

/** New-platform URL shapes. Override any of them in config.redirects.patterns. */
export const DEFAULT_PATTERNS = Object.freeze({
  organizations: '/league/{slug}',
  teams: '/team/{slug}',
  squads: '/team/{teamSlug}/{divisionKey}',
  season: '/season/{slug}',
  tournament: '/tournament/{slug}',
  games: '/game/{slug}',
  products: '/store/{slug}',
  home: '/',
});

function patternsOf(ctx) {
  return { ...DEFAULT_PATTERNS, ...(ctx?.config?.redirects?.patterns || {}) };
}

function fill(pattern, values) {
  return String(pattern).replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? '').trim()).replace(/\/{2,}/g, '/');
}

/* ------------------------------------------------------------------ paths */

/** A permalink -> the path we can actually match on, query string included. */
export function toOldPath(url, oldBase) {
  const raw = String(url ?? '').trim();
  if (!raw) return null;
  try {
    const u = new URL(raw, oldBase || 'https://example.invalid');
    const q = u.search ? u.search : '';
    const path = u.pathname.replace(/\/{2,}/g, '/');
    return `${path}${q}` || '/';
  } catch {
    return raw.startsWith('/') ? raw : null;
  }
}

/**
 * Every path a given source row could have been reached by. WordPress answers
 * to all of them, so all of them must redirect.
 *
 * `guessed: true` means the permalink SHAPE was inferred rather than read off
 * the record. The rule is still emitted — a missing rule is a 404 — but it is
 * labelled, so the owner can delete the guesses if he knows the site never
 * used them.
 *
 * @returns {Array<{path:string, guessed:boolean}>}
 */
export function oldPathsFor(rec, ctx) {
  const oldBase = ctx?.config?.redirects?.oldBase || ctx?.config?.source?.wpUrl || '';
  const seen = new Map();
  /** A path seen as real once stays real, however many guesses also produce it. */
  const add = (path, guessed = false) => {
    if (!path) return;
    if (!seen.has(path) || (seen.get(path) === true && guessed === false)) seen.set(path, guessed);
  };
  const data = rec.data || {};

  for (const candidate of [rec.url, data.link, data.permalink, data.guid]) {
    const p = toOldPath(candidate, oldBase);
    if (p && p !== '/') add(p, false);
  }

  const id = String(rec.id ?? '');
  const type = String(rec.type ?? '');
  if (/^\d+$/.test(id)) {
    add(`/?p=${id}`, false);
    if (type && type !== 'post' && type !== 'page') add(`/?post_type=${type}&p=${id}`, false);
  }

  // The rewrite base is what a pretty permalink actually looks like. It comes
  // from the site fingerprint, so we never guess "/team/" on a site that uses
  // "/squads/".
  const slug = data.slug || data.post_name;
  if (slug) {
    for (const { base, guessed } of rewriteBasesFor(type, ctx)) add(`/${base}/${slug}/`, guessed);
    if (type === 'post') add(`/${slug}/`, false);
  }

  if (type === 'term' && data.taxonomy && data.slug) add(`/${data.taxonomy}/${data.slug}/`, false);

  return [...seen].map(([path, guessed]) => ({ path, guessed }));
}

/**
 * Every path prefix this post type could have been served under.
 *
 * The fingerprint's answer is authoritative. Failing that we cover WordPress's
 * default (the post type slug itself) AND the de-prefixed form, because a site
 * that registers `gfn_team` almost always sets `rewrite: {slug:'team'}` — and
 * `/team/lakeland-eagles-12u/` is the URL that is actually in people's texts.
 * An extra rule for a path that never existed costs nothing; a missing one 404s.
 */
function rewriteBasesFor(type, ctx) {
  const fp = ctx?.cache?.get?.('transform:fingerprint') || null;
  const hit = (fp?.postTypes || []).find(t => t.slug === type);
  const declared = hit?.rewriteBase || hit?.rewrite?.slug || hit?.restBase || null;
  const out = new Map();
  if (declared) out.set(String(declared).replace(/^\/|\/$/g, ''), false);
  if (type && type !== 'post' && type !== 'page') {
    if (!out.has(type)) out.set(type, !declared);
    const stripped = type.replace(/^(gfn|wp|acf|jet|custom)[-_]/, '');
    if (stripped && stripped !== type && !out.has(stripped)) out.set(stripped, true);
  }
  return [...out].filter(([base]) => base).map(([base, guessed]) => ({ base, guessed }));
}

/* ------------------------------------------------------------------ targets */

/**
 * Build (system|type|id) -> the canonical row it became, from the entities'
 * own `_source` refs. Four merged Eagles posts all point at one team here,
 * which is precisely how the four old URLs collapse onto one new page.
 */
export function buildTargetIndex(entities) {
  const index = new Map();
  for (const [entity, rows] of Object.entries(entities)) {
    for (const row of rows || []) {
      for (const ref of sourceList(row._source)) {
        if (!ref?.system) continue;
        const k = `${ref.system}|${ref.type}|${ref.id}`;
        if (!index.has(k)) index.set(k, { entity, row });
      }
    }
  }
  return index;
}

/** Where should a given canonical row live on the new platform? */
export function newPathFor(entity, row, ctx, refs = {}) {
  const P = patternsOf(ctx);
  const { squadsByTeamId = new Map(), squadsById = new Map(), teamsById = new Map(), gamesById = new Map() } = refs;

  switch (entity) {
    case 'organizations': return { path: fill(P.organizations, { slug: row.slug }), note: 'league page' };
    case 'teams': {
      const squads = squadsByTeamId.get(row.id) || [];
      // One DIVISION = the old page was that squad's page, however many seasons
      // of it exist. Send people to the film, not to a chooser with one option.
      // ("Lakeland Eagles 12U" 2024/2025/2026 -> /team/lakeland-eagles/12u)
      const divisions = [...new Set(squads.map(s => s.division_norm?.key).filter(Boolean))];
      if (divisions.length === 1) {
        return {
          path: fill(P.squads, { teamSlug: row.slug, divisionKey: divisions[0] }),
          note: 'team page (one division)',
        };
      }
      return { path: fill(P.teams, { slug: row.slug }), note: 'team page' };
    }
    case 'squads': {
      const team = teamsById.get(row.team_id);
      if (!team) return { path: P.home, note: 'squad with no team' };
      return { path: fill(P.squads, { teamSlug: team.slug, divisionKey: row.division_norm?.key || 'squad' }), note: 'squad page' };
    }
    case 'events':
      return {
        path: fill(row.kind === 'tournament' ? P.tournament : P.season, { slug: row.slug }),
        note: `${row.kind} page`,
      };
    case 'games': return { path: fill(P.games, { slug: row.slug }), note: 'game page' };
    case 'products': {
      // Land the buyer on the thing they bought, not on a checkout page.
      const game = row.game_id ? gamesById.get(row.game_id) : null;
      if (game) return { path: fill(P.games, { slug: game.slug }), note: 'product → its game' };
      const squad = row.squad_id ? squadsById.get(row.squad_id) : null;
      if (squad) {
        const team = teamsById.get(squad.team_id);
        if (team) return { path: fill(P.squads, { teamSlug: team.slug, divisionKey: squad.division_norm?.key || 'squad' }), note: 'product → its squad' };
      }
      return { path: fill(P.products, { slug: row.slug }), note: 'store page' };
    }
    default: return null;
  }
}

/* ------------------------------------------------------------------ emit */

/**
 * @returns {Array<{old_path,new_path,status_code,note}>}
 */
export function emitRedirects(bucket, records, entities, ctx, refs = {}) {
  if (ctx?.config?.redirects?.enabled === false) return [];
  const newBase = String(ctx?.config?.redirects?.newBase || '').replace(/\/$/, '');
  const statusCode = Number(ctx?.config?.redirects?.statusCode ?? 301);
  const index = buildTargetIndex(entities);
  const rows = [];
  let unmatched = 0;

  const all = [
    ...(records.posts || []), ...(records.products || []),
    ...(records.terms || []), ...(records.media || []),
  ];

  for (const rec of all) {
    const target = index.get(`${rec.source}|${rec.type}|${rec.id}`);
    if (!target) { unmatched++; continue; }
    const dest = newPathFor(target.entity, target.row, ctx, refs);
    if (!dest) { unmatched++; continue; }
    const newPath = `${newBase}${dest.path}`;

    for (const { path: oldPath, guessed } of oldPathsFor(rec, ctx)) {
      if (`${newBase}${oldPath}` === newPath) continue;
      const row = bucket.addPlain('redirects', {
        old_path: oldPath,
        new_path: newPath,
        status_code: statusCode,
        // "guessed permalink base" = the fingerprint could not tell us this post
        // type's rewrite slug, so the usual WordPress shapes are covered. Safe to
        // delete these lines if the owner knows the site never used them.
        note: `${dest.note} — ${rec.type} ${rec.id}${guessed ? ' (guessed permalink base)' : ''}`,
      }, oldPath);
      if (row) rows.push(row);
    }
  }

  if (unmatched) {
    addIssue(ctx, {
      severity: 'info', area: 'transform:redirects', source_ref: 'redirects',
      message: `${unmatched} old page(s) have no obvious home on the new platform and were left without a redirect.`,
      suggested_fix: 'These are usually pages, attachments and archives with no GFN equivalent. Add a catch-all rule to .htaccess if you would rather they land on the home page than 404.',
    });
  }
  return rows;
}

/* ------------------------------------------------------------------ files */

/** SiteGround is Apache: this block goes ABOVE the `# BEGIN WordPress` marker. */
export function toHtaccess(rows, ctx) {
  const L = [
    '# ============================================================',
    '# GameFilmNow 301 map — generated by the migration.',
    `# ${nowIso(ctx)} · ${rows.length} rule(s)`,
    '#',
    '# Paste ABOVE the "# BEGIN WordPress" block in public_html/.htaccess.',
    '# Everything here is a permanent redirect: old links keep working forever.',
    '# ============================================================',
    '<IfModule mod_rewrite.c>',
    'RewriteEngine On',
  ];
  for (const r of rows) {
    const [path, query] = String(r.old_path).split('?');
    const rule = `^${escapeRe(path.replace(/^\//, '').replace(/\/$/, ''))}/?$`;
    if (query) {
      L.push(`RewriteCond %{QUERY_STRING} ^${escapeRe(query)}$`);
      L.push(`RewriteRule ${path === '/' ? '^$' : rule} ${r.new_path}? [R=${r.status_code},L]`);
    } else {
      L.push(`RewriteRule ${rule} ${r.new_path} [R=${r.status_code},L]`);
    }
  }
  L.push('</IfModule>', '');
  return L.join('\n');
}

export function toNginxMap(rows, ctx) {
  const L = [
    '# GameFilmNow 301 map (nginx). Include inside http{}, then in server{}:',
    '#   if ($gfn_redirect != "") { return 301 $gfn_redirect; }',
    `# generated ${nowIso(ctx)} · ${rows.length} rule(s)`,
    'map $request_uri $gfn_redirect {',
    '    default "";',
  ];
  for (const r of rows) L.push(`    "${r.old_path}" "${r.new_path}";`);
  L.push('}', '');
  return L.join('\n');
}

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Human-facing artefacts. They live in out/redirects/ so the load stage stays
 * the only writer of out/redirects.csv (CONTRACTS §4.4).
 */
export async function writeRedirectFiles(rows, ctx) {
  if (!ctx?.out?.root) return [];
  const dir = ctx.out.root('redirects');
  await ensureDir(dir);
  const sorted = [...rows].sort((a, b) => a.old_path.localeCompare(b.old_path));
  const files = [];

  const csv = csvStringify(
    sorted.map(r => ({ old_path: r.old_path, new_path: r.new_path, status_code: r.status_code, note: r.note ?? '' })),
    { headers: ['old_path', 'new_path', 'status_code', 'note'], bom: true },
  );
  files.push(await writeFileAtomic(`${dir}/redirects.csv`, csv));
  files.push(await writeFileAtomic(`${dir}/htaccess.txt`, toHtaccess(sorted, ctx)));
  files.push(await writeFileAtomic(`${dir}/nginx-map.conf`, toNginxMap(sorted, ctx)));
  return files;
}

export { cleanField };
