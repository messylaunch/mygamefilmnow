/* ============================================================
   resolve.test.mjs — the acceptance tests for the resolve stage.

   Zero dependencies: node:test + node:assert only.
       node --test test/resolve.test.mjs

   Everything below the "fixtures" heading is driven off
   migration/fixtures/wxr/sample-export.xml — the same synthetic messy site the
   whole pipeline runs against — so these tests fail if the fixture changes
   meaning, not just if the code does.
   ============================================================ */

import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { streamElements, postmetaToMap, first, all, textOf, attrsOf } from '../src/lib/xml.js';
import { cleanField } from '../src/lib/text.js';

import {
  parseAgeGroup, canonicalLabel, divisionNorm, stripAgeGroup, levelConflict,
  ageConflict, AGE_GROUP_PATTERNS, LEVEL_ENUM, splitNameAndDivision,
} from '../src/resolve/age-group.js';
import { resolveOrgs, classifyOrg, expandOrgName, orgAcronym, lookupOrgId } from '../src/resolve/org.js';
import { resolveTeams, scoreTeamPair, lookupTeam } from '../src/resolve/team.js';
import { resolveSquads, lookupSquad } from '../src/resolve/squad.js';
import {
  resolveEvents, classifyEvent, parseRoundsString, roundsFromGames, assignGamesToEvents,
} from '../src/resolve/event.js';
import {
  parseMatchup, decideHomeAway, dedupeGames, matchProductToGame, teamNameAffinity,
} from '../src/resolve/game.js';
import { classifyProduct, linkProducts, parsePassScope } from '../src/resolve/link-products.js';
import { resolveUsers, normalizePhone, emailBase } from '../src/resolve/users.js';
import { resolveAll, buildReviewQueue, loadDecisions } from '../src/resolve/index.js';
import { decisionKey } from '../src/resolve/common.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WXR = path.join(HERE, '..', 'fixtures', 'wxr', 'sample-export.xml');

/* ------------------------------------------------------------------ harness */

function makeCtx(overrides = {}) {
  const issues = [];
  const counters = new Map();
  return {
    config: {
      matching: { autoMergeThreshold: 0.92, reviewThreshold: 0.72, autoAcceptThreshold: 0.86, maxCandidates: 5, guards: true },
      site: {
        timezone: 'America/New_York', defaultSport: 'baseball', defaultState: 'FL',
        organizationFallbackName: 'GameFilmNow Independent',
      },
      products: { playerPassCents: 7500, highlightModeCents: 4000 },
      review: {},
      ...overrides.config,
    },
    issues: { add: i => issues.push(i), all: () => issues, count: sev => issues.filter(i => i.severity === sev).length },
    log: { count: (n, x = 1) => counters.set(n, (counters.get(n) || 0) + x), child: () => ({ info() {}, warn() {}, count() {} }), info() {}, warn() {} },
    cache: new Map(),
    now: new Date('2026-07-29T12:00:00Z'),
    dryRun: true,
    _issues: issues,
    _counters: counters,
    ...overrides,
  };
}

const issuesFor = (ctx, area) => ctx._issues.filter(i => i.area === area);
const teamNamed = (res, name) => res.resolved.find(t => t.canonical.name === name);
const memberIds = group => group.members.map(m => m.record.source?.id ?? m.record.key).sort();

/* ------------------------------------------------------------------ fixture loader */

let FIXTURE = null;

/**
 * Read the WXR fixture into resolve-stage candidates. The meta-key aliasing
 * here is deliberately minimal — transform owns the real alias table; this is
 * just enough to exercise resolve against the genuine fixture text.
 */
async function loadFixture() {
  if (FIXTURE) return FIXTURE;
  const items = [];
  for await (const item of streamElements(WXR, 'item')) {
    const meta = postmetaToMap(item);
    const cats = all(item, 'category').map(c => ({
      domain: attrsOf(c).domain || 'category',
      nicename: attrsOf(c).nicename || '',
      name: textOf(c),
    }));
    items.push({
      id: textOf(first(item, 'wp:post_id')),
      title: cleanField(textOf(first(item, 'title'))),
      link: textOf(first(item, 'link')),
      slug: textOf(first(item, 'wp:post_name')),
      type: textOf(first(item, 'wp:post_type')),
      status: textOf(first(item, 'wp:status')),
      dateLocal: textOf(first(item, 'wp:post_date')),
      dateGmt: textOf(first(item, 'wp:post_date_gmt')),
      author: textOf(first(item, 'dc:creator')),
      content: textOf(first(item, 'content:encoded')),
      meta,
      cats,
    });
  }

  const pick = (m, ...keys) => { for (const k of keys) if (m[k]) return m[k]; return null; };
  const leagueTerm = it => it.cats.find(c => c.domain === 'gfn_league')?.name ?? null;
  const divisionTerm = it => it.cats.find(c => c.domain === 'gfn_division')?.name ?? null;
  const isTeam = it => it.type === 'gfn_team' || it.cats.some(c => c.domain === 'category' && c.nicename === 'teams');
  const isGame = it => it.type === 'gfn_game'
    || (it.cats.some(c => c.domain === 'category' && c.nicename === 'games'));

  const teams = items.filter(isTeam).map(it => ({
    source: { system: 'wxr', type: it.type, id: it.id, url: it.link },
    name: it.title,
    slug: it.slug,
    city: pick(it.meta, 'team_city', 'jet_team_city', 'city'),
    state: pick(it.meta, 'team_state', 'jet_team_state', 'state'),
    division: pick(it.meta, 'team_division', 'jet_division', 'division', 'age_group') || divisionTerm(it),
    programType: pick(it.meta, 'program_type'),
    league: pick(it.meta, 'league_name', 'jet_league') || leagueTerm(it),
    venue: pick(it.meta, 'home_venue'),
    colorPrimary: pick(it.meta, 'team_color_1'),
    colorSecondary: pick(it.meta, 'team_color_2'),
    sport: pick(it.meta, 'sport'),
    author: it.author,
    seasonYear: Number(String(it.dateGmt).slice(0, 4)) || null,
  }));

  const games = items.filter(isGame).map(it => {
    const gmt = it.dateGmt || it.dateLocal;
    const midnight = /00:00:00$/.test(it.dateLocal || '');
    const dateIso = gmt ? new Date(`${gmt.replace(' ', 'T')}Z`).toISOString() : null;
    const homeRef = pick(it.meta, 'home_team', 'jet_home_team_id');
    const awayRef = pick(it.meta, 'away_team', 'jet_away_team_id');
    const numeric = v => v !== null && /^\d+$/.test(String(v));
    return {
      source: { system: 'wxr', type: it.type, id: it.id, url: it.link },
      postType: it.type,
      title: it.title,
      slug: it.slug,
      url: it.link,
      dateIso,
      timeIsEstimated: midnight,
      homeTeamKey: numeric(homeRef) ? `wxr|${'gfn_team'}|${homeRef}` : null,
      awayTeamKey: numeric(awayRef) ? `wxr|${'gfn_team'}|${awayRef}` : null,
      homeName: numeric(homeRef) ? null : homeRef,
      awayName: numeric(awayRef) ? null : (awayRef || pick(it.meta, 'away_team_text')),
      venue: pick(it.meta, 'venue'),
      roundLabel: pick(it.meta, 'round_label'),
      eventKey: it.meta.tournament_id ? `wxr|gfn_tournament|${it.meta.tournament_id}` : null,
      eventName: it.cats.find(c => c.domain === 'gfn_league' && /classic|tournament|invitational/i.test(c.name))?.name ?? null,
      league: pick(it.meta, 'league_name') || leagueTerm(it),
      status: it.meta.game_status === 'cancelled' ? 'cancelled' : undefined,
      seasonYear: Number(String(gmt).slice(0, 4)) || null,
    };
  });

  const tournaments = items.filter(it => it.type === 'gfn_tournament').map(it => ({
    source: { system: 'wxr', type: it.type, id: it.id, url: it.link },
    name: it.title,
    slug: it.slug,
    description: it.content,
    kindHint: 'tournament',
    datesText: it.meta.tournament_dates,
    venue: it.meta.tournament_venue,
    bracketPhotoUrl: it.meta.bracket_photo,
    roundsText: it.meta.rounds,
    seasonYear: Number(String(it.dateGmt).slice(0, 4)) || null,
  }));

  FIXTURE = { items, teams, games, tournaments };
  return FIXTURE;
}

/** Every gfn_league term in the fixture, as org candidates. */
const ORG_CANDIDATES = [
  { source: { system: 'wxr', type: 'term', id: '20' }, name: 'Mid-Florida Youth League', slug: 'mid-florida-youth-league' },
  { source: { system: 'wxr', type: 'term', id: '21' }, name: 'Polk County Little League', slug: 'polk-county-little-league' },
  {
    source: { system: 'wxr', type: 'term', id: '22' }, name: 'Lakeland Fall Classic 2025',
    slug: 'lakeland-fall-classic-2025',
    description: '3-day tournament, Oct 2025. (Yes, this is a tournament living in the league taxonomy.)',
  },
];

