/* ============================================================
   users.js — user duplicate DETECTION. Never user merging.

   fixtures/README §20 is unambiguous: "Never auto-merge users. Merging two
   people who happen to share a surname is unrecoverable, and unmerging is worse
   than merging late."

   So every candidate resolves to itself, and the evidence that two rows might
   be one human — a plus-address base, a shared phone, an identical password
   hash — goes to out/review/users-duplicates.csv for a person to decide.
   ============================================================ */

import { cleanField, normalizeName, jaroWinkler } from '../lib/text.js';
import {
  addIssue, sourceKeyOf, decisionKey, makeConflict, round3, uniq,
} from './common.js';

/** Digits-only + country code, so four written formats compare as one number. */
export function normalizePhone(input, defaultCountry = '1') {
  const digits = String(input ?? '').replace(/\D+/g, '');
  if (!digits) return null;
  if (digits.length === 10) return `+${defaultCountry}${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  if (digits.length > 11) return `+${digits}`;
  return null;
}

/** 'mike+eagles@gmail.com' -> 'mike@gmail.com'. Plus-addressing is one inbox. */
export function emailBase(input) {
  const e = cleanField(input).toLowerCase();
  const at = e.lastIndexOf('@');
  if (at <= 0) return null;
  const local = e.slice(0, at).split('+')[0];
  const domain = e.slice(at + 1);
  if (!local || !domain) return null;
  return `${local}@${domain}`;
}

/**
 * @typedef {object} UserCandidate
 * @property {string} [key]
 * @property {string|null} [email]
 * @property {string|null} [phone]
 * @property {string|null} [displayName]
 * @property {string|null} [firstName]
 * @property {string|null} [lastName]
 * @property {string|null} [passwordHash]
 * @property {number|string|null} [wpUserId]
 * @property {object} [source]
 */

/**
 * @param {UserCandidate[]} candidates
 * @param {object} ctx
 * @returns {{resolved:Array, conflicts:Array, index:Map<string,string>}}
 */
export function resolveUsers(candidates, ctx, opts = {}) {
  const decisions = opts.decisions || new Map();
  const items = (candidates || []).map(c => ({
    ...c,
    key: sourceKeyOf(c),
    emailLc: c.email ? cleanField(c.email).toLowerCase() : null,
    emailBase: emailBase(c.email),
    phoneE164: normalizePhone(c.phone),
    nameNorm: normalizeName(c.displayName || `${c.firstName ?? ''} ${c.lastName ?? ''}`),
  }));

  // One candidate, one user. Always.
  const resolved = items.map(record => ({
    key: record.emailLc || record.key,
    canonical: record,
    members: [{ record, score: 1, signals: {}, decidedBy: 'rule' }],
    confidence: 1,
  }));
  const index = new Map(items.map(i => [i.key, i.emailLc || i.key]));

  const conflicts = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const signals = {};
      let strength = 0;

      if (a.emailLc && b.emailLc && a.emailLc === b.emailLc) { signals.sameEmail = true; strength += 0.6; }
      if (a.emailBase && b.emailBase && a.emailBase === b.emailBase && a.emailLc !== b.emailLc) {
        signals.plusAddressBase = a.emailBase; strength += 0.45;
      }
      if (a.phoneE164 && b.phoneE164 && a.phoneE164 === b.phoneE164) { signals.samePhone = a.phoneE164; strength += 0.35; }
      if (a.passwordHash && b.passwordHash && a.passwordHash === b.passwordHash) { signals.samePasswordHash = true; strength += 0.3; }
      if (a.nameNorm && b.nameNorm) {
        const nameScore = a.nameNorm === b.nameNorm ? 1 : round3(jaroWinkler(a.nameNorm, b.nameNorm));
        if (nameScore >= 0.9) { signals.nameSimilarity = nameScore; strength += 0.15; }
      }
      if (strength < 0.35) continue;

      const id = decisionKey('users', a.key, b.key);
      if (decisions.get(id)?.action === 'SEPARATE') continue;

      conflicts.push(makeConflict({
        id, area: 'resolve:users', reason: 'below-auto-threshold', record: a,
        question: `Are ${a.emailLc || a.displayName || a.key} and ${b.emailLc || b.displayName || b.key} the same person?`,
        options: [{
          label: b.emailLc || b.displayName || b.key, key: b.key,
          score: round3(Math.min(0.99, strength)), signals, blocked: false, reasons: [],
        }],
        suggested: 'SEPARATE',
        context: { evidence: Object.keys(signals), pii: true },
      }));
      addIssue(ctx, {
        severity: 'warn', area: 'resolve:users', source_ref: a.source || a.key,
        message: `Two accounts look like the same person (${Object.keys(signals).join(', ')}). Kept separate — user merges are never automatic.`,
        suggested_fix: 'Decide in out/review/users-duplicates.csv. Merging is reversible before go-live and unrecoverable after.',
        context: { a: a.key, b: b.key, evidence: Object.keys(signals) },
      });
    }
  }

  return { resolved, conflicts, index };
}

export { uniq };
