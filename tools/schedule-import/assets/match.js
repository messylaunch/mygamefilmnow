/* ============================================================
   match.js — "which GFN squad is this row talking about?"

   The owner's warning, verbatim: "they're different age groups and different
   things like team names, and sometimes there's a high school team and a little
   league team inside the same city — you don't want things to get confused."

   So this module is built around ONE rule: when two real teams could both be
   meant, it REFUSES to pick. It surfaces both and makes a human choose. It only
   auto-picks when something in the row — the division, the league, the city, the
   venue — actually rules the other one out.

   Every score comes from migration/src/resolve/team.js (lookupTeam →
   scoreTeamPair), so the confidence a coach sees here is the same number the
   migration wrote into out/review/teams-to-merge.csv.
   ============================================================ */

import {
  cleanField, normalizeName, slugify, squish,
  parseAgeGroup, canonicalLabel, levelConflict, stripAgeGroup, ORG_LEVELS,
  lookupSquad, prepareTeamCandidate, scoreTeamPair, resolveConfig,
  classifyEvent, parseRoundsString, roundsFromGames,
  round3, explainSignals, toDateKey, TOURNAMENT_WORDS, DEFAULT_TZ,
} from './gfn.js';
import { ensureSquad } from './catalog.js';

/** Green / yellow / red, exactly as the review grid paints them. */
export const STATES = Object.freeze({
  confident: { pill: 'ok', label: 'Confident' },
  check: { pill: 'warn', label: 'Check this' },
  decide: { pill: 'bad', label: 'Needs a decision' },
  new: { pill: 'bad', label: 'Not on GFN' },
  text: { pill: 'dim', label: 'Free text' },
});

const TBD_RE = /^\s*(tbd|tba|t\.?b\.?d\.?|bye|open|---?|n\/?a)\s*$/i;

/**
 * A hard "this row's division cannot belong to that team".
 * "Varsity" can never be the Little League Dreadnaughts; "Majors" can never be
 * the high school. This is what makes a division turn ambiguity into an answer.
 */
export function divisionBlocksTeam(divisionText, team) {
  if (!divisionText || !team) return null;
  const row = parseAgeGroup(divisionText);
  if (!row.key) return null;
  const teamSide = {
    level: team.level || 'unknown',
    levelClass: team.levelClass || null,
    ageApprox: true, ageMin: null, ageMax: null, key: '', label: '',
  };
  return levelConflict(row, teamSide);
}

/**
 * "Lakeland LL Dreadnaughts" parses as level `little_league` — that is the
 * PROGRAM, not a division. Only a grade, an age band or a competitive class
 * (Majors, Varsity, Coach Pitch) names a squad.
 */
export function squadDivisionOf(text) {
  const ag = parseAgeGroup(text || '');
  if (!ag.key) return '';
  if (ag.grades.length || ag.ageMax !== null || ag.levelClass) return ag.label || '';
  return '';
}

/**
 * Does this team already field a squad in that division?
 * With no division stated and exactly one squad on the team, that squad is the
 * only thing it could mean — return it, and let the caller mark it "check".
 */
function squadFor(team, divisionText, seasonYear, catalog) {
  const list = catalog.squadsByTeam.get(team.id) || [];
  if (!divisionText) return list.length === 1 ? { ...list[0], _inferred: true } : null;
  const id = lookupSquad(catalog.squadIndex, team.id, divisionText, seasonYear);
  if (id) return catalog.squadById.get(id) || null;
  const key = parseAgeGroup(divisionText).key;
  return list.find(s => s.divisionKey === key) || null;
}

/** Corroboration that has nothing to do with the string: venue, city, league. */
function contextBoost(team, hints) {
  const signals = {};
  let boost = 0;
  if (hints.venue && team.home_venue) {
    const a = slugify(hints.venue), b = slugify(team.home_venue);
    if (a && b && (a === b || a.startsWith(b) || b.startsWith(a))) { boost += 0.06; signals.venue = 1; }
  }
  if (hints.city && team.city) {
    const same = slugify(hints.city) === slugify(team.city);
    signals.city = same ? 1 : 0;
    boost += same ? 0.05 : -0.10;
  }
  if (hints.league && team.league) {
    const same = normalizeName(hints.league) === normalizeName(team.league);
    signals.league = same ? 1 : 0;
    boost += same ? 0.06 : -0.04;
  }
  if (hints.sport && team.sport && hints.sport !== team.sport) { boost -= 0.03; signals.sport = 0; }
  return { boost, signals };
}

