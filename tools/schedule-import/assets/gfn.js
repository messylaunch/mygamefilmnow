/* ============================================================
   gfn.js — the ESM shim.

   Every symbol this tool uses from the migration pipeline is re-exported from
   HERE, and nowhere else. The bodies live in migration/src/**; this file only
   forwards them. That is deliberate:

     • the matching rules a coach sees in the review grid are byte-for-byte the
       rules the migration ran — no fork, no drift, no "the importer thinks
       these are the same team but the migration didn't";
     • when migration/src/resolve/team.js changes, this tool changes with it;
     • the only thing the browser needs that Node gives for free is `node:crypto`,
       and index.html's <script type="importmap"> maps that to ./node-crypto.js.

   Import paths are relative, so the same file works under Node (test.mjs) and
   in the browser (served from the repo root by serve.mjs).
   ============================================================ */

export {
  // strings
  cleanField, normalizeName, slugify, squish, titleCase, truncate, initials,
  repairMojibake, normalizePunctuation, stripDiacritics,
  // matching
  bestMatch, matchBlockers, explainMatch, jaroWinkler, tokenSetRatio,
  levenshtein, doubleMetaphone,
} from '../../../migration/src/lib/text.js';

export {
  DEFAULT_TZ, parseTimeOfDay, parseLoose, parseDateRange, dateFromTitle,
  toIso, toIsoUtc, toDateKey, yearOf, zonedToUtc, tzParts, addDays, isValidDate,
} from '../../../migration/src/lib/dates.js';

export { parse as parseCsv, stringify as stringifyCsv } from '../../../migration/src/lib/csv.js';

export {
  parseMoneyToCents, formatCents, centsToDecimalString, multiplyCents,
} from '../../../migration/src/lib/money.js';

export { keyFor, stableId, naturalKey, sourceKey, shortRef } from '../../../migration/src/lib/ids.js';

export { PRODUCT_KINDS, EVENT_KINDS, GAME_STATUSES } from '../../../migration/schema/types.js';

// ---- resolution: the single source of truth for "is this the same team?" ----

export {
  parseAgeGroup, canonicalLabel, divisionNorm, levelConflict, ageConflict,
  sameDivision, stripAgeGroup, splitNameAndDivision, ORG_LEVELS, CLASS_LABELS,
  AGE_GROUP_PATTERNS,
} from '../../../migration/src/resolve/age-group.js';

export {
  resolveTeams, lookupTeam, prepareTeamCandidate, scoreTeamPair, teamLevelConflict,
} from '../../../migration/src/resolve/team.js';

export {
  classifyEvent, parseRoundsString, roundsFromGames, gameShape, resolveEvents,
  seasonCandidateFor, SEASON_WORDS,
} from '../../../migration/src/resolve/event.js';

export { parseMatchup, cleanSide, decideHomeAway, matchupKey } from '../../../migration/src/resolve/game.js';

export { lookupSquad, normalizeSeason } from '../../../migration/src/resolve/squad.js';

export { TOURNAMENT_WORDS, classifyOrg } from '../../../migration/src/resolve/org.js';

export {
  resolveConfig, explainSignals, round3, firstDefined, mascotToken, coreTokens,
} from '../../../migration/src/resolve/common.js';

/* ------------------------------------------------------------------ ctx */

/**
 * The resolvers take the pipeline's `ctx`. In the browser there is no CLI to
 * build one, so this is the same object with the parts a resolver actually
 * touches: config.matching thresholds, an issue sink, and a counter sink.
 *
 * Thresholds are kept identical to migration/src/resolve/common.js defaults on
 * purpose — a coach must not get a different answer than the migration did.
 */
export function makeCtx(overrides = {}) {
  const issues = [];
  const counters = new Map();
  return {
    config: {
      matching: {
        autoMergeThreshold: 0.92,
        autoAcceptThreshold: 0.86,
        reviewThreshold: 0.72,
        maxCandidates: 6,
        guards: true,
        ...(overrides.matching || {}),
      },
      site: {
        timezone: 'America/New_York',
        defaultSport: 'baseball',
        defaultState: 'FL',
        organizationFallbackName: 'GameFilmNow Independent',
        ...(overrides.site || {}),
      },
    },
    issues: {
      add(i) { issues.push(i); return i; },
      all() { return issues; },
      count(sev) { return issues.filter(i => i.severity === sev).length; },
    },
    log: {
      count(name, n = 1) { counters.set(name, (counters.get(name) || 0) + n); },
      counters() { return Object.fromEntries(counters); },
      child() { return this; },
    },
    now: overrides.now || new Date(),
    dryRun: true,
  };
}
