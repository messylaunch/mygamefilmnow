/* ============================================================
   GameFilmNow — ONE account across every site (app/ and team/)

   One login works everywhere. What you can open depends on the account:
     • Fan     → the store (app.) — browse, buy, My Games, follow players
     • Player  → a family account with an ACTIVE Player Pass → store + Film Room
                 (the pass is bought inside a season or a tournament; it turns
                 on after the parent signs the consent form)
     • Coach   → store + Film Room + Coach Tools
     • Admin   → everything

   Purchases, passes, follows and players belong to the account, so they
   show up on every site.

   LIVE (Phase 1): accounts live on the server (/api/account, Postgres).
   This browser keeps a copy of the signed-in account so pages can read it
   right away, and refreshes it from the server on every page. Purchases,
   passes and role come only from the server. Going to another of our
   sites passes a one-time 60-second code (?gfnc=…), never the account.

   DEMO MODE (and the live site before the database is connected): the
   account lives in this browser and rides along on cross-site links
   (?gfn=…, see links.js), exactly as before.
   ============================================================ */
window.GFNAcct = (function () {
  var KEY = 'gfn_state', ACCTS = 'gfn_accounts';

  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function write(k, v) { localStorage.setItem(k, JSON.stringify(v)); }

  /* ---- demo accounts (one tap on the sign-in screen) ---- */
  var DEMO = {
    fan:    { name:'John Smith',   email:'john@demo.gfn',  phone:'(863) 555-0142', role:'fan',
              players:[], follows:['zach-riddle','team:eagles12u'], owned:['rec_g2'] },
    player: { name:'Maria Riddle', email:'maria@demo.gfn', phone:'(863) 555-0118', role:'player',
              players:[{ slug:'zach-riddle', team:'eagles12u', status:'active', via:'Fall Season 2026 Player Pass', key:'playerpass_eagles12u_zach-riddle' },
                       { slug:'jace-riddle', team:'eagles10u', status:'active', via:'Fall Season 2026 Player Pass', key:'playerpass_eagles10u_jace-riddle' }],
              follows:['team:eagles12u','team:eagles10u'], owned:['playerpass_eagles12u_zach-riddle','pass_eagles12u','playerpass_eagles10u_jace-riddle','pass_eagles10u'] },
    coach:  { name:'Mike Daniels', email:'coach@demo.gfn', phone:'(863) 555-0190', role:'coach', title:'Head Coach · Lumberjacks 12U',
              coachOf:['eagles12u'], players:[], follows:['team:eagles12u'], owned:[] },
    scout:  { name:'T. Alvarez',   email:'scout@demo.gfn', phone:'', role:'scout', title:'Assistant coach · Kathleen HS',
              org:'Kathleen HS', verified:true, scoutPlan:'once', players:[], follows:[], owned:[] },
    league: { name:'Pat Morgan',   email:'league@demo.gfn', phone:'(863) 555-0177', role:'league', title:'League Director · Mid-Florida Youth League',
              coachOf:['eagles12u','eagles10u','storm12u','rams10u'], players:[], follows:[], owned:[] },
    grandma:{ name:'Rosa Riddle',  email:'rosa@demo.gfn', phone:'(505) 555-0121', role:'fan', players:[], follows:['zach-riddle'], owned:[] }, // hasn't bought anything yet (demo course)
    crew:   { name:'Dre Wallace',  email:'crew@demo.gfn', phone:'(863) 555-0166', role:'crew', title:'Camera crew · Lakeland', players:[], follows:[], owned:[] },
    admin:  { name:'GFN Admin',    email:'admin@demo.gfn', phone:'', role:'admin', players:[], follows:[], owned:[] },
    /* a family whose team is NOT on GameFilmNow: the Highlight Builder on its own ($40, one time) + one game bought in the store */
    guest:  { name:'Dana Reed',    email:'dana@demo.gfn', phone:'(863) 555-0142', role:'player',
              players:[{ slug:'johnny-reed', team:'bartow-yellow-jackets-12u', status:'builder', kind:'builder', via:'Highlight Builder', key:'builder_johnny-reed' }],
              follows:['johnny-reed'], owned:['builder_johnny-reed','rec_g11'] }
  };

  function fresh(u) {
    u = u || {};
    u.role = u.role || 'fan'; u.players = u.players || []; u.follows = u.follows || [];
    u.owned = u.owned || []; u.coachOf = u.coachOf || [];
    return u;
  }

  /* ---- migrate the first demo's keys (gfn_user / gfn_owned) ---- */
  (function migrate() {
    if (localStorage.getItem(KEY)) return;
    var u = read('gfn_user', null), owned = read('gfn_owned', []);
    if (u) { u = fresh(u); u.owned = owned; }
    write(KEY, { user: u, updatedAt: u ? Date.now() : 0 });
  })();

  function deviceInfo() { return api.thisDevice(); }
  function state() { return read(KEY, { user: null, updatedAt: 0 }); }
  function save(u, fromServer) {
    var s = { user: u ? fresh(u) : null, updatedAt: Date.now() };
    if (u && !fromServer && sess()) push(s.user); // signed in for real → the server gets the change too
    write(KEY, s);
    if (u && u.email) { var a = read(ACCTS, {}); a[u.email] = s.user; write(ACCTS, a); }
    return s.user;
  }

  /* ---- the server account (live site) ---- */
  var SESS = 'gfn_sess';
  function demoOn() { return localStorage.getItem('gfn_demo_on') === '1'; }
  function sess() { return demoOn() ? null : localStorage.getItem(SESS); }
  function apiBase() {
    var o = localStorage.getItem('gfn_api_base'); if (o) return o; // local testing only
    var h = location.hostname;
    return (h === 'localhost' || h === '127.0.0.1' || location.protocol === 'file:') ? 'https://mygamefilmnow.vercel.app/api' : '/api';
  }
  function call(body, keepalive) {
    var h = { 'Content-Type': 'application/json' }, t = sess();
    if (t) h.Authorization = 'Bearer ' + t;
    return fetch(apiBase() + '/account', { method: 'POST', headers: h, body: JSON.stringify(body), keepalive: !!keepalive })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); },
            function () { return { error: 'Could not reach GameFilmNow — check your connection.', offline: true }; });
  }
  function took(j) { // a sign-in answer → keep the session + the account
    if (j && j.token) { localStorage.setItem(SESS, j.token); if (j.device) localStorage.setItem('gfn_device_id', j.device); }
    if (j && j.user) save(j.user, true);
    return j;
  }
  function dropSession() { localStorage.removeItem(SESS); }
  var pushT = null;
  function push(u) { // send what a customer may change (name, mobile, follows) — never role or purchases
    clearTimeout(pushT);
    pushT = setTimeout(function () { call({ action: 'update', name: u.name, phone: u.phone, follows: u.follows }); }, 300);
  }

  /* refresh the account from the server on every page (live, signed in) */
  setTimeout(function () {
    if (!sess() || !window.fetch) return;
    if (state().user) sessionStorage.removeItem('gfn_rl');
    var before = JSON.stringify(state().user);
    call({ action: 'me', device: deviceInfo() }).then(function (j) {
      if (j.user) {
        save(j.user, true);
        if (JSON.stringify(state().user) !== before) {
          if (!JSON.parse(before || 'null') && !sessionStorage.getItem('gfn_rl')) { sessionStorage.setItem('gfn_rl', '1'); location.reload(); return; }
          window.dispatchEvent(new CustomEvent('gfn:account', { detail: j.user }));
        }
      } else if (j.signedOut) { // signed out elsewhere (device removed, password changed)
        dropSession(); var had = !!state().user; save(null); if (had) location.reload();
      }
    });
  }, 0);

  /* arriving from another of our sites with a one-time code */
  (function exchange() {
    var q = new URLSearchParams(location.search), code = q.get('gfnc');
    if (!code) return;
    q.delete('gfnc'); var qs = q.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    if (demoOn() || !window.fetch) return;
    call({ action: 'exchange', code: code }).then(function (j) { if (j.token) { took(j); location.reload(); } });
  })();

  /* ---- hand-off between sites (demo, or before the database is connected) ---- */
  function enc(o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function dec(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return JSON.parse(decodeURIComponent(escape(atob(s)))); }

  (function receive() {
    var q = new URLSearchParams(location.search), raw = q.get('gfn');
    if (!raw) return;
    try {
      if (sess()) throw 0; // signed in for real here — ignore the browser copy
      var inc = dec(raw), cur = state();
      if (!cur.user || (inc.updatedAt || 0) >= (cur.updatedAt || 0)) {
        var u = inc.user;
        if (u && cur.user && u.email === cur.user.email) { // same person: keep everything from both sides
          u.owned = Array.from(new Set((cur.user.owned || []).concat(u.owned || [])));
        }
        write(KEY, { user: u ? fresh(u) : null, updatedAt: inc.updatedAt || Date.now() });
        if (u && u.email) { var a = read(ACCTS, {}); a[u.email] = fresh(u); write(ACCTS, a); }
      }
    } catch (e) {}
    q.delete('gfn');
    var qs = q.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  })();

  var api = {
    DEMO: DEMO,
    user: function () { return state().user; },
    save: function (u) { return save(u); },
    signIn: function (u) { return save(fresh(u)); },
    signInDemo: function (kind) { var a = read(ACCTS, {}), d = DEMO[kind], u = a[d.email] || JSON.parse(JSON.stringify(d));
      d.players.forEach(function (p) { if (!u.players.some(function (x) { return x.slug === p.slug; })) u.players.push(JSON.parse(JSON.stringify(p))); }); // newer demo kids
      d.owned.forEach(function (k) { if (u.owned.indexOf(k) < 0) u.owned.push(k); });
      return save(u); },
    signOut: function () { if (sess()) { call({ action: 'signout' }, true); dropSession(); } save(null); },
    /* the real (server) account — live site. Each returns a promise of the server's answer:
       { user } signed in · { notReady } database not connected yet · { full, devices } device limit · { error } */
    server: {
      on: function () { return !!sess(); },
      /* call another API file with this sign-in (e.g. /live) → promise of the JSON answer (+ _status) */
      api: function (path, body, keepalive) {
        var h = { 'Content-Type': 'application/json' }, t = sess(); if (t) h.Authorization = 'Bearer ' + t;
        return fetch(apiBase() + path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined, keepalive: !!keepalive })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); },
                function () { return { error: 'Could not reach GameFilmNow — check your connection.', offline: true }; });
      },
      signIn: function (email, password, replace) { return call({ action: 'signin', email: email, password: password, device: deviceInfo(), replace: replace }).then(took); },
      signUp: function (o) { o.action = 'signup'; o.device = deviceInfo(); return call(o).then(took); },
      password: function (current, password) { return call({ action: 'password', current: current, password: password }); },
      /* a link to another of our sites that carries this sign-in (one-time code) */
      handoff: function (url) {
        if (!sess()) return Promise.resolve(url);
        return call({ action: 'handoff' }).then(function (j) {
          if (!j.code) return url;
          var u = new URL(url, location.href); u.searchParams.set('gfnc', j.code); return u.toString();
        });
      }
    },
    lookup: function (email) { return read(ACCTS, {})[email] || null; },
    /* what this account can open */
    access: function (u) {
      u = u === undefined ? api.user() : u;
      var r = u ? u.role : null;
      return {
        signedIn: !!u,
        filmRoom: !!u && (r === 'coach' || r === 'admin' || (u.players || []).some(function (p) { return p.status === 'active'; })),
        /* the highlight tape + profile. It comes with a Player Pass and stays after the season ends; on its own it is a one-time buy */
        builder: !!u && (r === 'coach' || r === 'admin' || (u.players || []).some(function (p) { return /^(active|builder|ended)$/.test(p.status); })),
        coach: r === 'coach' || r === 'admin',
        admin: r === 'admin',
        crew: r === 'crew', // films games for us (demo — live crew use their staff sign-in)
        film: r === 'coach' || r === 'league' || r === 'admin', // film.html: check + post
        league: r === 'league' || r === 'admin', // league director: dashboard for their own teams
        /* scouts: a paid Scout subscription opens all public film; contact always goes to the parent */
        scout: r === 'scout' || r === 'admin',
        scoutPaid: r === 'admin' || (r === 'scout' && !!u.scoutPlan)
      };
    },
    roleLabel: function (u) {
      if (!u) return 'Guest';
      return { fan:'Fan', player:'Player family', coach:'Coach', scout:'Scout', league:'League director', admin:'Admin', crew:'Camera crew' }[u.role] || 'Fan';
    },
    owned: function (key) { var u = api.user(); return !!u && u.owned.indexOf(key) >= 0; },
    ownedList: function () { var u = api.user(); return u ? u.owned : []; },
    buy: function (key) { var u = api.user(); if (!u) return; if (u.owned.indexOf(key) < 0) u.owned.push(key); save(u); },
    follows: function (id) { var u = api.user(); return !!u && u.follows.indexOf(id) >= 0; },
    toggleFollow: function (id) { var u = api.user(); if (!u) return false; var i = u.follows.indexOf(id); if (i < 0) u.follows.push(id); else u.follows.splice(i, 1); save(u); return i < 0; },
    /* Player Pass: bought → consent pending → parent signs → active (player gets a profile + Film Room) */
    addPlayerPass: function (slug, team, via, key) {
      var u = api.user(); if (!u) return;
      u.players = u.players.filter(function (p) { return p.slug !== slug; });
      u.players.push({ slug: slug, team: team, status: 'consent-pending', via: via, key: key });
      if (u.owned.indexOf(key) < 0) u.owned.push(key);
      save(u);
    },
    /* Highlight Builder on its own: for a player whose team isn't on GameFilmNow (or who only wants the tape).
       One time, per player, for good: a new season never asks for it again. Games are bought separately. */
    addBuilder: function (slug, team, name) {
      var u = api.user(); if (!u) return; var key = 'builder_' + slug;
      if (!u.players.some(function (p) { return p.slug === slug; })) u.players.push({ slug: slug, team: team, name: name, status: 'consent-pending', kind: 'builder', via: 'Highlight Builder', key: key });
      if (u.owned.indexOf(key) < 0) u.owned.push(key);
      save(u);
    },
    hasBuilder: function (slug) { var u = api.user(); return !!u && (u.owned.indexOf('builder_' + slug) >= 0 || (u.players || []).some(function (p) { return p.slug === slug && /^(active|builder|ended)$/.test(p.status); })); },
    signConsent: function (slug) {
      var u = api.user(); if (!u) return;
      u.players.forEach(function (p) { if (p.slug === slug) p.status = p.kind === 'builder' ? 'builder' : 'active'; });
      if (u.role === 'fan') u.role = 'player';
      save(u);
    },
    /* every player on this account. Live: a Player Pass we switched on shows up as a purchase first,
       and the player's own record is made when the parent signs — so a pass with no record yet is "waiting on your OK". */
    myPlayers: function (u) {
      u = u === undefined ? api.user() : u; if (!u) return [];
      var list = (u.players || []).slice();
      (u.owned || []).forEach(function (k) { var a = String(k).split('_'); if (a[0] !== 'playerpass' || a.length < 3) return;
        var slug = a[a.length - 1], team = a[a.length - 2];
        if (!list.some(function (p) { return p.slug === slug; })) list.push({ slug: slug, team: team, status: 'consent-pending', via: 'Player Pass', key: k }); });
      return list;
    },
    /* the server's copy of the account, after it changed something for us (a signed form, a new pass) */
    adopt: function (u) { return save(u, true); },
    /* devices: a parent (family) account gets 2, a fan or coach 3 — one watching at a time.
       (Demo: kept on the account in this browser. Phase 1 checks it on the server at every play.) */
    deviceLimit: function (u) { u = u === undefined ? api.user() : u; if (!u) return 0; return u.role === 'admin' ? 10 : 3; }, // everyone 3 devices · 1 live stream at a time
    thisDevice: function () {
      var id = localStorage.getItem('gfn_device_id');
      if (!id) { id = 'd' + Math.random().toString(36).slice(2, 10); localStorage.setItem('gfn_device_id', id); }
      var ua = navigator.userAgent, kind = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet') : /CrKey|SMART-TV|Tizen|Web0S|AppleTV|TV/.test(ua) ? 'Smart TV' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'Computer';
      var br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : 'Browser';
      return { id: id, name: kind + ' · ' + br, icon: /iPhone|Android phone/.test(kind) ? '📱' : /iPad|tablet/.test(kind) ? '📲' : /TV/.test(kind) ? '📺' : '💻' };
    },
    devices: function () {
      var u = api.user(); if (!u) return { list: [], limit: 0, here: null, ok: true };
      if (u.server && sess()) { var h = api.thisDevice(), L = u.devices || [];
        return { list: L, limit: u.deviceLimit || 3, here: h, ok: L.some(function (d) { return d.id === h.id; }) }; }
      if (!u.devices) { // demo accounts start with a device or two already on them
        u.devices = u.role === 'fan' ? [{ id: 'demo-tv', name: 'Living room TV · Chromecast', icon: '📺', at: Date.now() - 864e5 * 9 }]
          : u.role === 'player' ? [{ id: 'demo-ph', name: (u.name || '').split(' ')[0] + '\'s iPhone · Safari', icon: '📱', at: Date.now() - 864e5 * 3 }] : [];
        save(u);
      }
      var here = api.thisDevice(), lim = api.deviceLimit(u), on = u.devices.some(function (d) { return d.id === here.id; });
      if (!on && u.devices.length < lim) { here.at = Date.now(); u.devices.push(here); save(u); on = true; }
      return { list: u.devices, limit: lim, here: here, ok: on };
    },
    removeDevice: function (id) { var u = api.user(); if (!u || !u.devices) return; u.devices = u.devices.filter(function (d) { return d.id !== id; }); save(u);
      if (sess()) return call({ action: 'device_remove', id: id }).then(function (j) { if (j.user) save(j.user, true); return j; }); },
    /* the ?gfn= token links.js adds to cross-site links */
    token: function () { return enc(state()); }
  };
  /* demo link: ?demo=guest signs in the family whose team is NOT on GameFilmNow (Johnny, Bartow Yellow Jackets).
     demo.js handles every other ?demo= name; it doesn't know this one, so it is done here, before the page builds. */
  try { var gq = new URLSearchParams(location.search);
    if (gq.get('demo') === 'guest') { localStorage.setItem('gfn_demo_on', '1'); api.signInDemo('guest'); localStorage.setItem('gfn_fr_mode', 'kid'); localStorage.removeItem('gfn_kid');
      gq.delete('demo'); history.replaceState(null, '', location.pathname + (gq.toString() ? '?' + gq : '') + location.hash); }
  } catch (e) {}
  return api;
})();

