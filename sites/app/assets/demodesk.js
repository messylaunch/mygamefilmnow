/* ============================================================
   GameFilmNow — sandbox for the Staff Desk (demo mode only).
   With demo mode on and nobody signed in as staff, staff.js sends its calls
   here instead of the server, so anyone can click through requests, customer
   fixes and accounts. Everything is made up and stays in this browser.
   ============================================================ */
(function () {
  'use strict';
  const KEY = 'gfn_demo_desk', VER = 4, H = 36e5, now = Date.now(), wait = v => new Promise(r => setTimeout(() => r(JSON.parse(JSON.stringify(v))), 120));
  const bad = (m, s) => Promise.reject(Object.assign(new Error(m), { status: s || 400 })), clean = (s, n) => String(s == null ? '' : s).trim().slice(0, n || 200);
  const user = { id: 'demo', email: 'jess@demo.gfn', name: 'Jess (demo)', role: 'admin', roleLabel: 'Admin, demo', can: ['cases', 'accounts', 'film'] };
  const sat = n => { const d = new Date(); d.setDate(d.getDate() + (6 - d.getDay() + 7) % 7 + 7 * n); return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', ''); };
  const kase = (n, h, o) => Object.assign({ id: 'C-' + n, createdAt: now - h * H, status: 'new', name: '', email: '', phone: '', who: '', page: '', topic: '', kind: 'help', message: '', transcript: [], assignee: '', notes: [], ghl: 'sent' }, o);
  const cust = (id, name, email, phone, role, o) => Object.assign({ id, name, email, phone, role, coachOf: [], disabled: false, oldSite: false, title: '', since: new Date(now - 60 * 24 * H).toISOString(), lastLogin: new Date(now - 26 * H).toISOString(), devices: [{ id: 'd1', name: 'iPhone · Safari' }], deviceLimit: 3, owned: [], players: [], buys: [] }, o);
  /* the staff activity log (Staff Desk → Audit), made up the same way the live one is written */
  const did = (h, who, role, area, action, target, detail) => ({ id: 'A' + Math.round(h * 10), at: now - h * H, who, email: who === 'Someone' ? '' : who.split(' ')[0].toLowerCase() + '@demo.gfn', role, area, action, target, detail });
  const tn = id => { const t = typeof GFN !== 'undefined' && GFN.teams && GFN.teams[id]; return t ? t.name + ' ' + t.squad : id; }, J = 'Jess (demo)';
  const acts = () => [did(.4, J, 'admin', 'accounts', 'signed-in', J), did(5, J, 'admin', 'film', 'film-checked', tn('eagles12u') + ' vs Kathleen Chiefs 12U'), did(12, J, 'admin', 'film', 'plays-added', tn('rams10u') + ' vs Lake Wales Hornets 10U', { plays: 12 }),
    did(14, 'Tasha King', 'uploader', 'film', 'film-sent-in', tn('eagles12u') + ' vs Mulberry Panthers 12U'), did(20, J, 'admin', 'film', 'plays-added', tn('eagles12u') + ' vs Lake Wales Hornets 12U', { plays: 12 }), did(30, 'Terry Hill', 'team', 'film', 'film-sent-in', tn('rams10u') + ' vs Lake Wales Hornets 10U'),
    did(44, J, 'admin', 'requests', 'request-waiting', 'C-1006 · Terry Hill', { kind: 'change', status: 'new → waiting', note: 'Asked which date the playoffs end.' }), did(50, J, 'admin', 'teams', 'link-made', 'Alex Brooks · ' + tn('storm12u')),
    did(88, J, 'admin', 'requests', 'request-resolved', 'C-1005 · Dana Reyes', { kind: 'help', status: 'new → resolved', note: 'Walked them through it on the phone.', told: 'yes' }), did(96, J, 'admin', 'accounts', 'password-reset', 'Dre Wallace', { email: 'crew@demo.gfn' }),
    did(120, 'Someone', '', 'accounts', 'signin-failed', 'jess@demo.gfn'), did(150, J, 'admin', 'team looks', 'look-published', tn('eagles12u'), { shows: 'store + room', logo: 'yes' })];
  const seed = () => ({ v: VER, act: acts(), cases: [
    kase(1009, 2, { name: 'Maria Riddle', email: 'maria@demo.gfn', phone: '(863) 555-0118', who: 'parent', kind: 'help', topic: 'Not getting emails', message: 'I never got the email that Zach\'s film was up. I think my email was typed wrong when we signed up, it should be mariariddle@demo.gfn', page: 'https://app.mygamefilmnow.com/account.html' }),
    kase(1008, 30, { name: 'Chris Otero', email: 'chris@demo.gfn', phone: '(863) 555-0159', who: 'parent', kind: 'buy', topic: 'Bought the wrong game', message: 'I bought the Rams recording but I meant the Plant City game. Can you switch it?', ghl: 'sent' }),
    kase(1007, 5, { name: 'Coach Tony Bell', email: 'tony@demo.gfn', phone: '(863) 555-0175', who: 'new team', kind: 'team', topic: 'New team', message: 'New team: Haines City Hornets 12U, Haines City, FL', form: { name: 'Haines City Hornets', squad: '12U', city: 'Haines City, FL', league: 'Mid-Florida Youth League', c1: '#16a34a', c2: '#111111', coach: 'Tony Bell', coachEmail: 'tony@demo.gfn', coachPhone: '(863) 555-0175', films: 'team', filmer: 'Rosa Bell', filmerEmail: 'rosa@demo.gfn', tags: 'yes', check: 'team', schedule: sat(1) + ', 10:00 AM vs Lake Alfred Lions, Larry Parrish Complex\n' + sat(2) + ', 1:00 PM at Bartow Bulldogs', places: 'Larry Parrish Complex, 1500 S 30th St, Haines City FL', players: '24', more: 'Rosa films from the press box.' } }),
    kase(1006, 50, { name: 'Terry Hill', email: 'terry@demo.gfn', phone: '(863) 555-0127', who: 'coach', kind: 'change', topic: 'Auburndale Rams 10U', status: 'waiting', assignee: 'Jess (demo)', message: 'Our season ended but the playoffs moved. Can our families keep the film two more weeks?', notes: [{ by: 'Jess (demo)', at: now - 44 * H, text: 'Asked which date the playoffs end.' }] }),
    kase(1005, 90, { name: 'Dana Reyes', email: 'dana@demo.gfn', who: 'team mom', status: 'resolved', assignee: 'Jess (demo)', message: 'How do I add our new player?', notes: [{ by: 'Jess (demo)', at: now - 88 * H, text: 'Walked them through it on the phone.' }] })],
    people: [
      cust('K1', 'Maria Riddle', 'maria@demo.gfn', '(863) 555-0118', 'player', { players: [{ slug: 'zach-riddle', name: 'Zach Riddle', team: 'eagles12u', status: 'active' }, { slug: 'jace-riddle', name: 'Jace Riddle', team: 'eagles10u', status: 'active' }], owned: ['playerpass_eagles12u_zach-riddle', 'playerpass_eagles10u_jace-riddle'] }),
      cust('K2', 'Chris Otero', 'chris@demo.gfn', '(863) 555-0159', 'fan', { owned: ['rec_g2'] }), cust('K3', 'John Smith', 'john@demo.gfn', '(863) 555-0142', 'fan', { owned: ['rec_g2'] }),
      cust('K4', 'Mike Daniels', 'coach@demo.gfn', '(863) 555-0190', 'coach', { coachOf: ['eagles12u'], title: 'Head Coach · Lumberjacks 12U' }), cust('K5', 'Terry Hill', 'terry@demo.gfn', '(863) 555-0127', 'coach', { coachOf: ['rams10u'] })],
    staff: [{ id: 'S1', email: 'jess@demo.gfn', name: 'Jess (demo)', role: 'admin', roleLabel: 'Admin', createdAt: now - 90 * 24 * H, lastLogin: now }, { id: 'S2', email: 'crew@demo.gfn', name: 'Dre Wallace', role: 'uploader', roleLabel: 'Film uploader / camera', createdAt: now - 80 * 24 * H, lastLogin: now - 20 * H }], log: [] });
  const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === VER) return s; } catch (e) {} return seed(); }, save = s => localStorage.setItem(KEY, JSON.stringify(s));

  window.GFNDemoApi = { user, call(path, o) {
    o = o || {}; const b = o.body || {}, st = load(), method = o.method || (o.body ? 'POST' : 'GET'), p = path.split('?')[0];
    const note = (area, action, target, detail) => { (st.act = st.act || []).unshift({ id: 'A' + Date.now().toString(36), at: Date.now(), who: user.name, email: user.email, role: 'admin', area, action, target, detail }); };
    if (p === '/auth') {
      const q = new URLSearchParams(path.split('?')[1] || '');
      if (q.get('health')) return wait({ health: { database: 'ok', storage: true, signin: true, setupCode: false, followup: true, ai: true, payments: false, video: false, email: false } });
      if (q.get('log')) { const all = st.act || [], who = q.get('who') || '', area = q.get('area') || '', from = +q.get('from') || 0, to = +q.get('to') || Infinity, term = (q.get('q') || '').toLowerCase(), seen = {};
        const rows = all.filter(r => (!who || r.email === who || r.who.toLowerCase() === who) && (!area || r.area === area) && r.at >= from && r.at <= to && (!term || JSON.stringify(r).toLowerCase().includes(term))), off = +q.get('offset') || 0;
        all.forEach(r => { seen[r.email || r.who] = { email: r.email, name: r.who }; });
        return wait({ rows: rows.slice(off, off + (+q.get('limit') || 100)), total: rows.length, people: Object.values(seen), areas: [...new Set(all.map(r => r.area))].sort(), everyone: true }); }
      return wait(b.action === 'list' ? { users: st.staff } : { user });
    }
    if (p === '/film') { // the film sandbox (filmdesk.js), as staff see it. Every seeded person already has their private link
      if (!window.GFNDesk) return bad('This part isn\'t in the demo.', 404);
      const s = GFNDesk.readDemo(), links = {}; Object.values(s.teams).forEach(t => { links[t.id] = {}; t.people.forEach(x => { links[t.id][x.id] = now - 30 * 24 * H; }); });
      return wait({ me: { kind: 'staff', name: user.name, email: user.email }, teams: s.teams, games: s.games, crew: s.crew, howto: s.howto, leagues: s.leagues || {}, known: s.known || [], links });
    }
    if (p === '/cases') {
      if (method === 'GET') return wait({ cases: st.cases });
      if (method === 'POST') { const c = kase(1001 + st.cases.length + 4, 0, { createdAt: Date.now(), name: clean(b.name, 80), email: clean(b.email, 120), phone: clean(b.phone, 30), who: clean(b.who, 30), kind: clean(b.kind, 20) || 'help', topic: clean(b.topic, 60), page: clean(b.page, 400), message: clean(b.message, 3000), form: b.form }); if (!c.email || !c.message) return bad('Add your email and a message.'); st.cases.unshift(c); save(st); return wait({ id: c.id }); }
      const c = st.cases.find(x => x.id === b.id); if (!c) return bad('That request isn\'t here any more.', 404); const was = c.status; if (b.status) c.status = b.status; if (b.assignee !== undefined) c.assignee = clean(b.assignee, 80); if (b.note) { c.notes.push({ by: user.name, at: Date.now(), text: clean(b.note, 2000) }); if (b.told) c.answeredAt = Date.now(); }
      note('requests', c.status !== was ? 'request-' + c.status : b.note ? (b.told ? 'request-answered' : 'request-note') : 'request-assigned', c.id + ' · ' + (c.name || c.email), { kind: c.kind, status: c.status !== was ? was + ' → ' + c.status : undefined, note: b.note ? clean(b.note, 80) : undefined }); save(st); return wait({ case: c });
    }
    if (p === '/account') {
      if (b.action === 'staff_find') { const q = clean(b.q, 80).toLowerCase(); return wait({ total: st.people.length, accounts: st.people.filter(a => !q || (a.name + ' ' + a.email + ' ' + a.phone + ' ' + a.players.map(x => x.name).join(' ')).toLowerCase().includes(q)) }); }
      if (b.action === 'staff_audit') return wait({ entries: st.log, purchases: [] });
      const a = st.people.find(x => x.id === b.id); if (!a) return bad('No such account.', 404); const log = (action, detail) => st.log.unshift({ at: Date.now(), who: 'staff:' + user.name, action, target: a.id, target_name: a.name, detail });
      if (b.action === 'staff_set') {
        if (b.email !== undefined) { const e = clean(b.email, 120).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return bad('That email doesn\'t look right.'); if (st.people.some(x => x !== a && x.email === e)) return bad('Another account already uses that email.', 409); if (e !== a.email) log('email-changed', { from: a.email, to: e }); a.email = e; }
        if (b.name !== undefined) { if (!clean(b.name)) return bad('Enter a name.'); a.name = clean(b.name, 80); } if (b.phone !== undefined) a.phone = clean(b.phone, 30);
        if (b.player) { const x = a.players.find(y => y.slug === b.player.slug); if (x) x.name = clean(b.player.name, 60) || x.name; }
        if (b.role !== undefined) { a.role = b.role; a.coachOf = b.coachOf || a.coachOf; } if (b.disabled !== undefined) a.disabled = !!b.disabled; if (b.signOutAll) a.devices = [];
      } else if (b.action === 'staff_grant') { const k = clean(b.key, 80); if (b.remove) a.owned = a.owned.filter(x => x !== k); else if (!a.owned.includes(k)) a.owned.push(k); log(b.remove ? 'grant-removed' : 'granted', { key: k }); }
      save(st); return wait({ account: a });
    }
    if (p === '/brand') { // the demo keeps a team's look in this browser
      const id = (path.match(/team=([\w-]+)/) || [])[1];
      if (method === 'PUT') { if (/^video/.test(b.type)) return GFNArt.setVideo(id, b).then(() => ({ url: 'here' })); return new Promise(ok => { const r = new FileReader(); r.onload = () => ok({ url: r.result }); r.readAsDataURL(b); }); }
      if (!b.brand || b.brand.video !== 'here') GFNArt.setVideo(b.team, null); GFNBrand.set(b.team, b.brand || null); note('team looks', b.brand ? 'look-published' : 'look-reset', tn(b.team)); save(st); return wait({ ok: true });
    }
    return bad('This part isn\'t in the demo.', 404);
  } };
})();
