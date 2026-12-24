/* GameFilmNow live player + live chat.
   GFNLive.mount(el, { game, title, owns, startsAt, demo })   → our own player in el
   GFNLive.chat({ game, title, demo })                         → the floating chat bubble
   Sources (from /api/live, only after Go Live, only for ticket holders):
     youtube  — the operator streams with OBS to an unlisted YouTube live. We hide YouTube's own buttons and draw ours.
     hls      — later: Cloudflare Stream / Mux / Bunny (.m3u8). Same player, nothing else changes.
     file     — a plain .mp4 (tests)
   Until Go Live: the promo loop. After End: no replay — the edited recording is sold instead.
   One live stream per account at a time (3 devices can be signed in). */
(function () {
  var API = function (path, body, ka) { return GFNAcct.server.api(path, body, ka); };
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var PROMOS = ['assets/promo/promo-a.mp4', 'assets/promo/promo-b.mp4'];
  var DEMO_FEED = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'].map(function (c) { return 'assets/clips/' + c + '.mp4'; });
  var css = document.createElement('style');
  css.textContent = [
    '.lv{position:relative;aspect-ratio:16/9;background:#000;border-radius:16px;overflow:hidden;border:1px solid var(--line,#223);color:#fff;user-select:none}',
    '.lv video,.lv iframe{position:absolute;inset:0;width:100%;height:100%;border:0;object-fit:cover;background:#000}',
    '.lv-shield{position:absolute;inset:0;z-index:2}',
    '.lv-top{position:absolute;left:.7rem;right:.7rem;top:.6rem;display:flex;gap:.5rem;align-items:center;z-index:4;pointer-events:none}',
    '.lv-badge{white-space:nowrap;flex:none;background:#e11d2e;color:#fff;font:800 .72rem/1 var(--font,system-ui);letter-spacing:.08em;padding:.35rem .55rem;border-radius:6px;display:inline-flex;gap:.35rem;align-items:center}',
    '.lv-badge i{width:7px;height:7px;border-radius:50%;background:#fff;animation:lvp 1.2s infinite}',
    '@keyframes lvp{50%{opacity:.25}}',
    '.lv-badge.soon{background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.25)}',
    '.lv-ttl{font:700 .82rem var(--font,system-ui);text-shadow:0 1px 6px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.lv-bar{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;gap:.4rem;align-items:center;padding:.9rem .7rem .6rem;background:linear-gradient(transparent,rgba(0,0,0,.75));opacity:0;transition:opacity .25s}',
    '.lv:hover .lv-bar,.lv.show .lv-bar,.lv.paused .lv-bar{opacity:1}',
    '.lv-bar button{background:rgba(255,255,255,.12);border:0;color:#fff;border-radius:8px;min-width:40px;height:36px;font-size:1rem;cursor:pointer}',
    '.lv-bar input{width:90px;accent-color:#ffd200}',
    '.lv-sp{flex:1}',
    '.lv-msg{position:absolute;inset:0;z-index:5;display:grid;place-items:center;text-align:center;padding:1.2rem;background:rgba(0,0,0,.55)}',
    '.lv-msg h3{font-size:clamp(1.1rem,3vw,1.5rem);margin:.3rem 0}.lv-msg p{color:#cfd6e4;font-size:.9rem;max-width:32em;margin:.3rem auto}',
    '.lv-msg .btn{margin-top:.7rem}',
    '.lv-promo-cap{position:absolute;left:0;right:0;bottom:0;z-index:4;padding:1rem;background:linear-gradient(transparent,rgba(0,0,0,.85));display:flex;justify-content:space-between;align-items:flex-end;gap:.6rem;flex-wrap:wrap}',
    '.lv-promo-cap b{font-size:1rem}.lv-promo-cap small{display:block;color:#cfd6e4;font-size:.78rem}',
    '.lv-unmute{background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.3);color:#fff;border-radius:999px;padding:.4rem .8rem;font:700 .78rem var(--font,system-ui);cursor:pointer}',
    /* chat bubble */
    '.lc{position:fixed;right:16px;bottom:16px;width:min(340px,calc(100vw - 24px));height:min(440px,60vh);z-index:900;display:flex;flex-direction:column;',
    'background:rgba(12,18,32,.72);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.14);border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.45);color:#eef2f8;touch-action:none}',
    '.lc[hidden],.lc-pill[hidden]{display:none}',
    '.lc-h{display:flex;align-items:center;gap:.5rem;padding:.55rem .7rem .45rem;cursor:grab;border-bottom:1px solid rgba(255,255,255,.1)}',
    '.lc-h:active{cursor:grabbing}.lc-grip{width:36px;height:4px;border-radius:4px;background:rgba(255,255,255,.35);margin:0 auto .35rem}',
    '.lc-h b{font-size:.86rem;flex:1}.lc-h small{color:#9fb0c8;font-size:.7rem}',
    '.lc-x{background:none;border:0;color:#cfd6e4;font-size:1.1rem;cursor:pointer;padding:.1rem .3rem}',
    '.lc-l{flex:1;overflow:auto;padding:.4rem .7rem;touch-action:pan-y}',
    '.lc-m{padding:.35rem 0;font-size:.86rem;line-height:1.35;border-bottom:1px solid rgba(255,255,255,.05)}',
    '.lc-m b{color:#ffd200;font-size:.8rem}.lc-m.me b{color:#7ee2a8}.lc-m time{color:#8193ad;font-size:.68rem;margin-left:.35rem}',
    '.lc-m p{margin:.1rem 0 0;word-wrap:break-word}',
    '.lc-rep{background:none;border:0;color:#8193ad;font:600 .68rem var(--font,system-ui);cursor:pointer;padding:0;margin-left:.4rem}',
    '.lc-rep:hover{color:#ff8a8a}',
    '.lc-sys{color:#9fb0c8;font-size:.76rem;text-align:center;padding:.4rem;font-style:italic}',
    '.lc-f{display:flex;gap:.4rem;padding:.55rem;border-top:1px solid rgba(255,255,255,.1)}',
    '.lc-f input{flex:1;min-width:0;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);border-radius:10px;color:#fff;font:inherit;font-size:16px;padding:.5rem .65rem}',
    '.lc-f button{background:#ffd200;color:#111;border:0;border-radius:10px;font:800 .82rem var(--font,system-ui);padding:0 .8rem;cursor:pointer}',
    '.lc-w{font-size:.72rem;color:#ffcf6e;padding:0 .7rem .4rem}',
    '.lc-pill{position:fixed;right:16px;bottom:16px;z-index:900;background:rgba(12,18,32,.8);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:.6rem 1rem;font:800 .85rem var(--font,system-ui);cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.4)}',
    '.lc-pill i{display:inline-block;min-width:1.3em;margin-left:.3rem;background:#e11d2e;border-radius:999px;font-style:normal;font-size:.7rem;padding:.05rem .35rem}',
    '@media (max-width:640px){.lc{left:8px;right:8px;width:auto;bottom:8px;height:42vh}}'
  ].join('');
  document.head.appendChild(css);

  function demoOn() { return !!(window.GFNDemo && GFNDemo.on()); }
  function clock(ms) { return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }); }

  /* ================= the player ================= */
  function mount(el, o) {
    var state = null, beatT = null, pollT = null, cur = null;
    el.innerHTML = '<div class="lv"></div>'; var box = el.firstChild;
    function top(badge) { return '<div class="lv-top">' + badge + '<span class="lv-ttl">' + E(o.title || '') + '</span></div>'; }

    function promo() {
      if (cur === 'promo') return; cur = 'promo'; stopBeat();
      var src = PROMOS[Math.floor(Math.random() * PROMOS.length)];
      var t = o.startsAt ? new Date(o.startsAt) : null, later = t && t - Date.now() > 3 * 36e5; // hours or days away: nobody should sit and wait
      box.innerHTML = '<video autoplay muted loop playsinline preload="auto" poster="' + src.replace('.mp4', '.jpg') + '" src="' + src + '"></video>' + top('<span class="lv-badge soon">' + (later ? 'COMING UP' : 'STARTING SOON') + '</span>') +
        '<div class="lv-promo-cap"><div><b>' + (o.owns ? 'You\'re in! The game starts right here.' : 'Live soon') + '</b><small>' +
        (t ? 'Kickoff is ' + t.toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' }) + '. ' : '') +
        (later ? 'Come back to this page then and it starts by itself.' : 'Stay on this page. It switches on by itself when the camera goes live.') + '</small></div><button class="lv-unmute" type="button">🔊 Sound on</button></div>';
      var v = box.querySelector('video');
      v.onerror = function () { v.remove(); }; // no promo file → the dark card still says what's coming
      box.querySelector('.lv-unmute').onclick = function () { v.muted = !v.muted; this.textContent = v.muted ? '🔊 Sound on' : '🔇 Sound off'; };
    }
    function ended() {
      cur = 'ended'; stopBeat();
      box.innerHTML = top('<span class="lv-badge soon">■ ENDED</span>') + '<div class="lv-msg"><div><div style="font-size:2rem">🏁</div><h3>That\'s the final whistle — the live is over.</h3>' +
        '<p>Lives aren\'t replayed. The edited game (every play, cleaned up) goes on sale here within 72 hours — your Team Pass or bundle already covers it.</p></div></div>';
    }
    function msg(icon, h, p, btn) {
      box.innerHTML = top('<span class="lv-badge"><i></i>LIVE</span>') + '<div class="lv-msg"><div><div style="font-size:2rem">' + icon + '</div><h3>' + h + '</h3><p>' + p + '</p>' + (btn || '') + '</div></div>';
    }

    /* our controls over any source */
    function player(src) {
      if (cur === 'live:' + JSON.stringify(src)) return; cur = 'live:' + JSON.stringify(src);
      var media = '';
      if (src.type === 'youtube') {
        var q = 'autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&playsinline=1&disablekb=1&fs=0&iv_load_policy=3&enablejsapi=1&origin=' + encodeURIComponent(location.origin);
        media = '<iframe allow="autoplay; encrypted-media; picture-in-picture" title="Live game" src="https://www.youtube-nocookie.com/embed/' + E(src.id) + '?' + q + '"></iframe><div class="lv-shield"></div>';
      } else media = '<video autoplay muted playsinline></video><div class="lv-shield"></div>';
      box.innerHTML = media + top('<span class="lv-badge"><i></i>LIVE</span>') +
        '<div class="lv-bar"><button data-k="play" aria-label="Pause">⏸</button><button data-k="mute" aria-label="Sound on">🔇</button><input data-k="vol" type="range" min="0" max="100" value="80" aria-label="Volume">' +
        '<span class="lv-sp"></span><button data-k="live" title="Jump to live">● Live</button><button data-k="fs" aria-label="Full screen">⛶</button></div>';
      var ifr = box.querySelector('iframe'), vid = box.querySelector('video'), muted = true, paused = false;
      function yt(func, args) { if (ifr && ifr.contentWindow) ifr.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*'); }
      if (vid) {
        if (src.type === 'hls' && !vid.canPlayType('application/vnd.apple.mpegurl')) {
          var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js';
          s.onload = function () { if (window.Hls && Hls.isSupported()) { var h = new Hls({ lowLatencyMode: true }); h.loadSource(src.url); h.attachMedia(vid); } };
          document.head.appendChild(s);
        } else if (src.type === 'demo') {
          var i = 0; vid.src = DEMO_FEED[0]; vid.onended = function () { i = (i + 1) % DEMO_FEED.length; vid.src = DEMO_FEED[i]; vid.play().catch(function () {}); };
        } else vid.src = src.url;
        vid.play().catch(function () {});
      }
      var bar = box.querySelector('.lv-bar');
      box.querySelector('.lv-shield').onclick = function () { box.classList.toggle('show'); };
      bar.onclick = function (e) {
        var k = e.target.dataset.k; if (!k) return;
        if (k === 'play') { paused = !paused; if (vid) paused ? vid.pause() : vid.play(); else yt(paused ? 'pauseVideo' : 'playVideo'); e.target.textContent = paused ? '▶' : '⏸'; box.classList.toggle('paused', paused); }
        if (k === 'mute') { muted = !muted; if (vid) vid.muted = muted; else yt(muted ? 'mute' : 'unMute'); e.target.textContent = muted ? '🔇' : '🔊'; }
        if (k === 'live') { if (vid && isFinite(vid.duration) && src.type === 'hls') vid.currentTime = vid.duration - 2; else if (ifr) yt('seekTo', [1e9, true]); if (paused) bar.querySelector('[data-k=play]').click(); }
        if (k === 'fs') { var f = box.requestFullscreen || box.webkitRequestFullscreen; if (document.fullscreenElement) document.exitFullscreen(); else if (f) f.call(box); else if (vid && vid.webkitEnterFullscreen) vid.webkitEnterFullscreen(); }
      };
      bar.querySelector('[data-k=vol]').oninput = function () { var v = +this.value; if (vid) vid.volume = v / 100; else yt('setVolume', [v]);
        if (muted && v > 0) bar.querySelector('[data-k=mute]').click(); };
    }

    /* one stream per account: check in while watching */
    function stopBeat() { clearInterval(beatT); beatT = null; }
    function watch(take) {
      return API('/live', { action: 'watch', game: o.game, take: !!take }).then(function (j) {
        if (j.source) { player(j.source); if (!beatT && !j.open) beatT = setInterval(function () { watch(false); }, (j.beat || 30) * 1000); return; }
        stopBeat(); cur = null;
        if (j.busy) return msg('📺', 'Watching on ' + E(j.device), 'One live stream at a time per account — so a pass can\'t be shared around. You can still be signed in on 3 devices.',
          '<button class="btn btn-primary" data-take>Watch here instead</button>'), box.querySelector('[data-take]').onclick = function () { watch(true); };
        if (j.noTicket) return msg('🎟️', 'This live needs a ticket', 'Buy the live stream or a Team Pass below and it starts right here.');
        if (j.signedOut) return msg('🔑', 'Sign in to watch', 'Use the account you bought with.', '<button class="btn btn-primary" data-in>Sign in</button>'), box.querySelector('[data-in]').onclick = function () { GFN.openAuth('Sign in to watch the live.', function () { location.reload(); }); };
        if (j.notLive) return j.state === 'ended' ? ended() : promo();
        msg('📶', 'Reconnecting…', E(j.error || 'Hang tight — trying again.'));
      });
    }
    window.addEventListener('pagehide', function () { if (beatT) API('/live', { action: 'leave', game: o.game }, true); });

    function apply(st) {
      state = st; if (o.onState) o.onState(st);
      if (st === 'ended') return ended();
      if (st !== 'live') return promo();
      if (!o.owns) return msg('🔴', 'This game is live right now', 'Grab the live stream or a Team Pass below — it starts playing here the second you pay.');
      if (!String(cur || '').startsWith('live:')) watch(false);
    }
    if (o.demo) { state = 'live'; player({ type: 'demo' }); return; }
    function poll() { fetch(GFNAcctBase() + '/live?game=' + encodeURIComponent(o.game)).then(function (r) { return r.json(); }).then(function (j) { if (j.state !== state) apply(j.state); }, function () {}); }
    promo(); poll(); pollT = setInterval(poll, 15000);
  }
  function GFNAcctBase() { var o = localStorage.getItem('gfn_api_base'); if (o) return o; var h = location.hostname; return (h === 'localhost' || h === '127.0.0.1' || location.protocol === 'file:') ? 'https://mygamefilmnow.vercel.app/api' : '/api'; }

  /* ================= the chat bubble ================= */
  var DEMO_FANS = [['Lisa M.', 'Let\'s go Lumberjacks!! 🪓'], ['Coach Mike', 'Great hustle on that kick cover.'], ['Grandpa Joe', 'Watching from Ohio — go #22!'], ['Dan R.', 'Storm defense is quick tonight'],
    ['Aunt Tasha', 'Sending love from Atlanta 💙'], ['Keisha W.', 'That block by #55 opened everything'], ['Ben K.', 'number 7 is trash, bench him'], ['Rosa P.', 'Nice catch!!'], ['Mr. Alvarez', 'Proud of these kids 👏']];
  function chat(o) {
    if (document.querySelector('.lc,.lc-pill')) return;
    var demo = !!o.demo, msgs = [], last = 0, me = { warnings: 0, muted: false }, unseen = 0, open = true, pollT = null;
    var DK = 'gfn_lc_demo_' + o.game;
    var w = document.createElement('div'); w.className = 'lc'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Live chat');
    w.innerHTML = '<div class="lc-h"><div style="flex:1"><div class="lc-grip"></div><div style="display:flex;align-items:center;gap:.5rem"><b>💬 Live chat</b><small>cheer the effort · keep it kind</small></div></div><button class="lc-x" aria-label="Close chat">✕</button></div>' +
      '<div class="lc-l" aria-live="polite"></div><div class="lc-w" hidden></div><form class="lc-f"><input maxlength="200" placeholder="Say something about the game…" aria-label="Chat message"><button>Send</button></form>';
    var pill = document.createElement('button'); pill.className = 'lc-pill'; pill.type = 'button'; pill.hidden = true; pill.innerHTML = '💬 Chat<i hidden></i>';
    document.body.appendChild(w); document.body.appendChild(pill);
    var list = w.querySelector('.lc-l'), warnEl = w.querySelector('.lc-w'), inp = w.querySelector('input');

    function draw() {
      list.innerHTML = '<div class="lc-sys">Messages show a time. Tap “Report” on anything unkind — it\'s checked right away. 4 warnings pauses your chat.</div>' +
        msgs.map(function (m) { return '<div class="lc-m' + (m.mine ? ' me' : '') + '"><b>' + E(m.name) + '</b><time>' + clock(m.at) + '</time>' + (m.mine ? '' : '<button class="lc-rep" data-rep="' + m.id + '">Report</button>') + '<p>' + E(m.text) + '</p></div>'; }).join('');
      list.scrollTop = list.scrollHeight;
      warnEl.hidden = !(me.warnings || me.muted);
      warnEl.textContent = me.muted ? '🔇 Your chat is paused after 4 warnings. You can still watch.' : '⚠️ Warning ' + me.warnings + ' of 4 — next ones pause your chat.';
      inp.disabled = me.muted;
    }
    function add(arr) { arr.forEach(function (m) { if (!msgs.some(function (x) { return x.id === m.id; })) { msgs.push(m); if (!open) unseen++; } last = Math.max(last, m.id); }); msgs = msgs.slice(-150); badge(); }
    function badge() { var i = pill.querySelector('i'); i.hidden = !unseen; i.textContent = unseen > 9 ? '9+' : unseen; }
    function toast(t) { if (window.GFNPlays) GFNPlays.toast(t, 3800); else alert(t); }

    /* live: the server · demo: this browser */
    function load() {
      if (demo) return;
      API('/live', { action: 'chat_list', game: o.game, after: last }).then(function (j) {
        if (j.off) { list.innerHTML = '<div class="lc-sys">Live chat opens when accounts are switched on.</div>'; clearInterval(pollT); return; }
        if (j.messages) add(j.messages);
        if (j.hidden && j.hidden.length) msgs = msgs.filter(function (m) { return j.hidden.indexOf(m.id) < 0; });
        if (j.me) me = j.me;
        draw();
      });
    }
    if (demo) {
      var saved = JSON.parse(localStorage.getItem(DK) || 'null');
      if (saved) { msgs = saved.msgs; me = saved.me; } else { var t0 = Date.now() - 9 * 60e3; msgs = DEMO_FANS.slice(0, 7).map(function (f, i) { return { id: i + 1, name: f[0], text: f[1], at: t0 + i * 80e3 }; }); }
      last = msgs.reduce(function (a, m) { return Math.max(a, m.id); }, 0);
      var k = 7; pollT = setInterval(function () { var f = DEMO_FANS[k++ % DEMO_FANS.length]; add([{ id: ++last, name: f[0], text: f[1], at: Date.now() }]); save(); draw(); }, 7000);
    } else { load(); pollT = setInterval(load, 4000); }
    function save() { if (demo) localStorage.setItem(DK, JSON.stringify({ msgs: msgs.slice(-60), me: me })); }
    draw();

    w.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var v = inp.value.trim(); if (!v) return;
      if (demo) {
        if (/\b(stupid|trash|sucks?|idiot|loser|garbage|worst|bench him)\b/i.test(v)) { me.warnings++; if (me.warnings >= 4) me.muted = true; save(); draw(); return toast('🙏 That one won\'t post — it\'s a warning (' + me.warnings + ' of 4). Cheer the effort!'); }
        var u = GFN.user(); add([{ id: ++last, name: u ? u.name.split(' ')[0] + ' ' + ((u.name.split(' ')[1] || '')[0] || '') + '.' : 'You', text: v, at: Date.now(), mine: true }]); inp.value = ''; save(); return draw();
      }
      if (!GFNAcct.server.on()) return GFN.openAuth('Sign in to chat during the live.', function () { location.reload(); });
      API('/live', { action: 'chat_send', game: o.game, text: v }).then(function (j) {
        if (j.message) { inp.value = ''; add([j.message]); draw(); }
        else { if (j.muted) { me.muted = true; draw(); } toast(j.error || 'Could not send.'); }
      });
    };
    list.onclick = function (e) {
      var id = e.target.dataset && e.target.dataset.rep; if (!id) return; id = +id;
      e.target.textContent = 'Checking…'; e.target.disabled = true;
      if (demo) {
        var m = msgs.filter(function (x) { return x.id === id; })[0];
        setTimeout(function () {
          if (m && /\b(trash|bench him|stupid|sucks?|idiot|loser)\b/i.test(m.text)) { msgs = msgs.filter(function (x) { return x.id !== id; }); save(); draw(); toast('✅ AI check: that broke the rules — removed, and the sender got a warning.'); }
          else { e.target.textContent = 'Reported'; toast('👍 AI check: that one\'s OK, so it stays. Staff can still look.'); }
        }, 900);
        return;
      }
      if (!GFNAcct.server.on()) return GFN.openAuth('Sign in to report a message.', function () {});
      API('/live', { action: 'chat_report', id: id }).then(function (j) {
        if (j.verdict === 'remove') { msgs = msgs.filter(function (x) { return x.id !== id; }); draw(); toast('✅ Removed — thanks for keeping it kind. The sender got a warning.'); }
        else if (j.verdict === 'ok') { e.target.textContent = 'Reported'; toast('👍 We checked it — it follows the rules, so it stays. Staff can still look.'); }
        else { e.target.textContent = 'Reported'; toast(j.error || '👀 Thanks — a staff member will look at it.'); }
      });
    };

    /* close, drag anywhere, drag down to tuck it away (phones) */
    function hide() { open = false; w.hidden = true; pill.hidden = false; badge(); }
    function show() { open = true; unseen = 0; w.hidden = false; pill.hidden = true; w.style.transform = ''; list.scrollTop = list.scrollHeight; inp.blur(); }
    w.querySelector('.lc-x').onclick = hide; pill.onclick = show;
    var h = w.querySelector('.lc-h'), sx, sy, ox, oy, dragging = false, mobile = function () { return innerWidth <= 640; };
    h.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.lc-x')) return; dragging = true; h.setPointerCapture(e.pointerId);
      var r = w.getBoundingClientRect(); sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
    });
    h.addEventListener('pointermove', function (e) {
      if (!dragging) return; var dx = e.clientX - sx, dy = e.clientY - sy;
      if (mobile()) { w.style.transform = 'translateY(' + Math.max(0, dy) + 'px)'; w.style.opacity = String(Math.max(.3, 1 - Math.max(0, dy) / 300)); return; }
      var x = Math.min(Math.max(4, ox + dx), innerWidth - w.offsetWidth - 4), y = Math.min(Math.max(4, oy + dy), innerHeight - 60);
      w.style.left = x + 'px'; w.style.top = y + 'px'; w.style.right = 'auto'; w.style.bottom = 'auto';
    });
    h.addEventListener('pointerup', function (e) {
      if (!dragging) return; dragging = false;
      if (mobile()) { var dy = e.clientY - sy; w.style.opacity = ''; if (dy > 110) hide(); else w.style.transform = ''; }
    });
  }

  window.GFNLive = { mount: mount, chat: chat };
})();
