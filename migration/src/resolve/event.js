/* ============================================================
   event.js — season vs tournament, and the rounds inside a tournament.

   GAMEPLAN §4: "seasons and tournaments were separate silos, teams appeared in
   both, and nothing linked." One `events` table with `kind` fixes it — but only
   if we can tell the two apart from the mess the site actually holds, where one
   tournament is a CPT and another is a taxonomy term.

   The tells:
     tournament — 2–4 day span, several games a day, one venue, and a name with
                  Classic / Invitational / Showdown / Cup / Shootout / Series /
                  Championship in it.
     season     — months long, weekly cadence, scattered venues, "Fall 2026".

   Tournaments are organised as ROUNDS and DAYS. Never a bracket tree.
   (GAMEPLAN §7.4: rounds/days plus a photo of the paper bracket.)
   ============================================================ */

import { cleanField, normalizeName, slugify, squish, bestMatch } from '../lib/text.js';
import { keyFor } from '../lib/ids.js';
import { parseDateRange, parseLoose, toDateKey, toIso, yearOf } from '../lib/dates.js';
import { TOURNAMENT_WORDS } from './org.js';
import {
  resolveConfig, addIssue, sourceKeyOf, decisionKey, makeConflict,
  round3, firstDefined, uniq, countUp, explainSignals,
} from './common.js';

export const SEASON_WORDS = Object.freeze([
  'season', 'regular season', 'league play', 'fall ball', 'spring ball',
  'fall', 'spring', 'summer', 'winter', 'league',
]);

/** A tournament runs at most this many days. Beyond it, it is a season. */
export const TOURNAMENT_MAX_SPAN_DAYS = 4;
/**
 * A span at least this long is a season, not a tournament. Three weeks: no
 * tournament runs that long, and a five-week league schedule (the shortest
 * real season in the fixture) must not be mistaken for one.
 */
export const SEASON_MIN_SPAN_DAYS = 21;

const DAY_MS = 86400000;

/**
 * @typedef {object} EventCandidate
 * @property {string} [key]
 * @property {string} name
 * @property {string} [description]
 * @property {string} [slug]
 * @property {'season'|'tournament'|null} [kindHint]
 * @property {string|null} [orgId]
 * @property {string} [orgName]
 * @property {number|null} [seasonYear]
 * @property {string} [datesText]      'Jun 27–29, 2026'
 * @property {string} [startDate]
 * @property {string} [endDate]
 * @property {string} [venue]
 * @property {string} [roundsText]     pipe-delimited rounds meta
 * @property {string} [bracketPhotoUrl]
 * @property {Array<{key?:string,dateIso?:string,venue?:string,roundLabel?:string}>} [games]
 * @property {object} [source]
 */

/**
 * @typedef {object} EventClassification
 * @property {'season'|'tournament'} kind
 * @property {number} confidence
 * @property {boolean} ambiguous
 * @property {object} signals
 */

/** Date facts about an event's games: span, cadence, per-day density, venue focus. */
export function gameShape(games, opts = {}) {
  const rows = (games || []).filter(g => g && g.dateIso);
  const shape = {
    gameCount: (games || []).length,
    datedCount: rows.length,
    spanDays: null,
    distinctDays: 0,
    maxGamesPerDay: 0,
    weeklyCadence: false,
    venueConcentration: null,
    firstDate: null,
    lastDate: null,
  };
  if (!rows.length) return shape;

  const tz = opts.timezone;
  const byDay = new Map();
  for (const g of rows) {
    const k = toDateKey(new Date(g.dateIso), tz);
    byDay.set(k, (byDay.get(k) || 0) + 1);
  }
  const days = [...byDay.keys()].sort();
  shape.distinctDays = days.length;
  shape.maxGamesPerDay = Math.max(...byDay.values());
  shape.firstDate = days[0];
  shape.lastDate = days[days.length - 1];
  shape.spanDays = Math.round((Date.parse(`${days[days.length - 1]}T00:00:00Z`) - Date.parse(`${days[0]}T00:00:00Z`)) / DAY_MS) + 1;

  if (days.length >= 3) {
    const gaps = [];
    for (let i = 1; i < days.length; i++) {
      gaps.push(Math.round((Date.parse(`${days[i]}T00:00:00Z`) - Date.parse(`${days[i - 1]}T00:00:00Z`)) / DAY_MS));
    }
    gaps.sort((a, b) => a - b);
    const median = gaps[Math.floor(gaps.length / 2)];
    shape.weeklyCadence = median >= 5 && median <= 10;
    shape.medianGapDays = median;
  }

  const venues = new Map();
  for (const g of rows) {
    const v = slugify(g.venue || '');
    if (!v) continue;
    venues.set(v, (venues.get(v) || 0) + 1);
  }
  if (venues.size) {
    shape.venueConcentration = round3(Math.max(...venues.values()) / rows.length);
    shape.distinctVenues = venues.size;
  }
  return shape;
}

