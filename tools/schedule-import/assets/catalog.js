/* ============================================================
   catalog.js — "what teams does GFN already have?"

   The importer matches against this. In Phase 1 it is one GET to
   /api/squads (see docs/SCHEDULE-INTAKE.md §7); today it is either
   the sample roster below, or a canonical bundle pasted/loaded from
   migration/out/canonical/ — the same shape either way.

   Team ids and squad ids are computed with the migration's own
   ids.keyFor(), so a squad created here and the same squad migrated out of
   WordPress land on the SAME uuid. That is what stops the importer from
   quietly duplicating a team the migration already brought over.
   ============================================================ */

import {
  keyFor, slugify, cleanField, parseAgeGroup, divisionNorm, canonicalLabel,
  resolveTeams, initials, normalizeName,
} from './gfn.js';

/**
 * The seed roster. Deliberately contains the collisions the owner called out:
 *   • Lakeland Dreadnaughts (high school) AND Lakeland Little League
 *     Dreadnaughts — same city, same mascot, different programs.
 *   • Winter Haven Storm with a 10U and a 12U squad — one team, two squads.
 *   • Hornets in two different cities.
 */
export const SAMPLE_ORGS = Object.freeze([
  { name: 'Mid-Florida Youth League', kind: 'league' },
  { name: 'Polk County Little League', kind: 'league' },
  { name: 'Polk County High School Athletics', kind: 'school' },
  { name: 'GameFilmNow Independent', kind: 'association' },
]);

export const SAMPLE_TEAMS = Object.freeze([
  {
    name: 'Lakeland Eagles', city: 'Lakeland', state: 'FL', league: 'Mid-Florida Youth League',
    venue: 'Bryant Stadium', colorPrimary: '#1e8a3c', colorSecondary: '#0b3d1a', abbr: 'LE',
    sport: 'football', squads: [{ division: '12U', season: 2026 }, { division: '10U', season: 2026 }],
  },
  {
    name: 'Winter Haven Storm', city: 'Winter Haven', state: 'FL', league: 'Mid-Florida Youth League',
    venue: 'Denison Stadium', colorPrimary: '#2563eb', colorSecondary: '#101d4d', abbr: 'WS',
    sport: 'football', squads: [{ division: '12U', season: 2026 }, { division: '10U', season: 2026 }],
  },
  {
    name: 'Auburndale Rams', city: 'Auburndale', state: 'FL', league: 'Mid-Florida Youth League',
    venue: 'Auburndale City Park', colorPrimary: '#dc2626', colorSecondary: '#5f1111', abbr: 'AR',
    sport: 'football', squads: [{ division: '10U', season: 2026 }],
  },
  {
    name: 'Lakeland Dreadnaughts', city: 'Lakeland', state: 'FL',
    league: 'Polk County High School Athletics', programType: 'High School',
    venue: 'Bryant Stadium', colorPrimary: '#111827', colorSecondary: '#6b7280', abbr: 'LD',
    sport: 'football', squads: [{ division: 'Varsity', season: 2026 }, { division: 'JV', season: 2026 }],
  },
  {
    name: 'Lakeland Little League Dreadnaughts', city: 'Lakeland', state: 'FL',
    league: 'Polk County Little League', programType: 'Little League',
    venue: 'Simpson Park', colorPrimary: '#b91c1c', colorSecondary: '#450a0a', abbr: 'LL',
    sport: 'baseball', squads: [{ division: '10U', season: 2026 }, { division: 'Majors', season: 2026 }],
  },
  {
    name: 'Bartow Yellow Jackets', city: 'Bartow', state: 'FL', league: 'Mid-Florida Youth League',
    venue: 'Bartow Municipal Field', colorPrimary: '#eab308', colorSecondary: '#3f2d02', abbr: 'BYJ',
    sport: 'football', squads: [{ division: '8th Grade', season: 2026 }],
  },
  {
    name: 'Chain O’ Lakes Chargers', city: 'Winter Haven', state: 'FL', league: 'Polk County Little League',
    programType: 'Little League', venue: 'Chain O’ Lakes Complex',
    colorPrimary: '#0284c7', colorSecondary: '#082f49', abbr: 'CC',
    sport: 'baseball', squads: [{ division: 'Coach Pitch', season: 2026 }],
  },
  {
    name: 'Mulberry Panthers', city: 'Mulberry', state: 'FL', league: 'Mid-Florida Youth League',
    venue: 'Mulberry Rec Complex', colorPrimary: '#7c3aed', colorSecondary: '#2e1065', abbr: 'MP',
    sport: 'baseball', squads: [{ division: 'Minors', season: 2026 }],
  },
  {
    name: 'Plant City Raiders', city: 'Plant City', state: 'FL',
    league: 'Polk County High School Athletics', programType: 'High School',
    venue: 'Raider Field', colorPrimary: '#0f766e', colorSecondary: '#042f2e', abbr: 'PCR',
    sport: 'football', squads: [{ division: 'JV', season: 2026 }, { division: 'Varsity', season: 2026 }],
  },
  {
    name: 'Haines City Hornets', city: 'Haines City', state: 'FL', league: 'Polk County Little League',
    programType: 'Little League', venue: 'Haines City Sports Complex',
    colorPrimary: '#f59e0b', colorSecondary: '#451a03', abbr: 'HCH',
    sport: 'baseball', squads: [{ division: 'Senior League', season: 2026 }],
  },
  {
    name: 'Lake Wales Hornets', city: 'Lake Wales', state: 'FL', league: 'Mid-Florida Youth League',
    venue: 'Lake Wales Municipal Park', colorPrimary: '#ca8a04', colorSecondary: '#422006', abbr: 'LWH',
    sport: 'football', squads: [{ division: '10U', season: 2026 }],
  },
  {
    name: 'Auburndale Bloodhounds', city: 'Auburndale', state: 'FL', league: null,
    venue: 'Auburndale City Park', colorPrimary: '#166534', colorSecondary: '#052e16', abbr: 'AB',
    sport: 'baseball', squads: [{ division: 'Majors', season: 2026 }],
  },
]);

