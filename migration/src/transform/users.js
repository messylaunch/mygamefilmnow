/* ============================================================
   transform/users.js — accounts, roles, players, parents.

   Three promises are kept here, and each one has a way of being broken
   quietly:

   1. NOBODY RESETS A PASSWORD. The WordPress hash is carried over
      verbatim with its scheme recorded, so first login on the new
      platform works with the password the customer already knows.
      `verifyWpPassword` returns ok:null for bcrypt — null means UNKNOWN,
      and a destination that treats it as "wrong password" has locked
      out every customer created since WordPress 6.8.

   2. GFN NEVER MESSAGES CHILDREN. A probable minor gets `is_minor`,
      `suppress_notifications`, and consent flags forced to false. The
      parent gets everything.

   3. CONSENT IS NEVER INVENTED. If the old site did not record an
      opt-in, the answer is false. Not "probably", not "they bought
      something so they must be fine". False.

   And one thing this module deliberately does NOT do: merge two people.
   Same email (case-insensitively) is the same account and folds. A
   shared phone number, a shared surname or a plus-address are EVIDENCE,
   and evidence goes to a human in out/review/. Un-merging after go-live
   is worse than merging late.
   ============================================================ */

import { sourceKey } from '../lib/ids.js';
import { passwordCarryOver, detectScheme } from '../lib/hash.js';
import { parseWpDate, toIso } from '../lib/dates.js';
import { cleanField, normalizeName, truncate } from '../lib/text.js';
import { normalizePhone, emailBase } from '../resolve/users.js';
import {
  addIssue, boolishOrNull, cleanOrNull, firstNonEmpty, intOrNull, nowIso,
  sourceRefOf, stateCode, tzOf,
} from './_common.js';

/* ------------------------------------------------------------------ roles */

/** WordPress role slug -> GFN role. Table-driven so a site with its own
 *  custom roles is one config line away, not a code change. */
export const DEFAULT_ROLE_MAP = Object.freeze({
  administrator: 'gfn_admin',
  super_admin: 'gfn_admin',
  shop_manager: 'editor',
  editor: 'editor',
  author: 'uploader',
  contributor: 'uploader',
  subscriber: 'fan',
  customer: 'fan',
  gfn_admin: 'gfn_admin',
  gfn_editor: 'editor',
  gfn_recorder: 'recorder',
  gfn_uploader: 'uploader',
  gfn_coach: 'coach',
  gfn_player: 'player',
  gfn_parent: 'parent',
  gfn_fan: 'fan',
  gfn_scout: 'scout',
  coach: 'coach',
  player: 'player',
  parent: 'parent',
  scout: 'scout',
  recorder: 'recorder',
  uploader: 'uploader',
  fan: 'fan',
});

export function roleMapOf(ctx) {
  return { ...DEFAULT_ROLE_MAP, ...(ctx?.config?.users?.roleMap || {}) };
}

export function mapRole(wpRole, ctx) {
  const map = roleMapOf(ctx);
  const k = String(wpRole ?? '').trim().toLowerCase();
  return map[k] ?? null;
}

/* ------------------------------------------------------------------ minors */

const AGE_IN_NAME = /\(\s*age\s*(\d{1,2})\s*\)|\bage\s*(\d{1,2})\b/i;
const KID_WORDS = /\b(kid|child|player|jr\.?|junior|youth|minor)\b/i;

/**
 * Is this account a child's? Wrong in the safe direction on purpose: an adult
 * flagged as a minor loses marketing email until a human clears it; a child
 * NOT flagged gets messaged, which is the outcome GFN will not have.
 *
 * @returns {{isMinor:boolean, confidence:number, signals:string[]}}
 */
