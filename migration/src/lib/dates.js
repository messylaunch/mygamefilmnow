/* ============================================================
   dates.js — every date shape WordPress/WooCommerce emits, plus the
   hand-typed ones admins put in game titles.

   Timezone handling uses Intl (a Node built-in) rather than a tz
   library: tzOffsetMinutes() asks Intl what the clock reads in the
   site timezone at a given instant, which is DST-correct by
   construction. Output is ALWAYS ISO 8601 with an explicit offset,
   never a naive local string.

   Site timezone comes from config.site.timezone (default
   America/New_York — Lakeland/Winter Haven, FL).
   ============================================================ */

export const DEFAULT_TZ = 'America/New_York';

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
};
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
const DOW_RE = 'mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday';

// ---------------------------------------------------------------- tz core

const dtfCache = new Map();
function dtfFor(timeZone) {
  let dtf = dtfCache.get(timeZone);
  if (!dtf) {
    dtf = new Intl.DateTimeFormat('en-US', {
      timeZone, hour12: false,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    dtfCache.set(timeZone, dtf);
  }
  return dtf;
}

/** Wall-clock fields as read in `timeZone` at instant `date`. */
export function tzParts(date, timeZone = DEFAULT_TZ) {
  const parts = dtfFor(timeZone).formatToParts(date);
  const p = {};
  for (const { type, value } of parts) if (type !== 'literal') p[type] = value;
  let hour = Number(p.hour);
  if (hour === 24) hour = 0;                     // some ICU builds emit 24:00
  return { y: +p.year, mo: +p.month, d: +p.day, h: hour, mi: +p.minute, s: +p.second };
}

/** Offset of `timeZone` from UTC, in minutes, at instant `date`. DST-correct. */
export function tzOffsetMinutes(date, timeZone = DEFAULT_TZ) {
  const p = tzParts(date, timeZone);
  const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  const truncated = date.getTime() - date.getMilliseconds();
  return Math.round((asUtc - truncated) / 60000);
}

/**
 * Wall-clock in `timeZone` -> the UTC instant. Two-pass so the DST boundary
 * resolves correctly (a 7pm game on the fall-back Sunday still lands right).
 */
export function zonedToUtc({ y, mo, d, h = 0, mi = 0, s = 0 }, timeZone = DEFAULT_TZ) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const off1 = tzOffsetMinutes(new Date(guess), timeZone);
  let ts = guess - off1 * 60000;
  const off2 = tzOffsetMinutes(new Date(ts), timeZone);
  if (off2 !== off1) ts = guess - off2 * 60000;
  return new Date(ts);
}

const pad = (n, w = 2) => String(Math.abs(n)).padStart(w, '0');

/** ISO 8601 with the site's offset: '2025-07-17T18:00:00-04:00'. */
export function toIso(date, timeZone = DEFAULT_TZ) {
  if (!isValidDate(date)) return null;
  const p = tzParts(date, timeZone);
  const off = tzOffsetMinutes(date, timeZone);
  const sign = off >= 0 ? '+' : '-';
  return `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}`
    + `${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
}

/** ISO 8601 in UTC ('…Z'). Used where a stable sort key matters more than display. */
export function toIsoUtc(date) {
  return isValidDate(date) ? new Date(date).toISOString().replace(/\.\d{3}Z$/, 'Z') : null;
}

/** 'YYYY-MM-DD' as seen in the site timezone. */
export function toDateKey(date, timeZone = DEFAULT_TZ) {
  if (!isValidDate(date)) return null;
  const p = tzParts(date, timeZone);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
}

export function yearOf(date, timeZone = DEFAULT_TZ) {
  return isValidDate(date) ? tzParts(date, timeZone).y : null;
}

export function isValidDate(d) {
  return d instanceof Date && !Number.isNaN(d.getTime());
}

export function addDays(date, n) {
  return new Date(date.getTime() + n * 86400000);
}

// ---------------------------------------------------------------- WP / Woo

const ZERO_DATE = /^0000-00-00([ T]00:00:00)?$/;

/**
 * Parse the formats WordPress and WooCommerce actually store.
 *
 *   '2025-07-17 18:00:00'      MySQL datetime (site-local unless gmt:true)
 *   '2025-07-17T18:00:00'      ISO without zone (treated the same)
 *   '2025-07-17T22:00:00Z'     explicit UTC
 *   '2025-07-17T18:00:00-04:00' explicit offset (used as-is)
 *   '0000-00-00 00:00:00'      -> null (MySQL's "no value")
 *   1752782400 / '1752782400'  unix seconds
 *
 * @param {string|number|Date|null} value
 * @param {{timezone?:string, gmt?:boolean}} [opts] gmt:true = the naive string is UTC
 * @returns {Date|null}
 */
export function parseWpDate(value, opts = {}) {
  const { timezone = DEFAULT_TZ, gmt = false } = opts;
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return isValidDate(value) ? value : null;

  if (typeof value === 'number') return unixToDate(value);
  const s = String(value).trim();
  if (!s || ZERO_DATE.test(s)) return null;
  if (/^-?\d{9,13}$/.test(s)) return unixToDate(Number(s));

  const m = s.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?$/,
  );
  if (m) {
    const [, y, mo, d, h, mi, sec, zone] = m;
    const f = { y: +y, mo: +mo, d: +d, h: +h, mi: +mi, s: +(sec || 0) };
    if (zone) {
      if (zone === 'Z') return new Date(Date.UTC(f.y, f.mo - 1, f.d, f.h, f.mi, f.s));
      const zm = zone.replace(':', '');
      const offMin = (zm[0] === '-' ? -1 : 1) * (Number(zm.slice(1, 3)) * 60 + Number(zm.slice(3, 5)));
      return new Date(Date.UTC(f.y, f.mo - 1, f.d, f.h, f.mi, f.s) - offMin * 60000);
    }
    return gmt
      ? new Date(Date.UTC(f.y, f.mo - 1, f.d, f.h, f.mi, f.s))
      : zonedToUtc(f, timezone);
  }

  const dOnly = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dOnly) {
    const f = { y: +dOnly[1], mo: +dOnly[2], d: +dOnly[3] };
    return gmt ? new Date(Date.UTC(f.y, f.mo - 1, f.d)) : zonedToUtc(f, timezone);
  }

  const fallback = new Date(s);
  return isValidDate(fallback) ? fallback : null;
}

function unixToDate(n) {
  const ms = Math.abs(n) > 1e11 ? n : n * 1000;   // seconds vs milliseconds
  const d = new Date(ms);
  return isValidDate(d) ? d : null;
}

/**
 * WordPress writes both `post_date` (site-local) and `post_date_gmt`. After a
 * timezone change in Settings → General they DISAGREE, and one of the fixtures
 * reproduces exactly that. This picks a winner and reports the discrepancy so
 * the transform stage can raise a `warn` issue instead of silently guessing.
 *
 * @returns {{iso:string|null, date:Date|null, chosen:'gmt'|'local'|'none',
 *            disagreementMinutes:number|null, gmtIso:string|null, localIso:string|null}}
 */
export function reconcileGmtAndLocal(localValue, gmtValue, opts = {}) {
  const { timezone = DEFAULT_TZ, prefer = 'gmt', toleranceMinutes = 1 } = opts;
  const local = parseWpDate(localValue, { timezone, gmt: false });
  const gmtD = parseWpDate(gmtValue, { timezone, gmt: true });

  if (!local && !gmtD) {
    return { iso: null, date: null, chosen: 'none', disagreementMinutes: null, gmtIso: null, localIso: null };
  }
  if (!gmtD) return pick(local, 'local', null);
  if (!local) return pick(gmtD, 'gmt', null);

  const diff = Math.round((gmtD.getTime() - local.getTime()) / 60000);
  if (Math.abs(diff) <= toleranceMinutes) return pick(gmtD, 'gmt', 0);
  const winner = prefer === 'local' ? local : gmtD;
  return pick(winner, prefer, diff);

  function pick(date, chosen, disagreementMinutes) {
    return {
      iso: toIso(date, timezone), date, chosen, disagreementMinutes,
      gmtIso: gmtD ? toIso(gmtD, timezone) : null,
      localIso: local ? toIso(local, timezone) : null,
    };
  }
}

// ---------------------------------------------------------------- loose humans

/**
 * '6:00 PM', '6pm', '18:00', '6:00p', '12:30 a.m.' -> {h, mi}
 * Returns null when there is no time in the string.
 */
export function parseTimeOfDay(text) {
  const s = String(text ?? '').toLowerCase().replace(/\./g, '');
  const m = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)\b/)
    || s.match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\b/);
  if (!m) return null;
  let h = Number(m[1]);
  const mi = Number(m[2] || 0);
  const ap = m[3];
  if (h > 23 || mi > 59) return null;
  if (ap) {
    if (h > 12 || h === 0) return null;
    const pm = ap.startsWith('p');
    if (pm && h !== 12) h += 12;
    if (!pm && h === 12) h = 0;
  } else if (!m[2]) {
    return null;                                   // a bare "7" is not a time
  }
  return { h, mi };
}

/**
 * Parse the loose date shapes admins type into titles and spreadsheets.
 *
 *   '7/17'                 -> M/D, year from opts.referenceYear
 *   '7/17/25', '7-17-2025' -> M/D/Y (US order; the site is US)
 *   'Sat Jun 27'           -> month/day, year from opts.referenceYear
 *   'June 27, 2026'
 *   '27 June 2026'
 *   'Jun 27, 2026 6:00 PM'
 *
 * @param {string} text
 * @param {object} [opts]
 * @param {string} [opts.timezone]
 * @param {number} [opts.referenceYear]  year used when the text has none
 * @param {{h:number,mi:number}|null} [opts.defaultTime=null] applied when no time found
 * @returns {{date:Date, iso:string, hasTime:boolean, hasYear:boolean,
 *            confidence:number, matched:string}|null}
 */
export function parseLoose(text, opts = {}) {
  const {
    timezone = DEFAULT_TZ,
    referenceYear = new Date().getUTCFullYear(),
    defaultTime = null,
  } = opts;
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  const s = raw.toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ');

  const time = parseTimeOfDay(s);
  let y = null, mo = null, d = null, matched = '', hasYear = false;

  // 1. numeric M/D[/Y]
  let m = s.match(/\b(\d{1,2})\s*[\/.-]\s*(\d{1,2})(?:\s*[\/.-]\s*(\d{2}|\d{4}))?\b/);
  if (m) {
    mo = +m[1]; d = +m[2]; matched = m[0];
    if (m[3]) { y = normalizeYear(+m[3]); hasYear = true; }
  }

  // 2. month name forms (preferred — unambiguous)
  const named = s.match(new RegExp(
    `\\b(?:(?:${DOW_RE})\\.?,?\\s+)?(${MONTH_RE})\\.?\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?`,
  )) || s.match(new RegExp(
    `\\b(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?\\s+(${MONTH_RE})\\.?(?:,?\\s*(\\d{4}))?`,
  ));
  if (named) {
    if (MONTHS[named[1]]) { mo = MONTHS[named[1]]; d = +named[2]; }
    else { d = +named[1]; mo = MONTHS[named[2]]; }
    if (named[3]) { y = +named[3]; hasYear = true; }
    matched = named[0];
  }

  if (!mo || !d || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  if (y === null) y = referenceYear;

  const t = time || defaultTime;
  const date = zonedToUtc({ y, mo, d, h: t?.h ?? 0, mi: t?.mi ?? 0, s: 0 }, timezone);
  if (!isValidDate(date)) return null;
  // Reject impossible days (Feb 31 rolls forward in Date.UTC)
  if (tzParts(date, timezone).d !== d) return null;

  let confidence = 0.9;
  if (!hasYear) confidence -= 0.25;
  if (!time) confidence -= 0.15;
  if (!named) confidence -= 0.05;                  // numeric M/D/Y is US-assumed

  return {
    date, iso: toIso(date, timezone),
    hasTime: Boolean(time), hasYear,
    confidence: Math.max(0.1, Math.round(confidence * 100) / 100),
    matched,
  };
}

function normalizeYear(y) {
  if (y >= 1000) return y;
  return y >= 70 ? 1900 + y : 2000 + y;            // '25' -> 2025, '99' -> 1999
}

/**
 * Date ranges as they appear on tournament pages:
 *   'Jun 27-29, 2026'          -> 2026-06-27 .. 2026-06-29
 *   'Jun 27 - Jul 2, 2026'
 *   '6/27/26 - 6/29/26'
 *   'Jun 27, 2026'             -> start == end (single day)
 * @returns {{start:string|null, end:string|null, confidence:number}|null}
 */
export function parseDateRange(text, opts = {}) {
  const { timezone = DEFAULT_TZ } = opts;
  const raw = String(text ?? '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  if (!raw) return null;

  // Year usually appears once, at the end — hoist it so both halves get it.
  const yearM = raw.match(/\b(19|20)\d{2}\b/);
  const refYear = yearM ? Number(yearM[0]) : (opts.referenceYear ?? new Date().getUTCFullYear());
  const o = { ...opts, timezone, referenceYear: refYear };

  // 'Jun 27-29' — same month, bare end day
  const sameMonth = raw.toLowerCase().match(
    new RegExp(`\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})\\s*-\\s*(\\d{1,2})(?!\\d)`),
  );
  if (sameMonth) {
    const a = parseLoose(`${sameMonth[1]} ${sameMonth[2]} ${refYear}`, o);
    const b = parseLoose(`${sameMonth[1]} ${sameMonth[3]} ${refYear}`, o);
    if (a && b) return { start: a.iso, end: b.iso, confidence: yearM ? 0.9 : 0.65 };
  }

  const halves = raw.split(/\s+-\s+|\s-\s|(?<=\d)\s*-\s*(?=[A-Za-z])/);
  if (halves.length === 2) {
    const a = parseLoose(halves[0], o);
    const b = parseLoose(halves[1], o);
    if (a && b) return { start: a.iso, end: b.iso, confidence: Math.min(a.confidence, b.confidence) };
  }

  const one = parseLoose(raw, o);
  return one ? { start: one.iso, end: one.iso, confidence: one.confidence } : null;
}

/**
 * Best-effort date out of a free-text product/game title:
 *   'Eagles vs Storm Recording 7-17-25' -> 2025-07-17
 * Scans right-to-left because the date is almost always at the end.
 */
export function dateFromTitle(title, opts = {}) {
  const s = String(title ?? '');
  const candidates = [
    ...s.matchAll(/\b\d{1,2}\s*[\/.-]\s*\d{1,2}(?:\s*[\/.-]\s*\d{2,4})?\b/g),
    ...s.matchAll(new RegExp(`\\b(?:${MONTH_RE})\\.?\\s+\\d{1,2}(?!\\d)(?:st|nd|rd|th)?(?:,?\\s*\\d{4})?`, 'gi')),
  ].map(m => m[0]);
  for (const c of candidates.reverse()) {
    const p = parseLoose(c, opts);
    if (p) return p;
  }
  return null;
}

/** '1:23:45' | '83:12' | '4512' -> seconds. For media durations. */
export function parseDurationSeconds(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : null;
  const s = String(value).trim();
  if (/^\d+$/.test(s)) return Number(s);
  const iso = s.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (iso) return (+(iso[1] || 0)) * 3600 + (+(iso[2] || 0)) * 60 + (+(iso[3] || 0));
  const parts = s.split(':').map(Number);
  if (parts.some(Number.isNaN)) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return null;
}

/** Now, as an ISO string in the site timezone. */
export function nowIso(timezone = DEFAULT_TZ) {
  return toIso(new Date(), timezone);
}

/** Clamp a stream window to sanity: end must follow start. */
export function isValidWindow(startIso, endIso) {
  if (!startIso || !endIso) return false;
  const a = new Date(startIso), b = new Date(endIso);
  return isValidDate(a) && isValidDate(b) && b.getTime() > a.getTime();
}