/**
 * Season or tournament? Never throws; always returns a decision plus the
 * evidence, because a wrong call here puts a team's games in the wrong silo —
 * the failure this whole rebuild exists to undo.
 * @param {EventCandidate} input
 * @param {object} [opts]
 * @returns {EventClassification}
 */
export function classifyEvent(input, opts = {}) {
  const name = cleanField(input?.name ?? '');
  const desc = cleanField(input?.description ?? '');
  const nameHay = ` ${normalizeName(name)} `;
  const descHay = ` ${normalizeName(desc)} `;
  const signals = {};
  let score = 0;                                   // > 0.5 => tournament

  const tWord = TOURNAMENT_WORDS.find(w => nameHay.includes(` ${w} `));
  if (tWord) { score += 0.4; signals.tournamentWord = tWord; }

  if (/\b(19|20)\d{2}\b/.test(name)) { score += 0.15; signals.yearInName = true; }

  if (/\b\d+\s*-?\s*day\b/.test(descHay) || descHay.includes(' tournament ') || descHay.includes(' bracket ')) {
    score += 0.25; signals.descriptionSaysTournament = true;
  }

  const shape = input.shape || gameShape(input.games, opts);
  signals.shape = shape;

  const span = firstDefined(spanFromDates(input.startDate, input.endDate), shape.spanDays);
  if (span !== null) {
    signals.spanDays = span;
    if (span <= TOURNAMENT_MAX_SPAN_DAYS && (shape.gameCount >= 2 || input.roundsText)) { score += 0.3; signals.shortSpan = true; }
    if (span >= SEASON_MIN_SPAN_DAYS) { score -= 0.35; signals.longSpan = true; }
  }
  if (shape.maxGamesPerDay >= 2) { score += 0.2; signals.multipleGamesPerDay = shape.maxGamesPerDay; }
  if (shape.weeklyCadence) { score -= 0.25; signals.weeklyCadence = true; }
  if (shape.venueConcentration !== null && shape.venueConcentration >= 0.9 && shape.datedCount >= 3) {
    score += 0.15; signals.oneVenue = true;
  }
  if (input.roundsText) { score += 0.2; signals.roundsMeta = true; }
  if (input.bracketPhotoUrl) { score += 0.15; signals.bracketPhoto = true; }

  // Season words only count against it when nothing screams "tournament" —
  // "Lakeland Fall Classic" is a tournament that happens to be in the fall.
  if (!tWord) {
    const sWord = SEASON_WORDS.find(w => nameHay.includes(` ${w} `));
    if (sWord) { score -= 0.3; signals.seasonWord = sWord; }
  }

  if (input.kindHint === 'tournament') { score += 0.5; signals.kindHint = 'tournament'; }
  if (input.kindHint === 'season') { score -= 0.5; signals.kindHint = 'season'; }

  score = round3(Math.max(0, Math.min(1, score)));
  signals.tournamentScore = score;

  const kind = score >= 0.5 ? 'tournament' : 'season';
  const ambiguous = score > 0.35 && score < 0.65;
  const confidence = round3(ambiguous ? 0.6 : Math.min(1, 0.6 + Math.abs(score - 0.5)));
  return { kind, confidence, ambiguous, signals };
}

function spanFromDates(start, end) {
  if (!start || !end) return null;
  const a = Date.parse(start), b = Date.parse(end);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / DAY_MS) + 1;
}

/* ------------------------------------------------------------------ rounds */

