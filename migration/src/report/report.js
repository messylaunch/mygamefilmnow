/* ============================================================
   report/report.js — out/report.html + out/report.json

   The single page the owner opens. It has to answer, in his language
   and in this order (CONTRACTS §4.5):

     1. Did anything get lost?            → the reconciliation table
     2. What would change if I ran this?  → create/update/unchanged
     3. Is the structure finally right?   → league → team → squad →
                                             event → game, as a tree
     4. What needs me?                    → review queue, then blockers
     5. What was skipped, and why?        → issues, dead links, meta keys

   Self-contained by construction: inline CSS, inline JS, no fonts, no
   images, no network. It opens from a USB stick on a plane.
   ============================================================ */

import { writeJson, writeFileAtomic, readJson, readJsonl } from '../lib/fsx.js';
import { formatCents } from '../lib/money.js';
import { formatDuration, formatCount } from '../lib/log.js';
import { shortRef } from '../lib/ids.js';
import { truncate } from '../lib/text.js';
import { ENTITY_ORDER } from '../../schema/types.js';
import {
  ctxLog, ctxNowIso, ctxOut, ctxRunId, isDryRun, loadConfig, readCanonical, readIssues,
  readState, rawStreams,
} from './_common.js';
import { reconcile } from './reconcile.js';

export const descriptor = { name: 'report', requires: ['load'], writes: ['report.html', 'report.json'] };

const BRAND = { yellow: '#ffd200', ink: '#0a0a0a' };

/**
 * CONTRACTS §4.5
 * @returns {Promise<{html:string, json:object, files:string[]}>}
 */
export async function buildReport(ctx, opts = {}) {
  const log = ctxLog(ctx, 'report');
  const out = ctxOut(ctx);
  const cfg = loadConfig(ctx);

  const entities = await readCanonical(ctx, opts);
  const issues = await readIssues(ctx);
  const loadState = await readState(ctx, 'load');
  const loadSummary = await readState(ctx, 'load-summary');
  const resolveState = await readState(ctx, 'resolve');
  const transformState = await readState(ctx, 'transform');
  const manifest = await readJson(out.root('gfn-migration-bundle.json'), null);
  const extract = await readJson(out.raw('_extract-summary.json'), null);
  const reviewBundle = await readJson(out.review('review-bundle.json'), null);

  const recon = opts.reconcile || await reconcile(ctx, { entities });
  const plan = ctx?.idmap?.plan?.() || loadState?.plan || { byEntity: {}, totals: {} };

  const review = reviewBundle?.queue || resolveState?.review || ctx?.cache?.get?.('resolve:review') || [];
  const tree = buildTree(entities);
  const merges = (plan.merges || []).map(m => decorateMerge(m, entities));
  const deadLinks = (entities.media_assets || []).filter(m => m.is_dead_link);
  const unlisted = (entities.media_assets || []).filter(m => m.visibility === 'unlisted');
  const metaKeys = await surveyMetaKeys(ctx, entities, transformState);
  const spotChecks = sampleRedirects(entities.redirects || [], 10);

  const bySeverity = groupIssues(issues);
  const counts = Object.fromEntries(ENTITY_ORDER.map(e => [e, (entities[e] || []).length]));

  const json = {
    runId: ctxRunId(ctx),
    generatedAt: ctxNowIso(ctx),
    dryRun: isDryRun(ctx),
    elapsedMs: ctx?.log?.elapsed?.() ?? null,
    mode: cfg.useFixtures ? 'fixtures' : ctx?.config?.run?.offline ? 'offline' : 'live',
    source: {
      wpUrl: cfg.wpUrl || null,
      sqlDump: Boolean(ctx?.config?.source?.sqlDumpPath),
      wxr: Boolean(ctx?.config?.source?.wxrPath),
      streams: extract?.counts || null,
      sourceUsedPerStream: extract?.sourceUsedPerStream || null,
    },
    counts,
    totalRows: Object.values(counts).reduce((a, b) => a + b, 0),
    actions: plan.byEntity || {},
    actionTotals: plan.totals || {},
    destructive: plan.destructive || null,
    reconciliation: recon,
    issues: {
      total: issues.length,
      blocker: bySeverity.blocker.length,
      warn: bySeverity.warn.length,
      info: bySeverity.info.length,
      byArea: countBy(issues, i => i.area || 'unknown'),
      items: issues,
    },
    review: { pending: review.filter(r => r.status === 'pending').length, total: review.length, queue: review.slice(0, 500) },
    merges,
    structure: treeSummary(tree, entities),
    media: {
      total: (entities.media_assets || []).length,
      dead: deadLinks.map(m => ({ id: m.id, url: m.url, game_id: m.game_id })),
      unlisted: unlisted.length,
    },
    metaKeys,
    redirects: { total: (entities.redirects || []).length, spotChecks },
    load: loadSummary || null,
    manifest: manifest ? { runId: manifest.runId, files: manifest.files?.length ?? 0, checksums: manifest.checksums ?? null } : null,
    quiet: {
      suppressedUsers: (entities.users || []).filter(u => u.suppress_notifications === true).length,
      totalUsers: (entities.users || []).length,
      messagesSent: 0,
      ghlTransmitted: false,
    },
  };

  const html = renderHtml({
    ctx, cfg, json, entities, tree, recon, plan, review, merges,
    bySeverity, deadLinks, unlisted, metaKeys, spotChecks, loadSummary, extract, manifest,
  });

  await writeFileAtomic(out.reportHtml, html);
  await writeJson(out.reportJson, json);
  log.info(`report written — ${out.reportHtml}`);
  return { html, json, files: [out.reportHtml, out.reportJson] };
}

/* ================================================================ data prep */