const FALLBACK_ORG = 'GameFilmNow Independent';

export function orgIdFor(name) {
  return keyFor('organizations', { slug: slugify(name || FALLBACK_ORG) }).id;
}

/**
 * Build the match index once. `resolveTeams` is the migration's own clusterer,
 * so the guards (city mismatch, level conflict) are already in force here —
 * the catalog cannot silently collapse the two Dreadnaughts.
 *
 * @param {Array} teamRecords  SAMPLE_TEAMS shape
 * @param {object} ctx         from gfn.js makeCtx()
 */
export function buildCatalog(teamRecords, ctx) {
  const records = (teamRecords || []).filter(t => t && cleanField(t.name));

  const candidates = records.map((t, i) => ({
    key: `catalog|team|${i}`,
    name: t.name,
    city: t.city,
    state: t.state,
    league: t.league || null,
    orgId: orgIdFor(t.league),
    programType: t.programType || null,
    venue: t.venue || null,
    colorPrimary: t.colorPrimary,
    colorSecondary: t.colorSecondary,
    abbr: t.abbr,
    sport: t.sport || null,
    source: { system: 'catalog', type: 'team', id: String(i) },
  }));

  const { resolved, prepared, index } = resolveTeams(candidates, ctx, {});

  // Organizations, so a quick-created team's league is exportable too.
  const orgKinds = new Map(SAMPLE_ORGS.map(o => [normalizeName(o.name), o.kind]));
  const orgs = new Map();
  for (const t of records) {
    const name = cleanField(t.league) || FALLBACK_ORG;
    const slug = slugify(name);
    if (orgs.has(slug)) continue;
    const row = {
      name,
      slug,
      kind: orgKinds.get(normalizeName(name)) || (name === FALLBACK_ORG ? 'association' : 'league'),
      city: null,
      state: t.state || null,
      website: null,
      _source: { system: 'manual', type: 'schedule-import:org', id: slug, url: null },
      _confidence: t.league ? 1 : 0.5,
    };
    Object.assign(row, keyFor('organizations', row));
    orgs.set(slug, row);
  }

  const teams = [];
  const squads = [];
  const byTeamId = new Map();
  const squadIndex = new Map();
  const squadsByTeam = new Map();

  for (const group of resolved) {
    const t = group.canonical;
    const memberKeys = group.members.map(m => m.record.key);
    const sourceRecords = memberKeys
      .map(k => records[Number(String(k).split('|')[2])])
      .filter(Boolean);
    const prep = prepared.find(p => p.key === memberKeys[0]);

    const team = {
      id: t.id,
      natural_key: t.natural_key,
      org_id: t.org_id,
      name: t.name,
      slug: t.slug,
      city: t.city,
      state: t.state,
      color_primary: t.color_primary,
      color_secondary: t.color_secondary,
      abbr: t.abbr || initials(t.name, 2),
      home_venue: t.home_venue,
      league: sourceRecords[0]?.league || null,
      programType: sourceRecords[0]?.programType || null,
      level: prep?.levelProfile?.level || 'unknown',
      levelClass: prep?.levelProfile?.levelClass || null,
      sport: t._sport || sourceRecords[0]?.sport || 'baseball',
      _catalogKeys: memberKeys,
      _created: sourceRecords.some(r => r._created),
      _source: {
        system: 'manual',
        type: sourceRecords.some(r => r._created) ? 'schedule-import:new-team' : 'gfn:catalog',
        id: t.slug, url: null,
      },
      _confidence: group.confidence ?? 1,
    };
    teams.push(team);
    byTeamId.set(team.id, team);
    squadsByTeam.set(team.id, []);

    for (const rec of sourceRecords) {
      for (const s of rec.squads || []) {
        const ag = parseAgeGroup(s.division, { defaultSport: team.sport });
        const row = {
          team_id: team.id,
          division_label: s.division,
          division_norm: divisionNorm(ag),
          season_year: s.season ?? null,
          gender: ag.gender === 'unknown' ? 'unknown' : ag.gender,
          sport: team.sport,
          slug: slugify(`${team.name} ${canonicalLabel(ag) || s.division} ${s.season ?? ''}`),
          _source: {
            system: 'manual',
            type: s._created || rec._created ? 'schedule-import:new-squad' : 'gfn:catalog',
            id: `${team.slug}:${ag.key || s.division}`, url: null,
          },
          _confidence: ag.confidence || 0.8,
        };
        const ids = keyFor('squads', row);
        const squad = {
          ...row, ...ids,
          team, teamId: team.id, teamName: team.name,
          divisionLabel: canonicalLabel(ag) || s.division,
          divisionKey: ag.key,
          displayName: `${team.name} ${canonicalLabel(ag) || s.division}`.trim(),
          city: team.city, venue: team.home_venue, league: team.league,
          level: team.level, levelClass: ag.levelClass || team.levelClass,
        };
        if (squads.some(x => x.id === squad.id)) continue;
        squads.push(squad);
        squadsByTeam.get(team.id).push(squad);
        squadIndex.set(`key:${team.id}|${ag.key}|${s.season ?? ''}`, squad.id);
        squadIndex.set(`key:${team.id}|${ag.key}|`, squad.id);
      }
    }
  }

  const squadById = new Map(squads.map(s => [s.id, s]));
  return {
    teams, squads, prepared, index, byTeamId, squadById, squadsByTeam, squadIndex,
    records, organizations: [...orgs.values()],
  };
}

