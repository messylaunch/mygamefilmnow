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
