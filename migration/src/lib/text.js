/* ============================================================
   text.js — normalization + fuzzy matching primitives.
   All pure functions. No I/O, no state, no deps.

   This module is the reason the second migration attempt should
   work where the first one didn't: matching here is explainable
   (every score carries `signals`) and it is GUARDED — a 10U squad
   can never silently merge into a 12U squad, and a high-school
   team can never merge into a little-league team of the same name.
   ============================================================ */

// ---------------------------------------------------------------- basics

/** Windows-1252 code points that ISO-8859-1 lacks (0x80–0x9F). */
const CP1252_EXTRA = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
  0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c,
  0x017e: 0x9e, 0x0178: 0x9f,
};

/**
 * Repair UTF-8 bytes that were decoded as Windows-1252 ("Chain O â€™ Lakes").
 * Returns the input untouched when it doesn't look like mojibake, so this is
 * safe to run over every field.
 */
export function repairMojibake(s) {
  if (typeof s !== 'string' || !/[\u0080-\u00ff\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]/.test(s)) return s;
  const bytes = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp <= 0xff) bytes.push(cp);
    else if (CP1252_EXTRA[cp] !== undefined) bytes.push(CP1252_EXTRA[cp]);
    else return s;                          // not a cp1252 round-trip -> not mojibake
  }
  const decoded = Buffer.from(bytes).toString('utf8');
  // Mojibake always inflates length; a clean decode that shrinks the string and
  // introduces no U+FFFD is the signature we accept. Anything else stays as-is.
  if (decoded.includes('\ufffd') || decoded.length >= s.length) return s;
  return decoded;
}