/**
 * Rounds as WordPress stored them: one pipe-delimited string.
 *   'Round 1 · Sat Jun 27|Round 2 · Sat Jun 27|Semifinal · Sun Jun 28|Final · Mon Jun 29'
 * -> four rounds, day_index 0,0,1,2 (two rounds share Saturday), sort 0..3.
 * No bracket tree. Rounds and days, exactly as the owner asked.
 */
export function parseRoundsString(text, opts = {}) {
  const raw = cleanField(text);
  if (!raw) return [];
  const parts = raw.split(/\s*[|;\n]\s*/).map(s => squish(s)).filter(Boolean);
  const rows = parts.map((part, sort) => {
    const split = part.split(/\s*[·•]\s*|\s+[-–—]\s+/);
    const label = squish(split[0] || part);
    const dateText = split.length > 1 ? squish(split.slice(1).join(' ')) : '';
    const parsed = dateText ? parseLoose(dateText, opts) : null;
    return {
      label: label || part,
      raw: part,
      round_date: parsed ? parsed.iso : null,
      dayKey: parsed ? toDateKey(parsed.date, opts.timezone) : null,
      sort,
      day_index: null,
    };
  });
  assignDayIndexes(rows);
  dedupeLabels(rows);
  return rows;
}

/**
 * No rounds meta? Build them from the game dates: Day 1, Day 2, and a
 * Championship when the last day is a single game.
 */
export function roundsFromGames(games, opts = {}) {
  const dated = (games || []).filter(g => g?.dateIso);
  if (!dated.length) return [];

  const explicit = dated.filter(g => cleanField(g.roundLabel));
  if (explicit.length >= Math.max(1, Math.ceil(dated.length / 2))) {
    const seen = new Map();
    for (const g of explicit) {
      const part = cleanField(g.roundLabel);
      const split = part.split(/\s*[·•]\s*|\s+[-–—]\s+/);
      const label = squish(split[0] || part);
      if (seen.has(label)) continue;
      seen.set(label, {
        label, raw: part, round_date: g.dateIso,
        dayKey: toDateKey(new Date(g.dateIso), opts.timezone),
        sort: seen.size, day_index: null,
      });
    }
    const rows = [...seen.values()];
    assignDayIndexes(rows);
    return rows;
  }

  const byDay = new Map();
  for (const g of dated) {
    const k = toDateKey(new Date(g.dateIso), opts.timezone);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(g);
  }
  const days = [...byDay.keys()].sort();
  return days.map((k, i) => {
    const last = i === days.length - 1;
    const label = last && days.length >= 2 && byDay.get(k).length === 1 ? 'Championship' : `Day ${i + 1}`;
    return {
      label, raw: label, round_date: byDay.get(k)[0].dateIso, dayKey: k,
      sort: i, day_index: i,
    };
  });
}

function assignDayIndexes(rows) {
  const days = [...new Set(rows.map(r => r.dayKey).filter(Boolean))].sort();
  for (const r of rows) r.day_index = r.dayKey ? days.indexOf(r.dayKey) : null;
  return rows;
}

/** event_rounds natural key is (event_id, label) — a duplicate label is a lost round. */
function dedupeLabels(rows) {
  const seen = new Map();
  for (const r of rows) {
    const n = seen.get(r.label) || 0;
    seen.set(r.label, n + 1);
    if (n > 0) r.label = r.raw !== r.label ? r.raw : `${r.label} (${n + 1})`;
  }
  return rows;
}

/* ------------------------------------------------------------------ resolve */

/**
 * @param {EventCandidate[]} candidates
 * @param {object} ctx
 * @param {{decisions?:Map<string,object>}} [opts]
 * @returns {{resolved:Array, conflicts:Array, index:Map<string,string>, rounds:Array}}
 */
