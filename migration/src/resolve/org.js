/* ============================================================
   org.js — league / organization resolution.

   Two jobs:

   1. CLUSTER the many spellings of one league.
        "Mid-Florida Youth League" · "Mid Florida Youth Lg." · "MFYL"
      A league arrives as a taxonomy term on one post, as a meta string on
      another, and as nothing at all on a third. All three paths must land on
      the SAME organizations row or the team ends up in three leagues.

   2. CLASSIFY what an org string actually is:
        league | tournament organizer | school | independent program
      …and, critically, notice when a TOURNAMENT is masquerading as a league.
      GAMEPLAN §4: "seasons and tournaments were separate silos, teams appeared
      in both, and nothing linked." The fixture's `gfn_league` term 22,
      "Lakeland Fall Classic 2025", is exactly that bug. A tournament must
      become an EVENT, never an organization.
   ============================================================ */

import { bestMatch, cleanField, normalizeName, slugify, squish } from '../lib/text.js';
import { keyFor } from '../lib/ids.js';
import {
  resolveConfig, addIssue, sourceKeyOf, decisionKey, BlockAwareUnion,
  candidatePairs, blockingKeys, pickRepresentativeName, makeConflict,
  explainSignals, round3, uniq, firstDefined,
} from './common.js';

/** Words that say "this is a one-off competition", not a standing organization. */
export const TOURNAMENT_WORDS = Object.freeze([
  'classic', 'invitational', 'showdown', 'shootout', 'cup', 'series', 'championship',
  'championships', 'tournament', 'tourney', 'jamboree', 'slam', 'bash', 'challenge',
  'showcase', 'memorial', 'fest', 'festival', 'round robin', 'playoffs', 'world series',
  'state finals', 'regionals', 'nationals', 'kickoff', 'wood bat',
]);

export const LEAGUE_WORDS = Object.freeze([
  'league', 'lg', 'lge', 'conference', 'division of', 'youth league', 'little league',
  'babe ruth', 'cal ripken', 'pony', 'dixie youth', 'ussa', 'usssa league',
]);

export const SCHOOL_WORDS = Object.freeze([
  'high school', 'middle school', 'junior high', 'elementary', 'academy', 'prep',
  'preparatory', 'school district', 'christian school', 'catholic school',
]);

/** Bodies whose business is RUNNING tournaments — an association, not a league. */
export const ORGANIZER_WORDS = Object.freeze([
  'perfect game', 'usssa', 'triple crown', 'elite tournaments', 'tournaments',
  'events', 'sports group', 'baseball group', 'showcase circuit', 'aau',
]);

const MONTHS_RE = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/i;

/** Expansions lib/text.js does not carry, all league-flavoured. */
export const ORG_ABBREVIATIONS = Object.freeze({
  lg: 'league', lge: 'league', lg_: 'league', lgs: 'leagues',
  yth: 'youth', jr: 'junior', sr: 'senior',
  assn: 'association', assoc: 'association', asn: 'association',
  co: 'county', cty: 'county', dist: 'district', intl: 'international',
  natl: 'national', rec: 'recreation', dept: 'department',
  ll: 'little league', hs: 'high school', ms: 'middle school',
  usa: 'usa', aau: 'aau', usssa: 'usssa',
});

/** Expand league abbreviations before any comparison. */
export function expandOrgName(name) {
  const base = cleanField(name).replace(/\./g, ' ');
  return squish(
    base.split(/\s+/).map(w => ORG_ABBREVIATIONS[w.toLowerCase()] || w).join(' '),
  );
}

/** "Mid-Florida Youth League" -> "mfyl". Used to catch all-caps acronym rows. */
export function orgAcronym(name) {
  const toks = normalizeName(expandOrgName(name)).split(' ').filter(Boolean);
  if (toks.length < 2) return '';
  return toks.map(t => t[0]).join('');
}

/** True when a short all-caps-ish string could be an acronym at all. */
export function looksLikeAcronym(name) {
  const raw = cleanField(name).replace(/[^A-Za-z]/g, '');
  return raw.length >= 2 && raw.length <= 6 && raw === raw.toUpperCase();
}

/* ------------------------------------------------------------------ classify */

/**
 * @typedef {object} OrgClassification
 * @property {'league'|'program'|'school'|'association'} kind   canonical organizations.kind
 * @property {boolean} isTournament   TRUE => this must become an EVENT, not an org
 * @property {boolean} ambiguous      the tournament call needs a human
 * @property {string|null} role       'tournament_organizer' when applicable
 * @property {number} confidence
 * @property {object} signals
 */

