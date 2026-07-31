/* ============================================================
   transform/events.js — seasons and tournaments, in ONE table.

   GAMEPLAN §4: "seasons and tournaments were separate silos, teams
   appeared in both, and nothing linked." On the old site a tournament
   is modelled two different ways in two different years — once as a
   `gfn_tournament` post, once as a term in the *league* taxonomy — and
   the film for the second kind is effectively unreachable.

   Both become `events` rows with `kind: 'tournament'`, both hang their
   squads off `event_squads`, and a tournament is organised as ROUNDS
   and DAYS with a photo of the paper bracket. Never a bracket tree.
   ============================================================ */

import { sourceKey } from '../lib/ids.js';
import { parseMoneyToCents } from '../lib/money.js';
import { parseDateRange, toIso, toDateKey, parseWpDate, yearOf } from '../lib/dates.js';
import { cleanField, slugify } from '../lib/text.js';
import {
  addIssue, cleanOrNull, firstNonEmpty, safeSlug, sourceRefOf, tzOf,
  withoutScratch, intOrNull,
} from './_common.js';
import { sourcesOf } from './teams.js';

/** Post types / titles that mean "this row is an event, not a game or a team". */
export const EVENT_TYPE_RE = /(tournament|tourney|event|season|showcase|classic|invitational|series|cup|shootout|championship)/i;

/**
 * A tournament/season post -> an EventCandidate for ../resolve/event.js.
 */
export function buildEventCandidate(rec, view, ctx) {
  const data = rec.data || {};
  const name = cleanField(data.title);
  if (!name) return null;
  const tz = tzOf(ctx);

  const datesText = cleanOrNull(view.get('event.dates'));
  const startRaw = view.get('event.start_date');
  const endRaw = view.get('event.end_date');

  return {
    key: sourceKey(rec.source, rec.type, rec.id),
    source: sourceRefOf(rec),
    name,
    slug: data.slug || slugify(name),
    description: cleanField(data.excerpt || data.content || ''),
    kindHint: /season|league play/i.test(`${rec.type} ${name}`) ? 'season'
      : EVENT_TYPE_RE.test(`${rec.type} ${name}`) ? 'tournament' : null,
    orgId: null,
    orgName: cleanOrNull(view.get('team.league')) || cleanOrNull(view.get('game.league')),
    seasonYear: yearFromText(name) ?? yearFromWp(data, tz),
    datesText,
    startDate: startRaw ? toIsoSafe(startRaw, tz) : null,
    endDate: endRaw ? toIsoSafe(endRaw, tz) : null,
    venue: cleanOrNull(view.get('event.venue')),
    roundsText: cleanOrNull(view.get('event.rounds')),
    bracketPhotoUrl: cleanOrNull(view.get('event.bracket_photo')),
    games: [],
    _passPriceCents: parseMoneyToCents(view.get('event.tournament_pass_price')),
    _teamPassPriceCents: parseMoneyToCents(view.get('event.team_pass_price')),
    _url: rec.url || data.link || null,
    _postId: String(rec.id),
  };
}

function yearFromText(s) {
  const m = String(s ?? '').match(/\b(19|20)\d{2}\b/);
  return m ? Number(m[0]) : null;
}

function yearFromWp(data, tz) {
  const d = parseWpDate(data.dateGmt, { timezone: tz, gmt: true }) || parseWpDate(data.dateLocal, { timezone: tz });
  return d ? yearOf(d, tz) : null;
}

function toIsoSafe(value, tz) {
  const d = parseWpDate(value, { timezone: tz });
  return d ? toIso(d, tz) : null;
}

const TOURNAMENT_WORD = /\b(tournament|tourney|classic|invitational|showdown|shootout|cup|series|championship|showcase|jamboree|festival)\b/i;
const DAYS_WORD = /\b(day|days|round|rounds|weekend|bracket|pool play)\b/i;

/**
 * fixtures/README #6: one of this site's tournaments does not live in a
 * tournament post type at all — it is a term in the LEAGUE taxonomy. Games
 * tagged with it look leagueless, so their film ends up in a season it never
 * belonged to and the owner asks "where are my tournament games?".
 *
 * The tell is a tournament word plus a year, or a description that talks about
 * days and rounds. Conservative on purpose: guessing wrong turns a real league
 * into an event.
 */
export function looksLikeTournamentTerm(name, description = '') {
  const n = String(name ?? '');
  if (!TOURNAMENT_WORD.test(n) && !TOURNAMENT_WORD.test(String(description))) return false;
  const hasYear = /\b(19|20)\d{2}\b/.test(n);
  return hasYear || DAYS_WORD.test(String(description)) || TOURNAMENT_WORD.test(n);
}

/**
 * fixtures/README #33: a date range written in prose ("Jun 27–29, 2026", en dash).
 * Returned separately so the caller can report a range it could not read
 * instead of silently producing an event with no dates.
 */
export function readDateRange(text, ctx) {
  if (!text) return null;
  const r = parseDateRange(text, { timezone: tzOf(ctx) });
  return r && r.start ? r : null;
}

/** Full ISO instant -> 'YYYY-MM-DD' as read in the site's timezone. */
export function dateOnly(value, ctx) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value);
  const d = parseWpDate(value, { timezone: tzOf(ctx) });
  return d ? toDateKey(d, tzOf(ctx)) : null;
}

/* ------------------------------------------------------------------ emit */