/** Curly quotes/dashes/nbsp → ASCII. Keeps letters and accents intact. */
export function normalizePunctuation(s) {
  if (typeof s !== 'string') return '';
  return s
    .replace(/[‘’‚ʼ`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/[…]/g, '...')
    .replace(/[     ]/g, ' ')
    .replace(/[​-‍﻿]/g, '');
}

export function stripDiacritics(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
}

/** Strip emoji + pictographs (product titles love these). */
export function stripEmoji(s) {
  return String(s).replace(
    /[\u{1f000}-\u{1ffff}\u{fe00}-\u{fe0f}\u{2190}-\u{21ff}\u{2300}-\u{27bf}\u{2b00}-\u{2bff}\u{200d}]/gu, ' ',
  );
}

/** Collapse runs of whitespace and trim. */
export function squish(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/** Clean a value straight off the wire: mojibake → punctuation → squish. */
export function cleanField(s) {
  if (s == null) return '';
  return squish(normalizePunctuation(repairMojibake(String(s))));
}

/** URL-safe slug. Stable: same input → same slug, forever. */
export function slugify(s, { maxLength = 80, separator = '-' } = {}) {
  const base = stripEmoji(stripDiacritics(normalizePunctuation(repairMojibake(String(s ?? '')))))
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, separator)
    .replace(new RegExp(`\\${separator}{2,}`, 'g'), separator)
    .replace(new RegExp(`^\\${separator}|\\${separator}$`, 'g'), '');
  return base.slice(0, maxLength).replace(new RegExp(`\\${separator}$`), '');
}

/* Abbreviations seen in youth-sports data. Expanded so that
   "Lakeland LL Dreadnaughts" and "Lakeland Little League Dreadnaughts"
   compare as the same string — which is exactly what makes them NOT
   match "Lakeland Dreadnaughts" (HS). Expansion helps both directions. */
export const ABBREVIATIONS = {
  ll: 'little league', 'l l': 'little league',
  hs: 'high school', 'h s': 'high school',
  ms: 'middle school',
  jv: 'junior varsity',
  vars: 'varsity', v: 'varsity',
  jr: 'junior', sr: 'senior',
  st: 'saint',
  ath: 'athletic', athl: 'athletic',
  assn: 'association', assoc: 'association',
  org: 'organization',
  co: 'county', cty: 'county',
  pk: 'park',
  bb: 'baseball', fb: 'football', sb: 'softball', bkb: 'basketball',
  tourn: 'tournament', tourney: 'tournament', trnmt: 'tournament',
  chmp: 'championship', champs: 'championship', champ: 'championship',
  inv: 'invitational', invit: 'invitational',
  u: 'u',                                   // keep age codes intact
};

/**
 * Comparison form of a name:
 *   mojibake repair → punctuation → diacritics → lowercase →
 *   age-code canonicalization → abbreviation expansion → squish.
 * "Lakeland Eagles - 12U", "LAKELAND EAGLES 12u" and "Lakeland Eagles (12U)"
 * all collapse to "lakeland eagles 12u".
 */
export function normalizeName(s, { expand = true, keepNumbers = true } = {}) {
  let t = stripEmoji(stripDiacritics(normalizePunctuation(repairMojibake(String(s ?? ''))))).toLowerCase();
  t = t.replace(/&/g, ' and ');
  t = canonicalizeAgeCodes(t);
  t = t.replace(/[^a-z0-9\s]/g, ' ');
  t = squish(t);
  if (!keepNumbers) t = squish(t.replace(/\b\d+\b/g, ' '));
  if (!expand) return t;
  return squish(
    t.split(' ').map(w => ABBREVIATIONS[w] || w).join(' '),
  );
}

/** "12-U", "12 and under", "12 & under", "12u" → "12u"; "8th grade" → "8th grade". */
export function canonicalizeAgeCodes(lower) {
  return String(lower)
    .replace(/\b(\d{1,2})\s*(?:-|–|—)?\s*(?:and|&)\s*under\b/g, '$1u')
    .replace(/\b(\d{1,2})\s*[-\s]\s*u\b/g, '$1u')
    .replace(/\bunder\s*(\d{1,2})\b/g, '$1u')
    .replace(/\b(\d{1,2})\s*u\b/g, '$1u');
}

export function tokenize(s) {
  const n = typeof s === 'string' ? normalizeName(s) : '';
  return n ? n.split(' ') : [];
}

/** "Lakeland Eagles" -> "LE" (used for team abbr fallbacks). */
export function initials(s, max = 3) {
  return tokenize(s).filter(w => !STOPWORDS.has(w)).slice(0, max).map(w => w[0].toUpperCase()).join('');
}

const STOPWORDS = new Set(['the', 'of', 'and', 'a', 'an', 'at', 'in', 'on', 'for', 'vs', 'v']);

const PAD = '\u0001';

/** Character n-grams (padded), used for Dice similarity. */
export function ngrams(s, n = 3, { pad = true } = {}) {
  const t = pad ? `${PAD.repeat(n - 1)}${s}${PAD.repeat(n - 1)}` : String(s);
  const out = [];
  for (let i = 0; i + n <= t.length; i++) out.push(t.slice(i, i + n));
  return out;
}

/** Sørensen–Dice over character n-grams. 0..1 */
export function ngramDice(a, b, n = 3) {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const A = ngrams(a, n), B = ngrams(b, n);
  const counts = new Map();
  for (const g of A) counts.set(g, (counts.get(g) || 0) + 1);
  let hits = 0;
  for (const g of B) {
    const c = counts.get(g);
    if (c > 0) { counts.set(g, c - 1); hits++; }
  }
  return (2 * hits) / (A.length + B.length);
}

// ---------------------------------------------------------------- distances

/** Levenshtein edit distance. Two-row DP; `max` enables early exit. */
export function levenshtein(a, b, { max = Infinity } = {}) {
  a = String(a ?? ''); b = String(b ?? '');
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (a.length > b.length) { const t = a; a = b; b = t; }

  let prev = new Array(a.length + 1);
  let cur = new Array(a.length + 1);
  for (let i = 0; i <= a.length; i++) prev[i] = i;

  for (let j = 1; j <= b.length; j++) {
    cur[0] = j;
    let rowMin = cur[0];
    const bc = b.charCodeAt(j - 1);
    for (let i = 1; i <= a.length; i++) {
      const cost = a.charCodeAt(i - 1) === bc ? 0 : 1;
      cur[i] = Math.min(cur[i - 1] + 1, prev[i] + 1, prev[i - 1] + cost);
      if (cur[i] < rowMin) rowMin = cur[i];
    }
    if (rowMin > max) return max + 1;
    const t = prev; prev = cur; cur = t;
  }
  return prev[a.length];
}

/** 1 - normalized edit distance. 0..1 */
export function levenshteinRatio(a, b) {
  a = String(a ?? ''); b = String(b ?? '');
  const len = Math.max(a.length, b.length);
  if (!len) return 1;
  return 1 - levenshtein(a, b) / len;
}

/** Jaro similarity. 0..1 */
export function jaro(a, b) {
  a = String(a ?? ''); b = String(b ?? '');
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const window = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aFlags = new Array(a.length).fill(false);
  const bFlags = new Array(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    const lo = Math.max(0, i - window), hi = Math.min(i + window + 1, b.length);
    for (let j = lo; j < hi; j++) {
      if (bFlags[j] || a[i] !== b[j]) continue;
      aFlags[i] = bFlags[j] = true; matches++; break;
    }
  }
  if (!matches) return 0;
  let transpositions = 0, k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aFlags[i]) continue;
    while (!bFlags[k]) k++;
    if (a[i] !== b[k]) transpositions++;
    k++;
  }
  transpositions /= 2;
  return (matches / a.length + matches / b.length + (matches - transpositions) / matches) / 3;
}

/** Jaro–Winkler with the standard 0.1 prefix bonus (max 4 chars). */
export function jaroWinkler(a, b, { prefixScale = 0.1, boostThreshold = 0.7 } = {}) {
  const j = jaro(a, b);
  if (j < boostThreshold) return j;
  a = String(a ?? ''); b = String(b ?? '');
  let prefix = 0;
  const lim = Math.min(4, a.length, b.length);
  while (prefix < lim && a[prefix] === b[prefix]) prefix++;
  return j + prefix * prefixScale * (1 - j);
}

/**
 * fuzzywuzzy-style token_set_ratio: compares the shared tokens against each
 * side's remainder, takes the best. Order-insensitive and tolerant of extra
 * words — "Eagles 12U Lakeland" vs "Lakeland Eagles 12U" scores 1.
 */
export function tokenSetRatio(a, b) {
  const A = new Set(tokenize(a));
  const B = new Set(tokenize(b));
  if (!A.size && !B.size) return 1;
  if (!A.size || !B.size) return 0;
  const inter = [...A].filter(t => B.has(t)).sort();
  const restA = [...A].filter(t => !B.has(t)).sort();
  const restB = [...B].filter(t => !A.has(t)).sort();
  const s0 = inter.join(' ');
  const s1 = squish(`${s0} ${restA.join(' ')}`);
  const s2 = squish(`${s0} ${restB.join(' ')}`);
  return Math.max(levenshteinRatio(s0, s1), levenshteinRatio(s0, s2), levenshteinRatio(s1, s2));
}

/** Token containment: what fraction of the smaller side's tokens appear in the other. */
export function tokenContainment(a, b) {
  const A = new Set(tokenize(a)), B = new Set(tokenize(b));
  if (!A.size || !B.size) return 0;
  const [small, big] = A.size <= B.size ? [A, B] : [B, A];
  let hit = 0;
  for (const t of small) if (big.has(t)) hit++;
  return hit / small.size;
}

// ---------------------------------------------------------------- phonetics

/**
 * Double Metaphone (Lawrence Philips). Returns [primary, secondary].
 * Implements the standard English rule set — enough to make "Dreadnaughts"
 * and "Dreadnaughts" agree through OCR/typo drift, and to keep "Storm" and
 * "Sturm" close without pulling in unrelated words.
 */
export function doubleMetaphone(input, maxLength = 6) {
  const w = stripDiacritics(String(input ?? '')).toUpperCase().replace(/[^A-Z]/g, '');
  if (!w) return ['', ''];
  let primary = '', secondary = '', pos = 0;
  const len = w.length, last = len - 1;

  const at = i => (i >= 0 && i < len ? w[i] : '');
  const slice = (i, n) => w.slice(Math.max(0, i), Math.max(0, i) + n);
  const isVowel = c => 'AEIOUY'.includes(c);
  const add = (p, s = p) => { primary += p; secondary += s; };
  const has = (i, n, ...opts) => opts.includes(slice(i, n));

  // Skip silent leading letters
  if (has(0, 2, 'GN', 'KN', 'PN', 'WR', 'PS')) pos = 1;
  if (at(0) === 'X') { add('S'); pos = 1; }          // "Xavier" -> S

  const slavoGermanic = /W|K|CZ|WITZ/.test(w);

  while (pos < len && (primary.length < maxLength || secondary.length < maxLength)) {
    const c = at(pos);
    switch (c) {
      case 'A': case 'E': case 'I': case 'O': case 'U': case 'Y':
        if (pos === 0) add('A');
        pos++; break;

      case 'B': add('P'); pos += at(pos + 1) === 'B' ? 2 : 1; break;

      case 'C':
        if (pos > 1 && !isVowel(at(pos - 2)) && has(pos - 1, 3, 'ACH') && at(pos + 2) !== 'I'
            && (at(pos + 2) !== 'E' || has(pos - 2, 6, 'BACHER', 'MACHER'))) { add('K'); pos += 2; break; }
        if (pos === 0 && has(0, 6, 'CAESAR')) { add('S'); pos += 2; break; }
        if (has(pos, 4, 'CHIA')) { add('K'); pos += 2; break; }
        if (has(pos, 2, 'CH')) {
          if (pos > 0 && has(pos, 4, 'CHAE')) { add('K', 'X'); pos += 2; break; }
          if (pos === 0 && (has(pos + 1, 5, 'HARAC', 'HARIS') || has(pos + 1, 3, 'HOR', 'HYM', 'HIA', 'HEM'))
              && !has(0, 5, 'CHORE')) { add('K'); pos += 2; break; }
          if (has(0, 4, 'VAN ', 'VON ') || has(0, 3, 'SCH') || has(pos - 2, 6, 'ORCHES', 'ARCHIT', 'ORCHID')
              || 'TS'.includes(at(pos + 2)) || ((pos === 0 || 'AOUE'.includes(at(pos - 1)))
              && 'LRNMBHFVW'.includes(at(pos + 2)))) { add('K'); pos += 2; break; }
          if (pos > 0) add(has(0, 2, 'MC') ? 'K' : 'X', 'K');
          else add('X');
          pos += 2; break;
        }
        if (has(pos, 2, 'CZ') && !has(pos - 2, 4, 'WICZ')) { add('S', 'X'); pos += 2; break; }
        if (has(pos + 1, 3, 'CIA')) { add('X'); pos += 3; break; }
        if (has(pos, 2, 'CC') && !(pos === 1 && at(0) === 'M')) {
          if ('IEH'.includes(at(pos + 2)) && !has(pos + 2, 2, 'HU')) {
            if ((pos === 1 && at(0) === 'A') || has(pos - 1, 5, 'UCCEE', 'UCCES')) { add('KS'); }
            else { add('X'); }
            pos += 3; break;
          }
          add('K'); pos += 2; break;
        }
        if (has(pos, 2, 'CK', 'CG', 'CQ')) { add('K'); pos += 2; break; }
        if (has(pos, 2, 'CI', 'CE', 'CY')) { add('S'); pos += 2; break; }
        add('K');
        pos += has(pos + 1, 2, ' C', ' Q', ' G') ? 3 : (' CQG'.includes(at(pos + 1)) ? 2 : 1);
        break;

      case 'D':
        if (has(pos, 2, 'DG')) {
          if ('IEY'.includes(at(pos + 2))) { add('J'); pos += 3; }
          else { add('TK'); pos += 2; }
          break;
        }
        add('T'); pos += has(pos, 2, 'DT', 'DD') ? 2 : 1; break;

      case 'F': add('F'); pos += at(pos + 1) === 'F' ? 2 : 1; break;

      case 'G':
        if (at(pos + 1) === 'H') {
          if (pos > 0 && !isVowel(at(pos - 1))) { add('K'); pos += 2; break; }
          if (pos < 3 && pos === 0) { add(at(pos + 2) === 'I' ? 'J' : 'K'); pos += 2; break; }
          if ((pos > 1 && 'BHD'.includes(at(pos - 2))) || (pos > 2 && 'BHD'.includes(at(pos - 3)))
              || (pos > 3 && 'BH'.includes(at(pos - 4)))) { pos += 2; break; }   // silent: "naught", "laugh"
          if (pos > 2 && at(pos - 1) === 'U' && 'CGLRT'.includes(at(pos - 3))) { add('F'); pos += 2; break; }
          if (pos > 0 && at(pos - 1) !== 'I') { add('K'); }
          pos += 2; break;
        }
        if (at(pos + 1) === 'N') {
          if (pos === 1 && isVowel(at(0)) && !slavoGermanic) { add('KN', 'N'); }
          else if (!has(pos + 2, 2, 'EY') && at(pos + 1) !== 'Y' && !slavoGermanic) { add('N', 'KN'); }
          else { add('KN'); }
          pos += 2; break;
        }
        if (has(pos + 1, 2, 'LI') && !slavoGermanic) { add('KL', 'L'); pos += 2; break; }
        if (pos === 0 && (at(pos + 1) === 'Y' || has(pos + 1, 2, 'ES', 'EP', 'EB', 'EL', 'EY', 'IB', 'IL', 'IN', 'IE', 'EI', 'ER'))) {
          add('K', 'J'); pos += 2; break;
        }
        if ((has(pos + 1, 2, 'ER') || at(pos + 1) === 'Y') && !has(0, 6, 'DANGER', 'RANGER', 'MANGER')
            && !'EI'.includes(at(pos - 1)) && !has(pos - 1, 3, 'RGY', 'OGY')) { add('K', 'J'); pos += 2; break; }
        if ('EIY'.includes(at(pos + 1)) || has(pos - 1, 4, 'AGGI', 'OGGI')) {
          if (has(0, 4, 'VAN ', 'VON ') || has(0, 3, 'SCH') || has(pos + 1, 2, 'ET')) { add('K'); }
          else if (has(pos + 1, 4, 'IER ')) { add('J'); }
          else { add('J', 'K'); }
          pos += 2; break;
        }
        add('K'); pos += at(pos + 1) === 'G' ? 2 : 1; break;

      case 'H':
        if ((pos === 0 || isVowel(at(pos - 1))) && isVowel(at(pos + 1))) { add('H'); pos += 2; }
        else pos++;
        break;

      case 'J':
        if (has(pos, 4, 'JOSE') || has(0, 4, 'SAN ')) {
          if ((pos === 0 && at(pos + 4) === ' ') || has(0, 4, 'SAN ')) add('H');
          else add('J', 'H');
          pos++; break;
        }
        if (pos === 0) add('J', 'A');
        else if (isVowel(at(pos - 1)) && !slavoGermanic && 'AO'.includes(at(pos + 1))) add('J', 'H');
        else if (pos === last) add('J', '');
        else if (!'LTKSNMBZ'.includes(at(pos + 1)) && !'SKL'.includes(at(pos - 1))) add('J');
        pos += at(pos + 1) === 'J' ? 2 : 1; break;

      case 'K': add('K'); pos += at(pos + 1) === 'K' ? 2 : 1; break;

      case 'L':
        if (at(pos + 1) === 'L') {
          if ((pos === len - 3 && has(pos - 1, 4, 'ILLO', 'ILLA', 'ALLE'))
              || ((has(last - 1, 2, 'AS', 'OS') || 'AO'.includes(at(last))) && has(pos - 1, 4, 'ALLE'))) {
            add('L', ''); pos += 2; break;
          }
          pos += 2; add('L'); break;
        }
        add('L'); pos++; break;

      case 'M':
        add('M');
        pos += (has(pos - 1, 3, 'UMB') && (pos + 1 === last || has(pos + 2, 2, 'ER'))) || at(pos + 1) === 'M' ? 2 : 1;
        break;

      case 'N': add('N'); pos += at(pos + 1) === 'N' ? 2 : 1; break;

      case 'P':
        if (at(pos + 1) === 'H') { add('F'); pos += 2; break; }
        add('P'); pos += 'PB'.includes(at(pos + 1)) ? 2 : 1; break;

      case 'Q': add('K'); pos += at(pos + 1) === 'Q' ? 2 : 1; break;

      case 'R':
        if (pos === last && !slavoGermanic && has(pos - 2, 2, 'IE') && !has(pos - 4, 2, 'ME', 'MA')) add('', 'R');
        else add('R');
        pos += at(pos + 1) === 'R' ? 2 : 1; break;

      case 'S':
        if (has(pos - 1, 3, 'ISL', 'YSL')) { pos++; break; }
        if (pos === 0 && has(pos, 5, 'SUGAR')) { add('X', 'S'); pos++; break; }
        if (has(pos, 2, 'SH')) {
          if (has(pos + 1, 4, 'HEIM', 'HOEK', 'HOLM', 'HOLZ')) add('S');
          else add('X');
          pos += 2; break;
        }
        if (has(pos, 3, 'SIO', 'SIA') || has(pos, 4, 'SIAN')) { add('S', 'X'); pos += 3; break; }
        if ((pos === 0 && 'MNLW'.includes(at(pos + 1))) || at(pos + 1) === 'Z') {
          add('S', 'X'); pos += at(pos + 1) === 'Z' ? 2 : 1; break;
        }
        if (has(pos, 3, 'SCH')) {
          if (at(pos + 3) === 'W') { add(has(0, 3, 'SCH') ? 'X' : 'SK'); pos += 3; break; }
          if ('OERAU'.includes(at(pos + 3)) && !'EIY'.includes(at(pos + 3))) { add('SK'); pos += 3; break; }
          if ('ERA'.includes(at(pos + 3))) { add('SK'); pos += 3; break; }
          if (isVowel(at(pos + 3))) { add('X', 'SK'); pos += 3; break; }
          add('X'); pos += 3; break;
        }
        if (pos === last && has(pos - 2, 3, 'AI', 'OI')) { add('', 'S'); pos++; break; }
        add('S'); pos += 'SZ'.includes(at(pos + 1)) ? 2 : 1; break;

      case 'T':
        if (has(pos, 4, 'TION')) { add('X'); pos += 3; break; }
        if (has(pos, 3, 'TIA', 'TCH')) { add('X'); pos += 3; break; }
        if (has(pos, 2, 'TH') || has(pos, 3, 'TTH')) {
          if (has(pos + 2, 2, 'OM', 'AM') || has(0, 4, 'VAN ', 'VON ') || has(0, 3, 'SCH')) add('T');
          else add('0', 'T');
          pos += 2; break;
        }
        add('T'); pos += 'TD'.includes(at(pos + 1)) ? 2 : 1; break;

      case 'V': add('F'); pos += at(pos + 1) === 'V' ? 2 : 1; break;

      case 'W':
        if (has(pos, 2, 'WR')) { add('R'); pos += 2; break; }
        if (pos === 0 && (isVowel(at(pos + 1)) || has(pos, 2, 'WH'))) {
          add('A', 'F'); pos++; break;
        }
        if ((pos === last && isVowel(at(pos - 1))) || has(pos - 1, 5, 'EWSKI', 'EWSKY', 'OWSKI', 'OWSKY') || has(0, 3, 'SCH')) {
          add('', 'F'); pos++; break;
        }
        if (has(pos, 4, 'WICZ', 'WITZ')) { add('TS', 'FX'); pos += 4; break; }
        pos++; break;

      case 'X':
        if (!(pos === last && (has(pos - 3, 3, 'IAU', 'EAU') || has(pos - 2, 2, 'AU', 'OU')))) add('KS');
        pos += 'CX'.includes(at(pos + 1)) ? 2 : 1; break;

      case 'Z':
        if (at(pos + 1) === 'H') { add('J'); pos += 2; break; }
        if (has(pos + 1, 2, 'ZO', 'ZI', 'ZA') || (slavoGermanic && pos > 0 && at(pos - 1) !== 'T')) add('S', 'TS');
        else add('S');
        pos += at(pos + 1) === 'Z' ? 2 : 1; break;

      default: pos++;
    }
  }
  return [primary.slice(0, maxLength), secondary.slice(0, maxLength)];
}

/** Phonetic agreement over token lists. 0..1 */
export function phoneticSimilarity(a, b) {
  const A = tokenize(a).filter(t => !STOPWORDS.has(t));
  const B = tokenize(b).filter(t => !STOPWORDS.has(t));
  if (!A.length || !B.length) return 0;
  const codes = list => list.map(t => doubleMetaphone(t).filter(Boolean));
  const CA = codes(A), CB = codes(B);
  let hits = 0;
  const used = new Set();
  for (const ca of CA) {
    for (let j = 0; j < CB.length; j++) {
      if (used.has(j)) continue;
      if (ca.some(x => x && CB[j].includes(x))) { used.add(j); hits++; break; }
    }
  }
  return hits / Math.max(CA.length, CB.length);
}

// ---------------------------------------------------------------- guards

/** Age codes present in a name: "12U" → 12. */
export function extractAgeCodes(s) {
  const n = normalizeName(s);
  const out = new Set();
  for (const m of n.matchAll(/\b(\d{1,2})u\b/g)) out.add(Number(m[1]));
  for (const m of n.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)\s+grade\b/g)) out.add(`g${m[1]}`);
  return [...out];
}

/** Competitive level tokens that must never be conflated. */
export const LEVEL_TOKENS = {
  varsity: 'varsity', jv: 'jv', 'junior varsity': 'jv', freshman: 'freshman', frosh: 'freshman',
  majors: 'majors', minors: 'minors', 'coach pitch': 'coach-pitch', tball: 'tball', 't ball': 'tball',
  'senior league': 'senior-league', 'junior league': 'junior-league', 'intermediate': 'intermediate',
  'little league': 'little-league', 'high school': 'high-school', 'middle school': 'middle-school',
  travel: 'travel', select: 'select', rec: 'rec', recreational: 'rec', academy: 'academy',
};

export function extractLevels(s) {
  const n = ` ${normalizeName(s)} `;
  const out = new Set();
  for (const [phrase, tag] of Object.entries(LEVEL_TOKENS)) {
    if (n.includes(` ${phrase} `)) out.add(tag);
  }
  return [...out];
}

/** 4-digit years mentioned in a name (season/tournament disambiguation). */
export function extractYears(s) {
  return [...new Set([...String(s ?? '').matchAll(/\b(19|20)(\d{2})\b/g)].map(m => Number(m[0])))];
}

/* Levels that are mutually exclusive when both sides declare one. */
/* Levels that describe WHICH ORGANISATION a team belongs to. Mismatching one of
   these is a much stronger signal of "different team" than a competitive level. */
const ORG_LEVELS = new Set(['little-league', 'high-school', 'middle-school', 'academy', 'travel', 'select', 'rec']);

const LEVEL_CONFLICTS = [
  ['varsity', 'jv'], ['varsity', 'freshman'], ['jv', 'freshman'],
  ['majors', 'minors'], ['majors', 'coach-pitch'], ['minors', 'coach-pitch'],
  ['tball', 'majors'], ['tball', 'minors'],
  ['high-school', 'little-league'], ['high-school', 'middle-school'],
  ['little-league', 'middle-school'],
  ['senior-league', 'junior-league'],
];

/**
 * Hard blockers between two names. A non-empty result means "these are NOT
 * the same entity, no matter how similar the strings look".
 * This is the guard that keeps "Lakeland Dreadnaughts" (HS varsity) apart
 * from "Lakeland Little League Dreadnaughts 10U".
 */
export function matchBlockers(a, b) {
  const reasons = [];

  const ageA = extractAgeCodes(a), ageB = extractAgeCodes(b);
  if (ageA.length && ageB.length && !ageA.some(x => ageB.includes(x))) {
    reasons.push({ code: 'age-mismatch', a: ageA, b: ageB, why: 'different age divisions' });
  }

  const lvA = extractLevels(a), lvB = extractLevels(b);
  for (const [x, y] of LEVEL_CONFLICTS) {
    if ((lvA.includes(x) && lvB.includes(y)) || (lvA.includes(y) && lvB.includes(x))) {
      reasons.push({ code: 'level-conflict', a: x, b: y, why: `${x} is not ${y}` });
    }
  }
  // one side explicitly says little league / high school, the other says nothing:
  // not a blocker, but the caller sees it in signals.
  return reasons;
}

// ---------------------------------------------------------------- bestMatch

export const DEFAULT_WEIGHTS = {
  tokenSet: 0.30,        // order-insensitive, tolerant of extra words
  jaro: 0.22,            // typo/OCR drift
  levenshtein: 0.16,
  ngram: 0.16,
  phonetic: 0.08,
  containment: 0.08,
};

/**
 * Rank `candidates` against `query`, explaining every score.
 *
 * @param {string} query
 * @param {Array<any>} candidates
 * @param {object} [opts]
 * @param {(c:any)=>string} [opts.key]        candidate -> comparable name
 * @param {(c:any)=>string[]} [opts.aliases]  extra names to try (best alias wins)
 * @param {number} [opts.limit=5]
 * @param {number} [opts.minScore=0]
 * @param {object} [opts.weights]
 * @param {boolean} [opts.guards=true]        apply matchBlockers()
 * @param {number} [opts.blockedScore=0.15]   score ceiling for blocked pairs
 * @returns {Array<{candidate:any,name:string,score:number,signals:object,blocked:boolean,reasons:Array}>}
 *
 * Interpreting the score (thresholds live in config.matching):
 *   >= 0.92  auto-merge
 *   >= 0.72  send to human review (out/review/*.csv)
 *   <  0.72  treat as a new entity
 */
export function bestMatch(query, candidates, opts = {}) {
  const {
    key = (c) => (typeof c === 'string' ? c : c?.name ?? ''),
    aliases = () => [],
    limit = 5, minScore = 0, guards = true, blockedScore = 0.15,
  } = opts;
  const weights = { ...DEFAULT_WEIGHTS, ...(opts.weights || {}) };
  const wSum = Object.values(weights).reduce((a, b) => a + b, 0) || 1;

  const qRaw = cleanField(query);
  const qNorm = normalizeName(qRaw);

  const scored = [];
  for (const candidate of candidates || []) {
    const names = [key(candidate), ...(aliases(candidate) || [])].filter(Boolean).map(cleanField);
    if (!names.length) continue;
    let best = null;
    for (const name of names) {
      const s = scorePair(qRaw, qNorm, name, weights, wSum, guards, blockedScore);
      if (!best || s.score > best.score) best = { ...s, name };
    }
    if (best && best.score >= minScore) scored.push({ candidate, ...best });
  }

  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return scored.slice(0, limit);
}

function scorePair(qRaw, qNorm, name, weights, wSum, guards, blockedScore) {
  const cNorm = normalizeName(name);
  const signals = {
    exact: qRaw === name ? 1 : 0,
    normEqual: qNorm === cNorm ? 1 : 0,
    jaro: round3(jaroWinkler(qNorm, cNorm)),
    levenshtein: round3(levenshteinRatio(qNorm, cNorm)),
    tokenSet: round3(tokenSetRatio(qNorm, cNorm)),
    ngram: round3(ngramDice(qNorm, cNorm)),
    phonetic: round3(phoneticSimilarity(qNorm, cNorm)),
    containment: round3(tokenContainment(qNorm, cNorm)),
    ageCodes: { a: extractAgeCodes(qRaw), b: extractAgeCodes(name) },
    levels: { a: extractLevels(qRaw), b: extractLevels(name) },
    years: { a: extractYears(qRaw), b: extractYears(name) },
  };

  let score = 0;
  for (const [k, w] of Object.entries(weights)) score += (signals[k] ?? 0) * w;
  score /= wSum;
  if (signals.exact || signals.normEqual) score = 1;

  // Soft penalty: one side names a year, the other names a different one.
  if (signals.years.a.length && signals.years.b.length
      && !signals.years.a.some(y => signals.years.b.includes(y))) {
    score *= 0.85;
    signals.yearPenalty = true;
  }
  // Soft penalty: one side declares a level the other never mentions.
  // Organisation-type markers (little league / high school / academy) are identity,
  // not decoration, so they cost far more than a competitive-level word.
  const onlyA = signals.levels.a.filter(l => !signals.levels.b.includes(l));
  const onlyB = signals.levels.b.filter(l => !signals.levels.a.includes(l));
  const asym = [...onlyA, ...onlyB];
  if (asym.length) {
    const cost = asym.reduce((t, l) => t + (ORG_LEVELS.has(l) ? 0.18 : 0.10), 0);
    score *= 1 - Math.min(0.45, cost);
    signals.levelAsymmetry = asym;
  }

  const reasons = guards ? matchBlockers(qRaw, name) : [];
  const blocked = reasons.length > 0;
  if (blocked) score = Math.min(score, blockedScore);

  return { score: round3(score), signals, blocked, reasons };
}

function round3(n) { return Math.round(n * 1000) / 1000; }

/** Human sentence explaining a bestMatch() row — printed into review CSVs. */
export function explainMatch(row) {
  if (!row) return 'no candidate';
  if (row.blocked) return `BLOCKED: ${row.reasons.map(r => r.why).join('; ')}`;
  const s = row.signals;
  const bits = [];
  if (s.normEqual) bits.push('identical after normalization');
  else {
    bits.push(`token-set ${(s.tokenSet * 100).toFixed(0)}%`);
    bits.push(`jaro-winkler ${(s.jaro * 100).toFixed(0)}%`);
    if (s.phonetic >= 0.8) bits.push('sounds the same');
    if (s.containment === 1) bits.push('all tokens contained');
  }
  if (s.ageCodes.a.length || s.ageCodes.b.length) {
    bits.push(`age ${s.ageCodes.a.join('/') || '—'} vs ${s.ageCodes.b.join('/') || '—'}`);
  }
  if (s.levelAsymmetry?.length) bits.push(`level only on one side: ${s.levelAsymmetry.join(', ')}`);
  return bits.join(', ');
}

/** Truncate for CSV/report cells without cutting a surrogate pair. */
export function truncate(s, n = 120) {
  const t = String(s ?? '');
  return [...t].length <= n ? t : [...t].slice(0, n - 1).join('') + '…';
}

export function titleCase(s) {
  return cleanField(s).split(' ').map(w =>
    /^[A-Z0-9'&.-]+$/.test(w) && w.length <= 4 ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
  ).join(' ');
}
