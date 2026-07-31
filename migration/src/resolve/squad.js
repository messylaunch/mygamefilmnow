/* ============================================================
   squad.js — (team × division × season) -> squad.

   The squad is where GAMEPLAN §4 puts the players, so getting it wrong is
   expensive in both directions:

     • merge too much -> a 10U parent buys a Team Pass and gets 12U film
     • merge too little -> "Lakeland Eagles 12U" exists three times and the
       coach's revenue dashboard splits into thirds

   Rules:
     • Division keys must be EQUAL to share a squad. Fuzzy matching has no
       business here — "Majors" and "Minors" are one letter apart.
     • Seasons are never silently merged. Last year's 10U becoming this year's
       12U is a SUGGESTION with the roster evidence attached, never an
       automatic merge.
   ============================================================ */

import { cleanField, slugify, normalizeName } from '../lib/text.js';
import { keyFor } from '../lib/ids.js';
import { parseAgeGroup, divisionNorm, canonicalLabel } from './age-group.js';
import {
  resolveConfig, addIssue, sourceKeyOf, decisionKey, makeConflict,
  jaccard, round3, firstDefined, toSet, countUp, uniq,
} from './common.js';

/** Roster overlap at or above this makes an aged-up suggestion worth a human's time. */
export const AGE_UP_ROSTER_THRESHOLD = 0.34;

/**
 * @typedef {object} SquadCandidate
 * @property {string} [key]
 * @property {string} [teamId]      resolved team uuid (preferred)
 * @property {string} [teamKey]     source key of the team record, resolved via opts.teamIndex
 * @property {string} [teamSlug]
 * @property {string} [divisionRaw] the division text exactly as the source wrote it
 * @property {number} [divisionConfidence] < 1 when the division was inferred
 *                                  (e.g. mined out of a game title — fixture mess #12)
 * @property {number|null} [seasonYear]
 * @property {string} [gender]
 * @property {string} [sport]
 * @property {string[]} [roster]
 * @property {object} [source]
 */

/**
 * @param {SquadCandidate[]} candidates
 * @param {object} ctx
 * @param {{teamIndex?:Map<string,string>, teamSlugById?:Map<string,string>,
 *          decisions?:Map<string,object>}} [opts]
 * @returns {{resolved:Array, conflicts:Array, index:Map<string,string>, suggestions:Array}}
 */
