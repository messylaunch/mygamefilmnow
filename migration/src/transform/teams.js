/* ============================================================
   transform/teams.js — organizations, teams and squads.

   This is where the owner's original complaint gets fixed:

     league  →  team  →  squad (division)  →  events

   A source "team" row is usually a team AND a squad squashed together
   ("Lakeland Eagles 12U"). Transform's job is to split them: the age
   code comes OFF the team name and goes ON the squad, so
   `Winter Haven Storm 10U` and `Winter Haven Storm 12U` become ONE team
   with TWO squads instead of two unrelated teams.

   The actual identity decisions belong to ../resolve/. This module
   feeds resolve well-formed candidates, and turns resolve's answers
   into canonical rows.
   ============================================================ */

import { keyFor, sourceKey } from '../lib/ids.js';
import { cleanField, normalizeName, slugify, initials } from '../lib/text.js';
import { parseAgeGroup, stripAgeGroup } from '../resolve/age-group.js';
import {
  addIssue, cleanOrNull, firstNonEmpty, hexColor, safeSlug, sourceRefOf,
  stateCode, withoutScratch, mergeSourceRefs, sourceList,
} from './_common.js';

/* ------------------------------------------------------------------ orgs */

/** Taxonomies that hold "which league/program is this?" on a real WP site. */
const LEAGUE_TAXONOMIES = /(league|org|organisation|organization|association|club|conference|program|circuit)/i;

/**
 * Organisation candidates come from three places, and fixtures/README #7 is
 * emphatic that all three must land on the SAME row:
 *   • a taxonomy term  (gfn_league: "Mid-Florida Youth League")
 *   • a meta string    (league_name = "Mid-Florida Youth League")
 *   • nothing at all   (→ the configured fallback org, never an orphan)
 */
export function buildOrgCandidates(records, ctx, { views } = {}) {
  const out = [];
  const seenNames = new Set();

  for (const rec of records.terms || []) {
    const tax = String(rec.data?.taxonomy || '');
    if (!LEAGUE_TAXONOMIES.test(tax)) continue;
    const name = cleanField(rec.data.name);
    if (!name) continue;
    seenNames.add(normalizeName(name));
    out.push({
      key: sourceKey(rec.source, 'term', rec.id),
      name,
      slug: rec.data.slug || slugify(name),
      description: cleanField(rec.data.description),
      source: sourceRefOf(rec),
      _termId: String(rec.data.termId ?? rec.id),
      _taxonomy: tax,
      _objectIds: (rec.data.objectIds || []).map(String),
    });
  }

  // League names that only ever existed as a meta string.
  for (const [rec, view] of views || []) {
    for (const field of ['team.league', 'game.league']) {
      for (const raw of view.all(field)) {
        const name = cleanField(raw);
        if (!name || /^\d+$/.test(name)) continue;
        const n = normalizeName(name);
        if (seenNames.has(n)) continue;
        seenNames.add(n);
        out.push({
          key: `meta-league|${slugify(name)}`,
          name,
          slug: slugify(name),
          source: sourceRefOf(rec),
          _fromMeta: true,
        });
      }
    }
  }

  return out;
}

/* ------------------------------------------------------------------ teams */

/**
 * A post is a team when the site says so (post type / category) OR when it
 * carries team-shaped meta and no matchup. fixtures/README #1: classifying by
 * `post_type` alone silently drops the entire pre-rebuild era.
 */
