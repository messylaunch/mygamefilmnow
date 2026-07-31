/* ============================================================
   intake.js — the screen.

   Five panes: paste → columns → review → pricing → create. State lives in one
   object; every pane is a pure render of it. No framework, no build step, same
   pattern as the rest of sites/.

   The two behaviours borrowed from the store are borrowed literally:
     GFN.combo      the search-as-you-type picker from the admin Schedule Grid
     GFX.shieldGroup the auto-generated team shield
   Both come from sites/app/assets/app.js, loaded as a classic script.
   ============================================================ */

import { parseSchedule, COLUMN_ROLES, ROLE_LABELS } from './parse.js';
import {
  buildCatalog, SAMPLE_TEAMS, newTeamRecord, findNearDuplicate, snapshotIds, newEntityRows,
} from './catalog.js';
import {
  matchRows, auditRows, detectEvent, summarize, ambiguityGroups, bulkApply, rowState, STATES,
} from './match.js';
import { planImport, priceToCents, DEFAULT_RULES } from './products.js';
import { buildExportSet, toCanonicalBundle } from './export.js';
import { makeCtx, formatCents, cleanField, canonicalLabel, parseAgeGroup, initials, slugify } from './gfn.js';

/* ------------------------------------------------------------------ state */

const S = {
  ctx: makeCtx(),
  records: SAMPLE_TEAMS.map(t => ({ ...t, squads: t.squads.map(s => ({ ...s })) })),
  catalog: null,
  baselineIds: null,
  text: '',
  parsed: null,
  matches: [],
  warnings: [],
  event: null,
  plan: null,
  files: [],
  rolesOverride: null,
  pending: null,             // the cell that opened the new-team modal
  divisions: [],
  overrides: {},
};

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function rebuildCatalog() {
  S.catalog = buildCatalog(S.records, S.ctx);
  if (!S.baselineIds) S.baselineIds = snapshotIds(S.catalog);
}
rebuildCatalog();

/* ------------------------------------------------------------------ panes */

const PANES = ['paste', 'map', 'review', 'rules', 'create'];

function go(pane) {
  for (const p of PANES) {
    $(`pane-${p}`).hidden = p !== pane;
    const tab = $(`tab-${p}`);
    tab.setAttribute('aria-current', String(p === pane));
    tab.classList.toggle('done', PANES.indexOf(p) < PANES.indexOf(pane));
  }
  if (pane === 'review') renderReview();
  if (pane === 'rules') renderOverrides();
  if (pane === 'create') { rebuildPlan(); renderCreate(); }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function enable(...panes) {
  for (const p of panes) $(`tab-${p}`).disabled = false;
}

/* ------------------------------------------------------------------ 1 paste */

const drop = $('drop');
['dragenter', 'dragover'].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.add('hot'); }));
['dragleave', 'drop'].forEach(e => drop.addEventListener(e, () => drop.classList.remove('hot')));
drop.addEventListener('drop', async ev => {
  ev.preventDefault();
  const file = ev.dataTransfer?.files?.[0];
  if (!file) return;
  $('paste').value = await file.text();
});

async function sample(name) {
  try {
    const res = await fetch(`samples/${name}`);
    if (!res.ok) throw new Error(res.status);
    $('paste').value = await res.text();
    read();
  } catch {
    alert(`Could not load samples/${name}.\n\nOpen this page through the local server so the browser can read files:\n\n  node tools/schedule-import/serve.mjs`);
  }
}

function clear() {
  $('paste').value = '';
  S.parsed = null;
  for (const p of PANES.slice(1)) $(`tab-${p}`).disabled = true;
  go('paste');
}

function read() {
  const text = $('paste').value;
  if (!text.trim()) { alert('Paste a schedule first.'); return; }
  S.text = text;
  S.rolesOverride = null;
  S.parsed = parseSchedule(text, { seasonStartYear: seasonYearInput() });
  $('seasonYear').value = seasonYearInput() ?? guessYear();
  renderMapping();
  enable('map', 'review', 'rules', 'create');
  go('map');
}

function guessYear() {
  const y = S.parsed?.rows.find(r => r.dateIso)?.dateIso?.slice(0, 4);
  return y ? Number(y) : new Date().getFullYear();
}
function seasonYearInput() {
  const v = Number($('seasonYear').value);
  return Number.isFinite(v) && v > 2000 ? v : undefined;
}

