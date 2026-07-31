/* ============================================================
   transform/index.js — raw WordPress -> canonical GFN, in FK-safe order.

   The shape of the stage:

     out/raw/*.jsonl ─┐
                      ├─► field-map ─► views ─► candidates ─► ../resolve/
     site-fingerprint ┘                                          │
                                                                 ▼
                                     canonical entities  ◄── resolution maps
                                                                 │
                                                                 ▼
                                             out/canonical/*.jsonl (ENTITY_ORDER)

   Two invariants hold no matter what the source throws at us:

     • every emitted row's id is a pure function of its natural key, so a
       second run UPDATES instead of duplicating. That, not cleverness,
       is what fixes "it just did not convert / overwrite".
     • every ambiguous decision becomes an Issue for a human, never a
       silent guess. Real customer money and real customer accounts.
   ============================================================ */

import { readJsonl, writeJsonl, writeJson, exists } from '../lib/fsx.js';
import { cleanField, normalizeName } from '../lib/text.js';
import { ENTITY_ORDER } from '../../schema/types.js';
import { resolveAll } from '../resolve/index.js';

import { buildFieldMap, applyFieldMap } from './field-map.js';
import {
  EntityBucket, addIssue, countUp, logOf, nowIso, noteIdmap, sourceRefOf,
} from './_common.js';
import {
  buildOrgCandidates, buildTeamCandidate, mineDivisionsFromGameTitles,
  emitOrganizations, emitTeams, emitSquads, buildTeamKeyIndex,
} from './teams.js';
import {
  buildEventCandidate, emitEvents, emitEventRounds, emitEventSquads,
  buildRoundIndex, collectEventPrices, looksLikeTournamentTerm, EVENT_TYPE_RE,
} from './events.js';
import { buildGameCandidate, emitGames } from './games.js';
import { harvestMedia, verifyMediaLinks } from './media.js';
import { buildProductCandidate, emitProducts, windowIndex } from './products.js';
import { emitOrders } from './orders.js';
import {
  buildUserCandidate, foldByEmail, emitUsers, emitUserRoles, emitFamilyLinks,
  emitPlayerProfiles,
} from './users.js';
import { emitFollows, affinityFromMailingLists } from './follows.js';
import { emitRedirects, writeRedirectFiles } from './redirects.js';

export const descriptor = {
  name: 'transform',
  requires: ['extract', 'resolve'],
  writes: ENTITY_ORDER.filter(e => e !== 'idmap' && e !== 'migration_issues').map(e => `canonical/${e}.jsonl`),
};

/** Entities this stage owns. `idmap`/`migration_issues` belong to load + report. */
export const TRANSFORM_ENTITIES = Object.freeze(
  ENTITY_ORDER.filter(e => e !== 'idmap' && e !== 'migration_issues'),
);

const RAW_STREAMS = ['terms', 'users', 'posts', 'media', 'products', 'orders'];

/* ------------------------------------------------------------------ classify */

const TEAM_TYPE_RE = /(team|squad|roster|club)/i;
const GAME_TYPE_RE = /(game|match|contest|fixture|scrimmage)/i;

/**
 * What IS this post? fixtures/README #1: the site was rebuilt mid-life, so the
 * 2025 season lives in plain `post` rows with a category and the 2026 season
 * lives in a custom post type. Classifying on `post_type` alone silently drops
 * an entire era, which is total data loss dressed up as a clean run.
 *
 * @returns {'team'|'game'|'event'|'other'}
 */