/** organizations → teams → squads → events → games. The whole point of GAMEPLAN §4. */
export function buildTree(entities) {
  const teamsByOrg = new Map();
  for (const t of entities.teams || []) {
    const k = t.org_id || '__none__';
    if (!teamsByOrg.has(k)) teamsByOrg.set(k, []);
    teamsByOrg.get(k).push(t);
  }
  const squadsByTeam = new Map();
  for (const s of entities.squads || []) {
    if (!squadsByTeam.has(s.team_id)) squadsByTeam.set(s.team_id, []);
    squadsByTeam.get(s.team_id).push(s);
  }
  const eventsById = new Map((entities.events || []).map(e => [e.id, e]));
  const squadsOfEvent = new Map();
  const eventsOfSquad = new Map();
  for (const es of entities.event_squads || []) {
    if (!eventsOfSquad.has(es.squad_id)) eventsOfSquad.set(es.squad_id, []);
    eventsOfSquad.get(es.squad_id).push(es.event_id);
    if (!squadsOfEvent.has(es.event_id)) squadsOfEvent.set(es.event_id, []);
    squadsOfEvent.get(es.event_id).push(es.squad_id);
  }
  const gamesBySquad = new Map();
  for (const g of entities.games || []) {
    for (const sid of [g.home_squad_id, g.away_squad_id].filter(Boolean)) {
      if (!gamesBySquad.has(sid)) gamesBySquad.set(sid, []);
      gamesBySquad.get(sid).push(g);
    }
  }
  const squadById = new Map((entities.squads || []).map(s => [s.id, s]));
  const teamById = new Map((entities.teams || []).map(t => [t.id, t]));
  const roundsById = new Map((entities.event_rounds || []).map(r => [r.id, r]));

  const orgs = [...(entities.organizations || [])];
  const orphanTeams = (teamsByOrg.get('__none__') || []);

  const nodes = orgs.map(org => ({
    org,
    teams: (teamsByOrg.get(org.id) || []).sort(byName).map(team => buildTeamNode(team)),
  }));
  if (orphanTeams.length) {
    nodes.push({
      org: { id: '__none__', name: 'No organization recorded', slug: '', kind: 'program', _synthetic: true },
      teams: orphanTeams.sort(byName).map(team => buildTeamNode(team)),
    });
  }

  function buildTeamNode(team) {
    const squads = (squadsByTeam.get(team.id) || []).sort((a, b) => String(a.division_norm?.key).localeCompare(String(b.division_norm?.key)));
    return {
      team,
      squads: squads.map(squad => {
        const games = (gamesBySquad.get(squad.id) || []).slice().sort(byStart);
        const eventIds = new Set([...(eventsOfSquad.get(squad.id) || []), ...games.map(g => g.event_id)]);
        return {
          squad,
          events: [...eventIds].map(id => eventsById.get(id)).filter(Boolean).sort(byEventKind).map(event => ({
            event,
            games: games.filter(g => g.event_id === event.id).map(g => ({
              game: g,
              round: g.round_id ? roundsById.get(g.round_id) || null : null,
              opponent: opponentLabel(g, squad, squadById, teamById),
            })),
          })),
          gameCount: games.length,
        };
      }),
    };
  }

  return { nodes, counts: { organizations: orgs.length, teams: (entities.teams || []).length } };
}

function opponentLabel(game, squad, squadById, teamById) {
  const otherId = game.home_squad_id === squad.id ? game.away_squad_id : game.home_squad_id;
  if (!otherId) return { label: game.away_name_text || 'TBD', onGfn: false };
  const other = squadById.get(otherId);
  const team = other ? teamById.get(other.team_id) : null;
  return {
    label: [team?.name, other?.division_label].filter(Boolean).join(' ') || 'Unknown squad',
    onGfn: true,
  };
}

function treeSummary(tree, entities) {
  return {
    organizations: tree.nodes.map(n => ({
      name: n.org.name,
      kind: n.org.kind,
      teams: n.teams.length,
      squads: n.teams.reduce((a, t) => a + t.squads.length, 0),
      games: n.teams.reduce((a, t) => a + t.squads.reduce((b, s) => b + s.gameCount, 0), 0),
    })),
    events: (entities.events || []).map(e => ({
      name: e.name, kind: e.kind, season_year: e.season_year ?? null,
      squads: (entities.event_squads || []).filter(es => es.event_id === e.id).length,
      games: (entities.games || []).filter(g => g.event_id === e.id).length,
      rounds: (entities.event_rounds || []).filter(r => r.event_id === e.id).length,
    })),
  };
}

function decorateMerge(merge, entities) {
  const rows = entities[merge.target_type] || [];
  const row = rows.find(r => r.id === merge.target_id);
  return {
    ...merge,
    name: row?.name || row?.display_name || row?.title || row?.natural_key || merge.target_id,
    signals: row?._mergedFrom || [],
    confidence: row?._confidence ?? null,
  };
}

function groupIssues(issues) {
  const out = { blocker: [], warn: [], info: [] };
  for (const i of issues) (out[i.severity] || out.info).push(i);
  return out;
}

/**
 * Which WordPress meta keys made it across, and which did not.
 *
 * Without a key map from the transform stage this is answered empirically: take
 * the source record's meta values and look for them on the row(s) it became. A
 * value that appears nowhere is a field that did not survive — which is exactly
 * the "unmapped meta key" the owner needs to see, because that is where a
 * Crocoblock-era custom field quietly disappears.
 */
export async function surveyMetaKeys(ctx, entities, transformState, opts = {}) {
  const declared = transformState?.metaKeyMap || transformState?.unmappedMetaKeys || null;
  const streams = await rawStreams(ctx);
  const limit = opts.limit ?? 3000;

  const rowsById = new Map();
  for (const list of Object.values(entities)) {
    for (const r of list || []) if (r?.id) rowsById.set(r.id, r);
  }
  const idmap = ctx?.idmap ?? null;

  const stats = new Map();
  let scanned = 0;

  for (const stream of ['posts', 'users', 'terms', 'products', 'orders']) {
    if (!streams[stream]) continue;
    for await (const rec of readJsonl(streams[stream], { onBadLine: () => {} })) {
      if (scanned++ > limit) break;
      const meta = rec.data?.meta;
      if (!meta || typeof meta !== 'object') continue;

      // EVERY row this source produced, not just its headline one — a game
      // post's YouTube link lives on the media_assets row, not on the game.
      const targets = idmap?.edgesFor ? idmap.edgesFor(rec.source, rec.type, rec.id) : [];
      const haystack = targets.map(e => rowsById.get(e.target_id)).filter(Boolean)
        .map(r => JSON.stringify(r).toLowerCase()).join(' ');
      const loose = looseForm(haystack);

      for (const [key, value] of Object.entries(meta)) {
        // ACF stores `_field` companions holding field keys, never data.
        if (key.startsWith('_') && Object.prototype.hasOwnProperty.call(meta, key.slice(1))) continue;
        const s = stats.get(key) || { key, count: 0, carried: 0, missing: 0, reference: 0, empty: 0, examples: [] };
        s.count++;
        const v = String(value ?? '').trim();
        if (!v) s.empty++;
        else if (!haystack) s.missing++;
        else if (valueSurvived(v, haystack, loose)) s.carried++;
        else if (/^\d{1,8}$/.test(v)) s.reference++;      // an id pointer, resolved into a link
        else s.missing++;
        if (s.examples.length < 3 && v) s.examples.push(truncate(v, 40));
        stats.set(key, s);
      }
    }
  }

  const rows = [...stats.values()]
    .map(s => ({ ...s, status: metaStatus(s) }))
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.count - a.count);

  return {
    declared: declared ? Object.keys(declared).length : null,
    scanned,
    keys: rows,
    missing: rows.filter(r => r.status === 'not-found').length,
  };
}

/**
 * Did this source value reach the migrated row? Literal match first, then the
 * two ways a value legitimately changes shape on the way over:
 *   • a delimited list becomes several rows ("Round 1|Round 2" → event_rounds)
 *   • a WordPress date becomes an ISO timestamp with an offset
 */
