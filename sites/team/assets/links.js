/* ============================================================
   GameFilmNow — cross-site link router (same file in start/, app/, team/)

   The three sites link to each other with their real addresses
   (https://app.mygamefilmnow.com, etc.). Until those subdomains point at
   these new sites, a visitor on the demo would be sent to the CURRENT
   live GameFilmNow site instead. This file rewrites those links so they
   stay inside whichever copy of the sites you are on:

     • *.mygamefilmnow.com  → real subdomains (no change)
     • *.vercel.app         → the three Vercel projects below (links to the site you're already on stay put)
     • local file / localhost → the sibling folder (../app/, ../team/)

   If your Vercel addresses differ, change the three lines in DEMO.
   ============================================================ */
(function () {
  var LIVE = {
    start: 'https://start.mygamefilmnow.com',
    app:   'https://app.mygamefilmnow.com',
    team:  'https://team.mygamefilmnow.com'
  };
  var DEMO = { // PUBLIC Vercel production addresses. Never the "-<team>-projects.vercel.app" ones:
               // those sit behind Vercel Authentication and send visitors to a Vercel sign-in.
    start: 'https://mygamefilmnow.vercel.app',
    app:   'https://gamefilmnow-app.vercel.app',
    team:  'https://mygamefilmnow-team.vercel.app'
  };

  /* demo only: the course step + the visitor's answers ride along to the next site (storage is per site) */
  function carry(u) { [['gfn_course', 'gfncourse'], ['gfn_demo_lead', 'gfnlead'], ['gfn_film_status', 'gfnfilm']].forEach(function (k) { var v = localStorage.getItem(k[0]); if (!v) return;
      if (k[1] === 'gfnlead') try { var L = JSON.parse(v); v = JSON.stringify({ who: L.who, org: L.org, color: L.color, want: L.want }); } catch (e) { return; } // never a name, email or phone in a link
      u.searchParams.set(k[1], v); }); }
  var host = location.hostname;
  var mode = /(^|\.)mygamefilmnow\.com$/.test(host) ? 'live'
           : /\.vercel\.app$/.test(host) ? 'demo'
           : 'local';
  var HUBR = function (h) { return h; }, HUBW = function (h) { return h; };
  /* signed in for real (server account)? Going to another of our sites carries a one-time code, never the account */
  function realSession() { return !!(window.GFNAcct && GFNAcct.server && GFNAcct.server.on()); }
  function isOurs(url) {
    try { var u = new URL(url, location.href); if (u.origin === location.origin) return false;
      return /(^|\.)mygamefilmnow\.com$/.test(u.hostname) || Object.keys(DEMO).some(function (k) { return new URL(DEMO[k]).origin === u.origin; }); } catch (e) { return false; }
  }
  function handOff(e, a, url) { // returns true when it took over the click
    if (!realSession() || !isOurs(url) || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
    e.preventDefault();
    var newTab = a && a.target === '_blank', w = newTab ? window.open('', '_blank') : null;
    GFNAcct.server.handoff(url).then(function (to) { if (w) w.location = to; else location.href = to; });
    return true;
  }
  function goTo(url) { if (realSession() && isOurs(url)) GFNAcct.server.handoff(url).then(function (to) { location.href = to; }); else location.href = url; }
  /* a coach's tools live on two sites — one row of links ties them together.
     Any page can drop in <nav data-coachhub="sched|look|intros|fans|booth|fund|guide"></nav>. */
  var HUB = [['sched', '📅 Schedule & games', 'https://app.mygamefilmnow.com/coach.html'], ['look', '🎨 Team look', 'https://app.mygamefilmnow.com/coach.html#look'],
    ['film', '✅ Film: check + post', 'https://app.mygamefilmnow.com/film.html'], ['setup', '⚙️ Team setup', 'https://app.mygamefilmnow.com/team-setup.html'],
    ['intros', '🎤 Game-day intros', 'https://app.mygamefilmnow.com/intros.html'], ['fans', '📇 Fans & emails', 'https://app.mygamefilmnow.com/crm.html'], ['booth', '🎬 Film Booth', 'https://team.mygamefilmnow.com/coach.html'],
    ['fund', '💸 Fundraiser', 'https://team.mygamefilmnow.com/fundraiser.html'], ['guide', '📚 Coach guide', 'https://app.mygamefilmnow.com/academy.html#coach']];
  function hub() {
    var els = document.querySelectorAll('[data-coachhub]'); if (!els.length) return;
    if (!document.getElementById('gfnHubCss')) { var st = document.createElement('style'); st.id = 'gfnHubCss';
      st.textContent = '.gfn-hub{display:flex;gap:.4rem;overflow-x:auto;margin:.2rem 0 1.1rem;padding-bottom:3px;scrollbar-width:none}.gfn-hub::-webkit-scrollbar{display:none}' +
        '.gfn-hub a{flex:none;padding:.45rem .8rem;border-radius:999px;border:1px solid rgba(255,255,255,.14);font-weight:700;font-size:.8rem;color:inherit;text-decoration:none;white-space:nowrap;opacity:.8}' +
        '.gfn-hub a:hover{opacity:1;border-color:rgba(255,255,255,.35)}.gfn-hub a.on{opacity:1;background:rgba(255,255,255,.08);border-color:var(--acc,var(--yellow,#ffd200))}';
      document.head.appendChild(st); }
    els.forEach(function (el) { var act = el.getAttribute('data-coachhub'); el.className = 'gfn-hub'; el.setAttribute('aria-label', 'Coach tools');
      el.innerHTML = HUB.map(function (h) { return '<a href="' + HUBW(HUBR(h[2]) || h[2]) + '"' + (h[0] === act ? ' class="on" aria-current="page"' : '') + '>' + h[1] + '</a>'; }).join(''); });
  }
  if (mode === 'live') { // real domains: real logins share one session, nothing to rewrite
    var liveDemo = function (h) { // demo mode lives in each subdomain's storage — carry the switch along
      try { var u = new URL(h, location.href);
        if (u.origin === location.origin || !/(^|\.)mygamefilmnow\.com$/.test(u.hostname) || localStorage.getItem('gfn_demo_on') !== '1') return h;
        u.searchParams.set('gfndemo', '1'); carry(u); if (window.GFNAcct) u.searchParams.set('gfn', GFNAcct.token()); return u.toString(); } catch (e) { return h; } };
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
      var h = a.getAttribute('href'), w = liveDemo(h); if (w !== h) a.setAttribute('href', w);
      handOff(e, a, w);
    }, true);
    window.GFNLinks = { route: function (h) { return h; }, rewrite: function () {}, mode: mode,
      go: function (h) { goTo(liveDemo(h)); }, withAccount: liveDemo, hub: hub };
    HUBW = liveDemo; hub();
    return;
  }

  var RE = /^https?:\/\/(start|app|team)\.mygamefilmnow\.com(\/[^?#]*)?([?#].*)?$/i;

  function here() { return window.GFNSite || (/^mygamefilmnow-team/.test(host) ? 'team' : /^mygamefilmnow/.test(host) ? 'start' : 'app'); }
  function localBase(site) {
    // sites/<this>/page.html → sites/<site>/
    var parts = location.pathname.split('/');
    var i = parts.lastIndexOf('sites');
    if (i < 0 || !parts[i + 1]) return null;
    return parts.slice(0, i + 1).join('/') + '/' + site;
  }

  function route(href) {
    var m = href && href.match(RE);
    if (!m) return null;
    var site = m[1].toLowerCase(), path = m[2] || '/', rest = m[3] || '';
    if (mode === 'demo') return (site === here() ? location.origin : DEMO[site]) + path + rest; // a preview stays on its own copy
    var base = localBase(site);
    if (!base) return null;
    if (path === '/' ) path = '/index.html';
    return location.protocol + '//' + location.host + base + path + rest;
  }

  function rewrite(root) {
    (root || document).querySelectorAll('a[href*="mygamefilmnow.com"]').forEach(function (a) {
      var to = route(a.getAttribute('href'));
      if (to) a.setAttribute('href', to);
    });
  }

  // static links now, dynamic links (pages built by JS) on click
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { rewrite(); });
  else rewrite();
  // carry the signed-in account across to the other site (demo only — see account.js)
  function withAccount(url) {
    if (!url) return url;
    try {
      var u = new URL(url, location.href);
      if (u.origin === location.origin) return url;
      var sib = Object.keys(DEMO).some(function (k) { return new URL(DEMO[k]).origin === u.origin; });
      if (!sib) return url; // never hand the account to any other website
      if (localStorage.getItem('gfn_demo_on') === '1') { u.searchParams.set('gfndemo', '1'); carry(u); } // stay in demo mode (and on the tour) on the next site
      if (window.GFNAcct && !realSession()) u.searchParams.set('gfn', GFNAcct.token()); // (a real sign-in goes by one-time code — see handOff)
      return u.toString();
    } catch (e) { return url; }
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var h = a.getAttribute('href'), to = route(h) || h;
    var w = withAccount(to);
    if (w !== h) a.setAttribute('href', w);
    handOff(e, a, w);
  }, true);

  function go(href) { goTo(withAccount(route(href) || href)); }


  HUBR = route; HUBW = withAccount; hub();
  window.GFNLinks = { route: route, rewrite: rewrite, mode: mode, go: go, withAccount: withAccount, hub: hub };
})();