export function classifyPost(rec, view) {
  const type = String(rec.type || '');
  const data = rec.data || {};
  const title = cleanField(data.title);
  const termNames = (data.terms || []).map(t => normalizeName(t.name || ''));

  const hasMatchup = view.has('game.home_team') || view.has('game.away_team') || view.has('game.away_text');
  const hasEventMeta = view.has('event.rounds') || view.has('event.dates') || view.has('event.bracket_photo');
  const hasTeamMeta = view.has('team.city') || view.has('team.division') || view.has('team.program_type')
    || view.has('team.color_primary') || view.has('team.venue');

  // 1. an unambiguous custom post type
  if (GAME_TYPE_RE.test(type)) return 'game';
  if (/(tournament|event|season|league)/i.test(type) && !TEAM_TYPE_RE.test(type)) return 'event';
  if (TEAM_TYPE_RE.test(type)) return 'team';

  // 2. content beats taxonomy: matchup meta means a game, whatever it is filed as
  if (hasMatchup) return 'game';
  if (hasEventMeta) return 'event';

  // 3. the category the old site filed it under
  if (termNames.includes('games') || termNames.includes('schedule')) return 'game';
  if (termNames.includes('teams') || termNames.includes('rosters')) return 'team';
  if (termNames.includes('tournaments') || termNames.includes('events')) return 'event';

  // 4. team-shaped meta with no matchup
  if (hasTeamMeta) return 'team';

  // 5. a title that reads as a matchup with a date on it
  if (/\s(?:vs\.?|v\.?|@|versus|at)\s/i.test(title) && /\d/.test(title)) return 'game';
  if (EVENT_TYPE_RE.test(title) && /\b(19|20)\d{2}\b/.test(title)) return 'event';

  return 'other';
}

/* ------------------------------------------------------------------ input */

async function readRawStreams(ctx) {
  const out = {};
  const missing = [];
  for (const name of RAW_STREAMS) {
    const path = ctx.out.raw(`${name}.jsonl`);
    out[name] = [];
    if (!(await exists(path))) { missing.push(name); continue; }
    for await (const rec of readJsonl(path, { onBadLine: bad => addIssue(ctx, {
      severity: 'warn', area: 'transform', source_ref: `${path}:${bad.lineNo}`,
      message: `A line in out/raw/${name}.jsonl is not valid JSON and was skipped.`,
      suggested_fix: 'Usually a crash mid-append. Re-run extract for this stream; it resumes and de-duplicates.',
    }) })) {
      out[name].push(rec);
    }
  }
  return { records: out, missing };
}

async function loadFingerprint(ctx) {
  const path = ctx.out.raw('site-fingerprint.json');
  if (!(await exists(path))) return null;
  try { return JSON.parse(await (await import('node:fs/promises')).readFile(path, 'utf8')); }
  catch { return null; }
}

/* ------------------------------------------------------------------ the stage */

/**
 * @param {object} ctx
 * @param {{only?:string[], write?:boolean}} [opts]
 * @returns {Promise<{counts:Record<string,number>, files:string[], summary:object}>}
 */
