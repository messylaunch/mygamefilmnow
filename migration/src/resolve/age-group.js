/* ============================================================
   age-group.js — read a division / age group out of ANY string.

   Youth sports writes the same division eleven different ways
   ("12U", "12-U", "12 and Under", "U12", "Varsity", "8th Grade",
   "Majors", "Coach Pitch", "Senior League"...). Every one of them has
   to land on ONE canonical key, or the same squad shows up three times
   and a parent's Team Pass points at the wrong roster.

   Two jobs, and they pull in opposite directions:
     1. COLLAPSE spelling variants  -> canonicalLabel() / divisionNorm().key
     2. REFUSE to collapse real differences -> levelConflict()
        (Majors is not Minors; high school is not Little League.)

   The pattern table is exported so the review UI can show the owner
   exactly which rule fired on a string it got wrong.
   ============================================================ */

import {
  repairMojibake, normalizePunctuation, stripDiacritics, squish,
} from '../lib/text.js';

/** `level` enum. Coarse "what kind of program is this" bucket. */
export const LEVEL_ENUM = Object.freeze([
  'youth_age', 'little_league', 'middle_school', 'high_school', 'travel', 'adult', 'unknown',
]);

/**
 * Levels that describe WHICH ORGANISATION a team belongs to. Two different
 * members of this set on the same name is a hard "these are not the same team".
 * `youth_age` and `unknown` are deliberately absent — they mean "unspecified".
 */
export const ORG_LEVELS = Object.freeze(
  new Set(['little_league', 'middle_school', 'high_school', 'travel', 'adult']),
);

/** Fine-grained competitive class. Mirrors the tags in lib/text.js LEVEL_TOKENS. */
export const CLASS_LABELS = Object.freeze({
  varsity: 'Varsity', jv: 'JV', freshman: 'Freshman',
  tball: 'Tee Ball', 'coach-pitch': 'Coach Pitch', 'machine-pitch': 'Machine Pitch',
  minors: 'Minors', majors: 'Majors', intermediate: 'Intermediate 50/70',
  'junior-league': 'Juniors', 'senior-league': 'Seniors',
  travel: 'Travel', select: 'Select', rec: 'Rec', aau: 'AAU', academy: 'Academy',
  open: 'Open', adult: 'Adult',
});

const HS_CLASSES = new Set(['varsity', 'jv', 'freshman']);
const LL_CLASSES = new Set([
  'tball', 'coach-pitch', 'machine-pitch', 'minors', 'majors',
  'intermediate', 'junior-league', 'senior-league',
]);

const LEVEL_LABELS = {
  little_league: 'Little League', middle_school: 'Middle School',
  high_school: 'High School', travel: 'Travel', adult: 'Adult', youth_age: '', unknown: '',
};

export const SPORTS = Object.freeze([
  'baseball', 'softball', 'football', 'basketball', 'soccer', 'volleyball',
  'hockey', 'lacrosse', 'wrestling', 'flag football', 'tennis', 'track',
]);

/**
 * Comparison form used by every pattern below: lower-cased, mojibake-repaired,
 * de-accented, apostrophes dropped ("men's" -> "mens"), `&` spelled out.
 * `-` and `/` survive because "12-U", "10-12", "7/8 Grade" and "50/70" need them.
 */