export function resolveEvents(candidates, ctx, opts = {}) {
  const cfg = resolveConfig(ctx);
  const decisions = opts.decisions || new Map();
  const tz = cfg.timezone;
  const conflicts = [];
  const index = new Map();
  const rounds = [];

  const prepared = (candidates || [])
    .filter(c => c && cleanField(c.name))
    .map(c => {
      const key = sourceKeyOf(c);
      const shape = gameShape(c.games, { timezone: tz });
      const decision = decisions.get(decisionKey('events:kind', slugify(c.slug || c.name)));
      const cls = classifyEvent({ ...c, shape }, { timezone: tz });
      if (decision?.action === 'season' || decision?.action === 'tournament') {
        cls.kind = decision.action; cls.confidence = 1; cls.ambiguous = false;
        cls.signals.humanDecision = decision.action;
      }
      return { ...c, key, shape, classification: cls, name: cleanField(c.name) };
    });

  // Cluster by (kind, normalized name) — the same tournament often arrives as
  // both a CPT and a taxonomy term.
  const groups = new Map();
  for (const p of prepared) {
    const gk = `${p.classification.kind}|${normalizeName(p.name)}`;
    if (!groups.has(gk)) groups.set(gk, []);
    groups.get(gk).push(p);
  }

  // A second pass merges near-identical names within the same kind
  // ("Winter Haven Classic 2026" / "Winter Haven Classic").
  const groupKeys = [...groups.keys()];
  const merged = new Map();
  for (const gk of groupKeys) {
    const [kind, name] = [gk.slice(0, gk.indexOf('|')), gk.slice(gk.indexOf('|') + 1)];
    let target = null;
    for (const existing of merged.keys()) {
      const [ek, en] = [existing.slice(0, existing.indexOf('|')), existing.slice(existing.indexOf('|') + 1)];
      if (ek !== kind) continue;
      const s = bestMatch(name, [en], { guards: false, limit: 1 })[0];
      if (s && s.score >= cfg.autoMerge) { target = existing; break; }
    }
    if (target) merged.get(target).push(...groups.get(gk));
    else merged.set(gk, [...groups.get(gk)]);
  }

  const resolved = [];
  for (const [gk, members] of merged) {
    const kind = gk.slice(0, gk.indexOf('|'));
    const name = members.map(m => m.name).sort((a, b) => b.length - a.length)[0];
    const slug = slugify(firstDefined(...members.map(m => m.slug)) || name);

    const range = resolveDateRange(members, tz);
    const seasonYear = firstDefined(
      ...members.map(m => m.seasonYear),
      range.start ? yearOf(new Date(range.start), tz) : null,
    );

    const canonical = {
      org_id: firstDefined(...members.map(m => m.orgId)) ?? null,
      kind,
      name,
      slug,
      start_date: range.start,
      end_date: range.end,
      venue: firstDefined(...members.map(m => m.venue)),
      bracket_photo_url: firstDefined(...members.map(m => m.bracketPhotoUrl)),
      season_year: seasonYear ?? null,
    };
    const ids = keyFor('events', canonical);
    canonical.id = ids.id;
    canonical.natural_key = ids.natural_key;

    const cls = members.map(m => m.classification).sort((a, b) => b.confidence - a.confidence)[0];

    if (kind === 'tournament') {
      const roundsText = firstDefined(...members.map(m => m.roundsText));
      const allGames = members.flatMap(m => m.games || []);
      const built = roundsText
        ? parseRoundsString(roundsText, { timezone: tz, referenceYear: seasonYear ?? undefined })
        : roundsFromGames(allGames, { timezone: tz });
      for (const r of built) {
        const row = { event_id: canonical.id, label: r.label, day_index: r.day_index, sort: r.sort, round_date: r.round_date };
        const rIds = keyFor('event_rounds', row);
        rounds.push({ ...row, id: rIds.id, natural_key: rIds.natural_key, _raw: r.raw });
      }
    }

    resolved.push({
      key: ids.natural_key,
      canonical,
      members: members.map(m => ({
        record: m, score: m.classification.confidence,
        signals: m.classification.signals, decidedBy: m.classification.signals.humanDecision ? 'review' : (members.length === 1 ? 'rule' : 'auto'),
      })),
      confidence: round3(Math.min(...members.map(m => m.classification.confidence))),
    });

    for (const m of members) index.set(m.key, ids.id);
    index.set(`name:${normalizeName(name)}`, ids.id);
    index.set(`slug:${slug}`, ids.id);
    if (canonical.org_id && seasonYear && kind === 'season') {
      index.set(`season:${canonical.org_id}|${seasonYear}`, ids.id);
    }
    countUp(ctx, `resolve:events:${kind}`);

    if (cls.ambiguous) {
      conflicts.push(makeConflict({
        id: decisionKey('events:kind', slug),
        area: 'resolve:events', reason: 'ambiguous-tie', record: members[0],
        question: `Is "${name}" a tournament or a season?`,
        options: [
          { label: 'tournament', key: 'tournament', score: cls.signals.tournamentScore, signals: cls.signals, blocked: false, reasons: [] },
          { label: 'season', key: 'season', score: round3(1 - cls.signals.tournamentScore), signals: cls.signals, blocked: false, reasons: [] },
        ],
        suggested: cls.kind,
        context: { explain: explainSignals(cls.signals), slug },
      }));
      addIssue(ctx, {
        severity: 'warn', area: 'resolve:events', source_ref: members[0].source || members[0].key,
        message: `"${name}" could be either a season or a tournament — migrated as a ${cls.kind}.`,
        suggested_fix: `Confirm in out/review/. Set DECISION=season or DECISION=tournament and re-run resolve.`,
        context: cls.signals,
      });
    }
  }

  return { resolved, conflicts, index, rounds };
}

