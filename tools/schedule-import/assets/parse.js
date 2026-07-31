/* ============================================================
   parse.js — turn whatever a coach pasted into rows.

   The input is never clean. In the wild it is one of:
     • a CSV export from the league's scheduling site
     • a TSV, because someone selected cells in Excel and hit Ctrl-C
     • the body of an email, with a greeting, a signature, and the schedule
       squeezed in between as "date rows" with games hanging under them
     • text copied out of a PDF, which loses the table and leaves ragged
       runs of spaces, repeated page headers and footnotes
     • a markdown table, because somebody's assistant is a developer
     • a pile of "Sat 9/13 10:00am Eagles vs Storm @ Bryant Field 2" lines

   Everything below exists to make those six land on ONE row shape. Anything
   uncertain is recorded as a note and surfaced in the review grid rather than
   quietly guessed — a wrong game date sells a stream for a game that already
   happened.

   Date/time/name primitives all come from the migration libs via gfn.js, so a
   schedule parsed here and a game migrated from WordPress agree on what
   "7/17/25 6pm" means.
   ============================================================ */

import {
  cleanField, squish, repairMojibake, slugify, normalizeName,
  parseTimeOfDay, parseLoose, parseCsv, parseAgeGroup, parseMatchup, DEFAULT_TZ,
  zonedToUtc, toIso, bestMatch,
} from './gfn.js';

/* ------------------------------------------------------------------ roles */

/** Every column this tool understands. `ignore` is a real answer, not a failure. */
export const COLUMN_ROLES = Object.freeze([
  'date', 'time', 'end_time', 'home', 'away', 'matchup', 'venue',
  'division', 'round', 'event', 'crew', 'notes', 'ignore',
]);

export const ROLE_LABELS = Object.freeze({
  date: 'Date', time: 'Time', end_time: 'End time', home: 'Home team',
  away: 'Away team', matchup: 'Matchup (A vs B)', venue: 'Venue / field',
  division: 'Division / age', round: 'Round / pool', event: 'Event',
  crew: 'Crew', notes: 'Notes', ignore: 'Ignore',
});

/**
 * Header spellings seen on real youth-sports schedules. Matched by
 * normalizeName() equality first, then fuzzily — "Vistor" (sic) still lands.
 */
export const HEADER_SYNONYMS = Object.freeze({
  date: ['date', 'day', 'when', 'game date', 'date/time', 'day/date', 'dt', 'gamedate'],
  time: ['time', 'start', 'start time', 'game time', 'first pitch', 'kickoff', 'kick off', 'tip', 'tip off', 'faceoff'],
  end_time: ['end', 'end time', 'finish', 'until', 'stop time'],
  home: ['home', 'home team', 'hometeam', 'host', 'home club', 'h'],
  away: ['away', 'away team', 'visitor', 'visitors', 'visiting', 'visiting team', 'opponent', 'opp', 'guest', 'road', 'a'],
  matchup: ['matchup', 'match up', 'game', 'teams', 'match', 'fixture', 'contest', 'vs'],
  venue: ['field', 'venue', 'location', 'site', 'place', 'park', 'facility', 'diamond', 'complex', 'where', 'gym', 'court', 'stadium'],
  division: ['division', 'div', 'age', 'age group', 'agegroup', 'level', 'class', 'bracket group', 'grade'],
  round: ['round', 'pool', 'bracket', 'rd', 'game type', 'stage', 'week', 'wk', 'day'],
  event: ['event', 'season', 'tournament', 'league', 'series'],
  crew: ['crew', 'camera', 'cameras', 'recorder', 'operator', 'videographer', 'assigned'],
  notes: ['notes', 'note', 'comment', 'comments', 'remarks', 'status', 'result', 'score'],
});

/* ------------------------------------------------------------------ noise */

/** Lines that are page furniture, not data. */
const NOISE_LINE_RES = [
  /^\s*page\s+\d+(\s+of\s+\d+)?\s*$/i,
  /^\s*\d+\s*\/\s*\d+\s*$/,
  /^\s*(printed|generated|exported|updated|revised|as of)\b.*$/i,
  /^\s*[-=_*~•·—–]{3,}\s*$/,
  /^\s*\*+\s*(all\s+)?(times|dates|games)\b/i,
  /^\s*(note|notes|nb|reminder|please note)\s*[:：]/i,
  /^\s*(thanks|thank you|regards|best|sincerely|cheers|sent from|--\s*$)/i,
  /^\s*\d{1,2}\s*[-/]\s*\d{1,2}\s*[-/]\s*\d{2,4}\s*,?\s*\d{1,2}:\d{2}\s*(am|pm)?\s*$/i,   // "printed at" stamps
  /^\s*(confidential|do not distribute|copyright|©)/i,
  /^\s*(www\.|https?:\/\/|[\w.+-]+@[\w-]+\.[a-z]{2,})/i,
];

const STATUS_PATTERNS = [
  { status: 'bye', re: /\bbye\b/i, drop: true },
  { status: 'cancelled', re: /\b(cancell?ed|cxl|no\s+game)\b/i, drop: true },
  { status: 'postponed', re: /\b(ppd|postponed|rained?\s*out|rainout|suspended)\b/i, drop: false },
  { status: 'rescheduled', re: /\b(resched(uled)?|makeup|make-?up|moved)\b/i, drop: false },
  { status: 'forfeit', re: /\bforfeit(ed)?\b/i, drop: true },
  { status: 'tbd', re: /^\s*(tbd|tba|t\.b\.d\.?|to be (determined|announced))\s*$/i, drop: false },
];