/**
 * Decide what an organization string really is.
 * @param {{name:string, description?:string, slug?:string, kindHint?:string,
 *          gameDates?:string[], seenOn?:string[]}} input
 * @returns {OrgClassification}
 */
export function classifyOrg(input) {
  const name = cleanField(input?.name ?? '');
  const desc = cleanField(input?.description ?? '');
  const hay = ` ${normalizeName(`${name} ${desc}`)} `;
  const nameHay = ` ${normalizeName(name)} `;

  const signals = {};
  let tournamentScore = 0;

  const tWord = TOURNAMENT_WORDS.find(w => nameHay.includes(` ${w} `));
  if (tWord) { tournamentScore += 0.45; signals.tournamentWord = tWord; }

  const year = name.match(/\b(19|20)\d{2}\b/);
  if (year) { tournamentScore += 0.25; signals.yearInName = Number(year[0]); }

  if (/\b\d+\s*-?\s*day\b/i.test(desc) || /\btournament\b/i.test(desc) || /\bbracket\b/i.test(desc)) {
    tournamentScore += 0.3; signals.descriptionSaysTournament = true;
  }
  if (MONTHS_RE.test(desc) || MONTHS_RE.test(name)) { tournamentScore += 0.1; signals.monthMentioned = true; }

  const lWord = LEAGUE_WORDS.find(w => nameHay.includes(` ${w} `));
  if (lWord) { signals.leagueWord = lWord; if (!tWord) tournamentScore -= 0.45; else tournamentScore -= 0.1; }

  const sWord = SCHOOL_WORDS.find(w => hay.includes(` ${w} `));
  if (sWord) { signals.schoolWord = sWord; tournamentScore -= 0.3; }

  const oWord = ORGANIZER_WORDS.find(w => nameHay.includes(` ${w} `));
  if (oWord) signals.organizerWord = oWord;

  if (input?.kindHint === 'tournament') { tournamentScore += 0.6; signals.kindHint = 'tournament'; }
  if (input?.kindHint === 'league') { tournamentScore -= 0.3; signals.kindHint = 'league'; }

  tournamentScore = Math.max(0, Math.min(1, round3(tournamentScore)));
  signals.tournamentScore = tournamentScore;

  const isTournament = tournamentScore >= 0.6;
  const ambiguous = !isTournament && tournamentScore >= 0.35;

  let kind = 'program';
  if (sWord) kind = 'school';
  else if (lWord) kind = 'league';
  else if (oWord) kind = 'association';

  const confidence = isTournament ? tournamentScore
    : ambiguous ? 0.6
      : (sWord || lWord || oWord) ? 0.9 : 0.7;

  return {
    kind, isTournament, ambiguous,
    role: oWord ? 'tournament_organizer' : null,
    confidence: round3(confidence),
    signals,
  };
}

/* ------------------------------------------------------------------ scoring */

/**
 * Score two org candidates. Returns the lib score plus the acronym path,
 * which plain fuzzy matching can never find ("MFYL" vs "Mid-Florida Youth League"
 * has almost no character overlap).
 */
export function scoreOrgPair(a, b, cfg) {
  const an = expandOrgName(a.name), bn = expandOrgName(b.name);
  const row = bestMatch(an, [bn], { guards: cfg.guards, limit: 1, weights: cfg.weights })[0]
    || { score: 0, signals: {}, blocked: false, reasons: [] };

  const signals = { name: row.score, ...row.signals };
  let score = row.score;

  // Acronym bridge, both directions.
  const acroA = orgAcronym(a.name), acroB = orgAcronym(b.name);
  const litA = normalizeName(a.name).replace(/\s/g, '');
  const litB = normalizeName(b.name).replace(/\s/g, '');
  if (looksLikeAcronym(a.name) && acroB && litA === acroB) { score = Math.max(score, 0.93); signals.acronym = acroB; }
  if (looksLikeAcronym(b.name) && acroA && litB === acroA) { score = Math.max(score, 0.93); signals.acronym = acroA; }

  // Same city/state is weak corroboration; different city is not disqualifying
  // for a league (leagues span cities), so it is never a blocker here.
  if (a.city && b.city) {
    signals.city = slugify(a.city) === slugify(b.city);
    if (signals.city) score = Math.min(1, score + 0.02);
  }

  const cls = { a: a.classification, b: b.classification };
  let blocked = row.blocked;
  const reasons = [...(row.reasons || [])];

  // A tournament and a standing organization are never the same row.
  if (cls.a && cls.b && cls.a.isTournament !== cls.b.isTournament) {
    blocked = true;
    reasons.push({ code: 'kind-conflict', a: cls.a.isTournament ? 'tournament' : cls.a.kind, b: cls.b.isTournament ? 'tournament' : cls.b.kind, why: 'a tournament is an event, not an organization' });
  } else if (cls.a && cls.b && cls.a.kind !== cls.b.kind
             && cls.a.confidence >= 0.85 && cls.b.confidence >= 0.85) {
    blocked = true;
    reasons.push({ code: 'kind-conflict', a: cls.a.kind, b: cls.b.kind, why: `${cls.a.kind} is not ${cls.b.kind}` });
  }
  if (blocked) score = Math.min(score, 0.15);

  return { score: round3(score), signals, blocked, reasons };
}

