/* ============================================================
   team.js — team clustering. The module the owner's last migration got wrong.

   The rules, in the owner's own words:

     • "Winter Haven Storm 10U" + "Winter Haven Storm 12U"
         -> ONE team, TWO squads.  Age group is NEVER a team-identity signal.
     • "Lakeland Dreadnaughts" (HS varsity)
       + "Lakeland Little League Dreadnaughts 10U"
         -> TWO teams. Same city, same mascot, DIFFERENT level. A level
            mismatch is a HARD BLOCKER, not a score penalty.
     • Same mascot, different cities -> two teams.
     • Case / punctuation / whitespace variants -> always one team.

   Method: block on the mascot, score every pair on nine independent signals,
   union-find with hard blockers, and keep the explanation of every signal that
   fired so the report can answer "why did these two merge?".
   ============================================================ */

import { bestMatch, cleanField, normalizeName, slugify, initials, doubleMetaphone } from '../lib/text.js';
import { keyFor } from '../lib/ids.js';
import { parseAgeGroup, stripAgeGroup, levelConflict, ORG_LEVELS } from './age-group.js';
import {
  resolveConfig, addIssue, sourceKeyOf, decisionKey, BlockAwareUnion, candidatePairs,
  blockingKeys, mascotToken, pickRepresentativeName, makeConflict, explainSignals,
  jaccard, colorSimilarity, round3, firstDefined, toSet, countUp,
} from './common.js';

/** How much each corroborating signal counts toward the support boost. */
export const TEAM_SIGNAL_WEIGHTS = Object.freeze({
  mascot: 0.16,
  city: 0.20,
  org: 0.16,
  venue: 0.10,
  roster: 0.14,
  opponents: 0.08,
  slug: 0.08,
  author: 0.04,
  color: 0.04,
});

/**
 * How far corroboration may lift a name score toward 1.0.
 *
 * Names alone carry the decision by default (35%), because a shared city and a
 * shared league describe half a county. A shared ROSTER is different: the same
 * eleven kids playing under two spellings is the same team, full stop — so hard
 * evidence raises the ceiling. It can still never lift a hard-blocked pair.
 */
export function supportCeiling(signals) {
  let ceiling = 0.35;
  if ((signals.roster ?? 0) >= 0.6) ceiling += 0.20;
  if (signals.city === 1 && signals.venue === 1) ceiling += 0.10;
  return Math.min(0.6, ceiling);
}

/**
 * @typedef {object} TeamCandidate
 * @property {string} [key]        stable source key (defaults to source system:type:id)
 * @property {string} name         the raw title, division and all
 * @property {string} [slug]
 * @property {string} [city]
 * @property {string} [state]
 * @property {string} [division]   division/age-group string from a meta field or term
 * @property {string} [programType] 'High School' | 'Little League' | 'Travel' | ...
 * @property {string} [league]     league / org name as written on this record
 * @property {string} [orgId]      resolved organization id, when org.js ran first
 * @property {string} [venue]
 * @property {string[]} [roster]   player names seen on this record
 * @property {string[]} [opponents] opponent names seen on this record
 * @property {string} [author]     WP author login — coaches create their own duplicates
 * @property {string} [colorPrimary]
 * @property {string} [colorSecondary]
 * @property {string} [sport]
 * @property {number} [seasonYear]
 * @property {string} [abbr]
 * @property {string} [logoUrl]
 * @property {object} [source]     SourceRef
 */

/**
 * Everything about a candidate that team identity depends on, computed once.
 */
