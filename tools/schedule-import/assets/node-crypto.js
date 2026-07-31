/* ============================================================
   node-crypto.js — the browser stand-in for the sliver of `node:crypto`
   that migration/src/lib/ids.js needs.

   WHY THIS EXISTS
   The whole point of this tool is that it matches teams with the SAME code the
   migration uses — migration/src/resolve/*.js, imported live, not forked. Those
   modules reach `ids.js`, which does one thing a browser cannot: a synchronous
   SHA-1 for UUIDv5. WebCrypto's SHA-1 is async-only, so it cannot stand in.

   So: 90 lines of SHA-1/SHA-256 and a Uint8Array-backed Buffer, wired in with
   an <script type="importmap"> entry mapping "node:crypto" here. Node ignores
   the import map and uses the real thing. One implementation of the matching
   logic, two runtimes.

   Zero dependencies, per the migration's rule #1.
   ============================================================ */

/* ---------------------------------------------------------------- Buffer */

/**
 * ids.js uses Buffer.alloc / Buffer.from / .subarray / .toString('hex').
 * A Uint8Array subclass covers all of it — `subarray` returns the subclass
 * via @@species, so `hash.subarray(0,16).toString('hex')` keeps working.
 */
class BrowserBuffer extends Uint8Array {
  static alloc(n, fill = 0) {
    const b = new BrowserBuffer(n);
    if (fill) b.fill(fill);
    return b;
  }

  static from(src, enc = 'utf8') {
    if (typeof src === 'string') {
      if (enc === 'hex') {
        const b = new BrowserBuffer(src.length >> 1);
        for (let i = 0; i < b.length; i++) b[i] = parseInt(src.substr(i * 2, 2), 16);
        return b;
      }
      if (enc === 'base64') {
        const bin = atob(src);
        const b = new BrowserBuffer(bin.length);
        for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
        return b;
      }
      const u = new TextEncoder().encode(src);
      const b = new BrowserBuffer(u.length);
      b.set(u);
      return b;
    }
    if (src instanceof Uint8Array || Array.isArray(src)) {
      const b = new BrowserBuffer(src.length);
      b.set(src);
      return b;
    }
    if (src instanceof ArrayBuffer) return new BrowserBuffer(src.slice(0));
    throw new TypeError('BrowserBuffer.from: unsupported source');
  }

  static concat(list) {
    const total = list.reduce((n, b) => n + b.length, 0);
    const out = new BrowserBuffer(total);
    let at = 0;
    for (const b of list) { out.set(b, at); at += b.length; }
    return out;
  }

  toString(enc = 'utf8') {
    if (enc === 'hex') {
      let s = '';
      for (let i = 0; i < this.length; i++) s += this[i].toString(16).padStart(2, '0');
      return s;
    }
    if (enc === 'base64') {
      let bin = '';
      for (let i = 0; i < this.length; i++) bin += String.fromCharCode(this[i]);
      return btoa(bin);
    }
    return new TextDecoder().decode(this);
  }
}

if (typeof globalThis.Buffer === 'undefined') globalThis.Buffer = BrowserBuffer;

/* ---------------------------------------------------------------- digests */

const toBytes = v => (v instanceof Uint8Array ? v : BrowserBuffer.from(String(v), 'utf8'));

/** Length-pad a message the way both SHA-1 and SHA-256 want it (big-endian). */
function padMessage(bytes) {
  const bitLen = bytes.length * 8;
  const withOne = bytes.length + 1;
  const total = withOne + ((56 - (withOne % 64)) + 64) % 64 + 8;
  const m = new Uint8Array(total);
  m.set(bytes);
  m[bytes.length] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, Math.floor(bitLen / 0x100000000));
  dv.setUint32(total - 4, bitLen >>> 0);
  return m;
}

const rotl = (n, b) => ((n << b) | (n >>> (32 - b))) >>> 0;
const rotr = (n, b) => ((n >>> b) | (n << (32 - b))) >>> 0;

function sha1(bytes) {
  const m = padMessage(bytes);
  const dv = new DataView(m.buffer);
  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);
  for (let off = 0; off < m.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      let f, k;
      if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
      else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
      else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
      else { f = b ^ c ^ d; k = 0xca62c1d6; }
      const t = (rotl(a, 5) + f + e + k + w[i]) >>> 0;
      e = d; d = c; c = rotl(b, 30); b = a; a = t;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  const out = BrowserBuffer.alloc(20);
  new DataView(out.buffer).setUint32(0, h0);
  new DataView(out.buffer).setUint32(4, h1);
  new DataView(out.buffer).setUint32(8, h2);
  new DataView(out.buffer).setUint32(12, h3);
  new DataView(out.buffer).setUint32(16, h4);
  return out;
}

const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256(bytes) {
  const m = padMessage(bytes);
  const dv = new DataView(m.buffer);
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  for (let off = 0; off < m.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }
  const out = BrowserBuffer.alloc(32);
  const odv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) odv.setUint32(i * 4, h[i]);
  return out;
}

const ALGOS = { sha1, 'sha-1': sha1, sha256, 'sha-256': sha256 };

/** node:crypto's createHash, minus streaming and minus every algorithm we don't use. */
export function createHash(algorithm) {
  const fn = ALGOS[String(algorithm).toLowerCase()];
  if (!fn) throw new Error(`node-crypto shim: unsupported algorithm "${algorithm}"`);
  const chunks = [];
  return {
    update(data) { chunks.push(toBytes(data)); return this; },
    digest(enc) {
      const d = fn(BrowserBuffer.concat(chunks));
      return enc ? d.toString(enc) : d;
    },
  };
}

/** Present only so the import doesn't fail. Nothing canonical may use it (rule #4). */
export function randomUUID() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export { BrowserBuffer as Buffer };
export default { createHash, randomUUID };
