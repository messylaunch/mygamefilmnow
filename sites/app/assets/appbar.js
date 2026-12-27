/* ============================================================
   GameFilmNow — when the site is on a phone's home screen, it
   behaves like an app: the menu sits at the bottom, under the thumb.
   In a normal browser nothing changes and the top menu stays.

   The buttons come from the top menu itself (GFN.header), so each
   person sees the same places in both.
   Look at it without installing: add ?app=1 to any page (?app=0 stops).
   ============================================================ */
(function () {
  var q = (location.search.match(/[?&]app=([01])/) || [])[1]; if (q) q === '1' ? sessionStorage.setItem('gfn_app', '1') : sessionStorage.removeItem('gfn_app');
  if (!(matchMedia('(display-mode: standalone)').matches || navigator.standalone || sessionStorage.getItem('gfn_app') === '1')) return;
  var I = { index: '<path d="M4 11 12 4l8 7v9H4z"/>', account: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>', film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14M16 5v14M3 12h18"/>', crew: '<rect x="3" y="7" width="12" height="10" rx="2"/><path d="m15 11 6-3v8l-6-3"/>',
    coach: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-4 2.6-6 6-6s6 2 6 6M16 5.2a3.2 3.2 0 0 1 0 5.8M17.5 14.4c2.2.7 3.5 2.6 3.5 5.6"/>', league: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 20h8"/>', scout: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4.5 4.5"/>', staff: '<path d="M12 3 4.5 6v5.5c0 4.6 3 8 7.5 9.5 4.5-1.5 7.5-4.9 7.5-9.5V6z"/>',
    demo: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-4 2.6-6 6-6s6 2 6 6M16 5.2a3.2 3.2 0 0 1 0 5.8M17.5 14.4c2.2.7 3.5 2.6 3.5 5.6"/>', me: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c0-4 3-6.3 7-6.3s7 2.3 7 6.3"/>', more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>' };
  var SHORT = { 'Find a game': 'Games', 'For teams and leagues': 'For teams', 'My film jobs': 'My jobs' };
  var css = document.createElement('style');
  css.textContent = '.ab{display:none}@media(max-width:840px){html.gfn-app .ab{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:120;background:rgba(14,14,17,.96);backdrop-filter:blur(14px);border-top:1px solid var(--line);padding:5px 6px calc(6px + env(safe-area-inset-bottom))}html.gfn-app .nav-toggle{display:none}html.gfn-app body{padding-bottom:calc(72px + env(safe-area-inset-bottom))}' +
    '.ab>a,.ab>button{all:unset;box-sizing:border-box;cursor:pointer;flex:1;min-width:0;min-height:52px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border-radius:12px;color:#a9afbb;font:700 .74rem/1.1 var(--font);text-align:center;-webkit-tap-highlight-color:transparent}.ab svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}.ab .on{color:var(--yellow)}.ab>:active{background:var(--yellow-dim)}.ab>:focus-visible{outline:2px solid var(--yellow);outline-offset:-3px}' +
    'html.gfn-app .gh-fab,html.gfn-app .gd-fab{bottom:calc(80px + env(safe-area-inset-bottom))!important}.ab-more{position:fixed;left:8px;right:8px;bottom:calc(74px + env(safe-area-inset-bottom));z-index:121;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:.4rem;box-shadow:0 -10px 50px rgba(0,0,0,.6)}.ab-more[hidden]{display:none}.ab-more a,.ab-more button{all:unset;box-sizing:border-box;cursor:pointer;display:block;width:100%;padding:.95rem 1rem;border-radius:10px;font-weight:700;color:var(--ink)}.ab-more a:active,.ab-more button:active{background:var(--surface-2)}}' +
    'html.gfn-app body{-webkit-user-select:none;user-select:none}html.gfn-app :is(input,textarea,p,h1,h2,.selectable){-webkit-user-select:text;user-select:text}';
  document.head.appendChild(css); document.documentElement.classList.add('gfn-app');
  var bar, box;
  function icon(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (I[k] || I.index) + '</svg>'; }
  function key(a) { return ((a.getAttribute('href') || '').match(/([\w-]+)\.html/) || [])[1]; }
  function draw() {
    var nav = document.querySelector('.site-header .nav-links'); if (!nav || nav._ab) return; nav._ab = 1;
    if (bar) { bar.remove(); box.remove(); }
    var main = [].slice.call(nav.querySelectorAll(':scope>a')), rest = [].slice.call(nav.querySelectorAll('.nav-drop>a,.nav-drop>button')), sign = document.querySelector('.site-header .nav-signin'), max = rest.length ? 4 : 5;
    rest = main.slice(max).concat(rest); main = main.slice(0, max);
    bar = document.createElement('nav'); bar.className = 'ab'; bar.setAttribute('aria-label', 'App');
    main.forEach(function (a) { var b = document.createElement('a'); b.href = a.href; b.innerHTML = icon(key(a)); b.appendChild(document.createTextNode(SHORT[a.textContent.trim()] || a.textContent.replace(/\s*\(\d+\)/, '').trim())); if (a.classList.contains('active')) { b.className = 'on'; b.setAttribute('aria-current', 'page'); } bar.appendChild(b); });
    if (sign) { var s = document.createElement('button'); s.type = 'button'; s.innerHTML = icon('me') + 'Sign in'; s.onclick = function () { sign.click(); }; bar.appendChild(s); }
    box = document.createElement('div'); box.className = 'ab-more'; box.hidden = true;
    if (rest.length) {
      rest.forEach(function (x) { var c = x.cloneNode(true); c.removeAttribute('class'); if (x.tagName === 'BUTTON') { c.removeAttribute('onclick'); c.onclick = function () { x.click(); }; } box.appendChild(c); });
      var m = document.createElement('button'); m.type = 'button'; m.setAttribute('aria-expanded', 'false'); m.innerHTML = icon('more') + 'More';
      m.onclick = function (e) { e.stopPropagation(); box.hidden = !box.hidden; m.setAttribute('aria-expanded', String(!box.hidden)); }; bar.appendChild(m);
      document.addEventListener('click', function (e) { if (!box.contains(e.target)) { box.hidden = true; m.setAttribute('aria-expanded', 'false'); } });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) { box.hidden = true; m.focus(); } });
    }
    document.body.appendChild(box); document.body.appendChild(bar);
  }
  function go() { draw(); new MutationObserver(draw).observe(document.getElementById('hdr') || document.body, { childList: true, subtree: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

/* ============================================================
   The bell. Anyone signed in to the store gets the same bell the
   Film Room has, top right, with their own list (GFNNotify in notify.js):
     a fan or parent  games they follow, recordings, receipts
     a scout          replies from parents, new tape from players on their board
     a coach          questions, homework and film (the links open the player app)
   Staff, league and owner accounts work from the Staff Desk inbox, so they get no bell.
   ============================================================ */
(function () {
  function user() { try { return window.GFNAcct && GFNAcct.user(); } catch (e) { return null; } }
  function who(u) { var A = {}; try { A = GFNAcct.access(u) || {}; } catch (e) {}
    if (A.admin || A.league || A.crew) return ''; return A.scout ? 'scout' : A.coach ? 'coach' : 'fan'; }
  function need(cb) { if (window.GFNNotify && GFNNotify.html) return cb();
    var s = document.createElement('script'); s.src = 'assets/notify.js'; s.onload = cb; document.head.appendChild(s); }
  function ctx(role, u) {
    var c = { kid: '', parent: '', extra: [] };
    if (role === 'scout' && window.GFNScoutMsg) try { GFNScoutMsg.all().filter(function (t) { return t.unread && t.unread.scout; }).forEach(function (t) {
      c.extra.push({ id: 'th-' + t.id, live: 1, k: 'scout', i: '💬', n: 1, t: (t.parent || 'A parent') + ' wrote back.', d: 'About ' + (t.player || 'a player') + '.', w: 'new', go: ['Read it', 'scout.html#messages'] }); }); } catch (e) {}
    return c; }
  /* a coach's list points into the player app, which is another site */
  function fix(root, role) { if (role !== 'coach') return; root.querySelectorAll('a.notif').forEach(function (a) { var h = a.getAttribute('href') || ''; if (/^https?:/.test(h)) return;
    h = 'https://team.mygamefilmnow.com/' + h; a.setAttribute('href', (window.GFNLinks && GFNLinks.route && GFNLinks.route(h)) || h); }); }
  function css() { if (document.getElementById('gfnBellCss')) return; var st = document.createElement('style'); st.id = 'gfnBellCss';
    st.textContent = '.nav-bell{order:9;flex:none;position:relative;width:44px;height:44px;border-radius:50%;border:1px solid var(--line,rgba(255,255,255,.14));background:var(--surface-2,rgba(255,255,255,.06));color:inherit;font-size:1.05rem;cursor:pointer;display:grid;place-items:center;margin-left:.6rem}' +
      '.nav-bell .dot{position:absolute;top:-3px;right:-3px;min-width:19px;height:19px;padding:0 5px;border-radius:999px;background:#ef4444;color:#fff;font:800 .68rem/19px var(--font,system-ui);text-align:center}' +
      '.gfn-nb-back{position:fixed;inset:0;z-index:998;background:rgba(0,0,0,.45)}.gfn-nb{position:fixed;z-index:999;top:64px;right:max(12px,calc((100vw - 1180px)/2));width:min(400px,calc(100vw - 24px));max-height:min(78vh,640px);display:flex;flex-direction:column;background:var(--surface,#14161b);color:var(--ink,#fff);border:1px solid var(--line,rgba(255,255,255,.12));border-radius:18px;box-shadow:0 24px 60px rgba(0,0,0,.55);overflow:hidden}' +
      '.gfn-nb-head{display:flex;align-items:center;justify-content:space-between;padding:.8rem 1.1rem;border-bottom:1px solid var(--line,rgba(255,255,255,.1))}.gfn-nb-head h3{font-family:var(--display,Anton,Impact,sans-serif);font-weight:400;letter-spacing:.06em;text-transform:uppercase;font-size:1.05rem;margin:0}' +
      '.gfn-nb-head button{width:40px;height:40px;border:none;background:none;color:var(--muted,#9aa3b2);font-size:1.15rem;cursor:pointer}.gfn-nb-body{overflow-y:auto;-webkit-overflow-scrolling:touch}' +
      '@media(max-width:820px){.nav-bell{order:0;margin-left:auto;margin-right:.5rem}.app-nav .nav-signin~.nav-bell{margin-left:.5rem}}' +
      '@media(max-width:560px){.gfn-nb{top:auto;left:0;right:0;bottom:0;width:auto;max-height:82vh;border-radius:20px 20px 0 0;border-bottom:none;padding-bottom:env(safe-area-inset-bottom)}}';
    document.head.appendChild(st); }
  function close() { ['gfnNb', 'gfnNbBack'].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove(); }); var b = document.querySelector('.nav-bell'); if (b) { b.setAttribute('aria-expanded', 'false'); } }
  function open(role, u, bell) {
    close(); var c = ctx(role, u), set = role === 'fan' ? 'account.html#notifications' : '';
    var back = document.createElement('div'); back.id = 'gfnNbBack'; back.className = 'gfn-nb-back'; back.onclick = close;
    var box = document.createElement('div'); box.id = 'gfnNb'; box.className = 'gfn-nb'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Notifications');
    box.innerHTML = '<div class="gfn-nb-head"><h3>Notifications</h3><button type="button" aria-label="Close">✕</button></div><div class="gfn-nb-body">' + GFNNotify.html(role, c, set) + '</div>';
    document.body.appendChild(back); document.body.appendChild(box); fix(box, role);
    box.querySelector('.gfn-nb-head button').onclick = function () { close(); bell.focus(); };
    GFNNotify.wireFeed(box, role, c, function (n) { badge(bell, n); fix(box, role); }, set);
    bell.setAttribute('aria-expanded', 'true'); box.querySelector('.gfn-nb-head button').focus();
  }
  function badge(bell, n) { var d = bell.querySelector('.dot'); if (d) d.remove(); if (n) bell.insertAdjacentHTML('beforeend', '<span class="dot">' + n + '</span>'); bell.setAttribute('aria-label', 'Notifications' + (n ? ', ' + n + ' new' : '')); }
  function draw() {
    var nav = document.querySelector('.app-nav .nav'); if (!nav || nav.querySelector('.nav-bell')) return;
    var u = user(), role = u ? who(u) : ''; if (!role) return;
    css(); var bell = document.createElement('button'); bell.type = 'button'; bell.className = 'nav-bell'; bell.textContent = '🔔'; bell.setAttribute('aria-label', 'Notifications'); bell.setAttribute('aria-expanded', 'false');
    var tog = nav.querySelector('.nav-toggle'); nav.insertBefore(bell, tog || null);
    need(function () { badge(bell, GFNNotify.unread(role, ctx(role, u))); bell.onclick = function () { open(role, u, bell); }; });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.getElementById('gfnNb')) { close(); var b = document.querySelector('.nav-bell'); if (b) b.focus(); } });
  function go() { draw(); var h = document.getElementById('hdr'); if (h) new MutationObserver(draw).observe(h, { childList: true, subtree: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