export function prepareTeamCandidate(candidate, cfg) {
  const display = cleanField(candidate.name);
  const stripped = stripAgeGroup(display) || display;
  const fromName = parseAgeGroup(display, { defaultSport: candidate.sport || null });
  const fromDivision = candidate.division ? parseAgeGroup(candidate.division, { defaultSport: candidate.sport || null }) : null;
  const fromProgram = candidate.programType ? parseAgeGroup(candidate.programType) : null;
  const fromLeague = candidate.league ? parseAgeGroup(candidate.league) : null;

  // Level precedence: an explicit program_type beats the division beats the
  // name beats the league it plays in. The league is the weakest because teams
  // get filed in the wrong taxonomy all the time.
  const levelSources = [
    ['programType', fromProgram],
    ['division', fromDivision],
    ['name', fromName],
    ['league', fromLeague],
  ].filter(([, p]) => p);

  let level = 'unknown', levelFrom = null, levelClass = null, levelClassFrom = null;
  for (const [from, p] of levelSources) {
    if (level === 'unknown' && ORG_LEVELS.has(p.level)) { level = p.level; levelFrom = from; }
    if (!levelClass && p.levelClass) { levelClass = p.levelClass; levelClassFrom = from; }
  }
  if (level === 'unknown') {
    for (const [from, p] of levelSources) {
      if (p.level !== 'unknown') { level = p.level; levelFrom = from; break; }
    }
  }

  const division = firstDefined(candidate.division, fromName.key ? fromName.raw : null);
  const parsedDivision = fromDivision && fromDivision.key ? fromDivision : fromName;

  return {
    ...candidate,
    key: sourceKeyOf(candidate),
    display,
    stripped,
    strippedNorm: normalizeName(stripped),
    strippedSlug: slugify(stripped),
    mascot: mascotToken(stripped),
    citySlug: candidate.city ? slugify(candidate.city) : '',
    venueSlug: candidate.venue ? slugify(candidate.venue) : '',
    rosterSet: toSet(candidate.roster || []),
    opponentSet: toSet(candidate.opponents || []),
    divisionRaw: division || '',
    parsedDivision,
    levelProfile: { level, levelFrom, levelClass, levelClassFrom },
    sport: candidate.sport || parsedDivision?.sport || cfg.defaultSport,
  };
}

/** The level test that keeps HS Dreadnaughts away from LL Dreadnaughts. */
export function teamLevelConflict(a, b) {
  const A = { level: a.levelProfile.level, levelClass: a.levelProfile.levelClass, ageApprox: true, ageMax: null, ageMin: null, key: '', label: '' };
  const B = { level: b.levelProfile.level, levelClass: b.levelProfile.levelClass, ageApprox: true, ageMax: null, ageMin: null, key: '', label: '' };
  const c = levelConflict(A, B);
  if (!c) return null;
  return {
    ...c,
    aFrom: c.kind === 'level' ? a.levelProfile.levelFrom : a.levelProfile.levelClassFrom,
    bFrom: c.kind === 'level' ? b.levelProfile.levelFrom : b.levelProfile.levelClassFrom,
  };
}

/**
 * Score one pair of prepared team candidates.
 * @returns {{score:number, nameScore:number, signals:object, blocked:boolean, reasons:object[]}}
 */
