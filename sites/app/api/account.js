/* /api/account — customer accounts (fans, families, coaches, scouts). Staff accounts stay in /api/auth.
   GET                                                   → { ready } (is the customer database connected?)
   POST {action:'signup', name, email, phone, password, adult, device}   → { token, user }
   POST {action:'signin', email, password, device, replace?}             → { token, user }
        device limit reached → 409 { full:true, limit, devices } — send again with replace:<device id>
   POST {action:'me', device}                    (signed in) → { user }
   POST {action:'update', name?, phone?, follows?}           → { user }   (role, purchases and passes can't be set here)
   POST {action:'password', current, password}               → { ok }
   POST {action:'device_remove', id}                         → { user }
   POST {action:'signout'}                                   → { ok }
   POST {action:'handoff'}                                   → { code }   one-time, 60 s: carries the sign-in to app./team./start.
   POST {action:'exchange', code}                            → { token, user }
   POST {action:'consent', slug, privacy, birthYear, name, signedName, terms}  parent signs → player active (needs the Player Pass)
   POST {action:'league_report'}       (league director / admin) → sales, families, purchases + changes for their teams
   Staff Desk (staff sign-in): staff_audit {q?} → { entries, purchases } · staff_find {q} · staff_set {id, password?, role?, coachOf?, title?, disabled?, signOutAll?}
                               · staff_grant {id, key, note?, remove?}   (Owner/Admin; finding needs Support staff or up)
   device = { id, name, icon } from the browser. */
const crypto = require('crypto');
const L = require('./_lib');
const D = require('./_db');

const DAY = 864e5, SESSION_DAYS = 60;
const TERMS = '2026-12'; // keep in step with consent.html + the sign-up box
const STATUS = { consent_pending: 'consent-pending', active: 'active', paused: 'paused' };