function valueSurvived(value, haystack, loose) {
  const v = value.toLowerCase();
  if (haystack.includes(v.slice(0, 40))) return true;
  // Punctuation-insensitive: "12-U" → "12u", "Chain O’ Lakes" → "chainolakes".
  const lv = looseForm(v);
  if (lv.length > 2 && loose && loose.includes(lv.slice(0, 30))) return true;
  if (/[|;]/.test(v)) {
    const first = v.split(/[|;]/)[0].trim();
    if (first.length > 3 && haystack.includes(first.slice(0, 40))) return true;
  }
  const date = /(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (date && haystack.includes(date[0])) return true;
  return false;
}

function looseForm(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/** Keys WordPress and its plugins keep for themselves — never a lost field. */
const INTERNAL_META = /^(wp_capabilities|wp_user_level|session_tokens|_edit_lock|_edit_last|_thumbnail_id|_wp_|_yoast|_elementor|_oembed|closedpostboxes|metaboxhidden|dismissed_wp_pointers|show_admin_bar|rich_editing|comment_shortcuts|admin_color|use_ssl|locale|nickname|syntax_highlighting|_order_key|_customer_ip|_customer_user_agent|_recorded_|_download_permissions|_new_order_email)/i;

function metaStatus(s) {
  if (INTERNAL_META.test(s.key)) return 'internal';
  if (s.carried > 0 && s.missing === 0) return 'carried';
  if (s.carried > 0) return 'partial';
  if (s.reference > 0 && s.missing === 0) return 'id-reference';
  if (s.empty === s.count) return 'empty';
  return 'not-found';
}

const STATUS_RANK = { 'not-found': 0, partial: 1, 'id-reference': 2, carried: 3, empty: 4, internal: 5 };

function sampleRedirects(redirects, n) {
  if (!redirects.length) return [];
  const step = Math.max(1, Math.floor(redirects.length / n));
  const out = [];
  for (let i = 0; i < redirects.length && out.length < n; i += step) out.push(redirects[i]);
  return out;
}

const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));
const byStart = (a, b) => String(a.starts_at || '').localeCompare(String(b.starts_at || ''));
const byEventKind = (a, b) => String(a.kind).localeCompare(String(b.kind)) || String(a.name).localeCompare(String(b.name));