export function scoreTeamPair(a, b, cfg) {
  // The age code is already gone from `stripped`, so guards here can only fire
  // on a LEVEL word inside the name — exactly what we want them to catch.
  const row = bestMatch(a.stripped, [b.stripped], { guards: cfg.guards, limit: 1, weights: cfg.weights })[0]
    || { score: 0, signals: {}, blocked: false, reasons: [] };

  const signals = {
    name: row.score,
    normEqual: Boolean(row.signals?.normEqual),
    tokenSet: row.signals?.tokenSet ?? null,
  };
  const reasons = [...(row.reasons || [])];
  let blocked = row.blocked;

  // ---- mascot -------------------------------------------------------------
  let mascot = null;
  if (a.mascot && b.mascot) {
    if (a.mascot === b.mascot) mascot = 1;
    else {
      const [pa] = doubleMetaphone(a.mascot), [pb] = doubleMetaphone(b.mascot);
      mascot = pa && pa === pb ? 0.8 : 0;
    }
    signals.mascot = mascot;
  }

  // ---- city: a HARD blocker when both sides say a different one ----------
  let city = null;
  if (a.citySlug && b.citySlug) {
    city = a.citySlug === b.citySlug ? 1 : 0;
    signals.city = city;
    signals.cities = [a.city, b.city];
    if (city === 0) {
      blocked = true;
      reasons.push({ code: 'city-mismatch', a: a.city, b: b.city, why: `${a.city} is not ${b.city}` });
    }
  }

  // ---- level: the second HARD blocker ------------------------------------
  const lc = teamLevelConflict(a, b);
  if (lc) {
    blocked = true;
    reasons.push(lc);
    signals.levels = [a.levelProfile.level, b.levelProfile.level];
    signals.levelClasses = [a.levelProfile.levelClass, b.levelProfile.levelClass];
  }

  // ---- corroboration ------------------------------------------------------
  let org = null;
  if (a.orgId && b.orgId) { org = a.orgId === b.orgId ? 1 : 0.2; signals.org = org; }
  else if (a.league && b.league) {
    org = normalizeName(a.league) === normalizeName(b.league) ? 1 : 0.2;
    signals.org = org;
  }

  let venue = null;
  if (a.venueSlug && b.venueSlug) { venue = a.venueSlug === b.venueSlug ? 1 : 0.2; signals.venue = venue; }

  const roster = jaccard(a.rosterSet, b.rosterSet);
  if (roster !== null) signals.roster = round3(roster);
  const opponents = jaccard(a.opponentSet, b.opponentSet);
  if (opponents !== null) signals.opponents = round3(opponents);

  let slugSim = null;
  if (a.strippedSlug && b.strippedSlug) {
    slugSim = a.strippedSlug === b.strippedSlug ? 1
      : bestMatch(a.strippedSlug.replace(/-/g, ' '), [b.strippedSlug.replace(/-/g, ' ')], { guards: false, limit: 1 })[0]?.score ?? 0;
    signals.slug = round3(slugSim);
  }

  let author = null;
  if (a.author && b.author) { author = a.author === b.author ? 1 : 0.3; signals.author = author; }

  const color = colorSimilarity(a.colorPrimary, b.colorPrimary);
  if (color !== null) signals.color = round3(color);

  const present = { mascot, city, org, venue, roster, opponents, slug: slugSim, author, color };
  let wSum = 0, wTotal = 0;
  for (const [k, v] of Object.entries(present)) {
    if (v === null || v === undefined) continue;
    wSum += v * TEAM_SIGNAL_WEIGHTS[k];
    wTotal += TEAM_SIGNAL_WEIGHTS[k];
  }
  const support = wTotal ? wSum / wTotal : 0;
  signals.support = round3(support);
  const ceiling = supportCeiling(signals);
  signals.supportCeiling = ceiling;

  let score = row.score + ceiling * (1 - row.score) * support;
  if (blocked) score = Math.min(score, 0.15);

  return { score: round3(score), nameScore: row.score, signals, blocked, reasons };
}

/* ------------------------------------------------------------------ resolve */

/**
 * Cluster team candidates into canonical teams.
 *
 * @param {TeamCandidate[]} candidates
 * @param {object} ctx
 * @param {{decisions?:Map<string,object>, orgIndex?:Map<string,string>}} [opts]
 * @returns {{resolved:Array, conflicts:Array, index:Map<string,string>, prepared:Array}}
 */