export async function runTransform(ctx, opts = {}) {
  const log = logOf(ctx, 'transform');
  await ctx.out.ensureAll?.();

  const { records, missing } = await readRawStreams(ctx);
  if (!records.posts.length && !records.products.length && !records.users.length) {
    addIssue(ctx, {
      severity: 'blocker', area: 'transform', source_ref: ctx.out.raw(),
      message: 'There is nothing in out/raw/ to transform.',
      suggested_fix: 'Run the extract stage first: `node src/cli/migrate.js extract` (add --source=fixtures to try it on the sample site).',
    });
    throw new Error('transform: out/raw/ is empty — run extract first');
  }
  if (missing.length) {
    addIssue(ctx, {
      severity: 'info', area: 'transform', source_ref: 'out/raw',
      message: `No raw file for: ${missing.join(', ')}. Those entities will be empty.`,
      suggested_fix: 'Normal when a source could not produce that stream (for example orders without WooCommerce credentials).',
    });
  }

  const fingerprint = await loadFingerprint(ctx);
  if (fingerprint) ctx.cache?.set?.('transform:fingerprint', fingerprint);

  // ---- 1. the adaptive field map ----------------------------------------
  const samples = [];
  for (const stream of RAW_STREAMS) {
    for (const rec of records[stream]) {
      if (rec.data?.meta) samples.push({ type: rec.type, meta: rec.data.meta });
    }
  }
  const fieldMap = await buildFieldMap(ctx, { fingerprint, samples });
  ctx.cache?.set?.('transform:field-map', fieldMap);

  // ---- 2. one view per record -------------------------------------------
  const viewOf = new Map();
  const view = rec => {
    if (!viewOf.has(rec)) viewOf.set(rec, applyFieldMap(fieldMap, rec.data || {}));
    return viewOf.get(rec);
  };

  // ---- 3. classify + build candidates ------------------------------------
  const teamCandidates = [];
  const gameRecords = [];
  const eventCandidates = [];
  let otherPosts = 0;

  for (const rec of records.posts) {
    if (rec.data?.status === 'auto-draft' || rec.data?.status === 'inherit') continue;
    const v = view(rec);
    const kind = classifyPost(rec, v);
    countUp(ctx, `transform:classified:${kind}`);
    if (kind === 'team') {
      const c = buildTeamCandidate(rec, v, ctx);
      if (c) teamCandidates.push(c);
    } else if (kind === 'game') {
      gameRecords.push(rec);
    } else if (kind === 'event') {
      const c = buildEventCandidate(rec, v, ctx);
      if (c) eventCandidates.push(c);
    } else {
      otherPosts++;
    }
  }
  log.info(`classified ${records.posts.length} post(s)`, {
    teams: teamCandidates.length, games: gameRecords.length, events: eventCandidates.length, other: otherPosts,
  });

  const teamKeyIndex = buildTeamKeyIndex(teamCandidates);
  const eventKeyIndex = new Map(eventCandidates.map(e => [e._postId, e.key]));

  // Tournament terms: hand the game its event by NAME so it is an explicit
  // link, not a date guess. See events.looksLikeTournamentTerm.
  const tournamentTermNames = new Set();
  for (const rec of records.terms) {
    const name = cleanField(rec.data?.name);
    if (name && looksLikeTournamentTerm(name, rec.data?.description)) tournamentTermNames.add(normalizeName(name));
  }

  const gameCandidates = [];
  const mediaByGameKey = new Map();
  for (const rec of gameRecords) {
    const v = view(rec);
    const c = buildGameCandidate(rec, v, ctx, { teamKeyIndex, eventKeyIndex });
    if (!c) continue;
    if (c.league && tournamentTermNames.has(normalizeName(c.league)) && !c.eventKey && !c.eventName) {
      c.eventName = c.league;
      c.league = null;
      addIssue(ctx, {
        severity: 'info', area: 'transform:events', source_ref: c.source,
        message: `"${c.title}" is filed under the league "${c.eventName}", which is really a tournament — the game was attached to the tournament instead of a season.`,
        suggested_fix: 'This is the "where are my tournament games?" fix. Confirm in out/review/ if the name is genuinely a league.',
      });
    }
    gameCandidates.push(c);
    mediaByGameKey.set(c.key, harvestMedia(ctx, { view: v, data: rec.data, sourceRef: c.source, hint: 'game' }));
  }

  // A game with no league of its own inherits its HOME TEAM's league. Without
  // this, half the schedule lands in a season that has no organisation on it.
  inheritLeagueFromHomeTeam(gameCandidates, teamCandidates, ctx);

  mineDivisionsFromGameTitles(teamCandidates, gameCandidates, ctx);

  const orgCandidates = buildOrgCandidates(records, ctx, {
    views: [...records.posts.map(r => [r, view(r)])],
  });

  const productCandidates = [];
  const nameByProductId = new Map(records.products.map(r => [String(r.id), cleanField(r.data?.name || r.data?.title)]));
  for (const rec of records.products) {
    const c = buildProductCandidate(rec, view(rec), ctx, { nameByProductId });
    if (c) productCandidates.push(c);
  }

  const rawUserCandidates = records.users.map(rec => buildUserCandidate(rec, view(rec), ctx));
  const userCandidates = foldByEmail(rawUserCandidates.filter(Boolean), ctx);

  // ---- 4. resolve --------------------------------------------------------
  const resolved = await resolveAll({
    orgs: orgCandidates,
    teams: teamCandidates,
    events: eventCandidates,
    games: gameCandidates,
    products: productCandidates.map(leanProduct),
    users: userCandidates.map(leanUser),
  }, ctx, opts.resolveOpts || {});
  log.info('resolve returned', resolved.stats);

  // ---- 5. emit, in ENTITY_ORDER ------------------------------------------
  const bucket = new EntityBucket(ctx);

  const orgRows = emitOrganizations(bucket, resolved.orgs, ctx);
  const userEmit = emitUsers(bucket, userCandidates, ctx);
  const teamRows = emitTeams(bucket, resolved.teams, ctx);
  const squadRows = emitSquads(bucket, resolved.squads, ctx);

  const squadsById = new Map(squadRows.map(s => [s.id, s]));
  const teamsById = new Map(teamRows.map(t => [t.id, t]));
  const squadsByTeamId = new Map();
  for (const s of squadRows) {
    if (!squadsByTeamId.has(s.team_id)) squadsByTeamId.set(s.team_id, []);
    squadsByTeamId.get(s.team_id).push(s);
  }

  // team POST id -> the squads it became, so a coach's `gfn_team_ids` scopes.
  const squadIdsByTeamPostId = new Map();
  for (const group of resolved.teams.resolved || []) {
    const squads = (squadsByTeamId.get(group.canonical.id) || []).map(s => s.id);
    for (const m of group.members || []) {
      const pid = m.record?.source?.id;
      if (pid !== undefined) squadIdsByTeamPostId.set(String(pid), squads);
    }
  }

  emitUserRoles(bucket, userCandidates, ctx, { squadIdsByTeamPostId });
  emitFamilyLinks(bucket, userCandidates, ctx, { byEmail: userEmit.byEmail });

  const eventRows = emitEvents(bucket, resolved.events, ctx);
  const { rows: roundRows } = emitEventRounds(bucket, resolved.events, ctx);
  const roundIndex = buildRoundIndex(roundRows);
  explainEvents(eventRows, eventCandidates, ctx);

  const candidatesByKey = new Map(gameCandidates.map(c => [c.key, c]));
  const filmByCandidateKey = mediaByGameKey;

  // Which games sell a stream / a recording? That comes from the STORE, and the
  // store's links are already decided (resolve bound every product before we got
  // here), so a game knows what it sells before its row is written.
  const streamProducts = new Set();
  const recordingProducts = new Set();
  for (const b of resolved.products.bindings.values()) {
    if (!b.game_id) continue;
    if (b.kind === 'live_stream' || b.kind === 'bundle') streamProducts.add(b.game_id);
    if (b.kind === 'recording' || b.kind === 'bundle') recordingProducts.add(b.game_id);
  }

  const gameEmits = emitGames(bucket, resolved.games, ctx, {
    candidatesByKey, roundIndex, filmByCandidateKey, streamProducts, recordingProducts,
  });
  const gameRows = gameEmits.map(g => g.row);
  const gamesById = new Map(gameRows.map(g => [g.id, g]));

  emitEventSquads(bucket, {
    events: eventRows,
    games: gameRows,
    pricesByEvent: collectEventPrices(eventCandidates, resolved.events),
  }, ctx);

  // ---- media -------------------------------------------------------------
  const mediaRows = [];
  for (const { row, members, film } of gameEmits) {
    for (const asset of film) {
      const m = bucket.add('media_assets', {
        game_id: row.id,
        kind: asset.kind,
        provider_id: asset.provider_id,
        url: asset.url,
        role: asset.role,
        duration_s: asset.duration_s ?? null,
        visibility: asset.visibility,
        start_offset_s: asset.start_offset_s ?? null,
        is_dead_link: Boolean(asset.is_dead_link),
        _source: (members.length ? members : [{ source: row._source }]).map(x => x.source).filter(Boolean),
        _confidence: asset._confidence ?? 1,
        _via: asset._via,
      });
      if (m) mediaRows.push(m);
    }
  }
  await verifyMediaLinks(ctx, mediaRows);

  // ---- products ----------------------------------------------------------
  const productEmit = emitProducts(bucket, productCandidates, resolved.products.bindings, ctx, {
    windowByGameId: windowIndex(gameRows, ctx),
  });

  // ---- orders + entitlements ---------------------------------------------
  const orderEmit = emitOrders(bucket, records.orders, ctx, {
    productsByPostId: productEmit.byPostId,
    usersByWpId: userEmit.byWpId,
    usersByEmail: userEmit.byEmail,
  });

  // ---- rosters -----------------------------------------------------------
  emitPlayerProfiles(bucket, userEmit.minors, ctx, {
    squadForUser: (candidate, row) => placePlayer(candidate, row, {
      orderEmit, gamesById, squadsById, squadIdsByTeamPostId, userEmit,
    }),
  });

  // ---- follows -----------------------------------------------------------
  emitFollows(bucket, ctx, {
    entitlements: orderEmit.entitlements,
    gamesById,
    squadsById,
    teamAffinity: [
      ...affinityFromMailingLists(teamCandidates, resolved.teams, userEmit.byEmail, ctx),
      ...coachAffinity(userCandidates, squadIdsByTeamPostId, squadsById),
    ],
  });

  // ---- redirects ---------------------------------------------------------
  const entities = Object.fromEntries(TRANSFORM_ENTITIES.map(e => [e, bucket.list(e)]));
  const redirectRows = emitRedirects(bucket, records, entities, ctx, {
    squadsByTeamId, squadsById, teamsById, gamesById,
  });
  const redirectFiles = opts.write === false ? [] : await writeRedirectFiles(redirectRows, ctx);

  // ---- 6. write ----------------------------------------------------------
  const files = [];
  const counts = {};
  for (const entity of TRANSFORM_ENTITIES) {
    const rows = bucket.list(entity);
    counts[entity] = rows.length;
    for (const row of rows) if (row.id) noteIdmap(ctx, entity, row);
    if (opts.write === false) continue;
    files.push(await writeJsonl(ctx.out.canonical(`${entity}.jsonl`), rows) >= 0
      ? ctx.out.canonical(`${entity}.jsonl`)
      : null);
  }

  const summary = {
    generatedAt: nowIso(ctx),
    runId: ctx.runId ?? null,
    counts,
    folded: bucket.folded,
    resolve: resolved.stats,
    money: orderEmit.money,
    fieldMap: {
      mapped: fieldMap.byKey.size,
      unmapped: fieldMap.unmapped,
      acfFieldKeys: fieldMap.acfFieldKeys.size,
      path: fieldMap.path,
    },
    classified: {
      teams: teamCandidates.length, games: gameCandidates.length,
      events: eventCandidates.length, other: otherPosts,
    },
    issues: {
      blocker: ctx.issues?.count?.('blocker') ?? null,
      warn: ctx.issues?.count?.('warn') ?? null,
      info: ctx.issues?.count?.('info') ?? null,
    },
    redirectFiles,
  };
  if (opts.write !== false) await writeJson(ctx.out.canonical('_transform-summary.json'), summary);

  log.info('transform done', counts);
  return { counts, files: files.filter(Boolean), summary, bucket, entities: Object.fromEntries(TRANSFORM_ENTITIES.map(e => [e, bucket.list(e)])) };
}