/* ------------------------------------------------------------------ 2 columns */

function renderMapping() {
  const p = S.parsed;
  const fmt = {
    csv: 'comma-separated', tsv: 'tab-separated (an Excel / Sheets paste)', ssv: 'semicolon-separated',
    psv: 'pipe-separated', markdown: 'a markdown table', fixed: 'fixed-width text (a PDF copy-paste)',
    freeform: 'plain lines, one game each',
  }[p.stats.format] || p.stats.format;

  const skipped = Object.entries(p.stats.skipped).filter(([, n]) => n).map(([k, n]) => `${n} ${{
    blank: 'blank line(s)', noise: 'page header / footnote line(s)',
    repeatHeader: 'repeated header row(s)', section: 'date or section heading(s)',
  }[k] || k}`);

  $('mapSummary').innerHTML = `
    <div class="callout"><b>Read as ${esc(fmt)}.</b>
      ${p.stats.gameRows} game row${p.stats.gameRows === 1 ? '' : 's'} found${skipped.length ? `, plus ${esc(skipped.join(', '))} skipped` : ''}.
      ${p.stats.headerRow >= 0
    ? `Header found on line ${p.sheet.rows[p.stats.headerRow].line}.`
    : 'No header row — the columns below were worked out from the values, so check them.'}
    </div>
    ${p.notes.map(n => `<div class="callout${n.level === 'warn' ? ' bad' : ''}">${esc(n.message)}</div>`).join('')}`;

  const sampleRows = p.sheet.rows.filter((r, i) => i > p.stats.headerRow && r.cells.some(c => c.trim())).slice(0, 4);
  $('mapBody').innerHTML = p.roles.map((role, i) => `
    <tr>
      <td class="linecol">${i + 1}${p.header?.cells?.[i] ? `<br><b style="color:var(--ink)">${esc(p.header.cells[i])}</b>` : ''}</td>
      <td><select data-col="${i}">${COLUMN_ROLES.map(r => `<option value="${r}"${r === role ? ' selected' : ''}>${esc(ROLE_LABELS[r])}</option>`).join('')}</select></td>
      <td class="map-sample">${sampleRows.map(r => esc(r.cells[i] || '·')).join(' <span style="opacity:.4">|</span> ') || '·'}</td>
    </tr>`).join('');

  $('mapBody').querySelectorAll('select').forEach(sel => {
    sel.onchange = () => {
      S.rolesOverride = [...$('mapBody').querySelectorAll('select')].map(s => s.value);
    };
  });
}

function applyMapping() {
  S.parsed = parseSchedule(S.text, {
    seasonStartYear: seasonYearInput(),
    roles: S.rolesOverride || undefined,
    headerRow: S.rolesOverride ? S.parsed.stats.headerRow : undefined,
  });
  rematch();
  go('review');
}

/* ------------------------------------------------------------------ 3 review */

function rematch() {
  S.matches = matchRows(S.parsed.rows, S.catalog, S.ctx, {});
  S.warnings = auditRows(S.parsed.rows, S.matches, [], { timezone: S.parsed.timezone });
  S.event = detectEvent(S.parsed.rows, { titles: S.parsed.titleCandidates, timezone: S.parsed.timezone });
  S.divisions = [...new Set(S.parsed.rows.map(r => canonicalLabel(parseAgeGroup(r.division)) || r.division).filter(Boolean))];
}

