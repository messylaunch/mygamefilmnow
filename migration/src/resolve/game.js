/* ============================================================
   game.js — matchup parsing, home/away, game dedupe, product->game matching.

   On the live site a single game can exist as:
     • a `gfn_game` CPT   (2026 era)
     • a plain `post` in the Games category  (2025 era)
     • one, two or three WooCommerce products whose ONLY link back to it is a
       string like "Eagles vs Storm Recording 7-17-25"

   Getting the matchup out of that string, deciding who was home, and collapsing
   the duplicates is what stops a parent's 2025 purchase from pointing at
   nothing on day one.
   ============================================================ */

import { cleanField, normalizeName, slugify, squish, bestMatch, tokenContainment } from '../lib/text.js';
import { keyFor } from '../lib/ids.js';
import { dateFromTitle, toDateKey, parseLoose } from '../lib/dates.js';
import { stripAgeGroup, parseAgeGroup } from './age-group.js';
import {
  resolveConfig, addIssue, sourceKeyOf, decisionKey, makeConflict,
  mascotToken, round3, firstDefined, countUp, explainSignals, uniq,
} from './common.js';

/** Separators an admin actually types between two team names. */
export const MATCHUP_SEPARATORS = Object.freeze([
  { id: 'at-symbol', re: /\s+@\s+/, away: 'left' },
  { id: 'at-word', re: /\s+at\s+/i, away: 'left' },
  { id: 'dash-vs-dash', re: /\s*[-–—]\s*vs\.?\s*[-–—]\s*/i, away: 'right' },
  { id: 'vs-dot', re: /\s+vs\.\s+/i, away: 'right' },
  { id: 'vs', re: /\s+vs\.?\s+/i, away: 'right' },
  { id: 'v-dot', re: /\s+v\.\s+/i, away: 'right' },
  { id: 'v', re: /\s+v\s+/i, away: 'right' },
  { id: 'versus', re: /\s+versus\s+/i, away: 'right' },
  { id: 'x', re: /\s+x\s+/i, away: 'right' },
]);

/** Words that are store copy or scheduling chrome, never part of a team name. */
export const NOISE_WORDS = new Set([
  'game', 'games', 'ticket', 'tickets', 'live', 'stream', 'livestream', 'streaming',
  'recording', 'recordings', 'replay', 'replays', 'vod', 'video', 'film', 'footage',
  'bundle', 'combo', 'pass', 'passes', 'addon', 'add', 'on', 'download', 'downloads',
  'highlight', 'highlights', 'mode', 'gfn', 'gamefilmnow', 'watch', 'buy', 'purchase',
  'final', 'finals', 'cancelled', 'canceled', 'postponed', 'rescheduled', 'ppd',
  'round', 'rd', 'semifinal', 'semifinals', 'quarterfinal', 'championship', 'day',
  'week', 'wk', 'season', 'presented', 'by', 'sponsored',
]);

const DATE_IN_TEXT = /\b\d{1,2}\s*[/.-]\s*\d{1,2}(?:\s*[/.-]\s*\d{2,4})?\b/g;

/* ------------------------------------------------------------------ matchup */

/**
 * @typedef {object} Matchup
 * @property {string|null} home        team name as written (division still attached)
 * @property {string|null} away
 * @property {string|null} separator   which rule fired
 * @property {boolean} awayIsLeft      true for "A @ B" — A travelled
 * @property {string|null} dateText
 * @property {number} confidence
 * @property {string} rest             what was thrown away (store copy, round label)
 */

/**
 * Pull "Team A vs Team B" out of a title or product name.
 * Handles: `A vs B` · `A vs. B` · `A v. B` · `A v B` · `A -vs- B` · `A @ B` ·
 * `A at B`, with any amount of store copy and a date bolted on either end.
 * @returns {Matchup}
 */