/** The Woo products, exactly as fixtures/woo-rest/products-p1.json has them. */
const PRODUCTS = [
  { source: { system: 'woo', type: 'product', id: '401' }, name: 'Lakeland Eagles 12U vs Winter Haven Storm — LIVE STREAM 7/17/25', priceCents: 999, type: 'simple', categories: ['Live Streams'], virtual: true, downloadable: true, meta: { _gfn_game_id: '201' } },
  { source: { system: 'woo', type: 'product', id: '402' }, name: 'Eagles vs Storm Recording 7-17-25', priceCents: 1499, type: 'simple', categories: ['Recordings'], virtual: true, downloadable: true },
  { source: { system: 'woo', type: 'product', id: '403' }, name: 'Eagles 12U Team Pass Fall 2025', priceCents: 7900, type: 'simple', categories: ['Passes'], virtual: true, downloadable: true },
  { source: { system: 'woo', type: 'product', id: '404' }, name: 'Winter Haven Classic Tournament Pass — Eagles', priceCents: 3900, type: 'simple', categories: ['Passes'], virtual: true, downloadable: true },
  { source: { system: 'woo', type: 'product', id: '405' }, name: 'Player Pass', priceCents: 7500, type: 'simple', categories: ['Passes'], virtual: true, downloadable: true },
  { source: { system: 'woo', type: 'product', id: '406' }, name: 'Highlight Mode 🎬 Add-On', priceCents: 4000, type: 'simple', categories: ['Passes'], virtual: true, downloadable: true },
  { source: { system: 'woo', type: 'product', id: '407' }, name: 'Game Ticket — Dreadnaughts vs Bloodhounds', priceCents: null, type: 'variable', categories: ['Live Streams'], virtual: false, downloadable: false },
  { source: { system: 'woo', type: 'product_variation', id: '4071' }, name: 'Game Ticket — Dreadnaughts vs Bloodhounds - Live Stream', priceCents: 999, type: 'variation', parentId: '407', attributes: { 'Ticket Type': 'Live Stream' }, virtual: true, downloadable: true },
  { source: { system: 'woo', type: 'product_variation', id: '4072' }, name: 'Game Ticket — Dreadnaughts vs Bloodhounds - Recording', priceCents: 1499, type: 'variation', parentId: '407', attributes: { 'Ticket Type': 'Recording' }, virtual: true, downloadable: true },
  { source: { system: 'woo', type: 'product_variation', id: '4073' }, name: 'Game Ticket — Dreadnaughts vs Bloodhounds - Stream + Recording', priceCents: 1999, type: 'variation', parentId: '407', attributes: { 'Ticket Type': 'Stream + Recording' }, virtual: true, downloadable: true },
  { source: { system: 'woo', type: 'product', id: '410' }, name: 'Stream + Recording Bundle 7/17/25', priceCents: 1999, type: 'grouped', categories: ['Recordings'], virtual: false, downloadable: false },
  { source: { system: 'woo', type: 'product', id: '411' }, name: 'GFN Trucker Hat', priceCents: 2400, type: 'simple', categories: ['Merch'], virtual: false, downloadable: false },
  { source: { system: 'woo', type: 'product', id: '412' }, name: 'Season Sponsor — Gold', priceCents: 129900, type: 'simple', categories: ['Merch'], virtual: false, downloadable: false },
  { source: { system: 'woo', type: 'product', id: '414' }, name: 'Chain O’ Lakes Chargers — Recording 10/4/25', priceCents: 1499, type: 'simple', categories: ['Recordings'], virtual: false, downloadable: false },
];

/* ==================================================================
   1. age-group.js — every division spelling the owner named
   ================================================================== */

test('age-group: every U-code spelling collapses to one key', () => {
  for (const s of ['12U', '12-U', '12u', 'U12', 'U-12', '12 and Under', '12 & Under', 'Under 12', '12 U']) {
    const p = parseAgeGroup(s);
    assert.equal(p.key, '12u', `${s} -> ${p.key}`);
    assert.equal(p.ageMax, 12);
    assert.equal(p.level, 'youth_age');
    assert.ok(p.confidence >= 0.9, `${s} confidence ${p.confidence}`);
  }
});

test('age-group: canonicalLabel renders every variant as "12U"', () => {
  for (const s of ['12 and Under', '12-U', 'u12', '12U']) {
    assert.equal(canonicalLabel(parseAgeGroup(s)), '12U');
  }
});

test('age-group: an age RANGE stays a range', () => {
  const p = parseAgeGroup('10-12');
  assert.equal(p.key, '10-12');
  assert.equal(p.ageMin, 10);
  assert.equal(p.ageMax, 12);
  assert.equal(canonicalLabel(p), '10-12');
});

test('age-group: high-school levels', () => {
  assert.deepEqual(pick(parseAgeGroup('Varsity')), { key: 'varsity', level: 'high_school', levelClass: 'varsity' });
  assert.deepEqual(pick(parseAgeGroup('JV')), { key: 'jv', level: 'high_school', levelClass: 'jv' });
  assert.deepEqual(pick(parseAgeGroup('Junior Varsity')), { key: 'jv', level: 'high_school', levelClass: 'jv' });
  assert.deepEqual(pick(parseAgeGroup('Freshman')), { key: 'freshman', level: 'high_school', levelClass: 'freshman' });
});

test('age-group: grades', () => {
  const g8 = parseAgeGroup('8th Grade');
  assert.equal(g8.key, 'g8');
  assert.equal(g8.grade, 8);
  assert.equal(g8.level, 'middle_school');
  assert.equal(canonicalLabel(g8), '8th Grade');

  const g78 = parseAgeGroup('7/8 Grade');
  assert.equal(g78.key, 'g7-8');
  assert.deepEqual(g78.grades, [7, 8]);
  assert.equal(canonicalLabel(g78), '7/8 Grade');

  assert.equal(parseAgeGroup('10th Grade').level, 'high_school');
});

test('age-group: the Little League ladder', () => {
  const expect = {
    'Tee Ball': 'tball', 'T-Ball': 'tball',
    'Coach Pitch': 'coach-pitch', 'Machine Pitch': 'machine-pitch',
    Minors: 'minors', Majors: 'majors',
    'Intermediate 50/70': 'intermediate',
    Juniors: 'junior-league', Seniors: 'senior-league', 'Senior League': 'senior-league',
  };
  for (const [text, key] of Object.entries(expect)) {
    const p = parseAgeGroup(text);
    assert.equal(p.key, key, `${text} -> ${p.key}`);
    assert.equal(p.level, 'little_league', `${text} level ${p.level}`);
  }
});

test('age-group: program classes, adult and open', () => {
  assert.equal(parseAgeGroup('Rec').levelClass, 'rec');
  assert.equal(parseAgeGroup('Select').levelClass, 'select');
  assert.equal(parseAgeGroup('Travel').levelClass, 'travel');
  assert.equal(parseAgeGroup('AAU').levelClass, 'aau');
  assert.equal(parseAgeGroup('Open').levelClass, 'open');
  assert.equal(parseAgeGroup('Adult').level, 'adult');
  assert.equal(parseAgeGroup('Mens').level, 'adult');
  assert.equal(parseAgeGroup('Womens').gender, 'girls');
});

test('age-group: gender and sport markers', () => {
  assert.equal(parseAgeGroup('Boys 12U').gender, 'boys');
  assert.equal(parseAgeGroup('Girls 12U').gender, 'girls');
  assert.equal(parseAgeGroup('Coed 12U').gender, 'coed');
  assert.equal(parseAgeGroup('12U Baseball').sport, 'baseball');
  assert.equal(parseAgeGroup('Girls Softball 10U').sport, 'softball');
  // Gender is part of the key so a Girls squad can never collide with a Boys one.
  assert.equal(parseAgeGroup('Girls 12U').key, 'girls-12u');
  assert.notEqual(parseAgeGroup('Girls 12U').key, parseAgeGroup('Boys 12U').key);
});

test('age-group: level enum is exactly the documented set', () => {
  assert.deepEqual([...LEVEL_ENUM].sort(),
    ['adult', 'high_school', 'little_league', 'middle_school', 'travel', 'unknown', 'youth_age'].sort());
  for (const p of AGE_GROUP_PATTERNS) {
    if (p.level) assert.ok(LEVEL_ENUM.includes(p.level), `pattern ${p.id} has level ${p.level}`);
  }
});