function renderReview() {
  if (!S.matches.length) rematch();
  const sum = summarize(S.parsed.rows, S.matches, S.warnings);
  $('tally').innerHTML = `
    <div class="t"><b>${sum.rows}</b><small>rows read</small></div>
    <div class="t ok"><b>${sum.ready}</b><small>ready</small></div>
    <div class="t warn"><b>${sum.check}</b><small>to check</small></div>
    <div class="t bad"><b>${sum.blocked}</b><small>need a decision</small></div>
    <div class="t"><b>${sum.warnings}</b><small>warnings</small></div>`;

  const ev = S.event;
  $('eventBox').innerHTML = `
    <div class="panel" style="margin-bottom:1rem">
      <div class="panel-head"><h3>${ev.kind === 'tournament' ? '🏆 Tournament' : '📅 Season'}</h3>
        <small style="color:var(--muted)">${ev.ambiguous ? 'Could be either — confirm' : `confidence ${Math.round(ev.confidence * 100)}%`}</small></div>
      <div class="panel-body">
        <div class="field-row">
          <div class="field" style="margin:0"><label>Event name</label>
            <input id="ev-name" value="${esc(ev.name)}" oninput="INTAKE.setEvent('name', this.value)"></div>
          <div class="field" style="margin:0"><label>Type</label>
            <select id="ev-kind" onchange="INTAKE.setEvent('kind', this.value)">
              <option value="season"${ev.kind === 'season' ? ' selected' : ''}>Season</option>
              <option value="tournament"${ev.kind === 'tournament' ? ' selected' : ''}>Tournament</option>
            </select></div>
        </div>
        <div class="hint" style="font-size:.78rem;color:var(--muted);margin-top:.5rem">
          ${esc(ev.explain || '')}${ev.rounds.length ? ` · rounds: ${ev.rounds.map(r => esc(r.label)).join(', ')}` : ''}
        </div>
      </div>
    </div>`;

  renderBulk();
  renderGrid();
}

function setEvent(field, value) {
  S.event = { ...S.event, [field]: value };
  if (field === 'kind') renderReview();
}

function renderBulk() {
  const groups = ambiguityGroups(S.parsed.rows, S.matches);
  if (!groups.length) {
    $('bulkBox').innerHTML = '<div class="callout"><b>Every team matched.</b> Nothing to decide — check the grid and move on.</div>';
    return;
  }
  $('bulkBox').innerHTML = `
    <div class="bulk">
      <div class="bulk-head"><h3>Answer once, fix every row</h3>
        <span class="pill-c pill-dim">${groups.length} name${groups.length === 1 ? '' : 's'}</span></div>
      ${groups.map((g, gi) => `
        <div class="bulk-item">
          <div class="bulk-q">
            <span class="pill-c ${STATES[g.state].pill === 'ok' ? 'pill-ok' : STATES[g.state].pill === 'warn' ? 'pill-warn' : 'pill-bad'}">${esc(STATES[g.state].label)}</span>
            <b>“${esc(g.query)}”</b>
            <span style="color:var(--muted);font-size:.8rem">on ${g.count} row${g.count === 1 ? '' : 's'}</span>
          </div>
          <div class="bulk-why">${g.reasons.map(esc).join(' ')}</div>
          <div class="bulk-opts">
            ${g.options.map((o, oi) => `
              <button class="opt-btn" data-g="${gi}" data-o="${oi}">
                <span class="sc">${o.score.toFixed(2)}</span>
                <span><b>${esc(o.label)}</b><small>${esc(o.sub || '')}</small></span>
                ${o.level && o.level !== 'unknown' && o.level !== 'youth_age' ? `<span class="lvl">${esc(o.level.replace(/_/g, ' '))}</span>` : ''}
              </button>`).join('')}
            <button class="opt-btn new" data-g="${gi}" data-new="1">＋ Create “${esc(g.query)}”</button>
          </div>
        </div>`).join('')}
    </div>`;

  $('bulkBox').querySelectorAll('.opt-btn').forEach(btn => {
    btn.onclick = () => {
      const g = groups[Number(btn.dataset.g)];
      if (btn.dataset.new) { openNewTeam(g.query, { bulk: g.query }); return; }
      bulkApply(S.parsed.rows, S.matches, g.query, g.options[Number(btn.dataset.o)]);
      S.warnings = auditRows(S.parsed.rows, S.matches, [], { timezone: S.parsed.timezone });
      renderReview();
    };
  });
}

function pill(state) {
  const cls = { confident: 'pill-ok', check: 'pill-warn', decide: 'pill-bad', new: 'pill-bad', text: 'pill-dim' }[state];
  return `<span class="pill-c ${cls}">${esc(STATES[state].label)}</span>`;
}