export function parseMatchup(title) {
  const raw = cleanField(title);
  const out = { home: null, away: null, separator: null, awayIsLeft: false, dateText: null, confidence: 0, rest: '' };
  if (!raw) return out;

  const dateHit = dateFromTitle(raw);
  if (dateHit) out.dateText = dateHit.matched;

  for (const sep of MATCHUP_SEPARATORS) {
    const m = raw.match(sep.re);
    if (!m) continue;
    const at = raw.indexOf(m[0]);
    const left = raw.slice(0, at);
    const right = raw.slice(at + m[0].length);
    const leftName = cleanSide(left, 'left');
    const rightName = cleanSide(right, 'right');
    if (!leftName || !rightName) continue;

    out.separator = sep.id;
    out.awayIsLeft = sep.away === 'left';
    out.home = out.awayIsLeft ? rightName : leftName;
    out.away = out.awayIsLeft ? leftName : rightName;
    out.rest = squish([leftOver(left, leftName), leftOver(right, rightName)].filter(Boolean).join(' | '));
    out.confidence = sep.id === 'v' || sep.id === 'x' ? 0.7 : 0.9;
    return out;
  }

  // No separator: a single-team product ("Chain O' Lakes Chargers — Recording 10/4/25").
  const single = cleanSide(raw, 'right');
  if (single) { out.home = single; out.confidence = 0.4; }
  return out;
}

/**
 * Strip store copy off one side of a matchup.
 * Noise prefixes the LEFT side ("Game Ticket — Dreadnaughts") and suffixes the
 * RIGHT side ("Storm — LIVE STREAM 7/17/25"), so the two sides scan in
 * opposite directions.
 */
export function cleanSide(text, side) {
  let s = cleanField(text).replace(DATE_IN_TEXT, ' ');
  s = s.replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?\b/gi, ' ');
  const chunks = s.split(/\s*[—–|(){}[\]]\s*|\s+-\s+|\s*:\s*/)
    .map(c => squish(c))
    .filter(Boolean)
    .filter(c => !isPureNoise(c));
  if (!chunks.length) return '';
  const pick = side === 'left' ? chunks[chunks.length - 1] : chunks[0];
  return squish(trimNoiseWords(pick));
}

function leftOver(original, kept) {
  const o = cleanField(original);
  return squish(o.replace(kept, ' '));
}

function isPureNoise(chunk) {
  const toks = normalizeName(chunk).split(' ').filter(Boolean);
  if (!toks.length) return true;
  return toks.every(t => NOISE_WORDS.has(t) || /^\d+$/.test(t));
}

/** Shave noise words off the ends only — never out of the middle of a name. */
function trimNoiseWords(s) {
  let toks = cleanField(s).split(/\s+/).filter(Boolean);
  const isNoise = t => NOISE_WORDS.has(normalizeName(t)) || /^[-–—:,]+$/.test(t);
  while (toks.length && isNoise(toks[0])) toks = toks.slice(1);
  while (toks.length && isNoise(toks[toks.length - 1])) toks = toks.slice(0, -1);
  return toks.join(' ');
}

/**
 * Decide home vs away.
 *   • `@` / `at` puts the LEFT team on the road — that is what the symbol means.
 *   • A venue that matches one team's home field overrides the text, because
 *     coaches type the matchup in whatever order they think of it.
 * @param {Matchup} matchup
 * @param {{venue?:string, homeVenueOf?:(name:string)=>string|null}} [ctxInfo]
 */
export function decideHomeAway(matchup, ctxInfo = {}) {
  const out = { home: matchup.home, away: matchup.away, source: matchup.awayIsLeft ? 'at-symbol' : 'word-order', confidence: matchup.confidence };
  const venue = slugify(ctxInfo.venue || '');
  if (!venue || !ctxInfo.homeVenueOf || !matchup.home || !matchup.away) return out;

  const homeVenue = slugify(ctxInfo.homeVenueOf(matchup.home) || '');
  const awayVenue = slugify(ctxInfo.homeVenueOf(matchup.away) || '');
  if (awayVenue && awayVenue === venue && homeVenue !== venue) {
    return { home: matchup.away, away: matchup.home, source: 'venue-match', confidence: Math.max(0.9, matchup.confidence), swapped: true };
  }
  if (homeVenue && homeVenue === venue) return { ...out, source: 'venue-match', confidence: Math.max(0.95, matchup.confidence) };
  return out;
}

/* ------------------------------------------------------------------ dedupe */

/**
 * @typedef {object} GameCandidate
 * @property {string} [key]
 * @property {string} [title]
 * @property {string} [slug]
 * @property {string} [url]
 * @property {string|null} [dateIso]
 * @property {boolean} [timeIsEstimated]
 * @property {string} [homeName]      free text, when the source stored names
 * @property {string} [awayName]
 * @property {string|null} [homeSquadId]
 * @property {string|null} [awaySquadId]
 * @property {string|null} [homeTeamId]
 * @property {string|null} [awayTeamId]
 * @property {string} [venue]
 * @property {string} [eventId]
 * @property {string} [roundId]
 * @property {string} [status]
 * @property {object} [source]
 */