test('age-group: the pattern table is exported and names the rule that fired', () => {
  assert.ok(AGE_GROUP_PATTERNS.length > 20);
  assert.ok(AGE_GROUP_PATTERNS.every(p => p.id && p.re instanceof RegExp && p.example));
  assert.deepEqual(parseAgeGroup('12 and Under').matched, ['age-and-under']);
  assert.ok(parseAgeGroup('Girls 12U').matched.includes('gender-girls'));
});

test('age-group: divisionNorm matches the canonical schema shape', () => {
  assert.deepEqual(divisionNorm(parseAgeGroup('12-U')),
    { key: '12u', age_min: null, age_max: 12, level: null, grade: null });
  assert.deepEqual(divisionNorm(parseAgeGroup('Varsity')),
    { key: 'varsity', age_min: null, age_max: null, level: 'varsity', grade: null });
});

test('age-group: stripAgeGroup removes the squad, keeps the organisation', () => {
  const cases = {
    'Lakeland Eagles 12U': 'Lakeland Eagles',
    'Lakeland Eagles - 12U': 'Lakeland Eagles',
    'LAKELAND EAGLES 12u': 'LAKELAND EAGLES',
    'Lakeland Eagles (12U)': 'Lakeland Eagles',
    'Winter Haven Storm 10U': 'Winter Haven Storm',
    'Bartow Yellow Jackets 8th Grade': 'Bartow Yellow Jackets',
    'Auburndale Bloodhounds Majors': 'Auburndale Bloodhounds',
    'Plant City Raiders JV': 'Plant City Raiders',
    'Haines City Hornets Senior League': 'Haines City Hornets',
    'Mulberry Panthers': 'Mulberry Panthers',
  };
  for (const [input, expected] of Object.entries(cases)) {
    assert.equal(stripAgeGroup(input), expected, input);
  }
  // Organisation identity survives — this is what keeps the Dreadnaughts apart.
  assert.equal(stripAgeGroup('Lakeland Little League Dreadnaughts 10U'), 'Lakeland Little League Dreadnaughts');
});

test('age-group: levelConflict blocks what must never merge', () => {
  assert.ok(levelConflict(parseAgeGroup('Varsity'), parseAgeGroup('JV')));
  assert.ok(levelConflict(parseAgeGroup('Majors'), parseAgeGroup('Minors')));
  assert.ok(levelConflict(parseAgeGroup('High School'), parseAgeGroup('Little League')));
  assert.ok(levelConflict(parseAgeGroup('Middle School'), parseAgeGroup('High School')));
  // …and permits what must merge
  assert.equal(levelConflict(parseAgeGroup('12U'), parseAgeGroup('10U')), null);
  assert.equal(levelConflict(parseAgeGroup('12U'), parseAgeGroup('')), null);
  assert.equal(levelConflict(parseAgeGroup('Majors'), parseAgeGroup('Majors')), null);
});

test('age-group: ageConflict separates 10U from 12U', () => {
  assert.ok(ageConflict(parseAgeGroup('10U'), parseAgeGroup('12U')));
  assert.equal(ageConflict(parseAgeGroup('12U'), parseAgeGroup('12 and Under')), null);
});

test('age-group: splitNameAndDivision separates identity from squad', () => {
  const s = splitNameAndDivision('Chain O’ Lakes Chargers Coach Pitch');
  assert.equal(s.name, "Chain O' Lakes Chargers");
  assert.equal(s.parsed.key, 'coach-pitch');
});

test('age-group: garbage in, honest answer out', () => {
  for (const s of ['', '   ', null, undefined, 'Lakeland Eagles']) {
    const p = parseAgeGroup(s);
    assert.equal(p.key, '');
    assert.equal(p.confidence, 0);
    assert.equal(p.level, 'unknown');
  }
});

function pick(p) { return { key: p.key, level: p.level, levelClass: p.levelClass }; }

/* ==================================================================
   2. org.js
   ================================================================== */

test('org: MFYL / "Mid Florida Youth Lg." / the full name are ONE organization', () => {
  const ctx = makeCtx();
  const r = resolveOrgs([
    ...ORG_CANDIDATES,
    { source: { system: 'wxr', type: 'meta', id: '101' }, name: 'Mid Florida Youth Lg.' },
    { source: { system: 'wxr', type: 'meta', id: '201' }, name: 'MFYL' },
  ], ctx);
  const mf = r.resolved.filter(o => o.canonical.slug === 'mid-florida-youth-league');
  assert.equal(mf.length, 1);
  assert.equal(mf[0].members.length, 3, 'term + meta string + acronym all merged');
  assert.equal(mf[0].canonical.kind, 'league');
});

test('org: expandOrgName and orgAcronym are the bridge', () => {
  assert.equal(expandOrgName('Mid Florida Youth Lg.'), 'Mid Florida Youth league');
  assert.equal(orgAcronym('Mid-Florida Youth League'), 'mfyl');
});

test('org: a tournament wearing a league term becomes an EVENT, not an organization', () => {
  const ctx = makeCtx();
  const r = resolveOrgs(ORG_CANDIDATES, ctx);
  assert.ok(!r.resolved.some(o => /fall classic/i.test(o.canonical.name)),
    'the Fall Classic must not appear as an organization');
  assert.equal(r.tournaments.length, 1);
  assert.equal(r.tournaments[0].name, 'Lakeland Fall Classic 2025');
  assert.ok(issuesFor(ctx, 'resolve:orgs').some(i => /looks like a tournament/.test(i.message)));
});

test('org: leagues, schools, organizers and independent programs are told apart', () => {
  assert.equal(classifyOrg({ name: 'Mid-Florida Youth League' }).kind, 'league');
  assert.equal(classifyOrg({ name: 'Polk County Little League' }).kind, 'league');
  assert.equal(classifyOrg({ name: 'Lakeland High School' }).kind, 'school');
  assert.equal(classifyOrg({ name: 'Perfect Game' }).kind, 'association');
  assert.equal(classifyOrg({ name: 'Perfect Game' }).role, 'tournament_organizer');
  assert.equal(classifyOrg({ name: 'Riddle Family Ballclub' }).kind, 'program');
  assert.equal(classifyOrg({ name: 'Winter Haven Classic 2026' }).isTournament, true);
  assert.equal(classifyOrg({ name: 'Mid-Florida Youth League' }).isTournament, false);
});

test('org: a team with no league lands in the fallback org, never orphaned', () => {
  const ctx = makeCtx();
  const r = resolveOrgs(ORG_CANDIDATES, ctx);
  const fallback = lookupOrgId(r.index, 'Some League Nobody Recorded');
  assert.ok(fallback, 'fallback org id exists');
  assert.equal(fallback, r.index.get('__fallback__'));
  assert.ok(r.resolved.some(o => o.canonical.name === 'GameFilmNow Independent'));
});

/* ==================================================================
   3. team.js — the four rules the owner named
   ================================================================== */

async function resolveFixtureTeams(ctx) {
  const { teams } = await loadFixture();
  const orgs = resolveOrgs(ORG_CANDIDATES, ctx);
  return { orgs, teams: resolveTeams(teams, ctx, { orgIndex: orgs.index }), source: teams };
}

test('team: Winter Haven Storm 10U + 12U = ONE team (age is never team identity)', async () => {
  const ctx = makeCtx();
  const { teams } = await resolveFixtureTeams(ctx);
  const storm = teams.resolved.filter(t => /Storm/.test(t.canonical.name));
  assert.equal(storm.length, 1, 'exactly one Storm team');
  assert.equal(storm[0].canonical.name, 'Winter Haven Storm');
  assert.deepEqual(memberIds(storm[0]), ['107', '108']);
});

test('team: Lakeland Dreadnaughts (HS) and Lakeland LL Dreadnaughts are TWO teams', async () => {
  const ctx = makeCtx();
  const { teams } = await resolveFixtureTeams(ctx);
  const dread = teams.resolved.filter(t => /Dreadnaughts/.test(t.canonical.name));
  assert.equal(dread.length, 2, 'high school and little league stay apart');
  assert.notEqual(dread[0].canonical.id, dread[1].canonical.id);
});

test('team: the level conflict is a HARD blocker, not a score penalty', () => {
  const ctx = makeCtx();
  const hs = { source: { system: 'wxr', type: 'gfn_team', id: '105' }, name: 'Lakeland Dreadnaughts', city: 'Lakeland', division: 'Varsity', programType: 'High School' };
  const ll = { source: { system: 'wxr', type: 'gfn_team', id: '106' }, name: 'Lakeland Dreadnaughts', city: 'Lakeland', division: '10U', programType: 'Little League' };
  // Identical names, identical city: name similarity is 1.0 and it STILL must not merge.
  const r = resolveTeams([hs, ll], ctx);
  assert.equal(r.resolved.length, 2, 'a 1.0 name score cannot beat a level conflict');
  const blocked = r.conflicts.find(c => c.reason === 'blocked');
  assert.ok(blocked, 'the refusal is surfaced for a human to confirm');
  assert.ok(/High School is not Little League/.test(blocked.context.explain));
});