function matchCell(rowIdx, side) {
  const m = S.matches[rowIdx];
  const res = m[side];
  const raw = side === 'home' ? S.parsed.rows[rowIdx].homeText : S.parsed.rows[rowIdx].awayText;
  const value = res.pick ? res.pick.label : (raw || '');
  return `<td class="cell-match">
    <div class="mcell">
      <div class="top">${pill(res.state)}${res.confidence ? `<span class="src">${res.confidence.toFixed(2)}</span>` : ''}</div>
      <input type="text" class="mfix" data-row="${rowIdx}" data-side="${side}" value="${esc(value)}" placeholder="Type to search…">
      <div class="src">from “${esc(raw || '—')}”</div>
      ${res.reasons.length ? `<div class="why${res.state === 'decide' || res.state === 'new' ? ' bad' : ''}">${res.reasons.map(esc).join(' ')}</div>` : ''}
    </div></td>`;
}

function renderGrid() {
  const q = ($('gridFilter')?.value || '').toLowerCase();
  const scope = $('gridScope')?.value || 'all';
  const body = [];

  S.parsed.rows.forEach((r, i) => {
    const st = rowState(S.matches[i]);
    const flags = [...r.flags, ...S.warnings[i].map(w => ({ level: w.level, message: w.message }))];
    if (scope === 'bad' && !(st === 'decide' || st === 'new')) return;
    if (scope === 'warn' && st !== 'check') return;
    if (scope === 'flagged' && !flags.length) return;
    if (q && !`${r.raw} ${r.homeText} ${r.awayText} ${r.venue}`.toLowerCase().includes(q)) return;

    const cls = st === 'confident' ? 'st-ok' : st === 'check' || st === 'text' ? 'st-warn' : 'st-bad';
    body.push(`<tr class="${cls}${r.isPlayable ? '' : ' dropped'}">
      <td class="linecol">${r.line}</td>
      <td>${r.dateKey ? esc(r.dateKey) : `<span style="color:var(--red)">no date</span>`}</td>
      <td>${r.hasTime ? esc(clock(r.dateIso)) : `<span style="color:var(--red)">no time</span>`}</td>
      ${matchCell(i, 'home')}
      ${matchCell(i, 'away')}
      <td>${esc(r.venue || '—')}</td>
      <td>${esc(r.round || '—')}</td>
      <td class="rowflags">${flags.map(f => `<span class="${f.level === 'warn' ? 'w' : f.level === 'bad' ? 'b' : ''}">${esc(f.message)}</span>`).join('') || '—'}
        ${r.status !== 'scheduled' ? `<span class="pill-c pill-dim">${esc(r.status)}</span>` : ''}</td>
      <td><div class="row-actions"><button class="icon-btn danger" title="Drop this row" data-drop="${i}">🗑</button></div></td>
    </tr>`);
  });

  $('reviewBody').innerHTML = body.join('') || '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:1.4rem">Nothing matches that filter.</td></tr>';
  wireGrid();
}

function clock(iso) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: S.parsed.timezone, hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(iso));
}

/** The store's combobox, on every match cell. Same interaction as admin.html. */
function wireGrid() {
  const divisions = ['ALL', ...S.catalog.squads.map(s => s.divisionLabel)
    .filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 8)];

  $('reviewBody').querySelectorAll('.mfix').forEach(input => {
    const rowIdx = Number(input.dataset.row);
    const side = input.dataset.side;
    window.GFN.combo(input, () => S.catalog.squads.map(s => ({
      id: s.id,
      label: s.displayName,
      sub: [s.league, s.city].filter(Boolean).join(' · '),
      division: s.divisionLabel,
      logoTeam: { abbr: s.team.abbr, c1: s.team.color_primary || '#ffd200', c2: s.team.color_secondary || '#0a0a0c', name: s.team.name },
    })), {
      divisions,
      allowCreate: true,
      onPick: o => pickSquad(rowIdx, side, o.id),
      onCreate: name => openNewTeam(name, { rowIdx, side }),
    });
  });

  $('reviewBody').querySelectorAll('[data-drop]').forEach(btn => {
    btn.onclick = () => {
      const i = Number(btn.dataset.drop);
      S.parsed.rows[i].isPlayable = false;
      S.parsed.rows[i].status = 'cancelled';
      renderReview();
    };
  });
}