/* ------------------------------------------------------------------ helpers */

/** Only the fields ../resolve/link-products.js reads — conflicts go to CSV. */
function leanProduct(p) {
  return {
    key: p.key, source: p.source, name: p.name, slug: p.slug, url: p.url,
    priceCents: p.priceCents, type: p.type, parentId: p.parentId, parentName: p.parentName,
    categories: p.categories, virtual: p.virtual, downloadable: p.downloadable,
    attributes: p.attributes, gameId: p.gameId,
    meta: { _gfn_game_id: p.gameId ?? undefined },
  };
}

/** PII stays out of the resolve conflict records beyond what it needs. */
function leanUser(u) {
  return {
    key: u.key, source: u.source, email: u.email, phone: u.phoneRaw,
    displayName: u.displayName, firstName: u.firstName, lastName: u.lastName,
    passwordHash: u.passwordHash, wpUserId: u.wpUserId,
  };
}

/**
 * The old site has no `events` table at all: one tournament is a post type, one
 * is a taxonomy term, and seasons exist only as an idea. Whatever number of
 * events comes out the other end, the report has to be able to say in one
 * sentence where each one came from — so we say it here.
 */
function explainEvents(eventRows, eventCandidates, ctx) {
  if (!eventRows.length) return;
  const declared = new Set(eventCandidates.map(c => c.slug));
  const fromPosts = eventRows.filter(e => declared.has(e.slug));
  const tournaments = eventRows.filter(e => e.kind === 'tournament');
  const synthesized = eventRows.filter(e => !declared.has(e.slug));
  addIssue(ctx, {
    severity: 'info', area: 'transform:events', source_ref: 'events',
    message: `${eventRows.length} event(s): ${tournaments.length} tournament(s) (${fromPosts.length} from a real post/term) and ${eventRows.length - tournaments.length} season(s) built from the games themselves, because the old site never had a season record.`,
    suggested_fix: 'Rename any season that reads oddly on the new platform — the id is derived from its slug, so renaming it in out/review/ and re-running updates the row instead of duplicating it.',
    context: { events: eventRows.map(e => ({ kind: e.kind, name: e.name, synthesized: !declared.has(e.slug) })), synthesized: synthesized.length },
  });
}