export function detectMinor(candidate, ctx) {
  const signals = [];
  const nowYear = Number(String(nowIso(ctx)).slice(0, 4)) || new Date().getUTCFullYear();

  const nameAge = AGE_IN_NAME.exec(candidate.displayName || '');
  const ageFromName = nameAge ? Number(nameAge[1] ?? nameAge[2]) : null;
  if (ageFromName !== null && ageFromName > 0 && ageFromName < 18) signals.push(`display name says age ${ageFromName}`);

  const explicitAge = intOrNull(candidate.age);
  if (explicitAge !== null && explicitAge > 0 && explicitAge < 18) signals.push(`age field = ${explicitAge}`);

  if (candidate.birthdate) {
    const d = parseWpDate(candidate.birthdate, { timezone: tzOf(ctx) });
    if (d) {
      const years = (Date.parse(nowIso(ctx)) - d.getTime()) / (365.2425 * 86400000);
      if (years > 0 && years < 18) signals.push(`date of birth implies age ${Math.floor(years)}`);
    }
  }

  const gradYear = intOrNull(candidate.gradYear);
  if (gradYear !== null && gradYear >= nowYear && gradYear <= nowYear + 12) signals.push(`graduation year ${gradYear}`);

  if (candidate.parentEmail) signals.push('has a parent/guardian email on file');
  if (candidate.jersey !== null && candidate.jersey !== undefined && String(candidate.jersey).trim() !== '') {
    signals.push(`has a jersey number (${candidate.jersey})`);
  }
  if (!candidate.email && KID_WORDS.test(`${candidate.displayName || ''} ${candidate.description || ''}`)) {
    signals.push('no email of their own and described as a player');
  }
  const flag = boolishOrNull(candidate.isMinorFlag);
  if (flag === true) signals.push('the site already flagged this account as a minor');

  // A jersey number ALONE is a roster fact, not proof of age; two signals, or
  // one strong one, is the bar.
  const strong = signals.some(s => /age|birth|parent|flagged/i.test(s));
  const isMinor = flag === true || strong || signals.length >= 2;
  return {
    isMinor,
    confidence: isMinor ? (strong ? 0.9 : 0.6) : 1,
    signals,
  };
}

/* ------------------------------------------------------------------ candidate */

export function buildUserCandidate(rec, view, ctx) {
  const data = rec.data || {};
  const meta = view?.meta || data.meta || {};
  const email = cleanField(data.email || meta.billing_email || '').toLowerCase() || null;
  const carry = passwordCarryOver(data.passwordHash ?? null);

  const roles = [];
  for (const r of data.roles || []) roles.push(String(r));
  const caps = data.capabilities && typeof data.capabilities === 'object' ? data.capabilities : null;
  if (caps) for (const [k, v] of Object.entries(caps)) if (v && !roles.includes(k)) roles.push(k);
  if (data.role && !roles.includes(data.role)) roles.push(String(data.role));

  const phoneRaw = firstNonEmpty(view?.get('user.phone'), data.billing?.phone, meta.billing_phone);

  return {
    key: sourceKey(rec.source, rec.type, rec.id),
    source: sourceRefOf(rec),
    wpUserId: /^\d+$/.test(String(rec.id)) ? Number(rec.id) : null,
    login: cleanOrNull(data.login || data.username),
    email,
    emailBase: emailBase(email),
    displayName: cleanOrNull(data.displayName || data.nickname),
    firstName: cleanOrNull(data.firstName || data.billing?.firstName),
    lastName: cleanOrNull(data.lastName || data.billing?.lastName),
    description: cleanOrNull(data.description || meta.description),
    phoneRaw: phoneRaw ? cleanField(phoneRaw) : null,
    phone: normalizePhone(phoneRaw),
    city: cleanOrNull(firstNonEmpty(view?.get('user.city'), data.billing?.city)),
    state: stateCode(firstNonEmpty(view?.get('user.state'), data.billing?.state)),
    registered: data.registered || data.dateCreatedGmt || data.dateCreated || null,
    passwordHash: carry.password_hash,
    passwordScheme: carry.password_scheme,
    passwordNote: carry.note,
    roles,
    parentEmail: cleanField(firstNonEmpty(view?.get('user.parent_email'), '')).toLowerCase() || null,
    jersey: firstNonEmpty(view?.get('user.jersey'), null),
    position: cleanOrNull(view?.get('user.position')),
    teamRefs: idList(firstNonEmpty(view?.get('user.team_refs'), meta.gfn_team_ids__decoded, meta.gfn_team_ids)),
    marketingRaw: view?.get('user.marketing_opt_in') ?? null,
    smsRaw: view?.get('user.sms_opt_in') ?? null,
    age: view?.get('user.age') ?? null,
    birthdate: view?.get('user.birthdate') ?? null,
    gradYear: view?.get('user.grad_year') ?? null,
    isMinorFlag: view?.get('user.is_minor') ?? null,
    _rec: rec,
  };
}

function idList(v) {
  if (v === null || v === undefined) return [];
  if (Array.isArray(v)) return v.map(String).filter(x => /^\d+$/.test(x));
  if (typeof v === 'object') return Object.values(v).map(String).filter(x => /^\d+$/.test(x));
  return String(v).split(/[,\s|]+/).filter(x => /^\d+$/.test(x));
}

/**
 * Fold candidates that are the same ACCOUNT. Exactly one rule qualifies:
 * an identical email address, case-insensitively. WordPress itself will not
 * issue two accounts on one address, so this only ever folds the same person
 * arriving from two extractors (the dump and the Woo customer list).
 */