function pickSquad(rowIdx, side, squadId) {
  const squad = S.catalog.squadById.get(squadId);
  if (!squad) return;
  S.matches[rowIdx][side] = {
    ...S.matches[rowIdx][side],
    state: 'confident', confidence: 1, needsSquad: false, decidedBy: 'human',
    pick: {
      teamId: squad.teamId, squadId: squad.id, team: squad.team, squad,
      label: squad.displayName, sub: [squad.league, squad.city].filter(Boolean).join(' · '),
      division: squad.divisionLabel, level: squad.level, score: 1, blocked: false, why: [],
    },
    reasons: ['Set by hand.'],
  };
  S.warnings = auditRows(S.parsed.rows, S.matches, [], { timezone: S.parsed.timezone });
  renderReview();
}

/* ------------------------------------------------------------------ new team */

function openNewTeam(name, target) {
  S.pending = target;
  $('nt-name').value = cleanField(name).replace(/\s*\b(\d{1,2}\s*-?u|u\s*-?\d{1,2}|varsity|jv|majors|minors|coach\s*pitch)\b\s*$/i, '').trim() || cleanField(name);
  $('nt-div').value = canonicalLabel(parseAgeGroup(name)) || '';
  $('nt-city').value = '';
  $('nt-league').value = '';
  $('nt-venue').value = '';
  $('nt-program').value = '';
  $('nt-dupe').innerHTML = '';
  paintShield();
  ['nt-name', 'nt-c1', 'nt-c2'].forEach(id => { $(id).oninput = paintShield; });
  $('newTeamModal').classList.add('open');
}

function paintShield() {
  const abbr = (initials($('nt-name').value, 3) || 'GFN').toUpperCase();
  $('ntShield').innerHTML = `<svg viewBox="0 0 100 100" role="img" aria-label="new team shield">${
    window.GFX.shieldGroup(abbr, $('nt-c1').value, $('nt-c2').value, 'nt')}</svg>`;
  const dupe = findNearDuplicate($('nt-name').value, S.catalog);
  $('nt-dupe').innerHTML = dupe
    ? `<div class="callout bad"><b>${esc(dupe.name)}</b> already exists (${esc(dupe.city || '')}${dupe.league ? ` · ${esc(dupe.league)}` : ''}). Creating a second one splits its games and its film. Add a squad to the existing team instead unless this really is a different program.</div>`
    : '';
}

function closeNewTeam() { $('newTeamModal').classList.remove('open'); S.pending = null; }

function saveNewTeam() {
  const name = cleanField($('nt-name').value);
  if (!name) { alert('The team needs a name.'); return; }
  const division = cleanField($('nt-div').value) || '12U';
  const rec = newTeamRecord({
    name,
    city: $('nt-city').value,
    state: ($('nt-state').value || 'FL').toUpperCase().slice(0, 2),
    league: cleanField($('nt-league').value) || null,
    programType: $('nt-program').value || null,
    division,
    season: seasonYearInput() ?? guessYear(),
    venue: cleanField($('nt-venue').value) || null,
    colorPrimary: $('nt-c1').value,
    colorSecondary: $('nt-c2').value,
  });
  S.records = [...S.records, rec];
  rebuildCatalog();

  const target = S.pending;
  closeNewTeam();
  rematchKeepingDecisions();

  const squad = S.catalog.squads.find(s => s.teamName === name && s.divisionLabel === (canonicalLabel(parseAgeGroup(division)) || division));
  if (squad && target) {
    if (target.bulk !== undefined) {
      bulkApply(S.parsed.rows, S.matches, target.bulk, {
        teamId: squad.teamId, squadId: squad.id, team: squad.team, squad,
        label: squad.displayName, sub: [squad.league, squad.city].filter(Boolean).join(' · '),
        division: squad.divisionLabel, level: squad.level, score: 1, blocked: false, why: [],
      });
    } else if (target.rowIdx !== undefined) {
      pickSquad(target.rowIdx, target.side, squad.id);
      return;
    }
  }
  renderReview();
}

/** Re-run matching but keep anything a human already decided. */
function rematchKeepingDecisions() {
  const kept = S.matches.map(m => ({
    home: m.home?.decidedBy === 'human' ? m.home : null,
    away: m.away?.decidedBy === 'human' ? m.away : null,
  }));
  rematch();
  S.matches.forEach((m, i) => {
    if (kept[i]?.home) m.home = kept[i].home;
    if (kept[i]?.away) m.away = kept[i].away;
  });
  S.warnings = auditRows(S.parsed.rows, S.matches, [], { timezone: S.parsed.timezone });
}

/* ------------------------------------------------------------------ 4 rules */