/**
 * A game usually says nothing about which league it was played in — the TEAM
 * does. Copy it across before resolve builds seasons, so games land in the
 * organisation their home team actually belongs to.
 */
function inheritLeagueFromHomeTeam(gameCandidates, teamCandidates, ctx) {
  const byKey = new Map(teamCandidates.map(t => [t.key, t]));
  const byName = new Map();
  for (const t of teamCandidates) {
    const n = normalizeName(t.name);
    if (n && !byName.has(n)) byName.set(n, t);
  }
  let filled = 0;
  for (const g of gameCandidates) {
    if (g.league) continue;
    const team = (g.homeTeamKey && byKey.get(g.homeTeamKey))
      || (g.homeName && byName.get(normalizeName(g.homeName)))
      || null;
    if (!team?.league) continue;
    g.league = team.league;
    g._leagueFrom = `home team "${team.name}"`;
    filled++;
  }
  if (filled) {
    addIssue(ctx, {
      severity: 'info', area: 'transform:games', source_ref: 'games',
      message: `${filled} game(s) had no league recorded; each inherited the league its home team plays in.`,
      suggested_fix: 'No action needed — this is what puts the 2025 posts in the right season instead of an orphan one.',
    });
  }
  return filled;
}

/**
 * Where does this child play? Nothing on the old site says, so we use the only
 * honest evidence there is: what their parent bought. Low confidence, and it
 * raises a warn — see users.emitPlayerProfiles.
 */
