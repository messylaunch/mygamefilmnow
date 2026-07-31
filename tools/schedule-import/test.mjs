#!/usr/bin/env node
/* ============================================================
   test.mjs — the `__test` mode.

     node tools/schedule-import/test.mjs            # all samples, summary
     node tools/schedule-import/test.mjs --verbose  # every parsed row
     node tools/schedule-import/test.mjs 04         # one sample

   It runs the REAL pipeline — parse → match → audit → plan → export — over
   every file in samples/, checks the result against samples/expectations.json,
   and prints what worked and what did not. Failures are printed, not hidden;
   an importer that lies about its own accuracy is worse than no importer.

   Zero dependencies. Node 20+ built-ins only.
   ============================================================ */

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { parseSchedule, parseTimeRange, parseFreeformLine } from './assets/parse.js';
import { buildCatalog, SAMPLE_TEAMS } from './assets/catalog.js';
import { matchRows, auditRows, detectEvent, summarize, rowState, ambiguityGroups } from './assets/match.js';
import { planImport } from './assets/products.js';
import { buildExportSet } from './assets/export.js';
import { makeCtx } from './assets/gfn.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLES = path.join(HERE, 'samples');

const C = process.stdout.isTTY
  ? { g: s => `\x1b[32m${s}\x1b[0m`, y: s => `\x1b[33m${s}\x1b[0m`, r: s => `\x1b[31m${s}\x1b[0m`, d: s => `\x1b[2m${s}\x1b[0m`, b: s => `\x1b[1m${s}\x1b[0m` }
  : { g: s => s, y: s => s, r: s => s, d: s => s, b: s => s };

const args = process.argv.slice(2);
const verbose = args.includes('--verbose') || args.includes('-v');
const filter = args.find(a => !a.startsWith('-'));

const expectations = JSON.parse(readFileSync(path.join(SAMPLES, 'expectations.json'), 'utf8'));

let failures = 0;
let checks = 0;