$('r-bundle-mode').onchange = () => {
  const fixed = $('r-bundle-mode').value === 'fixed';
  $('wrap-bundle-p').hidden = !fixed;
  $('wrap-bundle-pct').hidden = fixed;
};

function renderOverrides() {
  const divs = S.divisions.length ? S.divisions
    : [...new Set(S.catalog.squads.map(s => s.divisionLabel))].slice(0, 6);
  $('ovrBody').innerHTML = divs.map(d => `
    <div class="ovr-row">
      <div style="font-weight:700;font-size:.85rem">${esc(d)}</div>
      <input data-ovr="${esc(d)}" data-k="streamCents" placeholder="—" inputmode="decimal">
      <input data-ovr="${esc(d)}" data-k="recordingCents" placeholder="—" inputmode="decimal">
      <input data-ovr="${esc(d)}" data-k="bundleCents" placeholder="—" inputmode="decimal">
      <span style="color:var(--muted);font-size:.72rem">${esc(parseAgeGroup(d).key || '')}</span>
    </div>`).join('') || '<div style="color:var(--muted);font-size:.85rem">No divisions on this schedule.</div>';
}

function readRules() {
  const money = id => priceToCents($(id).value);
  const overrides = {};
  document.querySelectorAll('[data-ovr]').forEach(inp => {
    const v = priceToCents(inp.value);
    if (v === null) return;
    const key = parseAgeGroup(inp.dataset.ovr).key || slugify(inp.dataset.ovr);
    overrides[key] = { ...(overrides[key] || {}), [inp.dataset.k]: v };
  });
  return {
    currency: 'USD',
    timezone: S.parsed.timezone,
    stream: { enabled: $('r-stream').checked, priceCents: money('r-stream-p') ?? DEFAULT_RULES.stream.priceCents },
    recording: { enabled: $('r-rec').checked, priceCents: money('r-rec-p') ?? DEFAULT_RULES.recording.priceCents },
    bundle: {
      enabled: $('r-bundle').checked,
      mode: $('r-bundle-mode').value,
      discountPct: Number($('r-bundle-pct').value) || 0,
      priceCents: $('r-bundle-mode').value === 'fixed' ? money('r-bundle-p') : null,
      round: 'x99',
    },
    window: { leadMinutes: Number($('r-lead').value) || 0, trailMinutes: Number($('r-trail').value) || 150, postEndMinutes: 15 },
    teamPass: { enabled: $('r-teampass').checked, priceCents: money('r-teampass-p') ?? DEFAULT_RULES.teamPass.priceCents },
    tournamentPass: { enabled: $('r-tournpass').checked, priceCents: money('r-tournpass-p') ?? DEFAULT_RULES.tournamentPass.priceCents },
    divisionOverrides: overrides,
    crew: { callMinutesBefore: Number($('r-call').value) || 45, cameras: Number($('r-cams').value) || 2 },
  };
}

/* ------------------------------------------------------------------ 5 create */

function rebuildPlan() {
  S.plan = planImport(S.parsed.rows, S.matches, S.event, S.catalog, readRules(), {
    sourceSystem: /csv|tsv|ssv|psv/.test(S.parsed.stats.format) ? 'csv' : 'manual',
  });
  const created = newEntityRows(S.catalog, S.baselineIds);
  S.files = buildExportSet(S.plan, S.parsed.rows, S.catalog, {
    catalog: S.catalog,
    timezone: S.parsed.timezone,
    sourceSystem: /csv|tsv/.test(S.parsed.stats.format) ? 'csv' : 'manual',
    ...created,
    newTeams: created.teams,
    newSquads: created.squads,
    organizations: created.organizations,
  });
  S.created = created;
}