function placePlayer(candidate, row, refs) {
  const { orderEmit, gamesById, squadsById, squadIdsByTeamPostId, userEmit } = refs;

  // 1. an explicit team reference on the account
  for (const pid of candidate.teamRefs || []) {
    const squads = squadIdsByTeamPostId.get(String(pid)) || [];
    if (squads.length === 1) return { squadId: squads[0], confidence: 0.9, why: `their account lists team #${pid}` };
  }

  // 2. their parent's purchases
  const parentRow = candidate.parentEmail ? userEmit.byEmail.get(candidate.parentEmail) : null;
  const owners = new Set([row?.id, parentRow?.id].filter(Boolean));
  const tally = new Map();
  for (const ent of orderEmit.entitlements) {
    if (!owners.has(ent.user_id)) continue;
    const squadIds = ent.scope_type === 'game'
      ? [gamesById.get(ent.scope_id)?.home_squad_id, gamesById.get(ent.scope_id)?.away_squad_id]
      : ent.scope_type === 'squad_season' ? [ent.scope_id] : [];
    for (const sid of squadIds.filter(Boolean)) tally.set(sid, (tally.get(sid) || 0) + 1);
  }
  const best = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
  if (best && squadsById.has(best[0])) {
    const squad = squadsById.get(best[0]);
    return {
      squadId: best[0], confidence: 0.5,
      why: `their ${parentRow ? 'parent' : 'account'} bought film for ${squad.division_label} (${best[1]} purchase${best[1] > 1 ? 's' : ''})`,
    };
  }
  return null;
}

