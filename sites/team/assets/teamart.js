/* ============================================================
   GameFilmNow — team art (store + player app, same file in both)

   Every team gets a picture that moves behind its cards and pages:
   1. its own picture or short video (Team look), or
   2. the one that goes with its name (Lumberjacks, Rams, Storm…), or
   3. a night football field lit in its own colors.

   A dark overlay always sits between the art and the words.
   Clips play only while they're on screen. A clip plays once
   and rests. The big one on a team page keeps going and has a pause
   button. Phones set to reduce motion or save data get the still.

   GFNArt.layer(team, 'card'|'hero'|'half'|'page')  → the art, as HTML
   GFNArt.match(home, away)                          → both teams' art, split
   GFNArt.name(team)                                 → { town, nick, level }
   ============================================================ */
window.GFNArt = (function () {
  var DIR = 'assets/art/';
  /* name → file, and where the faces are (so a short card doesn't cut them off) */
  var LIB = [[/lumberjacks/i, 'lumberjacks', '62%', '14%'], [/cardinals/i, 'cardinals', '70%', '22%'], [/storm/i, 'storm', '66%', '12%'],
    [/\brams\b/i, 'rams', '68%', '16%'], [/^(?!.*ridge).*raiders/i, 'pcraiders', '68%', '24%']];
  var TWO = /^(red|black|blue|gold|golden|green|white|silver|purple|crimson|fighting|flying|mighty|wild|lady|war|sun|river|thunder|storm|night|sea|sand)$/i;
  var still = function () { return matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''))) || localStorage.getItem('gfn_still') === '1'; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hex(c, d) { return /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : d; }

  /* "Lake Wales Hornets 10U" → Lake Wales / Hornets / 10U, so long names never break in a bad spot */
  function name(t) {
    var s = String((t && t.name) || t || '').trim(), m = s.match(/\s+(\d{1,2}U)$/i), level = (t && t.squad) || (m ? m[1] : '');
    if (m) s = s.slice(0, m.index);
    var w = s.split(/\s+/), n = w.length > 2 && TWO.test(w[w.length - 2]) ? 2 : 1;
    if (w.length === 2 && w[0].length < 3) return { town: '', nick: s, level: level }; // "TB Cardinals"
    return w.length < 2 ? { town: '', nick: s, level: level } : { town: w.slice(0, -n).join(' '), nick: w.slice(-n).join(' '), level: level };
  }

  /* a team's own short video, kept on this device until GameFilmNow publishes it */
  var mine = {};
  function db(mode, fn) { return new Promise(function (ok) { try { var r = indexedDB.open('gfn_art', 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('v'); };
    r.onsuccess = function () { var q = fn(r.result.transaction('v', mode).objectStore('v')); q.onsuccess = function () { ok(q.result); }; q.onerror = function () { ok(null); }; };
    r.onerror = function () { ok(null); }; } catch (e) { ok(null); } }); }
  function ownVideo(id) { return db('readonly', function (s) { return s.get(id); }).then(function (b) { if (b) mine[id] = mine[id] || URL.createObjectURL(b); return mine[id] || null; }); }
  function setVideo(id, blob) { if (blob === undefined) return Promise.resolve(); if (mine[id]) { URL.revokeObjectURL(mine[id]); delete mine[id]; } return db('readwrite', function (s) { return blob ? s.put(blob, id) : s.delete(id); }).then(function () { return blob ? ownVideo(id) : null; }); }

  function of(t) {
    var b = (t && t.id && window.GFNBrand && GFNBrand.get(t.id)) || {}, l = LIB.filter(function (x) { return x[0].test((t && t.name) || ''); })[0];
    var safe = function (u) { return /^(data:image\/|\/api\/brand\?|https:\/\/)/.test(u || '') ? u : ''; };
    if (b.photo || b.video) return { img: safe(b.photo), small: safe(b.photo), video: b.video === 'here' ? '' : safe(b.video), local: b.video === 'here' ? t.id : '', x: '50%', y: '30%', own: true };
    if (l) return { img: DIR + l[1] + '.webp', small: DIR + l[1] + '-s.webp', video: DIR + l[1] + '.mp4', x: l[2], y: l[3] };
    return { img: DIR + 'field.webp', small: DIR + 'field-s.webp', video: DIR + 'field.mp4', x: '50%', y: '46%', tint: true };
  }

  function layer(t, kind) {
    css(); var a = of(t), big = kind === 'hero' || kind === 'page', c1 = hex(t && t.c1, '#ffd200'), c2 = hex(t && t.c2, '#14141a');
    return '<span class="ta ta-' + kind + (a.tint ? ' ta-tint' : '') + '" aria-hidden="true" style="--t1:' + c1 + ';--t2:' + c2 + ';--ax:' + a.x + ';--ay:' + a.y + '">' +
      (a.img ? '<img alt="" ' + (big ? '' : 'loading="lazy" ') + 'src="' + esc(big ? a.img : a.small) + '">' : '') +
      (a.video || a.local ? '<video muted playsinline preload="none" tabindex="-1" data-art="' + esc(a.video) + '"' + (a.local ? ' data-mine="' + esc(a.local) + '"' : '') + '></video>' : '') + '</span>';
  }
  function match(a, b, mid) {
    return '<span class="tm" aria-hidden="true"><span class="tm-a">' + layer(a, 'half') + '</span><span class="tm-b">' + layer(b, 'half') + '</span><i class="tm-s"></i></span>' + (mid || '');
  }
  function side(t, logo, right) { var n = name(t); return '<span class="tm-t' + (right ? ' r' : '') + '"><span class="tm-l">' + logo + '</span><span><small>' + esc(n.town) + '</small><b>' + esc(n.nick) + '</b></span></span>'; }

  /* ---------- playing: nearest to the middle of the screen first, a few at a time ---------- */
  var seen = new Set(), done = new WeakMap(), io, tick;
  function wake() {
    if (still() || document.hidden) return;
    var mid = innerHeight / 2, live = Array.from(seen).filter(function (v) { return v.isConnected; }).sort(function (a, b) { return gap(a) - gap(b); }), max = innerWidth < 700 ? 3 : 6;
    function gap(v) { var r = v.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - mid); }
    live.forEach(function (v, i) { var loops = v.dataset.loop; if (i >= max) { if (loops) v.pause(); return; } if (loops || !done.get(v)) play(v); });
  }
  function play(v) {
    if (v.dataset.mine && !v.src) { var id = v.dataset.mine; delete v.dataset.mine; return ownVideo(id).then(function (u) { if (u) { v.src = u; play(v); } }); }
    if (!v.src) { if (!v.dataset.art) return; v.src = v.dataset.art; }
    if (!v.paused) return; done.set(v, 1); v.muted = true; var p = v.play(); if (p) p.then(function () { v.classList.add('on'); }, function () { done.delete(v); });
  }
  function look(root) {
    (root.querySelectorAll ? root.querySelectorAll('video[data-art]') : []).forEach(function (v) {
      if (v._a) return; v._a = 1; var box = v.parentNode, big = /ta-hero/.test(box.className); if (big) { v.loop = true; v.dataset.loop = 1; }
      io.observe(box); if (big) stopper(box);
      var card = box.closest('a'); if (card) card.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && !still()) play(v); });
    });
  }
  function stopper(box) { // the big moving picture can always be stopped, and it stays stopped
    var host = box.parentNode; if (!box.classList.contains('ta-hero') || host.querySelector('.ta-stop') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var b = document.createElement('button'), off = function () { return localStorage.getItem('gfn_still') === '1'; };
    b.type = 'button'; b.className = 'ta-stop'; function draw() { b.innerHTML = off() ? '<i class="go"></i>' : '<i></i>'; b.setAttribute('aria-label', off() ? 'Play the moving picture' : 'Stop the moving picture'); b.title = b.getAttribute('aria-label'); }
    b.onclick = function () { if (off()) { localStorage.removeItem('gfn_still'); wake(); } else { localStorage.setItem('gfn_still', '1'); document.querySelectorAll('.ta video').forEach(function (v) { v.pause(); }); } draw(); };
    draw(); (matchMedia('(max-width:760px)').matches && host.querySelector('.team-actions') || host).appendChild(b);
  }
  function start() {
    if (!window.IntersectionObserver) return;
    io = new IntersectionObserver(function (es) { es.forEach(function (e) { var v = e.target.querySelector('video'); if (!v) return; if (e.isIntersecting) seen.add(v); else { seen.delete(v); done.delete(v); v.pause(); } }); clearTimeout(tick); tick = setTimeout(wake, 120); }, { threshold: .45 });
    look(document);
    new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) look(n); }); }); }).observe(document.body, { childList: true, subtree: true });
    addEventListener('scroll', function () { clearTimeout(tick); tick = setTimeout(wake, 160); }, { passive: true }); document.addEventListener('visibilitychange', wake);
  }

  function css() {
    if (document.getElementById('taCss')) return; var s = document.createElement('style'); s.id = 'taCss';
    s.textContent = '.ta,.ta img,.ta video{position:absolute;inset:0;width:100%;height:100%;display:block}.ta{overflow:hidden;pointer-events:none;isolation:isolate;z-index:0;background:radial-gradient(120% 120% at 80% 10%,color-mix(in srgb,var(--t1) 34%,#0a0a0c),#0a0a0c 70%)}' +
      '.ta img,.ta video{object-fit:cover;object-position:var(--ax) var(--ay);max-width:none}.ta video{opacity:0;transition:opacity .35s}.ta video.on{opacity:1}' +
      /* no picture of their own: the field, lit in the team's colors */
      '.ta-tint::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(115deg,var(--t1),var(--t2));mix-blend-mode:color;opacity:.85}.ta-tint img,.ta-tint video{filter:contrast(1.1) brightness(1.15)}' +
      /* the dark overlay */
      '.ta::after{content:"";position:absolute;inset:0;z-index:2}' +
      '.ta-card::after{background:linear-gradient(90deg,#0b0b0e 0,rgba(11,11,14,.94) 30%,rgba(11,11,14,.62) 56%,rgba(11,11,14,.1) 84%),linear-gradient(0deg,rgba(11,11,14,.55),transparent 55%)}' +
      '.ta-card img,.ta-card video{left:15%}' +
      '.ta-half::after{background:linear-gradient(0deg,rgba(8,8,10,.96) 4%,rgba(8,8,10,.72) 30%,rgba(8,8,10,.08) 66%,rgba(8,8,10,.35))}' +
      '.ta-page{--b:var(--bg,#0a0a0c)}.ta-page::after{background:linear-gradient(90deg,color-mix(in srgb,var(--b) 92%,transparent) 10%,color-mix(in srgb,var(--b) 55%,transparent) 55%,color-mix(in srgb,var(--b) 22%,transparent)),linear-gradient(0deg,var(--b),transparent 62%)}' +
      '.ta-hero{left:26%;width:74%;-webkit-mask-image:linear-gradient(90deg,transparent,#000 46%);mask-image:linear-gradient(90deg,transparent,#000 46%)}.ta-hero::after{background:linear-gradient(0deg,rgba(10,10,12,.72),transparent 45%),linear-gradient(90deg,rgba(10,10,12,.55),transparent 50%)}' +
      '@media(max-width:760px){.ta-hero{left:0;width:100%;top:104px;height:calc(100% - 104px);-webkit-mask-image:linear-gradient(180deg,transparent,#000 46%);mask-image:linear-gradient(180deg,transparent,#000 46%)}.ta-hero::after{background:linear-gradient(0deg,rgba(10,10,12,.95) 6%,rgba(10,10,12,.25) 44%,transparent 60%)}}' +
      '@media(max-width:760px){.team-actions .ta-stop{top:auto;right:-10px;bottom:100%}}.ta-stop{position:absolute;right:12px;top:12px;z-index:3;width:44px;height:44px;padding:0;border:0;background:none;display:grid;place-items:center;cursor:pointer;opacity:.75}.ta-stop:hover,.ta-stop:focus-visible{opacity:1}.ta-stop i{width:30px;height:30px;border-radius:50%;background:rgba(10,10,12,.7);border:1px solid rgba(255,255,255,.35);display:grid;place-items:center}' +
      '.ta-stop i:before{content:"";width:9px;height:10px;border:solid #fff;border-width:0 3px}.ta-stop i.go:before{border-width:5px 0 5px 9px;border-color:transparent transparent transparent #fff;width:0;height:0;margin-left:3px}' +
      /* two teams, split on a slant */
      '.tm,.tm-a,.tm-b{position:absolute;inset:0;overflow:hidden}.tm-a{clip-path:polygon(0 0,57% 0,43% 100%,0 100%)}.tm-b{clip-path:polygon(57% 0,100% 0,100% 100%,43% 100%)}.tm-a .ta{width:57%}.tm-b .ta{left:43%;width:57%}.tm-s{position:absolute;inset:0;background:var(--yellow,#ffd200);clip-path:polygon(57% 0,calc(57% + 4px) 0,calc(43% + 4px) 100%,43% 100%)}' +
      '.tm-t{display:flex;align-items:center;gap:.42rem;min-width:0;color:#fff;text-align:left}.tm-t.r{flex-direction:row-reverse;text-align:right}.tm-l{width:46px;height:46px;flex:none;filter:drop-shadow(0 4px 10px rgba(0,0,0,.6))}.tm-l svg{width:100%;height:100%}.tm-t>span:last-child{min-width:0}.tm-t small{display:block;font:600 .74rem/1.2 var(--font);color:#d7dbe3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tm-t b{display:block;font:400 1.08rem/1.15 var(--display);text-transform:uppercase;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}';
    document.head.appendChild(s);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  return { layer: layer, match: match, side: side, name: name, of: of, setVideo: setVideo, ownVideo: ownVideo, esc: esc };
})();