function resolveDateRange(members, tz) {
  for (const m of members) {
    if (m.startDate && m.endDate) return { start: m.startDate, end: m.endDate };
  }
  for (const m of members) {
    if (m.datesText) {
      const r = parseDateRange(m.datesText, { timezone: tz });
      if (r) return { start: r.start, end: r.end };
    }
  }
  const dates = members.flatMap(m => (m.games || []).map(g => g.dateIso)).filter(Boolean).sort();
  if (dates.length) return { start: dates[0], end: dates[dates.length - 1] };
  return { start: null, end: null };
}

/* ------------------------------------------------------------------ assignment */

/**
 * Every game belongs to EXACTLY ONE event. A game that could plausibly belong
 * to two (its date sits inside a tournament that its season also covers) is
 * assigned to the best candidate AND flagged, because silently guessing is how
 * "where are my tournament games?" happened in the first place.
 *
 * @param {Array<{key?:string,source?:object,eventKey?:string,eventId?:string,
 *   dateIso?:string,venue?:string,squadIds?:string[],orgId?:string,seasonYear?:number}>} games
 * @param {{resolved:Array, index:Map}} events   the output of resolveEvents()
 * @returns {{assignments:Map<string,{eventId:string,score:number,signals:object}>, conflicts:Array}}
 */
