/* ============================================================
   link-products.js — what is this WooCommerce product, and what does it sell?

   Every historical purchase becomes a day-one entitlement, and an entitlement
   is only as good as the thing it points at. Two failure modes, both bad:

     • a Live Stream product that never finds its game  -> the parent who paid
       in 2025 presses play and gets nothing
     • a Trucker Hat that DOES find a game              -> a bogus entitlement,
       and someone watches film they never bought

   So: classify first (title, category, price, virtual/downloadable), then bind
   only what is bindable, and say no loudly for merch and sponsorships.
   ============================================================ */

import { cleanField, normalizeName, slugify, bestMatch, squish } from '../lib/text.js';
import { PRODUCT_KINDS } from '../../schema/types.js';
import { parseAgeGroup } from './age-group.js';
import { matchProductToGame, teamNameAffinity, parseMatchup } from './game.js';
import { lookupTeam } from './team.js';
import { lookupSquad } from './squad.js';
import {
  resolveConfig, addIssue, sourceKeyOf, decisionKey, makeConflict,
  round3, firstDefined, countUp, explainSignals, uniq,
} from './common.js';

/**
 * schema/types.js PRODUCT_KINDS spells the catch-all `other`; the task brief
 * calls it `unknown`. They are the same bucket — the schema spelling wins so
 * the row validates, and this alias exists so either name resolves.
 */
export const UNKNOWN_KIND = 'other';
export const KIND_ALIASES = Object.freeze({ unknown: 'other', other: 'other' });

/** Which kinds may ever point at a game / squad / event. */
export const KIND_SCOPE = Object.freeze({
  live_stream: 'game',
  recording: 'game',
  bundle: 'game',
  team_pass: 'squad',
  tournament_pass: 'event',
  player_pass: 'none',
  highlight_mode: 'none',
  merch: 'none',
  sponsor: 'none',
  other: 'none',
});

const MERCH_WORDS = /\b(hat|cap|shirt|tee|t-shirt|hoodie|sweatshirt|jersey|sticker|decal|mug|poster|banner|yard sign|koozie|towel|bag|socks|wristband)\b/i;
const SPONSOR_WORDS = /\b(sponsor|sponsorship|sponsorships)\b/i;

/**
 * @typedef {object} ProductCandidate
 * @property {string} [key]
 * @property {string} name
 * @property {string} [slug]
 * @property {string} [url]
 * @property {number|null} [priceCents]
 * @property {'simple'|'variable'|'grouped'|'variation'} [type]
 * @property {string|number|null} [parentId]
 * @property {string} [parentName]
 * @property {string[]} [categories]
 * @property {boolean} [virtual]
 * @property {boolean} [downloadable]
 * @property {object} [attributes]   e.g. { 'Ticket Type': 'Stream + Recording' }
 * @property {object} [meta]         raw postmeta, incl. `_gfn_game_id`
 * @property {object} [source]
 */

/**
 * @typedef {object} ProductClassification
 * @property {string} kind        one of PRODUCT_KINDS
 * @property {number} confidence
 * @property {object} signals
 * @property {string} scope       'game'|'squad'|'event'|'none'
 */

/**
 * Decide what a product is. Title first (it is what the owner actually typed),
 * then variation attribute, then category, then the physical/virtual flags,
 * then price.
 * @param {ProductCandidate} product
 * @param {object} [ctx]
 * @returns {ProductClassification}
 */