const TBD_RE = /^\s*(tbd|tba|t\.?b\.?d\.?|to be (determined|announced)|open|---?|n\/?a)\s*$/i;

/* ------------------------------------------------------------------ text prep */

/** BOM, mojibake, smart punctuation, NBSP, zero-width — all normalized once. */
export function prepText(input) {
  let s = String(input ?? '');
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  s = s.replace(/\r\n?/g, '\n');
  s = repairMojibake(s);
  s = s.replace(/[   ]/g, ' ').replace(/[​‎‏﻿]/g, '');
  return s;
}

/* ------------------------------------------------------------------ format */

/**
 * @typedef {object} SheetRow
 * @property {string[]} cells
 * @property {number} line     1-based line number in the pasted text
 * @property {string} raw
 */

/**
 * @typedef {object} DetectedSheet
 * @property {'csv'|'tsv'|'ssv'|'psv'|'markdown'|'fixed'|'freeform'} format
 * @property {string|null} delimiter
 * @property {SheetRow[]} rows
 * @property {number} columnCount
 * @property {number} score
 */

const DELIMS = [
  { format: 'tsv', delimiter: '\t' },
  { format: 'csv', delimiter: ',' },
  { format: 'ssv', delimiter: ';' },
  { format: 'psv', delimiter: '|' },
];

function splitLines(text) {
  return text.split('\n').map((raw, i) => ({ raw, line: i + 1 }));
}

/** How table-like is this split? Modal column count × how many rows agree with it. */
function tableScore(rowsCells) {
  const counts = new Map();
  let populated = 0;
  for (const cells of rowsCells) {
    const n = cells.filter(c => c.trim()).length;
    if (n < 2) continue;
    populated++;
    counts.set(cells.length, (counts.get(cells.length) || 0) + 1);
  }
  if (!populated) return { score: 0, columnCount: 0, agree: 0 };
  const [columnCount, agree] = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] || [0, 0];
  if (columnCount < 2) return { score: 0, columnCount, agree };
  // Reward agreement first, width second. A 12-column sheet where only 3 rows
  // agree is worse than a 4-column sheet where 30 do.
  return { score: (agree / populated) * Math.min(columnCount, 10) * Math.log2(agree + 1), columnCount, agree };
}

/** Markdown table: a pipe row followed by a |---|---| ruler. */
function tryMarkdown(lines) {
  const ruler = lines.findIndex(l => /^\s*\|?[\s:|-]*-{2,}[\s:|-]*\|/.test(l.raw) && l.raw.includes('|'));
  if (ruler < 1 || !lines[ruler - 1].raw.includes('|')) return null;
  const rows = lines
    .filter((l, i) => i !== ruler)
    .map(l => ({
      line: l.line, raw: l.raw,
      cells: l.raw.includes('|')
        ? l.raw.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(c => squish(c))
        : [squish(l.raw)],
    }));
  const t = tableScore(rows.map(r => r.cells));
  return { format: 'markdown', delimiter: '|', rows, columnCount: t.columnCount, score: t.score + 5 };
}

/**
 * Fixed-width, i.e. text copied out of a PDF. Columns are runs of 2+ spaces —
 * but PDF copy drifts, so this only claims the sheet when most lines agree.
 */
function tryFixed(lines) {
  const rows = lines.map(l => ({
    line: l.line, raw: l.raw,
    cells: l.raw.trim() ? l.raw.trim().split(/\s{2,}/).map(c => squish(c)) : [''],
  }));
  const t = tableScore(rows.map(r => r.cells));
  return { format: 'fixed', delimiter: null, rows, columnCount: t.columnCount, score: t.score };
}

function tryDelimited(text, lines, { format, delimiter }) {
  let cellRows;
  if (delimiter === ',' || delimiter === ';') {
    // csv.parse honours quoting, which matters for "Bryant Stadium, Field 2".
    try {
      const parsed = parseCsv(text, { delimiter, skipEmptyLines: false, relaxColumnCount: true });
      cellRows = parsed.map((cells, i) => ({ line: i + 1, raw: lines[i]?.raw ?? '', cells: cells.map(c => squish(c)) }));
    } catch { return null; }
  } else {
    cellRows = lines.map(l => ({ line: l.line, raw: l.raw, cells: l.raw.split(delimiter).map(c => squish(c)) }));
  }
  const t = tableScore(cellRows.map(r => r.cells));
  return { format, delimiter, rows: cellRows, columnCount: t.columnCount, score: t.score };
}

/** @returns {DetectedSheet} */
export function detectFormat(text) {
  const lines = splitLines(text);
  // A |---|---| ruler is unambiguous — nothing else produces one, so a markdown
  // table never has to out-score the pipe-delimited reading of itself.
  const md = tryMarkdown(lines);
  if (md && md.columnCount >= 2) return md;
  const candidates = [];
  for (const d of DELIMS) {
    const c = tryDelimited(text, lines, d);
    if (c) candidates.push(c);
  }
  candidates.push(tryFixed(lines));

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (!best || best.score < 1.5) {
    return {
      format: 'freeform', delimiter: null, columnCount: 1, score: 0,
      rows: lines.map(l => ({ line: l.line, raw: l.raw, cells: [squish(l.raw)] })),
    };
  }
  return best;
}

/* ------------------------------------------------------------------ header */