/**
 * Canonical rows for everything this session INVENTED — the quick-created teams
 * and the squads a team did not have yet. Anything already on GFN is left out:
 * re-sending a row that exists is harmless (same uuid, upsert) but noisy.
 */
export function newEntityRows(catalog, baselineIds = new Set()) {
  const strip = (row, keep) => Object.fromEntries(Object.entries(row).filter(([k]) => keep.includes(k)));
  const teams = catalog.teams
    .filter(t => t._created && !baselineIds.has(t.id))
    .map(t => strip(t, ['id', 'natural_key', 'org_id', 'name', 'slug', 'city', 'state',
      'color_primary', 'color_secondary', 'abbr', 'logo_url', 'home_venue', '_source', '_confidence']));
  const teamIds = new Set(teams.map(t => t.id));
  const squads = catalog.squads
    .filter(s => (teamIds.has(s.team_id) || s._source?.type === 'schedule-import:new-squad') && !baselineIds.has(s.id))
    .map(s => strip(s, ['id', 'natural_key', 'team_id', 'division_label', 'division_norm',
      'season_year', 'gender', 'sport', 'slug', '_source', '_confidence']));
  const orgIds = new Set(teams.map(t => t.org_id));
  const organizations = catalog.organizations.filter(o => orgIds.has(o.id) && !baselineIds.has(o.id));
  return { organizations, teams, squads };
}

/** Ids present before the user started editing — used as the diff baseline. */
export function snapshotIds(catalog) {
  return new Set([
    ...catalog.organizations.map(o => o.id),
    ...catalog.teams.map(t => t.id),
    ...catalog.squads.map(s => s.id),
  ]);
}