function renderCreate() {
  const plan = S.plan;
  const c = S.created;
  const money = n => formatCents(n, plan.rules.currency);

  $('planPreview').innerHTML = `
    <h3 style="font-size:1rem">${esc(plan.event.name)} <span class="pill-c pill-dim">${esc(plan.event.kind)}</span></h3>
    <ul>
      <li><b>${plan.summary.games}</b> games${plan.summary.streams ? ` · ${plan.summary.streams} with a live-stream window` : ''}</li>
      <li><b>${plan.summary.squads}</b> squads take part${c.teams.length ? ` · ${c.teams.length} brand-new team(s)` : ''}${c.squads.length ? ` · ${c.squads.length} new squad(s)` : ''}</li>
      ${Object.entries(plan.summary.byKind).map(([k, n]) => `<li><b>${n}</b> ${esc(k.replace(/_/g, ' '))} products</li>`).join('')}
      ${plan.entities.event_rounds.length ? `<li><b>${plan.entities.event_rounds.length}</b> rounds (${plan.entities.event_rounds.map(r => esc(r.label)).join(', ')})</li>` : ''}
      <li><b>${money(plan.summary.grossIfSoldOnce)}</b> if every product sold exactly once</li>
    </ul>
    <div class="callout" style="margin-bottom:0">Stream windows open ${plan.rules.window.leadMinutes} min before start and close ${plan.rules.window.trailMinutes} min after.
      Recordings are created <b>inactive</b> — they go on sale when an editor marks the film delivered.</div>`;

  $('planBlocked').innerHTML = plan.blocked.length ? `
    <div class="callout${plan.blocked.some(b => !b.soft) ? ' bad' : ''}" style="margin-top:1rem">
      <b>${plan.blocked.length} row(s) will not be created.</b>
      <ul style="margin:.4rem 0 0 1rem;list-style:disc">
        ${plan.blocked.map(b => `<li>Line ${S.parsed.rows[b.rowIndex]?.line ?? b.rowIndex + 1}: ${esc(b.reason)}</li>`).join('')}
      </ul>
    </div>` : '';

  $('prodBody').innerHTML = plan.entities.products.map(p => `
    <tr>
      <td style="white-space:normal">${esc(p.name)}${p._note ? `<br><small style="color:var(--muted)">${esc(p._note)}</small>` : ''}</td>
      <td><span class="pill-c pill-dim">${esc(p.kind.replace(/_/g, ' '))}</span></td>
      <td>${esc(money(p.price_cents))}</td>
      <td>${p.active ? '<span class="pill-c pill-ok">now</span>' : '<span class="pill-c pill-warn">on delivery</span>'}</td>
      <td class="linecol">${esc(p.on_sale_until || '—')}</td>
    </tr>`).join('');

  $('dlRow').innerHTML = S.files.map((f, i) => {
    const ico = f.name.endsWith('.json') ? '🧾' : f.name.endsWith('.ics') ? '📆' : f.name.includes('crew') ? '🎥' : '📊';
    const what = f.name.endsWith('.json') ? 'canonical bundle'
      : f.name.endsWith('.ics') ? 'squad calendar'
        : f.name.includes('crew') ? 'who films what' : 'spreadsheet';
    return `<button class="dl-btn" data-f="${i}"><span class="ico">${ico}</span><span>${esc(shortName(f.name))}<small>${what}</small></span></button>`;
  }).join('');
  $('dlRow').querySelectorAll('[data-f]').forEach(b => { b.onclick = () => download(S.files[Number(b.dataset.f)]); });

  const bundle = toCanonicalBundle(S.plan, {
    catalog: S.catalog, timezone: S.parsed.timezone,
    newTeams: S.created.teams, newSquads: S.created.squads, organizations: S.created.organizations,
  });
  $('jsonPreview').textContent = JSON.stringify(bundle, null, 2);
}

function shortName(name) { return name.replace(/^.*?-\d{4}-\d{2}-\d{2}[-.]?/, '') || name; }

function download(file) {
  const url = URL.createObjectURL(new Blob([file.body], { type: `${file.type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url; a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function downloadAll() { S.files.forEach((f, i) => setTimeout(() => download(f), i * 180)); }

/* ------------------------------------------------------------------ export */

window.INTAKE = {
  go, read, clear, sample, applyMapping, renderGrid, setEvent,
  openNewTeam, closeNewTeam, saveNewTeam, downloadAll, download,
  get state() { return S; },
};

// `?sample=04` deep-links a sample, so a walkthrough video has a stable URL.
const qs = new URLSearchParams(location.search).get('sample');
if (qs) {
  const map = {
    '01': '01-clean-season.csv', '02': '02-coach-email.txt', '03': '03-pdf-copy-drift.txt',
    '04': '04-tournament-pool-play.txt', '05': '05-same-city-collision.csv', '06': '06-excel-paste.tsv',
  };
  sample(map[qs] || qs);
}
