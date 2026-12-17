/* /api/auth — staff accounts.
   GET                         → { ready } (has the master account been created?)
   POST {action:'setup', code, name, email, password}   one time only: creates the Owner (master) account
   POST {action:'login', email, password}               → { token, user }
   POST {action:'me'}                                   → { user }
   POST {action:'password', current, password}          change my password
   POST {action:'list'}                     (accounts)  → { users }
   POST {action:'create', name, email, role, password}  (accounts; only the Owner can make Admins)
   POST {action:'update', id, role?, disabled?, password?}
   POST {action:'remove', id} */
const L = require('./_lib');
const DAY = 864e5;

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    const users = await L.readDoc('users', []);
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
      return L.send(res, 200, { token: L.sign({ uid: u.id, exp: Date.now() + 30 * DAY }), user: L.pub(u) });
    }

    if (a === 'login') {
      const email = L.clean(b.email, 120).toLowerCase();
      const u = users.find(x => x.email === email);
      if (!u || u.disabled || !L.checkPw(b.password || '', u)) {
        await new Promise(r => setTimeout(r, 600));
        return L.send(res, 401, { error: 'Email or password is not right.' });
      }
      u.lastLogin = Date.now(); await L.writeDoc('users', users);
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
      return L.send(res, 200, { user: L.pub(u) });
    }

    const t = users.find(x => x.id === b.id);
    if (!t) return L.send(res, 404, { error: 'No such account.' });
    if (t.role === 'owner' && me.role !== 'owner') return L.send(res, 403, { error: 'Only the Owner can change the Owner account.' });
    if (t.role === 'admin' && me.role !== 'owner') return L.send(res, 403, { error: 'Only the Owner can change Admins.' });
    if (t.id === me.id && a !== 'update') return L.send(res, 400, { error: 'You cannot remove yourself.' });

    if (a === 'update') {
      if (b.role !== undefined && t.id !== me.id) { if (!canGive(b.role)) return L.send(res, 403, { error: 'You cannot give that role.' }); t.role = b.role; }
      if (b.disabled !== undefined && t.id !== me.id) t.disabled = !!b.disabled;
      if (b.password) { if (String(b.password).length < 10) return L.send(res, 400, { error: 'Use at least 10 characters.' }); Object.assign(t, L.hashPw(b.password)); }
      await L.writeDoc('users', users);
      return L.send(res, 200, { user: L.pub(t) });
    }
    if (a === 'remove') {
      if (t.role === 'owner') return L.send(res, 400, { error: 'The Owner account cannot be removed.' });
      await L.writeDoc('users', users.filter(x => x.id !== t.id));
      return L.send(res, 200, { ok: true });
    }
    return L.send(res, 400, { error: 'Unknown action.' });
  } catch (e) {
    console.error(e);
    return L.send(res, 500, { error: 'Server error — try again.' });
  }
};