const ROLE_LOOKUP = (() => {
  const m = new Map();
  for (const [role, names] of Object.entries(HEADER_SYNONYMS)) {
    for (const n of names) m.set(normalizeName(n), role);
  }
  return m;
})();

const ALL_HEADER_NAMES = Object.entries(HEADER_SYNONYMS)
  .flatMap(([role, names]) => names.map(name => ({ role, name })));

/** One header cell -> a role, or null. Exact first, then fuzzy above 0.86. */
export function roleForHeader(cellText) {
  const raw = cleanField(cellText);
  if (!raw) return null;
  const norm = normalizeName(raw);
  if (ROLE_LOOKUP.has(norm)) return { role: ROLE_LOOKUP.get(norm), score: 1, via: 'exact' };
  const hit = bestMatch(norm, ALL_HEADER_NAMES, { key: c => c.name, guards: false, limit: 1 })[0];
  if (hit && hit.score >= 0.86) return { role: hit.candidate.role, score: hit.score, via: 'fuzzy' };
  // Last resort: a header like "Home Team (12U)" contains a known word.
  for (const [role, names] of Object.entries(HEADER_SYNONYMS)) {
    for (const n of names) {
      if (n.length >= 4 && norm.split(' ').includes(n)) return { role, score: 0.8, via: 'contains' };
    }
  }
  return null;
}

/** Does this row look like data rather than headings? */
function looksLikeData(cells) {
  let hits = 0;
  for (const c of cells) {
    if (!c) continue;
    if (parseTimeOfDay(c) || parseDateText(c) || /\b(vs\.?|@)\b/i.test(c)) hits++;
  }
  return hits >= 1;
}

/**
 * Find the header row even when it is on line 4 under a league logo and a
 * "2026 FALL SCHEDULE" banner. Scans the first 20 rows and takes the best.
 */
export function detectHeader(rows, maxScan = 20) {
  let best = null;
  for (let i = 0; i < Math.min(rows.length, maxScan); i++) {
    const cells = rows[i].cells;
    const filled = cells.filter(c => c.trim());
    if (filled.length < 2) continue;
    if (looksLikeData(cells)) continue;
    const mapped = cells.map(roleForHeader);
    const found = mapped.filter(Boolean);
    const distinct = new Set(found.map(f => f.role));
    if (distinct.size < 2) continue;
    const coverage = found.length / filled.length;
    const quality = found.reduce((t, f) => t + f.score, 0) / Math.max(1, found.length);
    const score = coverage * 0.6 + quality * 0.3 + Math.min(distinct.size, 6) / 6 * 0.1;
    if (coverage < 0.4) continue;
    if (!best || score > best.score) best = { index: i, score, mapped, cells };
  }
  return best;
}