export function classifyProduct(product, ctx) {
  const cfg = ctx?.config?.products ?? {};
  const name = cleanField(product?.name ?? '');
  const parent = cleanField(product?.parentName ?? '');
  const hay = ` ${normalizeName(`${name} ${parent}`)} `;
  const cats = (product?.categories || []).map(c => normalizeName(typeof c === 'string' ? c : c?.name ?? ''));
  const attrValues = Object.values(product?.attributes || {}).map(v => normalizeName(String(v)));
  const attrHay = ` ${attrValues.join(' ')} `;
  const signals = {};
  const price = product?.priceCents ?? null;

  const has = (...words) => words.find(w => hay.includes(` ${w} `));
  const attrHas = (...words) => words.find(w => attrHay.includes(` ${w} `));

  let kind = null, confidence = 0.6;

  // ---- 1. a variation says exactly what it is -----------------------------
  if (product?.type === 'variation' || attrValues.length) {
    if (attrHas('stream and recording', 'stream recording', 'bundle', 'combo')
        || (attrHay.includes(' stream ') && attrHay.includes(' recording '))) {
      kind = 'bundle'; confidence = 0.95; signals.attribute = attrValues.join(', ');
    } else if (attrHas('live stream', 'livestream', 'stream', 'live')) {
      kind = 'live_stream'; confidence = 0.95; signals.attribute = attrValues.join(', ');
    } else if (attrHas('recording', 'replay', 'vod')) {
      kind = 'recording'; confidence = 0.95; signals.attribute = attrValues.join(', ');
    }
  }

  // ---- 2. unmistakable title phrases --------------------------------------
  if (!kind) {
    if (has('player pass')) { kind = 'player_pass'; confidence = 0.98; signals.titlePhrase = 'player pass'; }
    else if (has('highlight mode', 'highlight builder', 'highlight reel', 'highlight add on')
             || (hay.includes(' highlight ') && (hay.includes(' add on ') || hay.includes(' mode ')))) {
      kind = 'highlight_mode'; confidence = 0.96; signals.titlePhrase = 'highlight mode';
    } else if (has('tournament pass')) { kind = 'tournament_pass'; confidence = 0.96; signals.titlePhrase = 'tournament pass'; }
    else if (has('team pass', 'season pass', 'squad pass')) { kind = 'team_pass'; confidence = 0.95; signals.titlePhrase = 'team pass'; }
    else if (SPONSOR_WORDS.test(name)) { kind = 'sponsor'; confidence = 0.95; signals.titlePhrase = 'sponsor'; }
    else if (product?.type === 'grouped' || has('bundle', 'combo')
             || (hay.includes(' stream ') && hay.includes(' recording '))) {
      kind = 'bundle'; confidence = product?.type === 'grouped' ? 0.92 : 0.88; signals.titlePhrase = 'bundle';
    } else if (has('live stream', 'livestream', 'live')) { kind = 'live_stream'; confidence = 0.9; signals.titlePhrase = 'live stream'; }
    else if (has('recording', 'replay', 'vod', 'full game film')) { kind = 'recording'; confidence = 0.9; signals.titlePhrase = 'recording'; }
    else if (MERCH_WORDS.test(name)) { kind = 'merch'; confidence = 0.9; signals.titlePhrase = 'merch item'; }
  }

  // ---- 3. category ---------------------------------------------------------
  if (!kind && cats.length) {
    signals.categories = cats;
    if (cats.some(c => c.includes('live stream'))) { kind = 'live_stream'; confidence = 0.78; }
    else if (cats.some(c => c.includes('recording'))) { kind = 'recording'; confidence = 0.78; }
    else if (cats.some(c => c.includes('merch') || c.includes('apparel'))) { kind = 'merch'; confidence = 0.75; }
    else if (cats.some(c => c.includes('sponsor'))) { kind = 'sponsor'; confidence = 0.8; }
  }

  // ---- 4. physical goods are never film ------------------------------------
  if (!kind && product?.virtual === false && product?.downloadable === false) {
    kind = 'merch'; confidence = 0.65; signals.physical = true;
  }

  // ---- 5. price as the last hint -------------------------------------------
  if (!kind && price !== null) {
    if (cfg.playerPassCents && price === cfg.playerPassCents && hay.includes(' pass ')) { kind = 'player_pass'; confidence = 0.7; signals.price = price; }
    else if (cfg.highlightModeCents && price === cfg.highlightModeCents && hay.includes(' highlight ')) { kind = 'highlight_mode'; confidence = 0.7; signals.price = price; }
  }

  if (!kind) { kind = UNKNOWN_KIND; confidence = 0.3; signals.unmatched = true; }
  if (!PRODUCT_KINDS.includes(kind)) kind = UNKNOWN_KIND;

  // A physical item that somehow got a film kind is a bug waiting to grant film.
  if (product?.virtual === false && product?.downloadable === false
      && ['live_stream', 'recording', 'bundle'].includes(kind) && MERCH_WORDS.test(name)) {
    kind = 'merch'; confidence = 0.8; signals.overriddenByPhysical = true;
  }

  if (product?.type === 'variable') signals.variableParent = true;
  return { kind, confidence: round3(confidence), signals, scope: KIND_SCOPE[kind] ?? 'none' };
}