/**
 * Read a catalog out of a canonical bundle (migration/out/canonical/bundle.json
 * or the review bundle) so staff can match against the REAL post-migration data
 * instead of the sample roster.
 */
export function catalogFromBundle(bundle) {
  const teams = bundle?.entities?.teams || bundle?.teams || [];
  const squads = bundle?.entities?.squads || bundle?.squads || [];
  const orgs = bundle?.entities?.organizations || bundle?.organizations || [];
  const orgName = new Map(orgs.map(o => [o.id, o.name]));
  const byTeam = new Map();
  for (const s of squads) {
    if (!byTeam.has(s.team_id)) byTeam.set(s.team_id, []);
    byTeam.get(s.team_id).push({
      division: s.division_label || s.division_norm?.key || '',
      season: s.season_year ?? null,
    });
  }
  return teams.map(t => ({
    name: t.name,
    city: t.city, state: t.state,
    league: orgName.get(t.org_id) || null,
    programType: null,
    venue: t.home_venue,
    colorPrimary: t.color_primary, colorSecondary: t.color_secondary,
    abbr: t.abbr, sport: t._sport || 'baseball',
    squads: byTeam.get(t.id) || [],
  }));
}

/**
 * The squad a team does not have yet.
 *
 * "Bartow Yellow Jackets" exists; this schedule has them in Coach Pitch and GFN
 * only knows their 8th Grade squad. The TEAM identity is already settled, so
 * inventing the squad is safe — and it is the difference between the opponent
 * being a clickable GFN squad and being dead free text.
 *
 * The id comes from keyFor('squads'), so if the same squad is created twice, or
 * arrives later from the migration, it is the same row.
 */
export function ensureSquad(catalog, team, divisionText, seasonYear) {
  const ag = parseAgeGroup(divisionText, { defaultSport: team.sport });
  if (!ag.key) return null;
  const label = canonicalLabel(ag) || cleanField(divisionText);
  const row = {
    team_id: team.id,
    division_label: cleanField(divisionText),
    division_norm: divisionNorm(ag),
    season_year: seasonYear ?? null,
    gender: ag.gender === 'unknown' ? 'unknown' : ag.gender,
    sport: team.sport || 'baseball',
    slug: slugify(`${team.name} ${label} ${seasonYear ?? ''}`),
  };
  const ids = keyFor('squads', row);
  const existing = catalog.squadById.get(ids.id);
  if (existing) return existing;

  const squad = {
    ...row, ...ids,
    team, teamId: team.id, teamName: team.name,
    divisionLabel: label, divisionKey: ag.key,
    displayName: `${team.name} ${label}`.trim(),
    city: team.city, venue: team.home_venue, league: team.league,
    level: team.level, levelClass: ag.levelClass || team.levelClass,
    _source: { system: 'manual', type: 'schedule-import:new-squad', id: `${team.slug}:${ag.key}`, url: null },
    _confidence: ag.confidence || 0.8,
    _provisional: true,
  };
  catalog.squads.push(squad);
  catalog.squadById.set(squad.id, squad);
  if (!catalog.squadsByTeam.has(team.id)) catalog.squadsByTeam.set(team.id, []);
  catalog.squadsByTeam.get(team.id).push(squad);
  catalog.squadIndex.set(`key:${team.id}|${ag.key}|${seasonYear ?? ''}`, squad.id);
  catalog.squadIndex.set(`key:${team.id}|${ag.key}|`, squad.id);
  return squad;
}

/** A team the coach quick-created in the review grid, in catalog shape. */
export function newTeamRecord({
  name, city, state = 'FL', league = null, programType = null, division = '12U',
  season = new Date().getFullYear(), venue = null,
  colorPrimary = '#ffd200', colorSecondary = '#0a0a0c', sport = 'baseball',
}) {
  const clean = cleanField(name);
  return {
    name: clean,
    city: cleanField(city),
    state,
    league,
    programType,
    venue,
    colorPrimary,
    colorSecondary,
    abbr: initials(clean, 3).toUpperCase(),
    sport,
    squads: [{ division, season }],
    _created: true,
  };
}

/** Guard against creating a team that already exists under a different spelling. */
export function findNearDuplicate(name, catalog) {
  const n = normalizeName(name);
  return catalog.teams.find(t => normalizeName(t.name) === n) || null;
}
