/* ============================================================
   index.js — the resolve stage, in dependency order, plus the review queue.

        organizations  (tournaments-masquerading-as-leagues fall out here)
              ↓
            teams      (age never merges a team; level never merges two)
              ↓
           squads      (team × division × season)
              ↓
           events      (season vs tournament, rounds and days)
              ↓
            games      (matchup, home/away, one event each, dedupe)
              ↓
          products     (kind, then bind to game / squad / event)
              ↓
            users      (detect duplicates, never merge)

   Two outputs matter to the owner:

     1. the resolution maps, published into ctx.cache for transform
     2. the REVIEW QUEUE — everything below the auto-accept threshold, each with
        the top five candidates, the signals that fired, and a recommendation.

   A human's answer lands in `out/review/decisions.json` (or a DECISION column
   in a review CSV) and is re-applied on EVERY future run. That, plus the
   deterministic ids in lib/ids.js, is what makes re-running the pipeline safe
   instead of a duplicate-row factory.
   ============================================================ */

import { cleanField, normalizeName, slugify } from '../lib/text.js';
import { readJson, writeJson, listFiles, exists } from '../lib/fsx.js';
import { parse as parseCsv } from '../lib/csv.js';
import { readFile } from 'node:fs/promises';

import { resolveOrgs, lookupOrgId } from './org.js';
import { resolveTeams, lookupTeam } from './team.js';
import { resolveSquads, lookupSquad, normalizeSeason } from './squad.js';
import { resolveEvents, assignGamesToEvents, seasonCandidateFor } from './event.js';
import { dedupeGames, parseMatchup, decideHomeAway } from './game.js';
import { linkProducts } from './link-products.js';
import { resolveUsers } from './users.js';
import { parseAgeGroup, stripAgeGroup } from './age-group.js';
import { resolveConfig, addIssue, sourceKeyOf, round3, firstDefined, countUp } from './common.js';

export * from './age-group.js';
export {
  resolveOrgs, classifyOrg, lookupOrgId, expandOrgName, orgAcronym,
  TOURNAMENT_WORDS,
} from './org.js';
export { resolveTeams, scoreTeamPair, lookupTeam, TEAM_SIGNAL_WEIGHTS } from './team.js';
export { resolveSquads, lookupSquad, findSeasonContinuations } from './squad.js';
export {
  resolveEvents, classifyEvent, parseRoundsString, roundsFromGames,
  assignGamesToEvents, gameShape, seasonCandidateFor,
} from './event.js';
export {
  dedupeGames, parseMatchup, decideHomeAway, matchProductToGame,
  matchupKey, teamNameAffinity, MATCHUP_SEPARATORS,
} from './game.js';
export {
  linkProducts, resolveProductsToGames, classifyProduct, parsePassScope,
  KIND_SCOPE, UNKNOWN_KIND,
} from './link-products.js';
export { resolveUsers, normalizePhone, emailBase } from './users.js';
export { resolveConfig, decisionKey, explainSignals } from './common.js';

/** Answers a human is allowed to write in a DECISION cell. */
export const DECISION_ACTIONS = Object.freeze(['MERGE', 'SEPARATE', 'SKIP', 'LINK']);

/* ------------------------------------------------------------------ decisions */

/**
 * Load human overrides. Two sources, both supported on purpose:
 *   • out/review/decisions.json  — the durable record
 *   • out/review/*.csv DECISION  — what the owner actually edits in Excel
 * CSV answers are folded into the JSON so an answer given once is never asked
 * again, no matter how many times the CSVs get regenerated.
 *
 * @returns {Promise<Map<string, {action:string, kind?:string, note?:string,
 *   decidedBy?:string, decidedAt?:string, _fromCsv?:boolean}>>}
 */