export function emitEvents(bucket, resolvedEvents, ctx) {
  const rows = [];
  for (const group of resolvedEvents.resolved || []) {
    const c = group.canonical;
    const row = bucket.add('events', {
      ...withoutScratch(c),
      org_id: c.org_id ?? null,
      kind: c.kind === 'tournament' ? 'tournament' : 'season',
      name: cleanField(c.name),
      slug: safeSlug(c.slug || c.name, 'event'),
      // The schema wants a calendar DAY here, not an instant — an event does not
      // start at 6pm, it starts on the 27th.
      start_date: dateOnly(c.start_date, ctx),
      end_date: dateOnly(c.end_date, ctx),
      venue: cleanOrNull(c.venue),
      bracket_photo_url: cleanOrNull(c.bracket_photo_url),
      season_year: c.season_year ?? null,
      _source: sourcesOf(group, ctx),
      _confidence: group.confidence ?? 1,
    });
    if (row) rows.push(row);
  }
  return rows;
}

/**
 * Rounds come from a pipe-delimited meta string when the site wrote one, and
 * otherwise from the games' own round labels. `day_index` groups rounds that
 * share a calendar day — two Saturday rounds are day 0, Sunday is day 1.
 */
export function emitEventRounds(bucket, resolvedEvents, ctx) {
  const rows = [];
  const byEvent = new Map();
  for (const r of resolvedEvents.rounds || []) {
    const event = (resolvedEvents.resolved || []).find(e => e.canonical.id === r.event_id);
    const row = bucket.add('event_rounds', {
      event_id: r.event_id,
      label: cleanField(r.label) || `Round ${(r.sort ?? 0) + 1}`,
      day_index: r.day_index ?? null,
      sort: r.sort ?? 0,
      round_date: dateOnly(r.round_date, ctx),
      _source: event ? sourcesOf(event, ctx) : [{ system: 'manual', type: 'round', id: String(r.event_id), url: null }],
      _confidence: r._raw?.confidence ?? 1,
    });
    if (!row) continue;
    rows.push(row);
    if (!byEvent.has(r.event_id)) byEvent.set(r.event_id, []);
    byEvent.get(r.event_id).push(row);
  }
  return { rows, byEvent };
}

/**
 * Which squads played in which event. This one table is the answer to the
 * owner's "where are my tournament games?" — a squad's page reads season AND
 * tournament rows from here, grouped.
 */
export function emitEventSquads(bucket, { events, games, explicitLinks = [], pricesByEvent = new Map() }, ctx) {
  const pairs = new Map();
  const noteFor = (eventId, squadId, via) => {
    const k = `${eventId}|${squadId}`;
    if (!pairs.has(k)) pairs.set(k, { event_id: eventId, squad_id: squadId, via: new Set() });
    pairs.get(k).via.add(via);
  };

  for (const g of games || []) {
    if (!g.event_id) continue;
    if (g.home_squad_id) noteFor(g.event_id, g.home_squad_id, 'game');
    if (g.away_squad_id) noteFor(g.event_id, g.away_squad_id, 'game');
  }
  for (const link of explicitLinks) {
    if (link.event_id && link.squad_id) noteFor(link.event_id, link.squad_id, link.via || 'term');
  }

  const eventById = new Map((events || []).map(e => [e.id, e]));
  const rows = [];
  for (const p of pairs.values()) {
    const prices = pricesByEvent.get(p.event_id) || {};
    const event = eventById.get(p.event_id);
    const row = bucket.add('event_squads', {
      event_id: p.event_id,
      squad_id: p.squad_id,
      tournament_pass_price_cents: prices.tournamentPassCents ?? null,
      team_pass_price_cents: prices.teamPassCents ?? null,
      seed: null,
      _source: event?._source ?? [{ system: 'manual', type: 'event_squad', id: `${p.event_id}:${p.squad_id}`, url: null }],
      _confidence: p.via.has('game') ? 1 : 0.9,
      _via: [...p.via].join('+'),
    });
    if (row) rows.push(row);
  }

  if (!rows.length && (events || []).length) {
    addIssue(ctx, {
      severity: 'warn', area: 'transform:events', source_ref: 'events',
      message: 'No squad could be tied to any event — every team page would show an empty schedule.',
      suggested_fix: 'Check that games resolved their home/away squads (out/review/) before re-running.',
    });
  }
  return rows;
}

/** Match a game's free-text round label to the round row it belongs to. */
export function buildRoundIndex(roundRows) {
  const index = new Map();
  for (const r of roundRows || []) {
    index.set(`${r.event_id}|${normalizeRound(r.label)}`, r.id);
  }
  return index;
}

export function normalizeRound(label) {
  return slugify(String(label ?? '').split(/[·|]/)[0] || label || '');
}

export function lookupRoundId(index, eventId, label) {
  if (!eventId || !label) return null;
  return index.get(`${eventId}|${normalizeRound(label)}`) ?? null;
}

/** Pass prices declared on the event post, keyed by the resolved event id. */
export function collectEventPrices(eventCandidates, resolvedEvents) {
  const out = new Map();
  for (const group of resolvedEvents.resolved || []) {
    for (const m of group.members || []) {
      const cand = eventCandidates.find(c => c.key === m.record?.key);
      if (!cand) continue;
      const cur = out.get(group.canonical.id) || {};
      out.set(group.canonical.id, {
        tournamentPassCents: firstNonEmpty(cur.tournamentPassCents, cand._passPriceCents),
        teamPassCents: firstNonEmpty(cur.teamPassCents, cand._teamPassPriceCents),
      });
    }
  }
  return out;
}

export { intOrNull };