/* ------------------------------------------------------------------ scope text */

/**
 * Split a pass product's name around its pass phrase.
 *   'Eagles 12U Team Pass Fall 2025'              -> before 'Eagles 12U',        after 'Fall 2025'
 *   'Winter Haven Classic Tournament Pass — Eagles'-> before 'Winter Haven Classic', after 'Eagles'
 */
export function parsePassScope(name, kind) {
  const raw = cleanField(name);
  const phrases = kind === 'tournament_pass'
    ? ['tournament pass', 'tourney pass']
    : ['team pass', 'season pass', 'squad pass'];
  const lower = raw.toLowerCase();
  let before = raw, after = '';
  for (const p of phrases) {
    const i = lower.indexOf(p);
    if (i < 0) continue;
    before = squish(raw.slice(0, i).replace(/[-–—:|]+\s*$/, ''));
    after = squish(raw.slice(i + p.length).replace(/^\s*[-–—:|]+/, ''));
    break;
  }
  const yearM = raw.match(/\b(19|20)\d{2}\b/);
  return {
    before,
    after,
    seasonYear: yearM ? Number(yearM[0]) : null,
    division: parseAgeGroup(before || raw),
    teamFragment: kind === 'tournament_pass' ? after : before,
    eventFragment: kind === 'tournament_pass' ? before : '',
  };
}

/* ------------------------------------------------------------------ linking */

/**
 * Classify every product and bind it to the right game / squad / event.
 *
 * @param {ProductCandidate[]} products
 * @param {object} ctx
 * @param {{
 *   games?: {groups:Array, index?:Map},
 *   teams?: {prepared:Array, index:Map},
 *   squads?: {index:Map},
 *   events?: {resolved:Array, index:Map},
 *   teamSlugById?: Map<string,string>,
 *   gameIndexBySourceId?: Map<string,string>,
 *   decisions?: Map<string,object>
 * }} refs
 * @returns {{bindings:Map<string,object>, conflicts:Array, unbound:Array}}
 */
