/* ============================================================
   transform/follows.js — who cares about which team.

   The old site never had a "follow" button, so none of this is
   recorded anywhere. It is RECONSTRUCTED from behaviour: somebody who
   bought three Eagles games follows the Eagles, and a coach follows the
   team he coaches.

   Every row here is therefore marked `source: 'inferred'` with a
   `_confidence` below 1 and the evidence attached, so the owner can
   review them — or drop the whole table with one filter — without
   touching anything that came from a real record. Inference that cannot
   be told apart from fact is how a migration loses trust.
   ============================================================ */

import { addIssue, countUp } from './_common.js';

export const DEFAULT_MIN_PURCHASES = 2;

/**
 * @param {EntityBucket} bucket
 * @param {object} ctx
 * @param {object} refs
 * @param {Array}  refs.entitlements
 * @param {Map}    refs.gamesById        game id -> game row
 * @param {Map}    refs.squadsById       squad id -> squad row
 * @param {Array}  refs.teamAffinity     [{user_id, team_id, why, confidence}] explicit links
 * @returns {Array} follow rows
 */
export function emitFollows(bucket, ctx, refs = {}) {
  const {
    entitlements = [], gamesById = new Map(), squadsById = new Map(), teamAffinity = [],
  } = refs;
  const cfg = ctx?.config?.follows || {};
  if (cfg.enabled === false) return [];
  const minPurchases = Number(cfg.minPurchases ?? DEFAULT_MIN_PURCHASES);

  /** user|team -> {count, why:Set, confidence} */
  const tally = new Map();
  const note = (userId, teamId, why, confidence) => {
    if (!userId || !teamId) return;
    const k = `${userId}|${teamId}`;
    if (!tally.has(k)) tally.set(k, { user_id: userId, team_id: teamId, count: 0, why: new Set(), confidence: 0 });
    const e = tally.get(k);
    e.count++;
    e.why.add(why);
    e.confidence = Math.max(e.confidence, confidence);
  };

  const teamOfSquad = squadId => squadsById.get(squadId)?.team_id ?? null;

  // ---- 1. what they bought ------------------------------------------------
  for (const ent of entitlements) {
    if (ent.scope_type === 'game') {
      const game = gamesById.get(ent.scope_id);
      if (!game) continue;
      for (const sid of [game.home_squad_id, game.away_squad_id]) {
        const teamId = sid ? teamOfSquad(sid) : null;
        if (teamId) note(ent.user_id, teamId, 'bought a game', 0.6);
      }
    } else if (ent.scope_type === 'squad_season') {
      const teamId = teamOfSquad(ent.scope_id);
      // A season pass is a much stronger statement than one game.
      if (teamId) { note(ent.user_id, teamId, 'bought a team pass', 0.85); note(ent.user_id, teamId, 'bought a team pass', 0.85); }
    }
  }

  // ---- 2. explicit associations (coach lists, team mailing lists) ---------
  for (const link of teamAffinity) {
    if (!link.user_id || !link.team_id) continue;
    const k = `${link.user_id}|${link.team_id}`;
    if (!tally.has(k)) tally.set(k, { user_id: link.user_id, team_id: link.team_id, count: 0, why: new Set(), confidence: 0 });
    const e = tally.get(k);
    e.count += minPurchases;                     // an explicit link always qualifies
    e.why.add(link.why || 'listed on the team');
    e.confidence = Math.max(e.confidence, link.confidence ?? 0.9);
  }

  // ---- 3. emit ------------------------------------------------------------
  const rows = [];
  for (const e of tally.values()) {
    if (e.count < minPurchases) continue;
    const row = bucket.add('follows', {
      user_id: e.user_id,
      target_type: 'team',
      target_id: e.team_id,
      // Not a fact off the wire — say so, loudly and in a machine-readable way.
      source: 'inferred',
      _source: [{ system: 'manual', type: 'inferred_follow', id: `${e.user_id}:${e.team_id}`, url: null }],
      _confidence: Number(Math.min(0.95, e.confidence).toFixed(2)),
      _evidence: { signals: [...e.why], weight: e.count },
    });
    if (row) { rows.push(row); countUp(ctx, 'transform:follows:inferred'); }
  }

  if (rows.length) {
    addIssue(ctx, {
      severity: 'info', area: 'transform:follows', source_ref: 'follows',
      message: `${rows.length} team follow(s) were INFERRED from purchases and coach assignments. Nothing on the old site recorded a follow.`,
      suggested_fix: 'Review them in the report, or drop them wholesale with `source = \'inferred\'` — every row is tagged and none of them affect access or money.',
      context: { minPurchases, count: rows.length },
    });
  }
  return rows;
}

/**
 * Team mailing-list meta ("subscribers", "notify_list") -> affinity links.
 * Only addresses that already have an account are used; an unknown address is
 * a contact we were never given permission to create.
 */
export function affinityFromMailingLists(teamCandidates, resolvedTeams, usersByEmail, ctx) {
  const out = [];
  const teamIdByKey = new Map();
  for (const group of resolvedTeams?.resolved || []) {
    for (const m of group.members || []) teamIdByKey.set(m.record?.key, group.canonical.id);
  }

  for (const t of teamCandidates || []) {
    const teamId = teamIdByKey.get(t.key);
    if (!teamId) continue;
    for (const raw of [...(t.mailingList || []), ...(t.coachEmail ? [t.coachEmail] : [])]) {
      const email = String(raw).trim().toLowerCase();
      if (!email.includes('@')) continue;
      const user = usersByEmail.get(email);
      if (!user) continue;
      out.push({
        user_id: user.id, team_id: teamId,
        why: t.mailingList?.includes(raw) ? 'on the team mailing list' : 'listed as the team contact',
        confidence: 0.8,
      });
    }
  }
  return out;
}
