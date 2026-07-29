/* ============================================================
   hash.js — content hashing + WordPress password carry-over.

   PART 1: contentHash() — stable JSON → sha256, for change detection.
   PART 2: WordPress password hashes.

   The owner's requirement is "move over seamlessly for the customer",
   which means NOBODY resets a password. WordPress hashes come in three
   shapes and each is handled honestly below:

     $P$… / $H$…   phpass portable hash. FULLY verifiable here.
     $wp$2y$…      WP 6.8+: bcrypt over base64(hmac-sha384(password)).
                   The sha384 pre-hash is done here; the bcrypt compare
                   is NOT — see verifyWpPassword() for why and how.
     32 hex chars  ancient bare md5. FULLY verifiable here.

   Read the boundary note above verifyWpPassword() before wiring login.
   ============================================================ */

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

// ---------------------------------------------------------------- content hashing

/**
 * Deterministic JSON: object keys sorted at every depth, undefined dropped,
 * arrays kept in order (order is data). Used so contentHash() is stable across
 * processes and across property-insertion order.
 */
export function stableStringify(value) {
  return JSON.stringify(prepare(value));
}

function prepare(v) {
  if (v === null || typeof v !== 'object') return v === undefined ? null : v;
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(prepare);
  const out = {};
  for (const k of Object.keys(v).sort()) {
    if (v[k] === undefined) continue;
    out[k] = prepare(v[k]);
  }
  return out;
}

/**
 * sha256 of the stable JSON. Written into idmap.content_hash so a re-run can
 * tell "unchanged" from "changed upstream" without diffing whole records.
 * @param {*} obj
 * @param {{prefix?:boolean, omit?:string[]}} [opts] omit: field names to ignore
 *        (default drops volatile bookkeeping so a re-fetch isn't a "change")
 */
export function contentHash(obj, opts = {}) {
  const omit = opts.omit ?? ['fetchedAt', 'last_seen_at', 'updated_at', '_confidence'];
  const stripped = omitDeep(obj, new Set(omit));
  const hex = createHash('sha256').update(stableStringify(stripped)).digest('hex');
  return opts.prefix ? `sha256:${hex}` : hex;
}

function omitDeep(v, keys) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(x => omitDeep(x, keys));
  const out = {};
  for (const k of Object.keys(v)) {
    if (keys.has(k)) continue;
    out[k] = omitDeep(v[k], keys);
  }
  return out;
}

export function sha256Hex(input) {
  return createHash('sha256').update(input).digest('hex');
}

export function md5Hex(input) {
  return createHash('md5').update(input).digest('hex');
}

/** Constant-time string compare (both sides hex/ascii). */
export function safeEqual(a, b) {
  const A = Buffer.from(String(a ?? ''), 'utf8');
  const B = Buffer.from(String(b ?? ''), 'utf8');
  if (A.length !== B.length) return false;
  return timingSafeEqual(A, B);
}

// ---------------------------------------------------------------- phpass

/** phpass's own base64 alphabet — NOT standard base64. Order matters. */
const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** phpass encode64: 3 bytes -> 4 chars, little-endian bit packing. */
function phpassEncode64(input, count) {
  let output = '';
  let i = 0;
  do {
    let value = input[i++];
    output += ITOA64[value & 0x3f];
    if (i < count) value |= input[i] << 8;
    output += ITOA64[(value >> 6) & 0x3f];
    if (i++ >= count) break;
    if (i < count) value |= input[i] << 16;
    output += ITOA64[(value >> 12) & 0x3f];
    if (i++ >= count) break;
    output += ITOA64[(value >> 18) & 0x3f];
  } while (i < count);
  return output;
}

/**
 * phpass crypt_private(): md5(salt + password), then `count` iterations of
 * md5(previous_digest + password), all on RAW BYTES, then encode64.
 * This is a faithful port of PasswordHash::crypt_private() from phpass 0.3,
 * which is what WordPress ships as class-phpass.php.
 */