export function linkProducts(products, ctx, refs = {}) {
  const cfg = resolveConfig(ctx);
  const decisions = refs.decisions || new Map();
  const gameGroups = refs.games?.groups || [];
  const bindings = new Map();
  const conflicts = [];
  const unbound = [];

  for (const product of products || []) {
    if (!product) continue;
    const key = product.key || sourceKeyOf(product);
    const name = cleanField(product.name ?? '');
    const cls = classifyProduct(product, ctx);
    const binding = {
      key,
      product_source_id: product.source?.id ?? product.id ?? null,
      name,
      kind: cls.kind,
      scope: cls.scope,
      game_id: null,
      squad_id: null,
      event_id: null,
      // `score` is confidence in the BINDING (which game/squad/event).
      // `kindConfidence` is confidence in WHAT the product is.
      // `confidence` is the honest overall figure the review queue gates on.
      score: cls.confidence,
      kindConfidence: cls.confidence,
      confidence: cls.confidence,
      signals: { ...cls.signals, kindConfidence: cls.confidence },
      explain: '',
      decidedBy: 'auto',
    };

    const decision = decisions.get(decisionKey('products', key));
    if (decision?.action === 'SKIP') {
      binding.decidedBy = 'review';
      binding.explain = 'skipped by human decision';
      bindings.set(key, binding);
      continue;
    }
    if (decision?.kind && PRODUCT_KINDS.includes(decision.kind)) {
      binding.kind = decision.kind;
      binding.scope = KIND_SCOPE[decision.kind] ?? 'none';
      binding.decidedBy = 'review';
      binding.signals.humanKind = decision.kind;
    }

    switch (binding.scope) {
      case 'game': {
        const match = matchProductToGame(
          { ...product, name }, gameGroups, ctx,
          { gameIndex: refs.gameIndexBySourceId },
        );
        binding.game_id = decision?.action && decision.action !== 'MERGE' && decision.action !== 'SEPARATE'
          ? decision.action : match.gameId;
        if (decision?.action && binding.game_id === decision.action) binding.decidedBy = 'review';
        binding.score = round3(match.score || 0);
        binding.signals = { ...binding.signals, ...match.signals, matchScore: match.score };
        binding.explain = match.explain;

        if (!binding.game_id) {
          const c = makeConflict({
            id: decisionKey('products', key),
            area: 'resolve:products',
            reason: match.candidateId ? 'below-auto-threshold' : 'unbound',
            record: { key, name, kind: binding.kind },
            question: `Which game does "${name}" sell?`,
            options: match.options,
            suggested: match.candidateId ?? '',
            context: { explain: match.explain, ambiguous: Boolean(match.ambiguous), score: match.score },
          });
          conflicts.push(c);
          unbound.push(binding);
          addIssue(ctx, {
            severity: match.options.length ? 'warn' : 'blocker',
            area: 'resolve:products',
            source_ref: product.source || key,
            message: match.options.length
              ? `Product "${name}" matched a game at only ${Math.round((match.score || 0) * 100)}% — not linked automatically.`
              : `Product "${name}" sells film but could not be matched to any game. Anyone who bought it has nothing to watch.`,
            suggested_fix: 'Pick the game in out/review/products-to-games.csv (or mark it SKIP) and re-run resolve.',
            context: { kind: binding.kind, score: match.score ?? 0, candidates: match.options.map(o => o.label) },
          });
        } else {
          countUp(ctx, 'resolve:products:bound-game');
        }
        break;
      }

      case 'squad': {
        const scope = parsePassScope(name, binding.kind);
        const team = refs.teams
          ? lookupTeam(scope.teamFragment || name, refs.teams.prepared, refs.teams.index, ctx, { minScore: cfg.review })
          : { teamId: null, score: 0, options: [] };
        const squadId = team.teamId && refs.squads
          ? lookupSquad(refs.squads.index, team.teamId, scope.division.raw || scope.teamFragment, scope.seasonYear)
          : null;
        binding.squad_id = squadId;
        binding.score = round3(team.score || 0);
        binding.signals = {
          ...binding.signals, teamFragment: scope.teamFragment,
          divisionKey: scope.division.key, seasonYear: scope.seasonYear, teamScore: team.score,
        };
        binding.explain = squadId
          ? `team "${scope.teamFragment}" + division ${scope.division.key || '?'} + season ${scope.seasonYear ?? '?'}`
          : 'could not find the squad this pass covers';
        if (!squadId) {
          conflicts.push(makeConflict({
            id: decisionKey('products', key), area: 'resolve:products', reason: 'unbound',
            record: { key, name, kind: binding.kind },
            question: `Which squad does the pass "${name}" cover?`,
            options: team.options || [], suggested: team.options?.[0]?.label ?? '',
            context: { teamFragment: scope.teamFragment, division: scope.division.key, seasonYear: scope.seasonYear },
          }));
          unbound.push(binding);
          addIssue(ctx, {
            severity: 'warn', area: 'resolve:products', source_ref: product.source || key,
            message: `Team Pass "${name}" could not be tied to a squad — buyers would get no games.`,
            suggested_fix: 'Choose the squad in out/review/products-to-games.csv and re-run resolve.',
            context: binding.signals,
          });
        } else countUp(ctx, 'resolve:products:bound-squad');
        break;
      }

      case 'event': {
        const scope = parsePassScope(name, binding.kind);
        const ev = lookupEvent(scope.eventFragment || name, refs.events, cfg);
        binding.event_id = ev.eventId;
        if (refs.teams && scope.teamFragment) {
          const team = lookupTeam(scope.teamFragment, refs.teams.prepared, refs.teams.index, ctx, { minScore: cfg.review });
          if (team.teamId && refs.squads) {
            binding.squad_id = lookupSquad(refs.squads.index, team.teamId, scope.division.raw, scope.seasonYear)
              ?? lookupSquad(refs.squads.index, team.teamId, scope.division.raw, null);
          }
          binding.signals.teamFragment = scope.teamFragment;
          binding.signals.teamScore = team.score;
        }
        binding.score = round3(ev.score || 0);
        binding.signals = { ...binding.signals, eventFragment: scope.eventFragment, eventScore: ev.score };
        binding.explain = ev.eventId ? `tournament "${ev.name}"` : 'could not find the tournament this pass covers';
        if (!ev.eventId) {
          conflicts.push(makeConflict({
            id: decisionKey('products', key), area: 'resolve:products', reason: 'unbound',
            record: { key, name, kind: binding.kind },
            question: `Which tournament does "${name}" cover?`,
            options: ev.options, suggested: ev.options?.[0]?.label ?? '',
            context: { eventFragment: scope.eventFragment },
          }));
          unbound.push(binding);
          addIssue(ctx, {
            severity: 'warn', area: 'resolve:products', source_ref: product.source || key,
            message: `Tournament Pass "${name}" could not be tied to a tournament.`,
            suggested_fix: 'Choose the tournament in out/review/products-to-games.csv and re-run resolve.',
            context: binding.signals,
          });
        } else countUp(ctx, 'resolve:products:bound-event');
        break;
      }

      default: {
        // player_pass / highlight_mode / merch / sponsor / other.
        // These MUST NOT carry a game, squad or event — a merch item wrongly
        // attached to a game grants film the buyer never paid for.
        binding.explain = binding.kind === 'merch' || binding.kind === 'sponsor'
          ? 'not a film product — deliberately bound to no game'
          : 'account-wide product — no game scope';
        if (binding.kind === UNKNOWN_KIND) {
          conflicts.push(makeConflict({
            id: decisionKey('products', key), area: 'resolve:products', reason: 'unbound',
            record: { key, name, kind: binding.kind },
            question: `What kind of product is "${name}"?`,
            options: PRODUCT_KINDS.map(k => ({ label: k, key: k, score: 0, signals: {}, blocked: false, reasons: [] })),
            suggested: 'other',
            context: { price_cents: product.priceCents ?? null, categories: product.categories ?? [] },
          }));
          addIssue(ctx, {
            severity: 'warn', area: 'resolve:products', source_ref: product.source || key,
            message: `Product "${name}" does not look like any known GFN product — migrated as "other" and sells nothing.`,
            suggested_fix: 'Set its kind in out/review/products-to-games.csv if it should grant access.',
            context: { price_cents: product.priceCents ?? null },
          });
        }
        break;
      }
    }

    binding.kindConfidence = round3(binding.kindConfidence);
    binding.confidence = round3(Math.min(binding.kindConfidence, binding.score));
    bindings.set(key, binding);
  }

  return { bindings, conflicts, unbound };
}