test('team: a level-conflict issue is emitted for a human to confirm', async () => {
  const ctx = makeCtx();
  await resolveFixtureTeams(ctx);
  const lc = issuesFor(ctx, 'resolve:teams').filter(i => i.context?.code === 'level-conflict');
  assert.ok(lc.length >= 1, 'level-conflict issue raised');
  assert.match(lc[0].message, /differ in level/);
  assert.ok(lc[0].suggested_fix, 'the owner is told what to do about it');
});

test('team: same mascot, different cities = two teams', () => {
  const ctx = makeCtx();
  const r = resolveTeams([
    { source: { system: 'wxr', type: 'gfn_team', id: '1' }, name: 'Mulberry Panthers', city: 'Mulberry' },
    { source: { system: 'wxr', type: 'gfn_team', id: '2' }, name: 'Mulberry Panthers', city: 'Bartow' },
  ], ctx);
  assert.equal(r.resolved.length, 2);
  // …and they must not collide on one natural key / one uuid.
  assert.notEqual(r.resolved[0].canonical.natural_key, r.resolved[1].canonical.natural_key);
  assert.notEqual(r.resolved[0].canonical.id, r.resolved[1].canonical.id);
});

test('team: case / punctuation / whitespace variants always merge', async () => {
  const ctx = makeCtx();
  const { teams } = await resolveFixtureTeams(ctx);
  const eagles = teams.resolved.filter(t => /Eagles/.test(t.canonical.name));
  assert.equal(eagles.length, 1, 'four spellings, one team');
  assert.equal(eagles[0].canonical.name, 'Lakeland Eagles', 'the age code moved off the team');
  assert.deepEqual(memberIds(eagles[0]), ['101', '102', '103', '104']);
  assert.equal(eagles[0].confidence, 1);
});

test('team: the whole fixture resolves to 10 teams', async () => {
  const ctx = makeCtx();
  const { teams, source } = await resolveFixtureTeams(ctx);
  assert.equal(source.length, 14, '14 source team records (13 CPT + 1 plain post)');
  assert.equal(teams.resolved.length, 10, '14 - 3 Eagles duplicates - 1 Storm duplicate');
});

test('team: every merge can explain itself', async () => {
  const ctx = makeCtx();
  const { teams } = await resolveFixtureTeams(ctx);
  for (const t of teams.resolved) {
    for (const m of t.members) {
      assert.ok(m.signals && Object.keys(m.signals).length > 0, `${t.canonical.name} member has signals`);
      assert.ok(['auto', 'rule', 'review'].includes(m.decidedBy));
    }
  }
});

test('team: scoreTeamPair reports the signals that fired', () => {
  const ctx = makeCtx();
  const r = resolveTeams([
    { source: { system: 'x', type: 't', id: '1' }, name: 'Lakeland Eagles 12U', city: 'Lakeland', venue: 'Simpson Park', colorPrimary: '#1e8a3c', league: 'MFYL' },
    { source: { system: 'x', type: 't', id: '2' }, name: 'Lakeland Eagles 10U', city: 'Lakeland', venue: 'Simpson Park', colorPrimary: '#1e8a3c', league: 'MFYL' },
  ], ctx);
  assert.equal(r.resolved.length, 1);
  const sig = r.resolved[0].members[1].signals;
  assert.equal(sig.city, 1);
  assert.equal(sig.venue, 1);
  assert.equal(sig.mascot, 1);
  assert.equal(sig.color, 1);
  assert.equal(sig.org, 1);
});

test('team: roster and opponent overlap corroborate a weaker name match', () => {
  const ctx = makeCtx();
  const roster = ['Zach Riddle', 'Ben Cole', 'Alex Kim', 'Ty Reed'];
  const r = resolveTeams([
    { source: { system: 'x', type: 't', id: '1' }, name: 'Lakeland Eagles', city: 'Lakeland', roster, opponents: ['Winter Haven Storm'] },
    { source: { system: 'x', type: 't', id: '2' }, name: 'Lakeland Eagles Baseball', city: 'Lakeland', roster, opponents: ['Winter Haven Storm'] },
  ], ctx);
  assert.equal(r.resolved.length, 1, 'shared roster + opponents + city carried the merge');
  assert.ok(r.resolved[0].members[1].signals.roster >= 0.9);
});

test('team: lookupTeam finds a team from a free-text game string', async () => {
  const ctx = makeCtx();
  const { teams } = await resolveFixtureTeams(ctx);
  const hit = lookupTeam('Lakeland Eagles 12U', teams.prepared, teams.index, ctx);
  assert.ok(hit.teamId);
  assert.equal(hit.teamId, teamNamed(teams, 'Lakeland Eagles').canonical.id);
});

/* ==================================================================
   4. squad.js
   ================================================================== */

test('squad: Storm becomes ONE team with TWO squads', async () => {
  const ctx = makeCtx();
  const { teams } = await resolveFixtureTeams(ctx);
  const storm = teamNamed(teams, 'Winter Haven Storm');
  const squads = resolveSquads([
    { source: { system: 'wxr', type: 'gfn_team', id: '107' }, teamId: storm.canonical.id, divisionRaw: '10U', seasonYear: 2025 },
    { source: { system: 'wxr', type: 'gfn_team', id: '108' }, teamId: storm.canonical.id, divisionRaw: '12U', seasonYear: 2025 },
  ], ctx, { teamSlugById: new Map([[storm.canonical.id, 'winter-haven-storm']]) });
  assert.equal(squads.resolved.length, 2);
  assert.deepEqual(squads.resolved.map(s => s.canonical.division_norm.key).sort(), ['10u', '12u']);
});

test('squad: four spellings of 12U collapse to one squad, label kept verbatim', async () => {
  const ctx = makeCtx();
  const { teams } = await resolveFixtureTeams(ctx);
  const eagles = teamNamed(teams, 'Lakeland Eagles');
  const squads = resolveSquads(
    ['12U', '12-U', '12 and Under', '12u'].map((d, i) => ({
      source: { system: 'wxr', type: 'gfn_team', id: String(101 + i) },
      teamId: eagles.canonical.id, divisionRaw: d, seasonYear: 2025,
    })),
    ctx, { teamSlugById: new Map([[eagles.canonical.id, 'lakeland-eagles']]) },
  );
  assert.equal(squads.resolved.length, 1);
  assert.equal(squads.resolved[0].canonical.division_label, '12U', 'source text preserved');
  assert.equal(squads.resolved[0].canonical.division_norm.key, '12u');
  assert.equal(squads.resolved[0].canonical.slug, 'lakeland-eagles-12u-2025');
  assert.equal(squads.resolved[0].canonical.natural_key, `${eagles.canonical.id}|12u|2025`);
});

test('squad: Majors and Minors are never the same squad', () => {
  const ctx = makeCtx();
  const teamId = 'aaaaaaaa-0000-5000-8000-000000000001';
  const r = resolveSquads([
    { source: { system: 'x', type: 't', id: '1' }, teamId, divisionRaw: 'Majors', seasonYear: 2025 },
    { source: { system: 'x', type: 't', id: '2' }, teamId, divisionRaw: 'Minors', seasonYear: 2025 },
  ], ctx, {});
  assert.equal(r.resolved.length, 2);
});

test('squad: a division mined from a game title is low-confidence, not invented', () => {
  const ctx = makeCtx();
  const teamId = 'aaaaaaaa-0000-5000-8000-000000000002';
  const r = resolveSquads([
    { source: { system: 'wxr', type: 'gfn_team', id: '114' }, teamId, divisionRaw: 'Minors', divisionConfidence: 0.6, seasonYear: 2025 },
  ], ctx, {});
  assert.equal(r.resolved[0].canonical.division_norm.key, 'minors');
  assert.ok(r.resolved[0].confidence <= 0.6, `confidence ${r.resolved[0].confidence} reflects the guess`);
});

test('squad: no division = a squad with a null division and a warning, never a fabrication', () => {
  const ctx = makeCtx();
  const teamId = 'aaaaaaaa-0000-5000-8000-000000000003';
  const r = resolveSquads([{ source: { system: 'x', type: 't', id: '1' }, teamId, divisionRaw: '', seasonYear: 2026 }], ctx, {});
  assert.equal(r.resolved.length, 1);
  assert.equal(r.resolved[0].canonical.division_norm.key, '');
  assert.ok(r.conflicts.some(c => c.reason === 'missing-division'));
  assert.ok(issuesFor(ctx, 'resolve:squads').some(i => i.severity === 'warn'));
});