export function resolveSquads(candidates, ctx, opts = {}) {
  const cfg = resolveConfig(ctx);
  const decisions = opts.decisions || new Map();
  const teamIndex = opts.teamIndex || new Map();
  const teamSlugById = opts.teamSlugById || new Map();

  const conflicts = [];
  const index = new Map();
  const groups = new Map();

  for (const raw of candidates || []) {
    if (!raw) continue;
    const key = sourceKeyOf(raw);
    const teamId = raw.teamId || (raw.teamKey ? teamIndex.get(raw.teamKey) : null) || null;
    if (!teamId) {
      addIssue(ctx, {
        severity: 'blocker', area: 'resolve:squads', source_ref: raw.source || key,
        message: `Squad "${cleanField(raw.divisionRaw) || '(no division)'}" has no resolvable team — it cannot be migrated.`,
        suggested_fix: 'Check that the team record it belongs to survived extraction, then re-run resolve.',
        context: { teamKey: raw.teamKey || null },
      });
      continue;
    }

    const parsed = parseAgeGroup(raw.divisionRaw ?? '', { defaultSport: raw.sport || cfg.defaultSport });
    const season = normalizeSeason(raw.seasonYear);

    if (!parsed.key) {
      // A squad with an unknown division is still a squad. It is NOT invented at
      // full confidence — fixture mess #12 is explicit about that.
      conflicts.push(makeConflict({
        id: decisionKey('squads:division', key),
        area: 'resolve:squads', reason: 'missing-division', record: raw,
        question: `Which division does this squad play in? (team ${teamSlugById.get(teamId) || teamId})`,
        options: [],
        suggested: '',
        context: { teamId, season, divisionRaw: raw.divisionRaw ?? null },
      }));
      addIssue(ctx, {
        severity: 'warn', area: 'resolve:squads', source_ref: raw.source || key,
        message: `No division recorded for team ${teamSlugById.get(teamId) || teamId}${season ? ` (${season})` : ''} — squad created with a null division.`,
        suggested_fix: 'Fill the division in out/review/, or leave it null and set it in the Schedule Grid after go-live.',
        context: { teamId, season },
      });
    }

    const groupKey = `${teamId}|${parsed.key}|${season ?? ''}`;
    let g = groups.get(groupKey);
    if (!g) {
      groups.set(groupKey, (g = {
        teamId, season, parsed, members: [], divisionLabels: [], rosters: [],
        confidences: [], genders: [], sports: [],
      }));
    }
    g.members.push({ ...raw, key });
    if (raw.divisionRaw) g.divisionLabels.push(cleanField(raw.divisionRaw));
    if (raw.roster?.length) g.rosters.push(raw.roster);
    g.confidences.push(
      Math.min(
        typeof raw.divisionConfidence === 'number' ? raw.divisionConfidence : 1,
        parsed.key ? parsed.confidence : 0.5,
      ),
    );
    if (raw.gender) g.genders.push(raw.gender);
    if (raw.sport) g.sports.push(raw.sport);
  }

  const resolved = [];
  for (const [, g] of groups) {
    const teamSlug = teamSlugById.get(g.teamId) || 'team';
    const norm = divisionNorm(g.parsed);
    const gender = firstDefined(...g.genders) || (g.parsed.gender !== 'unknown' ? g.parsed.gender : 'unknown');
    const canonical = {
      team_id: g.teamId,
      // The source text is preserved verbatim; division_norm.key is the canonical form.
      division_label: g.divisionLabels[0] || canonicalLabel(g.parsed) || '',
      division_norm: norm,
      season_year: g.season,
      gender,
      sport: firstDefined(...g.sports) || g.parsed.sport || cfg.defaultSport,
      slug: slugify([teamSlug, norm.key || 'squad', g.season ?? ''].filter(Boolean).join(' ')),
    };
    const ids = keyFor('squads', canonical);
    canonical.id = ids.id;
    canonical.natural_key = ids.natural_key;

    const roster = toSet(g.rosters.flat());
    resolved.push({
      key: ids.natural_key,
      canonical,
      members: g.members.map(m => ({
        record: m, score: 1,
        signals: { divisionKey: norm.key, matched: g.parsed.matched },
        decidedBy: 'rule',
      })),
      confidence: round3(Math.min(1, ...g.confidences)),
      _roster: roster,
    });
    for (const m of g.members) index.set(m.key, ids.id);
    index.set(`key:${g.teamId}|${norm.key}|${g.season ?? ''}`, ids.id);
    countUp(ctx, 'resolve:squads');
  }

  const suggestions = findSeasonContinuations(resolved, ctx, { teamSlugById, decisions });
  conflicts.push(...suggestions);

  return { resolved, conflicts, index, suggestions };
}

function normalizeSeason(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).match(/\b(19|20)\d{2}\b/)?.[0] ?? v);
  return Number.isFinite(n) && n >= 1900 && n <= 2100 ? n : null;
}

/**
 * Same team, consecutive seasons. Two shapes, both SUGGESTIONS only:
 *
 *   carry-forward — same division key in a later season. The squad continues;
 *                   the roster mostly does too. Usually you want to link them.
 *   aged-up       — "Eagles 10U" (2024) is "Eagles 12U" (2026): the age code
 *                   grew roughly in step with the calendar AND the rosters
 *                   overlap. Never merged — a 10U squad and a 12U squad are
 *                   different rows with different film and different buyers.
 */