/**
 * @typedef {object} MatchOption
 * @property {string} teamId
 * @property {string|null} squadId    null when the team has no squad in this division yet
 * @property {string} label           "Lakeland Little League Dreadnaughts 10U"
 * @property {string} sub             "Polk County Little League · Lakeland, FL"
 * @property {string} division
 * @property {number} score
 * @property {boolean} blocked
 * @property {string[]} why
 */

/**
 * @typedef {object} MatchResult
 * @property {string} query
 * @property {'confident'|'check'|'decide'|'new'|'text'} state
 * @property {number} confidence
 * @property {MatchOption|null} pick
 * @property {MatchOption[]} options
 * @property {string[]} reasons        plain-English, shown in the grid tooltip
 * @property {boolean} needsSquad      the team exists, the division does not
 */

/**
 * Match one team name.
 * @param {string} nameText
 * @param {object} catalog  from catalog.js buildCatalog()
 * @param {object} ctx      from gfn.js makeCtx()
 * @param {object} [hints]  {division, venue, city, league, seasonYear, sport}
 * @returns {MatchResult}
 */
export function matchTeamName(nameText, catalog, ctx, hints = {}) {
  const query = cleanField(nameText);
  const cfg = ctx.config.matching;
  const empty = {
    query, state: 'text', confidence: 0, pick: null, options: [], reasons: [], needsSquad: false,
  };
  if (!query) return { ...empty, reasons: ['No team name in this cell.'] };
  if (TBD_RE.test(query)) {
    return { ...empty, reasons: [`"${query}" stays as free text — no GFN squad, nothing to sell.`] };
  }

  // The division written INTO the name wins over the row's Division column:
  // on "12U | Eagles 12U | Bartow Yellow Jackets 8th Grade" the column
  // describes the home squad, and the visitor carries its own.
  const rowDivision = squadDivisionOf(query) || hints.division || '';
  const seasonYear = hints.seasonYear ?? null;

  // Score EVERY catalog team, rather than taking lookupTeam's exact-alias
  // shortcut. "Lakeland Dreadnaughts" is an exact hit on the high school, but
  // the row said Majors — the alternative has to stay on the table so the
  // division can rule the exact hit OUT. Same scorer, fuller view.
  const cfgR = resolveConfig(ctx);
  const probe = prepareTeamCandidate({ name: query, city: hints.city, division: rowDivision }, cfgR);
  const exactId = catalog.index.get(`name:${normalizeName(stripAgeGroup(query) || query)}`)
    || catalog.index.get(`name:${normalizeName(query)}`)
    || null;

  const raw = [];
  for (const p of catalog.prepared) {
    const teamId = catalog.index.get(p.key);
    if (!teamId) continue;
    const s = scoreTeamPair(probe, p, cfgR);
    const exact = teamId === exactId;
    const score = exact && !s.blocked ? 1 : s.score;
    if (!exact && score < 0.45 && !(s.blocked && s.nameScore >= 0.6)) continue;
    raw.push({ teamId, score, nameScore: s.nameScore, signals: s.signals, blocked: s.blocked, reasons: s.reasons });
  }

  const seen = new Set();
  const options = [];
  for (const o of raw) {
    const team = catalog.byTeamId.get(o.teamId);
    if (!team || seen.has(team.id)) continue;
    seen.add(team.id);

    const why = (o.reasons || []).map(r => r.why).filter(Boolean);
    const block = divisionBlocksTeam(rowDivision, team);
    const ctxB = contextBoost(team, hints);
    let score = round3(Math.max(0, Math.min(1, o.score + ctxB.boost)));
    if (block || o.blocked) {
      score = Math.min(score, 0.15);
      if (block) why.push(`${block.why} — ruled out by the division on this row.`);
    }
    if (ctxB.signals.city === 0) why.push(`Different city (${team.city} vs ${hints.city}).`);
    if (ctxB.signals.venue === 1) why.push(`${team.home_venue} is this team's home venue.`);
    if (ctxB.signals.league === 1) why.push(`Same league (${team.league}).`);

    const squad = squadFor(team, rowDivision, seasonYear, catalog);
    const divLabel = squad?.divisionLabel || canonicalLabel(parseAgeGroup(rowDivision)) || rowDivision || '';
    options.push({
      teamId: team.id,
      squadId: squad?.id || null,
      team,
      squad: squad || null,
      label: `${team.name}${divLabel ? ` ${divLabel}` : ''}`,
      sub: [team.league, team.city && `${team.city}, ${team.state || ''}`.trim().replace(/,$/, '')]
        .filter(Boolean).join(' · '),
      division: divLabel,
      level: team.level,
      score,
      blocked: Boolean(block || o.blocked),
      signals: { ...(o.signals || {}), ...ctxB.signals },
      why,
    });
  }

  options.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  const live = options.filter(o => !o.blocked && o.score >= 0.45);

  if (!live.length) {
    return {
      query, state: 'new', confidence: 0, pick: null, options: options.slice(0, 6), needsSquad: false,
      reasons: options.length
        ? [`Every close name was ruled out: ${options.slice(0, 2).map(o => `${o.label} (${o.why[0] || 'low score'})`).join('; ')}`]
        : [`"${query}" is not on GFN yet — create it, or leave it as a free-text opponent.`],
    };
  }

  const top = live[0];
  const reasons = [...top.why];

  // ---- THE LEVEL RULE ----------------------------------------------------
  // A high-school team and a little-league team in the same city with the same
  // mascot are DIFFERENT teams. If both are still standing, we do not guess.
  const levelRivals = live.filter(o => o !== top
    && ORG_LEVELS.has(o.level) && ORG_LEVELS.has(top.level) && o.level !== top.level
    && top.score - o.score <= 0.20);
  if (levelRivals.length) {
    return {
      query, state: 'decide', confidence: round3(top.score), pick: null,
      options: live.slice(0, 6), needsSquad: false,
      reasons: [
        `"${query}" could be ${[top, ...levelRivals].map(o => `${o.label} (${levelLabel(o.level)})`).join(' or ')}.`,
        'Same city, same mascot, different programs — pick one, or add the division to the sheet and re-parse.',
      ],
    };
  }

  // ---- THE CITY RULE -----------------------------------------------------
  // A bare mascot ("Hornets") that fits two teams in two towns is not an
  // answer. If the coach wrote the town, there is nothing to decide.
  const qNorm = normalizeName(query);
  const namesTopCity = top.team.city && qNorm.includes(normalizeName(top.team.city));
  const cityRivals = live.filter(o => o !== top && o.team.city && top.team.city
    && slugify(o.team.city) !== slugify(top.team.city)
    && top.score - o.score <= 0.20);
  if (cityRivals.length && !namesTopCity) {
    return {
      query, state: 'decide', confidence: round3(top.score), pick: null,
      options: live.slice(0, 6), needsSquad: false,
      reasons: [
        `"${query}" could be ${[top, ...cityRivals].map(o => `${o.label} (${o.team.city})`).join(' or ')}.`,
        'Same mascot, different towns — pick one, or put the city in the sheet.',
      ],
    };
  }

  // ---- ordinary ambiguity -------------------------------------------------
  const rival = live[1];
  const tie = rival && top.score - rival.score < 0.06;
  if (tie) {
    return {
      query, state: 'decide', confidence: round3(top.score), pick: null,
      options: live.slice(0, 6), needsSquad: false,
      reasons: [`"${query}" scores the same against ${top.label} and ${rival.label}. Pick one.`],
    };
  }

  // The team is settled; the squad may not exist yet. Create it rather than
  // silently demoting a real GFN team to free text on the game row.
  let needsSquad = !top.squadId;
  if (needsSquad && rowDivision) {
    const made = ensureSquad(catalog, top.team, rowDivision, seasonYear);
    if (made) {
      top.squadId = made.id;
      top.squad = made;
      top.division = made.divisionLabel;
      top.label = made.displayName;
      reasons.push(`${top.team.name} has no ${made.divisionLabel} squad yet — it will be created with this import.`);
    }
  } else if (needsSquad) {
    reasons.push(`No division on this row, so we cannot tell which ${top.team.name} squad this is.`);
  }
  const provisional = Boolean(top.squad?._provisional);
  needsSquad = !top.squadId;

  if (top.squad?._inferred) {
    reasons.push(`No division on this row — ${top.team.name} only fields ${top.squad.divisionLabel}, so that is what this must be.`);
  }

  let state;
  if (top.score >= cfg.autoMergeThreshold && !needsSquad && !provisional && !top.squad?._inferred) state = 'confident';
  else if (top.score >= cfg.reviewThreshold) state = 'check';
  else state = 'decide';
  if (needsSquad && !rowDivision) state = 'decide';

  return {
    query, state, confidence: round3(top.score), pick: top,
    options: live.slice(0, 6), needsSquad, reasons,
  };
}