/* ------------------------------------------------------------------ resolve */

/**
 * @typedef {object} OrgCandidate
 * @property {string} [key]         stable source key; derived from `source` when absent
 * @property {string} name
 * @property {string} [description]
 * @property {string} [slug]
 * @property {string} [city]
 * @property {string} [state]
 * @property {string} [website]
 * @property {'league'|'tournament'|null} [kindHint]
 * @property {object} [source]      SourceRef
 */

/**
 * Cluster and classify organizations.
 *
 * @param {OrgCandidate[]} candidates
 * @param {import('../lib/config.js').Config} ctx
 * @param {{decisions?:Map<string,object>}} [opts]
 * @returns {{resolved:Array, conflicts:Array, tournaments:Array, index:Map<string,string>}}
 *   `index` maps a source key AND a normalized org name to the canonical org id,
 *   so a league that arrived as a bare string can find the row the term created.
 */
export function resolveOrgs(candidates, ctx, opts = {}) {
  const cfg = resolveConfig(ctx);
  const decisions = opts.decisions || new Map();
  const items = (candidates || [])
    .filter(c => c && cleanField(c.name))
    .map(c => ({
      ...c,
      key: sourceKeyOf(c),
      name: cleanField(c.name),
      classification: classifyOrg(c),
    }));

  const uf = new BlockAwareUnion(items.length);
  const conflicts = [];
  const pairScores = new Map();

  const pairs = candidatePairs(items, it => [
    ...blockingKeys(expandOrgName(it.name)),
    ...(orgAcronym(it.name) ? [`a:${orgAcronym(it.name)}`] : []),
    ...(looksLikeAcronym(it.name) ? [`a:${normalizeName(it.name).replace(/\s/g, '')}`] : []),
  ]);

  const scored = [];
  for (const [i, j] of pairs) {
    const s = scoreOrgPair(items[i], items[j], cfg);
    pairScores.set(`${i}:${j}`, s);
    scored.push({ i, j, ...s });
    if (s.blocked) uf.block(i, j, s.reasons);
  }
  scored.sort((x, y) => y.score - x.score);

  for (const p of scored) {
    const dk = decisionKey('organizations', items[p.i].key, items[p.j].key);
    const decision = decisions.get(dk);
    if (decision?.action === 'SEPARATE') { uf.block(p.i, p.j, [{ code: 'human', why: 'human said SEPARATE' }]); continue; }
    if (decision?.action === 'MERGE') { uf.union(p.i, p.j); continue; }
    if (p.blocked) continue;
    if (p.score >= cfg.autoMerge) { uf.union(p.i, p.j); continue; }
    if (p.score >= cfg.review) {
      conflicts.push(makeConflict({
        id: dk, area: 'resolve:orgs', reason: 'below-auto-threshold',
        record: items[p.i],
        question: `Are "${items[p.i].name}" and "${items[p.j].name}" the same organization?`,
        options: [{ label: items[p.j].name, key: items[p.j].key, score: p.score, signals: p.signals, blocked: false, reasons: [] }],
        suggested: p.score >= cfg.autoAccept ? 'MERGE' : 'SEPARATE',
        context: { explain: explainSignals(p.signals) },
      }));
    }
  }

  const resolved = [];
  const tournaments = [];
  const index = new Map();

  for (const cluster of uf.clusters()) {
    const members = cluster.map(i => items[i]);
    const name = pickRepresentativeName(members.map(m => m.name));
    const cls = members.map(m => m.classification)
      .sort((a, b) => b.confidence - a.confidence)[0];
    const isTournament = members.some(m => m.classification.isTournament);
    const slug = slugify(firstDefined(...members.map(m => m.slug)) || name);

    const memberScores = cluster.map((i, x) => {
      if (x === 0) return 1;
      const s = pairScores.get(`${Math.min(cluster[0], i)}:${Math.max(cluster[0], i)}`);
      return s ? s.score : 1;
    });

    const group = {
      key: slug,
      canonical: {
        name,
        slug,
        kind: cls.kind,
        city: firstDefined(...members.map(m => m.city)) || null,
        state: firstDefined(...members.map(m => m.state)) || cfg.defaultState,
        website: firstDefined(...members.map(m => m.website)) || null,
        _role: cls.role,
        _isTournament: isTournament,
      },
      members: members.map((m, x) => ({
        record: m, score: memberScores[x], signals: { classification: m.classification.signals },
        decidedBy: cluster.length === 1 ? 'rule' : 'auto',
      })),
      confidence: round3(Math.min(cls.confidence, ...memberScores)),
    };

    if (isTournament) {
      // NOT an organization. Hand it to event.js as a tournament event seed.
      tournaments.push({
        key: slug,
        name,
        slug,
        description: firstDefined(...members.map(m => m.description)) || '',
        kindHint: 'tournament',
        classification: cls,
        members,
        sources: members.map(m => m.source).filter(Boolean),
      });
      const severity = cls.ambiguous ? 'warn' : 'info';
      addIssue(ctx, {
        severity,
        area: 'resolve:orgs',
        source_ref: members[0]?.source || slug,
        message: `"${name}" is recorded as a league but looks like a tournament — migrating it as an EVENT, not an organization.`,
        suggested_fix: cls.ambiguous
          ? `Confirm in out/review/: if "${name}" is really a standing league, mark it SEPARATE and re-run resolve.`
          : 'No action needed — this is the season/tournament silo fix.',
        context: { signals: cls.signals, sources: members.map(m => m.key) },
      });
      if (cls.ambiguous) {
        conflicts.push(makeConflict({
          id: decisionKey('organizations:kind', slug),
          area: 'resolve:orgs', reason: 'ambiguous-tie', record: members[0],
          question: `Is "${name}" a tournament (an event) or a standing league (an organization)?`,
          options: [
            { label: 'tournament (event)', key: 'tournament', score: cls.signals.tournamentScore, signals: cls.signals, blocked: false, reasons: [] },
            { label: 'league (organization)', key: 'league', score: round3(1 - cls.signals.tournamentScore), signals: cls.signals, blocked: false, reasons: [] },
          ],
          suggested: 'tournament (event)',
          context: { explain: explainSignals(cls.signals) },
        }));
      }
      continue;
    }

    const withId = keyFor('organizations', group.canonical);
    group.canonical.id = withId.id;
    group.canonical.natural_key = withId.natural_key;
    resolved.push(group);
    for (const m of members) {
      index.set(m.key, withId.id);
      index.set(`name:${normalizeName(expandOrgName(m.name))}`, withId.id);
      if (m.slug) index.set(`slug:${slugify(m.slug)}`, withId.id);
    }
    index.set(`name:${normalizeName(expandOrgName(name))}`, withId.id);
    index.set(`slug:${slug}`, withId.id);
  }

  // The fallback org — teams with no league land here, never orphaned, never dropped.
  const fallbackSlug = slugify(cfg.fallbackOrgName);
  if (!index.has(`slug:${fallbackSlug}`)) {
    const canonical = {
      name: cfg.fallbackOrgName, slug: fallbackSlug, kind: 'program',
      city: null, state: cfg.defaultState, website: null, _fallback: true,
    };
    const withId = keyFor('organizations', canonical);
    canonical.id = withId.id;
    canonical.natural_key = withId.natural_key;
    resolved.push({ key: fallbackSlug, canonical, members: [], confidence: 1 });
    index.set(`slug:${fallbackSlug}`, withId.id);
    index.set(`name:${normalizeName(cfg.fallbackOrgName)}`, withId.id);
  }
  index.set('__fallback__', index.get(`slug:${fallbackSlug}`));

  return { resolved, conflicts, tournaments, index };
}

/**
 * Look up the org id for a free-text league string (meta string, term name,
 * whatever the person typed). Falls back to the "independent" org, never null —
 * an orphan team is a dropped team.
 */
export function lookupOrgId(index, name, { allowFallback = true } = {}) {
  if (name) {
    const n = normalizeName(expandOrgName(name));
    if (index.has(`name:${n}`)) return index.get(`name:${n}`);
    const s = slugify(name);
    if (index.has(`slug:${s}`)) return index.get(`slug:${s}`);
  }
  return allowFallback ? index.get('__fallback__') ?? null : null;
}

export { uniq };
