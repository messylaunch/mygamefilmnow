/* ============================================================
   transform/games.js — the game row, and every way a date can lie.

   Three things here are worth more than the rest of the file:

   1. TIME. WordPress stores `post_date` (site-local) and
      `post_date_gmt`. Change the timezone in Settings → General and
      the two disagree forever after. Silently picking one is how a
      6pm game becomes a 7pm game on the new site, so we prefer GMT
      (`dates.reconcileGmtAndLocal`) and raise a warn naming BOTH values.

   2. "00:00:00" MEANS NOBODY WROTE THE TIME DOWN. It does not mean the
      game started at midnight. Such a game keeps its date, gets
      `time_is_estimated: true`, and can never have a live-stream window
      — you cannot sell a stream that starts at an unknown time.

   3. AN OPPONENT WITHOUT A GFN ACCOUNT IS TEXT, NOT A TEAM. GAMEPLAN §4:
      only squads with a GFN account are clickable. Fabricating a shell
      team for "Kathleen Red Devils" pollutes search forever.
   ============================================================ */

import { sourceKey } from '../lib/ids.js';
import {
  reconcileGmtAndLocal, parseWpDate, toIso, tzParts, isValidWindow, parseLoose,
} from '../lib/dates.js';
import { cleanField, normalizeName, slugify, truncate } from '../lib/text.js';
import { parseMoneyToCents } from '../lib/money.js';
import {
  addIssue, cleanOrNull, firstNonEmpty, intOrNull, nowOf, safeSlug, sourceRefOf,
  tzOf, withoutScratch,
} from './_common.js';
import { sourcesOf } from './teams.js';
import { lookupRoundId } from './events.js';

const CANCELLED_RE = /^(cancel|canceled|cancelled|called|abandoned|forfeit|no[- ]contest)/i;
const POSTPONED_RE = /^(postpone|postponed|rain[- ]?out|rained[- ]?out|suspended|tbd)/i;

/* ------------------------------------------------------------------ dates */

/**
 * When did this game actually start?
 *
 * The post date pair is the primary record (it is what the old site rendered),
 * an explicit `game_date` meta field is the cross-check. Where they disagree we
 * keep the post pair and say so — a silent swap is exactly how the times drifted.
 *
 * @returns {{iso:string|null, timeIsEstimated:boolean, signals:object}}
 */
export function resolveGameTime(data, view, ctx) {
  const tz = tzOf(ctx);
  const signals = {};

  const rec = reconcileGmtAndLocal(data.dateLocal, data.dateGmt, { timezone: tz, prefer: 'gmt' });
  const metaRaw = firstNonEmpty(view.get('game.date'), view.get('game.time') ? null : null);
  const metaDate = metaRaw ? parseWpDate(metaRaw, { timezone: tz }) : null;

  let iso = rec.iso;
  let chosen = rec.chosen;
  if (rec.disagreementMinutes) {
    signals.gmtIso = rec.gmtIso;
    signals.localIso = rec.localIso;
    signals.disagreementMinutes = rec.disagreementMinutes;
  }

  // No post date at all: fall back to the meta field, then to the title.
  if (!iso && metaDate) { iso = toIso(metaDate, tz); chosen = 'meta'; signals.fromMeta = true; }
  if (!iso) {
    const fromTitle = parseLoose(data.title || '', { timezone: tz });
    if (fromTitle) { iso = fromTitle.iso; chosen = 'title'; signals.fromTitle = fromTitle.matched; }
  }

  let timeIsEstimated = !iso;
  if (iso) {
    const p = tzParts(new Date(iso), tz);
    const midnight = p.h === 0 && p.mi === 0 && p.s === 0;
    // Midnight local + a source string that literally says 00:00:00 = "no time recorded".
    const sourceSaysMidnight = /00:00:00/.test(String(data.dateLocal ?? '')) || /00:00:00/.test(String(metaRaw ?? ''));
    timeIsEstimated = midnight && (sourceSaysMidnight || !metaDate);
    if (timeIsEstimated) signals.noTimeRecorded = true;
  }

  // The meta field disagreeing with the post pair is worth knowing about, but
  // it never wins — see the header.
  if (metaDate && iso) {
    const delta = Math.round((metaDate.getTime() - new Date(iso).getTime()) / 60000);
    if (Math.abs(delta) > 1) signals.metaDisagreesMinutes = delta;
  }

  signals.chosen = chosen;
  return { iso, timeIsEstimated, signals };
}