/** A coach follows the teams he coaches. Not an inference — a fact on the account. */
function coachAffinity(userCandidates, squadIdsByTeamPostId, squadsById) {
  const out = [];
  for (const c of userCandidates) {
    if (!c._row) continue;
    for (const pid of c.teamRefs || []) {
      for (const squadId of squadIdsByTeamPostId.get(String(pid)) || []) {
        const teamId = squadsById.get(squadId)?.team_id;
        if (teamId) out.push({ user_id: c._row.id, team_id: teamId, why: 'coaches this team', confidence: 0.95 });
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ contract */

/**
 * CONTRACTS §4.3 — normalize ONE record using the resolution maps a previous
 * `runTransform` (or a separate `resolve` run) published into `ctx.cache`.
 *
 * Cross-record work — merging four Eagles posts into one team, assigning a game
 * to an event — cannot be done one record at a time, so this is the per-record
 * projection, not a substitute for the stage.
 *
 * Anything that still needs a cross-record decision comes back under a
 * `_`-prefixed DRAFT key (`_teamCandidate`, `_mediaDrafts`). Those are not
 * canonical rows: they have no id, no natural key and no foreign keys yet, and
 * naming them after a real entity would invite someone to write them out.
 *
 * @param {import('../../schema/types.js').RawRecord} raw
 * @param {object} ctx
 * @returns {{entities: Record<string, object[]>, issues: object[]}}
 */
export function normalize(raw, ctx) {
  const issues = [];
  const collector = { add: i => issues.push(i), count: () => issues.length, all: () => issues };
  const localCtx = { ...ctx, issues: collector };
  const fieldMap = ctx?.cache?.get?.('transform:field-map');
  if (!fieldMap) {
    issues.push({
      severity: 'blocker', area: 'transform', source_ref: sourceRefOf(raw),
      message: 'normalize() was called before the field map was built.',
      suggested_fix: 'Run runTransform(ctx) — it builds the field map and publishes it into ctx.cache — or call buildFieldMap(ctx) first.',
    });
    return { entities: {}, issues };
  }

  const v = applyFieldMap(fieldMap, raw.data || {});
  const bucket = new EntityBucket(localCtx);
  const entities = {};

  switch (classifyPost(raw, v)) {
    case 'team': {
      const c = buildTeamCandidate(raw, v, localCtx);
      if (c) entities._teamCandidate = [c];
      break;
    }
    case 'game': {
      const c = buildGameCandidate(raw, v, localCtx, {});
      if (c) {
        entities._gameCandidate = [c];
        entities._mediaDrafts = harvestMedia(localCtx, { view: v, data: raw.data, sourceRef: sourceRefOf(raw) });
      }
      break;
    }
    case 'event': {
      const c = buildEventCandidate(raw, v, localCtx);
      if (c) entities._eventCandidate = [c];
      break;
    }
    default: break;
  }
  for (const [k, rows] of Object.entries(bucket.counts())) entities[k] = bucket.list(k);
  return { entities, issues };
}

export {
  buildFieldMap, applyFieldMap, harvestMedia, emitOrders, emitFollows,
  emitRedirects, writeRedirectFiles, EntityBucket,
};