export function prepDivision(s) {
  return squish(
    stripDiacritics(normalizePunctuation(repairMojibake(String(s ?? ''))))
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/['`´’]/g, '')
      .replace(/[^a-z0-9/\-\s]/g, ' '),
  );
}

/* ------------------------------------------------------------------ table */

/**
 * The rule table, in priority order. `kind` decides what the match contributes:
 *   grade | age    -> the primary division key
 *   class          -> competitive class (+ an implied level)
 *   level          -> program level only
 *   gender | sport -> orthogonal facets
 *
 * `strip: true` means "remove this from a TEAM name before comparing team
 * identity" — age and competitive class belong to the squad, not the team.
 * Organisation markers (little league / high school / travel) are NOT stripped:
 * they are part of who the team is.
 *
 * @type {ReadonlyArray<{id:string,kind:string,re:RegExp,strip:boolean,
 *   level?:string, klass?:string, gender?:string, ages?:[number|null,number|null],
 *   approx?:boolean, confidence:number, example:string, note?:string}>}
 */
export const AGE_GROUP_PATTERNS = Object.freeze([
  // ---- grades (checked first: "8th grade" must not be read as an age) ----
  {
    id: 'grade-span', kind: 'grade', strip: true, confidence: 0.93,
    re: /\b(\d{1,2})\s*[/-]\s*(\d{1,2})\s*(?:st|nd|rd|th)?\s*grade\b/,
    example: '7/8 Grade', note: 'combined middle-school grades',
  },
  {
    id: 'grade-ordinal', kind: 'grade', strip: true, confidence: 0.95,
    re: /\b(\d{1,2})\s*(?:st|nd|rd|th)\s*grade\b/, example: '8th Grade',
  },
  {
    id: 'grade-word', kind: 'grade', strip: true, confidence: 0.9,
    re: /\bgrade\s*(\d{1,2})\b/, example: 'Grade 8',
  },

  // ---- age codes ----
  {
    id: 'age-and-under', kind: 'age', strip: true, confidence: 0.97,
    re: /\b(\d{1,2})\s*-?\s*(?:and|n)\s*under\b/, example: '12 and Under',
  },
  {
    id: 'age-under-n', kind: 'age', strip: true, confidence: 0.97,
    re: /\bunder\s*-?\s*(\d{1,2})\b/, example: 'Under 12',
  },
  {
    id: 'age-u-suffix', kind: 'age', strip: true, confidence: 0.98,
    re: /\b(\d{1,2})\s*-?\s*u\b/, example: '12U · 12-U · 12u',
  },
  {
    id: 'age-u-prefix', kind: 'age', strip: true, confidence: 0.97,
    re: /\bu\s*-?\s*(\d{1,2})\b/, example: 'U12',
  },
  {
    id: 'age-range', kind: 'age', strip: true, confidence: 0.85,
    re: /\b([4-9]|1[0-9])\s*-\s*([4-9]|1[0-9])\b(?!\s*[-/]\s*\d)/, example: '10-12',
    note: 'inclusive age band, only fires for two plausible youth ages',
  },

  // ---- high school ----
  {
    id: 'hs-jv', kind: 'class', klass: 'jv', level: 'high_school', strip: true, confidence: 0.94,
    re: /\b(?:jv|junior\s+varsity)\b/, example: 'JV · Junior Varsity',
  },
  {
    id: 'hs-varsity', kind: 'class', klass: 'varsity', level: 'high_school', strip: true, confidence: 0.94,
    re: /(?<!junior\s)\bvarsity\b/, example: 'Varsity',
  },
  {
    id: 'hs-freshman', kind: 'class', klass: 'freshman', level: 'high_school', strip: true, confidence: 0.9,
    re: /\b(?:freshman|freshmen|frosh)\b/, example: 'Freshman',
  },
  {
    id: 'level-high-school', kind: 'level', level: 'high_school', strip: false, confidence: 0.9,
    re: /\b(?:high\s+school|hs)\b/, example: 'High School · HS',
  },
  {
    id: 'level-middle-school', kind: 'level', level: 'middle_school', strip: false, confidence: 0.9,
    re: /\b(?:middle\s+school|junior\s+high|ms)\b/, example: 'Middle School',
  },

  // ---- Little League ladder ----
  {
    id: 'll-tee-ball', kind: 'class', klass: 'tball', level: 'little_league', strip: true,
    ages: [4, 7], approx: true, confidence: 0.9,
    re: /\b(?:tee\s*-?\s*ball|teeball|t\s*-\s*ball)\b/, example: 'Tee Ball · T-Ball',
  },
  {
    id: 'll-coach-pitch', kind: 'class', klass: 'coach-pitch', level: 'little_league', strip: true,
    ages: [5, 8], approx: true, confidence: 0.9,
    re: /\bcoach\s*-?\s*pitch\b/, example: 'Coach Pitch',
  },
  {
    id: 'll-machine-pitch', kind: 'class', klass: 'machine-pitch', level: 'little_league', strip: true,
    ages: [7, 9], approx: true, confidence: 0.9,
    re: /\bmachine\s*-?\s*pitch\b/, example: 'Machine Pitch',
  },
  {
    id: 'll-minors', kind: 'class', klass: 'minors', level: 'little_league', strip: true,
    ages: [8, 11], approx: true, confidence: 0.88,
    re: /\bminors?\b/, example: 'Minors', note: 'NEVER interchangeable with Majors',
  },
  {
    id: 'll-majors', kind: 'class', klass: 'majors', level: 'little_league', strip: true,
    ages: [9, 12], approx: true, confidence: 0.88,
    re: /\bmajors?\b/, example: 'Majors',
  },
  {
    id: 'll-intermediate', kind: 'class', klass: 'intermediate', level: 'little_league', strip: true,
    ages: [11, 13], approx: true, confidence: 0.9,
    re: /\bintermediate\b(?:\s*\(?\s*50\s*[/-]\s*70\s*\)?)?/, example: 'Intermediate 50/70',
  },
  {
    id: 'll-juniors', kind: 'class', klass: 'junior-league', level: 'little_league', strip: true,
    ages: [12, 14], approx: true, confidence: 0.85,
    re: /\b(?:junior\s+league|juniors)\b/, example: 'Juniors · Junior League',
  },
  {
    id: 'll-seniors', kind: 'class', klass: 'senior-league', level: 'little_league', strip: true,
    ages: [13, 16], approx: true, confidence: 0.85,
    re: /\b(?:senior\s+league|seniors)\b/, example: 'Seniors · Senior League',
  },
  {
    id: 'level-little-league', kind: 'level', level: 'little_league', strip: false, confidence: 0.92,
    re: /\b(?:little\s+league|ll)\b/, example: 'Little League · LL',
    note: 'organisation identity — never stripped from a team name',
  },

  // ---- club / rec / adult ----
  {
    id: 'prog-aau', kind: 'class', klass: 'aau', level: 'travel', strip: false, confidence: 0.7,
    re: /\baau\b/, example: 'AAU',
  },
  {
    id: 'prog-travel', kind: 'class', klass: 'travel', level: 'travel', strip: false, confidence: 0.6,
    re: /\btravel\b/, example: 'Travel',
  },
  {
    id: 'prog-select', kind: 'class', klass: 'select', level: 'travel', strip: false, confidence: 0.6,
    re: /\bselect\b/, example: 'Select',
  },
  {
    id: 'prog-rec', kind: 'class', klass: 'rec', level: 'travel', strip: false, confidence: 0.6,
    re: /\b(?:rec|recreational|recreation)\b/, example: 'Rec',
  },
  {
    id: 'prog-academy', kind: 'class', klass: 'academy', level: 'travel', strip: false, confidence: 0.6,
    re: /\bacademy\b/, example: 'Academy',
  },
  {
    id: 'adult-womens', kind: 'class', klass: 'adult', level: 'adult', gender: 'girls', strip: true, confidence: 0.85,
    re: /\bwomens?\b/, example: "Women's · Womens",
  },
  {
    id: 'adult-mens', kind: 'class', klass: 'adult', level: 'adult', gender: 'boys', strip: true, confidence: 0.85,
    re: /\bmens?\b/, example: "Men's · Mens",
  },
  {
    id: 'adult-open', kind: 'class', klass: 'adult', level: 'adult', strip: true, confidence: 0.8,
    re: /\badult\b/, example: 'Adult',
  },
  {
    id: 'open-division', kind: 'class', klass: 'open', strip: true, confidence: 0.55,
    re: /\bopen\b/, example: 'Open', note: 'no age restriction stated',
  },

  // ---- facets ----
  { id: 'gender-coed', kind: 'gender', gender: 'coed', strip: true, confidence: 0.9, re: /\b(?:coed|co\s*-?\s*ed|mixed)\b/, example: 'Coed' },
  { id: 'gender-girls', kind: 'gender', gender: 'girls', strip: true, confidence: 0.95, re: /\bgirls?\b/, example: 'Girls' },
  { id: 'gender-boys', kind: 'gender', gender: 'boys', strip: true, confidence: 0.95, re: /\bboys?\b/, example: 'Boys' },
  ...SPORTS.map(sport => ({
    id: `sport-${sport.replace(/\s+/g, '-')}`, kind: 'sport', sport, strip: false, confidence: 0.9,
    re: new RegExp(`\\b${sport.replace(/\s+/g, '\\s+')}\\b`), example: sport,
  })),
]);

const PATTERNS_BY_ID = new Map(AGE_GROUP_PATTERNS.map(p => [p.id, p]));
export function patternById(id) { return PATTERNS_BY_ID.get(id) || null; }

/* ------------------------------------------------------------------ parse */

/**
 * @typedef {object} AgeGroup
 * @property {string} raw          the source text, untouched
 * @property {string} label        canonical display label ('12U', 'Coach Pitch', '')
 * @property {string} key          canonical dedupe key ('12u', 'g8', 'majors', 'girls-12u', '')
 * @property {number|null} ageMin
 * @property {number|null} ageMax
 * @property {boolean} ageApprox   true when the ages were inferred from a level name
 * @property {number|null} grade
 * @property {number[]} grades
 * @property {string} level        one of LEVEL_ENUM
 * @property {string|null} levelClass  'varsity'|'majors'|'coach-pitch'|...
 * @property {'boys'|'girls'|'coed'|'unknown'} gender
 * @property {string|null} sport
 * @property {number} confidence   0..1, confidence in `key`
 * @property {string[]} matched    ids of every pattern that fired, in table order
 */

/**
 * Parse a division / age group out of any string.
 * Never throws, always returns an AgeGroup — an unparseable string yields
 * `key: ''`, `level: 'unknown'`, `confidence: 0`.
 *
 * @param {string} input
 * @param {object} [opts]
 * @param {string} [opts.defaultSport]
 * @param {boolean} [opts.genderInKey=true]  prefix the key with the gender when
 *        one is stated, so a Girls 12U squad can never collide with Boys 12U
 *        (the squads natural key has no gender part of its own).
 * @returns {AgeGroup}
 */
export function parseAgeGroup(input, opts = {}) {
  const { defaultSport = null, genderInKey = true } = opts;
  const raw = String(input ?? '');
  const text = prepDivision(raw);

  /** @type {AgeGroup} */
  const out = {
    raw, label: '', key: '', ageMin: null, ageMax: null, ageApprox: false,
    grade: null, grades: [], level: 'unknown', levelClass: null,
    gender: 'unknown', sport: defaultSport, confidence: 0, matched: [],
  };
  if (!text) return out;

  let ageHit = null, gradeHit = null, classHit = null, levelHit = null;

  for (const p of AGE_GROUP_PATTERNS) {
    const m = text.match(p.re);
    if (!m) continue;
    out.matched.push(p.id);

    switch (p.kind) {
      case 'grade': {
        if (gradeHit) break;
        const a = Number(m[1]);
        const b = m[2] !== undefined ? Number(m[2]) : null;
        if (!Number.isFinite(a) || a < 1 || a > 12) break;
        gradeHit = { pattern: p, grades: b !== null && b >= 1 && b <= 12 ? [a, b].sort((x, y) => x - y) : [a] };
        break;
      }
      case 'age': {
        if (ageHit) break;
        if (p.id === 'age-range') {
          const a = Number(m[1]), b = Number(m[2]);
          if (a >= b) break;
          ageHit = { pattern: p, min: a, max: b };
        } else {
          const n = Number(m[1]);
          if (!Number.isFinite(n) || n < 3 || n > 19) break;
          ageHit = { pattern: p, min: null, max: n };
        }
        break;
      }
      case 'class': {
        // "Junior Varsity" also matches ll-juniors; the earlier (higher priority)
        // hit wins, which is why hs-jv sits above the Little League block.
        if (!classHit) classHit = p;
        if (p.gender && out.gender === 'unknown') out.gender = p.gender;
        if (p.level && !levelHit) levelHit = p;
        break;
      }
      case 'level': {
        if (!levelHit) levelHit = p;
        break;
      }
      case 'gender': {
        if (out.gender === 'unknown') out.gender = p.gender;
        break;
      }
      case 'sport': {
        if (!out.sport || out.sport === defaultSport) out.sport = p.sport;
        break;
      }
      default: break;
    }
  }

  // ---- level ----
  if (levelHit?.level) out.level = levelHit.level;
  if (classHit) out.levelClass = classHit.klass;
  if (out.level === 'unknown') {
    if (gradeHit) out.level = Math.max(...gradeHit.grades) >= 9 ? 'high_school' : 'middle_school';
    else if (ageHit) out.level = 'youth_age';
  }

  // ---- ages ----
  if (ageHit) {
    out.ageMin = ageHit.min;
    out.ageMax = ageHit.max;
  } else if (classHit?.ages) {
    out.ageMin = classHit.ages[0];
    out.ageMax = classHit.ages[1];
    out.ageApprox = true;
  }
  if (gradeHit) {
    out.grades = gradeHit.grades;
    out.grade = gradeHit.grades[gradeHit.grades.length - 1];
  }

  // ---- key + label ----
  let base = '', confidence = 0;
  if (gradeHit) {
    base = `g${gradeHit.grades.join('-')}`;
    confidence = gradeHit.pattern.confidence;
  } else if (ageHit) {
    base = ageHit.min !== null ? `${ageHit.min}-${ageHit.max}` : `${ageHit.max}u`;
    confidence = ageHit.pattern.confidence;
  } else if (classHit) {
    base = classHit.klass;
    confidence = classHit.confidence;
  } else if (out.level !== 'unknown') {
    base = out.level.replace(/_/g, '-');
    confidence = levelHit?.confidence ?? 0.5;
  }

  if (base) {
    out.key = genderInKey && (out.gender === 'boys' || out.gender === 'girls')
      ? `${out.gender}-${base}` : base;
    out.confidence = confidence;
  }
  out.label = canonicalLabel(out);
  return out;
}

/**
 * The display form. "12 and Under", "12-U", "u12" and "12u" all render "12U".
 * @param {AgeGroup|string} parsed
 * @param {{includeGender?:boolean}} [opts]
 */
export function canonicalLabel(parsed, opts = {}) {
  const p = typeof parsed === 'string' ? parseAgeGroup(parsed) : parsed;
  if (!p) return '';
  let core = '';
  if (p.grades?.length) core = p.grades.length > 1 ? `${p.grades.join('/')} Grade` : `${ordinal(p.grades[0])} Grade`;
  else if (p.ageMin && p.ageMax && !p.ageApprox) core = `${p.ageMin}-${p.ageMax}`;
  else if (p.ageMax && !p.ageApprox) core = `${p.ageMax}U`;
  else if (p.levelClass) core = CLASS_LABELS[p.levelClass] || titleish(p.levelClass);
  else if (p.level && p.level !== 'unknown') core = LEVEL_LABELS[p.level] || '';
  if (!core) return '';
  const wantGender = opts.includeGender ?? false;
  return wantGender && (p.gender === 'boys' || p.gender === 'girls' || p.gender === 'coed')
    ? `${titleish(p.gender)} ${core}` : core;
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
function titleish(s) {
  return String(s).split(/[-_\s]+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/**
 * The `division_norm` object schema/types.js describes.
 * NOTE `division_norm.level` is the fine-grained CLASS ('varsity', 'majors'),
 * not the coarse `level` enum — that is what the canonical schema means by it.
 * @param {AgeGroup|string} parsed
 */
export function divisionNorm(parsed) {
  const p = typeof parsed === 'string' ? parseAgeGroup(parsed) : parsed;
  return {
    key: p.key || '',
    age_min: p.ageMin ?? null,
    age_max: p.ageMax ?? null,
    level: p.levelClass ?? null,
    grade: p.grade ?? null,
  };
}

/* ------------------------------------------------------------------ guards */

/**
 * Hard incompatibility between two divisions/teams.
 * Returns null when they may merge, or a reason object when they may NEVER.
 *
 *   levelConflict(parse('Varsity'),  parse('JV'))                -> class conflict
 *   levelConflict(parse('Majors'),   parse('Minors'))            -> class conflict
 *   levelConflict(parse('Lakeland Dreadnaughts Varsity'),
 *                 parse('Lakeland Little League Dreadnaughts'))  -> level conflict
 *
 * `youth_age` and `unknown` never conflict with anything — they mean
 * "the program type was not written down", not "a different program".
 */
export function levelConflict(a, b) {
  const A = typeof a === 'string' ? parseAgeGroup(a) : a;
  const B = typeof b === 'string' ? parseAgeGroup(b) : b;
  if (!A || !B) return null;

  if (ORG_LEVELS.has(A.level) && ORG_LEVELS.has(B.level) && A.level !== B.level) {
    return {
      code: 'level-conflict', kind: 'level', a: A.level, b: B.level,
      why: `${LEVEL_LABELS[A.level] || A.level} is not ${LEVEL_LABELS[B.level] || B.level}`,
    };
  }
  const ca = A.levelClass, cb = B.levelClass;
  if (ca && cb && ca !== cb) {
    const bothHs = HS_CLASSES.has(ca) && HS_CLASSES.has(cb);
    const bothLl = LL_CLASSES.has(ca) && LL_CLASSES.has(cb);
    if (bothHs || bothLl) {
      return {
        code: 'level-conflict', kind: 'class', a: ca, b: cb,
        why: `${CLASS_LABELS[ca] || ca} is not ${CLASS_LABELS[cb] || cb}`,
      };
    }
  }
  return null;
}

/** True when two divisions are the same squad-level bucket. */
export function sameDivision(a, b) {
  const A = typeof a === 'string' ? parseAgeGroup(a) : a;
  const B = typeof b === 'string' ? parseAgeGroup(b) : b;
  if (!A.key || !B.key) return false;
  return A.key === B.key;
}

/** Age mismatch: both sides state an age band and the bands do not overlap. */
export function ageConflict(a, b) {
  const A = typeof a === 'string' ? parseAgeGroup(a) : a;
  const B = typeof b === 'string' ? parseAgeGroup(b) : b;
  if (A.ageApprox || B.ageApprox) return null;
  if (A.ageMax == null || B.ageMax == null) return null;
  const aMin = A.ageMin ?? A.ageMax, bMin = B.ageMin ?? B.ageMax;
  const overlap = Math.max(aMin, bMin) <= Math.min(A.ageMax, B.ageMax);
  if (overlap) return null;
  return {
    code: 'age-mismatch', a: A.label || A.key, b: B.label || B.key,
    why: `${A.label || A.key} is not ${B.label || B.key}`,
  };
}

/* ------------------------------------------------------------------ stripping */

const STRIP_RES = AGE_GROUP_PATTERNS
  .filter(p => p.strip)
  .map(p => new RegExp(p.re.source, 'gi'));

/**
 * Remove the division from a team name, so team identity can be compared
 * without it. THIS is why "Winter Haven Storm 10U" and "Winter Haven Storm 12U"
 * become ONE team with TWO squads.
 *
 * Organisation markers (Little League, High School, Academy, Travel) survive
 * on purpose — they are identity, and dropping them is how "Lakeland
 * Dreadnaughts" wrongly swallowed "Lakeland Little League Dreadnaughts".
 */
export function stripAgeGroup(name) {
  let s = normalizePunctuation(repairMojibake(String(name ?? '')));
  for (const re of STRIP_RES) s = s.replace(re, ' ');
  return tidyLeftovers(s);
}

/** Clean up the punctuation debris stripping leaves behind: "Eagles ()" -> "Eagles". */
export function tidyLeftovers(s) {
  return squish(
    String(s)
      .replace(/\(\s*\)|\[\s*\]|\{\s*\}/g, ' ')
      .replace(/\s*[-–—:,/|]+\s*$/g, ' ')
      .replace(/^\s*[-–—:,/|]+\s*/g, ' ')
      .replace(/\s+[-–—:,|]\s*(?=$)/g, ' ')
      .replace(/\s{2,}/g, ' '),
  ).replace(/[\s\-–—:,|]+$/, '').trim();
}

/**
 * Split a source title into (team name, division text).
 *   'Lakeland Eagles 12U'                    -> { name:'Lakeland Eagles', division:'12U' }
 *   'Chain O’ Lakes Chargers Coach Pitch'    -> { name:'Chain O’ Lakes Chargers', division:'Coach Pitch' }
 *   'Lakeland Little League Dreadnaughts 10U'-> { name:'Lakeland Little League Dreadnaughts', division:'10U' }
 */
export function splitNameAndDivision(title, opts = {}) {
  const raw = normalizePunctuation(repairMojibake(String(title ?? '')));
  const name = stripAgeGroup(raw);
  const parsed = parseAgeGroup(raw, opts);
  // The division text as it appeared: whatever stripping removed.
  const removed = [];
  for (const p of AGE_GROUP_PATTERNS) {
    if (!p.strip) continue;
    const m = raw.match(new RegExp(p.re.source, 'i'));
    if (m) removed.push(squish(m[0]));
  }
  return {
    name,
    division: removed.length ? removed.join(' ') : '',
    parsed,
  };
}