/* ------------------------------------------------------------------ scores */

const RESULT_LETTER = /\b([WL])\b/;
/** Something in the text has to actually claim it is a result. */
const RESULT_MARKER = /\b(final|score|result|won|lost|beat|def\.?|defeated|[WL])\b/i;
/**
 * "7-24-25" is a DATE. Reading it as a 7–24 score is the classic own goal here.
 * But "21-14" is a SCORE, not a 21st month — so a two-part number pair is only
 * treated as a date when it could actually be one, and only when nothing in the
 * text claims to be reporting a result.
 */
const DATE_STRICT = /\b\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}\b/g;
const DATE_LOOSE = /\b(\d{1,2})\s*[/.-]\s*(\d{1,2})\b/g;

/**
 * Scores as coaches actually write them:
 *   "Final: Eagles 7, Storm 4."   "W 21–14"   "21-14 L"   "Final: 21 to 14"
 *
 * @param {string} text
 * @param {{homeName?:string, awayName?:string, requireMarker?:boolean}} [opts]
 *        requireMarker: refuse a bare numeric pair. Use it on titles, which are
 *        full of dates and never say "final".
 * @returns {{home:number|null, away:number|null, confidence:number, matched:string}|null}
 */
export function parseScore(text, { homeName, awayName, requireMarker = false } = {}) {
  const raw = cleanField(text);
  if (!raw) return null;

  // 1. named: "Eagles 7, Storm 4"
  if (homeName || awayName) {
    const named = [...raw.matchAll(/([A-Za-z][A-Za-z.'’ -]{1,40}?)\s+(\d{1,3})\b/g)]
      .map(m => ({ name: cleanField(m[1]), n: Number(m[2]), matched: m[0] }));
    if (named.length >= 2) {
      const hit = side => named.find(x => side && namesTouch(x.name, side));
      const h = hit(homeName), a = hit(awayName);
      if (h && a && h !== a) {
        return { home: h.n, away: a.n, confidence: 0.95, matched: `${h.matched} / ${a.matched}` };
      }
    }
  }

  // 2. numeric pair — but only after every date has been taken off the table,
  //    and only where the text claims to be reporting a result.
  let dateless = raw.replace(DATE_STRICT, ' ');
  const hasMarker = RESULT_MARKER.test(dateless);
  if (!hasMarker) {
    dateless = dateless.replace(DATE_LOOSE, (m, a, b) => (Number(a) <= 12 && Number(b) <= 31 ? ' ' : m));
  }
  if (requireMarker && !hasMarker) return null;
  const pair = dateless.match(/(\d{1,3})\s*(?:[-–—:]|\bto\b)\s*(\d{1,3})/i);
  if (!pair) return null;
  let home = Number(pair[1]);
  let away = Number(pair[2]);
  const letter = dateless.toUpperCase().match(RESULT_LETTER)?.[1] ?? null;
  if (letter === 'W' && home < away) [home, away] = [away, home];
  if (letter === 'L' && home > away) [home, away] = [away, home];
  return { home, away, confidence: letter ? 0.8 : 0.6, matched: pair[0] };
}

function namesTouch(a, b) {
  const A = normalizeName(a), B = normalizeName(b);
  if (!A || !B) return false;
  if (A === B) return true;
  const at = new Set(A.split(' ')), bt = B.split(' ');
  return bt.some(t => t.length > 3 && at.has(t));
}

/* ------------------------------------------------------------------ venue */

export function normalizeVenue(v) {
  let s = cleanField(v);
  if (!s) return null;
  s = s.replace(/\s*[-–—]\s*/g, ' — ').replace(/\s*,\s*/g, ', ').replace(/\s+/g, ' ').trim();
  if (s === s.toUpperCase() && /[A-Z]{4,}/.test(s)) {
    s = s.toLowerCase().replace(/\b([a-z])/g, (m, c) => c.toUpperCase());
  }
  return s || null;
}

/* ------------------------------------------------------------------ status */

/**
 * @param {object} o
 * @param {string|null} o.explicit    a `game_status` meta value
 * @param {string} o.postStatus       publish | draft | pending | private | trash
 * @param {string|null} o.startsAt
 * @param {boolean} o.hasFilm
 * @param {Date} o.now
 */
export function deriveStatus({ explicit, postStatus, startsAt, hasFilm, now }) {
  const ex = cleanField(explicit);
  if (ex) {
    if (CANCELLED_RE.test(ex)) return { status: 'cancelled', why: `game_status = "${ex}"` };
    if (POSTPONED_RE.test(ex)) return { status: 'scheduled', why: `game_status = "${ex}" — kept as scheduled` };
    const known = ['scheduled', 'live', 'processing', 'published', 'cancelled'];
    const hit = known.find(k => k === ex.toLowerCase());
    if (hit) return { status: hit, why: `game_status = "${ex}"` };
  }
  if (postStatus === 'trash') return { status: 'cancelled', why: 'post was in the trash' };

  const t = startsAt ? Date.parse(startsAt) : null;
  if (t === null || Number.isNaN(t)) {
    return { status: 'scheduled', why: 'no date recorded' };
  }
  if (t > now.getTime()) return { status: 'scheduled', why: 'starts in the future' };
  if (hasFilm) return { status: 'published', why: 'in the past and has film' };
  return { status: 'processing', why: 'in the past with no film attached yet' };
}

/* ------------------------------------------------------------------ candidate */

/**
 * A game post -> the candidate ../resolve/ needs. Home/away may arrive as post
 * IDs, as names, or only inside the title — all three are handed over, and
 * resolve decides which squad (if any) each side is.
 */
export function buildGameCandidate(rec, view, ctx, refs = {}) {
  const data = rec.data || {};
  const tz = tzOf(ctx);
  const title = cleanField(data.title);
  const { iso, timeIsEstimated, signals } = resolveGameTime(data, view, ctx);

  const homeRaw = view.get('game.home_team');
  const awayRaw = view.get('game.away_team');
  const awayText = cleanOrNull(view.get('game.away_text'));

  const side = (raw) => {
    const s = cleanField(raw);
    if (!s) return { key: null, name: null };
    if (/^\d+$/.test(s)) {
      const key = refs.teamKeyIndex?.get(s) ?? null;
      if (!key) {
        addIssue(ctx, {
          severity: 'warn', area: 'transform:games', source_ref: sourceRefOf(rec),
          message: `Game "${title}" points at team post #${s}, which no longer exists.`,
          suggested_fix: 'Either the team was deleted or it is in a post type the extractor did not read. Name the team in out/review/ so the game stays clickable.',
          context: { postId: s },
        });
      }
      return { key, name: null, postId: s };
    }
    return { key: null, name: s };
  };
  const home = side(homeRaw);
  const away = side(awayRaw);

  const eventRefRaw = cleanField(view.get('game.event_ref'));
  const eventKey = eventRefRaw && refs.eventKeyIndex ? (refs.eventKeyIndex.get(eventRefRaw) ?? null) : null;
  const league = firstNonEmpty(view.get('game.league'), termValue(data, /league|org|association|conference/i));

  const scores = readScores(view, data, { homeName: home.name, awayName: away.name, title });

  return {
    key: sourceKey(rec.source, rec.type, rec.id),
    source: sourceRefOf(rec),
    title,
    slug: data.slug || slugify(title),
    postType: rec.type,
    postStatus: data.status || 'publish',
    dateIso: iso,
    timeIsEstimated,
    venue: normalizeVenue(firstNonEmpty(view.get('game.venue'), null)),
    status: null,                               // derived in emitGames, once film is known
    roundLabel: cleanOrNull(view.get('game.round_label')),
    eventKey,
    eventName: eventKey ? null : cleanOrNull(view.get('game.event_ref')),
    league: league ? cleanField(league) : null,
    seasonYear: iso ? Number(String(iso).slice(0, 4)) : null,
    homeTeamKey: home.key,
    awayTeamKey: away.key,
    homeName: home.name,
    awayName: firstNonEmpty(away.name, awayText),
    homeDivision: cleanOrNull(view.get('game.division')),
    awayDivision: null,
    // scratch, consumed by emitGames
    _dateSignals: signals,
    _scores: scores,
    _explicitStatus: cleanOrNull(view.get('game.status')) || (truthy(view.get('game.is_cancelled')) ? 'cancelled' : null),
    _streamStart: isoOrNullLocal(view.get('game.stream_start'), tz),
    _streamEnd: isoOrNullLocal(view.get('game.stream_end'), tz),
    _streamPriceCents: parseMoneyToCents(view.get('game.stream_price')),
    _recordingPriceCents: parseMoneyToCents(view.get('game.recording_price')),
    _bundlePriceCents: parseMoneyToCents(view.get('game.bundle_price')),
    _awayText: awayText,
    _url: rec.url || data.link || null,
    _postId: String(rec.id),
  };
}

function truthy(v) {
  return /^(1|true|yes|on)$/i.test(String(v ?? '').trim());
}

function isoOrNullLocal(value, tz) {
  const d = parseWpDate(value, { timezone: tz });
  return d ? toIso(d, tz) : null;
}

function termValue(data, re) {
  const hit = (data.terms || []).find(t => re.test(String(t.taxonomy || '')));
  return hit ? cleanField(hit.name) : null;
}

function readScores(view, data, { homeName, awayName, title }) {
  const h = intOrNull(view.get('game.home_score'));
  const a = intOrNull(view.get('game.away_score'));
  if (h !== null || a !== null) return { home: h, away: a, confidence: 1, from: 'meta' };

  const sources = [
    ['score field', view.get('game.score_text'), false],
    ['content', data.content, false],
    // A title is mostly a date and two team names; it has to say "final" or
    // carry a W/L before a pair of numbers is treated as a score.
    ['title', title, true],
  ];
  for (const [where, text, requireMarker] of sources) {
    const parsed = parseScore(text, { homeName, awayName, requireMarker });
    if (parsed && parsed.home !== null && parsed.away !== null) {
      return { ...parsed, from: where };
    }
  }
  return { home: null, away: null, confidence: 0, from: null };
}

/* ------------------------------------------------------------------ emit */

/**
 * Turn resolve's game groups into canonical rows, adding everything resolve
 * has no business knowing: scores, stream windows, film-aware status, and the
 * round the game was played in.
 */
export function emitGames(bucket, resolvedGames, ctx, refs = {}) {
  const {
    candidatesByKey = new Map(), roundIndex = new Map(),
    filmByCandidateKey = new Map(), streamProducts = new Set(), recordingProducts = new Set(),
  } = refs;
  const now = nowOf(ctx);
  const products = ctx?.config?.products || {};
  const leadMin = Number(products.streamWindowLeadMinutes ?? 60);
  const tailMin = Number(products.streamWindowTailMinutes ?? 30);
  const gameMin = Number(products.assumedGameMinutes ?? 150);
  const rows = [];

  for (const group of resolvedGames.groups || []) {
    const c = group.canonical;
    const members = (group.members || []).map(m => candidatesByKey.get(m.record?.key)).filter(Boolean);
    const primary = members[0];
    if (!c.event_id || !c.home_squad_id) {
      addIssue(ctx, {
        severity: 'blocker', area: 'transform:games',
        source_ref: primary?.source ?? group.key,
        message: `Game "${c.title || group.key}" could not be migrated: ${!c.home_squad_id ? 'no home squad' : 'no event'}.`,
        suggested_fix: 'Resolve the missing link in out/review/ and re-run. The source row is untouched.',
        context: { event_id: c.event_id ?? null, home_squad_id: c.home_squad_id ?? null },
      });
      continue;
    }

    // ---- dates: report the GMT/local disagreement once per game ----------
    const signals = firstNonEmpty(...members.map(m => m._dateSignals)) || {};
    if (signals.disagreementMinutes) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:games', source_ref: primary?.source ?? group.key,
        message: `"${c.title || group.key}": the site's local time and its GMT time are ${Math.abs(signals.disagreementMinutes)} minutes apart (local ${signals.localIso}, GMT ${signals.gmtIso}). Migrated using the GMT value.`,
        suggested_fix: 'This happens when the WordPress timezone was changed after the post was written. Check one game against a real scorebook; if GMT is wrong, set redirects/site.timezone and re-run.',
        context: signals,
      });
    }

    const timeIsEstimated = members.length ? members.every(m => m.timeIsEstimated) : Boolean(c.time_is_estimated);
    if (timeIsEstimated && c.starts_at) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:games', source_ref: primary?.source ?? group.key,
        message: `"${c.title || group.key}" has a date but no start time — nobody wrote one down.`,
        suggested_fix: 'Add the real start time in out/review/games-missing-time.csv. Until then the game cannot sell a live stream, because a stream window needs a real start.',
        context: { starts_at: c.starts_at },
      });
    }

    // ---- film -------------------------------------------------------------
    const film = members.flatMap(m => filmByCandidateKey.get(m.key) || []);
    const hasFilm = film.some(a => (a.role === 'full_recording' || a.role === 'live_stream' || a.role === 'highlight') && !a.is_dead_link);
    const isPast = c.starts_at ? Date.parse(c.starts_at) < now.getTime() : false;

    // ---- status -----------------------------------------------------------
    const explicit = firstNonEmpty(...members.map(m => m._explicitStatus));
    const postStatus = firstNonEmpty(...members.map(m => m.postStatus)) || 'publish';
    const { status, why } = deriveStatus({ explicit, postStatus, startsAt: c.starts_at, hasFilm, now });
    if (status === 'cancelled') {
      addIssue(ctx, {
        severity: 'info', area: 'transform:games', source_ref: primary?.source ?? group.key,
        message: `"${c.title || group.key}" is migrated as CANCELLED (${why}). Any refund on it keeps its context.`,
        suggested_fix: 'No action needed. Skipping cancelled games is what loses the answer to "why did I get money back?".',
      });
    }

    // ---- stream window ----------------------------------------------------
    const explicitStart = firstNonEmpty(...members.map(m => m._streamStart));
    const explicitEnd = firstNonEmpty(...members.map(m => m._streamEnd));
    const sellsStream = Boolean(explicitStart || explicitEnd
      || members.some(m => m._streamPriceCents !== null)
      || streamProducts.has(group.canonical.id));

    let windowStart = explicitStart;
    let windowEnd = explicitEnd;
    // A window is only INVENTED for a game that has not happened yet. Making one
    // up for a game played last August would put a live stream back on sale for
    // something nobody can ever watch live.
    if (!windowStart && !windowEnd && sellsStream && c.starts_at && !timeIsEstimated && !isPast) {
      const t = Date.parse(c.starts_at);
      windowStart = toIso(new Date(t - leadMin * 60000), tzOf(ctx));
      windowEnd = toIso(new Date(t + (gameMin + tailMin) * 60000), tzOf(ctx));
    }
    if (windowStart && !windowEnd && c.starts_at) {
      windowEnd = toIso(new Date(Date.parse(c.starts_at) + (gameMin + tailMin) * 60000), tzOf(ctx));
    }
    const windowOk = isValidWindow(windowStart, windowEnd);
    if ((windowStart || windowEnd) && !windowOk) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:games', source_ref: primary?.source ?? group.key,
        message: `"${c.title || group.key}" has a live-stream window that ends before it starts (${windowStart} → ${windowEnd}). The stream is switched off rather than sold with a broken window.`,
        suggested_fix: 'Fix the stream_start / stream_end values at the source, or leave it off if the game is over.',
      });
    }

    // ---- scores -----------------------------------------------------------
    const scores = firstNonEmpty(...members.map(m => (m._scores?.home !== null || m._scores?.away !== null ? m._scores : null))) || {};
    if (scores.from && scores.from !== 'meta' && (scores.home !== null || scores.away !== null)) {
      addIssue(ctx, {
        severity: 'info', area: 'transform:games', source_ref: primary?.source ?? group.key,
        message: `Score ${scores.home}–${scores.away} for "${c.title || group.key}" was read out of the ${scores.from}, not a score field.`,
        suggested_fix: 'Spot-check one or two of these against the scorebook. They are marked at lower confidence.',
        context: { matched: scores.matched ?? null },
      });
    }

    const roundLabel = firstNonEmpty(...members.map(m => m.roundLabel));
    const roundId = lookupRoundId(roundIndex, c.event_id, roundLabel);
    if (roundLabel && !roundId) {
      addIssue(ctx, {
        severity: 'info', area: 'transform:games', source_ref: primary?.source ?? group.key,
        message: `"${c.title || group.key}" names round "${roundLabel}", which is not one of its event's rounds.`,
        suggested_fix: 'Harmless — the game still shows under the event. Add the round to the tournament\'s `rounds` field if you want it grouped.',
      });
    }

    const awayNameText = c.away_squad_id
      ? null
      : cleanOrNull(firstNonEmpty(c.away_name_text, ...members.map(m => m._awayText), ...members.map(m => m.awayName))) || 'TBD';

    const confidence = Math.min(
      group.confidence ?? 1,
      timeIsEstimated ? 0.85 : 1,
      scores.confidence ? Math.max(scores.confidence, 0.9) : 1,
    );

    const row = bucket.add('games', {
      ...withoutScratch(c),
      event_id: c.event_id,
      round_id: roundId,
      home_squad_id: c.home_squad_id,
      away_squad_id: c.away_squad_id ?? null,
      away_name_text: awayNameText,
      starts_at: c.starts_at ?? null,
      time_is_estimated: Boolean(timeIsEstimated),
      venue: normalizeVenue(firstNonEmpty(c.venue, ...members.map(m => m.venue))),
      status,
      home_score: scores.home ?? null,
      away_score: scores.away ?? null,
      stream_window_start: windowOk ? windowStart : null,
      stream_window_end: windowOk ? windowEnd : null,
      is_stream_enabled: Boolean(windowOk && sellsStream),
      is_recording_enabled: Boolean(
        film.some(a => a.role === 'full_recording' && !a.is_dead_link)
        // A finished live stream IS the recording — YouTube keeps the VOD at the
        // same URL, and refusing to sell it would strand film we already have.
        || (isPast && film.some(a => a.role === 'live_stream' && !a.is_dead_link))
        || recordingProducts.has(group.canonical.id)
        || members.some(m => m._recordingPriceCents !== null),
      ),
      slug: safeSlug(c.slug || c.title || group.key, 'game'),
      title: cleanOrNull(c.title),
      _source: sourcesOf(group, ctx),
      _confidence: confidence,
      _statusWhy: why,
    });
    if (row) rows.push({ row, group, members, film });
  }

  return rows;
}

export { truncate };