/** No header at all: read the roles out of the VALUES. */
export function inferRolesByShape(rows, columnCount) {
  const sample = rows.filter(r => r.cells.filter(c => c.trim()).length >= 2).slice(0, 60);
  const cols = Array.from({ length: columnCount }, () => ({
    date: 0, time: 0, matchup: 0, division: 0, round: 0, venue: 0, name: 0, n: 0,
  }));

  for (const r of sample) {
    for (let c = 0; c < columnCount; c++) {
      const v = (r.cells[c] || '').trim();
      if (!v) continue;
      const col = cols[c];
      col.n++;
      if (/\b(vs\.?|@|versus)\b/i.test(v)) col.matchup++;
      else if (parseTimeOfDay(v) && !/\d{1,2}[/-]\d{1,2}/.test(v)) col.time++;
      else if (parseDateText(v) && /\d/.test(v)) col.date++;
      else if (/^(pool|round|rd|bracket|game|day|week|wk)\b/i.test(v) || /^[a-d]$/i.test(v)) col.round++;
      else if (/(field|park|stadium|complex|diamond|gym|court|school|center|centre|arena|#\s*\d)/i.test(v)) col.venue++;
      else if (parseAgeGroup(v).key && v.length <= 16) col.division++;
      else if (/[a-z]{3}/i.test(v)) col.name++;
    }
  }

  const roles = new Array(columnCount).fill('ignore');
  const taken = new Set();
  const claim = (role, key, min = 0.5) => {
    let bestC = -1, bestV = 0;
    for (let c = 0; c < columnCount; c++) {
      if (taken.has(c) || !cols[c].n) continue;
      const v = cols[c][key] / cols[c].n;
      if (v > bestV) { bestV = v; bestC = c; }
    }
    if (bestC >= 0 && bestV >= min) { roles[bestC] = role; taken.add(bestC); return bestC; }
    return -1;
  };

  claim('date', 'date', 0.5);
  claim('time', 'time', 0.5);
  claim('matchup', 'matchup', 0.5);
  claim('division', 'division', 0.5);
  claim('round', 'round', 0.5);
  claim('venue', 'venue', 0.4);

  // Remaining name-ish columns become home/away, left to right.
  const nameCols = [];
  for (let c = 0; c < columnCount; c++) {
    if (taken.has(c) || !cols[c].n) continue;
    if (cols[c].name / cols[c].n >= 0.5) nameCols.push(c);
  }
  let assumedHomeAway = false;
  if (!roles.includes('matchup') && nameCols.length >= 2) {
    roles[nameCols[0]] = 'home';
    roles[nameCols[1]] = 'away';
    assumedHomeAway = true;
    if (nameCols[2] !== undefined && !roles.includes('venue')) roles[nameCols[2]] = 'venue';
  } else if (nameCols.length === 1 && !roles.includes('matchup')) {
    roles[nameCols[0]] = 'matchup';
  }
  return { roles, assumedHomeAway };
}

/* ------------------------------------------------------------------ dates */

const ISO_DATE_RE = /^\s*(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?/;

/**
 * parseLoose() assumes US M/D/Y, which turns "2026-09-11" into 9/11 of the
 * WRONG year. Google Sheets and every league API emit ISO, so it gets a fast
 * path here before anything else looks at the string.
 */
export function parseDateText(text, opts = {}) {
  const raw = cleanField(text);
  if (!raw) return null;
  const iso = raw.match(ISO_DATE_RE);
  if (iso) {
    const [, y, mo, d, h, mi] = iso;
    const date = zonedToUtc(
      { y: +y, mo: +mo, d: +d, h: h ? +h : (opts.defaultTime?.h ?? 0), mi: mi ? +mi : (opts.defaultTime?.mi ?? 0) },
      opts.timezone || DEFAULT_TZ,
    );
    if (Number.isNaN(date.getTime())) return null;
    return {
      date, iso: toIso(date, opts.timezone || DEFAULT_TZ),
      hasTime: Boolean(h), hasYear: true, confidence: 0.98, matched: iso[0].trim(),
    };
  }
  return parseLoose(raw, opts);
}

/* ------------------------------------------------------------------ times */

/**
 * '6:00 PM' · '10:00am-11:30am' · '10:00 – 11:30 AM' · '18:00' · '1:00' (→ PM).
 * Youth games are never at 1 AM, so a bare 1–7 is read as PM and FLAGGED, not
 * silently accepted.
 */
const HAS_MERIDIEM = /(?:am|pm|a\.m\.|p\.m\.)\b|\b[ap]\b/i;
const IS_PM = /(?:pm|p\.m\.)\b|\bp\b/i;
const minutesOf = t => t.h * 60 + t.mi;

function readClock(text, borrowed) {
  const s = String(text ?? '').trim();
  if (!s) return null;
  if (HAS_MERIDIEM.test(s)) {
    const hit = parseTimeOfDay(s);
    return hit ? { ...hit, assumed: false } : null;
  }
  const bare = s.match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!bare) {
    const hit = parseTimeOfDay(s);
    return hit ? { ...hit, assumed: false } : null;
  }
  const h = Number(bare[1]);
  const mi = Number(bare[2] || 0);
  if (h > 23 || mi > 59) return null;

  if (borrowed && h >= 1 && h <= 12) {
    const pm = borrowed === 'pm';
    let hh = h;
    if (pm && h !== 12) hh = h + 12;
    if (!pm && h === 12) hh = 0;
    return { h: hh, mi, assumed: true };
  }
  if (h >= 13) return { h, mi, assumed: false };                 // 24-hour clock
  if (h >= 1 && h <= 7) return { h: h + 12, mi, assumed: true };  // 1:00 means 1 PM
  return { h, mi, assumed: true };                                // 8–12 stay morning
}

/**
 * '6:00 PM' · '10:00am-11:30am' · '10:00 – 12:30 PM' · '18:00' · '1:00' (→ PM).
 * Youth games are never at 1 AM, so a bare 1–7 is read as PM and FLAGGED, not
 * silently accepted. When a range's borrowed meridiem would put the start AFTER
 * the end ("10:00 – 12:30 PM"), the start flips back — that is what a human means.
 */
export function parseTimeRange(text) {
  const raw = cleanField(text);
  if (!raw) return null;
  const s = raw.replace(/[–—]/g, '-').replace(/\bto\b/gi, '-');
  const halves = s.split(/\s*-\s*/).map(h => h.trim()).filter(Boolean);
  if (!halves.length) return null;

  const last = halves[halves.length - 1];
  const borrowed = halves.length > 1 && HAS_MERIDIEM.test(last)
    ? (IS_PM.test(last) ? 'pm' : 'am')
    : null;

  let start = readClock(halves[0], borrowed);
  if (!start) return null;
  const end = halves.length > 1 ? readClock(halves[1], null) : null;

  if (end && borrowed && minutesOf(start) > minutesOf(end)) {
    const alt = readClock(halves[0], borrowed === 'pm' ? 'am' : 'pm');
    if (alt && minutesOf(alt) <= minutesOf(end)) start = alt;
  }

  return {
    text: raw,
    start: { h: start.h, mi: start.mi },
    end: end ? { h: end.h, mi: end.mi } : null,
    assumedMeridiem: Boolean(start.assumed),
  };
}

/** Does this cell hold a time and nothing else? */
function isTimeOnly(v) {
  return Boolean(v) && !/\d{1,2}\s*[/-]\s*\d{1,2}/.test(v) && Boolean(parseTimeRange(v));
}

/* ------------------------------------------------------------------ freeform */

const VENUE_AT_RE = /\s+(?:@|\bat\b)\s+([^,;|]+?)\s*$/i;
const ROUND_RE = /\b(pool\s*(?:play\s*)?[a-z0-9]*|round\s*(?:of\s*\d+|#?\s*\d+|[a-z]+)|rd\s*#?\s*\d+|game\s*#?\s*\d+|quarterfinals?|semifinals?|championship|consolation|bracket\s*[a-z0-9]*|day\s*\d+|week\s*\d+)\b/i;

/**
 * One line of "Sat 9/13 10:00am Eagles vs Storm @ Bryant Field 2".
 * Order matters: venue comes off before the matchup, because `@` means
 * "at this field" here but "the left team travelled" in parseMatchup().
 */
export function parseFreeformLine(line) {
  const out = {
    dateText: '', timeText: '', home: '', away: '', venue: '',
    division: '', round: '', notes: '', matchupConfidence: 0,
  };
  let rest = cleanField(line);
  if (!rest) return out;

  const roundHit = rest.match(ROUND_RE);
  if (roundHit) { out.round = squish(roundHit[0]); rest = squish(rest.replace(roundHit[0], ' ')); }

  const timeHit = rest.match(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)(?:\s*[-–—]\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?/i)
    || rest.match(/\b\d{1,2}:\d{2}(?:\s*[-–—]\s*\d{1,2}:\d{2})?\b/);
  if (timeHit) { out.timeText = squish(timeHit[0]); rest = squish(rest.replace(timeHit[0], ' ')); }

  const dateHit = rest.match(/\b(?:mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat|sun)[a-z]*\.?,?\s+/i);
  const dowPrefix = dateHit ? dateHit[0] : '';
  const numeric = rest.match(/\b\d{1,2}\s*[/.-]\s*\d{1,2}(?:\s*[/.-]\s*\d{2,4})?\b/);
  const named = rest.match(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?/i);
  const dateMatch = named || numeric;
  if (dateMatch) {
    out.dateText = squish(dowPrefix + dateMatch[0]);
    rest = squish(rest.replace(dateMatch[0], ' '));
  }
  if (dowPrefix) rest = squish(rest.replace(dowPrefix, ' '));

  const hasSeparator = /\s+(?:vs\.?|v\.?|versus|@|at)\s+/i.test(rest);
  const venueHit = rest.match(VENUE_AT_RE);
  // "A vs B @ Field" -> venue. "A @ B" alone -> that @ is the matchup.
  if (venueHit && /\s+(?:vs\.?|v\.?|versus)\s+/i.test(rest)) {
    out.venue = squish(venueHit[1]);
    rest = squish(rest.slice(0, venueHit.index));
  }

  if (hasSeparator || rest) {
    const m = parseMatchup(rest);
    out.home = m.home || '';
    out.away = m.away || '';
    out.matchupConfidence = m.confidence;
    if (!out.away && rest && !m.home) out.notes = rest;
  }
  const div = parseAgeGroup(`${out.home} ${out.away}`);
  if (div.key) out.division = div.label;
  return out;
}

/* ------------------------------------------------------------------ sections */

const SECTION_DIVISION_RE = /^\s*(?:division\s*[:\-]?\s*)?([0-9]{1,2}\s*-?\s*u|u\s*-?\s*[0-9]{1,2}|varsity|jv|junior varsity|majors|minors|coach\s*pitch|tee\s*ball|seniors?|juniors?|\d{1,2}(?:st|nd|rd|th)\s*grade)\b\s*(?:division|dvision|div)?\s*$/i;

/**
 * Classify a row before trying to read a game out of it.
 * `date-row` is the layout where a date appears once on its own line and the
 * games underneath belong to it — extremely common in pasted emails.
 */
export function classifyRow(row, header) {
  const filled = row.cells.filter(c => c.trim());
  const joined = squish(row.cells.join(' '));
  if (!filled.length) return { type: 'blank' };

  for (const re of NOISE_LINE_RES) if (re.test(row.raw)) return { type: 'noise', why: 'page furniture' };

  if (header) {
    const a = header.cells.map(c => normalizeName(c)).join('|');
    const b = row.cells.map(c => normalizeName(c)).join('|');
    if (a && a === b) return { type: 'repeat-header' };
    // PDF copies repeat the header with drifted columns — compare the set.
    const setA = new Set(header.cells.map(normalizeName).filter(Boolean));
    const setB = new Set(row.cells.map(normalizeName).filter(Boolean));
    if (setB.size >= 2 && [...setB].every(v => setA.has(v))) return { type: 'repeat-header' };
  }

  if (filled.length <= 2) {
    const secDiv = joined.match(SECTION_DIVISION_RE);
    if (secDiv && !parseDateText(joined)) return { type: 'section-division', division: squish(secDiv[1]) };

    const hasVs = /\b(vs\.?|@|versus)\b/i.test(joined);
    const parsedDate = parseDateText(joined);
    if (parsedDate && !hasVs && joined.length <= 60) {
      const roundHit = joined.match(ROUND_RE);
      return { type: 'date-row', dateText: joined, round: roundHit ? squish(roundHit[0]) : '' };
    }
    const roundOnly = joined.match(ROUND_RE);
    if (roundOnly && !hasVs && joined.length <= 60) return { type: 'section-round', round: squish(roundOnly[0]) };
  }
  return { type: 'data' };
}

/* ------------------------------------------------------------------ drift */

/**
 * PDF copy loses cells. When a row is narrower than the header, don't shift
 * everything left — re-seat each value in the column whose ROLE it fits.
 * This is the difference between "venue = 10:00 AM" and a clean row.
 */
export function realignByShape(cells, roles) {
  if (cells.length >= roles.length) return { cells, drifted: false };
  const out = new Array(roles.length).fill('');
  const pool = cells.filter(c => c.trim());
  const used = new Array(pool.length).fill(false);

  const fits = (v, role) => {
    switch (role) {
      case 'date': return Boolean(parseDateText(v)) && /\d/.test(v);
      case 'time': case 'end_time': return isTimeOnly(v);
      case 'division': return Boolean(parseAgeGroup(v).key) && v.length <= 16;
      case 'round': return ROUND_RE.test(v);
      case 'venue': return /(field|park|stadium|complex|diamond|gym|court|school|arena|#\s*\d)/i.test(v);
      case 'matchup': return /\b(vs\.?|@|versus)\b/i.test(v);
      case 'home': case 'away': return /[a-z]{3}/i.test(v) && !parseDateText(v) && !isTimeOnly(v);
      default: return false;
    }
  };

  // Strong roles first — a date can only be a date.
  for (const role of ['date', 'time', 'end_time', 'division', 'round', 'matchup', 'venue', 'home', 'away']) {
    const at = roles.indexOf(role);
    if (at < 0 || out[at]) continue;
    for (let i = 0; i < pool.length; i++) {
      if (used[i] || !fits(pool[i], role)) continue;
      out[at] = pool[i];
      used[i] = true;
      break;
    }
  }
  // Whatever is left goes into whatever is left, in order.
  let free = roles.map((r, i) => (out[i] || r === 'ignore' ? -1 : i)).filter(i => i >= 0);
  for (let i = 0; i < pool.length && free.length; i++) {
    if (used[i]) continue;
    out[free.shift()] = pool[i];
    used[i] = true;
  }
  return { cells: out, drifted: true };
}

/* ------------------------------------------------------------------ parse */

/**
 * @typedef {object} ParsedRow
 * @property {number} index          position among game rows
 * @property {number} line           source line
 * @property {string} raw
 * @property {string} dateText
 * @property {string|null} dateIso   resolved, with offset
 * @property {string} timeText
 * @property {boolean} hasTime
 * @property {boolean} timeAssumed   meridiem was inferred
 * @property {string} homeText
 * @property {string} awayText
 * @property {string} venue
 * @property {string} division
 * @property {string} round
 * @property {string} event
 * @property {string} crew
 * @property {string} notes
 * @property {'scheduled'|'bye'|'tbd'|'postponed'|'rescheduled'|'cancelled'|'forfeit'} status
 * @property {boolean} isPlayable    false for BYE / cancelled — no products
 * @property {number} confidence
 * @property {Array<{level:string,message:string}>} flags
 */

/**
 * @param {string} input       anything a coach pasted
 * @param {object} [opts]
 * @param {string} [opts.timezone]
 * @param {number} [opts.seasonStartYear]  year for dates written without one
 * @param {string[]} [opts.roles]          override the column mapping
 * @param {number} [opts.headerRow]        override header detection (-1 = none)
 */
export function parseSchedule(input, opts = {}) {
  const timezone = opts.timezone || DEFAULT_TZ;
  const text = prepText(input);
  const sheet = detectFormat(text);
  const notes = [];

  // ---- header + roles ----
  let headerRow = opts.headerRow;
  let header = null;
  if (headerRow === undefined) {
    const found = detectHeader(sheet.rows);
    header = found || null;
    headerRow = found ? found.index : -1;
  } else if (headerRow >= 0) {
    header = { index: headerRow, cells: sheet.rows[headerRow]?.cells || [], mapped: (sheet.rows[headerRow]?.cells || []).map(roleForHeader) };
  }

  const columnCount = Math.max(sheet.columnCount, ...sheet.rows.map(r => r.cells.length), 1);
  let roles, assumedHomeAway = false, roleSource;
  if (opts.roles) {
    roles = opts.roles.slice(0, columnCount);
    roleSource = 'manual';
  } else if (header) {
    roles = new Array(columnCount).fill('ignore');
    header.mapped.forEach((m, i) => { if (m) roles[i] = m.role; });
    roleSource = 'header';
    // A header can be right about "Team" but silent about who is home.
    if (!roles.includes('home') && !roles.includes('away') && !roles.includes('matchup')) {
      const shape = inferRolesByShape(sheet.rows.slice(headerRow + 1), columnCount);
      shape.roles.forEach((r, i) => { if (roles[i] === 'ignore' && r !== 'ignore') roles[i] = r; });
      assumedHomeAway = shape.assumedHomeAway;
      roleSource = 'header+shape';
    }
  } else {
    const shape = inferRolesByShape(sheet.rows, columnCount);
    roles = shape.roles;
    assumedHomeAway = shape.assumedHomeAway;
    roleSource = 'shape';
    notes.push({ level: 'warn', line: 1, message: 'No header row found — columns were read from the values. Check the column mapping before importing.' });
  }
  while (roles.length < columnCount) roles.push('ignore');

  if (assumedHomeAway) {
    notes.push({ level: 'warn', line: header ? header.line : 1, message: 'Home/away was assumed from column order (left = home). Flip it above if this sheet lists the visitor first.' });
  }

  // ---- walk the rows ----
  const rows = [];
  let currentDate = '', currentRound = '', currentDivision = '', currentEvent = '', lastRowDate = '';
  const skipped = { blank: 0, noise: 0, repeatHeader: 0, section: 0 };
  // Banner lines above the first game — "WINTER HAVEN CLASSIC 2026". They are
  // not data, but they are the only place the event's real name is written.
  const titleCandidates = [];
  const noteTitle = (text) => {
    if (rows.length) return;
    const t = squish(text);
    if (t.length < 4 || t.length > 90 || !/[a-z]{3}/i.test(t)) return;
    if (NOISE_LINE_RES.some(re => re.test(t))) return;
    if (/\b(vs\.?|@|versus)\b/i.test(t)) return;
    if (titleCandidates.length < 6) titleCandidates.push(t);
  };

  for (let i = 0; i < sheet.rows.length; i++) {
    if (headerRow >= 0 && i <= headerRow) {
      // The banner above the header is where the event is actually named.
      if (i < headerRow) noteTitle(sheet.rows[i].raw);
      continue;
    }
    const srow = sheet.rows[i];
    const cls = classifyRow(srow, header ? { cells: header.cells } : null);

    if (cls.type === 'blank') { skipped.blank++; continue; }
    if (cls.type === 'noise') { skipped.noise++; noteTitle(srow.raw); continue; }
    if (cls.type === 'repeat-header') { skipped.repeatHeader++; continue; }
    if (cls.type === 'date-row') {
      currentDate = cls.dateText;
      if (cls.round) currentRound = cls.round;
      skipped.section++;
      continue;
    }
    if (cls.type === 'section-round') { currentRound = cls.round; skipped.section++; continue; }
    if (cls.type === 'section-division') { currentDivision = cls.division; skipped.section++; continue; }

    const row = readGameRow(srow, roles, sheet.format, {
      currentDate, currentRound, currentDivision, currentEvent, lastRowDate,
    });
    if (!row) { skipped.noise++; noteTitle(srow.cells.join(' ')); continue; }
    row.index = rows.length;
    if (row.dateText) lastRowDate = row.dateText;
    rows.push(row);
  }

  // ---- dates: resolve, then roll the year over for a season crossing NYE ----
  resolveDates(rows, { timezone, seasonStartYear: opts.seasonStartYear, notes });

  const stats = {
    format: sheet.format,
    delimiter: sheet.delimiter,
    columnCount,
    headerRow,
    roleSource,
    linesIn: text.split('\n').length,
    gameRows: rows.length,
    playable: rows.filter(r => r.isPlayable).length,
    withDate: rows.filter(r => r.dateIso).length,
    withTime: rows.filter(r => r.hasTime).length,
    skipped,
  };

  return { sheet, header, roles, roleSource, rows, notes, stats, timezone, titleCandidates };
}

function readGameRow(srow, roles, format, ctx) {
  let cells = srow.cells;
  let drifted = false;
  if (format !== 'freeform' && cells.filter(c => c.trim()).length < roles.filter(r => r !== 'ignore').length) {
    const re = realignByShape(cells, roles);
    cells = re.cells;
    drifted = re.drifted;
  }

  const pick = role => {
    const at = roles.indexOf(role);
    return at >= 0 ? squish(cells[at] || '') : '';
  };

  const row = {
    line: srow.line, raw: srow.raw,
    dateText: '', dateIso: null, timeText: '', hasTime: false, timeAssumed: false,
    endTimeText: '', homeText: '', awayText: '', venue: '', division: '', round: '',
    event: '', crew: '', notes: '', status: 'scheduled', isPlayable: true,
    divisionFrom: null, confidence: 1, flags: [], drifted,
  };

  if (format === 'freeform' || (!roles.includes('home') && !roles.includes('away') && !roles.includes('matchup'))) {
    const f = parseFreeformLine(cells.join(' '));
    row.dateText = f.dateText;
    row.timeText = f.timeText;
    row.homeText = f.home;
    row.awayText = f.away;
    row.venue = f.venue;
    row.division = f.division;
    if (row.division) row.divisionFrom = 'name';
    row.round = f.round;
    row.notes = f.notes;
    if (!f.home && !f.away) return null;                 // prose, not a game
  } else {
    row.dateText = pick('date');
    row.timeText = pick('time');
    row.endTimeText = pick('end_time');
    row.venue = pick('venue');
    row.division = pick('division');
    if (row.division) row.divisionFrom = 'column';
    row.round = pick('round');
    row.event = pick('event');
    row.crew = pick('crew');
    row.notes = pick('notes');
    const matchup = pick('matchup');
    if (matchup) {
      const stripped = matchup.replace(VENUE_AT_RE, (m, v) => {
        if (/\s+(?:vs\.?|v\.?|versus)\s+/i.test(matchup)) { if (!row.venue) row.venue = squish(v); return ''; }
        return m;
      });
      const m = parseMatchup(stripped || matchup);
      row.homeText = m.home || '';
      row.awayText = m.away || '';
      if (m.confidence < 0.7) row.flags.push({ level: 'warn', message: `Could not tell which side is home in "${matchup}".` });
    } else {
      row.homeText = pick('home');
      row.awayText = pick('away');
    }
    // The date/time may be fused into one cell ("Sat 9/13 10:00 AM").
    if (row.dateText && !row.timeText) {
      const t = row.dateText.match(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i) || row.dateText.match(/\b\d{1,2}:\d{2}\b/);
      if (t) row.timeText = t[0];
    }
  }

  if (!row.dateText && ctx.currentDate) {
    row.dateText = ctx.currentDate;
    row.flags.push({ level: 'info', message: 'Date inherited from the date row above.' });
  } else if (!row.dateText && ctx.lastRowDate) {
    // A blank date cell in a table means "same day as the row above" — the
    // universal convention, and the usual result of PDF column drift.
    row.dateText = ctx.lastRowDate;
    row.flags.push({ level: 'info', message: `Blank date cell — read as ${ctx.lastRowDate}, same as the row above.` });
  }
  if (!row.round && ctx.currentRound) row.round = ctx.currentRound;
  if (!row.division && ctx.currentDivision) {
    row.division = ctx.currentDivision;
    row.divisionFrom = 'section';
  }
  if (!row.event && ctx.currentEvent) row.event = ctx.currentEvent;

  // Division may only exist inside a team name ("Mulberry Panthers Minors").
  // A bare program marker ("LL", "High School") is NOT a division — it says
  // which organisation the team belongs to, and squads are not organised by it.
  if (!row.division) {
    const d = parseAgeGroup(`${row.homeText} ${row.awayText}`);
    if (d.key && (d.grades.length || d.ageMax !== null || d.levelClass)) {
      row.division = d.label;
      row.divisionFrom = 'name';
      row.flags.push({ level: 'info', message: `Division "${d.label}" read out of the team name.` });
    }
  }

  // ---- status keywords ----
  const hay = `${row.homeText} ${row.awayText} ${row.notes} ${row.raw}`;
  for (const p of STATUS_PATTERNS) {
    if (p.re.test(hay)) {
      row.status = p.status;
      if (p.drop) row.isPlayable = false;
      break;
    }
  }
  if (TBD_RE.test(row.awayText)) { row.awayText = 'TBD'; row.status = row.status === 'scheduled' ? 'tbd' : row.status; }
  if (TBD_RE.test(row.homeText)) { row.homeText = 'TBD'; row.status = row.status === 'scheduled' ? 'tbd' : row.status; }
  if (!row.homeText && !row.awayText) return null;

  // ---- time ----
  if (row.timeText) {
    const t = parseTimeRange(row.timeText);
    if (t) {
      row._time = t.start;
      row._endTime = t.end;
      row.hasTime = true;
      row.timeAssumed = t.assumedMeridiem;
      if (t.assumedMeridiem) {
        row.flags.push({ level: 'warn', message: `"${row.timeText}" has no AM/PM — read as ${fmtClock(t.start)}. Confirm.` });
      }
    } else {
      row.flags.push({ level: 'warn', message: `Could not read the time "${row.timeText}".` });
    }
  }
  if (!row.hasTime && row.endTimeText) {
    const t = parseTimeRange(row.endTimeText);
    if (t) row._endTime = t.start;
  }
  if (!row.hasTime && row.isPlayable) {
    row.flags.push({ level: 'warn', message: 'No start time — a live-stream window cannot be built without one.' });
  }
  if (drifted) row.flags.push({ level: 'info', message: 'Columns were re-seated by value type (the paste lost a cell).' });

  return row;
}

function fmtClock({ h, mi }) {
  const ap = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(mi).padStart(2, '0')} ${ap}`;
}

/**
 * Resolve every row's date, then fix the year on a season that crosses New Year.
 * A November→January drop of 6+ months means the calendar turned over; a
 * September→August wobble (someone typed the rows out of order) does not.
 */
function resolveDates(rows, { timezone, seasonStartYear, notes }) {
  const explicitYears = [];
  for (const r of rows) {
    if (!r.dateText) continue;
    const y = r.dateText.match(/\b(19|20)\d{2}\b/);
    if (y) explicitYears.push(Number(y[0]));
  }
  let year = seasonStartYear
    ?? (explicitYears.length ? Math.min(...explicitYears) : new Date().getFullYear());

  let prevMonth = null;
  let rolled = 0;
  for (const r of rows) {
    if (!r.dateText) {
      r.flags.push({ level: 'warn', message: 'No date on this row.' });
      r.confidence = Math.min(r.confidence, 0.4);
      continue;
    }
    const first = parseDateText(r.dateText, { timezone, referenceYear: year });
    if (!first) {
      r.flags.push({ level: 'warn', message: `Could not read the date "${r.dateText}".` });
      r.confidence = Math.min(r.confidence, 0.4);
      continue;
    }
    const hasYear = /\b(19|20)\d{2}\b/.test(r.dateText);
    if (hasYear) year = Number(r.dateText.match(/\b(19|20)\d{2}\b/)[0]);
    const month = Number(toIso(first.date, timezone).slice(5, 7));
    if (!hasYear && prevMonth !== null && month < prevMonth && prevMonth - month >= 6) {
      year += 1;
      rolled++;
    }
    prevMonth = month;

    const withTime = parseDateText(r.dateText, {
      timezone, referenceYear: year,
      defaultTime: r._time || null,
    });
    const base = withTime || first;
    r.dateIso = r._time
      ? toIso(zonedToUtc({
        y: Number(toIso(base.date, timezone).slice(0, 4)),
        mo: Number(toIso(base.date, timezone).slice(5, 7)),
        d: Number(toIso(base.date, timezone).slice(8, 10)),
        h: r._time.h, mi: r._time.mi,
      }, timezone), timezone)
      : toIso(base.date, timezone);
    r.dateKey = r.dateIso.slice(0, 10);
    r.confidence = Math.min(r.confidence, hasYear ? 1 : 0.9);
    if (r._endTime) {
      const d = r.dateIso.slice(0, 10);
      r.endIso = toIso(zonedToUtc({
        y: Number(d.slice(0, 4)), mo: Number(d.slice(5, 7)), d: Number(d.slice(8, 10)),
        h: r._endTime.h, mi: r._endTime.mi,
      }, timezone), timezone);
    }
  }
  if (rolled) {
    notes.push({
      level: 'info', line: 0,
      message: `Season crosses New Year — ${rolled} date${rolled > 1 ? 's' : ''} rolled into ${year}. Check the first January game.`,
    });
  }
  return rows;
}

/* ------------------------------------------------------------------ helpers */

/** Stable per-row fingerprint used for duplicate detection inside one paste. */
export function rowFingerprint(row) {
  return [
    row.dateKey || row.dateText,
    slugify(row.homeText),
    slugify(row.awayText),
  ].join('|');
}