export async function loadDecisions(ctx, opts = {}) {
  const out = new Map();
  const jsonPath = opts.path
    || ctx?.config?.review?.decisionsPath
    || (ctx?.out?.review ? ctx.out.review('decisions.json') : null);

  if (jsonPath && await exists(jsonPath)) {
    const doc = await readJson(jsonPath, {});
    const table = doc?.decisions && typeof doc.decisions === 'object' ? doc.decisions : doc;
    for (const [id, value] of Object.entries(table || {})) {
      if (!id || id.startsWith('//') || value === null || value === undefined) continue;
      out.set(id, typeof value === 'string' ? { action: value } : value);
    }
  }

  if (opts.includeCsv !== false && ctx?.out?.review) {
    for (const file of await listFiles(ctx.out.review(), { ext: '.csv' })) {
      let rows;
      try { rows = parseCsv(await readFile(file, 'utf8'), { headers: true }); } catch { continue; }
      for (const row of rows.rows ?? rows ?? []) {
        const id = row.id ?? row.ID ?? row.decision_id ?? row.DECISION_ID;
        const action = cleanField(row.DECISION ?? row.decision ?? '');
        if (!id || !action) continue;
        out.set(String(id), {
          action: DECISION_ACTIONS.includes(action.toUpperCase()) ? action.toUpperCase() : action,
          kind: row.KIND ?? row.kind ?? undefined,
          note: row.NOTE ?? row.note ?? undefined,
          decidedBy: row.DECIDED_BY ?? 'review-csv',
          _fromCsv: true,
        });
      }
    }
  }
  return out;
}

/** Write the merged decision table back so CSV answers survive a regeneration. */
export async function persistDecisions(ctx, decisions, opts = {}) {
  if (!ctx?.out?.review) return null;
  const path = opts.path || ctx.out.review('decisions.json');
  const table = {};
  for (const [id, value] of decisions) {
    const { _fromCsv, ...rest } = value;
    table[id] = { ...rest, decidedAt: rest.decidedAt || (ctx.now ? ctx.now.toISOString() : undefined) };
  }
  await writeJson(path, {
    '//': 'Human decisions for the resolve stage. Edited by hand or harvested from out/review/*.csv. Re-applied on every run.',
    version: 1,
    decisions: table,
  });
  return path;
}

/* ------------------------------------------------------------------ review queue */

/**
 * Turn conflicts into the queue a human works through.
 * Anything at or above `autoAccept` is applied and logged; anything below waits
 * for a person. Nothing is ever silently dropped.
 *
 * @returns {{queue:Array, autoAccepted:Array, byArea:Record<string,number>}}
 */
export function buildReviewQueue(conflicts, ctx, opts = {}) {
  const cfg = resolveConfig(ctx);
  const decisions = opts.decisions || new Map();
  const threshold = typeof opts.autoAccept === 'number' ? opts.autoAccept : cfg.autoAccept;

  const queue = [];
  const autoAccepted = [];
  const byArea = {};

  for (const c of conflicts || []) {
    const top = c.options?.[0];
    const score = top?.score ?? 0;
    const decided = decisions.get(c.id);
    const blocked = Boolean(top?.blocked) || c.reason === 'blocked';

    const entry = {
      id: c.id,
      area: c.area,
      reason: c.reason,
      question: c.question,
      subject: describeSubject(c.record),
      options: (c.options || []).slice(0, 5).map(o => ({
        label: o.label, key: o.key, score: o.score,
        signals: o.signals, blocked: Boolean(o.blocked),
        reasons: (o.reasons || []).map(r => r.why || r.code),
      })),
      signals: top?.signals ?? {},
      recommended: c.suggested ?? '',
      confidence: round3(score),
      context: c.context || {},
      status: decided ? 'decided' : (!blocked && score >= threshold && c.reason === 'below-auto-threshold' ? 'auto-accepted' : 'pending'),
      decision: decided ?? null,
    };

    byArea[c.area] = (byArea[c.area] || 0) + 1;
    if (entry.status === 'auto-accepted') autoAccepted.push(entry);
    queue.push(entry);
  }

  // Highest-impact first: blockers, then the least confident guesses.
  queue.sort((a, b) => rank(b) - rank(a) || a.confidence - b.confidence || a.id.localeCompare(b.id));
  return { queue, autoAccepted, byArea };
}

function rank(entry) {
  if (entry.status === 'decided') return -1;
  switch (entry.reason) {
    case 'unbound': return 5;
    case 'blocked': return 4;
    case 'missing-division': return 3;
    case 'ambiguous-tie': return 3;
    case 'below-auto-threshold': return 2;
    default: return 1;
  }
}

