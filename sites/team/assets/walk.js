/* ============================================================
   GameFilmNow — the how-to videos (same file in start/, app/, team/)

   Short videos of the real pages. A voice walks through it and the words are on
   the screen. Each one comes in two shapes: wide for computers, tall for phones.
   Whoever is watching gets the one that fits their screen.

   • The list: LIST below. The files: app/assets/walk/<id>.mp4 and <id>-phone.mp4,
     plus a .jpg picture and .vtt captions (the spoken words) for each.
   • They are recorded by tools/tutorials/make.js. Changed a page? Run it again.
   • Anything with data-walk="parent" plays that video in a pop-up when tapped.
     GFNWalk.open('parent') does the same. GFNWalk.tiles(el, ids) draws picture buttons.
   • demo.js loads this on every page. The Academy's Watch section shows them all.
   ============================================================ */
(function () {
  if (window.GFNWalk) return;
  var STORE = 'https://app.mygamefilmnow.com/', ME = (document.currentScript && document.currentScript.src || '').replace(/assets\/walk\.js.*$/, '');
  /* id, title, one line, who it's for, how long */
  var LIST = [
    { id: 'basics', t: 'The basics', d: 'Find your team, get the game, watch it anywhere.', who: 'everyone', len: '1 min' },
    { id: 'parent', t: 'Add your player', d: 'Team, player, pass, then your OK as the parent.', who: 'parents', len: '1 min' },
    { id: 'player', t: 'Your Film Room', d: 'Homework, your plays, and your highlight reel.', who: 'players', len: '1 min' },
    { id: 'coach', t: 'Check and post a game', d: 'What a coach does when a game has been cut.', who: 'coaches', len: '1 min' },
    { id: 'crew', t: 'Send in the film', d: 'For whoever films the game: paste the link, send it in.', who: 'crew', len: '40 sec' },
    { id: 'league', t: 'Your league dashboard', d: 'Every team and every sale on one page.', who: 'leagues', len: '35 sec' },
    { id: 'staff', t: 'Set up a new team', d: 'From a coach\'s answers to their private links.', who: 'staff', len: '1 min' },
    { id: 'cutter', t: 'Play Cutter: cut as you watch', d: 'Mark plays on the fly, clean up the sound, add your voice, export.', who: 'staff', len: '2 min' }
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
    if (u && u.role === 'player') out.push('player');
    if (window.GFNSite === 'team') out.push('player', 'parent');
    if (!u || u.role === 'fan' || u.role === 'player') out.push('parent');
    out.unshift('basics');
    return out.filter(function (id, i) { return out.indexOf(id) === i; });
  }
  /* everything this person may see: staff videos only for staff */
  function all() { var s = isStaff(); return LIST.filter(function (v) { return s || v.who !== 'staff'; }).map(function (v) { return v.id; }); }

  function css() {
    if (document.getElementById('gwCss')) return;
    var s = document.createElement('style'); s.id = 'gwCss';
    s.textContent = '.gw-back{position:fixed;inset:0;z-index:100050;background:rgba(5,5,8,.86);display:grid;place-items:center;padding:12px;font:400 15px/1.45 Inter,system-ui,-apple-system,sans-serif}' +
      '.gw-box{width:min(980px,100%);background:#141418;color:#fff;border:1px solid #2f3038;border-radius:16px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.7)}.gw-box.tall{width:auto;max-width:100%}' +
      '.gw-h{display:flex;align-items:center;gap:.75rem;padding:.6rem .6rem .6rem 1rem}.gw-h b{flex:1;font:400 1.15rem/1.15 Anton,"Arial Narrow",Impact,sans-serif;text-transform:uppercase;letter-spacing:.02em}' +
      '.gw-x{all:unset;box-sizing:border-box;cursor:pointer;width:44px;height:44px;border-radius:10px;display:grid;place-items:center;font-size:1.1rem;color:#c6cad3}.gw-x:hover{background:#22232b;color:#fff}.gw-x:focus-visible{outline:3px solid #ffd200}' +
      '.gw-box video{display:block;width:100%;aspect-ratio:16/9;background:#000}.gw-box.tall video{width:auto;height:min(74vh,calc((100vw - 24px)*16/9));aspect-ratio:9/16;max-width:100%;margin:0 auto}' +
      '.gw-f{margin:0;padding:.7rem 1rem .85rem;color:#b9bec8;font-size:.9rem}.gw-f a{color:#ffd200;font-weight:700;white-space:nowrap}' +
      '.gw-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}@media(max-width:520px){.gw-grid{grid-template-columns:1fr 1fr;gap:10px}}' +
      '.gw-t{all:unset;box-sizing:border-box;cursor:pointer;display:block;border-radius:14px;background:#17181d;border:1px solid #2a2b33;overflow:hidden;color:#fff;transition:border-color .15s,transform .15s}.gw-t:hover{border-color:#ffd200;transform:translateY(-2px)}.gw-t:focus-visible{outline:3px solid #ffd200;outline-offset:2px}' +
      '.gw-p{position:relative;display:block;aspect-ratio:16/9;background:#0a0a0c}.gw-p img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.gw-p i{position:absolute;right:10px;top:10px;width:40px;height:40px;border-radius:50%;background:#ffd200;display:grid;place-items:center;box-shadow:0 4px 18px rgba(0,0,0,.55)}.gw-p i:before{content:"";border:solid transparent;border-width:8px 0 8px 13px;border-left-color:#0a0a0c;margin-left:3px}' +
      '.gw-p em{position:absolute;right:8px;bottom:8px;font-style:normal;font-weight:700;font-size:.74rem;background:rgba(10,10,12,.85);color:#fff;padding:.15rem .45rem;border-radius:6px}' +
      '.gw-t b{display:block;padding:.6rem .8rem 0;font-weight:800;font-size:.98rem;line-height:1.25}.gw-t small{display:block;padding:.15rem .8rem .75rem;color:#a3a9b5;font-size:.84rem;line-height:1.35}.gw-t u{display:block;text-decoration:none;padding:.55rem .8rem 0;color:#ffd200;font-weight:800;font-size:.7rem;letter-spacing:.08em;text-transform:uppercase}' +
      '@media(prefers-reduced-motion:reduce){.gw-t{transition:none}.gw-t:hover{transform:none}}';
    document.head.appendChild(s);
  }

  /* ---------- play one in a pop-up ---------- */
  var box = null, back = null;
  function close() { if (!box) return; var v = box.querySelector('video'); if (v) v.pause(); box.remove(); box = null; document.removeEventListener('keydown', key, true); if (back && back.focus) try { back.focus({ preventScroll: true }); } catch (e) {} back = null; }
  function key(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
  function open(id) {
    var v = get(id); if (!v) return false; css(); close(); back = document.activeElement;
    var t = tall(), src = file(id, 'mp4'), same = false; try { same = new URL(src, location.href).origin === location.origin; } catch (e) {}
    box = document.createElement('div'); box.className = 'gw-back'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', v.t + ', how-to video');
    box.innerHTML = '<div class="gw-box' + (t ? ' tall' : '') + '"><div class="gw-h"><b>' + esc(v.t) + '</b><button type="button" class="gw-x" aria-label="Close the video">✕</button></div>' +
      '<video controls playsinline preload="metadata" poster="' + esc(file(id, 'jpg')) + '" src="' + esc(src) + '">' + (same ? '<track kind="captions" srclang="en" label="English" src="' + esc(file(id, 'vtt')) + '">' : '') + '</video>' +
      '<p class="gw-f">' + esc(v.d) + ' <a href="' + esc(route(STORE + 'academy.html#watch')) + '">All how-to videos →</a></p></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) { if (e.target === box || e.target.closest('.gw-x')) close(); });
    document.addEventListener('keydown', key, true); box.querySelector('.gw-x').focus();
    var p = box.querySelector('video').play(); if (p && p.catch) p.catch(function () {});
    return true;
  }

  /* ---------- picture buttons ---------- */
  function tile(id, label) { var v = get(id); return v ? '<button type="button" class="gw-t" data-walk="' + v.id + '"><span class="gw-p"><img loading="lazy" alt="" src="' + esc(file(v.id, 'jpg', true)) + '"><i></i><em>' + esc(v.len) + '</em></span>' + (label ? '<u>' + esc(label) + '</u>' : '') + '<b>' + esc(v.t) + '</b><small>' + esc(v.d) + '</small></button>' : ''; }
  function tiles(el, ids, labels) { if (!el) return; css(); var name = {}; GROUPS.forEach(function (g) { name[g[0]] = g[1]; });
    el.classList.add('gw-grid'); el.innerHTML = (ids || all()).map(function (id) { var v = get(id); return v ? tile(id, labels ? name[v.who] : '') : ''; }).join(''); }

  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('[data-walk]'); if (!a || !get(a.getAttribute('data-walk'))) return; e.preventDefault(); open(a.getAttribute('data-walk')); });

  window.GFNWalk = { list: LIST, groups: GROUPS, get: get, mine: mine, all: all, tall: tall, src: function (id) { return file(id, 'mp4'); }, poster: function (id, wide) { return file(id, 'jpg', wide); }, open: open, close: close, tile: tile, tiles: tiles };
})();
