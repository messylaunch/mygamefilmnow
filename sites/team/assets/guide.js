/* ============================================================
   GameFilmNow — the demo course (same file in start/, app/, team/)

   demo.html asks three short questions, then this walks the person through
   the real pages, one lesson at a time, as whoever does that job. A card says
   what to tap, a ring shows where, and it notices when they've done it.
   The last stop is booking the call (coaches, leagues) or finding a team.

   • Lessons: LESSONS below. Which ones a person gets, and in what order: PLAN.
   • Where they are: localStorage gfn_course. Who they are: gfn_demo_lead.
     links.js carries both to the player app and back.
   • Nothing interrupts: no pop-up questions, and the card can be put away.
   Loaded by demo.js only while demo mode is on.
   ============================================================ */
(function () {
  if (window.GFNCourse) return;
  var KEY = 'gfn_course', LEAD = 'gfn_demo_lead';
  var A = 'https://app.mygamefilmnow.com/', T = 'https://team.mygamefilmnow.com/';

  /* id: { who: who they become, url, t: title, p: what's going on, do: [[selector, what to do, 'type'?]…], ok: what just happened, tag } */
  var LESSONS = {
    crew: { tag: 'film', who: 'crew', url: A + 'crew.html', t: 'The crew sends in the film', p: 'You\'re Dre, the camera guy. He filmed last night\'s game.', do: [['.fd-send [data-try]', 'Tap <b>Use a sample link</b>'], ['.fd-send .btn-primary', 'Press <b>Send it in</b>']], ok: 'That was his whole job. The cut starts by itself and the coach hears it\'s on the way.' },
    cut: { tag: 'film', who: 'admin', url: A + 'cutter/index.html#sample', t: 'Every play gets cut out', p: 'Our side of the counter. The yellow blocks are plays, the gaps are dead time.', do: [['#rows .row .head', 'Tap any <b>play</b> in the list'], ['[data-mode="dead"]', 'Tap <b>Dead time ×4</b> to see what got dropped']], ok: 'Anything it isn\'t sure about gets flagged for a person. Nothing is thrown out on a guess.' },
    check: { tag: 'film', who: 'coach', url: A + 'film.html', t: 'The coach checks it and posts it', p: 'You\'re Coach Mike. A game is cut and waiting on you.', do: [['.fd-card.turn', 'Open the game under <b>Your turn</b>'], ['.rv-rows [data-i]', 'Tap a <b>play</b> to watch it'], ['.rv-bar [data-k="done"]', 'Press <b>Post it</b>'], ['dialog[open] .btn-primary', 'Say yes and it\'s posted']], ok: 'Posted. Don\'t want to do this part? We can check and post for you.' },
    watch: { tag: 'film', who: 'parent', url: A + 'watch.html', t: 'Families watch', p: 'You\'re Maria, Zach\'s mom. Every play, back to back.', do: [['.fd-list .fd-card', 'Open the newest <b>film</b>'], ['.wt-chips [data-who]:not([data-who=""])', 'Tap a <b>number</b> to see just that kid']], ok: 'No scrubbing through two hours of video to find one tackle.' },
    sell: { tag: 'money', who: 'grandma', url: A + 'game.html?id=g2', t: 'Grandma buys the game', p: 'You\'re Rosa, three states away. Someone texted you this link.', do: [['.product .buy .btn-primary', 'Tap <b>Buy &amp; Watch Now</b>'], ['#gfnPay', 'Tap <b>Pay</b>. The card is fake.'], ['#gfnDone', 'Tap <b>Start Watching</b>']], ok: 'It plays on the same page she bought it on. The team gets a share of that sale.' },
    fund: { tag: 'money', who: 'player', url: T + 'fundraiser.html', t: 'The fundraiser', p: 'You\'re Zach. Each player lists 20 people who\'d love to watch them play.', do: [['[data-t="scripts"]', 'Tap <b>What to say</b>'], ['#copyLink', 'Copy Zach\'s <b>link</b>']], ok: 'Every pass bought through that link counts for Zach and the team.' },
    crm: { tag: 'money', who: 'coach', url: A + 'crm.html', t: 'Email your fans', p: 'Everyone who follows or bought is already on your list.', do: [['[data-t="send"]', 'Tap <b>Send an email</b>'], ['[data-tpl]:not(.on)', 'Pick a <b>template</b>']], ok: 'Film-ready emails go out on their own. This is for the big wins.' },
    league: { tag: 'money', who: 'league', url: A + 'league.html', t: 'Your dashboard', p: 'Every team and every sale in one place.', do: [['[data-t="sales"]', 'Open <b>Purchases</b>'], ['[data-t="coaches"]', 'Open <b>Coach activity</b>']], ok: 'You can see who\'s posting film and who needs a nudge.' },
    room: { tag: 'kids', who: 'player', url: T + 'film-room.html', t: 'What your players see', p: 'You\'re Zach, in the player app. It\'s separate from the store.', do: [['#tagBtn', 'Tap <b>Tag me</b> on a play'], ['#studyBtn', 'Tap <b>Study</b> to ask Coach about it']], ok: 'His question goes to the coach with the play attached.' },
    booth: { tag: 'kids', who: 'coach', url: T + 'coach.html', t: 'Homework on the exact play', p: 'Back to Coach Mike, in the player app.', do: [['#hwOpen', 'Tap <b>Assign homework</b>']], ok: 'Pick a few plays, ask one question. The parent hears about it if it isn\'t done.' },
    scout: { tag: 'kids', who: 'scout', url: A + 'scout.html', t: 'Scouts, the safe way', p: 'Verified coaches can look up players. They can\'t message a kid.', do: [['#fpos, #fq', 'Pick a <b>position</b> or type a name', 'type']], ok: 'Every message goes to a parent first.' },
    find: { who: 'visitor', url: A + 'index.html', t: 'Find your team', p: 'This is what anyone sees when they show up.', do: [['#q', 'Type <b>{short}</b> in the search box', 'type'], ['#results .game-card', 'Open a <b>game</b> or the team page']], ok: 'Each game has its own page. That\'s the link people share.' },
    ready: { who: 'parent', url: A + 'account.html', t: 'Is the film ready?', p: 'Your account shows how far along the next game is.', do: [['.side-nav [href="#devices"]', 'Open <b>Devices</b>']], ok: 'Phone, laptop and TV, all on one account.' },
    parent: { who: 'parent', url: T + 'parent.html', t: 'The parent page', p: 'You\'re Maria. Messages about Zach come here, never to him.', do: [['[data-tab="week"]', 'Open <b>Calendar &amp; homework</b>']], ok: 'You see what\'s due without reading over his shoulder.' },
    home: { who: 'player', url: T + 'index.html', t: 'Your week', p: 'You\'re Zach. Coach\'s homework is always on top.', do: [['main .btn-primary', 'Go to the <b>play</b> Coach picked']], ok: 'Do that first. Everything else can wait.' },
    reel: { who: 'player', url: T + 'highlights.html?demo=unlock', t: 'Your highlight tape', p: 'Pick plays, put them in order, add music.', do: [], ok: '' },
    page: { who: 'player', url: A + 'player.html?p=zach-riddle', t: 'Your page', p: 'What family and coaches see. Never your phone or address.', do: [['.gp-playall, .gp-reel-big', 'Press <b>play</b>']], ok: 'You and a parent decide who can open it.' },
    team: { who: 'fan', url: A + 'team.html?id=eagles12u', t: 'Follow the team', p: 'Schedule, roster and every game in one place.', do: [['#followBtn', 'Tap <b>Follow</b>']], ok: 'You\'ll hear when a new game goes up.' }
  };
  /* who gets what. A coach or league can narrow it down by what they said matters. */
  var PLAN = {
    coach:  { label: 'Coach', word: 'team', call: true, all: ['crew', 'cut', 'check', 'watch', 'room', 'sell', 'crm'], film: ['crew', 'cut', 'check', 'watch'], kids: ['room', 'booth', 'scout'], money: ['sell', 'fund', 'crm'] },
    league: { label: 'League or club director', word: 'league', call: true, all: ['league', 'crew', 'cut', 'check', 'watch', 'sell', 'fund'], film: ['crew', 'cut', 'check', 'watch'], kids: ['room', 'booth', 'scout'], money: ['league', 'sell', 'fund', 'crm'] },
    parent: { label: 'Parent', word: 'team', all: ['find', 'sell', 'watch', 'parent', 'ready'] },
    player: { label: 'Player', word: 'team', all: ['home', 'room', 'reel', 'page'] },
    fan:    { label: 'Fan or family', word: 'team', all: ['find', 'sell', 'team'] }
  };
  function lessonsFor(track, want) {
    var p = PLAN[track] || PLAN.fan; if (!p.call || !want || !want.length || want.length === 3) return p.all.slice();
    return p.all.concat(want.reduce(function (a, w) { return a.concat(p[w] || []); }, [])).filter(function (id, i, L) { return L.indexOf(id) === i && want.indexOf(LESSONS[id].tag) >= 0; });
  }

  function read(k) { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (e) { return null; } }
  function get() { var s = read(KEY); return s && PLAN[s.track] && s.list ? s : null; }
  function put(s) { try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) {} }
  function lead() { return read(LEAD); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fill(t) { return t.replace('{short}', esc(window.GFNDemo ? GFNDemo.team().short : 'Lumberjacks')); }

  function siteOf(u) { return u.indexOf(T) === 0 ? 'team' : u.indexOf(A) === 0 ? 'app' : 'start'; }
  function pageOf(u) { return u.replace(/^https:\/\/[^/]+\//, '').split(/[?#]/)[0].replace(/\.html$/, ''); }
  function here(l) { var p = location.pathname.replace(/\.html$/, '').replace(/\/$/, '/index'); return siteOf(l.url) === window.GFNSite && p.slice(-pageOf(l.url).length - 1) === '/' + pageOf(l.url); }
  /* a test copy on Vercel only has its own site: the player app opens in a second tab there */
  function testCopy() { return /\.vercel\.app$/.test(location.hostname) && !/^(mygamefilmnow|gamefilmnow-app|mygamefilmnow-team)\.vercel\.app$/.test(location.hostname); }
  function go(l) { GFNDemo.as(l.who, l.url); }
  function demoPage(hash) { return A + 'demo.html' + (hash || ''); }

  function css() {
    if (document.getElementById('gcCss')) return;
    var s = document.createElement('style'), F = 'Inter,system-ui,-apple-system,sans-serif'; s.id = 'gcCss';
    s.textContent = '.gc,.gc *{box-sizing:border-box}.gc{position:fixed;right:16px;bottom:16px;z-index:9990;width:min(372px,calc(100vw - 16px));background:#141418;color:#fff;border:2px solid #ffd200;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.65);font:400 15px/1.45 ' + F + ';padding:.8rem 1rem 1rem;text-align:left;transition:opacity .2s,transform .2s}.gc.hide{opacity:0;transform:translateY(10px);pointer-events:none}' +
      '@media(max-width:760px){.gc{left:8px;right:8px;bottom:8px;width:auto;padding:.65rem .85rem .85rem}html.gc-on body{padding-bottom:250px!important}html.gc-on .gh-fab,html.gc-on .fr-tabs{visibility:hidden}}html.gc-any .gd-fab{display:none!important}' +
      '.gc.away{right:auto;left:16px}@media(max-width:760px){.gc.away{left:8px;right:8px;top:8px;bottom:auto}.gc.away .gc-f,.gc.away b.t,.gc.away>p{display:none}.gc.away .gc-do{margin-top:.3rem}.gc.away .gc-b{margin-top:.5rem}}' +
      '.gc-h{display:flex;align-items:center;gap:.6rem;color:#a3a9b5;font-size:.84rem;font-weight:700}.gc-h span{flex:1}.gc-h button{all:unset;cursor:pointer;min-width:34px;height:32px;border-radius:8px;display:grid;place-items:center;color:#a3a9b5;font-size:1rem}.gc-h button:hover,.gc-h button:focus-visible{background:#22232b;color:#fff}' +
      '.gc-f{display:flex;gap:4px;margin:.35rem 0 .7rem}.gc-f i{flex:1;height:6px;border-radius:2px;background:#33343d}.gc-f i.d{background:#ffd200}.gc-f i.n{background:linear-gradient(90deg,#ffd200 var(--p,8%),#33343d 0)}' +
      '.gc b.t{display:block;font:400 1.3rem/1.12 Anton,"Arial Narrow",Impact,sans-serif;text-transform:uppercase;letter-spacing:.02em}.gc p{margin:.25rem 0 0;color:#c6cad3}' +
      '.gc-do{display:flex;gap:.65rem;align-items:center;margin-top:.7rem;padding:.65rem .75rem;border-radius:10px;background:#24220f;color:#fff}.gc-do:before{content:"";flex:none;width:18px;height:18px;border-radius:5px;border:2px solid #ffd200}.gc-do.ok{background:#12281a}.gc-do.ok:before{content:"✓";border-color:#2ee06f;background:#2ee06f;color:#04140a;font:900 12px/15px system-ui;text-align:center}.gc-do span{flex:1}.gc-do b{color:#ffd200}.gc-do.ok b{color:inherit}.gc-do button{all:unset;cursor:pointer;color:#ffd200;font-weight:700;font-size:.86rem;white-space:nowrap;padding:.2rem 0}.gc-do button:hover,.gc-do button:focus-visible{text-decoration:underline}' +
      '.gc-b{display:flex;gap:.5rem;margin-top:.8rem}.gc-b button{all:unset;cursor:pointer;text-align:center;font-weight:800;font-size:.95rem;padding:.7rem 1rem;border-radius:10px;border:1px solid #3a3b45}.gc-b button:hover{border-color:#ffd200}.gc-b .go{flex:1;background:#ffd200;color:#0a0a0c;border-color:#ffd200}.gc-b .go:hover{background:#ffdf4d}.gc-b button:focus-visible{outline:3px solid #fff;outline-offset:1px}' +
      '.gc-pill{all:unset;box-sizing:border-box;cursor:pointer;position:fixed;right:16px;bottom:16px;z-index:9990;background:#ffd200;color:#0a0a0c;border-radius:999px;padding:.8rem 1.15rem;font:800 .92rem/1 ' + F + ';box-shadow:0 8px 24px rgba(0,0,0,.45)}.gc-pill:focus-visible{outline:3px solid #fff}html.fr-shell .gc-pill{bottom:calc(86px + env(safe-area-inset-bottom))}@media(min-width:940px){html.fr-shell .gc-pill{bottom:18px}}' +
      '.gc-ring{position:absolute;z-index:9980;pointer-events:none;border-radius:12px;border:3px solid #ffd200;box-shadow:0 0 0 6px rgba(255,210,0,.28);animation:gcp 1.4s ease-in-out infinite}@keyframes gcp{50%{box-shadow:0 0 0 13px rgba(255,210,0,.05)}}@media(prefers-reduced-motion:reduce){.gc-ring{animation:none}.gc{transition:none}}';
    document.head.appendChild(s);
  }

  /* ---------- the ring around the thing to tap ---------- */
  var ring = null, ringSel = '';
  function target(sel) { var L = document.querySelectorAll(sel); for (var i = 0; i < L.length; i++) { var r = L[i].getBoundingClientRect(); if (r.width > 4 && r.height > 4) return L[i]; } return null; }
  /* never sit on top of the thing to tap: move to the other corner (phone: a smaller card at the top) */
  function dodge(e) {
    if (!card || card.className.indexOf('pill') >= 0) return; var r = e.getBoundingClientRect(), c = card.getBoundingClientRect(), gap = 8;
    if (r.bottom < 0 || r.top > innerHeight) return;
    if (r.left < c.right + gap && r.right > c.left - gap && r.top + Math.min(r.height, 60) > c.top - gap && r.top < c.bottom + gap) { var t = Date.now(); if (t - (dodge.t || 0) < 1200) return; dodge.t = t; if (e.closest('#gfnModal,.rv-bar') || getComputedStyle(e).position === 'fixed') card.classList.toggle('away'); }
  }
  function follow() {
    var e = ringSel && !busy() ? target(ringSel) : null; if (e) dodge(e);
    if (!e || e.closest('dialog')) { if (ring) { ring.remove(); ring = null; } return; }
    if (!ring) { ring = document.createElement('div'); ring.className = 'gc-ring'; document.body.appendChild(ring); }
    var r = e.getBoundingClientRect(), p = 5, modal = e.closest('#gfnModal');
    ring.style.position = modal ? 'fixed' : 'absolute'; ring.style.zIndex = modal ? 100000 : 9980;
    ring.style.left = (r.left + (modal ? 0 : scrollX) - p) + 'px'; ring.style.top = (r.top + (modal ? 0 : scrollY) - p) + 'px'; ring.style.width = r.width + p * 2 + 'px'; ring.style.height = Math.min(r.height, 260) + p * 2 + 'px';
  }
  function bring() { // scroll it to where the card isn't
    var e = ringSel && target(ringSel); if (!e || e.closest('dialog,#gfnModal')) return;
    var r = e.getBoundingClientRect(), room = innerHeight - (card && innerWidth <= 760 ? card.offsetHeight + 16 : 0);
    if (r.top < 80 || Math.min(r.bottom, r.top + 200) > room - 10) scrollBy({ top: r.top - Math.max(90, (room - Math.min(r.height, 200)) / 2), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  /* ---------- the card ---------- */
  var card = null;
  function kill() { if (card) { card.remove(); card = null; } document.documentElement.classList.remove('gc-on', 'gc-any'); ringSel = ''; follow(); }
  function onDemoPage() { return /\/demo(\.html)?$/.test(location.pathname); }
  function render(quiet) {
    var st = get(); kill(); if (!st || onDemoPage()) return; css();
    var n = st.list.length, i = Math.min(st.i, n - 1), l = LESSONS[st.list[i]], did = st.did || 0, all = did >= l.do.length, at = here(l), away = testCopy() && siteOf(l.url) !== window.GFNSite;
    document.documentElement.classList.add('gc-any');
    if (st.min) {
      card = document.createElement('button'); card.type = 'button'; card.className = 'gc-pill'; card.textContent = 'Demo, lesson ' + (i + 1) + ' of ' + n;
      card.onclick = function () { st.min = false; put(st); render(); }; document.body.appendChild(card); return;
    }
    document.documentElement.classList.add('gc-on');
    card = document.createElement('section'); card.className = 'gc'; card.setAttribute('aria-label', 'Demo lesson');
    var last = i + 1 >= n, next = last ? (PLAN[st.track].call ? 'Finish and book the call' : 'Finish') : 'Next: ' + LESSONS[st.list[i + 1]].t;
    var L = '<div class="gc-h"><span>Lesson ' + (i + 1) + ' of ' + n + '</span><button data-menu aria-label="All lessons" title="All lessons">☰</button><button data-min aria-label="Put this card away" title="Put this away">–</button></div>' +
      '<div class="gc-f" aria-hidden="true">' + st.list.map(function (x, k) { return '<i class="' + (k < i ? 'd' : k === i ? 'n' : '') + '"' + (k === i ? ' style="--p:' + Math.round(100 * (l.do.length ? did / l.do.length : 1)) + '%"' : '') + '></i>'; }).join('') + '</div><b class="t">' + esc(l.t) + '</b>';
    if (away) L += '<p>This one is in the player app, which is its own app. It opens in a second tab. Look around, then come back here.</p><div class="gc-b"><button class="go" data-away>Open the player app</button><button data-next>' + (last ? 'Finish' : 'Next') + '</button></div>';
    else if (!at && !(all && l.do.length)) L += '<p>You wandered off, which is fine. This lesson is waiting for you.</p><div class="gc-b"><button class="go" data-back>Back to the lesson</button><button data-next>Skip</button></div>';
    else {
      var d = l.do[did];
      L += '<p>' + esc(all && l.ok ? l.ok : l.p) + '</p>' + (d ? '<div class="gc-do" role="status"><span>' + fill(d[1]) + '</span><button data-show>Show me</button></div>' : l.do.length ? '<div class="gc-do ok" role="status"><span>Done</span></div>' : '') +
        '<div class="gc-b"><button data-next' + (all ? ' class="go">' + esc(next) : '>Skip') + '</button></div>';
      ringSel = d ? d[0] : '';
    }
    card.innerHTML = L; document.body.appendChild(card);
    function on(q, f) { var e = card.querySelector(q); if (e) e.onclick = f; }
    on('[data-menu]', function () { go({ who: '', url: demoPage() }); });
    on('[data-min]', function () { st.min = true; put(st); render(); });
    on('[data-back]', function () { go(l); });
    on('[data-show]', function () { follow(); bring(); });
    on('[data-away]', function () { var u = new URL(GFNLinks.route(l.url)); if (l.who) u.searchParams.set('demo', l.who); window.open(u, '_blank'); done(st, i); });
    on('[data-next]', function () { advance(); });
    follow(); if (!quiet) setTimeout(bring, 500);
  }
  function done(st, i) { st.done = st.done || []; if (st.done.indexOf(st.list[i]) < 0) st.done.push(st.list[i]); put(st); }
  function advance() {
    var st = get(); if (!st) return; done(st, st.i); st.did = 0;
    if (st.i + 1 >= st.list.length) { st.end = Date.now(); put(st); go({ who: '', url: demoPage(PLAN[st.track].call ? '#book' : '#next') }); return; }
    st.i++; put(st); var l = LESSONS[st.list[st.i]]; if (testCopy() && siteOf(l.url) !== window.GFNSite) return render(); go(l);
  }
  function did(k) { // task k of this lesson is done: saved right away (the tap may leave the page), shown a moment later
    var st = get(); if (!st || (st.did || 0) !== k) return; st.did = k + 1; put(st); setTimeout(function () { render(st.did >= LESSONS[st.list[st.i]].do.length); }, 450);
  }
  function now() { var st = get(); if (!st || st.i >= st.list.length || onDemoPage()) return null; var l = LESSONS[st.list[st.i]], k = st.did || 0; return here(l) && l.do[k] ? { l: l, k: k, d: l.do[k] } : null; }
  document.addEventListener('click', function (e) { var c = now(); if (!c || c.d[2] || !e.target.closest) return;
    /* also accept a later step done early (they pressed Post without opening a play) */
    for (var j = c.l.do.length - 1; j >= c.k; j--) if (!c.l.do[j][2] && e.target.closest(c.l.do[j][0])) { var st = get(); st.did = j; put(st); return did(j); } }, true);
  ['input', 'change'].forEach(function (v) { document.addEventListener(v, function (e) { var c = now(); if (c && c.d[2] && e.target.closest(c.d[0]) && String(e.target.value).trim().length > 2) did(c.k); }, true); });

  function busy() { return !!document.querySelector('.gt-card,.gh-root.open,.gd-panel.open,.fr-sheet.open,.ac-sheet.open'); }
  setInterval(function () { if (card && card.className.indexOf('pill') < 0) card.classList.toggle('hide', busy() || !!document.querySelector('dialog[open]')); follow(); }, 350);
  addEventListener('resize', follow); addEventListener('scroll', follow, true);

  /* start fresh: the sandbox goes back to the beginning so every lesson works again */
  function fresh() {
    ['gfn_film', 'gfn_film_status', 'gfn_demo_desk', 'play_cutter_sample', 'gfn_onboard'].forEach(function (k) { localStorage.removeItem(k); });
    var a = read('gfn_accounts'); if (a) { delete a['rosa@demo.gfn']; localStorage.setItem('gfn_accounts', JSON.stringify(a)); }
  }
  window.GFNCourse = { lessons: LESSONS, plan: PLAN, list: lessonsFor, state: get, lead: lead,
    set: function (track, want) { fresh(); put({ track: track, list: lessonsFor(track, want), i: 0, did: 0, done: [], at: Date.now() }); },
    play: function (i) { var st = get(); if (!st) return; if (i !== undefined && i !== st.i) { st.i = i; st.did = 0; } st.min = false; put(st); var l = LESSONS[st.list[st.i]];
      if (testCopy() && siteOf(l.url) !== window.GFNSite) { window.open(GFNLinks.route(l.url) + (l.url.indexOf('?') < 0 ? '?' : '&') + 'demo=' + l.who, '_blank'); done(st, st.i);
        if (st.i + 1 < st.list.length) st.i++; else st.end = Date.now(); st.did = 0; put(st); if (window.GFNCourse.drawn) window.GFNCourse.drawn(); return; } go(l); },
    fresh: fresh, end: function () { put(null); kill(); }, render: render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(render, 300); }); else setTimeout(render, 300);
})();