export function resolveTeams(candidates, ctx, opts = {}) {
  const cfg = resolveConfig(ctx);
  const decisions = opts.decisions || new Map();
  const items = (candidates || [])
    .filter(c => c && cleanField(c.name))
    .map(c => prepareTeamCandidate(c, cfg));

  const uf = new BlockAwareUnion(items.length);
  const conflicts = [];
  const pairIndex = new Map();

  const pairs = candidatePairs(items, it => blockingKeys(it.stripped, [it.citySlug, it.strippedSlug]));
  const scored = [];
  for (const [i, j] of pairs) {
    const s = scoreTeamPair(items[i], items[j], cfg);
    pairIndex.set(`${i}:${j}`, s);
    scored.push({ i, j, ...s });
  }
  scored.sort((x, y) => y.score - x.score || x.i - y.i);

  // Blocked pairs first, so a later high-scoring union can never sneak past them.
  for (const p of scored) if (p.blocked) uf.block(p.i, p.j, p.reasons);

  for (const p of scored) {
    const dk = decisionKey('teams', items[p.i].key, items[p.j].key);
    const decision = decisions.get(dk);

    if (decision?.action === 'SEPARATE') {
      uf.block(p.i, p.j, [{ code: 'human', why: 'human decision: SEPARATE' }]);
      continue;
    }
    if (decision?.action === 'MERGE') {
      if (!uf.union(p.i, p.j)) {
        addIssue(ctx, {
          severity: 'warn', area: 'resolve:teams', source_ref: items[p.i].source || items[p.i].key,
          message: `Cannot honour the MERGE decision for "${items[p.i].display}" + "${items[p.j].display}" — another member of that group is hard-blocked against it.`,
          suggested_fix: 'Split the decision: merge the pair you meant, and mark the blocked pair SEPARATE.',
          context: { decision: dk },
        });
      }
      continue;
    }

    if (p.blocked) {
      // Surface the refusal when the two are genuinely confusable, so a human
      // can confirm it. This is how the Dreadnaughts pair reaches review even
      // though its score is far below the review threshold.
      const confusable = (p.signals.mascot === 1 && p.signals.city === 1) || p.nameScore >= cfg.review;
      if (!confusable) continue;
      const levelReason = p.reasons.find(r => r.code === 'level-conflict');
      conflicts.push(makeConflict({
        id: dk, area: 'resolve:teams', reason: 'blocked', record: items[p.i],
        question: `Confirm: "${items[p.i].display}" and "${items[p.j].display}" are NOT the same team.`,
        options: [{
          label: items[p.j].display, key: items[p.j].key, score: p.nameScore,
          signals: p.signals, blocked: true, reasons: p.reasons,
        }],
        suggested: 'SEPARATE',
        context: { explain: p.reasons.map(r => r.why).join('; '), blockedBy: p.reasons.map(r => r.code) },
      }));
      if (levelReason) {
        addIssue(ctx, {
          severity: p.nameScore >= cfg.autoMerge ? 'blocker' : 'warn',
          area: 'resolve:teams',
          source_ref: items[p.i].source || items[p.i].key,
          message: `"${items[p.i].display}" and "${items[p.j].display}" look like the same team but differ in level (${levelReason.a} vs ${levelReason.b}). Kept SEPARATE.`,
          suggested_fix: `Confirm in out/review/teams-blocked.csv. If they really are one team, set DECISION=MERGE and re-run resolve.`,
          context: {
            code: 'level-conflict', nameScore: p.nameScore,
            levels: [items[p.i].levelProfile, items[p.j].levelProfile],
            levelFrom: [levelReason.aFrom, levelReason.bFrom],
          },
        });
        countUp(ctx, 'resolve:teams:level-conflict');
      }
      continue;
    }

    if (p.score >= cfg.autoMerge) { uf.union(p.i, p.j); countUp(ctx, 'resolve:teams:auto-merge'); continue; }
    if (p.score >= cfg.review) {
      conflicts.push(makeConflict({
        id: dk, area: 'resolve:teams', reason: 'below-auto-threshold', record: items[p.i],
        question: `Are "${items[p.i].display}" and "${items[p.j].display}" the same team?`,
        options: [{
          label: items[p.j].display, key: items[p.j].key, score: p.score,
          signals: p.signals, blocked: false, reasons: [],
        }],
        suggested: p.score >= cfg.autoAccept ? 'MERGE' : 'SEPARATE',
        context: { explain: explainSignals(p.signals), nameScore: p.nameScore },
      }));
      countUp(ctx, 'resolve:teams:review');
    }
  }

  // ---- build canonical teams ---------------------------------------------
  const resolved = [];
  const index = new Map();
  const ambiguousAliases = new Set();

  const drafts = uf.clusters().map(cluster => {
    const members = cluster.map(i => items[i]);
    return {
      cluster,
      members,
      name: pickRepresentativeName(members.map(m => m.stripped)),
      orgId: pickOrgId(members, opts.orgIndex) ?? null,
      // Order-independent tie-breaker, so slug disambiguation is identical on
      // every re-run no matter what order extract produced the records in.
      anchor: members.map(m => m.key).sort()[0],
    };
  });
  disambiguateTeamSlugs(drafts, ctx);

  for (const draft of drafts) {
    const { cluster, members, name, orgId } = draft;
    const canonical = {
      org_id: orgId ?? null,
      name,
      slug: draft.slug,
      city: firstDefined(...members.map(m => m.city)),
      state: firstDefined(...members.map(m => m.state)) || cfg.defaultState,
      color_primary: firstDefined(...members.map(m => m.colorPrimary)),
      color_secondary: firstDefined(...members.map(m => m.colorSecondary)),
      abbr: firstDefined(...members.map(m => m.abbr)) || initials(name, 2) || null,
      logo_url: firstDefined(...members.map(m => m.logoUrl)),
      home_venue: firstDefined(...members.map(m => m.venue)),
      _sport: firstDefined(...members.map(m => m.sport)) || cfg.defaultSport,
    };
    const ids = keyFor('teams', canonical);
    canonical.id = ids.id;
    canonical.natural_key = ids.natural_key;

    const memberRows = members.map((m, x) => {
      const i = cluster[x], j = cluster[0];
      const s = i === j ? null : pairIndex.get(`${Math.min(i, j)}:${Math.max(i, j)}`);
      return {
        record: m,
        score: s ? s.score : 1,
        signals: s ? s.signals : { normEqual: true },
        decidedBy: cluster.length === 1 ? 'rule' : 'auto',
      };
    });

    resolved.push({
      key: ids.natural_key,
      canonical,
      members: memberRows,
      confidence: round3(Math.min(1, ...memberRows.map(r => r.score))),
    });
    for (const m of members) index.set(m.key, ids.id);
    for (const alias of [
      ...members.map(m => `name:${normalizeName(m.stripped)}`),
      ...members.map(m => `name:${normalizeName(m.display)}`),
      ...members.filter(m => m.slug).map(m => `slug:${slugify(m.slug)}`),
      `name:${normalizeName(name)}`,
      `slug:${canonical.slug}`,
    ]) setAlias(index, ambiguousAliases, alias, ids.id);
  }

  // An alias that points at two different teams is not an answer — drop it so
  // the caller takes the scoring path and gets a review row instead of a coin flip.
  for (const alias of ambiguousAliases) index.delete(alias);
  index.set('__ambiguous__', ambiguousAliases);

  return { resolved, conflicts, index, prepared: items, ambiguousAliases };
}