function levelLabel(level) {
  return {
    high_school: 'high school', little_league: 'Little League', middle_school: 'middle school',
    travel: 'travel', adult: 'adult', youth_age: 'youth', unknown: 'unspecified',
  }[level] || level;
}

/* ------------------------------------------------------------------ rows */

/**
 * Match a whole parsed sheet. Returns one entry per row, aligned by index.
 * @param {Array} rows        from parse.js parseSchedule().rows
 * @param {object} catalog
 * @param {object} ctx
 * @param {object} [opts]     {league, seasonYear, sport}
 */
export function matchRows(rows, catalog, ctx, opts = {}) {
  return rows.map(row => {
    const hints = {
      // A division read out of ONE team's name says nothing about the other
      // team ("Eagles 12U at Bartow Yellow Jackets" — Bartow's squad is
      // unknown), so it is not offered as a row-level hint.
      division: row.divisionFrom === 'name' ? '' : row.division,
      venue: row.venue,
      league: opts.league || null,
      seasonYear: opts.seasonYear ?? (row.dateIso ? Number(row.dateIso.slice(0, 4)) : null),
      sport: opts.sport || null,
    };
    const home = matchTeamName(row.homeText, catalog, ctx, hints);
    // The venue is a hint for the host, not for the visitor.
    const away = matchTeamName(row.awayText, catalog, ctx, { ...hints, venue: null });
    return { rowIndex: row.index, home, away };
  });
}

