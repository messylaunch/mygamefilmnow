/* ============================================================
   GameFilmNow — cross-site link router (same file in start/, app/, team/)

   The three sites link to each other with their real addresses
   (https://app.mygamefilmnow.com, etc.). Until those subdomains point at
   these new sites, a visitor on the demo would be sent to the CURRENT
   live GameFilmNow site instead. This file rewrites those links so they
   stay inside whichever copy of the sites you are on:

     • *.mygamefilmnow.com  → real subdomains (no change)
     • *.vercel.app         → the three Vercel projects below
     • local file / localhost → the sibling folder (../app/, ../team/)

   If your Vercel addresses differ, change the three lines in DEMO.
   ============================================================ */
(function () {
  var LIVE = {
    start: 'https://start.mygamefilmnow.com',
    app:   'https://app.mygamefilmnow.com',
    team:  'https://team.mygamefilmnow.com'
  };
  var DEMO = { // Vercel production addresses (Vercel → project → Domains)
    start: 'https://mygamefilmnow-messylaunchs-projects.vercel.app',
    app:   'https://gamefilmnow-app-messylaunchs-projects.vercel.app',
    team:  'https://mygamefilmnow-team-messylaunchs-projects.vercel.app'
  };

  var host = location.hostname;
  var mode = /(^|\.)mygamefilmnow\.com$/.test(host) ? 'live'
           : /\.vercel\.app$/.test(host) ? 'demo'
           : 'local';
  if (mode === 'live') { // real domains: real logins share one session, nothing to rewrite
    var liveDemo = function (h) { // demo mode lives in each subdomain's storage — carry the switch along
      try { var u = new URL(h, location.href);
        if (u.origin === location.origin || !/(^|\.)mygamefilmnow\.com$/.test(u.hostname) || localStorage.getItem('gfn_demo_on') !== '1') return h;
        u.searchParams.set('gfndemo', '1'); if (window.GFNAcct) u.searchParams.set('gfn', GFNAcct.token()); return u.toString(); } catch (e) { return h; } };
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
      var h = a.getAttribute('href'), w = liveDemo(h); if (w !== h) a.setAttribute('href', w);
    }, true);
    window.GFNLinks = { route: function (h) { return h; }, rewrite: function () {}, mode: mode,
      go: function (h) { location.href = liveDemo(h); }, withAccount: liveDemo };
    return;
  }

  var RE = /^https?:\/\/(start|app|team)\.mygamefilmnow\.com(\/[^?#]*)?([?#].*)?$/i;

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
    if (mode === 'demo') return DEMO[site] + path + rest;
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
      if (localStorage.getItem('gfn_demo_on') === '1') u.searchParams.set('gfndemo', '1'); // stay in demo mode on the next site
      if (window.GFNAcct) u.searchParams.set('gfn', GFNAcct.token());
      return u.toString();
    } catch (e) { return url; }
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var h = a.getAttribute('href'), to = route(h) || h;
    var w = withAccount(to);
    if (w !== h) a.setAttribute('href', w);
  }, true);

  function go(href) { location.href = withAccount(route(href) || href); }

  window.GFNLinks = { route: route, rewrite: rewrite, mode: mode, go: go, withAccount: withAccount };
})();