export function phpassCrypt(password, setting) {
  const id = setting.slice(0, 3);
  if (id !== '$P$' && id !== '$H$') return '*0';
  const countLog2 = ITOA64.indexOf(setting[3]);
  if (countLog2 < 7 || countLog2 > 30) return '*0';
  const salt = setting.slice(4, 12);
  if (salt.length !== 8) return '*0';

  const pw = Buffer.from(String(password), 'utf8');
  let hash = createHash('md5').update(Buffer.concat([Buffer.from(salt, 'utf8'), pw])).digest();
  let count = 1 << countLog2;
  do {
    hash = createHash('md5').update(Buffer.concat([hash, pw])).digest();
  } while (--count);

  return setting.slice(0, 12) + phpassEncode64(hash, 16);
}

/**
 * Produce a phpass hash. Used to build fixtures and to self-test verify().
 * Not used in production — the destination re-hashes with bcrypt on login.
 *
 * countLog2 defaults to 13 (8192 md5 rounds) because that is what real
 * WordPress hashes contain: wp_hash_password() constructs PasswordHash(8,true)
 * but gensalt_private() writes `itoa64[iteration_count_log2 + 5]`, i.e. 8+5=13,
 * which is why every WP hash in the wild starts with '$P$B'.
 *
 * @param {string} password
 * @param {string} [salt]  exactly 8 chars from ITOA64
 * @param {number} [countLog2=13]
 */
export function hashPhpass(password, salt = 'BdEfGhIj', countLog2 = 13) {
  if (salt.length !== 8) throw new Error('phpass salt must be 8 chars');
  if (countLog2 < 7 || countLog2 > 30) throw new Error('countLog2 out of range');
  const setting = `$P$${ITOA64[countLog2]}${salt}`;
  return phpassCrypt(password, setting);
}

// ---------------------------------------------------------------- WP 6.8 bcrypt

/**
 * WordPress 6.8's wp_hash_password() does, before bcrypt:
 *     base64_encode( hash_hmac( 'sha384', trim($password), 'wp-sha384', true ) )
 * …to dodge bcrypt's 72-byte truncation and NUL-byte handling. The resulting
 * bcrypt hash is stored with a '$wp' prefix, so it reads '$wp$2y$...'.
 *
 * @param {string} password
 * @param {{mode?:'hmac'|'plain', key?:string}} [opts]
 *        mode 'plain' = base64(sha384(password)) with no HMAC key. Provided
 *        because some forks/security plugins use the un-keyed variant; verify
 *        against ONE known-good credential before trusting either mode.
 * @returns {string} the exact string to hand to bcrypt as the "password"
 */
export function preHashForWpBcrypt(password, opts = {}) {
  const mode = opts.mode ?? 'hmac';
  const key = opts.key ?? 'wp-sha384';
  const pw = String(password ?? '').trim();     // WP trims; so do we
  const digest = mode === 'plain'
    ? createHash('sha384').update(pw, 'utf8').digest()
    : createHmac('sha384', key).update(pw, 'utf8').digest();
  return digest.toString('base64');
}

/** '$wp$2y$10$abc…' -> '$2y$10$abc…' (what a bcrypt library expects). */
export function stripWpBcryptPrefix(hash) {
  return String(hash).startsWith('$wp$') ? String(hash).slice(3) : String(hash);
}

// ---------------------------------------------------------------- detect + verify

/**
 * @param {string|null|undefined} hash
 * @returns {'phpass'|'wp_bcrypt'|'bcrypt'|'md5'|'none'}
 */
export function detectScheme(hash) {
  const h = typeof hash === 'string' ? hash.trim() : '';
  if (!h) return 'none';
  if (h.startsWith('$wp$2y$') || h.startsWith('$wp$2a$') || h.startsWith('$wp$2b$')) return 'wp_bcrypt';
  if (h.startsWith('$P$') || h.startsWith('$H$')) return 'phpass';
  if (/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(h)) return 'bcrypt';
  if (/^[a-f0-9]{32}$/i.test(h)) return 'md5';
  return 'none';
}