/** Worst of the two sides — that is the colour the whole row wears. */
export function rowState(match) {
  return worstState([match.home?.state || 'text', match.away?.state || 'text']);
}

const STATE_RANK = { confident: 0, text: 1, check: 2, new: 3, decide: 4 };
export function worstState(list) {
  return list.reduce((w, s) => (STATE_RANK[s] > STATE_RANK[w] ? s : w), 'confident');
}

/**
 * Apply one human decision to every row that says the same thing.
 * This is "all 14 rows that say 'Eagles' mean Lakeland Eagles 12U" — one click.
 * @returns {number} rows changed
 */
export function bulkApply(rows, matches, query, option) {
  const q = normalizeName(query);
  let n = 0;
  for (const m of matches) {
    const row = rows[m.rowIndex];
    for (const side of ['home', 'away']) {
      const text = side === 'home' ? row.homeText : row.awayText;
      if (normalizeName(text) !== q) continue;
      m[side] = {
        ...m[side],
        state: 'confident', confidence: 1, pick: option,
        reasons: [`Set by hand: every "${cleanField(query)}" on this sheet means ${option.label}.`],
        needsSquad: !option.squadId,
        decidedBy: 'human',
      };
      n++;
    }
  }
  return n;
}

/** Distinct unresolved names, most frequent first — the bulk-fix worklist. */
export function ambiguityGroups(rows, matches) {
  const groups = new Map();
  matches.forEach(m => {
    const row = rows[m.rowIndex];
    for (const side of ['home', 'away']) {
      const res = m[side];
      if (!res || res.state === 'confident' || res.state === 'text') continue;
      const text = side === 'home' ? row.homeText : row.awayText;
      const key = normalizeName(text);
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, { query: cleanField(text), count: 0, state: res.state, options: res.options, reasons: res.reasons });
      const g = groups.get(key);
      g.count++;
      if (STATE_RANK[res.state] > STATE_RANK[g.state]) { g.state = res.state; g.options = res.options; g.reasons = res.reasons; }
    }
  });
  return [...groups.values()].sort((a, b) => b.count - a.count || a.query.localeCompare(b.query));
}