test('squad: seasons never merge silently — carry-forward is a suggestion', () => {
  const ctx = makeCtx();
  const teamId = 'aaaaaaaa-0000-5000-8000-000000000004';
  const r = resolveSquads([
    { source: { system: 'x', type: 't', id: '1' }, teamId, divisionRaw: '12U', seasonYear: 2025 },
    { source: { system: 'x', type: 't', id: '2' }, teamId, divisionRaw: '12U', seasonYear: 2026 },
  ], ctx, {});
  assert.equal(r.resolved.length, 2, 'two seasons, two squads');
  assert.ok(r.suggestions.some(s => s.reason === 'carry-forward'));
});

test('squad: "Eagles 10U" 2024 aging up into "Eagles 12U" 2026 is surfaced, not merged', () => {
  const ctx = makeCtx();
  const teamId = 'aaaaaaaa-0000-5000-8000-000000000005';
  const roster2024 = ['Zach Riddle', 'Ben Cole', 'Alex Kim', 'Nate Poe'];
  const roster2026 = ['Zach Riddle', 'Ben Cole', 'Alex Kim', 'Ty Reed'];
  const r = resolveSquads([
    { source: { system: 'x', type: 't', id: '1' }, teamId, divisionRaw: '10U', seasonYear: 2024, roster: roster2024 },
    { source: { system: 'x', type: 't', id: '2' }, teamId, divisionRaw: '12U', seasonYear: 2026, roster: roster2026 },
  ], ctx, {});
  assert.equal(r.resolved.length, 2, 'aged-up squads stay separate rows');
  const agedUp = r.suggestions.find(s => s.reason === 'aged-up');
  assert.ok(agedUp, 'the age-up is suggested to a human');
  assert.ok(agedUp.options[0].signals.rosterOverlap >= 0.34);
  assert.ok(issuesFor(ctx, 'resolve:squads').some(i => /aged up/.test(i.message)));
});

test('squad: no roster overlap = no age-up suggestion', () => {
  const ctx = makeCtx();
  const teamId = 'aaaaaaaa-0000-5000-8000-000000000006';
  const r = resolveSquads([
    { source: { system: 'x', type: 't', id: '1' }, teamId, divisionRaw: '10U', seasonYear: 2024, roster: ['A One', 'B Two'] },
    { source: { system: 'x', type: 't', id: '2' }, teamId, divisionRaw: '12U', seasonYear: 2026, roster: ['C Three', 'D Four'] },
  ], ctx, {});
  assert.ok(!r.suggestions.some(s => s.reason === 'aged-up'));
});

test('squad: lookupSquad resolves (team, division text, season)', () => {
  const ctx = makeCtx();
  const teamId = 'aaaaaaaa-0000-5000-8000-000000000007';
  const r = resolveSquads([{ source: { system: 'x', type: 't', id: '1' }, teamId, divisionRaw: '12-U', seasonYear: 2025 }], ctx, {});
  assert.equal(lookupSquad(r.index, teamId, '12 and Under', 2025), r.resolved[0].canonical.id);
  assert.equal(lookupSquad(r.index, teamId, '10U', 2025), null);
});

/* ==================================================================
   5. event.js
   ================================================================== */

test('event: a 3-day Classic with 2 games on day one is a TOURNAMENT', () => {
  const c = classifyEvent({
    name: 'Winter Haven Classic 2026',
    datesText: 'Jun 27–29, 2026',
    startDate: '2026-06-27T00:00:00-04:00', endDate: '2026-06-29T00:00:00-04:00',
    games: [
      { dateIso: '2026-06-27T09:00:00-04:00', venue: 'Chain O Lakes Park' },
      { dateIso: '2026-06-27T13:00:00-04:00', venue: 'Chain O Lakes Park' },
      { dateIso: '2026-06-28T09:00:00-04:00', venue: 'Chain O Lakes Park' },
    ],
  });
  assert.equal(c.kind, 'tournament');
  assert.equal(c.signals.tournamentWord, 'classic');
  assert.equal(c.signals.multipleGamesPerDay, 2);
  assert.ok(c.signals.shortSpan);
});

test('event: a months-long weekly schedule is a SEASON', () => {
  const c = classifyEvent({
    name: '2026 Season – Mid-Florida Youth League',
    games: [
      { dateIso: '2026-04-11T18:00:00-04:00' }, { dateIso: '2026-04-18T18:00:00-04:00' },
      { dateIso: '2026-04-25T18:00:00-04:00' }, { dateIso: '2026-05-02T18:00:00-04:00' },
      { dateIso: '2026-05-09T18:00:00-04:00' },
    ],
  });
  assert.equal(c.kind, 'season');
  assert.ok(c.signals.shape.weeklyCadence);
  assert.ok(c.signals.longSpan);
});

test('event: "Lakeland Fall Classic" is a tournament despite the word "Fall"', () => {
  const c = classifyEvent({
    name: 'Lakeland Fall Classic 2025',
    description: '3-day tournament, Oct 2025.',
    games: [{ dateIso: '2025-10-04T10:00:00-04:00' }, { dateIso: '2025-10-05T14:00:00-04:00' }],
  });
  assert.equal(c.kind, 'tournament');
  assert.equal(c.signals.seasonWord, undefined, 'a season word must not veto a tournament word');
});

test('event: rounds come from the pipe-delimited meta, as days not brackets', () => {
  const rounds = parseRoundsString(
    'Round 1 · Sat Jun 27|Round 2 · Sat Jun 27|Semifinal · Sun Jun 28|Final · Mon Jun 29',
    { timezone: 'America/New_York', referenceYear: 2026 },
  );
  assert.equal(rounds.length, 4);
  assert.deepEqual(rounds.map(r => r.label), ['Round 1', 'Round 2', 'Semifinal', 'Final']);
  assert.deepEqual(rounds.map(r => r.sort), [0, 1, 2, 3]);
  assert.deepEqual(rounds.map(r => r.day_index), [0, 0, 1, 2], 'two rounds share Saturday');
  assert.ok(rounds.every(r => !('bracket' in r)), 'no bracket tree, ever');
});

test('event: rounds fall back to Day 1 / Day 2 / Championship from game dates', () => {
  const rounds = roundsFromGames([
    { dateIso: '2026-06-27T09:00:00-04:00' }, { dateIso: '2026-06-27T13:00:00-04:00' },
    { dateIso: '2026-06-28T10:00:00-04:00' }, { dateIso: '2026-06-28T14:00:00-04:00' },
    { dateIso: '2026-06-29T12:00:00-04:00' },
  ], { timezone: 'America/New_York' });
  assert.deepEqual(rounds.map(r => r.label), ['Day 1', 'Day 2', 'Championship']);
  assert.deepEqual(rounds.map(r => r.day_index), [0, 1, 2]);
});

test('event: the CPT tournament and the taxonomy-term tournament both become events', async () => {
  const ctx = makeCtx();
  const { tournaments } = await loadFixture();
  const orgs = resolveOrgs(ORG_CANDIDATES, ctx);
  const events = resolveEvents([
    ...tournaments,
    ...orgs.tournaments.map(t => ({ key: t.key, name: t.name, slug: t.slug, description: t.description, kindHint: 'tournament' })),
  ], ctx);
  const kinds = events.resolved.map(e => e.canonical.kind);
  assert.equal(kinds.filter(k => k === 'tournament').length, 2, 'both modelling styles land as tournaments');
  assert.equal(events.rounds.filter(r => r.event_id === events.resolved.find(e => /Winter Haven Classic/.test(e.canonical.name)).canonical.id).length, 4);
});

test('event: every game gets exactly one event', async () => {
  const ctx = makeCtx();
  const events = resolveEvents([
    { key: 'e1', name: 'Winter Haven Classic 2026', slug: 'whc-2026', kindHint: 'tournament', startDate: '2026-06-27T00:00:00-04:00', endDate: '2026-06-29T00:00:00-04:00' },
    { key: 'e2', name: '2026 Season', slug: 'season-2026', kindHint: 'season', orgId: 'org-1', seasonYear: 2026, startDate: '2026-04-01T00:00:00-04:00', endDate: '2026-08-01T00:00:00-04:00' },
  ], ctx);
  const games = [
    { key: 'g1', title: 'A vs B', dateIso: '2026-04-11T18:00:00-04:00', orgId: 'org-1', seasonYear: 2026 },
    { key: 'g2', title: 'C vs D', dateIso: '2026-06-27T09:00:00-04:00', eventKey: 'e1' },
  ];
  const a = assignGamesToEvents(games, events, ctx);
  assert.equal(a.assignments.size, 2);
  assert.equal(new Set([...a.assignments.values()].map(v => v.eventId)).size, 2);
});

