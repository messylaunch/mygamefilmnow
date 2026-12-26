/* /api/auth — staff accounts.
   GET                         → { ready } (has the master account been created?)
   POST {action:'setup', code, name, email, password}   one time only: creates the Owner (master) account
   POST {action:'login', email, password}               → { token, user }
   POST {action:'me'}                                   → { user }
   POST {action:'password', current, password}          change my password
   POST {action:'list'}                     (accounts)  → { users }
   POST {action:'create', name, email, role, password}  (accounts; only the Owner can make Admins)
   POST {action:'update', id, role?, disabled?, password?}
   POST {action:'remove', id}
   GET ?health=1   (Owner / Admin)  → { health }  what is connected: yes / no only, never a value
   GET ?log=1&who=&area=&from=&to=&q=&limit=&offset=   (Owner / Admin: everyone · Support staff: their own)
                   → { rows, total, people, areas }  the staff activity log (db/audit.json, written by L.audit) */
const L = require('./_lib');
const D = require('./_db');
const DAY = 864e5;

/* what's connected. Says yes or no and nothing else: no values, no addresses, no lengths */
async function health(users) {
  const env = process.env, has = k => !!String(env[k] || '').trim(), any = re => Object.keys(env).some(k => re.test(k) && has(k));
  let database = 'off';
  if (D.configured()) database = await Promise.race([D.one('SELECT 1 AS ok').then(r => r && r.ok ? 'ok' : 'down', () => 'down'), new Promise(r => setTimeout(() => r('down'), 5000))]);
  const sec = String(env.AUTH_SECRET || '');
  return {
    database,                                                         // customer accounts, purchases, live chat
    storage: true,                                                    // staff accounts live here, so it works if you got this far
    signin: sec.length >= 16 && !/^(.)\1+$|dev-secret|change-?me|your-secret|example/i.test(sec), // long and not a stand-in
    setupCode: has('SETUP_CODE') && users.length > 0,                  // still set after the Owner exists: take it out
    followup: has('GHL_WEBHOOK_URL'),
    ai: has('ANTHROPIC_API_KEY'),
    payments: has('STRIPE_SECRET_KEY'),
    video: any(/^BUNNY_/),
    email: has('RESEND_API_KEY') || any(/^POSTMARK_/)
  };
}