/** Identity of a matchup, order-independent. Squad ids beat team ids beat names. */
export function matchupKey(game) {
  const pair = [
    game.homeSquadId || game.homeTeamId || normalizeName(stripAgeGroup(game.homeName || '')),
    game.awaySquadId || game.awayTeamId || normalizeName(stripAgeGroup(game.awayName || '')),
  ].filter(Boolean).map(String).sort();
  return pair.join('~');
}

/**
 * Collapse the same game arriving as a CPT, as a plain post, and as several
 * products. Same event + same day + same two squads = one game...
 * ...unless both rows carry a real, different time three or more hours apart,
 * which is a doubleheader and two genuinely separate games.
 *
 * @returns {{groups:Array, index:Map<string,string>, conflicts:Array, duplicates:number}}
 */
export function dedupeGames(candidates, ctx, opts = {}) {
  const cfg = resolveConfig(ctx);
  const tz = cfg.timezone;
  const decisions = opts.decisions || new Map();
  const buckets = new Map();
  const conflicts = [];
  let duplicates = 0;

  for (const raw of candidates || []) {
    if (!raw) continue;
    const key = raw.key || sourceKeyOf(raw);
    const dayKey = raw.dateIso ? toDateKey(new Date(raw.dateIso), tz) : '';
    const bk = `${raw.eventId || ''}|${dayKey}|${matchupKey(raw)}`;
    if (!buckets.has(bk)) buckets.set(bk, []);
    buckets.get(bk).push({ ...raw, key, dayKey });
  }

  const groups = [];
  const index = new Map();

  for (const [bk, members] of buckets) {
    // Split a doubleheader back out before anything merges.
    const lanes = splitDoubleheaders(members, ctx);
    lanes.forEach((lane, laneIdx) => {
      const forced = lane.map(m => decisions.get(decisionKey('games', m.key))).find(d => d?.action === 'SKIP');
      if (forced) {
        addIssue(ctx, {
          severity: 'info', area: 'resolve:games', source_ref: lane[0].source || lane[0].key,
          message: `Game "${lane[0].title || lane[0].key}" skipped by human decision.`,
          context: { decision: 'SKIP' },
        });
        return;
      }
      const primary = pickPrimaryGame(lane);
      if (lane.length > 1) duplicates += lane.length - 1;

      const canonical = {
        event_id: firstDefined(...lane.map(m => m.eventId)) ?? null,
        round_id: firstDefined(...lane.map(m => m.roundId)) ?? null,
        home_squad_id: firstDefined(...lane.map(m => m.homeSquadId)) ?? null,
        away_squad_id: firstDefined(...lane.map(m => m.awaySquadId)) ?? null,
        away_name_text: firstDefined(...lane.map(m => (m.awaySquadId ? null : m.awayName))) ?? null,
        starts_at: firstDefined(...lane.map(m => m.dateIso)) ?? null,
        time_is_estimated: lane.every(m => m.timeIsEstimated !== false) && lane.some(m => m.timeIsEstimated),
        venue: firstDefined(...lane.map(m => m.venue)) ?? null,
        status: firstDefined(...lane.map(m => m.status)) || 'scheduled',
        title: primary.title ?? null,
        slug: slugify(primary.slug || primary.title || bk),
      };
      if (lanes.length > 1 && laneIdx > 0) canonical.slug = `${canonical.slug}-${laneIdx + 1}`;

      let ids = null;
      if (canonical.event_id && canonical.home_squad_id && (canonical.away_squad_id || canonical.away_name_text)) {
        ids = keyFor('games', canonical);
        canonical.id = ids.id;
        canonical.natural_key = ids.natural_key;
      }

      const group = {
        key: ids ? ids.natural_key : `${bk}#${laneIdx}`,
        canonical,
        members: lane.map(m => ({
          record: m, score: m === primary ? 1 : 0.95,
          signals: { sameDay: Boolean(m.dayKey), matchup: matchupKey(m), postType: m.postType ?? null },
          decidedBy: lane.length === 1 ? 'rule' : 'auto',
        })),
        confidence: lane.length === 1 ? 1 : 0.95,
      };
      groups.push(group);
      for (const m of lane) index.set(m.key, group.canonical.id || group.key);
      if (lane.length > 1) {
        countUp(ctx, 'resolve:games:deduped', lane.length - 1);
        addIssue(ctx, {
          severity: 'info', area: 'resolve:games', source_ref: primary.source || primary.key,
          message: `${lane.length} source rows describe the same game ("${primary.title || primary.key}") — merged into one.`,
          suggested_fix: 'No action needed. All old permalinks will 301 to the single new page.',
          context: { sources: lane.map(m => m.key), postTypes: uniq(lane.map(m => m.postType)) },
        });
      }
    });
  }

  return { groups, index, conflicts, duplicates };
}

