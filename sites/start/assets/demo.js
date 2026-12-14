/* ============================================================
   GameFilmNow — Demo kit (same file in start/, app/, team/)

   For showing the product to people: a floating "🎬 Demo" button on every
   page. One tap signs you in as any demo person and takes you to the right
   page — no passwords, no card. Also: unlock every game (skip paywalls) and
   reset the demo.

   Links carry ?demo=<who>; this file signs that person in on arrival, so it
   works across the three sites. Load it right AFTER account.js (before the
   page's own scripts), so pages see the signed-in person.
   Remove this file (and its script tags) when the real logins go live.
   ============================================================ */
(function () {
  var ROLES = {
    visitor: { icon: '👋', label: 'New visitor', sub: 'signed out — browse & buy',  to: 'https://app.mygamefilmnow.com/index.html' },
    fan:     { icon: '🎟️', label: 'Fan',          sub: 'John — owns 1 game',          to: 'https://app.mygamefilmnow.com/account.html' },
    player:  { icon: '🏈', label: 'Player',       sub: 'Zach #17 — the Film Room',    to: 'https://team.mygamefilmnow.com/index.html' },
    parent:  { icon: '👪', label: 'Parent',       sub: 'Maria — Zach\'s mom',         to: 'https://team.mygamefilmnow.com/parent.html' },
    coach:   { icon: '📋', label: 'Coach',        sub: 'Coach Mike — Eagles 12U',     to: 'https://team.mygamefilmnow.com/coach.html' },
    scout:   { icon: '🔭', label: 'Scout',        sub: 'T. Alvarez — verified',       to: 'https://app.mygamefilmnow.com/scout.html' },
    admin:   { icon: '🛠️', label: 'Admin',        sub: 'GameFilmNow staff',           to: 'https://app.mygamefilmnow.com/admin.html' }
  };
  var PAGES = [
    ['Store', [
      ['🏠 Browse games', 'https://app.mygamefilmnow.com/index.html'],
      ['🎬 Full test game (44 plays)', 'https://app.mygamefilmnow.com/game.html?id=g2'],
      ['🦅 Team page', 'https://app.mygamefilmnow.com/team.html?id=eagles12u'],
      ['⭐ Player profile', 'https://app.mygamefilmnow.com/player.html?p=zach-riddle'],
      ['🏆 Tournament + bracket', 'https://app.mygamefilmnow.com/tournament.html'],
      ['📋 Coach Tools', 'https://app.mygamefilmnow.com/coach.html', 'coach'],
      ['🔭 Scout Desk', 'https://app.mygamefilmnow.com/scout.html', 'scout'],
      ['🛠️ Admin', 'https://app.mygamefilmnow.com/admin.html', 'admin']]],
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
  var UNLOCK = 'gfn_demo_unlock';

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
    if (d && ROLES[d]) {
      signIn(d);
      q.delete('demo');
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    }
  } catch (e) {}

  function withDemo(url, who) {
    if (!who) return url;
    return url + (url.indexOf('?') < 0 ? '?' : '&') + 'demo=' + who;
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

  window.GFNDemo = {
    as: function (who, url) { go(url || ROLES[who].to, who); },
    /* sign in here and stay on this page */
    here: function (who) { signIn(who); location.reload(); },
    unlocked: function () { return localStorage.getItem(UNLOCK) === '1'; },
    roles: ROLES
  };

  /* ---- the floating button + panel ---- */
  function css() {
    var s = document.createElement('style');
    s.textContent = '.gd-fab{position:fixed;right:16px;bottom:16px;z-index:300;display:flex;align-items:center;gap:.4rem;padding:.6rem .95rem;border-radius:999px;border:0;cursor:pointer;font:800 .82rem/1 system-ui,sans-serif;color:#0a0a0c;background:#ffd200;box-shadow:0 8px 26px rgba(0,0,0,.45)}' +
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
      '<p class="gd-now">You are: <b>' + ROLES[now].icon + ' ' + ROLES[now].label + '</b>. Tap anyone to become them — no password, no card.</p>' +
      '<div class="gd-sec"><h4>Be someone</h4><div class="gd-roles">' + Object.keys(ROLES).map(function (k) { var r = ROLES[k];
        return '<button data-as="' + k + '" class="' + (k === now ? 'on' : '') + '"><i>' + r.icon + '</i><span><b>' + r.label + '</b><small>' + r.sub + '</small></span></button>'; }).join('') + '</div></div>' +
      PAGES.map(function (g) { return '<div class="gd-sec"><h4>Jump to · ' + g[0] + '</h4><div class="gd-links">' + g[1].map(function (l) {
        return '<button data-go="' + l[1] + '" data-who="' + (l[2] || '') + '">' + l[0] + '</button>'; }).join('') + '</div></div>'; }).join('') +
      '<div class="gd-sec">' +
      (gfn ? '<div class="gd-row"><div>🔓 Unlock every game<small>Skip all paywalls in the store</small></div><input type="checkbox" id="gdUnlock"' + (GFNDemo.unlocked() ? ' checked' : '') + '></div>' : '') +
      '<div class="gd-row"><div>↺ Reset the demo<small>Clears purchases, messages and posts on this site</small></div><button id="gdReset">Reset</button></div></div>' +
      '<p class="gd-tip">Checkout never charges: tap Pay with any card. Jump links that need a person (Coach, Scout…) sign you in as them.</p>';
    document.body.appendChild(p);
    var fab = document.createElement('button'); fab.className = 'gd-fab'; fab.type = 'button'; fab.innerHTML = '🎬 Demo'; fab.setAttribute('aria-label', 'Demo controls');
    document.body.appendChild(fab);
    fab.onclick = function () { p.classList.toggle('open'); };
    p.querySelector('[data-x]').onclick = function () { p.classList.remove('open'); };
    p.querySelectorAll('[data-as]').forEach(function (b) { b.onclick = function () { GFNDemo.as(b.dataset.as); }; });
    p.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () {
      var who = b.dataset.who; // only switch person when the page needs one this person can't open
      if (who && (who === now || (who === 'player' && (now === 'coach' || now === 'admin')) || (who === 'coach' && now === 'admin') || (who === 'scout' && now === 'admin'))) who = '';
      go(b.dataset.go, who); }; });
    var un = p.querySelector('#gdUnlock'); if (un) un.onchange = function () { localStorage.setItem(UNLOCK, un.checked ? '1' : '0'); location.reload(); };
    p.querySelector('#gdReset').onclick = function () { if (!confirm('Reset the demo on this site? Purchases, messages and posts go back to the start.')) return; localStorage.clear(); sessionStorage.clear(); location.reload(); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') p.classList.remove('open'); });
  }
  function ui() { if (document.querySelector('.gd-fab')) return; css(); panel(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui); else ui();
})();