export function foldByEmail(candidates, ctx) {
  const groups = new Map();
  for (const c of candidates) {
    const key = c.email || `nomail:${c.key}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }

  const out = [];
  for (const [key, list] of groups) {
    if (list.length === 1) { out.push({ ...list[0], _aliases: [] }); continue; }
    // The record that can actually log somebody in wins the field fight.
    const ranked = [...list].sort((a, b) =>
      Number(b.passwordScheme !== 'none') - Number(a.passwordScheme !== 'none')
      || (a.wpUserId ?? 1e9) - (b.wpUserId ?? 1e9));
    const [best, ...rest] = ranked;
    const merged = { ...best };
    for (const r of rest) {
      for (const [k, v] of Object.entries(r)) {
        if (k.startsWith('_')) continue;
        if (merged[k] === null || merged[k] === undefined || merged[k] === '' || (Array.isArray(merged[k]) && !merged[k].length)) merged[k] = v;
      }
      merged.roles = [...new Set([...(merged.roles || []), ...(r.roles || [])])];
      merged.teamRefs = [...new Set([...(merged.teamRefs || []), ...(r.teamRefs || [])])];
    }
    merged._sources = ranked.map(r => r.source);
    merged._aliases = rest.map(r => ({ login: r.login, source: r.source, reason: 'same email address' }));
    out.push(merged);
    addIssue(ctx, {
      severity: 'info', area: 'transform:users', source_ref: best.source,
      message: `${list.length} source rows share the address ${key} — folded into one account.`,
      suggested_fix: 'No action needed. This is the same person arriving from two extractors, not two customers.',
      context: { logins: ranked.map(r => r.login) },
    });
  }
  return out;
}

/* ------------------------------------------------------------------ emit */

/**
 * @returns {{rows:Array, byWpId:Map, byEmail:Map, byKey:Map, minors:Array}}
 */
export function emitUsers(bucket, candidates, ctx) {
  const tz = tzOf(ctx);
  const rows = [];
  const byWpId = new Map();
  const byEmail = new Map();
  const byKey = new Map();
  const minors = [];
  let noHash = 0;

  for (const c of candidates) {
    const minor = detectMinor(c, ctx);
    const marketing = minor.isMinor ? false : (boolishOrNull(c.marketingRaw) ?? false);
    const sms = minor.isMinor ? false : (boolishOrNull(c.smsRaw) ?? false);

    if (!minor.isMinor && boolishOrNull(c.marketingRaw) === null && c.marketingRaw !== null && c.marketingRaw !== undefined) {
      addIssue(ctx, {
        severity: 'info', area: 'transform:users', source_ref: c.source,
        message: `Marketing consent for ${c.email || c.login} was recorded as "${truncate(String(c.marketingRaw), 20)}", which is not a yes or a no — treated as NO.`,
        suggested_fix: 'Consent is never assumed. If this person did opt in, re-consent them through the announcement step.',
      });
    }

    const registered = c.registered ? parseWpDate(c.registered, { timezone: tz, gmt: true }) : null;
    const scheme = detectScheme(c.passwordHash);
    if (scheme === 'none') noHash++;

    const row = bucket.add('users', {
      email: c.email,
      phone: c.phone,
      first_name: c.firstName,
      last_name: c.lastName,
      display_name: c.displayName || c.login || c.email,
      password_hash: c.passwordHash,
      password_scheme: scheme,
      created_at: registered ? toIso(registered, tz) : null,
      is_minor: minor.isMinor,
      parent_user_id: null,                         // wired below, once every id exists
      marketing_opt_in: marketing,
      sms_opt_in: sms,
      ghl_contact_id: null,
      wp_user_id: c.wpUserId,
      // Rule 5. Every migrated account is inert; the announcement is a
      // separate, deliberate step that a human takes later.
      suppress_notifications: true,
      city: c.city,
      state: c.state,
      _source: c._sources ? c._sources : [c.source],
      _confidence: minor.isMinor ? minor.confidence : 1,
      _login: c.login,
      _phone_source: c.phoneRaw,
      _password_note: c.passwordNote,
      ...(c._aliases?.length ? { _aliases: c._aliases } : {}),
    });
    if (!row) continue;

    rows.push(row);
    byKey.set(c.key, row);
    if (c.wpUserId !== null) byWpId.set(String(c.wpUserId), row);
    if (c.email) byEmail.set(c.email, row);
    c._row = row;

    if (minor.isMinor) {
      minors.push({ candidate: c, row, minor });
      addIssue(ctx, {
        severity: 'warn', area: 'transform:users', source_ref: c.source,
        message: `"${c.displayName || c.login}" looks like a minor (${minor.signals.join('; ')}). Migrated with all outbound contact suppressed.`,
        suggested_fix: 'Confirm in out/review/. GFN never messages a child — everything goes to the parent account instead.',
        context: { signals: minor.signals, confidence: minor.confidence },
      });
      if (marketing || sms) {
        addIssue(ctx, {
          severity: 'blocker', area: 'transform:users', source_ref: c.source,
          message: `A marketing/SMS opt-in exists on a child's account ("${c.displayName || c.login}"). It has been forced OFF.`,
          suggested_fix: 'Confirm no list on the new platform can reach this address, then clear the old flag at the source.',
        });
      }
    }
    if (scheme === 'none' && c.email) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:users', source_ref: c.source,
        message: `${c.email} has no usable password hash, so this one person WILL need a reset link.`,
        suggested_fix: 'Normal for accounts made by an import tool. Include them in the announcement step with a reset invitation — never send it automatically.',
      });
    }
  }

  if (noHash) {
    addIssue(ctx, {
      severity: noHash === rows.length ? 'blocker' : 'info',
      area: 'transform:users', source_ref: 'users',
      message: noHash === rows.length
        ? `NONE of the ${rows.length} accounts carry a password hash — every customer would be forced to reset, which breaks "seamless for the customer".`
        : `${noHash} of ${rows.length} accounts have no password hash and will need a reset link.`,
      suggested_fix: noHash === rows.length
        ? 'Password hashes exist ONLY in the SQL dump. Set source.sqlDumpPath and re-run; the REST API never exposes them at any capability level.'
        : 'Handle these few by hand in the announcement step.',
      context: { noHash, total: rows.length },
    });
  }

  return { rows, byWpId, byEmail, byKey, minors };
}