/* ------------------------------------------------------------------ event */

/**
 * Season or tournament? Same classifier the migration uses, fed the parsed
 * rows. A pool-play sheet (3 games a day, one venue, round labels) comes back
 * `tournament` with its rounds already built.
 */
export function detectEvent(rows, { name = '', titles = [], orgName = null, roundsText = '', timezone = DEFAULT_TZ } = {}) {
  const games = rows
    .filter(r => r.isPlayable)
    .map(r => ({ dateIso: r.dateIso, venue: r.venue, roundLabel: r.round }));

  // Classify on the name the SHEET states, never on one we invented — feeding
  // a made-up "Summer 2026 Season" into the classifier makes every tournament
  // look like a season, because "season" is a season word.
  const stated = cleanField(name) || bestTitle(titles);
  const cls = classifyEvent({
    name: stated,
    kindHint: null,
    games,
    roundsText: roundsText || null,
  }, { timezone });

  const rounds = roundsText
    ? parseRoundsString(roundsText, { timezone })
    : (cls.kind === 'tournament' ? roundsFromGames(games, { timezone }) : []);

  const dated = games.map(g => g.dateIso).filter(Boolean).sort();
  return {
    kind: cls.kind,
    confidence: cls.confidence,
    ambiguous: cls.ambiguous,
    explain: explainEvent(cls, rounds),
    signals: cls.signals,
    name: stated || guessEventName(rows),
    orgName,
    startDate: dated[0] || null,
    endDate: dated[dated.length - 1] || null,
    seasonYear: dated.length ? Number(dated[0].slice(0, 4)) : null,
    rounds,
    venue: mostCommon(rows.map(r => r.venue).filter(Boolean)),
    titleCandidates: titles,
  };
}

/**
 * Why we called it a season or a tournament, in a sentence a coach can argue
 * with. `explainSignals` renders "spanDays 1600%", which is true and useless.
 */
export function explainEvent(cls, rounds = []) {
  const s = cls.signals || {};
  const sh = s.shape || {};
  const bits = [];
  if (s.tournamentWord) bits.push(`the name says “${s.tournamentWord}”`);
  if (s.seasonWord) bits.push(`the name says “${s.seasonWord}”`);
  if (sh.spanDays != null) bits.push(`${sh.spanDays} day${sh.spanDays === 1 ? '' : 's'} from the first game to the last`);
  if (sh.maxGamesPerDay > 1) bits.push(`up to ${sh.maxGamesPerDay} games in a day`);
  if (s.weeklyCadence) bits.push('about one game a week');
  if (s.oneVenue) bits.push('all at one venue');
  else if (sh.distinctVenues > 1) bits.push(`${sh.distinctVenues} venues`);
  if (rounds.length) bits.push(`${rounds.length} round${rounds.length === 1 ? '' : 's'} on the sheet`);
  return bits.join(' · ');
}

const VENUE_ISH = /\b(field|park|complex|stadium|diamond|gym|court|arena|center|centre)\b/i;

/**
 * The event's real name, out of the banner lines above the schedule.
 * A tournament word wins; a bare venue line never does.
 */