function countBy(list, fn) {
  const out = {};
  for (const item of list) {
    const k = fn(item);
    out[k] = (out[k] || 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
}

/* ================================================================ rendering */

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function renderHtml(model) {
  const { json, recon } = model;
  const blockers = json.issues.blocker;
  const verdict = blockers > 0 ? 'blocked' : recon.status === 'warn' ? 'check' : 'ready';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GameFilmNow migration — ${esc(json.runId)}</title>
<style>${CSS}</style>
</head>
<body data-verdict="${verdict}">
${renderHeader(model)}
<nav class="tabs" id="nav">
  ${NAV.map(([id, label]) => `<a href="#${id}">${esc(label)}</a>`).join('')}
</nav>
<main>
  ${renderVerdict(model, verdict)}
  ${renderReconciliation(model)}
  ${renderChange(model)}
  ${renderStructure(model)}
  ${renderReview(model)}
  ${renderIssues(model)}
  ${renderMerges(model)}
  ${renderLinks(model)}
  ${renderMedia(model)}
  ${renderMeta(model)}
  ${renderNext(model)}
</main>
<footer>
  <p>Generated ${esc(json.generatedAt)} · run <code>${esc(json.runId)}</code> · schema ${esc(model.manifest?.schemaVersion || '1.0.0')}
  ${json.elapsedMs ? ` · ${esc(formatDuration(json.elapsedMs))}` : ''}</p>
  <p class="muted">This page is self-contained: no fonts, no scripts, no images are loaded from anywhere. It works offline, forever.
  Nobody was emailed or texted by this run — ${json.quiet.suppressedUsers}/${json.quiet.totalUsers} migrated accounts carry the suppression flag.</p>
</footer>
<script>${JS}</script>
</body>
</html>`;
}

const NAV = [
  ['reconciliation', 'Nothing lost'],
  ['change', 'What would change'],
  ['structure', 'The structure'],
  ['review', 'Needs you'],
  ['issues', 'Issues'],
  ['merges', 'What merged'],
  ['links', 'Old links'],
  ['media', 'Film'],
  ['meta', 'Source fields'],
  ['next', 'Next steps'],
];

function renderHeader(model) {
  const { json, cfg } = model;
  const chips = [
    ['Source', cfg.useFixtures ? 'fixtures' : (cfg.wpUrl || 'not set')],
    ['Mode', json.dryRun ? 'DRY RUN' : 'WRITE'],
    ['Rows', formatCount(json.totalRows)],
    ['Blockers', String(json.issues.blocker)],
    ['Revenue', formatCents(json.reconciliation.summary.revenue.target, json.reconciliation.summary.currency)],
  ];
  return `<header>
  <div class="wordmark"><span class="mark">GFN</span><span class="sub">migration report</span></div>
  <div class="chips">${chips.map(([k, v]) => `<span class="chip"><b>${esc(k)}</b>${esc(v)}</span>`).join('')}</div>
</header>`;
}

function renderVerdict(model, verdict) {
  const { json, recon } = model;
  const headline = {
    ready: 'Looks good. Nothing is missing.',
    check: 'Migrated — a few things want a look.',
    blocked: 'Not ready to go live yet.',
  }[verdict];
  const sub = {
    ready: 'Every reconciliation check balances and there are no blockers. Read “What would change”, then apply the SQL.',
    check: 'No blockers, but some checks did not balance exactly. Work through them below before you announce.',
    blocked: `${json.issues.blocker} blocker(s) need a human decision. Nothing has been applied anywhere — this run only produced files.`,
  }[verdict];

  return `<section id="verdict" class="verdict ${verdict}">
  <h1>${esc(headline)}</h1>
  <p>${esc(sub)}</p>
  <div class="statgrid">
    ${stat('Accounts', json.counts.users, 'passwords kept: ' + (json.counts.users - (recon.checks.find(c => c.key === 'passwords')?.recordCount || 0)))}
    ${stat('Orders', json.counts.orders, formatCents(recon.summary.revenue.target, recon.summary.currency) + ' gross')}
    ${stat('Teams', json.counts.teams, json.counts.squads + ' squads')}
    ${stat('Games', json.counts.games, json.counts.media_assets + ' film assets')}
    ${stat('Entitlements', json.counts.entitlements, 'purchases that unlock film')}
    ${stat('Old links kept', json.counts.redirects, '301 redirects')}
  </div>
</section>`;
}

function stat(label, value, sub) {
  return `<div class="stat"><span class="n">${esc(formatCount(value ?? 0))}</span><span class="l">${esc(label)}</span><span class="s">${esc(sub || '')}</span></div>`;
}

function renderReconciliation(model) {
  const { recon } = model;
  const rows = recon.checks.map(c => `
    <tr class="c-${c.status}">
      <td><span class="pill ${c.status}">${c.status.toUpperCase()}</span></td>
      <td><b>${esc(c.label)}</b><div class="muted small">${esc(c.detail)}</div></td>
      <td class="num">${esc(fmtValue(c.source, c.unit, recon.summary.currency))}</td>
      <td class="num">${esc(fmtValue(c.target, c.unit, recon.summary.currency))}</td>
      <td class="num ${c.delta ? (c.delta > 0 ? 'up' : 'down') : ''}">${c.delta === null ? '—' : esc(fmtDelta(c.delta, c.unit, recon.summary.currency))}</td>
    </tr>
    ${c.records?.length ? `<tr class="detailrow"><td></td><td colspan="4">
      <details><summary>${c.recordCount} record(s) that do not line up</summary>
      <ul class="records">${c.records.map(r => `<li><code>${esc(r.source)}</code> ${esc(r.label)}</li>`).join('')}
      ${c.recordCount > c.records.length ? `<li class="muted">…and ${c.recordCount - c.records.length} more (see report.json)</li>` : ''}</ul></details>
    </td></tr>` : ''}`).join('');

  return `<section id="reconciliation">
  <h2>Did anything get lost?</h2>
  <p class="lede">Source on the left, migrated on the right. Money is compared as whole cents — a penny of drift is a failure, not a rounding opinion.</p>
  <table class="recon">
    <thead><tr><th></th><th>Check</th><th class="num">In WordPress</th><th class="num">Migrated</th><th class="num">Difference</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  ${recon.sourceAvailable ? '' : '<p class="warnbox">No extracted source data was found in <code>out/raw/</code>, so these checks compared the migration against nothing. Run the extract stage first.</p>'}
</section>`;
}

function fmtValue(v, unit, currency) {
  if (v === null || v === undefined) return '—';
  return unit === 'money' ? formatCents(v, currency) : formatCount(v);
}

function fmtDelta(v, unit, currency) {
  if (!v) return '0';
  const s = unit === 'money' ? formatCents(Math.abs(v), currency) : formatCount(Math.abs(v));
  return `${v > 0 ? '+' : '−'}${s}`;
}

function renderChange(model) {
  const { plan, json, loadSummary } = model;
  const entities = ENTITY_ORDER.filter(e => (plan.byEntity?.[e]?.total || 0) > 0 || (json.counts[e] || 0) > 0);
  const rows = entities.map(e => {
    const a = plan.byEntity?.[e] || { create: 0, update: 0, unchanged: 0, conflict: 0, orphan: 0 };
    return `<tr>
      <td>${esc(e)}</td>
      <td class="num">${formatCount(json.counts[e] || 0)}</td>
      <td class="num create">${a.create ? formatCount(a.create) : '·'}</td>
      <td class="num update">${a.update ? formatCount(a.update) : '·'}</td>
      <td class="num muted">${a.unchanged ? formatCount(a.unchanged) : '·'}</td>
      <td class="num conflict">${a.conflict ? formatCount(a.conflict) : '·'}</td>
      <td class="num orphan">${a.orphan ? formatCount(a.orphan) : '·'}</td>
    </tr>`;
  }).join('');

  const d = plan.destructive;
  const guard = d
    ? `<div class="guardbox ${d.count && d.percent > d.threshold ? 'bad' : 'good'}">
        <b>Destructive-change guard</b>
        <p>${d.count === 0
          ? 'Nothing would be removed or moved. Every source record this run saw still maps to the same place it did last time.'
          : `${d.orphans} record(s) would be dropped and ${d.reparented} would move to a different parent — ${d.percent}% of the ledger (limit ${d.threshold}%).`}</p>
        ${d.count && d.percent > d.threshold ? '<p class="muted">Over the limit, the load stage refuses to run without <code>--force</code>. That is deliberate: half a source usually means an interrupted extract, not a deleted season.</p>' : ''}
      </div>`
    : '';

  return `<section id="change">
  <h2>What happens if I run this for real</h2>
  <p class="lede">${json.dryRun
    ? 'This was a <b>dry run</b>. Files were written to <code>out/</code>, the ledger was not advanced, and nothing was applied to any database.'
    : 'This was a <b>write run</b>: the ledger in <code>out/idmap.json</code> has been advanced. Applying <code>out/sql/apply.sql</code> is still a separate, deliberate step.'}
  Re-running produces the same ids and upserts in place — an <b>unchanged</b> row emits no SQL at all.</p>
  <table class="plan">
    <thead><tr><th>Entity</th><th class="num">Rows</th><th class="num">Create</th><th class="num">Update</th><th class="num">Unchanged</th><th class="num">Conflict</th><th class="num">Gone</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><th>Total</th>
      <th class="num">${formatCount(json.totalRows)}</th>
      <th class="num">${formatCount(plan.totals?.create || 0)}</th>
      <th class="num">${formatCount(plan.totals?.update || 0)}</th>
      <th class="num">${formatCount(plan.totals?.unchanged || 0)}</th>
      <th class="num">${formatCount(plan.totals?.conflict || 0)}</th>
      <th class="num">${formatCount(plan.totals?.orphan || 0)}</th>
    </tr></tfoot>
  </table>
  ${guard}
  ${loadSummary?.stages?.sql ? `<p class="muted small">SQL: <b>${esc(loadSummary.stages.sql.mode)}</b> mode, ${formatCount(loadSummary.stages.sql.rows)} statement(s)${loadSummary.stages.sql.skippedUnchanged ? `, ${formatCount(loadSummary.stages.sql.skippedUnchanged)} unchanged row(s) skipped` : ''}.
    ${loadSummary.stages.sql.mode === 'delta' ? 'Delta mode only writes what changed since the last run. If you have <b>not</b> applied a previous run to this database yet, re-run the load with <code>--sql-mode=full</code>.' : ''}</p>` : ''}
  <p class="muted small">Redirects, the ledger itself and this run's issue list are derived artifacts — they are rebuilt every run rather than tracked row by row, which is why they show no create/update split.</p>
</section>`;
}

function renderStructure(model) {
  const { tree, json, entities } = model;
  const eventRows = json.structure.events.map(e => `<tr>
      <td><span class="kind ${esc(e.kind)}">${esc(e.kind)}</span></td>
      <td>${esc(e.name)}</td><td class="num">${e.season_year ?? '—'}</td>
      <td class="num">${e.squads}</td><td class="num">${e.rounds}</td><td class="num">${e.games}</td>
    </tr>`).join('');

  const orgs = tree.nodes.map(node => `
    <details class="org" ${tree.nodes.length <= 4 ? 'open' : ''}>
      <summary><span class="badge org">${esc(node.org.kind || 'league')}</span> <b>${esc(node.org.name)}</b>
        <span class="muted">${node.teams.length} team(s)</span></summary>
      ${node.teams.slice(0, 60).map(t => `
        <details class="team">
          <summary><span class="badge team">team</span> <b>${esc(t.team.name)}</b>
            <span class="muted">${[t.team.city, t.team.state].filter(Boolean).join(', ')} · ${t.squads.length} squad(s)</span></summary>
          ${t.squads.map(s => `
            <details class="squad">
              <summary><span class="badge squad">${esc(s.squad.division_label || s.squad.division_norm?.key || '?')}</span>
                <span class="muted">${s.squad.season_year || 'no season'} · ${s.gameCount} game(s)</span>
                ${s.squad._confidence !== undefined && s.squad._confidence < 1 ? `<span class="conf">inferred ${Math.round((s.squad._confidence || 0) * 100)}%</span>` : ''}</summary>
              ${s.events.length ? s.events.map(ev => `
                <div class="event">
                  <div class="eventhead"><span class="kind ${esc(ev.event.kind)}">${esc(ev.event.kind)}</span> ${esc(ev.event.name)}</div>
                  <ul class="games">
                    ${ev.games.slice(0, 25).map(g => `<li>
                      <span class="date">${esc(shortDate(g.game.starts_at))}${g.game.time_is_estimated ? '<i title="the source recorded no kick-off time">≈</i>' : ''}</span>
                      vs ${g.opponent.onGfn ? `<b>${esc(g.opponent.label)}</b>` : `<span class="offgfn" title="not a GameFilmNow team — shown as plain text, not purchasable">${esc(g.opponent.label)}</span>`}
                      ${g.round ? `<span class="round">${esc(g.round.label)}</span>` : ''}
                      <span class="status ${esc(g.game.status)}">${esc(g.game.status)}</span>
                    </li>`).join('')}
                    ${ev.games.length > 25 ? `<li class="muted">…and ${ev.games.length - 25} more</li>` : ''}
                  </ul>
                </div>`).join('') : '<p class="muted small">No event — this squad has no season or tournament attached.</p>'}
            </details>`).join('')}
        </details>`).join('')}
      ${node.teams.length > 60 ? `<p class="muted">…and ${node.teams.length - 60} more teams (see out/csv/teams.csv)</p>` : ''}
    </details>`).join('');

  return `<section id="structure">
  <h2>League → team → squad → event → game</h2>
  <p class="lede">This is the shape the old site could not hold. A team is a club <b>without</b> an age group; the age group is a squad; a squad plays in seasons <b>and</b> tournaments, and every game belongs to exactly one of them. Open a team and confirm its tournament games sit next to its season games.</p>
  <div class="treecontrols"><button data-action="expand">Expand all</button><button data-action="collapse">Collapse all</button></div>
  <div class="tree">${orgs || '<p class="muted">No organizations were produced.</p>'}</div>

  <h3>Events</h3>
  <table><thead><tr><th>Kind</th><th>Name</th><th class="num">Season</th><th class="num">Squads</th><th class="num">Rounds</th><th class="num">Games</th></tr></thead>
  <tbody>${eventRows || '<tr><td colspan="6" class="muted">none</td></tr>'}</tbody></table>
  <p class="muted small">Tournaments are rounds and days — never an auto-generated bracket. ${
  (entities.events || []).filter(e => e.bracket_photo_url).length} tournament(s) carry a bracket photo.</p>
</section>`;
}

function renderReview(model) {
  const { review } = model;
  const pending = review.filter(r => r.status === 'pending');
  if (!review.length) {
    return `<section id="review"><h2>Needs you</h2><p class="ok">Nothing is waiting on a decision.</p></section>`;
  }
  const rows = pending.slice(0, 100).map(q => `<tr>
      <td><span class="conf ${confClass(q.confidence)}">${q.confidence === null || q.confidence === undefined ? '—' : Math.round(q.confidence * 100) + '%'}</span></td>
      <td><b>${esc(q.subject)}</b><div class="muted small">${esc(q.question || q.reason || '')}</div></td>
      <td>${(q.options || []).slice(0, 3).map(o => `<div class="opt">${esc(o.label)} <span class="muted">${o.score !== undefined ? Math.round(o.score * 100) + '%' : ''}</span>${o.blocked ? ' <span class="pill fail">BLOCKED</span>' : ''}</div>`).join('') || '<span class="muted">—</span>'}</td>
      <td>${esc(q.recommended || '')}</td>
      <td><code>${esc(q.area)}</code></td>
    </tr>`).join('');

  return `<section id="review">
  <h2>Needs you — ${pending.length} decision(s)</h2>
  <p class="lede">Anything the matcher was not certain about is parked here rather than guessed. Answer in the <code>DECISION</code> column of <code>out/review/*.csv</code> (<code>MERGE</code>, <code>SEPARATE</code>, <code>SKIP</code>) and re-run — an answer given once is re-applied on every future run.</p>
  <table><thead><tr><th>Confidence</th><th>Subject</th><th>Candidates</th><th>Suggested</th><th>Area</th></tr></thead>
  <tbody>${rows || '<tr><td colspan="5" class="muted">Everything in the queue has been answered.</td></tr>'}</tbody></table>
  ${pending.length > 100 ? `<p class="muted">…and ${pending.length - 100} more in out/review/review-bundle.json</p>` : ''}
</section>`;
}

function confClass(c) {
  if (c === null || c === undefined) return 'low';
  if (c >= 0.9) return 'high';
  if (c >= 0.75) return 'mid';
  return 'low';
}

function renderIssues(model) {
  const { bySeverity, json } = model;
  const section = (severity, title, blurb) => {
    const list = bySeverity[severity];
    if (!list.length) return `<h3>${esc(title)}</h3><p class="ok">None.</p>`;
    const byArea = new Map();
    for (const i of list) {
      const k = i.area || 'unknown';
      if (!byArea.has(k)) byArea.set(k, []);
      byArea.get(k).push(i);
    }
    return `<h3>${esc(title)} <span class="count">${list.length}</span></h3>
      <p class="muted small">${esc(blurb)}</p>
      ${[...byArea.entries()].sort((a, b) => b[1].length - a[1].length).map(([area, items]) => `
        <details class="issuegroup" ${severity === 'blocker' ? 'open' : ''}>
          <summary><code>${esc(area)}</code> <span class="count">${items.length}</span></summary>
          <ul class="issues">
            ${items.slice(0, 60).map(i => `<li class="issue ${esc(severity)}" data-text="${esc((i.message + ' ' + (i.suggested_fix || '')).toLowerCase())}">
              <div class="msg">${esc(i.message)}</div>
              ${i.suggested_fix ? `<div class="fix"><b>Fix:</b> ${esc(i.suggested_fix)}</div>` : ''}
              ${i.source_ref ? `<div class="ref"><code>${esc(typeof i.source_ref === 'object' ? `${i.source_ref.system}:${i.source_ref.type}:${i.source_ref.id}` : i.source_ref)}</code></div>` : ''}
            </li>`).join('')}
            ${items.length > 60 ? `<li class="muted">…and ${items.length - 60} more in out/issues.jsonl</li>` : ''}
          </ul>
        </details>`).join('')}`;
  };

  return `<section id="issues">
  <h2>Issues — ${json.issues.total}</h2>
  <div class="filterbar"><input id="issuefilter" type="search" placeholder="Filter issues… (e.g. eagles, refund, youtube)" aria-label="Filter issues"></div>
  ${section('blocker', 'Blockers', 'Go-live is unsafe until a human decides these.')}
  ${section('warn', 'Verify', 'Migrated, but worth checking.')}
  ${section('info', 'Notes', 'Recorded so nothing is a mystery later. No action needed.')}
</section>`;
}

function renderMerges(model) {
  const { merges } = model;
  if (!merges.length) {
    return `<section id="merges"><h2>What merged</h2><p class="muted">Nothing merged in this run — every source record became its own row.</p></section>`;
  }
  const rows = merges.slice(0, 80).map(m => `<tr>
      <td><b>${esc(m.name)}</b><div class="muted small">${esc(m.target_type)} · <code>${esc(shortRef(m.target_id))}</code></div></td>
      <td class="num">${m.count}</td>
      <td>${m.sources.map(s => `<code title="${esc(s.url || '')}">${esc(s.type)}:${esc(s.id)}</code>`).join(' ')}</td>
      <td>${(m.signals || []).slice(0, 3).map(s => `<div class="opt">${esc(s.name || '')} <span class="muted">${s.score !== undefined ? Math.round(s.score * 100) + '%' : ''} ${esc(s.decidedBy || '')}</span></div>`).join('') || '<span class="muted">—</span>'}</td>
    </tr>`).join('');

  return `<section id="merges">
  <h2>What merged, and why — ${merges.length}</h2>
  <p class="lede">Several WordPress rows describing one thing became one row. Every merge keeps all of its source ids, so every old URL still resolves and nothing was deleted to express the merge.</p>
  <table><thead><tr><th>Became</th><th class="num">From</th><th>Source rows</th><th>Why</th></tr></thead><tbody>${rows}</tbody></table>
</section>`;
}

function renderLinks(model) {
  const { spotChecks, json } = model;
  const rows = spotChecks.map(r => `<tr>
      <td><code>${esc(r.old_path)}</code></td>
      <td><code>${esc(r.new_path)}</code></td>
      <td class="num">${esc(r.status_code)}</td>
      <td class="muted small">${esc(r.note || '')}</td>
    </tr>`).join('');
  return `<section id="links">
  <h2>Old links keep working — ${formatCount(json.redirects.total)}</h2>
  <p class="lede">Ten at random. Every permalink the migration saw is in <code>out/redirects.csv</code>, and the same map is emitted as <code>.htaccess</code>, Nginx, Netlify and Vercel config in <code>out/redirects/</code>.</p>
  <table><thead><tr><th>Old (WordPress)</th><th>New (GFN)</th><th class="num">Code</th><th>Note</th></tr></thead>
  <tbody>${rows || '<tr><td colspan="4" class="muted">No redirects were produced.</td></tr>'}</tbody></table>
</section>`;
}

function renderMedia(model) {
  const { deadLinks, unlisted, json, entities } = model;
  const rows = deadLinks.slice(0, 50).map(m => {
    const game = (entities.games || []).find(g => g.id === m.game_id);
    return `<tr><td>${esc(game?.title || game?.slug || '(unknown game)')}</td><td><code>${esc(truncate(m.url, 70))}</code></td><td>${esc(m.role)}</td></tr>`;
  }).join('');

  return `<section id="media">
  <h2>Film — ${formatCount(json.media.total)} asset(s)</h2>
  <div class="cards">
    ${card('Playable', json.media.total - deadLinks.length, 'links that resolve')}
    ${card('Dead links', deadLinks.length, 'kept, never deleted — you decide what to re-upload')}
    ${card('Unlisted', unlisted.length, 'YouTube unlisted; move these to signed URLs in Phase 1')}
  </div>
  ${deadLinks.length ? `<table><thead><tr><th>Game</th><th>URL</th><th>Role</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="ok">Every film link came across intact.</p>'}
</section>`;
}

function card(label, n, sub) {
  return `<div class="card"><span class="n">${esc(formatCount(n))}</span><span class="l">${esc(label)}</span><span class="s">${esc(sub)}</span></div>`;
}

const META_PILL = { carried: 'pass', partial: 'warn', 'id-reference': 'note', empty: 'note', internal: 'note', 'not-found': 'fail' };
const META_MEANS = {
  carried: 'the value is on the migrated row',
  partial: 'carried on some rows, missing on others — worth a look',
  'id-reference': 'the value is a WordPress id; it was resolved into a link, so it cannot be compared literally',
  empty: 'the field exists but every value is blank',
  internal: 'WordPress/plugin bookkeeping — not yours, not lost',
  'not-found': 'NOT on the migrated row — either interpreted into another field, or dropped',
};

function renderMeta(model) {
  const { metaKeys } = model;
  const rows = metaKeys.keys.slice(0, 60).map(k => `<tr class="k-${k.status}">
      <td><code>${esc(k.key)}</code></td>
      <td class="num">${formatCount(k.count)}</td>
      <td><span class="pill ${META_PILL[k.status] || 'note'}" title="${esc(META_MEANS[k.status] || '')}">${esc(k.status)}</span></td>
      <td class="muted small">${esc((k.examples || []).join(' · '))}</td>
    </tr>`).join('');
  const missing = metaKeys.missing ?? 0;

  return `<section id="meta">
  <h2>Source fields — did each one survive?</h2>
  <p class="lede">Every custom field found in WordPress, and whether its value can be found on the row(s) it became. ${missing
    ? `<b>${missing} field(s) are not on the migrated rows.</b> Some of those were interpreted rather than copied (a capabilities blob becomes role rows); the rest are fields the new platform does not have yet.`
    : 'Everything the migration read is present on the migrated rows.'}</p>
  <table><thead><tr><th>Meta key</th><th class="num">Rows</th><th>Status</th><th>Example values</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="muted">No meta was found in out/raw.</td></tr>'}</tbody></table>
  <ul class="legend">${Object.entries(META_MEANS).map(([k, v]) => `<li><span class="pill ${META_PILL[k]}">${esc(k)}</span> ${esc(v)}</li>`).join('')}</ul>
  <p class="muted small">Scanned ${formatCount(metaKeys.scanned)} source record(s). ACF <code>_field</code> companions are ignored on purpose — they hold field keys, not data.</p>
</section>`;
}

function renderNext(model) {
  const { json } = model;
  const blocked = json.issues.blocker > 0;
  const steps = [
    blocked
      ? ['Clear the blockers', 'Work through the Blockers list above. Each one names the record and the fix. Nothing has been applied anywhere yet.']
      : ['Read the reconciliation table', 'Confirm the revenue and order counts against WooCommerce → Reports for the same period. It should match to the cent.'],
    ['Answer the review queue', 'Open <code>out/review/*.csv</code>, fill the <code>DECISION</code> column, re-run. Your answers are permanent — they are re-applied on every future run.'],
    ['Take a database snapshot', '<code>pg_dump "$DATABASE_URL" &gt; pre-migration.sql</code>. An upsert overwrites; only a snapshot can undo an update.'],
    ['Apply the schema, then the data', '<code>psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f out/sql/apply.sql</code>. Safe to run twice.'],
    ['Import the GHL contacts LAST, with workflows paused', 'Follow <code>out/ghl/README.md</code> exactly. Minors are already excluded. Every contact is flagged <code>do_not_contact_until_golive</code>.'],
    ['Announce as a separate, deliberate step', 'Nothing in this pipeline has emailed or texted anybody. The announcement is its own decision, on its own day, to one team first.'],
  ];

  return `<section id="next">
  <h2>What to do next</h2>
  <ol class="steps">${steps.map(([t, d]) => `<li><b>${esc(t)}</b><div>${d}</div></li>`).join('')}</ol>
  <h3>Files this run produced</h3>
  <ul class="files">
    <li><code>out/gfn-migration-bundle.json</code> — the manifest: counts, checksums, provenance</li>
    <li><code>out/canonical/*.jsonl</code> — every migrated row, one per line</li>
    <li><code>out/sql/</code> — schema, upserts in FK order, <code>rollback.sql</code>, <code>\\copy</code> CSVs</li>
    <li><code>out/csv/</code> — the same data in spreadsheets</li>
    <li><code>out/ghl/</code> — GoHighLevel import (files only; nothing was transmitted)</li>
    <li><code>out/redirects.csv</code> + <code>out/redirects/</code> — old URLs → new URLs</li>
    <li><code>out/idmap.json</code> — the ledger that makes re-running safe${json.dryRun ? ' (this dry run wrote <code>out/idmap.dryrun.json</code> instead, so it cannot fool the real run)' : ''}</li>
    <li><code>out/issues.jsonl</code> · <code>out/report.json</code> — the machine-readable forms of this page</li>
  </ul>
</section>`;
}

function shortDate(iso) {
  if (!iso) return 'no date';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  return m ? `${m[2]}/${m[3]}/${m[1].slice(2)}` : String(iso).slice(0, 10);
}

/* ================================================================ assets */

const CSS = `
:root{--y:${BRAND.yellow};--ink:${BRAND.ink};--bg:#0b0b0c;--panel:#141416;--panel2:#1b1b1f;--line:#2a2a30;
  --txt:#f2f2f2;--muted:#9a9aa4;--ok:#3ddc84;--warn:#ffb020;--bad:#ff4d4d;--blue:#5aa9ff;
  --display:"Anton","Haettenschweiler","Arial Narrow",Impact,"Franklin Gothic Bold",sans-serif;
  --sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace}
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:6.5rem}
body{margin:0;background:var(--bg);color:var(--txt);font:16px/1.55 var(--sans);-webkit-font-smoothing:antialiased}
header{position:relative;padding:1.5rem 1.25rem 1rem;border-bottom:3px solid var(--y);background:linear-gradient(180deg,#111 0%,var(--bg) 100%)}
.wordmark{display:flex;align-items:baseline;gap:.6rem;flex-wrap:wrap}
.mark{font:400 2.6rem/1 var(--display);letter-spacing:.06em;text-transform:uppercase;color:var(--y)}
.sub{font:400 1rem/1 var(--display);letter-spacing:.22em;text-transform:uppercase;color:var(--muted)}
.chips{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.9rem}
.chip{display:inline-flex;gap:.45rem;align-items:center;background:var(--panel);border:1px solid var(--line);
  border-radius:999px;padding:.3rem .75rem;font-size:.82rem;color:var(--txt)}
.chip b{color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.08em;font-size:.68rem}
nav.tabs{position:sticky;top:0;z-index:20;display:flex;gap:.15rem;overflow-x:auto;background:rgba(11,11,12,.94);
  backdrop-filter:blur(8px);border-bottom:1px solid var(--line);padding:.4rem .75rem;scrollbar-width:thin}
nav.tabs a{flex:0 0 auto;color:var(--muted);text-decoration:none;padding:.45rem .7rem;border-radius:6px;
  font-size:.82rem;font-weight:600;white-space:nowrap}
nav.tabs a:hover,nav.tabs a:focus-visible{color:var(--ink);background:var(--y);outline:none}
main{max-width:1180px;margin:0 auto;padding:1.5rem 1rem 4rem}
section{margin:2.75rem 0;scroll-margin-top:5rem}
h1{font:400 clamp(1.8rem,4.5vw,2.9rem)/1.05 var(--display);letter-spacing:.02em;text-transform:uppercase;margin:.2rem 0 .5rem}
h2{font:400 clamp(1.35rem,3vw,2rem)/1.1 var(--display);letter-spacing:.03em;text-transform:uppercase;
  margin:0 0 .5rem;padding-bottom:.4rem;border-bottom:2px solid var(--line)}
h3{font:700 1rem/1.3 var(--sans);letter-spacing:.02em;margin:1.6rem 0 .5rem;color:var(--y)}
p{margin:.5rem 0}
.lede{color:#d2d2d8;max-width:78ch}
.muted{color:var(--muted)}
.small{font-size:.83rem}
.ok{color:var(--ok)}
code{font-family:var(--mono);font-size:.85em;background:#000;border:1px solid var(--line);border-radius:4px;padding:.05em .35em}
.verdict{border:1px solid var(--line);border-left:6px solid var(--y);background:var(--panel);border-radius:10px;padding:1.25rem}
.verdict.blocked{border-left-color:var(--bad)}
.verdict.check{border-left-color:var(--warn)}
.verdict.ready{border-left-color:var(--ok)}
.statgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.75rem;margin-top:1.1rem}
.stat,.card{background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:.8rem .9rem;display:flex;flex-direction:column;gap:.15rem}
.stat .n,.card .n{font:400 1.9rem/1 var(--display);color:var(--y);letter-spacing:.02em}
.stat .l,.card .l{font-size:.78rem;text-transform:uppercase;letter-spacing:.1em;color:#cfcfd6}
.stat .s,.card .s{font-size:.75rem;color:var(--muted)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:.75rem;margin:.9rem 0}
table{width:100%;border-collapse:collapse;margin:.8rem 0;font-size:.9rem;display:block;overflow-x:auto}
thead th{text-align:left;font-size:.7rem;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);
  border-bottom:1px solid var(--line);padding:.5rem .6rem;white-space:nowrap}
tbody td,tfoot th{padding:.55rem .6rem;border-bottom:1px solid #202026;vertical-align:top}
tfoot th{border-top:2px solid var(--line);border-bottom:none;color:var(--txt);font-size:.85rem;text-transform:none;letter-spacing:0}
tbody tr:hover{background:#17171b}
.num{text-align:right;font-family:var(--mono);white-space:nowrap}
.up{color:var(--warn)}.down{color:var(--bad)}
.create{color:var(--ok)}.update{color:var(--blue)}.conflict{color:var(--warn)}.orphan{color:var(--bad)}
.pill{display:inline-block;font:700 .66rem/1.6 var(--sans);letter-spacing:.1em;padding:0 .5rem;border-radius:999px;
  text-transform:uppercase;border:1px solid}
.pill.pass{color:var(--ok);border-color:#1e5c39;background:#0e2318}
.pill.fail{color:var(--bad);border-color:#5c1e1e;background:#230e0e}
.pill.warn{color:var(--warn);border-color:#5c451e;background:#231c0e}
.pill.note{color:var(--muted);border-color:var(--line);background:#141418}
tr.c-fail td{background:#1d1012}
tr.detailrow td{padding-top:0;border-bottom:1px solid #202026}
.records{margin:.3rem 0 .6rem;padding-left:1.1rem;font-size:.85rem;color:#cfcfd6}
.records li{margin:.15rem 0}
details{margin:.25rem 0}
summary{cursor:pointer;padding:.35rem .1rem;list-style:none;display:flex;gap:.5rem;align-items:baseline;flex-wrap:wrap}
summary::-webkit-details-marker{display:none}
summary::before{content:"▸";color:var(--y);font-size:.8em;transform:translateY(-1px)}
details[open]>summary::before{content:"▾"}
.tree{border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:.6rem .9rem}
.tree details{border-left:1px solid var(--line);margin-left:.35rem;padding-left:.75rem}
.tree>details{border-left:none;margin-left:0;padding-left:0}
.badge{font:700 .62rem/1.7 var(--sans);letter-spacing:.1em;text-transform:uppercase;padding:0 .45rem;border-radius:4px;
  background:#26262c;color:#c9c9d2;border:1px solid var(--line)}
.badge.org{background:var(--y);color:#000;border-color:var(--y)}
.badge.team{background:#23232a;color:var(--y)}
.badge.squad{background:#1a2a1f;color:var(--ok);border-color:#25452f}
.kind{font:700 .62rem/1.7 var(--sans);letter-spacing:.1em;text-transform:uppercase;padding:0 .45rem;border-radius:4px;border:1px solid}
.kind.season{color:var(--blue);border-color:#1e3c5c;background:#0e1823}
.kind.tournament{color:var(--y);border-color:#5c4d1e;background:#231f0e}
.event{margin:.3rem 0 .5rem .3rem;padding-left:.7rem;border-left:2px solid #26262c}
.eventhead{font-size:.85rem;color:#d8d8de;margin-bottom:.2rem}
ul.games{list-style:none;margin:.1rem 0;padding:0;font-size:.85rem}
ul.games li{padding:.12rem 0;color:#d0d0d8;display:flex;gap:.45rem;align-items:baseline;flex-wrap:wrap}
.date{font-family:var(--mono);color:var(--muted);font-size:.8rem}
.date i{color:var(--warn);font-style:normal}
.offgfn{color:var(--muted);border-bottom:1px dotted var(--muted)}
.round{font-size:.72rem;color:var(--y);border:1px solid #4a3f18;border-radius:4px;padding:0 .3rem}
.status{font-size:.68rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.status.published{color:var(--ok)}.status.cancelled{color:var(--bad)}.status.live{color:var(--y)}
.conf{font:700 .68rem/1.6 var(--mono);padding:0 .4rem;border-radius:4px;border:1px solid}
.conf.high{color:var(--ok);border-color:#1e5c39}.conf.mid{color:var(--warn);border-color:#5c451e}
.conf.low{color:var(--bad);border-color:#5c1e1e}
.opt{font-size:.85rem}
.guardbox{border:1px solid var(--line);border-left:4px solid var(--ok);background:var(--panel);border-radius:8px;padding:.75rem 1rem;margin:.8rem 0}
.guardbox.bad{border-left-color:var(--bad)}
.warnbox{border:1px solid #5c451e;background:#1c1710;border-radius:8px;padding:.7rem .9rem;color:#ffd9a0}
.filterbar{margin:.6rem 0}
#issuefilter{width:100%;max-width:420px;background:var(--panel2);border:1px solid var(--line);border-radius:6px;
  color:var(--txt);padding:.5rem .7rem;font:inherit;font-size:.9rem}
.issuegroup{border:1px solid var(--line);border-radius:8px;background:var(--panel);padding:.4rem .8rem;margin:.4rem 0}
.count{background:#26262c;border-radius:999px;padding:0 .5rem;font-size:.72rem;color:#d0d0d8}
ul.issues{list-style:none;margin:.2rem 0;padding:0}
li.issue{border-left:3px solid var(--line);padding:.45rem .7rem;margin:.35rem 0;background:#101014;border-radius:0 6px 6px 0}
li.issue.blocker{border-left-color:var(--bad)}
li.issue.warn{border-left-color:var(--warn)}
li.issue.info{border-left-color:#33333c}
li.issue .msg{font-size:.9rem}
li.issue .fix{font-size:.83rem;color:#bdbdc6;margin-top:.2rem}
li.issue .ref{font-size:.75rem;margin-top:.2rem}
li.issue[hidden]{display:none}
.steps{counter-reset:s;list-style:none;padding:0;margin:.6rem 0}
.steps li{counter-increment:s;position:relative;padding:.6rem 0 .6rem 2.6rem;border-bottom:1px solid #202026}
.steps li::before{content:counter(s);position:absolute;left:0;top:.55rem;width:1.8rem;height:1.8rem;border-radius:50%;
  background:var(--y);color:#000;font:400 1rem/1.8rem var(--display);text-align:center}
.steps li div{color:#c9c9d2;font-size:.9rem}
ul.files{font-size:.9rem;color:#c9c9d2}
ul.legend{list-style:none;padding:0;margin:.5rem 0;display:flex;flex-wrap:wrap;gap:.5rem 1.2rem;font-size:.8rem;color:var(--muted)}
ul.legend li{display:flex;gap:.4rem;align-items:center}
.treecontrols{display:flex;gap:.4rem;margin:.5rem 0}
.treecontrols button{background:var(--panel2);border:1px solid var(--line);color:var(--txt);border-radius:6px;
  padding:.35rem .7rem;font:inherit;font-size:.8rem;cursor:pointer}
.treecontrols button:hover{background:var(--y);color:#000;border-color:var(--y)}
footer{border-top:1px solid var(--line);padding:1.5rem 1rem 3rem;max-width:1180px;margin:0 auto;font-size:.85rem;color:var(--muted)}
@media print{body{background:#fff;color:#000}nav.tabs{display:none}details{open:true}}
@media (max-width:640px){.mark{font-size:2rem}main{padding:1rem .75rem 3rem}}
`;

const JS = `
document.addEventListener('click', e => {
  const b = e.target.closest('.treecontrols button');
  if (!b) return;
  const open = b.dataset.action === 'expand';
  document.querySelectorAll('.tree details').forEach(d => { d.open = open; });
});
const f = document.getElementById('issuefilter');
if (f) f.addEventListener('input', () => {
  const q = f.value.trim().toLowerCase();
  document.querySelectorAll('li.issue').forEach(li => {
    li.hidden = q && !(li.dataset.text || '').includes(q);
  });
  document.querySelectorAll('.issuegroup').forEach(g => {
    const any = [...g.querySelectorAll('li.issue')].some(li => !li.hidden);
    g.hidden = !any;
    if (q && any) g.open = true;
  });
});
`;