/**
 * Roles: one account, many hats. A coach's hat is SCOPED to their squads —
 * a global coach role would hand them every team's film room.
 */
export function emitUserRoles(bucket, candidates, ctx, refs = {}) {
  const { squadIdsByTeamPostId = new Map() } = refs;
  const rows = [];
  const unknown = new Set();

  for (const c of candidates) {
    const row = c._row;
    if (!row) continue;
    const mapped = new Set();
    for (const wpRole of c.roles || []) {
      const gfn = mapRole(wpRole, ctx);
      if (!gfn) { unknown.add(wpRole); continue; }
      mapped.add(gfn);
    }
    if (!mapped.size) mapped.add('fan');

    const scopedSquads = (c.teamRefs || []).flatMap(pid => squadIdsByTeamPostId.get(String(pid)) || []);

    for (const role of mapped) {
      const scoped = role === 'coach' && scopedSquads.length;
      if (scoped) {
        for (const squadId of new Set(scopedSquads)) {
          const r = bucket.add('user_roles', {
            user_id: row.id, role, scope_type: 'squad', scope_id: squadId,
            _source: Array.isArray(row._source) ? row._source : [row._source],
            _confidence: 1,
          });
          if (r) rows.push(r);
        }
        continue;
      }
      if (role === 'coach' && (c.teamRefs || []).length && !scopedSquads.length) {
        addIssue(ctx, {
          severity: 'warn', area: 'transform:user_roles', source_ref: c.source,
          message: `Coach ${c.email || c.login} is linked to team post(s) ${c.teamRefs.join(', ')}, but none of them resolved to a squad — the coach role was left GLOBAL.`,
          suggested_fix: 'A global coach can see every team. Scope it in out/review/ before go-live.',
        });
      }
      const r = bucket.add('user_roles', {
        user_id: row.id, role, scope_type: 'global', scope_id: null,
        _source: Array.isArray(row._source) ? row._source : [row._source],
        _confidence: 1,
      });
      if (r) rows.push(r);
    }
  }

  if (unknown.size) {
    addIssue(ctx, {
      severity: 'warn', area: 'transform:user_roles', source_ref: 'wp_capabilities',
      message: `WordPress role(s) with no GFN equivalent were ignored: ${[...unknown].join(', ')}.`,
      suggested_fix: 'Add them to config `users.roleMap` (e.g. {"my_role":"editor"}) and re-run. Roles are table-driven exactly so this is a config change.',
      context: { roles: [...unknown] },
    });
  }
  return rows;
}

/**
 * Parent ↔ child, both directions: `users.parent_user_id` for the fast path
 * and a `family_links` row for the relationship the UI shows.
 */