test('event: a game that fits two events is flagged, not silently filed', () => {
  const ctx = makeCtx();
  const events = resolveEvents([
    { key: 'e1', name: 'Winter Haven Classic 2026', slug: 'whc', kindHint: 'tournament', orgId: 'org-1', startDate: '2026-06-27T00:00:00-04:00', endDate: '2026-06-29T00:00:00-04:00' },
    { key: 'e2', name: 'Summer Shootout 2026', slug: 'shootout', kindHint: 'tournament', orgId: 'org-1', startDate: '2026-06-26T00:00:00-04:00', endDate: '2026-06-30T00:00:00-04:00' },
  ], ctx);
  const a = assignGamesToEvents([{ key: 'g1', title: 'A vs B', dateIso: '2026-06-27T09:00:00-04:00', orgId: 'org-1' }], events, ctx);
  assert.equal(a.assignments.size, 1, 'still exactly one event');
  assert.ok(a.conflicts.some(c => c.reason === 'ambiguous-tie'));
  assert.ok(issuesFor(ctx, 'resolve:events').some(i => /fits both/.test(i.message)));
});

/* ==================================================================
   6. game.js
   ================================================================== */

test('game: every matchup separator parses', () => {
  const cases = [
    ['Lakeland Eagles 12U vs Winter Haven Storm 12U', 'Lakeland Eagles 12U', 'Winter Haven Storm 12U'],
    ['Eagles vs. Storm', 'Eagles', 'Storm'],
    ['Eagles v. Storm', 'Eagles', 'Storm'],
    ['Eagles v Storm', 'Eagles', 'Storm'],
    ['Eagles -vs- Storm', 'Eagles', 'Storm'],
    ['Eagles versus Storm', 'Eagles', 'Storm'],
  ];
  for (const [title, home, away] of cases) {
    const m = parseMatchup(title);
    assert.equal(m.home, home, title);
    assert.equal(m.away, away, title);
    assert.equal(m.awayIsLeft, false, title);
  }
});

test('game: "@" means the LEFT team travelled', () => {
  const m = parseMatchup('Plant City Raiders JV @ Lakeland Dreadnaughts');
  assert.equal(m.awayIsLeft, true);
  assert.equal(m.away, 'Plant City Raiders JV');
  assert.equal(m.home, 'Lakeland Dreadnaughts');
  const at = parseMatchup('Plant City Raiders at Lakeland Dreadnaughts');
  assert.equal(at.away, 'Plant City Raiders');
  assert.equal(at.home, 'Lakeland Dreadnaughts');
});

test('game: store copy, round labels and dates are stripped off the team names', () => {
  assert.deepEqual(sides(parseMatchup('Lakeland Eagles 12U vs Winter Haven Storm — LIVE STREAM 7/17/25')),
    ['Lakeland Eagles 12U', 'Winter Haven Storm']);
  assert.deepEqual(sides(parseMatchup('Eagles vs Storm Recording 7-17-25')), ['Eagles', 'Storm']);
  assert.deepEqual(sides(parseMatchup('Game Ticket — Dreadnaughts vs Bloodhounds')), ['Dreadnaughts', 'Bloodhounds']);
  assert.deepEqual(sides(parseMatchup('Chain O’ Lakes Chargers vs Auburndale Bloodhounds — Winter Haven Classic Round 2')),
    ["Chain O' Lakes Chargers", 'Auburndale Bloodhounds']);
  assert.deepEqual(sides(parseMatchup('Eagles vs Storm — CANCELLED (lightning)')), ['Eagles', 'Storm']);
});

test('game: a date-only title still yields its date', () => {
  assert.equal(parseMatchup('Eagles vs Storm 7/17/25').dateText, '7/17/25');
  assert.equal(parseMatchup('Eagles vs Storm 7-24-25').dateText, '7-24-25');
  assert.equal(parseMatchup('Eagles vs Storm').dateText, null);
});

test('game: a TBD opponent survives as text, never as a fabricated team', () => {
  const m = parseMatchup('Winter Haven Storm 10U vs TBD');
  assert.equal(m.home, 'Winter Haven Storm 10U');
  assert.equal(m.away, 'TBD');
});

test('game: a venue match overrides word order for home/away', () => {
  const m = parseMatchup('Lakeland Eagles vs Winter Haven Storm');
  const homeVenueOf = name => (/Storm/.test(name) ? 'Chain O Lakes Park' : 'Simpson Park');
  const decided = decideHomeAway(m, { venue: 'Chain O Lakes Park', homeVenueOf });
  assert.equal(decided.home, 'Winter Haven Storm');
  assert.equal(decided.away, 'Lakeland Eagles');
  assert.equal(decided.source, 'venue-match');
});

test('game: a CPT and a plain post describing the same game dedupe to one', () => {
  const ctx = makeCtx();
  const base = { eventId: 'ev1', homeSquadId: 'sq-home', awaySquadId: 'sq-away', dateIso: '2025-07-17T18:00:00-04:00' };
  const r = dedupeGames([
    { ...base, key: 'wxr|post|201', postType: 'post', title: 'Eagles vs Storm — 7/17/25', slug: 'eagles-vs-storm' },
    { ...base, key: 'wxr|gfn_game|301', postType: 'gfn_game', title: 'Lakeland Eagles 12U vs Winter Haven Storm 12U', slug: 'eagles-storm-cpt', venue: 'Simpson Park' },
  ], ctx);
  assert.equal(r.groups.length, 1);
  assert.equal(r.duplicates, 1);
  assert.equal(r.groups[0].members.length, 2);
  assert.equal(r.groups[0].canonical.title, 'Lakeland Eagles 12U vs Winter Haven Storm 12U', 'the richer CPT row wins');
  assert.ok(issuesFor(ctx, 'resolve:games').some(i => /same game/.test(i.message)));
});

test('game: a doubleheader is NOT a duplicate', () => {
  const ctx = makeCtx();
  const base = { eventId: 'ev1', homeSquadId: 'sq-home', awaySquadId: 'sq-away', timeIsEstimated: false };
  const r = dedupeGames([
    { ...base, key: 'g1', dateIso: '2025-07-17T10:00:00-04:00', title: 'Game 1' },
    { ...base, key: 'g2', dateIso: '2025-07-17T15:00:00-04:00', title: 'Game 2' },
  ], ctx);
  assert.equal(r.groups.length, 2);
  assert.notEqual(r.groups[0].canonical.slug, r.groups[1].canonical.slug);
});

test('game: games on different days never merge', () => {
  const ctx = makeCtx();
  const base = { eventId: 'ev1', homeSquadId: 'a', awaySquadId: 'b' };
  const r = dedupeGames([
    { ...base, key: 'g1', dateIso: '2025-07-17T18:00:00-04:00' },
    { ...base, key: 'g2', dateIso: '2025-07-24T18:00:00-04:00' },
  ], ctx);
  assert.equal(r.groups.length, 2);
});

test('game: teamNameAffinity forgives the store dropping the city and division', () => {
  assert.ok(teamNameAffinity('Eagles', 'Lakeland Eagles 12U') >= 0.85);
  assert.ok(teamNameAffinity('Storm', 'Winter Haven Storm 12U') >= 0.85);
  assert.ok(teamNameAffinity('Eagles', 'Winter Haven Storm') < 0.5);
});

test('game: a product matches its game on title + date; _gfn_game_id wins outright', () => {
  const ctx = makeCtx();
  const groups = [
    { key: 'g201', canonical: { id: 'game-201', title: 'Eagles vs Storm', starts_at: '2025-07-17T18:00:00-04:00', _homeName: 'Lakeland Eagles 12U', _awayName: 'Winter Haven Storm 12U' }, members: [{ record: { source: { id: '201' } } }] },
    { key: 'g202', canonical: { id: 'game-202', title: 'Eagles vs Storm', starts_at: '2025-07-24T00:00:00-04:00', _homeName: 'Lakeland Eagles 12U', _awayName: 'Winter Haven Storm 12U' }, members: [{ record: { source: { id: '202' } } }] },
  ];
  const explicit = matchProductToGame(
    { name: 'Lakeland Eagles 12U vs Winter Haven Storm — LIVE STREAM 7/17/25', meta: { _gfn_game_id: '201' } },
    groups, ctx, { gameIndex: new Map([['201', 'game-201']]) },
  );
  assert.equal(explicit.gameId, 'game-201');
  assert.equal(explicit.score, 1);

  const fuzzy = matchProductToGame({ name: 'Eagles vs Storm Recording 7-17-25' }, groups, ctx);
  assert.equal(fuzzy.gameId, 'game-201', 'the 7/17 date picks the right one of two identical matchups');
  assert.ok(fuzzy.score >= 0.86);
});