/** Same day, same two teams, but real clock times far apart => two games. */
function splitDoubleheaders(members, ctx) {
  const timed = members.filter(m => m.dateIso && m.timeIsEstimated !== true && !/T00:00/.test(m.dateIso));
  if (timed.length < 2) return [members];
  const sorted = timed.slice().sort((a, b) => Date.parse(a.dateIso) - Date.parse(b.dateIso));
  const lanes = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = lanes[lanes.length - 1];
    const gapH = (Date.parse(sorted[i].dateIso) - Date.parse(prev[prev.length - 1].dateIso)) / 3600000;
    if (gapH >= 3) lanes.push([sorted[i]]);
    else prev.push(sorted[i]);
  }
  if (lanes.length === 1) return [members];
  // Undated / midnight rows join the first lane — they cannot be placed better.
  const rest = members.filter(m => !timed.includes(m));
  lanes[0].push(...rest);
  addIssue(ctx, {
    severity: 'warn', area: 'resolve:games', source_ref: members[0].source || members[0].key,
    message: `Two games between the same teams on ${members[0].dayKey} start ${lanes.length > 2 ? 'hours' : 'hours'} apart — treated as a doubleheader, not a duplicate.`,
    suggested_fix: 'If it was really one game entered twice, merge it in out/review/.',
    context: { times: sorted.map(m => m.dateIso) },
  });
  return lanes;
}

/** Prefer the richest row: a CPT with a real time and a video beats a stub post. */
function pickPrimaryGame(lane) {
  return lane.slice().sort((a, b) => rank(b) - rank(a) || String(a.key).localeCompare(String(b.key)))[0];
}
function rank(g) {
  let r = 0;
  if (g.postType && g.postType !== 'post') r += 3;
  if (g.dateIso && g.timeIsEstimated !== true) r += 2;
  if (g.homeSquadId) r += 2;
  if (g.awaySquadId) r += 1;
  if (g.venue) r += 1;
  if (g.title) r += 1;
  return r;
}

/* ------------------------------------------------------------------ products */

/**
 * Match one Woo product back to the game it sells.
 *
 * fixtures/README §14 is the spec: trust `_gfn_game_id` first (confidence 1.0);
 * otherwise require BOTH a date and a team name to agree before auto-linking.
 * A merch item that matches a game grants a bogus entitlement, so "no game" is
 * a correct and common answer.
 *
 * @param {{name:string, meta?:object, gameId?:string}} product
 * @param {Array<{id?:string,key:string,canonical:object,names?:string[]}>} gameGroups
 * @returns {{gameId:string|null, score:number, signals:object, options:Array, explain:string}}
 */