function describeSubject(record) {
  if (!record) return '';
  return cleanField(
    record.display || record.name || record.title || record.division_label
    || record.email || record.key || '',
  );
}

/* ------------------------------------------------------------------ orchestrate */

/**
 * @typedef {object} ResolveInput
 * @property {Array} [orgs]
 * @property {Array} [teams]
 * @property {Array} [squads]    omit to derive one squad per team candidate
 * @property {Array} [events]
 * @property {Array} [games]
 * @property {Array} [products]
 * @property {Array} [users]
 */

/**
 * Run the whole resolve stage.
 *
 * @param {ResolveInput} input
 * @param {object} ctx
 * @param {{decisions?:Map, persist?:boolean}} [opts]
 * @returns {Promise<object>} orgs/teams/squads/events/games/products/users +
 *   `review`, `maps` (what goes into ctx.cache) and `stats`.
 */
export async function resolveAll(input, ctx, opts = {}) {
  const cfg = resolveConfig(ctx);
  const log = ctx?.log?.child ? ctx.log.child('resolve') : ctx?.log;
  const decisions = opts.decisions || await loadDecisions(ctx);
  const conflicts = [];

  // ---- 1. organizations ---------------------------------------------------
  const orgs = resolveOrgs(input.orgs || [], ctx, { decisions });
  conflicts.push(...orgs.conflicts);
  log?.info?.('organizations resolved', { orgs: orgs.resolved.length, tournaments: orgs.tournaments.length });

  // ---- 2. teams -----------------------------------------------------------
  const teamCandidates = (input.teams || []).map(t => ({
    ...t,
    orgId: t.orgId ?? (t.league ? lookupOrgId(orgs.index, t.league, { allowFallback: false }) : null) ?? null,
  }));
  const teams = resolveTeams(teamCandidates, ctx, { decisions, orgIndex: orgs.index });
  conflicts.push(...teams.conflicts);
  const teamSlugById = new Map(teams.resolved.map(t => [t.canonical.id, t.canonical.slug]));
  log?.info?.('teams resolved', { teams: teams.resolved.length, from: teamCandidates.length });

  // ---- 3. squads ----------------------------------------------------------
  const squadCandidates = input.squads || deriveSquadCandidates(teams, cfg);
  const squads = resolveSquads(squadCandidates, ctx, { decisions, teamIndex: teams.index, teamSlugById });
  conflicts.push(...squads.conflicts);
  const squadsByTeam = new Map();
  for (const s of squads.resolved) {
    if (!squadsByTeam.has(s.canonical.team_id)) squadsByTeam.set(s.canonical.team_id, []);
    squadsByTeam.get(s.canonical.team_id).push(s);
  }
  log?.info?.('squads resolved', { squads: squads.resolved.length });

  // ---- 4. games: participants first, so events can use them ---------------
  const preparedByKey = new Map(teams.prepared.map(p => [p.key, p]));
  const gameCandidates = (input.games || []).map(g => resolveParticipants(g, {
    teams, squads, squadsByTeam, preparedByKey, teamSlugById, orgs, cfg, ctx,
  }));

  // ---- 5. events ----------------------------------------------------------
  const eventCandidates = [
    ...(input.events || []),
    ...orgs.tournaments.map(t => ({
      key: `tournament-term|${t.slug}`,
      name: t.name, slug: t.slug, description: t.description,
      kindHint: 'tournament', orgId: null,
      source: t.sources?.[0] ?? { system: 'manual', type: 'term', id: t.slug },
      games: gameCandidates
        .filter(g => matchesEventName(g, t.name, t.slug))
        .map(g => ({ key: g.key, dateIso: g.dateIso, venue: g.venue, roundLabel: g.roundLabel, squadIds: g.squadIds })),
    })),
    ...synthesizeSeasons(gameCandidates, input.events || [], orgs, cfg),
  ];
  const events = resolveEvents(eventCandidates, ctx, { decisions });
  conflicts.push(...events.conflicts);
  log?.info?.('events resolved', { events: events.resolved.length, rounds: events.rounds.length });

  // ---- 6. assign every game to exactly one event, then dedupe -------------
  const assigned = assignGamesToEvents(gameCandidates, events, ctx, { decisions });
  conflicts.push(...assigned.conflicts);
  for (const g of gameCandidates) {
    const a = assigned.assignments.get(g.key);
    if (a) { g.eventId = a.eventId; g._eventScore = a.score; g._eventSignals = a.signals; }
  }
  const games = dedupeGames(gameCandidates, ctx, { decisions });
  conflicts.push(...games.conflicts);
  attachGameNames(games, gameCandidates);
  log?.info?.('games resolved', { games: games.groups.length, deduped: games.duplicates });

  // ---- 7. products --------------------------------------------------------
  const gameIndexBySourceId = new Map();
  for (const group of games.groups) {
    for (const m of group.members) {
      const sid = m.record.source?.id ?? m.record.sourceId;
      if (sid !== undefined && sid !== null) {
        gameIndexBySourceId.set(String(sid), group.canonical.id ?? group.key);
      }
    }
  }
  const products = linkProducts(input.products || [], ctx, {
    games, teams, squads, events, teamSlugById, gameIndexBySourceId, decisions,
  });
  conflicts.push(...products.conflicts);
  log?.info?.('products linked', { products: products.bindings.size, unbound: products.unbound.length });

  // ---- 8. users (detect only) --------------------------------------------
  const users = resolveUsers(input.users || [], ctx, { decisions });
  conflicts.push(...users.conflicts);

  // ---- 9. review queue ----------------------------------------------------
  const review = buildReviewQueue(conflicts, ctx, { decisions });
  countUp(ctx, 'resolve:review', review.queue.filter(q => q.status === 'pending').length);

  const maps = {
    'resolve:orgs': orgs.index,
    'resolve:teams': teams.index,
    'resolve:squads': squads.index,
    'resolve:events': events.index,
    'resolve:games': games.index,
    // Keyed by BOTH the ids.sourceKey form and the bare Woo product id, so a
    // caller holding either one finds the binding.
    'resolve:products': new Map([...products.bindings].flatMap(([k, b]) => {
      const value = {
        game_id: b.game_id, squad_id: b.squad_id, event_id: b.event_id,
        kind: b.kind, score: b.score, confidence: b.confidence,
      };
      return b.product_source_id ? [[k, value], [String(b.product_source_id), value]] : [[k, value]];
    })),
    'resolve:users': users.index,
    'resolve:review': review.queue,
    'resolve:conflicts': conflicts,
  };
  if (ctx?.cache?.set) for (const [k, v] of Object.entries(maps)) ctx.cache.set(k, v);

  if (opts.persist !== false && [...decisions.values()].some(d => d._fromCsv)) {
    await persistDecisions(ctx, decisions);
  }

  const stats = {
    organizations: orgs.resolved.length,
    tournamentsFromLeagueTerms: orgs.tournaments.length,
    teams: teams.resolved.length,
    teamsIn: teamCandidates.length,
    squads: squads.resolved.length,
    events: events.resolved.length,
    eventRounds: events.rounds.length,
    games: games.groups.length,
    gamesDeduped: games.duplicates,
    products: products.bindings.size,
    productsUnbound: products.unbound.length,
    users: users.resolved.length,
    reviewPending: review.queue.filter(q => q.status === 'pending').length,
    autoAccepted: review.autoAccepted.length,
  };
  log?.info?.('resolve complete', stats);

  return { orgs, teams, squads, events, games, products, users, conflicts, review, maps, stats, decisions };
}