export function buildTeamCandidate(rec, view, ctx, opts = {}) {
  const data = rec.data || {};
  const title = cleanField(data.title);
  if (!title) return null;

  const division = firstNonEmpty(
    view.get('team.division'),
    termValue(data, /division|age|bracket/i),
  );
  const league = firstNonEmpty(
    view.get('team.league'),
    termValue(data, LEAGUE_TAXONOMIES),
  );
  const sport = cleanOrNull(view.get('team.sport'));
  const parsedFromName = parseAgeGroup(title, { defaultSport: sport });

  return {
    key: sourceKey(rec.source, rec.type, rec.id),
    source: sourceRefOf(rec),
    name: title,
    slug: data.slug || slugify(title),
    city: cleanOrNull(view.get('team.city')),
    state: stateCode(view.get('team.state')) || ctx?.config?.site?.defaultState || null,
    division: division ? cleanField(division) : (parsedFromName.key ? parsedFromName.raw : null),
    divisionConfidence: division ? 1 : (parsedFromName.key ? 0.95 : 0),
    programType: cleanOrNull(view.get('team.program_type')),
    league: league ? cleanField(league) : null,
    venue: cleanOrNull(view.get('team.venue')),
    roster: splitPeople(view.get('team.roster')),
    opponents: [],
    author: data.authorLogin || null,
    colorPrimary: hexColor(view.get('team.color_primary')),
    colorSecondary: hexColor(view.get('team.color_secondary')),
    logoUrl: cleanOrNull(view.get('team.logo')),
    abbr: cleanOrNull(view.get('team.abbr')),
    sport: sport || ctx?.config?.site?.defaultSport || null,
    gender: normalizeGender(view.get('team.gender')),
    seasonYear: seasonYearOf(view, data, ctx),
    mailingList: splitPeople(view.get('team.mailing_list')),
    coachEmail: cleanOrNull(view.get('team.coach_email')),
    coachName: cleanOrNull(view.get('team.coach_name')),
    postType: rec.type,
    _url: rec.url || data.link || null,
    ...opts,
  };
}

function termValue(data, re) {
  const hit = (data.terms || []).find(t => re.test(String(t.taxonomy || '')));
  return hit ? cleanField(hit.name) : null;
}

function splitPeople(v) {
  if (v === null || v === undefined) return [];
  const list = Array.isArray(v) ? v : String(v).split(/[|,;\n]+/);
  return list.map(x => cleanField(x)).filter(Boolean);
}

function normalizeGender(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (/^(boys?|male|men|m)$/.test(s)) return 'boys';
  if (/^(girls?|female|women|w|f)$/.test(s)) return 'girls';
  if (/^(coed|co-ed|mixed)$/.test(s)) return 'coed';
  return undefined;
}

function seasonYearOf(view, data, ctx) {
  const explicit = view.get('team.season_year');
  const n = Number(String(explicit ?? '').match(/\b(19|20)\d{2}\b/)?.[0]);
  if (Number.isFinite(n)) return n;
  const fromDate = String(data.dateGmt || data.dateLocal || '').match(/^(\d{4})/);
  return fromDate ? Number(fromDate[1]) : null;
}

/**
 * fixtures/README #12: Mulberry Panthers has no division ANYWHERE except
 * inside one game title ("… vs Mulberry Panthers Minors 10/4/25").
 *
 * Mining it is right; inventing it silently at full confidence is not. So the
 * squad is created at ~0.6 confidence with a warn the owner can act on.
 */
export function mineDivisionsFromGameTitles(teamCandidates, gameCandidates, ctx) {
  const needy = teamCandidates.filter(t => !t.division);
  if (!needy.length) return 0;
  let found = 0;

  const phrases = [];
  for (const g of gameCandidates) {
    for (const side of ['homeName', 'awayName', 'title']) {
      const text = g[side];
      if (text) phrases.push({ text: cleanField(text), game: g });
    }
  }

  for (const team of needy) {
    const teamNorm = normalizeName(stripAgeGroup(team.name) || team.name);
    if (!teamNorm) continue;
    for (const { text, game } of phrases) {
      const norm = normalizeName(text);
      if (!norm.startsWith(teamNorm) || norm === teamNorm) continue;
      const tail = text.slice(cleanField(stripAgeGroup(team.name) || team.name).length).trim();
      const parsed = parseAgeGroup(tail || text, { defaultSport: team.sport });
      if (!parsed.key) continue;
      team.division = parsed.raw && parsed.raw.trim() ? cleanField(parsed.label || tail || parsed.raw) : parsed.label;
      team.divisionConfidence = 0.6;
      team._divisionFromTitle = { title: game.title || text, key: parsed.key };
      found++;
      addIssue(ctx, {
        severity: 'warn', area: 'transform:teams', source_ref: team.source,
        message: `"${team.name}" has no division recorded anywhere; "${parsed.label || parsed.key}" was read out of the game title "${game.title || text}".`,
        suggested_fix: `Confirm ${team.name} plays ${parsed.label || parsed.key}. If not, set the division in out/review/ and re-run — the squad will be rebuilt, not duplicated.`,
        context: { division: parsed.key, evidence: game.title || text, confidence: 0.6 },
      });
      break;
    }
  }
  return found;
}