export function matchProductToGame(product, gameGroups, ctx, opts = {}) {
  const cfg = resolveConfig(ctx);
  const tz = cfg.timezone;
  const name = cleanField(product?.name ?? '');
  const explicitId = product?.gameId
    ?? product?.meta?._gfn_game_id ?? product?.meta?.gfn_game_id ?? null;

  if (explicitId != null && String(explicitId) !== '') {
    const hit = (opts.gameIndex && opts.gameIndex.get(String(explicitId)))
      || gameGroups.find(g => g.members?.some(m => String(m.record?.sourceId ?? m.record?.source?.id) === String(explicitId)));
    const gameId = typeof hit === 'string' ? hit : hit?.canonical?.id ?? null;
    if (gameId) {
      return { gameId, score: 1, signals: { explicitMeta: `_gfn_game_id=${explicitId}` }, options: [], explain: `product meta names game ${explicitId}` };
    }
    addIssue(ctx, {
      severity: 'warn', area: 'resolve:products', source_ref: product.source || name,
      message: `Product "${name}" points at game ${explicitId}, which no longer exists.`,
      suggested_fix: 'Pick the right game in out/review/products-to-games.csv, or leave it unlinked.',
      context: { explicitId },
    });
  }

  const matchup = parseMatchup(name);
  const dateHit = dateFromTitle(name, { timezone: tz });
  const productDay = dateHit ? toDateKey(dateHit.date, tz) : null;
  const sides = [matchup.home, matchup.away].filter(Boolean);
  if (!sides.length) return { gameId: null, score: 0, signals: { noTeamInTitle: true }, options: [], explain: 'no team name in the product title' };

  const scored = [];
  for (const g of gameGroups) {
    const gameDay = g.canonical.starts_at ? toDateKey(new Date(g.canonical.starts_at), tz) : null;
    const signals = {};

    let dateScore = null;
    if (productDay && gameDay) {
      if (productDay === gameDay) dateScore = 1;
      else {
        const diff = Math.abs(Date.parse(`${productDay}T00:00:00Z`) - Date.parse(`${gameDay}T00:00:00Z`)) / 86400000;
        dateScore = diff <= 1 ? 0.6 : 0;
      }
      signals.date = dateScore;
      signals.dates = [productDay, gameDay];
    }

    const gameNames = [g.canonical._homeName || g.names?.[0], g.canonical._awayName || g.names?.[1] || g.canonical.away_name_text]
      .filter(Boolean);
    if (!gameNames.length) continue;

    const perSide = sides.map(s => Math.max(...gameNames.map(gn => teamNameAffinity(s, gn))));
    const teamBest = Math.max(...perSide, 0);
    const teamAvg = perSide.reduce((a, b) => a + b, 0) / perSide.length;
    signals.teamBest = round3(teamBest);
    signals.teamAvg = round3(teamAvg);

    // A one-sided title ("Chargers — Recording 10/4/25") can never be as sure as
    // a two-sided one, so it carries a standing discount.
    const teamScore = sides.length >= 2 ? teamAvg : teamBest * 0.9;

    let score = dateScore === null ? 0.35 * teamScore : 0.45 * dateScore + 0.55 * teamScore;
    if (dateScore === 0) score = Math.min(score, 0.3);
    scored.push({ group: g, score: round3(score), dateScore, teamBest, signals });
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  if (!top || top.score < cfg.review) {
    return {
      gameId: null, score: top?.score ?? 0,
      signals: top?.signals ?? {}, options: scored.slice(0, cfg.maxCandidates).map(toOption),
      explain: 'no game matched the title well enough',
    };
  }

  // Auto-link needs BOTH: the date agrees exactly and a team name really matches.
  const autoOk = top.dateScore === 1 && top.teamBest >= 0.8 && top.score >= cfg.autoAccept;
  const runnerUp = scored[1];
  const ambiguous = runnerUp && top.score - runnerUp.score < 0.05;

  return {
    gameId: autoOk && !ambiguous ? top.group.canonical.id ?? top.group.key : null,
    candidateId: top.group.canonical.id ?? top.group.key,
    score: top.score,
    ambiguous: Boolean(ambiguous),
    signals: top.signals,
    options: scored.slice(0, cfg.maxCandidates).map(toOption),
    explain: explainSignals(top.signals),
  };
}

function toOption(s) {
  return {
    label: s.group.canonical.title || s.group.canonical.slug,
    key: s.group.canonical.id ?? s.group.key,
    score: s.score, signals: s.signals, blocked: false, reasons: [],
  };
}

/**
 * How much does a product-title team fragment look like a game's team?
 * "Eagles" vs "Lakeland Eagles 12U" must score high — the store drops the city
 * and the division constantly — without letting "Eagles" match "Storm".
 */
export function teamNameAffinity(fragment, teamName) {
  const a = stripAgeGroup(cleanField(fragment)) || cleanField(fragment);
  const b = stripAgeGroup(cleanField(teamName)) || cleanField(teamName);
  if (!a || !b) return 0;
  const na = normalizeName(a), nb = normalizeName(b);
  if (na === nb) return 1;
  const row = bestMatch(a, [b], { guards: true, limit: 1 })[0];
  if (row?.blocked) return 0;
  let score = row?.score ?? 0;
  const ma = mascotToken(a), mb = mascotToken(b);
  if (ma && ma === mb) score = Math.max(score, 0.85 + 0.1 * tokenContainment(na, nb));
  return round3(Math.min(1, score));
}

export { parseAgeGroup, parseLoose };