/* ------------------------------------------------------------------ helpers */

/** One squad per team candidate, from whatever division that record carried. */
function deriveSquadCandidates(teams, cfg) {
  const out = [];
  for (const group of teams.resolved) {
    for (const m of group.members) {
      const r = m.record;
      out.push({
        key: `${r.key}#squad`,
        source: r.source,
        teamId: group.canonical.id,
        divisionRaw: r.divisionRaw || '',
        divisionConfidence: r.divisionConfidence ?? 1,
        seasonYear: r.seasonYear ?? null,
        gender: r.gender,
        sport: r.sport || cfg.defaultSport,
        roster: r.roster || [],
      });
    }
  }
  return out;
}

/**
 * Resolve a game's two participants to squads.
 *
 * A name that does not resolve stays as `away_name_text` — GAMEPLAN §4:
 * "only squads with a GFN account are clickable/purchasable". Inventing a shell
 * team for every opponent pollutes search and breaks the "which teams are
 * actually on GFN?" answer, so we never do it.
 */
export function resolveParticipants(game, refs) {
  const { teams, squads, squadsByTeam, preparedByKey, orgs, cfg, ctx } = refs;
  const g = { ...game, key: game.key || sourceKeyOf(game) };

  // The title is parsed even when the source stored post-ID references, because
  // it is often the ONLY place a division was ever written down
  // (fixture mess #12: "…vs Mulberry Panthers Minors 10/4/25").
  if (g.title) {
    const m = parseMatchup(g.title);
    if (m.home) {
      const ha = decideHomeAway(m, {
        venue: g.venue,
        homeVenueOf: name => {
          const t = lookupTeam(name, teams.prepared, teams.index, ctx, { minScore: 0.8 });
          const row = teams.resolved.find(r => r.canonical.id === t.teamId);
          return row?.canonical.home_venue ?? null;
        },
      });
      g._titleHome = ha.home;
      g._titleAway = ha.away;
      g._matchupConfidence = ha.confidence;
      if (!g.homeName && !g.awayName) {
        g.homeName = ha.home;
        g.awayName = ha.away;
        g._matchupFrom = 'title';
      }
    }
  }

  for (const side of ['home', 'away']) {
    const refKey = g[`${side}TeamKey`];
    const nameText = g[`${side}Name`];
    let teamId = g[`${side}TeamId`] ?? (refKey ? teams.index.get(refKey) : null) ?? null;

    if (!teamId && nameText && !/^\s*(tbd|tba|bye|opponent)\s*$/i.test(nameText)) {
      const hit = lookupTeam(nameText, teams.prepared, teams.index, ctx, { minScore: cfg.autoAccept });
      if (hit.teamId && !hit.ambiguous) teamId = hit.teamId;
      else if (hit.ambiguous) {
        g[`_${side}Ambiguous`] = hit.options.map(o => o.label);
        addIssue(ctx, {
          severity: 'warn', area: 'resolve:games', source_ref: g.source || g.key,
          message: `"${nameText}" in game "${g.title || g.key}" matches ${hit.options.length} teams equally well — left as free text.`,
          suggested_fix: 'Pick the team in out/review/ so the game becomes clickable.',
          context: { candidates: hit.options.map(o => o.label) },
        });
      }
    }
    g[`${side}TeamId`] = teamId;

    if (teamId) {
      // Division hints, strongest first: an explicit field on the game, the
      // division on the very team record the game pointed at, then the name in
      // the game title.
      const divisionText = firstDefined(
        g[`${side}Division`],
        refKey ? preparedByKey?.get(refKey)?.divisionRaw : null,
        nameText || g[`_title${side === 'home' ? 'Home' : 'Away'}`] || null,
      );
      const divisionKey = parseAgeGroup(divisionText ?? '').key;
      const season = normalizeSeason(g.seasonYear ?? (g.dateIso ? Number(String(g.dateIso).slice(0, 4)) : null));

      let squadId = lookupSquad(squads.index, teamId, divisionText ?? '', season)
        ?? lookupSquad(squads.index, teamId, divisionText ?? '', null);

      // The team's squads were often created under a different season year than
      // the game (the team post predates the schedule). Same division, nearest
      // season is still the right squad — and far better than dropping the link.
      if (!squadId && divisionKey) {
        const sameDivision = (squadsByTeam.get(teamId) || [])
          .filter(s => s.canonical.division_norm.key === divisionKey);
        if (sameDivision.length) {
          sameDivision.sort((a, b) => seasonDistance(a, season) - seasonDistance(b, season));
          squadId = sameDivision[0].canonical.id;
          g[`_${side}SquadSeasonInferred`] = true;
        }
      }
      if (!squadId) {
        const list = squadsByTeam.get(teamId) || [];
        const sameSeason = list.filter(s => s.canonical.season_year === season);
        const pool = sameSeason.length ? sameSeason : list;
        if (pool.length === 1) { squadId = pool[0].canonical.id; g[`_${side}SquadInferred`] = true; }
        else if (pool.length > 1) {
          addIssue(ctx, {
            severity: 'warn', area: 'resolve:games', source_ref: g.source || g.key,
            message: `Game "${g.title || g.key}" names a team with ${pool.length} squads and no division — cannot tell which squad played.`,
            suggested_fix: 'Set the division on this game in out/review/ so the right squad gets the film.',
            context: { side, teamId, squads: pool.map(s => s.canonical.division_norm.key) },
          });
        }
      }
      g[`${side}SquadId`] = squadId ?? null;
    } else {
      g[`${side}SquadId`] = null;
    }
  }

  // Away side with no squad keeps its text. Home side without one is a blocker:
  // games.home_squad_id is NOT NULL in the canonical schema.
  if (!g.homeSquadId) {
    addIssue(ctx, {
      severity: 'blocker', area: 'resolve:games', source_ref: g.source || g.key,
      message: `Game "${g.title || g.key}" has no resolvable home squad — it cannot be migrated as a game.`,
      suggested_fix: 'Add the home team in out/review/, or confirm this row is not a game at all.',
      context: { homeName: g.homeName ?? null, awayName: g.awayName ?? null },
    });
  }
  if (!g.awaySquadId && g.awayName) g.awayNameText = cleanField(g.awayName);

  g.squadIds = [g.homeSquadId, g.awaySquadId].filter(Boolean);
  g.orgId = g.orgId ?? (g.league ? lookupOrgId(orgs.index, g.league, { allowFallback: false }) : null) ?? null;
  g.seasonYear = normalizeSeason(g.seasonYear ?? (g.dateIso ? Number(String(g.dateIso).slice(0, 4)) : null));
  return g;
}