test('game: a product whose date matches nothing is NOT auto-linked', () => {
  const ctx = makeCtx();
  const groups = [{ key: 'g1', canonical: { id: 'game-1', title: 'Eagles vs Storm', starts_at: '2025-07-17T18:00:00-04:00', _homeName: 'Lakeland Eagles', _awayName: 'Winter Haven Storm' }, members: [] }];
  const m = matchProductToGame({ name: 'Eagles vs Storm Recording 12-25-25' }, groups, ctx);
  assert.equal(m.gameId, null);
});

function sides(m) { return [m.home, m.away]; }

/* ==================================================================
   7. link-products.js
   ================================================================== */

test('product: every fixture product classifies to the right kind', () => {
  const ctx = makeCtx();
  const expected = {
    401: 'live_stream', 402: 'recording', 403: 'team_pass', 404: 'tournament_pass',
    405: 'player_pass', 406: 'highlight_mode', 407: 'live_stream',
    4071: 'live_stream', 4072: 'recording', 4073: 'bundle',
    410: 'bundle', 411: 'merch', 412: 'sponsor', 414: 'recording',
  };
  for (const p of PRODUCTS) {
    const got = classifyProduct(p, ctx);
    assert.equal(got.kind, expected[p.source.id], `${p.source.id} "${p.name}" -> ${got.kind}`);
    assert.ok(got.confidence > 0);
    assert.ok(Object.keys(got.signals).length > 0, 'every classification explains itself');
  }
});

test('product: an unrecognised product is "other" and sells nothing', () => {
  const ctx = makeCtx();
  const c = classifyProduct({ name: 'Mystery SKU 12', priceCents: 500, virtual: true, downloadable: true }, ctx);
  assert.equal(c.kind, 'other');
  assert.equal(c.scope, 'none');
});

test('product: parsePassScope splits a pass name into its scope parts', () => {
  const team = parsePassScope('Eagles 12U Team Pass Fall 2025', 'team_pass');
  assert.equal(team.teamFragment, 'Eagles 12U');
  assert.equal(team.seasonYear, 2025);
  assert.equal(team.division.key, '12u');

  const tourney = parsePassScope('Winter Haven Classic Tournament Pass — Eagles', 'tournament_pass');
  assert.equal(tourney.eventFragment, 'Winter Haven Classic');
  assert.equal(tourney.teamFragment, 'Eagles');
});

test('product: merch and sponsorships resolve to NO game — a bogus entitlement is worse than none', async () => {
  const ctx = makeCtx();
  const out = await resolveAll(await fixtureInput(), ctx, { persist: false });
  for (const id of ['411', '412']) {
    const b = [...out.products.bindings.values()].find(x => x.product_source_id === id);
    assert.ok(b, `product ${id} was classified`);
    assert.equal(b.game_id, null);
    assert.equal(b.squad_id, null);
    assert.equal(b.event_id, null);
    assert.equal(b.scope, 'none');
  }
});

test('product: player pass and highlight mode carry no scope', async () => {
  const ctx = makeCtx();
  const out = await resolveAll(await fixtureInput(), ctx, { persist: false });
  for (const id of ['405', '406']) {
    const b = [...out.products.bindings.values()].find(x => x.product_source_id === id);
    assert.equal(b.scope, 'none');
    assert.equal(b.game_id, null);
  }
});

test('product: a live-stream product binds to its game, with an explanation', async () => {
  const ctx = makeCtx();
  const out = await resolveAll(await fixtureInput(), ctx, { persist: false });
  const b = [...out.products.bindings.values()].find(x => x.product_source_id === '401');
  assert.equal(b.kind, 'live_stream');
  assert.ok(b.game_id, 'product 401 found its game through _gfn_game_id');
  assert.match(b.explain, /_gfn_game_id|game 201/);
  assert.equal(b.score, 1);
});

test('product: a Team Pass binds to a squad, a Tournament Pass to an event', async () => {
  const ctx = makeCtx();
  const out = await resolveAll(await fixtureInput(), ctx, { persist: false });
  const teamPass = [...out.products.bindings.values()].find(x => x.product_source_id === '403');
  assert.equal(teamPass.kind, 'team_pass');
  assert.equal(teamPass.scope, 'squad');
  assert.ok(teamPass.squad_id, 'Eagles 12U Team Pass Fall 2025 found the squad');

  const tourneyPass = [...out.products.bindings.values()].find(x => x.product_source_id === '404');
  assert.equal(tourneyPass.kind, 'tournament_pass');
  assert.equal(tourneyPass.scope, 'event');
  assert.ok(tourneyPass.event_id, 'the Classic pass found the tournament');
});

test('product: an unbindable film product raises an issue rather than failing quietly', async () => {
  const ctx = makeCtx();
  const out = await resolveAll(await fixtureInput(), ctx, { persist: false });
  // 407 sells "Dreadnaughts vs Bloodhounds" — a game that does not exist in the fixture.
  const b = [...out.products.bindings.values()].find(x => x.product_source_id === '407');
  assert.equal(b.game_id, null);
  assert.ok(out.products.unbound.some(u => u.product_source_id === '407'));
  assert.ok(issuesFor(ctx, 'resolve:products').length > 0);
});

/* ==================================================================
   8. users.js
   ================================================================== */

test('users: duplicates are detected with evidence and NEVER merged', () => {
  const ctx = makeCtx();
  const r = resolveUsers([
    { source: { system: 'sqldump', type: 'wp_users', id: '8' }, email: 'mike+eagles@gmail.com', displayName: 'Mike Q', phone: '863-555-0142' },
    { source: { system: 'sqldump', type: 'wp_users', id: '9' }, email: 'mike@gmail.com', displayName: 'Mike Q', phone: '863-555-0111' },
    { source: { system: 'sqldump', type: 'wp_users', id: '4' }, email: 't.carter@yahoo.com', displayName: 'T. Carter', phone: '(863) 555-0199', passwordHash: '$P$Bxyz' },
    { source: { system: 'sqldump', type: 'wp_users', id: '13' }, email: 'tonya.carter@gmail.com', displayName: 'Tonya Carter', phone: '863-555-0199', passwordHash: '$P$Bxyz' },
  ], ctx);
  assert.equal(r.resolved.length, 4, 'four accounts in, four accounts out');
  assert.equal(r.conflicts.length, 2);
  assert.ok(r.conflicts.every(c => c.suggested === 'SEPARATE'));
  assert.ok(r.conflicts.some(c => c.options[0].signals.plusAddressBase === 'mike@gmail.com'));
  assert.ok(r.conflicts.some(c => c.options[0].signals.samePhone && c.options[0].signals.samePasswordHash));
});

test('users: phone normalization reveals the same human across four formats', () => {
  assert.equal(normalizePhone('863-555-0199'), '+18635550199');
  assert.equal(normalizePhone('(863) 555-0199'), '+18635550199');
  assert.equal(normalizePhone('+1 863 555 0199'), '+18635550199');
  assert.equal(normalizePhone('8635550199'), '+18635550199');
  assert.equal(normalizePhone(''), null);
  assert.equal(emailBase('mike+eagles@gmail.com'), 'mike@gmail.com');
});

/* ==================================================================
   9. index.js — orchestration, review queue, decisions, idempotency
   ================================================================== */

async function fixtureInput() {
  const f = await loadFixture();
  return {
    orgs: ORG_CANDIDATES,
    teams: f.teams,
    events: f.tournaments,
    games: f.games,
    products: PRODUCTS,
    users: [],
  };
}

test('resolveAll: the whole fixture resolves into the GAMEPLAN spine', async () => {
  const ctx = makeCtx();
  const out = await resolveAll(await fixtureInput(), ctx, { persist: false });
  assert.equal(out.stats.teams, 10, '10 canonical teams');
  assert.equal(out.stats.tournamentsFromLeagueTerms, 1, 'the Fall Classic term became an event');
  assert.ok(out.stats.squads >= 11, `squads=${out.stats.squads}`);
  assert.ok(out.events.resolved.filter(e => e.canonical.kind === 'tournament').length >= 2);
  assert.ok(out.events.resolved.filter(e => e.canonical.kind === 'season').length >= 1);
  assert.equal(out.stats.games, 13, '5 legacy post games + 8 gfn_game CPT games');
  assert.equal(out.stats.eventRounds >= 4, true);
});

test('resolveAll: a team that plays a season AND a tournament hangs off both', async () => {
  const ctx = makeCtx();
  const out = await resolveAll(await fixtureInput(), ctx, { persist: false });
  const chargers = out.teams.resolved.find(t => /Chargers/.test(t.canonical.name));
  const chargerSquads = out.squads.resolved.filter(s => s.canonical.team_id === chargers.canonical.id);
  const squadIds = new Set(chargerSquads.map(s => s.canonical.id));
  const events = new Set();
  for (const g of out.games.groups) {
    if (squadIds.has(g.canonical.home_squad_id) || squadIds.has(g.canonical.away_squad_id)) {
      if (g.canonical.event_id) events.add(g.canonical.event_id);
    }
  }
  assert.ok(events.size >= 2, `Chargers appear in ${events.size} events — season and tournament`);
});