/** Fuzzy event lookup for a tournament-pass fragment. */
export function lookupEvent(fragment, events, cfg) {
  const text = cleanField(fragment);
  if (!text || !events?.resolved?.length) return { eventId: null, score: 0, options: [], name: null };
  const direct = events.index?.get(`name:${normalizeName(text)}`) || events.index?.get(`slug:${slugify(text)}`);
  if (direct) {
    const hit = events.resolved.find(e => e.canonical.id === direct);
    return { eventId: direct, score: 1, options: [], name: hit?.canonical.name ?? null };
  }
  const rows = bestMatch(text, events.resolved, {
    key: e => e.canonical.name,
    aliases: e => [e.canonical.slug.replace(/-/g, ' ')],
    guards: false,
    limit: cfg.maxCandidates,
  });
  const top = rows[0];
  const options = rows.map(r => ({
    label: r.candidate.canonical.name, key: r.candidate.canonical.id,
    score: r.score, signals: r.signals, blocked: false, reasons: [],
  }));
  if (!top || top.score < cfg.autoAccept) return { eventId: null, score: top?.score ?? 0, options, name: null };
  return { eventId: top.candidate.canonical.id, score: top.score, options, name: top.candidate.canonical.name };
}

/**
 * The signature CONTRACTS.md §4.2 names. `linkProducts` is the full-fat form
 * (it can also bind passes to squads and tournaments); this is the two-argument
 * shape the contract spells out, for callers that only have games.
 * @returns {{resolved:Array, conflicts:Array}}
 */
export function resolveProductsToGames(products, games, ctx, refs = {}) {
  const gameGroups = Array.isArray(games) ? games : (games?.groups ?? []);
  const out = linkProducts(products, ctx, { ...refs, games: { groups: gameGroups, index: games?.index } });
  return {
    resolved: [...out.bindings.values()].map(b => ({
      key: b.key,
      canonical: { kind: b.kind, game_id: b.game_id, squad_id: b.squad_id, event_id: b.event_id },
      members: [{ record: b, score: b.score, signals: b.signals, decidedBy: b.decidedBy }],
      confidence: b.confidence,
    })),
    conflicts: out.conflicts,
    bindings: out.bindings,
    unbound: out.unbound,
  };
}

export { uniq, parseMatchup, teamNameAffinity, firstDefined, explainSignals };