const cleanId = s => String(s || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
function cleanDevice(d) {
  d = d || {};
  return { id: cleanId(d.id) || 'd' + crypto.randomBytes(4).toString('hex'), name: L.clean(d.name, 60) || 'Device', icon: L.clean(d.icon, 4) || '💻' };
}
const limitFor = a => a.role === 'admin' ? 10 : 3; // everyone: 3 devices signed in, 1 live stream at a time (api/live.js)

async function userOf(a) {
  const [follows, owned, players, devices] = await Promise.all([
    D.q(`SELECT target FROM follows WHERE account_id=$1 ORDER BY created_at`, [a.id]),
    D.q(`SELECT DISTINCT product_key FROM purchases WHERE account_id=$1 AND refunded_at IS NULL`, [a.id]),
    D.q(`SELECT slug, team_id, status, via, pass_key, privacy, display_name FROM players WHERE parent_account_id=$1 ORDER BY created_at`, [a.id]),
    D.q(`SELECT id, name, icon, last_seen_at FROM devices WHERE account_id=$1 AND removed_at IS NULL ORDER BY created_at`, [a.id])
  ]);
  return {
    id: a.id, name: a.name, email: a.email, phone: a.phone, role: a.role, title: a.title || undefined,
    coachOf: a.coach_of || [], since: a.created_at,
    follows: follows.map(r => r.target), owned: owned.map(r => r.product_key),
    players: players.map(p => ({ slug: p.slug, name: p.display_name || undefined, team: p.team_id, status: STATUS[p.status] || p.status, via: p.via, key: p.pass_key, privacy: p.privacy })),
    devices: devices.map(d => ({ id: d.id, name: d.name, icon: d.icon, at: +new Date(d.last_seen_at) })),
    deviceLimit: limitFor(a), server: true
  };
}

async function newSession(a, dev) {
  const sid = 'S' + crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + SESSION_DAYS * DAY;
  await D.q(`INSERT INTO sessions(id, account_id, device_id, expires_at) VALUES($1,$2,$3,$4)`, [sid, a.id, dev.id, new Date(exp)]);
  return L.sign({ sid, k: 'c', exp });
}

/* put this device on the account, within the limit. Returns null when it fits, or the 409 answer. */
async function admitDevice(a, dev, replace) {
  const on = await D.one(`SELECT id FROM devices WHERE account_id=$1 AND id=$2 AND removed_at IS NULL`, [a.id, dev.id]);
  if (on) { await D.q(`UPDATE devices SET last_seen_at=now(), name=$3, icon=$4 WHERE account_id=$1 AND id=$2`, [a.id, dev.id, dev.name, dev.icon]); return null; }
  const list = await D.q(`SELECT id, name, icon, last_seen_at FROM devices WHERE account_id=$1 AND removed_at IS NULL ORDER BY last_seen_at`, [a.id]);
  const lim = limitFor(a);
  if (list.length >= lim) {
    const r = replace && list.find(d => d.id === cleanId(replace));
    if (!r) return { full: true, limit: lim, devices: list.map(d => ({ id: d.id, name: d.name, icon: d.icon, at: +new Date(d.last_seen_at) })),
      error: `This account is already on ${lim} devices. Pick one to sign out.` };
    await removeDevice(a.id, r.id);
  }
  await D.q(`INSERT INTO devices(id, account_id, name, icon) VALUES($1,$2,$3,$4)
             ON CONFLICT (account_id, id) DO UPDATE SET removed_at=NULL, last_seen_at=now(), name=EXCLUDED.name, icon=EXCLUDED.icon`, [dev.id, a.id, dev.name, dev.icon]);
  return null;
}
async function removeDevice(accountId, devId) {
  await D.q(`UPDATE devices SET removed_at=now() WHERE account_id=$1 AND id=$2`, [accountId, devId]);
  await D.q(`UPDATE sessions SET revoked_at=now() WHERE account_id=$1 AND device_id=$2 AND revoked_at IS NULL`, [accountId, devId]);
}

/* who is calling? → { a: account row, s: session row } or null */
async function customer(req) {
  const t = L.verify((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  if (!t || t.k !== 'c' || !t.sid) return null;
  const s = await D.one(`SELECT * FROM sessions WHERE id=$1 AND revoked_at IS NULL AND expires_at > now()`, [t.sid]);
  if (!s) return null;
  const a = await D.one(`SELECT * FROM accounts WHERE id=$1 AND disabled_at IS NULL`, [s.account_id]);
  if (!a) return null;
  const dev = await D.one(`SELECT id FROM devices WHERE account_id=$1 AND id=$2 AND removed_at IS NULL`, [a.id, s.device_id]);
  if (!dev) return null; // the device was signed out from another device
  return { a, s };
}

async function tooManyTries(email) {
  const r = await D.one(`SELECT count(*)::int AS n FROM audit_log WHERE action='signin-fail' AND target=$1 AND at > now() - interval '15 minutes'`, [email]);
  return r && r.n >= 8;
}

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  if (req.method === 'GET') return L.send(res, 200, { ready: D.configured() });
  if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST' });
  if (!D.configured()) return L.send(res, 503, { error: 'Accounts are not switched on yet.', notReady: true });
  try {
    const b = await L.body(req), act = b.action;

    if (act === 'signup') {
      const email = L.clean(b.email, 120).toLowerCase(), name = L.clean(b.name, 80), phone = L.clean(b.phone, 30);
      if (!name) return L.send(res, 400, { error: 'Enter your name.' });
      if (!L.emailOk(email)) return L.send(res, 400, { error: 'Enter a real email.' });
      if (String(b.password || '').length < 8) return L.send(res, 400, { error: 'Use a password of at least 8 characters.' });
      if (!b.adult) return L.send(res, 400, { error: 'Accounts are for adults — players join through a parent.' });
      if (await D.one(`SELECT id FROM accounts WHERE email=$1`, [email])) return L.send(res, 409, { error: 'There is already an account with that email — sign in instead.', exists: true });
      const pw = L.hashPw(b.password), id = L.id('C');
      const a = await D.one(`INSERT INTO accounts(id, email, name, phone, pw_hash, pw_salt, last_login_at, terms_version, terms_at) VALUES($1,$2,$3,$4,$5,$6,now(),$7,now()) RETURNING *`, [id, email, name, phone, pw.hash, pw.salt, TERMS]);
      const dev = cleanDevice(b.device);
      await admitDevice(a, dev);
      await D.q(`INSERT INTO audit_log(who, action, target) VALUES($1,'signup',$2)`, [a.id, email]);
      L.forward('signup', { name, email, phone, source: 'store-signup' });
      return L.send(res, 200, { token: await newSession(a, dev), user: await userOf(a) });
    }

    if (act === 'signin') {
      const email = L.clean(b.email, 120).toLowerCase();
      if (await tooManyTries(email)) return L.send(res, 429, { error: 'Too many tries. Wait 15 minutes, or ask us for help.' });
      const a = await D.one(`SELECT * FROM accounts WHERE email=$1`, [email]);
      const ok = a && !a.disabled_at && a.pw_kind === 'scrypt' && L.checkPw(b.password || '', { salt: a.pw_salt, hash: a.pw_hash });
      if (!ok) {
        await D.q(`INSERT INTO audit_log(action, target) VALUES('signin-fail',$1)`, [email]);
        await new Promise(r => setTimeout(r, 600));
        if (a && a.pw_kind !== 'scrypt') return L.send(res, 401, { error: 'Welcome back! Your account moved from our old site — tap "Forgot password?" and we\'ll help you set a new one.', moved: true });
        return L.send(res, 401, { error: 'Email or password is not right.' });
      }
      const dev = cleanDevice(b.device);
      const full = await admitDevice(a, dev, b.replace);
      if (full) return L.send(res, 409, full);
      await D.q(`UPDATE accounts SET last_login_at=now() WHERE id=$1`, [a.id]);
      return L.send(res, 200, { token: await newSession(a, dev), user: await userOf(a) });
    }

    if (act === 'exchange') {
      const t = L.verify(String(b.code || ''));
      if (!t || t.k !== 'h') return L.send(res, 401, { error: 'That sign-in link has expired — sign in again.' });
      const h = await D.one(`UPDATE handoffs SET used_at=now() WHERE id=$1 AND used_at IS NULL AND expires_at > now() RETURNING session_id`, [t.hid]);
      if (!h) return L.send(res, 401, { error: 'That sign-in link was already used — sign in again.' });
      const s = await D.one(`SELECT * FROM sessions WHERE id=$1 AND revoked_at IS NULL AND expires_at > now()`, [h.session_id]);
      const a = s && await D.one(`SELECT * FROM accounts WHERE id=$1 AND disabled_at IS NULL`, [s.account_id]);
      if (!a) return L.send(res, 401, { error: 'Please sign in again.' });
      // same browser, same device — the device id travels with the code
      return L.send(res, 200, { token: await newSession(a, { id: s.device_id }), user: await userOf(a), device: s.device_id });
    }

    /* ---- Staff Desk → Customers (staff sign-in, not a customer one) ---- */
    if (/^staff_/.test(act)) {
      const st = await L.caller(req);
      if (!st || !(L.can(st, 'cases') || L.can(st, 'accounts'))) return L.send(res, 401, { error: 'Staff sign-in needed.' });
      const row = async id => {
        const a = await D.one(`SELECT * FROM accounts WHERE id=$1`, [id]); if (!a) return null;
        const u = await userOf(a);
        return Object.assign(u, { disabled: !!a.disabled_at, lastLogin: a.last_login_at, oldSite: a.pw_kind !== 'scrypt', title: a.title });
      };
      if (act === 'staff_audit') { // who bought what, who changed what
        const term = L.clean(b.q, 80).toLowerCase();
        const like = '%' + term.replace(/[%_]/g, '') + '%';
        const entries = await D.q(`SELECT l.at, l.who, l.action, l.target, l.detail, wa.name AS who_name, wa.email AS who_email, ta.name AS target_name
            FROM audit_log l LEFT JOIN accounts wa ON wa.id = l.who LEFT JOIN accounts ta ON ta.id = l.target
            WHERE l.action <> 'signin-fail' AND ($1 = '' OR lower(coalesce(l.who,'')) LIKE $2 OR lower(coalesce(l.target,'')) LIKE $2 OR lower(l.action) LIKE $2
              OR lower(coalesce(wa.email,'')) LIKE $2 OR lower(coalesce(wa.name,'')) LIKE $2 OR lower(coalesce(ta.name,'')) LIKE $2)
            ORDER BY l.at DESC LIMIT 200`, [term, like]);
        const purchases = await D.q(`SELECT p.created_at AS at, p.product_key, p.amount_cents, p.source, p.created_by, p.refunded_at, a.name, a.email
            FROM purchases p JOIN accounts a ON a.id = p.account_id
            WHERE $1 = '' OR lower(a.email) LIKE $2 OR lower(a.name) LIKE $2 OR lower(p.product_key) LIKE $2 ORDER BY p.created_at DESC LIMIT 100`, [term, like]);
        return L.send(res, 200, { entries, purchases });
      }
      if (act === 'staff_find') {
        const term = '%' + L.clean(b.q, 80).toLowerCase().replace(/[%_]/g, '') + '%';
        const rows = await D.q(`SELECT id FROM accounts WHERE lower(email) LIKE $1 OR lower(name) LIKE $1 OR phone LIKE $1 ORDER BY created_at DESC LIMIT 25`, [term]);
        const total = await D.one(`SELECT count(*)::int AS n FROM accounts`);
        return L.send(res, 200, { total: total.n, accounts: await Promise.all(rows.map(r => row(r.id))) });
      }
      if (!L.can(st, 'accounts')) return L.send(res, 403, { error: 'Only an Owner or Admin can change customer accounts.' });
      const a = await D.one(`SELECT * FROM accounts WHERE id=$1`, [L.clean(b.id, 40)]);
      if (!a) return L.send(res, 404, { error: 'No such account.' });
      const log = (what, detail) => D.q(`INSERT INTO audit_log(who, action, target, detail) VALUES($1,$2,$3,$4)`, ['staff:' + st.name, what, a.id, detail || null]);
      if (act === 'staff_set') {
        if (b.email !== undefined) { // a mistyped email: it's also how they sign in
          const to = L.clean(b.email, 120).toLowerCase();
          if (!L.emailOk(to)) return L.send(res, 400, { error: 'That email doesn\'t look right.' });
          if (to !== a.email) {
            if (a.role === 'admin' && st.role !== 'owner') return L.send(res, 403, { error: 'Only the Owner can change an Admin\'s email.' });
            if (await D.one(`SELECT id FROM accounts WHERE email=$1`, [to])) return L.send(res, 409, { error: 'Another account already uses that email.' });
            await D.q(`UPDATE accounts SET email=$2, email_verified_at=NULL WHERE id=$1`, [a.id, to]);
            await log('email-changed', { from: a.email, to });
          }
        }
        if (b.name !== undefined || b.phone !== undefined) {
          const name = b.name !== undefined ? L.clean(b.name, 80) : a.name, phone = b.phone !== undefined ? L.clean(b.phone, 30) : a.phone;
          if (!name) return L.send(res, 400, { error: 'Enter a name.' });
          if (name !== a.name || phone !== a.phone) { await D.q(`UPDATE accounts SET name=$2, phone=$3 WHERE id=$1`, [a.id, name, phone]); await log('profile-updated', { name: name !== a.name, phone: phone !== a.phone }); }
        }
        if (b.player && b.player.slug) {
          const nm = L.clean(b.player.name, 60); if (!nm) return L.send(res, 400, { error: 'Enter the player\'s name.' });
          await D.q(`UPDATE players SET display_name=$3 WHERE parent_account_id=$1 AND slug=$2`, [a.id, L.clean(b.player.slug, 80), nm]); await log('player-renamed', { slug: L.clean(b.player.slug, 80) });
        }
        if (b.password !== undefined) {
          if (String(b.password).length < 8) return L.send(res, 400, { error: 'Use a temporary password of at least 8 characters.' });
          const pw = L.hashPw(b.password);
          await D.q(`UPDATE accounts SET pw_hash=$2, pw_salt=$3, pw_kind='scrypt' WHERE id=$1`, [a.id, pw.hash, pw.salt]);
          await log('password-set');
        }
        if (b.role !== undefined) {
          if (!['fan', 'player', 'coach', 'scout', 'league', 'admin'].includes(b.role)) return L.send(res, 400, { error: 'Pick a role.' });
          if (b.role === 'admin' && st.role !== 'owner') return L.send(res, 403, { error: 'Only the Owner can make a customer an Admin.' });
          const coachOf = Array.isArray(b.coachOf) ? b.coachOf.map(t => L.clean(t, 40).replace(/[^a-z0-9_-]/gi, '')).filter(Boolean).slice(0, 20) : a.coach_of;
          await D.q(`UPDATE accounts SET role=$2, coach_of=$3, title=$4 WHERE id=$1`, [a.id, b.role, coachOf, L.clean(b.title !== undefined ? b.title : a.title, 80)]);
          await log('role-set', { role: b.role, coachOf });
        }
        if (b.disabled !== undefined) {
          await D.q(`UPDATE accounts SET disabled_at=$2 WHERE id=$1`, [a.id, b.disabled ? new Date() : null]);
          if (b.disabled) await D.q(`UPDATE sessions SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL`, [a.id]);
          await log(b.disabled ? 'disabled' : 'enabled');
        }
        if (b.signOutAll) {
          await D.q(`UPDATE devices SET removed_at=now() WHERE account_id=$1 AND removed_at IS NULL`, [a.id]);
          await D.q(`UPDATE sessions SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL`, [a.id]);
          await log('signed-out-all');
        }
        return L.send(res, 200, { account: await row(a.id) });
      }
      if (act === 'staff_grant') { // comp a game or pass (or take one back) — real sales come from Stripe
        const key = L.clean(b.key, 80).replace(/[^a-z0-9_-]/gi, '');
        if (!key) return L.send(res, 400, { error: 'Which item? e.g. rec_g2 or pass_eagles12u' });
        if (b.remove) { await D.q(`UPDATE purchases SET refunded_at=now() WHERE account_id=$1 AND product_key=$2 AND refunded_at IS NULL`, [a.id, key]); await log('grant-removed', { key }); }
        else { await D.q(`INSERT INTO purchases(id, account_id, product_key, source, note, created_by) VALUES($1,$2,$3,'staff_grant',$4,$5)`, [L.id('G'), a.id, key, L.clean(b.note, 200), st.name]); await log('granted', { key, team: (key.match(/^(?:pass|playerpass)_([a-z0-9-]+)/i) || [])[1] || null }); }
        return L.send(res, 200, { account: await row(a.id) });
      }
      return L.send(res, 400, { error: 'Unknown action.' });
    }

    const me = await customer(req);
    if (!me) return L.send(res, 401, { error: 'Please sign in again.', signedOut: true });
    const a = me.a;

    if (act === 'me') {
      await D.q(`UPDATE devices SET last_seen_at=now() WHERE account_id=$1 AND id=$2`, [a.id, me.s.device_id]);
      return L.send(res, 200, { user: await userOf(a) });
    }

    if (act === 'update') {
      const name = b.name !== undefined ? L.clean(b.name, 80) : a.name, phone = b.phone !== undefined ? L.clean(b.phone, 30) : a.phone;
      if (!name) return L.send(res, 400, { error: 'Your name can\'t be empty.' });
      await D.q(`UPDATE accounts SET name=$2, phone=$3 WHERE id=$1`, [a.id, name, phone]);
      if (name !== a.name || phone !== a.phone) await D.q(`INSERT INTO audit_log(who, action, target, detail) VALUES($1,'profile-updated',$1,$2)`, [a.id, { name: name !== a.name, phone: phone !== a.phone }]);
      if (Array.isArray(b.follows)) {
        const want = Array.from(new Set(b.follows.map(f => L.clean(f, 80).replace(/[^a-z0-9:_-]/gi, '')).filter(Boolean))).slice(0, 500);
        await D.q(`DELETE FROM follows WHERE account_id=$1 AND NOT (target = ANY($2::text[]))`, [a.id, want]);
        if (want.length) await D.q(`INSERT INTO follows(account_id, target) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING`, [a.id, want]);
      }
      return L.send(res, 200, { user: await userOf(await D.one(`SELECT * FROM accounts WHERE id=$1`, [a.id])) });
    }

    if (act === 'password') {
      if (!L.checkPw(b.current || '', { salt: a.pw_salt, hash: a.pw_hash })) return L.send(res, 400, { error: 'Your current password is not right.' });
      if (String(b.password || '').length < 8) return L.send(res, 400, { error: 'Use at least 8 characters.' });
      const pw = L.hashPw(b.password);
      await D.q(`UPDATE accounts SET pw_hash=$2, pw_salt=$3, pw_kind='scrypt' WHERE id=$1`, [a.id, pw.hash, pw.salt]);
      // sign out every other device's session
      await D.q(`UPDATE sessions SET revoked_at=now() WHERE account_id=$1 AND id<>$2 AND revoked_at IS NULL`, [a.id, me.s.id]);
      return L.send(res, 200, { ok: true });
    }

    if (act === 'device_remove') {
      await removeDevice(a.id, cleanId(b.id));
      return L.send(res, 200, { user: await userOf(a) });
    }

    if (act === 'signout') {
      await D.q(`UPDATE sessions SET revoked_at=now() WHERE id=$1`, [me.s.id]);
      return L.send(res, 200, { ok: true });
    }

    if (act === 'consent') {
      const slug = cleanId(b.slug), privacy = ['public', 'family', 'friends'].includes(b.privacy) ? b.privacy : 'family';
      const y = +b.birthYear, now = new Date().getFullYear();
      if (!slug || !(y > now - 20 && y < now - 3)) return L.send(res, 400, { error: 'Pick the birth year.' });
      if (L.clean(b.signedName, 80).toLowerCase() !== a.name.toLowerCase() && L.clean(b.signedName, 80).length < 3) return L.send(res, 400, { error: 'Type your full name to sign.' });
      if (b.terms !== TERMS) return L.send(res, 409, { error: 'Our Terms just changed — reload the page and sign again.' });
      const team = L.clean(b.team, 40).replace(/[^a-z0-9_-]/gi, '');
      const paid = await D.one(`SELECT 1 FROM purchases WHERE account_id=$1 AND refunded_at IS NULL AND product_key LIKE $2 LIMIT 1`, [a.id, 'playerpass\\_%\\_' + slug]);
      const row = await D.one(`SELECT * FROM players WHERE slug=$1`, [slug]);
      if (row && row.parent_account_id !== a.id) return L.send(res, 403, { error: 'This player is linked to another parent account. Ask us for help.' });
      if (!row && !paid) return L.send(res, 403, { error: 'Get the Player Pass first — this form comes right after checkout.' });
      const under13 = now - y < 13;
      if (row) await D.q(`UPDATE players SET status='active', privacy=$2, display_name=$3, birth_year=$4 WHERE slug=$1`, [slug, privacy, L.clean(b.name, 60), y]);
      else await D.q(`INSERT INTO players(id, slug, team_id, parent_account_id, status, via, pass_key, privacy, display_name, birth_year) VALUES($1,$2,$3,$4,'active','Player Pass','',$5,$6,$7)`, [L.id('P'), slug, team, a.id, privacy, L.clean(b.name, 60), y]);
      await D.q(`INSERT INTO consents(player_slug, parent_account_id, terms_version, privacy, under13, signed_name, ip, user_agent) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [slug, a.id, TERMS, privacy, under13, L.clean(b.signedName, 80), String(req.headers['x-forwarded-for'] || '').split(',')[0].trim().slice(0, 60), L.clean(req.headers['user-agent'], 200)]);
      await D.q(`UPDATE accounts SET role = CASE WHEN role='fan' THEN 'player' ELSE role END, terms_version=$2, terms_at=now() WHERE id=$1`, [a.id, TERMS]);
      await D.q(`INSERT INTO audit_log(who, action, target, detail) VALUES($1,'consent-signed',$2,$3)`, [a.id, slug, { privacy, under13, terms: TERMS }]);
      return L.send(res, 200, { ok: true, user: await userOf(await D.one(`SELECT * FROM accounts WHERE id=$1`, [a.id])) });
    }

    if (act === 'league_report') {
      if (!(a.role === 'league' || a.role === 'admin')) return L.send(res, 403, { error: 'This is for league directors.' });
      const teams = (a.coach_of || []).filter(Boolean);
      const games = (Array.isArray(b.games) ? b.games : []).map(g => cleanId(g)).filter(Boolean).slice(0, 300);
      if (!teams.length) return L.send(res, 200, { teams: [], purchases: [], changes: [] });
      /* team products: passes and Player Passes name the team. Game tickets are counted, never named. */
      const named = await D.q(`SELECT p.created_at AS at, p.product_key, p.amount_cents, p.source, p.refunded_at, a.name
          FROM purchases p JOIN accounts a ON a.id = p.account_id
          WHERE p.product_key = ANY(SELECT 'pass_' || unnest($1::text[])) OR p.product_key LIKE ANY(SELECT 'playerpass\\_' || unnest($1::text[]) || '\\_%')
             OR p.product_key LIKE ANY(SELECT 'tpass\\_%\\_' || unnest($1::text[]))
          ORDER BY p.created_at DESC LIMIT 300`, [teams]);
      const tickets = games.length ? await D.q(`SELECT product_key, count(*)::int AS n, sum(amount_cents)::int AS cents FROM purchases
          WHERE refunded_at IS NULL AND product_key = ANY(SELECT k || g FROM unnest(ARRAY['stream_','rec_','bundle_']) k, unnest($1::text[]) g) GROUP BY product_key`, [games]) : [];
      const changes = await D.q(`SELECT l.at, l.who, l.action, l.target, l.detail, wa.name AS who_name FROM audit_log l LEFT JOIN accounts wa ON wa.id = l.who
          WHERE l.target = ANY($1::text[]) OR l.target = ANY($2::text[]) OR (l.detail->>'team') = ANY($1::text[]) ORDER BY l.at DESC LIMIT 200`, [teams, games]);
      const first = n => { const p = String(n || '').trim().split(/\s+/); return p[0] + (p[1] ? ' ' + p[1][0] + '.' : ''); };
      return L.send(res, 200, { teams, purchases: named.map(r => Object.assign(r, { name: first(r.name) })), tickets,
        changes: changes.map(r => Object.assign(r, { who_name: r.who && r.who.startsWith('staff:') ? 'GameFilmNow staff' : first(r.who_name) || 'system', who: undefined })) });
    }

    if (act === 'handoff') {
      const hid = 'H' + crypto.randomBytes(12).toString('hex');
      await D.q(`INSERT INTO handoffs(id, session_id, expires_at) VALUES($1,$2, now() + interval '60 seconds')`, [hid, me.s.id]);
      return L.send(res, 200, { code: L.sign({ hid, k: 'h', exp: Date.now() + 60e3 }) });
    }

    return L.send(res, 400, { error: 'Unknown action.' });
  } catch (e) {
    console.error(e);
    return L.send(res, 500, { error: 'Server error — try again.' });
  }
};
module.exports.userOf = userOf; // api/film.js: which teams and passes they have
module.exports.customer = customer; // used by api/live.js
