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

   DEMO NOTE: there is no server yet, so the account lives in the browser and
   is handed between the sites on each cross-site link (?gfn=…, see links.js).
   Phase 1 replaces this file with a real login (one session cookie for all of
   *.mygamefilmnow.com) and a database — the pages keep calling the same
   functions.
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
              players:[{ slug:'zach-riddle', team:'eagles12u', status:'active', via:'Fall Season 2026 Player Pass', key:'playerpass_eagles12u_zach-riddle' }],
              follows:['team:eagles12u'], owned:['playerpass_eagles12u_zach-riddle','pass_eagles12u'] },
    coach:  { name:'Mike Daniels', email:'coach@demo.gfn', phone:'(863) 555-0190', role:'coach', title:'Head Coach · Eagles 12U',
              coachOf:['eagles12u'], players:[], follows:['team:eagles12u'], owned:[] },
    scout:  { name:'T. Alvarez',   email:'scout@demo.gfn', phone:'', role:'scout', title:'Assistant coach · Kathleen HS',
              org:'Kathleen HS', verified:true, scoutPlan:'once', players:[], follows:[], owned:[] },
    admin:  { name:'GFN Admin',    email:'admin@demo.gfn', phone:'', role:'admin', players:[], follows:[], owned:[] }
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

  function state() { return read(KEY, { user: null, updatedAt: 0 }); }
  function save(u) {
    var s = { user: u ? fresh(u) : null, updatedAt: Date.now() };
    write(KEY, s);
    if (u && u.email) { var a = read(ACCTS, {}); a[u.email] = s.user; write(ACCTS, a); }
    return s.user;
  }

  /* ---- hand-off between sites (demo only) ---- */
  function enc(o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function dec(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return JSON.parse(decodeURIComponent(escape(atob(s)))); }

  (function receive() {
    var q = new URLSearchParams(location.search), raw = q.get('gfn');
    if (!raw) return;
    try {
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
    save: save,
    signIn: function (u) { return save(fresh(u)); },
    signInDemo: function (kind) { var a = read(ACCTS, {}), d = DEMO[kind]; return save(a[d.email] || JSON.parse(JSON.stringify(d))); },
    signOut: function () { save(null); },
    lookup: function (email) { return read(ACCTS, {})[email] || null; },
    /* what this account can open */
    access: function (u) {
      u = u === undefined ? api.user() : u;
      var r = u ? u.role : null;
      return {
        signedIn: !!u,
        filmRoom: !!u && (r === 'coach' || r === 'admin' || (u.players || []).some(function (p) { return p.status === 'active'; })),
        coach: r === 'coach' || r === 'admin',
        admin: r === 'admin',
        /* scouts: a paid Scout subscription opens all public film; contact always goes to the parent */
        scout: r === 'scout' || r === 'admin',
        scoutPaid: r === 'admin' || (r === 'scout' && !!u.scoutPlan)
      };
    },
    roleLabel: function (u) {
      if (!u) return 'Guest';
      return { fan:'Fan', player:'Player family', coach:'Coach', scout:'Scout', admin:'Admin' }[u.role] || 'Fan';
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
    signConsent: function (slug) {
      var u = api.user(); if (!u) return;
      u.players.forEach(function (p) { if (p.slug === slug) p.status = 'active'; });
      if (u.role === 'fan') u.role = 'player';
      save(u);
    },
    /* devices: a parent (family) account gets 2, a fan or coach 3 — one watching at a time.
       (Demo: kept on the account in this browser. Phase 1 checks it on the server at every play.) */
    deviceLimit: function (u) { u = u === undefined ? api.user() : u; if (!u) return 0; return u.role === 'player' || u.role === 'scout' ? 2 : 3; },
    thisDevice: function () {
      var id = localStorage.getItem('gfn_device_id');
      if (!id) { id = 'd' + Math.random().toString(36).slice(2, 10); localStorage.setItem('gfn_device_id', id); }
      var ua = navigator.userAgent, kind = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet') : /CrKey|SMART-TV|Tizen|Web0S|AppleTV|TV/.test(ua) ? 'Smart TV' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'Computer';
      var br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : 'Browser';
      return { id: id, name: kind + ' · ' + br, icon: /iPhone|Android phone/.test(kind) ? '📱' : /iPad|tablet/.test(kind) ? '📲' : /TV/.test(kind) ? '📺' : '💻' };
    },
    devices: function () {
      var u = api.user(); if (!u) return { list: [], limit: 0, here: null, ok: true };
      if (!u.devices) { // demo accounts start with a device or two already on them
        u.devices = u.role === 'fan' ? [{ id: 'demo-tv', name: 'Living room TV · Chromecast', icon: '📺', at: Date.now() - 864e5 * 9 }]
          : u.role === 'player' ? [{ id: 'demo-ph', name: (u.name || '').split(' ')[0] + '\'s iPhone · Safari', icon: '📱', at: Date.now() - 864e5 * 3 }] : [];
        save(u);
      }
      var here = api.thisDevice(), lim = api.deviceLimit(u), on = u.devices.some(function (d) { return d.id === here.id; });
      if (!on && u.devices.length < lim) { here.at = Date.now(); u.devices.push(here); save(u); on = true; }
      return { list: u.devices, limit: lim, here: here, ok: on };
    },
    removeDevice: function (id) { var u = api.user(); if (!u || !u.devices) return; u.devices = u.devices.filter(function (d) { return d.id !== id; }); save(u); },
    /* the ?gfn= token links.js adds to cross-site links */
    token: function () { return enc(state()); }
  };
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
    var a = bright(b.c1), c = rgb(a), r = document.documentElement.style;
    if (where === 'room') { r.setProperty('--acc', a); r.setProperty('--acc-dim', 'rgba(' + c.join(',') + ',.14)'); }
    else { r.setProperty('--yellow', a); r.setProperty('--gold', a); r.setProperty('--yellow-dim', 'rgba(' + c.join(',') + ',.14)'); }
    document.documentElement.classList.add('team-branded');
    return true;
  }
  return { all: all, get: get, set: set, team: team, paint: paint, bright: bright, published: function (id) { return srv()[id] || null; }, sync: sync };
})();