/* ------------------------------------------------------------------ emit */

export function emitOrganizations(bucket, resolvedOrgs, ctx) {
  const rows = [];
  for (const group of resolvedOrgs.resolved || []) {
    const c = group.canonical;
    const row = bucket.add('organizations', {
      ...withoutScratch(c),
      name: cleanField(c.name),
      slug: safeSlug(c.slug || c.name, 'organization'),
      kind: c.kind || 'league',
      city: cleanOrNull(c.city),
      state: stateCode(c.state),
      website: cleanOrNull(c.website),
      _source: sourcesOf(group, ctx),
      _confidence: group.confidence ?? 1,
      ...(group.members?.length > 1 ? { _mergedFrom: mergeRecords(group) } : {}),
    });
    if (row) rows.push(row);
  }
  return rows;
}

export function emitTeams(bucket, resolvedTeams, ctx) {
  const rows = [];
  for (const group of resolvedTeams.resolved || []) {
    const c = group.canonical;
    const row = bucket.add('teams', {
      ...withoutScratch(c),
      org_id: c.org_id ?? null,
      name: cleanField(c.name),
      slug: safeSlug(c.slug || c.name, 'team'),
      city: cleanOrNull(c.city),
      state: stateCode(c.state),
      color_primary: hexColor(c.color_primary),
      color_secondary: hexColor(c.color_secondary),
      abbr: cleanOrNull(c.abbr) || initials(c.name, 2) || null,
      logo_url: cleanOrNull(c.logo_url),
      home_venue: cleanOrNull(c.home_venue),
      _source: sourcesOf(group, ctx),
      _confidence: group.confidence ?? 1,
      ...(group.members?.length > 1 ? { _mergedFrom: mergeRecords(group) } : {}),
    });
    if (row) rows.push(row);
  }
  return rows;
}

export function emitSquads(bucket, resolvedSquads, ctx) {
  const rows = [];
  for (const group of resolvedSquads.resolved || []) {
    const c = group.canonical;
    if (!c.team_id) {
      addIssue(ctx, {
        severity: 'blocker', area: 'transform:squads', source_ref: sourcesOf(group, ctx)[0] || group.key,
        message: `A squad ("${c.division_label || c.slug}") has no team — it cannot be migrated.`,
        suggested_fix: 'Pick the team in out/review/ and re-run.',
      });
      continue;
    }
    const row = bucket.add('squads', {
      ...withoutScratch(c),
      team_id: c.team_id,
      division_label: cleanField(c.division_label) || c.division_norm?.key || 'Unspecified',
      division_norm: c.division_norm,
      season_year: c.season_year ?? null,
      gender: c.gender || 'unknown',
      sport: c.sport || ctx?.config?.site?.defaultSport || 'baseball',
      slug: safeSlug(c.slug || `${c.team_id}-${c.division_norm?.key || 'squad'}`, 'squad'),
      _source: sourcesOf(group, ctx),
      _confidence: group.confidence ?? 1,
    });
    if (row) rows.push(row);
  }
  return rows;
}

/* ------------------------------------------------------------------ helpers */

export function sourcesOf(group, ctx) {
  const refs = (group.members || [])
    .map(m => m.record?.source)
    .filter(Boolean);
  if (!refs.length) {
    return [{ system: 'manual', type: 'derived', id: String(group.key ?? 'unknown'), url: null }];
  }
  const merged = mergeSourceRefs(refs);
  return sourceList(merged);
}

function mergeRecords(group) {
  return (group.members || []).map(m => ({
    name: cleanField(m.record?.display || m.record?.name || m.record?.key || ''),
    score: typeof m.score === 'number' ? m.score : 1,
    source: m.record?.source ?? null,
    signals: m.signals ?? {},
    decidedBy: m.decidedBy ?? 'auto',
  })).filter(r => r.name);
}

/** Index of team-post id -> the resolve key, so a game's `home_team=101` resolves. */
export function buildTeamKeyIndex(teamCandidates) {
  const index = new Map();
  for (const t of teamCandidates) {
    if (t.source?.id !== undefined) index.set(String(t.source.id), t.key);
  }
  return index;
}

export { keyFor };