export function bestTitle(titles = []) {
  const clean = titles.map(t => cleanField(t)).filter(Boolean);
  const hay = t => ` ${normalizeName(t)} `;
  const withTournamentWord = clean.find(t => TOURNAMENT_WORDS.some(w => hay(t).includes(` ${w} `)));
  if (withTournamentWord) return prettyTitle(withTournamentWord);
  const withYear = clean.find(t => /\b(19|20)\d{2}\b/.test(t) && !VENUE_ISH.test(t) && t.split(/\s+/).length >= 2);
  if (withYear) return prettyTitle(withYear);
  return '';
}

/**
 * Banner lines are usually SHOUTED. A run of 3+ capitals is shouting; two is an
 * abbreviation worth keeping (JV, LL, FL), so only the long ones get calmed.
 */
export function prettyTitle(text) {
  return String(text ?? '').replace(/\b[A-Z][A-Z'\u2019.-]{2,}\b/g, w => w
    .split(/([\s'\u2019-])/)
    .map(part => (/^[a-z]/i.test(part) ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : part))
    .join(''));
}

function guessEventName(rows) {
  const named = rows.map(r => cleanField(r.event)).filter(Boolean);
  if (named.length) return mostCommon(named);
  const dated = rows.map(r => r.dateIso).filter(Boolean).sort();
  if (!dated.length) return 'Imported Schedule';
  const y = dated[0].slice(0, 4);
  const m = Number(dated[0].slice(5, 7));
  const season = m <= 2 ? 'Winter' : m <= 5 ? 'Spring' : m <= 8 ? 'Summer' : 'Fall';
  return `${season} ${y} Season`;
}

function mostCommon(list) {
  const c = new Map();
  for (const v of list) c.set(v, (c.get(v) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0]?.[0] || null;
}

/* ------------------------------------------------------------------ audit */

/**
 * The three things that bite after an import:
 *   • the same game imported twice (or already on the schedule)
 *   • one field hosting two games at once — nobody can film both
 *   • a time nobody plays at
 * All reported as warnings on the row, never as a silent drop.
 *
 * @param {Array} rows      parsed rows
 * @param {Array} matches   from matchRows()
 * @param {Array} [existingGames]  [{starts_at, venue, home_squad_id, away_squad_id, away_name_text, title}]
 */
export function auditRows(rows, matches, existingGames = [], opts = {}) {
  const warnings = rows.map(() => []);
  const tz = opts.timezone || DEFAULT_TZ;
  const gapMinutes = opts.venueGapMinutes ?? 90;

  const idOf = (m, side) => m?.[side]?.pick?.squadId || null;
  const textOf = (row, side) => normalizeName(side === 'home' ? row.homeText : row.awayText);

  // ---- duplicates inside the paste ----
  const seen = new Map();
  rows.forEach((row, i) => {
    if (!row.isPlayable) return;
    const m = matches[i];
    const key = [
      row.dateKey || row.dateText,
      idOf(m, 'home') || textOf(row, 'home'),
      idOf(m, 'away') || textOf(row, 'away'),
    ].join('|');
    if (seen.has(key)) {
      warnings[i].push({ level: 'warn', code: 'duplicate-in-paste', message: `Same game as row ${seen.get(key) + 1} — one of them is a copy.` });
    } else seen.set(key, i);
  });

  // ---- duplicates against what is already on the schedule ----
  const existingKeys = new Set();
  for (const g of existingGames) {
    if (!g?.starts_at) continue;
    existingKeys.add([
      g.starts_at.slice(0, 10),
      g.home_squad_id || normalizeName(g.home_name_text || ''),
      g.away_squad_id || normalizeName(g.away_name_text || ''),
    ].join('|'));
  }
  rows.forEach((row, i) => {
    if (!row.isPlayable || !row.dateKey) return;
    const m = matches[i];
    const key = [row.dateKey, idOf(m, 'home') || textOf(row, 'home'), idOf(m, 'away') || textOf(row, 'away')].join('|');
    if (existingKeys.has(key)) {
      warnings[i].push({ level: 'warn', code: 'duplicate-existing', message: 'This game is already on the GFN schedule — importing will update it, not duplicate it.' });
    }
  });

  // ---- venue double-booking ----
  const byVenue = new Map();
  rows.forEach((row, i) => {
    if (!row.isPlayable || !row.dateIso || !row.hasTime || !row.venue) return;
    const key = `${slugify(row.venue)}|${toDateKey(new Date(row.dateIso), tz)}`;
    if (!byVenue.has(key)) byVenue.set(key, []);
    byVenue.get(key).push({ i, t: Date.parse(row.dateIso), venue: row.venue });
  });
  for (const list of byVenue.values()) {
    list.sort((a, b) => a.t - b.t);
    for (let k = 1; k < list.length; k++) {
      const gap = (list[k].t - list[k - 1].t) / 60000;
      if (gap < gapMinutes) {
        const msg = `${list[k].venue} has another game ${gap === 0 ? 'at the same time' : `${Math.round(gap)} min earlier`} (row ${list[k - 1].i + 1}). One crew cannot film both.`;
        warnings[list[k].i].push({ level: 'warn', code: 'venue-conflict', message: msg });
        warnings[list[k - 1].i].push({ level: 'warn', code: 'venue-conflict', message: `${list[k].venue} has another game ${Math.round(gap)} min later (row ${list[k].i + 1}).` });
      }
    }
  }

  // ---- impossible / implausible times ----
  rows.forEach((row, i) => {
    if (!row.dateIso) return;
    if (row.hasTime) {
      const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hour12: false }).format(new Date(row.dateIso)));
      if (h < 6 || h >= 23) {
        warnings[i].push({ level: 'warn', code: 'impossible-time', message: `${h}:00 is not a youth-sports start time. Check the AM/PM.` });
      }
    }
    if (row.endIso && Date.parse(row.endIso) <= Date.parse(row.dateIso)) {
      warnings[i].push({ level: 'warn', code: 'bad-window', message: 'End time is not after the start time.' });
    }
    // A squad playing itself is always a parse error.
    const m = matches[i];
    if (m && idOf(m, 'home') && idOf(m, 'home') === idOf(m, 'away')) {
      warnings[i].push({ level: 'bad', code: 'self-match', message: 'Both sides matched the same squad — one of them is wrong.' });
    }
  });

  // ---- same squad, two games at once ----
  const bySquad = new Map();
  rows.forEach((row, i) => {
    if (!row.isPlayable || !row.dateIso || !row.hasTime) return;
    const m = matches[i];
    for (const side of ['home', 'away']) {
      const id = idOf(m, side);
      if (!id) continue;
      const key = `${id}|${toDateKey(new Date(row.dateIso), tz)}`;
      if (!bySquad.has(key)) bySquad.set(key, []);
      bySquad.get(key).push({ i, t: Date.parse(row.dateIso) });
    }
  });
  for (const list of bySquad.values()) {
    list.sort((a, b) => a.t - b.t);
    for (let k = 1; k < list.length; k++) {
      if ((list[k].t - list[k - 1].t) / 60000 < 60) {
        warnings[list[k].i].push({ level: 'warn', code: 'squad-conflict', message: `This squad is also playing at the same time on row ${list[k - 1].i + 1}.` });
      }
    }
  }

  return warnings;
}

/** One-line summary for the header strip above the grid. */
export function summarize(rows, matches, warnings) {
  const tally = { confident: 0, check: 0, decide: 0, new: 0, text: 0 };
  matches.forEach(m => {
    for (const side of ['home', 'away']) {
      const s = m[side]?.state || 'text';
      tally[s] = (tally[s] || 0) + 1;
    }
  });
  const states = matches.map(m => rowState(m));
  return {
    rows: rows.length,
    playable: rows.filter(r => r.isPlayable).length,
    ready: states.filter(s => s === 'confident').length,
    check: states.filter(s => s === 'check' || s === 'text').length,
    blocked: states.filter(s => s === 'decide' || s === 'new').length,
    warnings: warnings.reduce((n, w) => n + w.length, 0),
    sides: tally,
  };
}

export { squish, explainSignals };