/* ============================================================
   Team look (white-label) — a team's own colors + logo.
   Set by the coach in Coach Tools → Team page → "Team look".
   Saved in this browser for now; moves to the team's record
   once customer accounts live on the server.
   ============================================================ */
window.GFNBrand = (function () {
  var K = 'gfn_brand';
  function all() { try { return JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) { return {}; } }
  function srv() { try { return JSON.parse(localStorage.getItem(K + '_srv') || '{}'); } catch (e) { return {}; } }
  /* this browser's own preview wins; otherwise the look GameFilmNow published for the team */
  function get(id) { return all()[id] || srv()[id] || null; }
  var painted = [];
  function sync() {
    if (!window.fetch) return;
    var h = location.hostname, base = (h === 'localhost' || h === '127.0.0.1' || location.protocol === 'file:') ? 'https://mygamefilmnow.vercel.app/api' : '/api';
    fetch(base + '/brand').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.brands) return; var before = localStorage.getItem(K + '_srv'), now = JSON.stringify(d.brands);
      if (before === now) return; try { localStorage.setItem(K + '_srv', now); } catch (e) {}
      painted.forEach(function (x) { paint(x[0], x[1]); }); // colors update now; a new logo shows on the next page
    }).catch(function () {});
  }
  setTimeout(sync, 400);
  function set(id, b) { var a = all(); if (b) a[id] = b; else delete a[id]; try { localStorage.setItem(K, JSON.stringify(a)); } catch (e) { alert('That logo is too big to save — try a smaller image.'); } }
  function rgb(h) { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(c) { return '#' + c.map(function (x) { return ('0' + Math.round(Math.max(0, Math.min(255, x))).toString(16)).slice(-2); }).join(''); }
  function lum(h) { return rgb(h).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [.2126, .7152, .0722][i]; }, 0); }
  /* a version of the color bright enough to read on our dark screens (and to put dark text on) */
  function bright(h) { var c = rgb(h), k = 0; while (lum(hex(c)) < .2 && k++ < 20) c = c.map(function (v) { return v + (255 - v) * .12; }); return hex(c); }
  function team(t) { var b = t && get(t.id); if (!b) return t; var o = {}; for (var k in t) o[k] = t[k];
    if (b.c1) o.c1 = b.c1; if (b.c2) o.c2 = b.c2; if (b.logo) { o.logo = b.logo; o.logoFile = b.logo; } if (b.name) o.name = b.name; return o; }
  /* paint a page in the team's colors: where = 'store' | 'room' */
  function paint(id, where) {
    if (!painted.some(function (x) { return x[0] === id && x[1] === where; })) painted.push([id, where]);
    var b = get(id); if (!b || !b.on || b.on.indexOf(where) < 0 || !b.c1) return false;
    var a = bright(b.c1), c = rgb(a), r = document.documentElement.style, c2 = b.c2 || b.c1;
    /* both team colors, as picked: the main one drives buttons and what's switched on, the second is the trim.
       A near-black second color would vanish on our dark screens, so it shows as a dark grey there. */
    r.setProperty('--team1', b.c1); r.setProperty('--team2', lum(c2) < .03 ? '#59606e' : c2);
    if (where === 'room') { r.setProperty('--acc', a); r.setProperty('--acc-dim', 'rgba(' + c.join(',') + ',.14)'); }
    else { r.setProperty('--yellow', a); r.setProperty('--gold', a); r.setProperty('--yellow-dim', 'rgba(' + c.join(',') + ',.14)'); }
    document.documentElement.classList.add('team-branded');
    return true;
  }
  /* is the team's own look switched on for this place ('store' | 'room')? A logo alone is enough; colors are optional */
  function on(id, where) { var b = get(id); return !!(b && b.on && b.on.indexOf(where) >= 0); }
  return { all: all, get: get, set: set, team: team, paint: paint, bright: bright, on: on, published: function (id) { return srv()[id] || null; }, sync: sync };
})();