/* failed sign-ins: one line per email every 15 minutes and 30 an hour in all, so a flood can't push real history out */
const tried = new Map();
async function failed(email) {
  try {
    const now = Date.now(), who = L.emailOk(email) ? email : '(not an email)';
    if (now - (tried.get(who) || 0) < 15 * 60e3) return; tried.set(who, now); if (tried.size > 500) tried.clear();
    const log = await L.readDoc('audit', []), mine = log.filter(r => r.action === 'signin-failed' && now - r.at < 36e5);
    if (mine.length >= 30 || mine.some(r => r.target === who && now - r.at < 15 * 60e3)) return;
    await L.audit({ name: 'Someone', role: '' }, 'accounts', 'signin-failed', who);
  } catch (e) {}
}

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    const users = await L.readDoc('users', []);
    const q = new URL(req.url, 'http://x').searchParams;
    if (req.method === 'GET' && (q.get('health') || q.get('log'))) {
      const me = await L.caller(req);
      if (!me) return L.send(res, 401, { error: 'Please sign in again.' });
      if (q.get('health')) {
        if (!L.can(me, 'accounts')) return L.send(res, 403, { error: 'Only an Owner or Admin can see what is connected.' });
        return L.send(res, 200, { health: await health(users) });
      }
      if (!L.can(me, 'cases')) return L.send(res, 403, { error: 'The activity log is for the Owner, Admins and Support staff.' });
      const all = await L.readDoc('audit', []), boss = L.can(me, 'accounts'), mine = boss ? all : all.filter(r => r.email === me.email);
      const who = L.clean(q.get('who'), 120).toLowerCase(), area = L.clean(q.get('area'), 20), from = +q.get('from') || 0, to = +q.get('to') || Infinity, term = L.clean(q.get('q'), 80).toLowerCase();
      const rows = mine.filter(r => (!who || r.email === who || r.who.toLowerCase() === who) && (!area || r.area === area) && r.at >= from && r.at <= to
        && (!term || (r.who + ' ' + r.email + ' ' + r.area + ' ' + r.action + ' ' + r.target + ' ' + JSON.stringify(r.detail || '')).toLowerCase().includes(term)));
      const off = Math.max(0, +q.get('offset') || 0), lim = Math.min(L.AUDIT_MAX, Math.max(1, +q.get('limit') || 100)), seen = {};
      mine.forEach(r => { const k = r.email || r.who; if (!seen[k]) seen[k] = { email: r.email, name: r.who }; });
      return L.send(res, 200, { rows: rows.slice(off, off + lim), total: rows.length, people: Object.values(seen).slice(0, 200), areas: [...new Set(mine.map(r => r.area))].sort(), everyone: boss });
    }
    if (req.method === 'GET') return L.send(res, 200, { ready: users.length > 0, roles: Object.fromEntries(Object.entries(L.ROLES).map(([k, v]) => [k, v.label])) });
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST' });
    const b = await L.body(req), a = b.action;

    if (a === 'setup') {
      if (users.length) return L.send(res, 409, { error: 'The master account already exists. Sign in instead.' });
      if (!process.env.SETUP_CODE || b.code !== process.env.SETUP_CODE) return L.send(res, 403, { error: 'That setup code is not right.' });
      const email = L.clean(b.email, 120).toLowerCase();
      if (!L.emailOk(email)) return L.send(res, 400, { error: 'Enter a real email.' });
      if (String(b.password || '').length < 10) return L.send(res, 400, { error: 'Use a password of at least 10 characters.' });
      const u = { id: L.id('U'), email, name: L.clean(b.name, 80) || 'Owner', role: 'owner', ...L.hashPw(b.password), createdAt: Date.now() };
      await L.writeDoc('users', [u]);
      await L.audit(u, 'accounts', 'owner-created', u.name);
      return L.send(res, 200, { token: L.sign({ uid: u.id, exp: Date.now() + 30 * DAY }), user: L.pub(u) });
    }

    if (a === 'login') {
      const email = L.clean(b.email, 120).toLowerCase();
      const u = users.find(x => x.email === email);
      if (!u || u.disabled || !L.checkPw(b.password || '', u)) {
        await Promise.all([new Promise(r => setTimeout(r, 600)), failed(email)]);
        return L.send(res, 401, { error: 'Email or password is not right.' });
      }
      u.lastLogin = Date.now(); await L.writeDoc('users', users);
      await L.audit(u, 'accounts', 'signed-in', u.name);
      return L.send(res, 200, { token: L.sign({ uid: u.id, exp: Date.now() + 30 * DAY }), user: L.pub(u) });
    }

    const me = await L.caller(req);
    if (!me) return L.send(res, 401, { error: 'Please sign in again.' });

    if (a === 'me') return L.send(res, 200, { user: L.pub(me) });

    if (a === 'password') {
      const u = users.find(x => x.id === me.id);
      if (!L.checkPw(b.current || '', u)) return L.send(res, 400, { error: 'Your current password is not right.' });
      if (String(b.password || '').length < 10) return L.send(res, 400, { error: 'Use at least 10 characters.' });
      Object.assign(u, L.hashPw(b.password)); await L.writeDoc('users', users);
      await L.audit(me, 'accounts', 'own-password-changed', me.name);
      return L.send(res, 200, { ok: true });
    }

    if (!L.can(me, 'accounts')) return L.send(res, 403, { error: 'Only an Owner or Admin can manage accounts.' });
    const canGive = role => role && L.ROLES[role] && role !== 'owner' && (role !== 'admin' || me.role === 'owner');

    if (a === 'list') return L.send(res, 200, { users: users.map(L.pub) });

    if (a === 'create') {
      const email = L.clean(b.email, 120).toLowerCase();
      if (!L.emailOk(email)) return L.send(res, 400, { error: 'Enter a real email.' });
      if (users.some(x => x.email === email)) return L.send(res, 409, { error: 'There is already an account with that email.' });
      if (!canGive(b.role)) return L.send(res, 403, { error: me.role === 'owner' ? 'Pick a role.' : 'Only the Owner can make Admins.' });
      if (String(b.password || '').length < 10) return L.send(res, 400, { error: 'Give them a starting password of at least 10 characters.' });
      const u = { id: L.id('U'), email, name: L.clean(b.name, 80) || email, role: b.role, ...L.hashPw(b.password), createdAt: Date.now(), createdBy: me.name };
      users.push(u); await L.writeDoc('users', users);
      await L.audit(me, 'accounts', 'staff-added', u.name, { email: u.email, as: L.ROLES[u.role].label });
      return L.send(res, 200, { user: L.pub(u) });
    }

    const t = users.find(x => x.id === b.id);
    if (!t) return L.send(res, 404, { error: 'No such account.' });
    if (t.role === 'owner' && me.role !== 'owner') return L.send(res, 403, { error: 'Only the Owner can change the Owner account.' });
    if (t.role === 'admin' && me.role !== 'owner') return L.send(res, 403, { error: 'Only the Owner can change Admins.' });
    if (t.id === me.id && a !== 'update') return L.send(res, 400, { error: 'You cannot remove yourself.' });

    if (a === 'update') {
      const did = [];
      if (b.role !== undefined && t.id !== me.id) { if (!canGive(b.role)) return L.send(res, 403, { error: 'You cannot give that role.' }); if (b.role !== t.role) did.push(['role-changed', { from: L.ROLES[t.role].label, to: L.ROLES[b.role].label }]); t.role = b.role; }
      if (b.disabled !== undefined && t.id !== me.id) { if (!!b.disabled !== !!t.disabled) did.push([b.disabled ? 'staff-switched-off' : 'staff-switched-on']); t.disabled = !!b.disabled; }
      if (b.password) { if (String(b.password).length < 10) return L.send(res, 400, { error: 'Use at least 10 characters.' }); Object.assign(t, L.hashPw(b.password)); did.push(['password-reset']); }
      await L.writeDoc('users', users);
      for (const d of did) await L.audit(me, 'accounts', d[0], t.name, Object.assign({ email: t.email }, d[1]));
      return L.send(res, 200, { user: L.pub(t) });
    }
    if (a === 'remove') {
      if (t.role === 'owner') return L.send(res, 400, { error: 'The Owner account cannot be removed.' });
      await L.writeDoc('users', users.filter(x => x.id !== t.id));
      await L.audit(me, 'accounts', 'staff-removed', t.name, { email: t.email, was: L.ROLES[t.role].label });
      return L.send(res, 200, { ok: true });
    }
    return L.send(res, 400, { error: 'Unknown action.' });
  } catch (e) {
    console.error(e);
    return L.send(res, 500, { error: 'Server error — try again.' });
  }
};