/**
 * Verify a plaintext password against a stored WordPress hash.
 *
 * ┌─ THE HONEST BOUNDARY ──────────────────────────────────────────────┐
 * │ phpass and md5 are verified RIGHT HERE and return ok:true/false.    │
 * │                                                                    │
 * │ bcrypt is NOT. bcrypt (Blowfish/Eksblowfish) cannot be implemented  │
 * │ correctly-and-safely in a few dozen lines of dependency-free JS,    │
 * │ and a hand-rolled one would be a security liability. So for         │
 * │ '$wp$2y$…' and bare '$2y$…' this returns:                           │
 * │     { ok: null, needsExternalBcrypt: true, bcryptHash, preHash }    │
 * │ The destination app (which has bcrypt — Supabase/pg has pgcrypto,   │
 * │ Node apps have bcrypt/bcryptjs) does the final compare:             │
 * │     bcrypt.compare(result.preHash, result.bcryptHash)               │
 * │ `ok: null` means UNKNOWN, never "false". Callers MUST NOT treat a   │
 * │ null as a failed login.                                            │
 * └────────────────────────────────────────────────────────────────────┘
 *
 * @param {string} password
 * @param {string} hash
 * @param {{bcryptMode?:'hmac'|'plain'}} [opts]
 * @returns {{ok: boolean|null, scheme: string, needsExternalBcrypt: boolean,
 *            bcryptHash?: string, preHash?: string, reason?: string}}
 */
export function verifyWpPassword(password, hash, opts = {}) {
  const scheme = detectScheme(hash);
  const h = typeof hash === 'string' ? hash.trim() : '';

  switch (scheme) {
    case 'phpass':
      return { ok: safeEqual(phpassCrypt(password, h), h), scheme, needsExternalBcrypt: false };

    case 'md5':
      return { ok: safeEqual(md5Hex(String(password)), h.toLowerCase()), scheme, needsExternalBcrypt: false };

    case 'wp_bcrypt':
      return {
        ok: null, scheme, needsExternalBcrypt: true,
        bcryptHash: stripWpBcryptPrefix(h),
        preHash: preHashForWpBcrypt(password, { mode: opts.bcryptMode }),
        reason: 'bcrypt compare must run in the destination app; pass preHash as the password',
      };

    case 'bcrypt':
      return {
        ok: null, scheme, needsExternalBcrypt: true,
        bcryptHash: h,
        preHash: String(password),          // plain bcrypt: no pre-hash step
        reason: 'bcrypt compare must run in the destination app',
      };

    default:
      return { ok: false, scheme: 'none', needsExternalBcrypt: false, reason: 'no usable hash stored' };
  }
}

/**
 * What the destination app needs to store per user so first login works with
 * the OLD password and silently upgrades to the new scheme afterwards.
 * @param {string|null} wpHash
 * @returns {{password_hash: string|null, password_scheme: string,
 *            legacy_verify: 'phpass'|'md5'|'bcrypt'|'wp_bcrypt'|null,
 *            requires_reset: boolean, note: string}}
 */
export function passwordCarryOver(wpHash) {
  const scheme = detectScheme(wpHash);
  const map = {
    phpass: 'verify in-app with hash.verifyWpPassword(), then re-hash to bcrypt',
    md5: 'legacy bare md5 — verify once, force re-hash immediately, flag the account',
    wp_bcrypt: 'preHashForWpBcrypt(password) then bcrypt.compare against the $2y$ portion',
    bcrypt: 'bcrypt.compare(password, hash) directly',
    none: 'no hash: this account needs a reset link, not a migration',
  };
  return {
    password_hash: scheme === 'none' ? null : String(wpHash).trim(),
    password_scheme: scheme,
    legacy_verify: scheme === 'none' ? null : scheme,
    requires_reset: scheme === 'none',
    note: map[scheme],
  };
}