function check(label, actual, expected, tolerance = 0) {
  checks++;
  const ok = typeof expected === 'number' && tolerance
    ? Math.abs(actual - expected) <= tolerance
    : actual === expected;
  if (!ok) {
    failures++;
    console.log(`    ${C.r('FAIL')} ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  } else if (verbose) {
    console.log(`    ${C.g('ok')}   ${label} = ${JSON.stringify(actual)}`);
  }
  return ok;
}

/* ------------------------------------------------------------------ unit */

function unitTests() {
  console.log(C.b('\n── parser units ────────────────────────────────────────────'));

  const t1 = parseTimeRange('10:00am-11:30am');
  check('time range start', `${t1.start.h}:${t1.start.mi}`, '10:0');
  check('time range end', `${t1.end.h}:${t1.end.mi}`, '11:30');

  const t2 = parseTimeRange('10:00 – 12:30 PM');
  check('borrowed meridiem start', t2.start.h, 10);
  check('borrowed meridiem end', t2.end.h, 12);

  const t3 = parseTimeRange('1:00');
  check('bare 1:00 reads as PM', t3.start.h, 13);
  check('bare 1:00 flagged', t3.assumedMeridiem, true);

  const t4 = parseTimeRange('18:00');
  check('24h clock', t4.start.h, 18);

  const f = parseFreeformLine('Sat 9/13 10:00am Eagles vs Storm @ Bryant Field 2');
  check('freeform home', f.home, 'Eagles');
  check('freeform away', f.away, 'Storm');
  check('freeform venue', f.venue, 'Bryant Field 2');
  check('freeform date', f.dateText, 'Sat 9/13');

  const f2 = parseFreeformLine('Sun 9/14 2:00pm Eagles 12U @ Winter Haven Storm 12U');
  check('@ makes the left team away', f2.away, 'Eagles 12U');
  check('@ makes the right team home', f2.home, 'Winter Haven Storm 12U');

  const md = parseSchedule([
    '| Date | Time | Home | Away | Field |',
    '|------|------|------|------|-------|',
    '| 9/12/2026 | 10:00 AM | Lakeland Eagles 12U | Winter Haven Storm 12U | Bryant Stadium Field 2 |',
    '| 9/19/2026 | 1:00 PM | Auburndale Rams 10U | Lake Wales Hornets 10U | Auburndale City Park |',
  ].join('\n'));
  check('markdown detected', md.stats.format, 'markdown');
  check('markdown rows', md.stats.gameRows, 2);
  check('markdown home', md.rows[0].homeText, 'Lakeland Eagles 12U');

  const iso = parseSchedule('Date,Time,Home,Away\n2026-09-11,7:00 PM,Lakeland Eagles 12U,Winter Haven Storm 12U\n');
  check('ISO date year', iso.rows[0].dateIso?.slice(0, 10), '2026-09-11');

  console.log(`  ${failures ? C.r(`${failures} failing`) : C.g('all unit checks pass')} (${checks} checks)`);
}

/* ------------------------------------------------------------------ samples */

function runSample(file) {
  const text = readFileSync(path.join(SAMPLES, file), 'utf8');
  const exp = expectations.samples[file] || {};
  const ctx = makeCtx();
  const catalog = buildCatalog(SAMPLE_TEAMS, ctx);

  const parsed = parseSchedule(text, { timezone: 'America/New_York', seasonStartYear: exp.seasonStartYear });
  const matches = matchRows(parsed.rows, catalog, ctx, { league: exp.league || null });
  const warnings = auditRows(parsed.rows, matches, [], { timezone: parsed.timezone });
  // No name is fed in on purpose — the event's name has to come out of the
  // paste, or the "is this a tournament?" check would be testing the fixture.
  const event = detectEvent(parsed.rows, { titles: parsed.titleCandidates, timezone: parsed.timezone });
  const plan = planImport(parsed.rows, matches, event, catalog, exp.rules || {}, {
    sourceSystem: /csv|tsv/.test(parsed.stats.format) ? 'csv' : 'manual',
  });
  const summary = summarize(parsed.rows, matches, warnings);
  const files = buildExportSet(plan, parsed.rows, catalog, { catalog, timezone: parsed.timezone });

  console.log(C.b(`\n── ${file} ${'─'.repeat(Math.max(0, 46 - file.length))}`));
  console.log(`  format        ${parsed.stats.format}${parsed.stats.delimiter ? ` (${JSON.stringify(parsed.stats.delimiter)})` : ''} · ${parsed.stats.columnCount} cols · header ${parsed.stats.headerRow >= 0 ? `line ${parsed.rows.length ? parsed.sheet.rows[parsed.stats.headerRow].line : '?'}` : 'none'} · roles from ${parsed.roleSource}`);
  console.log(`  columns       ${parsed.roles.map((r, i) => `${i}:${r}`).filter(s => !s.endsWith('ignore')).join('  ')}`);
  console.log(`  rows          ${parsed.stats.gameRows} game rows (${parsed.stats.playable} playable) · ${parsed.stats.withDate} dated · ${parsed.stats.withTime} timed`);
  console.log(`  skipped       ${Object.entries(parsed.stats.skipped).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  console.log(`  matching      ${C.g(`${summary.ready} ready`)} · ${C.y(`${summary.check} check`)} · ${C.r(`${summary.blocked} need a decision`)}`);
  console.log(`  event         ${event.kind} "${event.name}" (confidence ${event.confidence}${event.ambiguous ? ', AMBIGUOUS' : ''})${event.rounds.length ? ` · ${event.rounds.length} rounds` : ''}`);
  console.log(`  plan          ${plan.summary.games} games · ${plan.summary.products} products · ${plan.summary.squads} squads · ${plan.summary.blocked} rows blocked`);
  console.log(`  exports       ${files.map(f => f.name.replace(/^.*?-\d{4}-\d{2}-\d{2}-?/, '')).join(', ')}`);
  if (parsed.notes.length) for (const n of parsed.notes) console.log(`  ${n.level === 'warn' ? C.y('note') : C.d('note')}          ${n.message}`);

  const warnCount = warnings.reduce((n, w) => n + w.length, 0);
  if (warnCount) {
    console.log(`  ${C.y('audit')}         ${warnCount} warning(s):`);
    warnings.forEach((list, i) => list.forEach(w => console.log(`      row ${i + 1}: ${w.message}`)));
  }
  if (plan.blocked.length) {
    console.log(`  ${C.r('blocked')}       ${plan.blocked.length}:`);
    for (const b of plan.blocked) console.log(`      row ${b.rowIndex + 1}: ${b.reason}`);
  }

  const groups = ambiguityGroups(parsed.rows, matches);
  if (groups.length) {
    console.log('  bulk-fix worklist:');
    for (const g of groups) {
      console.log(`      ${g.state === 'decide' || g.state === 'new' ? C.r('●') : C.y('●')} "${g.query}" ×${g.count} — ${g.reasons[0] || ''}`);
      for (const o of (g.options || []).slice(0, 3)) console.log(`          ${o.score.toFixed(2)}  ${o.label}${o.sub ? `  ${C.d(o.sub)}` : ''}`);
    }
  }

  if (verbose) {
    console.log('  rows:');
    parsed.rows.forEach((r, i) => {
      const m = matches[i];
      const st = rowState(m);
      const dot = st === 'confident' ? C.g('●') : st === 'check' || st === 'text' ? C.y('●') : C.r('●');
      console.log(`    ${dot} L${String(r.line).padStart(3)}  ${(r.dateKey || r.dateText || '—').padEnd(11)} ${(r.hasTime ? clock(r.dateIso) : '—').padEnd(9)} ${(m.home.pick?.label || r.homeText || '—').padEnd(38)} vs ${(m.away.pick?.label || r.awayText || '—').padEnd(38)} ${r.venue || ''}`);
      for (const fl of r.flags) console.log(`        ${C.d(`${fl.level}: ${fl.message}`)}`);
    });
  }

  // ---- expectations ----
  if (Object.keys(exp).length) {
    console.log('  checks:');
    if (exp.format !== undefined) check('format', parsed.stats.format, exp.format);
    if (exp.gameRows !== undefined) check('game rows', parsed.stats.gameRows, exp.gameRows);
    if (exp.playable !== undefined) check('playable rows', parsed.stats.playable, exp.playable);
    if (exp.withDate !== undefined) check('rows with a date', parsed.stats.withDate, exp.withDate);
    if (exp.withTime !== undefined) check('rows with a time', parsed.stats.withTime, exp.withTime);
    if (exp.eventKind !== undefined) check('event kind', event.kind, exp.eventKind);
    if (exp.eventName !== undefined) check('event name', event.name, exp.eventName);
    if (exp.rounds !== undefined) check('rounds', event.rounds.length, exp.rounds);
    if (exp.games !== undefined) check('games planned', plan.summary.games, exp.games);
    if (exp.products !== undefined) check('products planned', plan.summary.products, exp.products);
    if (exp.readyRows !== undefined) check('rows fully matched', summary.ready, exp.readyRows);
    if (exp.decisionRows !== undefined) check('rows needing a decision', summary.blocked, exp.decisionRows);
    for (const spot of exp.spot || []) {
      const r = parsed.rows[spot.row];
      const m = matches[spot.row];
      if (!r) { check(`row ${spot.row} exists`, false, true); continue; }
      if (spot.date !== undefined) check(`row ${spot.row} date`, r.dateKey || null, spot.date);
      if (spot.time !== undefined) check(`row ${spot.row} time`, r.hasTime ? clock(r.dateIso) : null, spot.time);
      if (spot.home !== undefined) check(`row ${spot.row} home text`, r.homeText, spot.home);
      if (spot.away !== undefined) check(`row ${spot.row} away text`, r.awayText, spot.away);
      if (spot.venue !== undefined) check(`row ${spot.row} venue`, r.venue, spot.venue);
      if (spot.round !== undefined) check(`row ${spot.row} round`, r.round, spot.round);
      if (spot.status !== undefined) check(`row ${spot.row} status`, r.status, spot.status);
      if (spot.homeMatch !== undefined) check(`row ${spot.row} home match`, m?.home?.pick?.label ?? null, spot.homeMatch);
      if (spot.awayMatch !== undefined) check(`row ${spot.row} away match`, m?.away?.pick?.label ?? null, spot.awayMatch);
      if (spot.homeState !== undefined) check(`row ${spot.row} home state`, m?.home?.state, spot.homeState);
      if (spot.awayState !== undefined) check(`row ${spot.row} away state`, m?.away?.state, spot.awayState);
    }
  }

  return { parsed, matches, plan, summary, files };
}

function clock(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso));
}

/* ------------------------------------------------------------------ main */

console.log(C.b('GameFilmNow — schedule intake self-test'));
unitTests();

const files = readdirSync(SAMPLES)
  .filter(f => !f.startsWith('.') && !/\.(json|md)$/.test(f))
  .filter(f => !filter || f.includes(filter))
  .sort();

const totals = { rows: 0, ready: 0, check: 0, blocked: 0, games: 0, products: 0 };
for (const f of files) {
  const r = runSample(f);
  totals.rows += r.summary.rows;
  totals.ready += r.summary.ready;
  totals.check += r.summary.check;
  totals.blocked += r.summary.blocked;
  totals.games += r.plan.summary.games;
  totals.products += r.plan.summary.products;
}

console.log(C.b('\n── totals ──────────────────────────────────────────────────'));
console.log(`  ${files.length} samples · ${totals.rows} game rows parsed`);
console.log(`  ${C.g(`${totals.ready} rows matched with no questions`)} · ${C.y(`${totals.check} to check`)} · ${C.r(`${totals.blocked} needing a decision`)}`);
console.log(`  ${totals.games} games and ${totals.products} products would be created`);
console.log(`  ${checks} assertions · ${failures ? C.r(`${failures} FAILED`) : C.g('0 failed')}`);
process.exitCode = failures ? 1 : 0;