function setAlias(index, ambiguous, alias, id) {
  const existing = index.get(alias);
  if (existing && existing !== id) { ambiguous.add(alias); return; }
  if (!ambiguous.has(alias)) index.set(alias, id);
}

/**
 * Two genuinely different teams can share a name ("Mulberry Panthers" in two
 * cities). Their natural key is org_id|slug, so without this they would collide
 * on ONE uuid and the second team would silently overwrite the first on upsert —
 * the exact "it did not convert / overwrite" failure, in miniature.
 */
export function disambiguateTeamSlugs(drafts, ctx) {
  for (const d of drafts) d.slug = slugify(d.name);
  const byKey = new Map();
  for (const d of drafts) {
    const k = `${d.orgId || ''}|${d.slug}`;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(d);
  }
  for (const [, group] of byKey) {
    if (group.length < 2) continue;
    const cities = new Set(group.map(d => slugify(d.members.find(m => m.city)?.city || '')));
    for (const d of group) {
      const city = d.members.find(m => m.city)?.city || '';
      if (city && cities.size === group.length) d.slug = slugify(`${d.name} ${city}`);
    }
    // Anything still colliding gets a stable ordinal from its sorted anchor key.
    const still = new Map();
    for (const d of group) {
      const k = `${d.orgId || ''}|${d.slug}`;
      if (!still.has(k)) still.set(k, []);
      still.get(k).push(d);
    }
    for (const [, dupes] of still) {
      if (dupes.length < 2) continue;
      dupes.sort((a, b) => String(a.anchor).localeCompare(String(b.anchor)));
      dupes.forEach((d, i) => { if (i > 0) d.slug = `${d.slug}-${i + 1}`; });
    }
    addIssue(ctx, {
      severity: 'warn',
      area: 'resolve:teams',
      source_ref: group[0].members[0]?.source || group[0].anchor,
      message: `${group.length} different teams are all called "${group[0].name}" — kept apart with distinct slugs (${group.map(d => d.slug).join(', ')}).`,
      suggested_fix: 'Check out/review/teams-to-merge.csv. If these really are one team, set DECISION=MERGE and re-run resolve.',
      context: { slugs: group.map(d => d.slug), cities: group.map(d => d.members.find(m => m.city)?.city || null) },
    });
  }
  return drafts;
}

