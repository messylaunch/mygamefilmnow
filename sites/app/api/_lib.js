/* Shared helpers for the GameFilmNow API (files starting with _ are not endpoints).
   Storage: one private Vercel Blob store (env BLOB_READ_WRITE_TOKEN), JSON documents under db/.
   Sign-in: scrypt password hashes + HMAC-signed tokens (env AUTH_SECRET). */
const crypto = require('crypto');
const { put, get, del, list } = require('@vercel/blob');

const ORIGINS = [
  /^https:\/\/([a-z0-9-]+\.)?mygamefilmnow\.com$/,
  /^https:\/\/(mygamefilmnow|gamefilmnow-app|mygamefilmnow-team)(-[a-z0-9-]+)?\.vercel\.app$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
];

function cors(req, res) {
  const o = req.headers.origin;
  if (o && ORIGINS.some(r => r.test(o))) {
    res.setHeader('Access-Control-Allow-Origin', o);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-File-Name');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return true; }
  return false;
}

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (!res.getHeader('Cache-Control')) res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

async function body(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  const chunks = []; for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { return {}; }
}

async function rawBody(req, max) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new Error('too-big'); chunks.push(c); }
  return Buffer.concat(chunks);
}

/* ---- JSON documents in the blob store ---- */
async function readDoc(name, dflt) {
  try {
    const r = await get('db/' + name + '.json', { access: 'private', useCache: false });
    if (!r || r.statusCode !== 200) return dflt;
    const txt = await new Response(r.stream).text();
    return JSON.parse(txt);
  } catch (e) {
    if (e && /not.?found/i.test(e.name + e.message)) return dflt;
    throw e;
  }
}
async function writeDoc(name, data) {
  await put('db/' + name + '.json', JSON.stringify(data), {
    access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60
  });
}

/* ---- passwords + tokens ---- */
function hashPw(pw, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  return { salt, hash };
}
function checkPw(pw, u) {
  const h = crypto.scryptSync(String(pw), u.salt, 64);
  const want = Buffer.from(u.hash, 'hex');
  return h.length === want.length && crypto.timingSafeEqual(h, want);
}
const b64 = s => Buffer.from(s).toString('base64url');
function sign(payload) {
  const p = b64(JSON.stringify(payload));
  const s = crypto.createHmac('sha256', process.env.AUTH_SECRET || 'dev').update(p).digest('base64url');
  return p + '.' + s;
}
function verify(tok) {
  if (!tok || tok.indexOf('.') < 0) return null;
  const [p, s] = tok.split('.');
  const want = crypto.createHmac('sha256', process.env.AUTH_SECRET || 'dev').update(p).digest('base64url');
  if (s.length !== want.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(want))) return null;
  try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o.exp > Date.now() ? o : null; } catch (e) { return null; }
}

/* roles, most powerful first */
const ROLES = {
  owner:    { label: 'Owner (master)', rank: 4, can: ['accounts', 'admins', 'content', 'cases', 'leads', 'music', 'film', 'live'] },
  admin:    { label: 'Admin',          rank: 3, can: ['accounts', 'content', 'cases', 'leads', 'music', 'film', 'live'] },
  staff:    { label: 'Support staff',  rank: 2, can: ['cases', 'leads'] },
  uploader: { label: 'Film uploader / camera', rank: 1, can: ['film', 'live'] }
};
const can = (u, what) => !!(u && ROLES[u.role] && ROLES[u.role].can.includes(what));
const pub = u => ({ id: u.id, email: u.email, name: u.name, role: u.role, roleLabel: (ROLES[u.role] || {}).label, can: (ROLES[u.role] || {}).can || [], createdAt: u.createdAt, createdBy: u.createdBy || null, disabled: !!u.disabled, lastLogin: u.lastLogin || null });

/* who is calling? (Authorization: Bearer <token>) — reloads the account so role changes and disables apply at once */
async function caller(req) {
  const h = req.headers.authorization || '';
  const t = verify(h.replace(/^Bearer\s+/i, ''));
  if (!t) return null;
  const users = await module.exports.readDoc('users', []);
  const u = users.find(x => x.id === t.uid);
  return u && !u.disabled ? u : null;
}

const id = (p) => p + Date.now().toString(36).toUpperCase().slice(-5) + crypto.randomBytes(2).toString('hex').toUpperCase();
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 200);
const cleanText = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n || 4000);
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

/* optional: forward new cases / leads / film updates to GoHighLevel (or any webhook) — set GHL_WEBHOOK_URL on Vercel.
   Says what happened ('sent' | 'failed' | 'off') so staff can see whether it really went. */
async function forward(kind, data) {
  const url = process.env.GHL_WEBHOOK_URL;
  if (!url) return 'off';
  try { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, ...data }), signal: AbortSignal.timeout(8000) }); return r.ok ? 'sent' : 'failed'; } catch (e) { return 'failed'; }
}

/* ---- the staff activity log (Staff Desk → Audit): who did what, newest first, one JSON document (db/audit.json).
   audit(user, area, action, target, detail) — user is a staff account, or { name, email, role } for crew and team people.
   Passwords, tokens, codes and keys are never kept; long text is cut short. It never throws: a log that can't be
   written must not break the thing that was being done. ---- */
const AUDIT_MAX = 3000, HUSH = /pass|pw$|token|secret|code|key|hash|salt/i;
const hush = s => String(s).replace(/\b(pass(?:word|code)?|pw|token|secret|api[ _-]?key|key|code)(\s*[:=]\s*)\S+/gi, '$1$2···').replace(/\b(pass(?:word|code)?|token|secret)( is )\S+/gi, '$1$2···'); // a secret typed into a note never lands in the log
async function audit(user, area, action, target, detail) {
  try {
    const u = user || {}; let d;
    if (detail && typeof detail === 'object') {
      d = {}; Object.keys(detail).slice(0, 10).forEach(k => { const v = detail[k]; if (HUSH.test(k) || v == null || v === '' || v === false) return; d[clean(k, 24)] = hush(clean(typeof v === 'object' ? JSON.stringify(v) : v, 140)); });
      if (!Object.keys(d).length) d = undefined;
    } else if (detail != null && detail !== '') d = { note: hush(clean(detail, 140)) };
    const row = { id: id('A'), at: Date.now(), who: clean(u.name || u.email || 'Someone', 80), email: clean(u.email, 120).toLowerCase(), role: clean(u.role || u.kind || '', 20), area: clean(area, 20), action: clean(action, 40), target: hush(clean(target, 120)), detail: d };
    const log = await module.exports.readDoc('audit', []);
    log.unshift(row);
    await module.exports.writeDoc('audit', log.slice(0, AUDIT_MAX));
  } catch (e) { console.error('audit log:', e && e.message); }
}

module.exports = { cors, send, body, rawBody, readDoc, writeDoc, hashPw, checkPw, sign, verify, ROLES, can, pub, caller, id, clean, cleanText, emailOk, forward, audit, AUDIT_MAX, put, get, del, list };