test('resolveAll: every game belongs to exactly one event', async () => {
  const ctx = makeCtx();
  const out = await resolveAll(await fixtureInput(), ctx, { persist: false });
  for (const g of out.games.groups) {
    assert.ok(g.canonical.event_id, `game "${g.canonical.title}" has an event`);
  }
});

test('resolveAll: a non-GFN opponent stays free text, no shell team is invented', async () => {
  const ctx = makeCtx();
  const out = await resolveAll(await fixtureInput(), ctx, { persist: false });
  assert.ok(!out.teams.resolved.some(t => /Kathleen|Lake Region/i.test(t.canonical.name)),
    'no team row for an opponent that is not on GFN');
  const texts = out.games.groups.map(g => g.canonical.away_name_text).filter(Boolean);
  assert.ok(texts.some(t => /Kathleen Red Devils/.test(t)));
  assert.ok(texts.some(t => /TBD/.test(t)), 'TBD survives as text');
});

test('resolveAll: publishes its maps into ctx.cache for transform', async () => {
  const ctx = makeCtx();
  await resolveAll(await fixtureInput(), ctx, { persist: false });
  for (const k of ['resolve:teams', 'resolve:squads', 'resolve:events', 'resolve:games', 'resolve:products', 'resolve:users']) {
    assert.ok(ctx.cache.get(k) instanceof Map, `${k} published`);
  }
  assert.ok(ctx.cache.get('resolve:teams').size > 0);
});

test('review queue: below-threshold decisions become human questions with the top 5 options', () => {
  const ctx = makeCtx();
  const conflicts = [
    { id: 'teams|a~b', area: 'resolve:teams', reason: 'below-auto-threshold', record: { name: 'A' }, question: 'Same team?', suggested: 'MERGE', options: Array.from({ length: 8 }, (_, i) => ({ label: `cand${i}`, key: `k${i}`, score: 0.9 - i * 0.05, signals: { name: 0.9 }, blocked: false, reasons: [] })), context: {} },
    { id: 'teams|c~d', area: 'resolve:teams', reason: 'blocked', record: { name: 'C' }, question: 'Confirm not the same?', suggested: 'SEPARATE', options: [{ label: 'D', key: 'kd', score: 1, signals: {}, blocked: true, reasons: [{ why: 'High School is not Little League' }] }], context: {} },
  ];
  const { queue, autoAccepted, byArea } = buildReviewQueue(conflicts, ctx);
  assert.equal(queue.length, 2);
  assert.equal(queue[0].reason, 'blocked', 'blockers are worked first');
  assert.equal(queue[1].options.length, 5, 'top five candidates only');
  assert.ok(queue[1].recommended);
  assert.equal(autoAccepted.length, 1, '0.90 >= autoAccept 0.86 so it applies but is still logged');
  assert.equal(byArea['resolve:teams'], 2);
  assert.ok(queue.every(q => q.signals && q.subject !== undefined));
});

test('review queue: an answered question is marked decided and asked no more', () => {
  const ctx = makeCtx();
  const conflicts = [{ id: 'teams|a~b', area: 'resolve:teams', reason: 'blocked', record: { name: 'A' }, question: 'q', suggested: 'SEPARATE', options: [{ label: 'B', key: 'kb', score: 0.5, signals: {}, blocked: true, reasons: [] }], context: {} }];
  const decisions = new Map([['teams|a~b', { action: 'SEPARATE', decidedBy: 'michael' }]]);
  const { queue } = buildReviewQueue(conflicts, ctx, { decisions });
  assert.equal(queue[0].status, 'decided');
  assert.equal(queue[0].decision.action, 'SEPARATE');
});

test('decisions: a human MERGE overrides the score and is re-applied on every run', () => {
  const ctx = makeCtx();
  const a = { source: { system: 'wxr', type: 'gfn_team', id: '1' }, name: 'Lakeland Eagles', city: 'Lakeland' };
  const b = { source: { system: 'wxr', type: 'gfn_team', id: '2' }, name: 'Ridge Ravens', city: 'Lakeland' };
  const before = resolveTeams([a, b], ctx);
  assert.equal(before.resolved.length, 2, 'nothing merges these on score alone');

  const key = decisionKey('teams', 'wxr|gfn_team|1', 'wxr|gfn_team|2');
  const decisions = new Map([[key, { action: 'MERGE', decidedBy: 'michael' }]]);
  const after = resolveTeams([a, b], ctx, { decisions });
  assert.equal(after.resolved.length, 1, 'the human decision wins');
});

test('decisions: a human SEPARATE beats a perfect score', () => {
  const ctx = makeCtx();
  const a = { source: { system: 'wxr', type: 'gfn_team', id: '1' }, name: 'Lakeland Eagles 12U', city: 'Lakeland' };
  const b = { source: { system: 'wxr', type: 'gfn_team', id: '2' }, name: 'Lakeland Eagles 12U', city: 'Lakeland' };
  assert.equal(resolveTeams([a, b], ctx).resolved.length, 1);

  const key = decisionKey('teams', 'wxr|gfn_team|1', 'wxr|gfn_team|2');
  const decisions = new Map([[key, { action: 'SEPARATE', decidedBy: 'michael' }]]);
  assert.equal(resolveTeams([a, b], ctx, { decisions }).resolved.length, 2);
});

test('decisions: decision ids are stable regardless of input order', () => {
  assert.equal(decisionKey('teams', 'a', 'b'), decisionKey('teams', 'b', 'a'));
});

test('decisions: loadDecisions survives a missing out/ directory', async () => {
  const ctx = makeCtx();
  const d = await loadDecisions(ctx);
  assert.ok(d instanceof Map);
  assert.equal(d.size, 0);
});

test('idempotency: running resolve twice produces identical ids and counts', async () => {
  const input = await fixtureInput();
  const a = await resolveAll(input, makeCtx(), { persist: false });
  const b = await resolveAll(input, makeCtx(), { persist: false });

  const ids = out => ({
    orgs: out.orgs.resolved.map(o => o.canonical.id).sort(),
    teams: out.teams.resolved.map(t => t.canonical.id).sort(),
    squads: out.squads.resolved.map(s => s.canonical.id).sort(),
    events: out.events.resolved.map(e => e.canonical.id).sort(),
    rounds: out.events.rounds.map(r => r.id).sort(),
    games: out.games.groups.map(g => g.canonical.id ?? g.key).sort(),
  });
  assert.deepEqual(ids(a), ids(b));
  assert.deepEqual(a.stats, b.stats);
  // Ids are pure functions of the natural key — never random.
  assert.ok(a.teams.resolved.every(t => /^[0-9a-f-]{36}$/.test(t.canonical.id)));
});

test('idempotency: ids agree with the worked example in CONTRACTS.md', async () => {
  const ctx = makeCtx();
  const out = await resolveAll(await fixtureInput(), ctx, { persist: false });
  const eagles = out.teams.resolved.find(t => t.canonical.name === 'Lakeland Eagles');
  assert.equal(eagles.canonical.org_id, '95806c0b-96e3-539c-970d-a49f28108ef8');
  assert.equal(eagles.canonical.id, '31277dfa-bac9-5bf2-8cb7-b2e349892542');
  assert.equal(eagles.canonical.natural_key, '95806c0b-96e3-539c-970d-a49f28108ef8|lakeland-eagles');
  const squad = out.squads.resolved.find(s => s.canonical.natural_key === '31277dfa-bac9-5bf2-8cb7-b2e349892542|12u|2025');
  assert.ok(squad, 'the 2025 Eagles 12U squad exists');
  assert.equal(squad.canonical.id, '399d7dc1-3724-583c-a159-33943c6a606f');
});

test('resolveAll: no blocker issue is the resolver s own fault', async () => {
  const ctx = makeCtx();
  await resolveAll(await fixtureInput(), ctx, { persist: false });
  const blockers = ctx._issues.filter(i => i.severity === 'blocker');
  for (const b of blockers) {
    assert.ok(b.suggested_fix, `blocker "${b.message}" tells the owner what to do`);
    assert.ok(/no resolvable|could not be matched|cannot be migrated/.test(b.message),
      `blocker is about the DATA, not a crash: ${b.message}`);
  }
});

test('resolveAll: every issue speaks the owner s language', async () => {
  const ctx = makeCtx();
  await resolveAll(await fixtureInput(), ctx, { persist: false });
  for (const i of ctx._issues) {
    assert.ok(['blocker', 'warn', 'info'].includes(i.severity));
    assert.ok(i.area.startsWith('resolve:'), i.area);
    assert.ok(i.message && i.message.length > 10);
    assert.ok(i.source_ref !== undefined);
  }
});
