/* ============================================================
   GameFilmNow — the how-to videos (same file in start/, app/, team/)

   Short videos of the real pages. A voice takes you through it step by step. Each one
   comes in two shapes: wide for computers, tall for phones. Whoever is watching gets
   the one that fits their screen.

   • The list: LIST below. next: the video it leads into ("Up next" when it ends).
     The files: app/assets/walk/<id>.mp4 and <id>-phone.mp4, plus a .jpg picture,
     .vtt captions, and a .words.js with its steps and every spoken line.
   • In the pop-up: tap a step to jump to it, the words show under the video as he
     says them, "Read it" writes the whole thing out (tap a line to hear it).
   • They are recorded by tools/tutorials/make.js. Changed a page? Run it again.
   • Anything with data-walk="parent" plays that video in a pop-up when tapped. Add
     data-step="4" to start at step 4. GFNWalk.open('parent', 4) does the same.
     GFNWalk.tiles(el, ids) draws picture buttons.
   • demo.js loads this on every page. The Academy's Watch section shows them all.
   ============================================================ */
(function () {
  if (window.GFNWalk) return;
  var STORE = 'https://app.mygamefilmnow.com/', ME = (document.currentScript && document.currentScript.src || '').replace(/assets\/walk\.js.*$/, '');
  /* id, title, one line, who it's for, how long */
  var LIST = [
    { id: 'basics', t: 'The basics', d: 'Find your team, get the game, watch it anywhere.', who: 'everyone', len: '1 min', next: 'parent' },
    { id: 'parent', t: 'Add your player', d: 'Team, player, pass, then your OK as the parent.', who: 'parents', len: '1 min', next: 'player' },
    { id: 'guest', t: 'My team isn\'t on here', d: 'Your player can still make a highlight tape. $40, one time.', who: 'parents', len: '45 sec', next: 'reel' },
    { id: 'player', t: 'Your Film Room', d: 'Do your homework, ask your coach, tag your plays.', who: 'players', len: '40 sec', next: 'reel' },
    { id: 'reel', t: 'Make your highlight tape', d: 'Add plays, put them in order, clean them up, pick a beat, save it.', who: 'players', len: '1 min' },
    { id: 'coach', t: 'Check and post a game', d: 'Check it, post it, give homework.', who: 'coaches', len: '55 sec', next: 'player' },
    { id: 'crew', t: 'Send in the film', d: 'For whoever films the game: paste the link, send it in.', who: 'crew', len: '40 sec', next: 'basics' },
    { id: 'league', t: 'Your league dashboard', d: 'Your numbers, your teams, your coaches.', who: 'leagues', len: '40 sec', next: 'coach' },
    { id: 'staff', t: 'Set up a new team', d: 'From a coach\'s answers to their private links.', who: 'staff', len: '1 min', next: 'cutter' },
    { id: 'cutter', t: 'Cut a game', d: 'Mark the plays, clean the sound, add your voice, export it.', who: 'staff', len: '1 min 35 sec', next: 'coach' }
  ];
  var GROUPS = [['everyone', 'Start here'], ['parents', 'Parents'], ['players', 'Players'], ['coaches', 'Coaches'], ['crew', 'Camera crew'], ['leagues', 'League directors'], ['staff', 'GameFilmNow staff']];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* the videos live on the store. On the store, use this copy's own address (so previews and test copies play their own files); elsewhere links.js knows where the store is */
  function route(h) { if ((window.GFNSite || 'app') === 'app' && ME && h.indexOf(STORE) === 0) return ME + h.slice(STORE.length); return (window.GFNLinks && GFNLinks.route(h)) || h; }
  function get(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return null; }
  /* a phone held upright gets the tall one */
  function tall() { return !!(window.matchMedia && matchMedia('(max-width: 760px) and (orientation: portrait)').matches); }
  function file(id, ext, wide) { return route(STORE + 'assets/walk/' + id + (!wide && tall() ? '-phone' : '') + '.' + ext); }
  /* signed in to the Staff Desk (staff.js may not have loaded yet, so read its saved sign-in too) */
  function isStaff() { try { if (window.GFNStaff && GFNStaff.user && GFNStaff.user()) return true; var s = JSON.parse(localStorage.getItem('gfn_staff') || 'null'); return !!(s && s.user); } catch (e) { return false; } }

  /* the ones this person most likely wants, best first */
  function mine() {
    var u = window.GFNAcct && GFNAcct.user ? GFNAcct.user() : null, A = u && GFNAcct.access ? GFNAcct.access(u) : {}, out = [];
    if (isStaff() || A.admin) out.push('staff', 'cutter');
    if (A.crew) out.push('crew');
    if (A.league) out.push('league');
    if (A.coach) out.push('coach');
    if (u && u.role === 'player') out.push('player', 'reel');
    if (window.GFNSite === 'team') out.push('player', 'reel', 'parent', 'guest');
    if (!u || u.role === 'fan' || u.role === 'player') out.push('parent', 'guest');
    out.unshift('basics');
    return out.filter(function (id, i) { return out.indexOf(id) === i; });
  }
  /* everything this person may see: staff videos only for staff */
  function all() { var s = isStaff(); return LIST.filter(function (v) { return s || v.who !== 'staff'; }).map(function (v) { return v.id; }); }

  /* every spoken line and where each step starts. Kept in a small script (not the .vtt) so it also loads from the player app, which is another address */
  var WORDS = {};
  function words(id, then) {
    var n = id + (tall() ? '-phone' : ''); if (WORDS[n]) return then(WORDS[n]);
    var s = document.createElement('script'); s.src = file(id, 'words.js'); s.onload = function () { if (WORDS[n]) then(WORDS[n]); }; s.onerror = function () { s.remove(); }; document.head.appendChild(s);
  }
  function clock(t) { t = Math.floor(t); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
  function vtt(W) { var f = function (t) { var ms = Math.round(t * 1000), p = function (n, l) { return ('000' + n).slice(-l); }; return p(Math.floor(ms / 3600000), 2) + ':' + p(Math.floor(ms / 60000) % 60, 2) + ':' + p(Math.floor(ms / 1000) % 60, 2) + '.' + p(ms % 1000, 3); };
    return 'WEBVTT\n\n' + W.lines.map(function (l) { return f(l[0]) + ' --> ' + f(l[1]) + '\n' + l[2] + '\n'; }).join('\n'); }

  function css() {
    if (document.getElementById('gwCss')) return;
    var s = document.createElement('style'); s.id = 'gwCss';
    s.textContent = '.gw-back{position:fixed;inset:0;z-index:100050;background:rgba(5,5,8,.86);display:grid;place-items:center;padding:12px;font:400 15px/1.45 Inter,system-ui,-apple-system,sans-serif}' +
      '.gw-back{overflow:auto;overscroll-behavior:contain}.gw-box{width:min(980px,100%,calc((100vh - 236px)*16/9));min-width:min(560px,100%);background:#141418;color:#fff;border:1px solid #2f3038;border-radius:16px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.7)}.gw-box.tall{width:100%;max-width:460px;min-width:0}' +
      '.gw-h{display:flex;align-items:center;gap:.75rem;padding:.6rem .6rem .6rem 1rem}.gw-h b{flex:1;font:400 1.15rem/1.15 Anton,"Arial Narrow",Impact,sans-serif;text-transform:uppercase;letter-spacing:.02em}' +
      '.gw-x{all:unset;box-sizing:border-box;cursor:pointer;width:44px;height:44px;border-radius:10px;display:grid;place-items:center;font-size:1.1rem;color:#c6cad3}.gw-x:hover{background:#22232b;color:#fff}.gw-x:focus-visible{outline:3px solid #ffd200}' +
      '.gw-box video{display:block;width:100%;aspect-ratio:16/9;background:#000}.gw-box.tall video{width:auto;height:min(calc(100vh - 262px),calc((100vw - 24px)*16/9));height:min(calc(100dvh - 262px),calc((100vw - 24px)*16/9));aspect-ratio:9/16;max-width:100%;margin:0 auto}' +
      '.gw-v{position:relative;background:#000}.gw-say{margin:0;padding:.6rem 1rem 0;min-height:2.6em;font-size:1rem;line-height:1.35;color:#fff;text-align:center;text-wrap:balance}' +
      '.gw-steps{display:flex;gap:.4rem;overflow-x:auto;padding:.55rem 1rem .1rem;scrollbar-width:none;scroll-behavior:smooth}.gw-steps::-webkit-scrollbar{display:none}.gw-steps button{all:unset;box-sizing:border-box;cursor:pointer;flex:none;display:flex;align-items:center;gap:.45rem;min-height:40px;padding:.2rem .8rem .2rem .35rem;border-radius:99px;background:#22232b;color:#c6cad3;font-weight:700;font-size:.86rem;white-space:nowrap}' +
      '.gw-steps i{font-style:normal;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#33353f;color:#fff;font-size:.82rem}.gw-steps button:hover{background:#2c2e38;color:#fff}.gw-steps button.on{background:#ffd200;color:#0a0a0c}.gw-steps button.on i{background:#0a0a0c;color:#ffd200}.gw-steps button:focus-visible,.gw-f button:focus-visible,.gw-end button:focus-visible,.gw-read button:focus-visible,.gw-f a:focus-visible{outline:3px solid #ffd200;outline-offset:2px}' +
      '.gw-f{display:flex;flex-wrap:wrap;align-items:center;gap:.2rem 1.1rem;padding:.35rem 1rem .6rem}.gw-f a,.gw-f button{all:unset;box-sizing:border-box;cursor:pointer;min-height:44px;display:inline-flex;align-items:center;color:#ffd200;font-weight:700;font-size:.92rem;white-space:nowrap}.gw-f a:hover,.gw-f button:hover{text-decoration:underline;text-underline-offset:3px}.gw-f .gw-nx{margin-left:auto}@media(max-width:480px){.gw-f{gap:0 .9rem}.gw-f a,.gw-f button{font-size:.86rem}}' +
      '.gw-read{max-height:min(40vh,320px);overflow:auto;padding:.2rem 1rem 1rem;border-top:1px solid #2f3038}.gw-read h4{margin:.9rem 0 .2rem;font:400 1rem/1.2 Anton,"Arial Narrow",Impact,sans-serif;text-transform:uppercase;letter-spacing:.02em;color:#ffd200}.gw-read button{all:unset;box-sizing:border-box;cursor:pointer;display:inline;color:#d5d8df;font-size:1rem;line-height:1.6;border-radius:4px}.gw-read button:hover{color:#fff;background:#2c2e38}.gw-read button.on{color:#0a0a0c;background:#ffd200;box-shadow:0 0 0 2px #ffd200}' +
      '.gw-end{position:absolute;inset:0;background:rgba(8,8,11,.96);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;padding:1rem;animation:gwIn .3s ease both}.gw-end small{color:#b9bec8;font-weight:800;letter-spacing:.1em;text-transform:uppercase;font-size:.78rem}' +
      '.gw-go{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:.9rem;width:min(400px,100%);background:#ffd200;color:#0a0a0c;border-radius:16px;padding:.8rem 1rem;animation:gwUp .45s cubic-bezier(.2,1.3,.4,1) .08s both}.gw-go i{flex:none;width:46px;height:46px;border-radius:50%;background:#0a0a0c;display:grid;place-items:center}.gw-go i:before{content:"";border:solid transparent;border-width:9px 0 9px 15px;border-left-color:#ffd200;margin-left:4px}' +
      '.gw-go b{display:block;font:400 1.25rem/1.15 Anton,"Arial Narrow",Impact,sans-serif;text-transform:uppercase}.gw-go em{display:block;font-style:normal;font-size:.88rem;line-height:1.3;margin-top:.15rem}.gw-again{all:unset;cursor:pointer;color:#fff;font-weight:700;min-height:44px;display:inline-flex;align-items:center;text-decoration:underline;text-underline-offset:3px}' +
      '@keyframes gwIn{from{opacity:0}}@keyframes gwUp{from{opacity:0;transform:translateY(26px) scale(.96)}}' +
      '.gw-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}@media(max-width:520px){.gw-grid{grid-template-columns:1fr 1fr;gap:10px}}' +
      '.gw-t{all:unset;box-sizing:border-box;cursor:pointer;display:block;border-radius:14px;background:#17181d;border:1px solid #2a2b33;overflow:hidden;color:#fff;transition:border-color .15s,transform .15s}.gw-t:hover{border-color:#ffd200;transform:translateY(-2px)}.gw-t:focus-visible{outline:3px solid #ffd200;outline-offset:2px}' +
      '.gw-p{position:relative;display:block;aspect-ratio:16/9;background:#0a0a0c}.gw-p img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.gw-p i{position:absolute;right:10px;top:10px;width:40px;height:40px;border-radius:50%;background:#ffd200;display:grid;place-items:center;box-shadow:0 4px 18px rgba(0,0,0,.55)}.gw-p i:before{content:"";border:solid transparent;border-width:8px 0 8px 13px;border-left-color:#0a0a0c;margin-left:3px}' +
      '.gw-p em{position:absolute;right:8px;bottom:8px;font-style:normal;font-weight:700;font-size:.74rem;background:rgba(10,10,12,.85);color:#fff;padding:.15rem .45rem;border-radius:6px}' +
      '.gw-t b{display:block;padding:.6rem .8rem 0;font-weight:800;font-size:.98rem;line-height:1.25}.gw-t small{display:block;padding:.15rem .8rem .75rem;color:#a3a9b5;font-size:.84rem;line-height:1.35}.gw-t u{display:block;text-decoration:none;padding:.55rem .8rem 0;color:#ffd200;font-weight:800;font-size:.7rem;letter-spacing:.08em;text-transform:uppercase}' +
      /* a phone turned sideways: the video on the left, everything else beside it, the close button always there */
      '@media(max-height:500px) and (orientation:landscape){.gw-back{padding:0}.gw-box,.gw-box.tall{display:grid;grid-template-columns:minmax(0,62%) minmax(0,1fr);grid-template-rows:repeat(4,max-content) 1fr;width:100%;max-width:none;min-width:0;height:100vh;height:100dvh;overflow:auto;border:0;border-radius:0;padding:0 env(safe-area-inset-right) 0 env(safe-area-inset-left);box-sizing:border-box}.gw-box.tall{grid-template-columns:auto minmax(0,1fr)}' +
      '.gw-box>*{grid-column:2}.gw-box>.gw-v{grid-column:1;grid-row:1/-1;position:sticky;top:0;height:100vh;height:100dvh;display:grid;align-items:center}.gw-box.tall video{width:auto;height:100vh;height:100dvh}.gw-h{position:sticky;top:0;z-index:2;background:#141418;padding:.4rem .4rem .4rem 1rem}.gw-steps{flex-wrap:wrap;overflow:visible}.gw-read{max-height:none;overflow:visible}}' +
      '@media(prefers-reduced-motion:reduce){.gw-end,.gw-go{animation:none}.gw-steps{scroll-behavior:auto}.gw-t{transition:none}.gw-t:hover{transform:none}}';
    document.head.appendChild(s);
  }

  /* ---------- play one in a pop-up ---------- */
  var box = null, back = null;
  function close() { if (!box) return; var v = box.querySelector('video'); if (v) v.pause(); box.remove(); box = null; document.removeEventListener('keydown', key, true); if (back && back.focus) try { back.focus({ preventScroll: true }); } catch (e) {} back = null; }
  function key(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
  /* staff videos are only offered to staff; a player is never sent on to one about paying (their list never has it: see next in LIST) */
  function after(v) { var n = v.next && get(v.next); return n && (n.who !== 'staff' || isStaff()) ? n : null; }
  function open(id, step) {
    var v = get(id); if (!v) return false; css(); var from = back; close(); back = from || document.activeElement;
    var t = tall(), n = after(v), W = null, url = '';
    box = document.createElement('div'); box.className = 'gw-back'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', v.t + ', how-to video');
    box.innerHTML = '<div class="gw-box' + (t ? ' tall' : '') + '"><div class="gw-h"><b>' + esc(v.t) + '</b><button type="button" class="gw-x" aria-label="Close the video">✕</button></div>' +
      '<div class="gw-v"><video controls playsinline preload="metadata" poster="' + esc(file(id, 'jpg')) + '" src="' + esc(file(id, 'mp4')) + '"></video></div>' +
      '<p class="gw-say" aria-hidden="true">' + esc(v.d) + '</p><div class="gw-steps" role="group" aria-label="Jump to a step" hidden></div>' +
      '<div class="gw-f"><button type="button" data-read aria-expanded="false" hidden>Read it</button><a href="' + esc(route(STORE + 'academy.html#watch')) + '">All videos</a>' + (n ? '<button type="button" class="gw-nx" data-next>Next: ' + esc(n.t) + ' →</button>' : '') + '</div><div class="gw-read" hidden></div></div>';
    document.body.appendChild(box);
    var me = box, q = function (s) { return me.querySelector(s); }, vid = q('video'), saying = q('.gw-say'), steps = q('.gw-steps'), read = q('.gw-read'), last = -2, on = -1;
    function go(at) { var e = q('.gw-end'); if (e) e.remove(); vid.currentTime = Math.max(0, at); var p = vid.play(); if (p && p.catch) p.catch(function () {}); }
    function tick() { if (!W) return; var c = vid.currentTime, k = -1, i;
      for (i = 0; i < W.lines.length && W.lines[i][0] <= c + .15; i++) k = i;
      if (k !== last) { last = k; if (k >= 0) saying.textContent = W.lines[k][2]; read.querySelectorAll('button').forEach(function (b, j) { b.classList.toggle('on', j === k); }); }
      for (k = -1, i = 0; i < W.steps.length && W.steps[i][1] <= c + .3; i++) k = i;
      if (k !== on) { on = k; steps.querySelectorAll('button').forEach(function (b, j) { b.classList.toggle('on', j === k); if (j === k) { b.setAttribute('aria-current', 'step'); steps.scrollLeft = b.offsetLeft - steps.offsetLeft - 16; } else b.removeAttribute('aria-current'); }); } }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (e.target === me || e.target.closest('.gw-x')) return close(); if (!b) return;
      if (b.hasAttribute('data-next')) open(v.next);
      else if (b.hasAttribute('data-again')) go(0);
      else if (b.hasAttribute('data-at')) go(+b.getAttribute('data-at'));
      else if (b.hasAttribute('data-read')) { read.hidden = !read.hidden; b.setAttribute('aria-expanded', String(!read.hidden)); b.textContent = read.hidden ? 'Read it' : 'Hide the words'; if (!read.hidden) read.scrollIntoView({ block: 'nearest' }); }
    });
    vid.addEventListener('timeupdate', tick); vid.addEventListener('seeked', tick);
    vid.addEventListener('play', function () { var e = q('.gw-end'); if (e) e.remove(); });
    vid.addEventListener('ended', function () { if (q('.gw-end')) return;
      try { if (document.fullscreenElement) document.exitFullscreen(); else if (vid.webkitDisplayingFullscreen) vid.webkitExitFullscreen(); } catch (e) {}
      q('.gw-v').insertAdjacentHTML('beforeend', '<div class="gw-end">' + (n ? '<small>Up next</small><button type="button" class="gw-go" data-next><i></i><span><b>' + esc(n.t) + '</b><em>' + esc(n.d) + '</em></span></button>' : '<small>That\'s the last step</small>') + '<button type="button" class="gw-again" data-again>Watch again</button></div>');
      var f = q('.gw-end button'); if (f) f.focus({ preventScroll: true }); });
    words(id, function (w) { if (box !== me) return; W = w; var k = 0;
      steps.innerHTML = w.steps.map(function (s, i) { return '<button type="button" data-at="' + s[1] + '"><i>' + (i + 1) + '</i>' + esc(s[0]) + '</button>'; }).join(''); steps.hidden = false;
      read.innerHTML = w.lines.map(function (l) { var h = ''; while (k < w.steps.length && w.steps[k][1] <= l[0] + .4) { h += '<h4>' + (k + 1) + '. ' + esc(w.steps[k][0]) + '</h4>'; k++; } return h + '<button type="button" data-at="' + l[0] + '" aria-label="' + esc(clock(l[0]) + ' ' + l[2]) + '">' + esc(l[2]) + '</button> '; }).join('');
      q('[data-read]').hidden = false;
      try { url = URL.createObjectURL(new Blob([vtt(w)], { type: 'text/vtt' })); var tr = document.createElement('track'); tr.kind = 'captions'; tr.srclang = 'en'; tr.label = 'English'; tr.src = url; vid.appendChild(tr); } catch (e) {}
      if (step && w.steps[step - 1]) go(w.steps[step - 1][1]); tick(); });
    document.addEventListener('keydown', key, true); q('.gw-x').focus();
    var p = vid.play(); if (p && p.catch) p.catch(function () {});
    return true;
  }

  /* ---------- picture buttons ---------- */
  function tile(id, label) { var v = get(id); return v ? '<button type="button" class="gw-t" data-walk="' + v.id + '"><span class="gw-p"><img loading="lazy" alt="" src="' + esc(file(v.id, 'jpg', true)) + '"><i></i><em>' + esc(v.len) + '</em></span>' + (label ? '<u>' + esc(label) + '</u>' : '') + '<b>' + esc(v.t) + '</b><small>' + esc(v.d) + '</small></button>' : ''; }
  function tiles(el, ids, labels) { if (!el) return; css(); var name = {}; GROUPS.forEach(function (g) { name[g[0]] = g[1]; });
    el.classList.add('gw-grid'); el.innerHTML = (ids || all()).map(function (id) { var v = get(id); return v ? tile(id, labels ? name[v.who] : '') : ''; }).join(''); }

  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('[data-walk]'); if (!a || !get(a.getAttribute('data-walk'))) return; e.preventDefault(); open(a.getAttribute('data-walk'), +a.getAttribute('data-step') || 0); });

  window.GFNWalk = { list: LIST, groups: GROUPS, get: get, mine: mine, all: all, tall: tall, src: function (id) { return file(id, 'mp4'); }, poster: function (id, wide) { return file(id, 'jpg', wide); }, open: open, close: close, tile: tile, tiles: tiles, words: function (name, w) { WORDS[name] = w; } };
})();