function pickOrgId(members, orgIndex) {
  const counts = new Map();
  for (const m of members) {
    let id = m.orgId || null;
    if (!id && orgIndex && m.league) {
      id = orgIndex.get(`name:${normalizeName(m.league)}`) || orgIndex.get(`slug:${slugify(m.league)}`) || null;
    }
    if (!id) continue;
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  if (!counts.size) return orgIndex?.get('__fallback__') ?? null;
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0];
}

/**
 * Resolve a free-text team name (a game's `home_team` string, a product title
 * fragment) to a canonical team id.
 * @returns {{teamId:string|null, score:number, options:Array, blocked:boolean}}
 */
export function lookupTeam(nameText, prepared, index, ctx, opts = {}) {
  const cfg = resolveConfig(ctx);
  const raw = cleanField(nameText);
  if (!raw) return { teamId: null, score: 0, options: [], blocked: false };

  const stripped = stripAgeGroup(raw) || raw;
  const direct = index.get(`name:${normalizeName(stripped)}`) || index.get(`name:${normalizeName(raw)}`);
  if (direct) return { teamId: direct, score: 1, options: [], blocked: false, exact: true };

  const probe = prepareTeamCandidate({ name: raw, city: opts.city, division: opts.division }, cfg);
  const rows = prepared
    .map(p => ({ p, s: scoreTeamPair(probe, p, cfg) }))
    .filter(r => r.s.score >= (opts.minScore ?? cfg.review) && !r.s.blocked)
    .sort((a, b) => b.s.score - a.s.score)
    .slice(0, cfg.maxCandidates);

  if (!rows.length) return { teamId: null, score: 0, options: [], blocked: false };
  const top = rows[0];
  const tie = rows[1] && Math.abs(rows[1].s.score - top.s.score) < 0.02;
  return {
    teamId: index.get(top.p.key) ?? null,
    score: top.s.score,
    ambiguous: Boolean(tie),
    blocked: false,
    options: rows.map(r => ({
      label: r.p.display, key: r.p.key, teamId: index.get(r.p.key) ?? null,
      score: r.s.score, signals: r.s.signals, blocked: r.s.blocked, reasons: r.s.reasons,
    })),
  };
}