export function emitFamilyLinks(bucket, candidates, ctx, refs = {}) {
  const { byEmail = new Map() } = refs;
  const rows = [];
  for (const c of candidates) {
    if (!c.parentEmail || !c._row) continue;
    const parent = byEmail.get(c.parentEmail);
    if (!parent) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:family_links', source_ref: c.source,
        message: `"${c.displayName || c.login}" names ${c.parentEmail} as their parent, but there is no account on that address.`,
        suggested_fix: 'Invite the parent as part of the announcement step, then link the accounts. Until then this child has no adult who can receive anything.',
      });
      continue;
    }
    c._row.parent_user_id = parent.id;
    const r = bucket.add('family_links', {
      user_id: c._row.id,
      relative_user_id: parent.id,
      relationship: 'parent',
      status: 'active',
      _source: Array.isArray(c._row._source) ? c._row._source : [c._row._source],
      _confidence: 0.9,
    });
    if (r) rows.push(r);
  }
  return rows;
}

/**
 * A roster entry for every player we can place. `user_id` may be null for a
 * player who never had an account — they still need a profile so film-room
 * tagging works on day one.
 */
export function emitPlayerProfiles(bucket, minors, ctx, refs = {}) {
  const { squadForUser = () => null } = refs;
  const rows = [];
  for (const { candidate, row } of minors) {
    const placement = squadForUser(candidate, row);
    if (!placement?.squadId) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:player_profiles', source_ref: candidate.source,
        message: `"${candidate.displayName || candidate.login}" looks like a player but could not be placed on a squad, so no roster entry was created.`,
        suggested_fix: 'Add them to a roster in out/review/. Without a squad, film-room tagging has nothing to attach to.',
        context: { jersey: candidate.jersey ?? null },
      });
      continue;
    }
    const r = bucket.add('player_profiles', {
      user_id: row?.id ?? null,
      squad_id: placement.squadId,
      jersey_number: candidate.jersey !== null && candidate.jersey !== undefined ? String(candidate.jersey) : null,
      position: candidate.position,
      display_name: candidate.displayName || candidate.login || 'Player',
      // A minor's film is not visible until a parent says so. Pending, never granted.
      consent_status: 'pending',
      _source: Array.isArray(row?._source) ? row._source : [candidate.source],
      _confidence: placement.confidence ?? 0.5,
      _placedBy: placement.why,
    });
    if (!r) continue;
    rows.push(r);
    if ((placement.confidence ?? 1) < 0.8) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:player_profiles', source_ref: candidate.source,
        message: `"${candidate.displayName}" was placed on a squad by inference (${placement.why}).`,
        suggested_fix: 'Confirm the roster in out/review/. A player on the wrong squad sees the wrong team\'s film.',
        context: { squad_id: placement.squadId, confidence: placement.confidence },
      });
    }
  }
  return rows;
}

/**
 * A placeholder account for a guest buyer, so their 2025 purchase has an owner
 * on day one. It can never be logged into and can never be emailed — it is a
 * receipt with a name on it, waiting to be claimed.
 */
export function emitShellUser(bucket, { email, name, sourceRef }, ctx) {
  const clean = cleanField(email).toLowerCase();
  if (!clean) return null;
  const [first, ...rest] = cleanField(name || '').split(' ').filter(Boolean);
  const row = bucket.add('users', {
    email: clean,
    phone: null,
    first_name: first || null,
    last_name: rest.length ? rest.join(' ') : null,
    display_name: cleanField(name) || clean,
    password_hash: null,
    password_scheme: 'none',
    created_at: null,
    is_minor: false,
    parent_user_id: null,
    marketing_opt_in: false,
    sms_opt_in: false,
    ghl_contact_id: null,
    wp_user_id: null,
    suppress_notifications: true,
    city: null,
    state: null,
    _source: [sourceRef],
    _confidence: 0.6,
    // The destination MUST treat this as unclaimed: no login, no mail, until
    // the buyer proves the address is theirs.
    _needs_claim: true,
    _shell: true,
  });
  if (row) {
    // A fan role and nothing else: enough to own a purchase, not enough to do
    // anything until the address is claimed.
    bucket.add('user_roles', {
      user_id: row.id, role: 'fan', scope_type: 'global', scope_id: null,
      _source: [sourceRef], _confidence: 0.6,
    });
    addIssue(ctx, {
      severity: 'warn', area: 'transform:users', source_ref: sourceRef,
      message: `${clean} bought as a guest and has no account. A placeholder was created so the purchase still grants access — it has no password and cannot be emailed.`,
      suggested_fix: 'Include this address in the announcement step with a "claim your purchases" invitation. Do NOT send a welcome email from the migration.',
      context: { email: clean, needs_claim: true },
    });
  }
  return row;
}

export { normalizePhone, emailBase, normalizeName };