export function assignGamesToEvents(games, events, ctx, opts = {}) {
  const cfg = resolveConfig(ctx);
  const tz = cfg.timezone;
  const decisions = opts.decisions || new Map();
  const assignments = new Map();
  const conflicts = [];

  const eventRows = events.resolved.map(e => ({
    id: e.canonical.id,
    kind: e.canonical.kind,
    name: e.canonical.name,
    slug: e.canonical.slug,
    orgId: e.canonical.org_id,
    seasonYear: e.canonical.season_year,
    start: e.canonical.start_date ? Date.parse(e.canonical.start_date) : null,
    end: e.canonical.end_date ? Date.parse(e.canonical.end_date) : null,
    squadIds: new Set(e.members.flatMap(m => (m.record.games || []).flatMap(g => g.squadIds || []))),
  }));

  for (const game of games || []) {
    const gKey = game.key || sourceKeyOf(game);
    const decision = decisions.get(decisionKey('games:event', gKey));
    if (decision?.action && events.index.has(`slug:${decision.action}`)) {
      assignments.set(gKey, { eventId: events.index.get(`slug:${decision.action}`), score: 1, signals: { humanDecision: true } });
      continue;
    }

    // 1. an explicit link in the source always wins
    const explicit = game.eventId
      || (game.eventKey ? events.index.get(game.eventKey) : null)
      || (game.eventSlug ? events.index.get(`slug:${slugify(game.eventSlug)}`) : null)
      || (game.eventName ? events.index.get(`name:${normalizeName(game.eventName)}`) : null);
    if (explicit) {
      assignments.set(gKey, { eventId: explicit, score: 1, signals: { explicitLink: true } });
      continue;
    }

    // 2. otherwise, score every event whose window contains the game
    const t = game.dateIso ? Date.parse(game.dateIso) : null;
    const options = [];
    for (const e of eventRows) {
      let score = 0;
      const signals = {};
      if (t !== null && e.start !== null) {
        const end = e.end ?? e.start;
        const within = t >= e.start - DAY_MS && t <= end + DAY_MS;
        if (within) { score += e.kind === 'tournament' ? 0.55 : 0.4; signals.inWindow = true; }
        else if (e.kind === 'season' && e.seasonYear && game.seasonYear === e.seasonYear) { score += 0.25; signals.sameSeasonYear = true; }
      } else if (e.kind === 'season' && e.seasonYear && game.seasonYear === e.seasonYear) {
        score += 0.3; signals.sameSeasonYear = true;
      }
      if (e.orgId && game.orgId && e.orgId === game.orgId) { score += 0.3; signals.sameOrg = true; }
      if (game.squadIds?.length && e.squadIds.size) {
        const hit = game.squadIds.filter(s => e.squadIds.has(s)).length;
        if (hit) { score += 0.2 * (hit / game.squadIds.length); signals.squadInEvent = hit; }
      }
      if (score > 0) options.push({ event: e, score: round3(Math.min(1, score)), signals });
    }

    options.sort((a, b) => b.score - a.score
      || (a.event.kind === 'tournament' ? -1 : 1)
      || String(a.event.slug).localeCompare(String(b.event.slug)));

    if (!options.length) {
      conflicts.push(makeConflict({
        id: decisionKey('games:event', gKey),
        area: 'resolve:events', reason: 'unbound', record: game,
        question: `Which event does "${game.title || gKey}" belong to?`,
        options: eventRows.slice(0, 5).map(e => ({ label: `${e.name} (${e.kind})`, key: e.slug, score: 0, signals: {}, blocked: false, reasons: [] })),
        suggested: '',
        context: { dateIso: game.dateIso ?? null },
      }));
      addIssue(ctx, {
        severity: 'warn', area: 'resolve:events', source_ref: game.source || gKey,
        message: `Game "${game.title || gKey}" does not fall inside any season or tournament — it needs an event before it can be sold.`,
        suggested_fix: 'Pick the event in out/review/, or let the pipeline file it under the default season for its league and year.',
        context: { dateIso: game.dateIso ?? null },
      });
      continue;
    }

    const top = options[0];
    assignments.set(gKey, { eventId: top.event.id, score: top.score, signals: top.signals });

    const rival = options[1];
    if (rival && top.score - rival.score < 0.15) {
      conflicts.push(makeConflict({
        id: decisionKey('games:event', gKey),
        area: 'resolve:events', reason: 'ambiguous-tie', record: game,
        question: `"${game.title || gKey}" could belong to two events — which one?`,
        options: options.slice(0, 5).map(o => ({
          label: `${o.event.name} (${o.event.kind})`, key: o.event.slug,
          score: o.score, signals: o.signals, blocked: false, reasons: [],
        })),
        suggested: top.event.slug,
        context: { chosen: top.event.slug, runnerUp: rival.event.slug },
      }));
      addIssue(ctx, {
        severity: 'warn', area: 'resolve:events', source_ref: game.source || gKey,
        message: `Game "${game.title || gKey}" fits both "${top.event.name}" and "${rival.event.name}" — filed under "${top.event.name}".`,
        suggested_fix: 'Confirm in out/review/. A game belongs to exactly one event.',
        context: { chosen: top.event.slug, runnerUp: rival.event.slug, scores: [top.score, rival.score] },
      });
    }
  }

  return { assignments, conflicts };
}

/**
 * The season every orphan game can fall back to: "Fall 2026 – Mid-Florida League".
 * Returns an EventCandidate, not a row — feed it back through resolveEvents().
 */
export function seasonCandidateFor({ orgId, orgName, seasonYear, sourceRef }) {
  const name = `${seasonYear ?? 'Unknown'} Season${orgName ? ` – ${orgName}` : ''}`;
  return {
    key: `synthetic|season|${orgId || 'none'}|${seasonYear ?? 'none'}`,
    name,
    slug: slugify(`${seasonYear ?? 'unknown'}-season-${orgName || 'gfn'}`),
    kindHint: 'season',
    orgId: orgId ?? null,
    orgName: orgName ?? null,
    seasonYear: seasonYear ?? null,
    source: sourceRef || { system: 'manual', type: 'season', id: `${orgId || 'none'}:${seasonYear ?? 'none'}` },
    _synthetic: true,
  };
}

export { uniq, toIso };