export function findSeasonContinuations(resolvedSquads, ctx, opts = {}) {
  const { teamSlugById = new Map(), decisions = new Map() } = opts;
  const byTeam = new Map();
  for (const s of resolvedSquads) {
    if (s.canonical.season_year === null) continue;
    if (!byTeam.has(s.canonical.team_id)) byTeam.set(s.canonical.team_id, []);
    byTeam.get(s.canonical.team_id).push(s);
  }

  const out = [];
  for (const [teamId, list] of byTeam) {
    list.sort((a, b) => a.canonical.season_year - b.canonical.season_year);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const gap = b.canonical.season_year - a.canonical.season_year;
        if (gap < 1 || gap > 4) continue;
        const rosterOverlap = jaccard(a._roster, b._roster);
        const aKey = a.canonical.division_norm.key, bKey = b.canonical.division_norm.key;
        const dk = decisionKey('squads:continuation', a.key, b.key);
        if (decisions.has(dk)) continue;

        if (aKey && aKey === bKey) {
          out.push(makeConflict({
            id: dk, area: 'resolve:squads', reason: 'carry-forward', record: a.canonical,
            question: `Is ${teamSlugById.get(teamId) || teamId} ${a.canonical.division_label} ${b.canonical.season_year} the same squad carried forward from ${a.canonical.season_year}?`,
            options: [{
              label: `${b.canonical.division_label} ${b.canonical.season_year}`, key: b.key,
              score: rosterOverlap ?? 0.5,
              signals: { sameDivision: true, gap, rosterOverlap: rosterOverlap === null ? null : round3(rosterOverlap) },
              blocked: false, reasons: [],
            }],
            suggested: 'LINK',
            context: { teamId, from: a.canonical.season_year, to: b.canonical.season_year, kind: 'carry-forward' },
          }));
          continue;
        }

        const aMax = a.canonical.division_norm.age_max, bMax = b.canonical.division_norm.age_max;
        if (aMax == null || bMax == null || bMax <= aMax) continue;
        const grew = bMax - aMax;
        if (grew > gap * 2) continue;
        if (rosterOverlap === null || rosterOverlap < AGE_UP_ROSTER_THRESHOLD) continue;

        out.push(makeConflict({
          id: decisionKey('squads:aged-up', a.key, b.key),
          area: 'resolve:squads', reason: 'aged-up', record: a.canonical,
          question: `Did ${teamSlugById.get(teamId) || teamId} ${a.canonical.division_label} (${a.canonical.season_year}) age up into ${b.canonical.division_label} (${b.canonical.season_year})?`,
          options: [{
            label: `${b.canonical.division_label} ${b.canonical.season_year}`, key: b.key,
            score: round3(rosterOverlap),
            signals: { agedUp: true, gap, ageGrewBy: grew, rosterOverlap: round3(rosterOverlap) },
            blocked: false, reasons: [],
          }],
          suggested: 'LINK',
          context: { teamId, kind: 'aged-up', from: a.canonical.division_label, to: b.canonical.division_label },
        }));
        addIssue(ctx, {
          severity: 'info', area: 'resolve:squads', source_ref: a.canonical.natural_key,
          message: `${teamSlugById.get(teamId) || teamId} ${a.canonical.division_label} (${a.canonical.season_year}) and ${b.canonical.division_label} (${b.canonical.season_year}) share ${Math.round(rosterOverlap * 100)}% of their roster — probably the same kids, aged up. Kept as separate squads.`,
          suggested_fix: 'Link them in out/review/ if you want the film history to follow the players.',
          context: { rosterOverlap: round3(rosterOverlap) },
        });
      }
    }
  }
  return out;
}

/** Look up a squad id for (team, division text, season). */
export function lookupSquad(index, teamId, divisionText, seasonYear) {
  if (!teamId) return null;
  const key = parseAgeGroup(divisionText ?? '').key;
  const season = normalizeSeason(seasonYear);
  return index.get(`key:${teamId}|${key}|${season ?? ''}`)
    ?? index.get(`key:${teamId}|${key}|`)
    ?? null;
}

export { uniq, normalizeSeason };
