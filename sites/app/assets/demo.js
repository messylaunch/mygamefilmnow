/* ============================================================
   GameFilmNow — Demo kit (same file in start/, app/, team/)

   LIVE vs DEMO. The sites are LIVE by default: no demo buttons, no fake
   checkout. DEMO MODE is a sandbox that turns on when someone:
     • takes the demo               (app/demo.html: three questions, then the course in guide.js)
     • signs in with the demo login (demo@gamefilmnow.com / demomode — see README)
     • opens a link with ?demo=<who> (your own demo links, e.g. ?demo=coach)
   The "Demo" button lets you become anyone, jump anywhere, unlock every game,
   and reset. "Exit demo" wipes the sandbox. Nothing in demo mode is saved for real.

   The demo wears the visitor's own team name and colors when they gave them.

   Load it right AFTER account.js (before the page's own scripts). It also
   loads staff.js (staff sign-in + page editing), walk.js (the how-to videos),
   help.js (the help bubble) and tips.js (page walkthroughs, only when someone asks).
   ============================================================ */
/* which of our three sites is this? Works on the real addresses, on Vercel's (previews too) and in a local copy */
window.GFNSite = (function () {
  var h = location.hostname, m = location.pathname.match(/\/sites\/(start|app|team)\//);
  return m ? m[1] : /^team\.|^mygamefilmnow-team/.test(h) ? 'team' : /^start\.|^mygamefilmnow/.test(h) ? 'start' : /^app\.|^gamefilmnow/.test(h) ? 'app' : { 8102: 'team', 8103: 'start' }[location.port] || 'app';
})();
(function () {
  var ROLES = {
    visitor: { icon: '👋', label: 'New visitor', sub: 'signed out — browse & buy',  to: 'https://app.mygamefilmnow.com/index.html' },
    fan:     { icon: '🎟️', label: 'Fan',          sub: 'John — owns 1 game',          to: 'https://app.mygamefilmnow.com/account.html' },
    player:  { icon: '🏈', label: 'Player',       sub: 'Zach #17 — the Film Room',    to: 'https://team.mygamefilmnow.com/index.html' },
    grandma: { icon: '👵', label: 'Grandma',      sub: 'Rosa — hasn\'t bought yet',   to: 'https://app.mygamefilmnow.com/game.html?id=g2' },
    parent:  { icon: '👪', label: 'Parent',       sub: 'Maria — Zach\'s mom',         to: 'https://team.mygamefilmnow.com/parent.html' },
    coach:   { icon: '📋', label: 'Coach',        sub: 'Coach Mike — Lumberjacks 12U',     to: 'https://team.mygamefilmnow.com/coach.html' },
    scout:   { icon: '🔭', label: 'Scout',        sub: 'T. Alvarez — verified',       to: 'https://app.mygamefilmnow.com/scout.html' },
    league:  { icon: '🏟️', label: 'League',       sub: 'Pat — league director',       to: 'https://app.mygamefilmnow.com/league.html' },
    crew:    { icon: '🎥', label: 'Camera crew',  sub: 'Dre — films games',           to: 'https://app.mygamefilmnow.com/crew.html' },
    admin:   { icon: '🛠️', label: 'Admin',        sub: 'GameFilmNow staff',           to: 'https://app.mygamefilmnow.com/admin.html' }
  };
  var PAGES = [
    ['Store', [
      ['🏠 Browse games', 'https://app.mygamefilmnow.com/index.html'],
      ['🎬 Full test game (44 plays)', 'https://app.mygamefilmnow.com/game.html?id=g2'],
      ['🪓 Team page', 'https://app.mygamefilmnow.com/team.html?id=eagles12u'],
      ['⭐ Player profile', 'https://app.mygamefilmnow.com/player.html?p=zach-riddle'],
      ['🏆 Tournament + bracket', 'https://app.mygamefilmnow.com/tournament.html'],
      ['📋 Coach Tools', 'https://app.mygamefilmnow.com/coach.html', 'coach'],
      ['🔭 Scout Desk', 'https://app.mygamefilmnow.com/scout.html', 'scout'],
      ['🏟️ League dashboard', 'https://app.mygamefilmnow.com/league.html', 'league'],
      ['🛠️ Admin', 'https://app.mygamefilmnow.com/admin.html', 'admin']]],
    ['Behind the counter', [
      ['🗂️ All of it', 'https://app.mygamefilmnow.com/demo.html#counter'],
      ['🎥 Crew: my games', 'https://app.mygamefilmnow.com/crew.html', 'crew'],
      ['✅ Check + post film', 'https://app.mygamefilmnow.com/film.html', 'admin'],
      ['⚙️ Team setup', 'https://app.mygamefilmnow.com/team-setup.html', 'admin'],
      ['📝 New team questions', 'https://app.mygamefilmnow.com/onboard.html'],
      ['🛡️ Staff Desk', 'https://app.mygamefilmnow.com/staff.html', 'admin'],
      ['✂️ Play Cutter sample', 'https://app.mygamefilmnow.com/cutter/index.html']]],
    ['Film Room', [
      ['🏠 Player home', 'https://team.mygamefilmnow.com/index.html', 'player'],
      ['🎞️ Film + comments', 'https://team.mygamefilmnow.com/film-room.html', 'player'],
      ['💬 Team Board', 'https://team.mygamefilmnow.com/board.html', 'player'],
      ['✂️ Highlight builder', 'https://team.mygamefilmnow.com/highlights.html', 'player'],
      ['📋 Coach Booth', 'https://team.mygamefilmnow.com/coach.html', 'coach'],
      ['👪 Parent page', 'https://team.mygamefilmnow.com/parent.html', 'parent']]],
    ['Website', [
      ['🌐 Homepage', 'https://start.mygamefilmnow.com/index.html']]]
  ];
  var UNLOCK = 'gfn_demo_unlock', ON = 'gfn_demo_on';
  var BASE = (document.currentScript && document.currentScript.src || '').replace(/demo\.js(\?.*)?$/, '');
  function isOn() { return localStorage.getItem(ON) === '1'; }
  function setOn(v) { if (v) localStorage.setItem(ON, '1'); else localStorage.removeItem(ON); }
  function wipe() { // sandbox reset: everything this browser made in the demo (keeps a staff sign-in)
    var keep = { gfn_basics_hidden: localStorage.getItem('gfn_basics_hidden'), gfn_staff: localStorage.getItem('gfn_staff'), gfn_demo_lead: localStorage.getItem('gfn_demo_lead'), gfn_sess: localStorage.getItem('gfn_sess'), gfn_device_id: localStorage.getItem('gfn_device_id') }; // a real sign-in comes back after the demo
    localStorage.clear(); sessionStorage.clear();
    Object.keys(keep).forEach(function (k) { if (keep[k]) localStorage.setItem(k, keep[k]); });
  }

  /* ---- arrive with ?demo=<who>: sign that person in before the page builds ---- */
  function signIn(who) {
    if (!window.GFNAcct) return;
    if (who === 'visitor') { GFNAcct.signOut(); return; }
    var kind = who === 'parent' ? 'player' : who;
    GFNAcct.signInDemo(kind);
    if (who === 'parent') localStorage.setItem('gfn_fr_mode', 'parent');
    if (who === 'player') localStorage.setItem('gfn_fr_mode', 'kid');
  }
  try {
    var q = new URLSearchParams(location.search), d = q.get('demo');
    ['gfncourse', 'gfnlead', 'gfnfilm'].forEach(function (k) { var v = q.get(k); if (v) { try { v = JSON.parse(v); if (k === 'gfnlead') v = Object.assign(JSON.parse(localStorage.getItem('gfn_demo_lead') || '{}'), v); localStorage.setItem({ gfncourse: 'gfn_course', gfnlead: 'gfn_demo_lead', gfnfilm: 'gfn_film_status' }[k], JSON.stringify(v)); } catch (e) {} q.delete(k); if (!q.get('gfndemo')) history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } });
    if (q.get('gfndemo') === '1') { setOn(true); q.delete('gfndemo'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
    if (d === 'exit') { wipe(); q.delete('demo'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
    else if (d && ROLES[d]) {
      setOn(true);
      signIn(d);
      q.delete('demo');
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    }
  } catch (e) {}

  function withDemo(url, who) {
    if (!who) return url;
    var h = url.split('#'); return h[0] + (h[0].indexOf('?') < 0 ? '?' : '&') + 'demo=' + who + (h[1] ? '#' + h[1] : '');
  }
  function go(url, who) {
    var u = withDemo(url, who);
    if (window.GFNLinks) GFNLinks.go(u); else location.href = u;
  }
  function current() {
    var u = window.GFNAcct && GFNAcct.user();
    if (!u) return 'visitor';
    if (u.role === 'player') return localStorage.getItem('gfn_fr_mode') === 'parent' ? 'parent' : 'player';
    return u.role;
  }

  document.documentElement.classList.add(isOn() ? 'gfn-demo' : 'gfn-live');

  /* ---- the demo in the visitor's own team name and colors (what they typed on demo.html) ---- */
  var REAL = { full: 'Lakeland Lumberjacks', short: 'Lumberjacks', league: 'Mid-Florida Youth League' };
  function clean(s) { return String(s || '').replace(/[<>"&\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); }
  function mine() { // { full, short, squad, league, c1 }
    var L = {}; try { L = JSON.parse(localStorage.getItem('gfn_demo_lead')) || {}; } catch (e) {}
    var o = clean(L.org), t = { full: REAL.full, short: REAL.short, squad: '', league: REAL.league, c1: /^#[0-9a-f]{6}$/i.test(L.color || '') ? L.color : '' };
    if (!isOn() || !o) return t; if (L.who === 'league') { t.league = o; return t; }
    var m = o.match(/^(.*?)\s+(\d{1,2}\s?U|Varsity|JV|Freshman)$/i); t.full = m ? m[1] : o; t.squad = m ? m[2] : ''; t.short = t.full.split(' ').pop(); return t;
  }
  function crest(t) { var c = t.c1 || '#c08a00', n = t.full.split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
    return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 4 92 16v36c0 24-18 38-42 46C26 90 8 76 8 52V16z" fill="' + c + '" stroke="#111" stroke-width="5"/><text x="50" y="66" text-anchor="middle" font-family="Anton,Impact,sans-serif" font-size="44" fill="#fff" stroke="#111" stroke-width="2" paint-order="stroke">' + n + '</text></svg>'); }
  function wear() {
    var t = mine(), own = t.full !== REAL.full, pic = own || t.c1 ? crest(t) : ''; if (!isOn() || (!own && !t.c1 && t.league === REAL.league)) return;
    if (window.GFNBrand && (own || t.c1)) { var b = { on: ['store', 'room'], logo: own ? pic : undefined, name: own ? t.full : undefined, c1: t.c1 || undefined, c2: t.c1 ? '#141414' : undefined }; if (JSON.stringify(GFNBrand.get('eagles12u')) !== JSON.stringify(b)) GFNBrand.set('eagles12u', b); }
    var swap = [[/Mid-Florida Youth League/g, t.league]]; if (own) swap.push([/Lakeland Lumberjacks 12U/g, t.full + ' ' + (t.squad || '12U')], [/Lakeland Lumberjacks/g, t.full], [/Lumberjacks 12U/g, t.short + ' ' + (t.squad || '12U')], [/Lumberjacks/g, t.short]);
    function text(n) { var v = n.nodeValue; if (!/Lumberjacks|Mid-Florida Y/.test(v)) return; var p = n.parentNode && n.parentNode.nodeName; if (p === 'SCRIPT' || p === 'STYLE' || p === 'TEXTAREA') return; swap.forEach(function (s) { v = v.replace(s[0], function () { return s[1]; }); }); if (v !== n.nodeValue) n.nodeValue = v; }
    function img(e) { ['src', 'href'].forEach(function (a) { if (own && /lumberjacks\.svg/.test(e.getAttribute && e.getAttribute(a) || '')) e.setAttribute(a, pic); }); }
    function all(r) { if (r.nodeType === 3) return text(r); if (r.nodeType !== 1) return; img(r); r.querySelectorAll('img[src*="lumberjacks.svg"],image[href*="lumberjacks.svg"]').forEach(img); var w = document.createTreeWalker(r, 4), n; while ((n = w.nextNode())) text(n); }
    new MutationObserver(function (L) { L.forEach(function (m) { if (m.type === 'characterData') text(m.target); else m.addedNodes.forEach(all); }); }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    all(document.documentElement);
  }
  wear();

  window.GFNDemo = {
    on: isOn,
    /* turn the sandbox on (optionally as someone) and go somewhere */
    enter: function (who, url) {
      setOn(true); if (who) signIn(who);
      if (url) { var u = new URL(url, location.href); if (u.pathname === location.pathname && u.search === location.search) { location.hash = u.hash; location.reload(); return; } go(url); }
      else location.reload(); },
    exit: function (url) { wipe(); var u = url || location.pathname; location.href = u; },
    /* the demo login (README): any form can ask */
    isDemoLogin: function (email, pw) { return String(email).trim().toLowerCase() === 'demo@gamefilmnow.com' && String(pw) === 'demomode'; },
    as: function (who, url) { setOn(true); go(url || ROLES[who].to, who); },
    /* sign in here and stay on this page */
    here: function (who) { setOn(true); signIn(who); location.reload(); },
    team: mine,
    crest: crest, // a shield with their initials, for teams that haven't sent a logo
    unlocked: function () { return isOn() && localStorage.getItem(UNLOCK) === '1'; },
    roles: ROLES
  };

  /* ---- the floating button + panel ---- */
  function css() {
    var s = document.createElement('style');
    s.textContent = 'html.gfn-live .gd-skip,html.gfn-live .demo-skip,html.gfn-live .demo-only,html.gfn-live .demo-banner,html.gfn-live .demo-logins,html.gfn-live .demo-view,html.gfn-live .test-game{display:none!important}html.gfn-demo .live-only{display:none!important}' +
      '.gd-fab{position:fixed;right:16px;bottom:16px;z-index:300;display:flex;align-items:center;gap:.4rem;padding:.6rem .95rem;border-radius:999px;border:0;cursor:pointer;font:800 .82rem/1 system-ui,sans-serif;color:#0a0a0c;background:#ffd200;box-shadow:0 8px 26px rgba(0,0,0,.45)}' +
      'html.fr-shell .gd-fab{bottom:calc(90px + env(safe-area-inset-bottom))}@media(min-width:940px){html.fr-shell .gd-fab{bottom:18px}}' +
      '.gd-panel{position:fixed;right:16px;bottom:70px;z-index:301;width:min(380px,calc(100vw - 32px));max-height:min(78vh,680px);overflow-y:auto;background:#101218;color:#eef0f4;border:1px solid #2a2d38;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.6);font:14px/1.4 system-ui,sans-serif;display:none}' +
      'html.fr-shell .gd-panel{bottom:calc(144px + env(safe-area-inset-bottom))}@media(min-width:940px){html.fr-shell .gd-panel{bottom:72px}}' +
      '.gd-panel.open{display:block}.gd-h{display:flex;justify-content:space-between;align-items:center;padding:.9rem 1rem .5rem}.gd-h b{font-size:1rem}.gd-h button{background:none;border:0;color:#9aa0ad;font-size:1.1rem;cursor:pointer}' +
      '.gd-now{margin:0 1rem .6rem;font-size:.78rem;color:#9aa0ad}.gd-now b{color:#ffd200}' +
      '.gd-sec{padding:.3rem 1rem .8rem}.gd-sec h4{font-size:.68rem;letter-spacing:.08em;text-transform:uppercase;color:#9aa0ad;margin:.4rem 0 .45rem;font-weight:800}' +
      '.gd-roles{display:grid;grid-template-columns:1fr 1fr;gap:.4rem}.gd-roles button{all:unset;cursor:pointer;border:1px solid #2a2d38;border-radius:11px;padding:.5rem .6rem;display:flex;gap:.45rem;align-items:center}.gd-roles button:hover{border-color:#ffd200}.gd-roles button.on{border-color:#ffd200;background:rgba(255,210,0,.08)}' +
      '.gd-roles i{font-style:normal;font-size:1.15rem}.gd-roles b{display:block;font-size:.84rem}.gd-roles small{display:block;font-size:.68rem;color:#9aa0ad}' +
      '.gd-links{display:flex;flex-wrap:wrap;gap:.35rem}.gd-links button{all:unset;cursor:pointer;font-size:.78rem;font-weight:700;padding:.35rem .6rem;border-radius:999px;border:1px solid #2a2d38}.gd-links button:hover{border-color:#ffd200;color:#ffd200}' +
      '.gd-row{display:flex;justify-content:space-between;align-items:center;gap:.8rem;padding:.55rem 0;border-top:1px solid #22252f;font-size:.84rem}.gd-row small{display:block;color:#9aa0ad;font-size:.72rem}' +
      '.gd-row input{width:38px;height:22px;accent-color:#ffd200}.gd-row button{all:unset;cursor:pointer;font-size:.78rem;font-weight:800;padding:.4rem .7rem;border-radius:8px;border:1px solid #2a2d38}.gd-row button:hover{border-color:#ff6b6b;color:#ff6b6b}' +
      '.gd-tip{font-size:.72rem;color:#9aa0ad;padding:0 1rem 1rem}' +
      '.gd-skip{display:flex;flex-wrap:wrap;gap:.4rem;justify-content:center;align-items:center;margin-top:1rem;padding:.8rem;border:1px dashed rgba(255,210,0,.55);border-radius:12px;background:rgba(255,210,0,.05)}.gd-skip>span{flex-basis:100%;text-align:center;font-size:.76rem;font-weight:800;color:#ffd200}.gd-skip button{cursor:pointer;font:800 .8rem system-ui,sans-serif;padding:.5rem .8rem;border-radius:9px;border:1px solid rgba(255,210,0,.5);background:transparent;color:inherit}.gd-skip button:hover{background:#ffd200;color:#0a0a0c}';
    document.head.appendChild(s);
  }
  function panel() {
    var now = current(), gfn = typeof GFN !== 'undefined';
    var p = document.createElement('div'); p.className = 'gd-panel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Demo controls');
    p.innerHTML = '<div class="gd-h"><b>🎬 Demo mode</b><button data-x aria-label="Close">✕</button></div>' +
      (localStorage.getItem('gfn_staff') ? '' : '<div class="gd-links" style="margin:.2rem 1rem .8rem"><button data-go="https://app.mygamefilmnow.com/demo.html">Your demo course</button><button data-go="https://app.mygamefilmnow.com/demo.html#book">Book the call</button></div>') +
      '<p class="gd-now">You are: <b>' + ROLES[now].icon + ' ' + ROLES[now].label + '</b>. Tap anyone to become them — no password, no card.</p>' +
      '<div class="gd-sec"><h4>Be someone</h4><div class="gd-roles">' + Object.keys(ROLES).filter(function (k) { return k !== 'grandma'; }).map(function (k) { var r = ROLES[k];
        return '<button data-as="' + k + '" class="' + (k === now ? 'on' : '') + '"><i>' + r.icon + '</i><span><b>' + r.label + '</b><small>' + r.sub + '</small></span></button>'; }).join('') + '</div></div>' +
      PAGES.map(function (g) { return '<div class="gd-sec"><h4>Jump to · ' + g[0] + '</h4><div class="gd-links">' + g[1].map(function (l) {
        return '<button data-go="' + l[1] + '" data-who="' + (l[2] || '') + '">' + l[0] + '</button>'; }).join('') + '</div></div>'; }).join('') +
      '<div class="gd-sec">' +
      (gfn ? '<div class="gd-row"><div>🔓 Unlock every game<small>Skip all paywalls in the store</small></div><input type="checkbox" id="gdUnlock"' + (GFNDemo.unlocked() ? ' checked' : '') + '></div>' : '') +
      '<div class="gd-row"><div>↺ Reset the demo<small>Clears purchases, messages and posts on this site</small></div><button id="gdReset">Reset</button></div>' +
      '<div class="gd-row"><div>🚪 Exit demo mode<small>Wipes the sandbox and shows the live site</small></div><button id="gdExit">Exit</button></div></div>' +
      '<p class="gd-tip">This is a sandbox — nothing here is real or saved. Checkout never charges. Jump links that need a person (Coach, Scout…) sign you in as them.</p>';
    document.body.appendChild(p);
    var fab = document.createElement('button'); fab.className = 'gd-fab'; fab.type = 'button'; fab.textContent = 'Demo'; fab.setAttribute('aria-label', 'Demo controls');
    document.body.appendChild(fab);
    fab.onclick = function () { p.classList.toggle('open'); };
    p.querySelector('[data-x]').onclick = function () { p.classList.remove('open'); };
    p.querySelectorAll('[data-as]').forEach(function (b) { b.onclick = function () { GFNDemo.as(b.dataset.as); }; });
    p.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () {
      var who = b.dataset.who; // only switch person when the page needs one this person can't open
      if (who && (who === now || (who === 'player' && (now === 'coach' || now === 'admin')) || (who === 'coach' && now === 'admin') || (who === 'scout' && now === 'admin'))) who = '';
      go(b.dataset.go, who); }; });
    var un = p.querySelector('#gdUnlock'); if (un) un.onchange = function () { localStorage.setItem(UNLOCK, un.checked ? '1' : '0'); location.reload(); };
    p.querySelector('#gdReset').onclick = function () { if (!confirm('Reset the demo on this site? Purchases, messages and posts go back to the start.')) return; wipe(); setOn(true); location.reload(); };
    p.querySelector('#gdExit').onclick = function () { if (!confirm('Leave demo mode? Everything you did in the sandbox is cleared.')) return; GFNDemo.exit(); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') p.classList.remove('open'); });
  }
  function load(f) { if (!BASE || document.querySelector('script[data-kit="' + f + '"]')) return; var s = document.createElement('script'); s.src = BASE + f + '?v=11'; s.defer = true; s.dataset.kit = f; document.head.appendChild(s); }
  function ui() {
    load('staff.js'); load('walk.js'); load('help.js'); load('tips.js');
    if (!isOn() || document.querySelector('.gd-fab')) return;
    css(); if (!/\/cutter\//.test(location.pathname)) panel(); load('guide.js');
  }
  if (!isOn()) { var c0 = document.createElement('style'); document.head.appendChild(c0); c0.textContent = 'html.gfn-live .gd-skip,html.gfn-live .demo-skip,html.gfn-live .demo-only,html.gfn-live .demo-banner,html.gfn-live .demo-logins,html.gfn-live .demo-view,html.gfn-live .test-game{display:none!important}'; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui); else ui();
})();