/** Season events for (org, year) pairs the source never wrote down. */
function synthesizeSeasons(games, declaredEvents, orgs, cfg) {
  const declared = new Set(declaredEvents.map(e => `${e.orgId || ''}|${e.seasonYear ?? ''}`));
  const buckets = new Map();
  for (const g of games) {
    if (g.eventId || g.eventKey || g.eventSlug || g.eventName) continue;
    const orgId = g.orgId ?? orgs.index.get('__fallback__') ?? null;
    const year = g.seasonYear ?? null;
    const k = `${orgId || ''}|${year ?? ''}`;
    if (declared.has(k)) continue;
    if (!buckets.has(k)) buckets.set(k, { orgId, year, games: [] });
    buckets.get(k).games.push(g);
  }
  return [...buckets.values()].map(b => ({
    ...seasonCandidateFor({
      orgId: b.orgId, orgName: null, seasonYear: b.year,
    }),
    games: b.games.map(g => ({ key: g.key, dateIso: g.dateIso, venue: g.venue, roundLabel: g.roundLabel, squadIds: g.squadIds })),
  }));
}

function seasonDistance(squad, season) {
  if (season === null || squad.canonical.season_year === null) return 99;
  return Math.abs(squad.canonical.season_year - season);
}

function matchesEventName(game, name, slug) {
  const hay = normalizeName(`${game.title ?? ''} ${game.eventName ?? ''} ${game.eventSlug ?? ''} ${game.league ?? ''}`);
  return hay.includes(normalizeName(name)) || slugify(game.eventSlug || '') === slug
    || normalizeName(game.eventName || '') === normalizeName(name);
}

/** Carry the display names onto the deduped groups so products can match on them. */
function attachGameNames(games, candidates) {
  const byKey = new Map(candidates.map(c => [c.key, c]));
  for (const group of games.groups) {
    const rows = group.members.map(m => byKey.get(m.record.key)).filter(Boolean);
    group.canonical._homeName = firstDefined(...rows.map(r => r.homeName));
    group.canonical._awayName = firstDefined(...rows.map(r => r.awayName), group.canonical.away_name_text);
    group.names = [group.canonical._homeName, group.canonical._awayName].filter(Boolean);
  }
  return games;
}

export { sourceKeyOf };
