/* ============================================================
   GameFilmNow — the intro stage (same file in app/ and team/)

   Draws what goes on air: a player's intro card, a team's opening
   and closing card, and a whole lineup played through. It is a
   1920 × 1080 picture that shrinks to fit whatever box it is put in,
   so the OBS overlay, the try-it page and the preview on a player's
   profile all show exactly the same thing.

   var st = GFNStage.mount(box, { onState: fn })
   st.card(item, opts)        one player. opts: look, speed, hold, label, i, n, sfx
   st.bumper(team, opts)      a team's card. opts: kind 'in'|'out', label, look, speed
   st.run(items, opts)        opening card → every player → closing card
   st.clear() · st.pause() · st.resume() · st.next() · st.preload(urls)

   item = { team:{ name, squad, c1, c2, logo, art:{ img, video } },
            player:{ slug, name, num, pos },
            intro:{ photo, video, audio, facts:[], shouts:[] } }
   Looks: 'full' (fills the screen), 'side' (a card over the game), 'bar' (a strip along the bottom).
   ============================================================ */
window.GFNStage = (function () {
  var POS = { QB: 'Quarterback', RB: 'Running Back', FB: 'Fullback', WR: 'Wide Receiver', TE: 'Tight End', OL: 'Offensive Line', C: 'Center', G: 'Guard', T: 'Tackle', OT: 'Tackle', OG: 'Guard',
    DL: 'Defensive Line', DE: 'Defensive End', DT: 'Defensive Tackle', NT: 'Nose Tackle', LB: 'Linebacker', MLB: 'Linebacker', OLB: 'Linebacker', CB: 'Cornerback', DB: 'Defensive Back', S: 'Safety', FS: 'Safety', SS: 'Safety',
    K: 'Kicker', P: 'Punter', LS: 'Long Snapper', KR: 'Kick Returner', PR: 'Punt Returner', ATH: 'Athlete' };
  var TWO = /^(red|black|blue|gold|golden|green|white|silver|purple|crimson|fighting|flying|mighty|wild|lady|war|sun|river|thunder|night|sea|sand|yellow)$/i;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hex(c, d) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : d; }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function lum(h) { return rgb(h).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [.2126, .7152, .0722][i]; }, 0); }
  function mix(h, to, k) { var a = rgb(h), b = rgb(to); return '#' + a.map(function (v, i) { return ('0' + Math.round(v + (b[i] - v) * k).toString(16)).slice(-2); }).join(''); }
  /* the team's color, bright enough to read on a dark screen, and the ink that reads on top of it */
  function tone(t) { var c1 = hex(t && t.c1, '#ffd200'), c2 = hex(t && t.c2, '#14141a'), hi = c1, k = 0; while (lum(hi) < .22 && k++ < 12) hi = mix(hi, '#ffffff', .14);
    return { c1: c1, c2: lum(c2) > .12 ? mix(c2, '#000000', .6) : c2, hi: hi, ink: lum(hi) > .4 ? '#0a0a0c' : '#ffffff' }; }
  function parts(t) { var s = String((t && t.name) || '').trim(), w = s.split(/\s+/), n = w.length > 2 && TWO.test(w[w.length - 2]) ? 2 : 1;
    if (w.length < 2 || (w.length === 2 && w[0].length < 3)) return { town: '', nick: s }; return { town: w.slice(0, -n).join(' '), nick: w.slice(-n).join(' ') }; }
  function initials(n) { return String(n || '?').split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(); }
  function safe(u) { return /^(https?:\/\/|blob:|data:(image|video|audio)\/|\/|\.{0,2}\/?[\w-])/.test(u || '') && !/^javascript:/i.test(u) ? u : ''; }
  function logo(t, tn) { var u = safe(t && t.logo); return u ? '<img alt="" src="' + esc(u) + '">' : '<i style="background:linear-gradient(135deg,' + tn.c1 + ',' + tn.c2 + ')">' + esc(initials(parts(t).nick || (t && t.name))) + '</i>'; }

  var CSS = '.gsw{position:absolute;inset:0;overflow:hidden;background:transparent;contain:strict}' +
  '.gs{position:absolute;left:50%;top:50%;width:1920px;height:1080px;margin:-540px 0 0 -960px;transform:scale(var(--k,1));font-family:Inter,"Segoe UI",system-ui,-apple-system,Arial,sans-serif;color:#fff;--sp:1;-webkit-font-smoothing:antialiased}' +
  '.gs *{box-sizing:border-box;margin:0;padding:0}.gs.paused *{animation-play-state:paused!important}' +
  '.gs-scene{position:absolute;inset:0;--c1:#ffd200;--c2:#14141a;--hi:#ffd200;--ink:#0a0a0c;transition:opacity calc(.38s/var(--sp)) ease,transform calc(.38s/var(--sp)) ease}' +
  '.gs-scene.out{opacity:0;pointer-events:none}.gs-scene.look-full.out{transform:scale(1.03)}.gs-scene.look-side.out .gs-panel{transform:translateX(-80px)}.gs-scene.look-bar.out .gs-bar{transform:translateY(60px)}' +
  '.gs-d{font-family:Anton,"Arial Narrow",Impact,sans-serif;font-weight:400;text-transform:uppercase;letter-spacing:.01em;line-height:.95}' +
  /* ---- the moving background ---- */
  '.gs-bg{position:absolute;inset:0;overflow:hidden;background:radial-gradient(120% 90% at 78% 20%,color-mix(in srgb,var(--c1) 34%,#06070b) 0,#06070b 62%),#06070b;animation:gsIn calc(.45s/var(--sp)) ease both}' +
  '.gs-art{position:absolute;inset:0}.gs-art img,.gs-art video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.62;animation:gsDrift calc(14s/var(--sp)) ease-in-out infinite alternate}' +
  '.gs-shade{position:absolute;inset:0;background:linear-gradient(100deg,rgba(4,5,9,.9) 0,rgba(4,5,9,.42) 44%,rgba(4,5,9,.82) 100%),linear-gradient(0deg,rgba(4,5,9,.92) 0,rgba(4,5,9,0) 34%)}' +
  '.gs-lines{position:absolute;inset:-10%;background:repeating-linear-gradient(104deg,rgba(255,255,255,.045) 0 3px,transparent 3px 132px);animation:gsSlide calc(9s/var(--sp)) linear infinite}' +
  '.gs-beams i{position:absolute;top:-30%;height:160%;width:210px;background:linear-gradient(90deg,transparent,var(--hi),transparent);opacity:.2;transform:skewX(-16deg);filter:blur(22px);animation:gsBeam calc(5.2s/var(--sp)) cubic-bezier(.5,0,.3,1) infinite}' +
  '.gs-beams i:nth-child(2){width:90px;opacity:.34;animation-duration:calc(3.6s/var(--sp));animation-delay:calc(-1.4s/var(--sp));filter:blur(9px)}.gs-beams i:nth-child(3){width:340px;opacity:.12;animation-duration:calc(7.4s/var(--sp));animation-delay:calc(-3s/var(--sp))}' +
  '.gs-ghost{position:absolute;right:-40px;bottom:-190px;font-size:900px;color:transparent;-webkit-text-stroke:3px color-mix(in srgb,var(--hi) 30%,transparent);opacity:.5;animation:gsGhost calc(12s/var(--sp)) ease-in-out infinite alternate}' +
  '.gs-wipe{position:absolute;top:-10%;left:-70%;width:60%;height:120%;background:linear-gradient(90deg,var(--c1),var(--hi));transform:skewX(-16deg);animation:gsWipe calc(.75s/var(--sp)) cubic-bezier(.7,0,.2,1) both;box-shadow:120px 0 0 -30px rgba(255,255,255,.85),-160px 0 0 -60px var(--c2)}' +
  /* ---- full screen: the player ---- */
  '.gs-media{position:absolute;left:104px;top:86px;width:700px;height:836px;animation:gsMedia calc(.7s/var(--sp)) cubic-bezier(.2,.9,.2,1) calc(.18s/var(--sp)) both}' +
  '.gs-frame{position:absolute;inset:0;overflow:hidden;clip-path:polygon(9% 0,100% 0,91% 100%,0 100%);background:linear-gradient(150deg,var(--c1),var(--c2) 72%)}' +
  '.gs-frame img,.gs-frame video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 22%}.gs-frame img{animation:gsKen calc(9s/var(--sp)) ease-out both}' +
  '.gs-frame:after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,rgba(4,5,9,.55),transparent 38%)}' +
  '.gs-none{position:absolute;inset:0;display:grid;place-items:center;text-align:center}.gs-none b{font-size:380px;color:var(--ink);opacity:.92;line-height:.8}.gs-none small{display:block;font-size:54px;letter-spacing:.2em;color:var(--ink);opacity:.6;margin-top:18px}.gs-nl{display:block;width:430px;height:430px;margin:0 auto}.gs-nl img{position:static;width:100%;height:100%;object-fit:contain;animation:none;filter:drop-shadow(0 18px 40px rgba(0,0,0,.6))}.gs-panel .gs-nl{width:330px;height:330px}.gs-bar .gs-nl{width:130px;height:130px}' +
  '.gs-edge{position:absolute;inset:-14px -22px;clip-path:polygon(9% 0,100% 0,91% 100%,0 100%);background:var(--hi);z-index:-1;transform:translate(26px,18px);opacity:.95}' +
  '.gs-info{position:absolute;left:876px;right:92px;top:104px}' +
  '.gs-team{display:flex;align-items:center;gap:22px;animation:gsUp calc(.5s/var(--sp)) ease calc(.35s/var(--sp)) both}' +
  '.gs-logo{width:92px;height:92px;flex:none;display:grid;place-items:center}.gs-logo img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 6px 14px rgba(0,0,0,.6))}.gs-logo i{width:100%;height:100%;border-radius:22%;display:grid;place-items:center;font:400 40px Anton,Impact,sans-serif;font-style:normal;color:#fff;border:3px solid rgba(255,255,255,.3)}' +
  '.gs-team small{display:block;font-size:24px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;color:rgba(255,255,255,.72)}.gs-team b{display:block;font:400 50px/1 Anton,Impact,sans-serif;text-transform:uppercase;letter-spacing:.02em}' +
  '.gs-team em{margin-left:auto;font-style:normal;font-weight:900;font-size:26px;letter-spacing:.12em;padding:10px 20px;border:3px solid var(--hi);color:var(--hi);border-radius:8px}' +
  '.gs-who{display:flex;align-items:flex-end;gap:30px;margin-top:38px}' +
  '.gs-num{font-size:236px;color:var(--hi);line-height:.8;text-shadow:0 10px 40px rgba(0,0,0,.5);animation:gsPop calc(.55s/var(--sp)) cubic-bezier(.2,1.4,.3,1) calc(.42s/var(--sp)) both}' +
  '.gs-name{font-size:118px;line-height:.9;text-shadow:0 8px 30px rgba(0,0,0,.6);min-width:0;overflow:hidden;padding-top:8px}.gs-name span{display:block;white-space:nowrap;animation:gsRise calc(.5s/var(--sp)) cubic-bezier(.2,.9,.2,1) both}' +
  '.gs-name span:nth-child(1){animation-delay:calc(.5s/var(--sp))}.gs-name span:nth-child(2){animation-delay:calc(.6s/var(--sp))}.gs-name.long{font-size:92px}.gs-name.xlong{font-size:72px}' +
  '.gs-pos{display:inline-block;margin-top:26px;background:var(--hi);color:var(--ink);font-weight:900;font-size:30px;letter-spacing:.2em;text-transform:uppercase;padding:12px 26px 12px 22px;clip-path:polygon(0 0,100% 0,calc(100% - 18px) 100%,0 100%);animation:gsUp calc(.45s/var(--sp)) ease calc(.72s/var(--sp)) both}' +
  '.gs-cols{display:grid;grid-template-columns:1.25fr 1fr;gap:44px;margin-top:44px}.gs-cols.one{grid-template-columns:1fr}' +
  '.gs-cols h4{font-size:22px;font-weight:900;letter-spacing:.26em;text-transform:uppercase;color:var(--hi);margin-bottom:16px;display:flex;align-items:center;gap:14px;animation:gsUp calc(.4s/var(--sp)) ease both;animation-delay:calc(var(--d,1s)/var(--sp))}.gs-cols h4:after{content:"";flex:1;height:3px;background:linear-gradient(90deg,var(--hi),transparent)}' +
  '.gs-cols p{font-size:35px;font-weight:700;line-height:1.22;margin-bottom:16px;padding-left:26px;position:relative;text-shadow:0 3px 14px rgba(0,0,0,.7);animation:gsFact calc(.42s/var(--sp)) cubic-bezier(.2,.9,.2,1) both;animation-delay:calc(var(--d,1s)/var(--sp));overflow-wrap:anywhere}' +
  '.gs-cols p:before{content:"";position:absolute;left:0;top:.36em;width:12px;height:12px;background:var(--hi);transform:rotate(45deg)}' +
  '.gs-shouts p{font-size:33px}.gs-shouts p:before{content:"";width:0;height:0;background:none;border:8px solid transparent;border-left:13px solid var(--hi);transform:none;top:.3em}' +
  '.gs-foot{position:absolute;left:0;right:0;bottom:0;height:96px;display:flex;align-items:center;gap:28px;padding:0 92px 0 104px;animation:gsUp calc(.5s/var(--sp)) ease calc(.3s/var(--sp)) both}' +
  '.gs-label{font:400 34px/1 Anton,Impact,sans-serif;letter-spacing:.14em;text-transform:uppercase}.gs-count{font-weight:900;font-size:24px;letter-spacing:.14em;color:var(--hi)}' +
  '.gs-pips{display:flex;gap:7px;flex:1}.gs-pips i{height:7px;flex:1;max-width:54px;background:rgba(255,255,255,.22);border-radius:4px}.gs-pips i.on{background:var(--hi)}' +
  '.gs-bug{margin-left:auto;font-weight:900;font-size:22px;letter-spacing:.06em;color:rgba(255,255,255,.78);white-space:nowrap}.gs-bug b{color:#ffd200}' +
  /* ---- a team's opening and closing card ---- */
  '.gs-bump .gs-art img,.gs-bump .gs-art video{opacity:.8}.gs-bump .gs-shade{background:radial-gradient(60% 70% at 50% 50%,rgba(4,5,9,.3),rgba(4,5,9,.88))}' +
  '.gs-bc{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:70px;padding:0 120px 40px}' +
  '.gs-bl{width:390px;height:390px;flex:none;display:grid;place-items:center;position:relative;animation:gsLogo calc(.8s/var(--sp)) cubic-bezier(.2,1.3,.3,1) calc(.25s/var(--sp)) both}' +
  '.gs-bl:before{content:"";position:absolute;inset:-26px;border-radius:50%;border:5px solid var(--hi);border-left-color:transparent;border-bottom-color:transparent;animation:gsSpin calc(3.5s/var(--sp)) linear infinite}' +
  '.gs-bl img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 16px 40px rgba(0,0,0,.7))}.gs-bl i{width:86%;height:86%;border-radius:22%;display:grid;place-items:center;font:400 170px Anton,Impact,sans-serif;font-style:normal;border:6px solid rgba(255,255,255,.3)}' +
  '.gs-bt{min-width:0}.gs-bt small{display:block;font-size:44px;font-weight:800;letter-spacing:.3em;text-transform:uppercase;color:rgba(255,255,255,.8);animation:gsUp calc(.5s/var(--sp)) ease calc(.5s/var(--sp)) both}' +
  '.gs-bt b{display:block;font:400 190px/.9 Anton,Impact,sans-serif;text-transform:uppercase;text-shadow:0 12px 50px rgba(0,0,0,.6);animation:gsRise calc(.6s/var(--sp)) cubic-bezier(.2,.9,.2,1) calc(.58s/var(--sp)) both;white-space:nowrap}.gs-bt b.long{font-size:136px}.gs-bt b.xlong{font-size:104px}' +
  '.gs-bt em{display:inline-block;font-style:normal;margin-top:30px;background:var(--hi);color:var(--ink);font-weight:900;font-size:40px;letter-spacing:.24em;text-transform:uppercase;padding:16px 40px 16px 30px;clip-path:polygon(0 0,100% 0,calc(100% - 24px) 100%,0 100%);animation:gsUp calc(.5s/var(--sp)) ease calc(.85s/var(--sp)) both}' +
  '.gs-bt u{text-decoration:none;font-weight:900;font-size:30px;letter-spacing:.14em;border:3px solid var(--hi);color:var(--hi);border-radius:8px;padding:8px 18px;margin-left:22px;vertical-align:middle}' +
  /* ---- the card that sits over the game, and the strip ---- */
  '.gs-panel{position:absolute;left:84px;bottom:84px;width:560px;border-radius:18px;overflow:hidden;background:#0b0c11;box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 0 3px color-mix(in srgb,var(--hi) 70%,transparent);transition:transform calc(.38s/var(--sp)) ease;animation:gsSideIn calc(.6s/var(--sp)) cubic-bezier(.2,.9,.2,1) both}' +
  '.gs-panel .gs-frame{position:relative;inset:auto;height:600px;clip-path:none}.gs-panel .gs-art{height:600px;inset:0 0 auto}.gs-panel .gs-none b{font-size:300px}' +
  '.gs-plate{display:flex;align-items:center;gap:20px;padding:20px 24px;background:linear-gradient(100deg,var(--c1),var(--c2) 130%);position:relative}' +
  '.gs-plate .gs-num{font-size:104px;color:#fff;animation:none;text-shadow:0 4px 18px rgba(0,0,0,.45)}.gs-plate h1{font:400 54px/.95 Anton,Impact,sans-serif;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 3px 12px rgba(0,0,0,.4)}' +
  '.gs-plate p{font-weight:800;font-size:21px;letter-spacing:.14em;text-transform:uppercase;margin-top:8px;color:rgba(255,255,255,.9);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gs-plate>div{min-width:0;flex:1}.gs-plate .gs-logo{width:76px;height:76px}' +
  '.gs-panel .gs-plate .gs-num{font-size:86px}.gs-panel .gs-plate h1{font-size:46px;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.gs-panel .gs-plate h1.long{font-size:38px}.gs-panel .gs-plate p span{display:none}.gs-bar .gs-plate h1.long{font-size:42px}' +
  '.gs-rot{position:relative;height:120px;background:#0b0c11;overflow:hidden}.gs-rot div{position:absolute;inset:0;padding:18px 26px;display:flex;flex-direction:column;justify-content:center;opacity:0;transform:translateY(22px);transition:opacity calc(.35s/var(--sp)),transform calc(.35s/var(--sp))}' +
  '.gs-rot div.on{opacity:1;transform:none}.gs-rot small{font-size:17px;font-weight:900;letter-spacing:.24em;color:var(--hi);text-transform:uppercase}.gs-rot span{font-size:28px;font-weight:700;line-height:1.2;margin-top:6px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
  '.gs-bar{position:absolute;left:96px;right:96px;bottom:70px;height:196px;display:flex;align-items:stretch;border-radius:16px;overflow:hidden;background:#0b0c11;box-shadow:0 26px 70px rgba(0,0,0,.6),0 0 0 3px color-mix(in srgb,var(--hi) 70%,transparent);transition:transform calc(.38s/var(--sp)) ease;animation:gsBarIn calc(.55s/var(--sp)) cubic-bezier(.2,.9,.2,1) both}' +
  '.gs-bar .gs-frame{position:relative;inset:auto;width:196px;flex:none;clip-path:none}.gs-bar .gs-none b{font-size:120px}.gs-bar .gs-none small{display:none}' +
  '.gs-bar .gs-plate{flex:none;width:800px;padding:0 30px}.gs-bar .gs-rot{flex:1;height:auto}.gs-bar .gs-rot div{padding:0 34px}.gs-bar .gs-rot span{font-size:32px}' +
  '.gs-bump.look-bar .gs-plate,.gs-bump.look-side .gs-plate{width:auto;flex:1}.gs-bump .gs-plate h1{font-size:70px}.gs-bump.look-side .gs-plate h1{font-size:50px}.gs-bump .gs-plate .gs-logo{width:128px;height:128px}.gs-bump.look-side .gs-panel{width:700px}' +
  '@keyframes gsIn{from{opacity:0}}@keyframes gsUp{from{opacity:0;transform:translateY(26px)}}@keyframes gsRise{from{opacity:0;transform:translateY(105%)}}@keyframes gsPop{from{opacity:0;transform:scale(1.6)}}' +
  '@keyframes gsFact{from{opacity:0;transform:translateX(-34px)}}@keyframes gsMedia{from{opacity:0;transform:translateX(-120px) skewX(-4deg)}}@keyframes gsKen{from{transform:scale(1.14)}to{transform:scale(1)}}' +
  '@keyframes gsDrift{from{transform:scale(1.06) translateX(-1%)}to{transform:scale(1.12) translateX(1.5%)}}@keyframes gsSlide{to{transform:translateX(132px)}}@keyframes gsBeam{from{left:-30%}to{left:120%}}' +
  '@keyframes gsGhost{from{transform:translateX(0)}to{transform:translateX(-70px)}}@keyframes gsWipe{from{left:-70%}to{left:130%}}@keyframes gsLogo{from{opacity:0;transform:scale(.4) rotate(-12deg)}}@keyframes gsSpin{to{transform:rotate(360deg)}}' +
  '@keyframes gsSideIn{from{opacity:0;transform:translateX(-90px)}}@keyframes gsBarIn{from{opacity:0;transform:translateY(80px)}}';
  function css() { if (document.getElementById('gsCss')) return; var s = document.createElement('style'); s.id = 'gsCss'; s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- small sounds for the cuts (made here, no files) ---------- */
  var AC = null;
  function sfx(kind, vol) {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
      var t = AC.currentTime, g = AC.createGain(); g.connect(AC.destination); vol = (vol == null ? .22 : vol);
      if (kind === 'hit') { var o = AC.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(38, t + .5); g.gain.setValueAtTime(vol * 2.2, t); g.gain.exponentialRampToValueAtTime(.001, t + .7); o.connect(g); o.start(t); o.stop(t + .75); }
      var n = AC.createBufferSource(), len = Math.floor(AC.sampleRate * .5), buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      var f = AC.createBiquadFilter(), g2 = AC.createGain(); f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(kind === 'hit' ? 300 : 500, t); f.frequency.exponentialRampToValueAtTime(kind === 'hit' ? 2400 : 5200, t + .32);
      g2.gain.setValueAtTime(.0001, t); g2.gain.exponentialRampToValueAtTime(vol, t + .16); g2.gain.exponentialRampToValueAtTime(.0001, t + .46);
      n.buffer = buf; n.connect(f); f.connect(g2); g2.connect(AC.destination); n.start(t); n.stop(t + .5);
    } catch (e) {}
  }

  function mount(box, cfg) {
    css(); cfg = cfg || {};
    var wrap = document.createElement('div'); wrap.className = 'gsw'; wrap.innerHTML = '<div class="gs"></div>'; box.appendChild(wrap);
    var gs = wrap.firstChild, cur = null, token = 0, paused = false, skip = null, state = { on: false }, cache = {}, vol = cfg.volume == null ? 1 : cfg.volume;
    function fit() { var r = wrap.getBoundingClientRect(); if (r.width) gs.style.setProperty('--k', Math.min(r.width / 1920, r.height / 1080)); }
    fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(wrap); else addEventListener('resize', fit);
    function emit(s) { state = s; if (cfg.onState) try { cfg.onState(s); } catch (e) {} }
    function src(u) { u = safe(u); return u ? (cache[u] || u) : ''; }

    /* a wait that stops while paused, ends early on "next", and gives up when something new goes on air */
    function wait(ms, tk) { return new Promise(function (ok) { var left = ms, last = Date.now();
      var iv = setInterval(function () { var now = Date.now(); if (!paused) left -= now - last; last = now;
        if (tk !== token) { clearInterval(iv); ok(false); } else if (left <= 0 || skip === tk) { clearInterval(iv); if (skip === tk) skip = null; ok(true); } }, 40); }); }

    function drop(el, sp) { if (!el) return; el.classList.add('out'); (el._media || []).forEach(function (m) { try { m.pause(); } catch (e) {} }); setTimeout(function () { el.remove(); }, 520 / (sp || 1)); }
    function scene(cls, tn, sp) { var el = document.createElement('div'); el.className = 'gs-scene ' + cls; el._media = [];
      ['c1', 'c2', 'hi', 'ink'].forEach(function (k) { el.style.setProperty('--' + k, tn[k]); }); gs.style.setProperty('--sp', sp); return el; }
    function put(el, sp) { var old = cur; cur = el; gs.appendChild(el); drop(old, sp); }
    function bg(t, big) { var a = (t && t.art) || {}, v = src(a.video), i = src(a.img);
      return '<div class="gs-bg"><div class="gs-art">' + (i ? '<img alt="" src="' + esc(i) + '">' : '') + (v ? '<video muted loop playsinline autoplay src="' + esc(v) + '"></video>' : '') + '</div><div class="gs-shade"></div><div class="gs-lines"></div><div class="gs-beams"><i></i><i></i><i></i></div>' + (big || '') + '<div class="gs-wipe"></div></div>'; }
    function teamLine(t) { var p = parts(t); return [p.nick, t && t.squad].filter(Boolean).join(' '); }
    function frame(it) { var p = it.player || {}, x = it.intro || {}, v = src(x.video), i = src(x.photo), lg = src((it.team || {}).logo);
      return '<div class="gs-frame">' + (v ? '<video muted loop playsinline preload="auto" ' + (i ? 'poster="' + esc(i) + '" ' : '') + 'src="' + esc(v) + '"></video>' : i ? '<img alt="" src="' + esc(i) + '">'
        : '<div class="gs-none gs-d"><div>' + (lg ? '<span class="gs-nl"><img alt="" src="' + esc(lg) + '"></span>' : '<b>' + esc(p.num === 0 || p.num ? p.num : initials(p.name)) + '</b>') + '<small>' + esc(p.pos || '') + '</small></div></div>') + '</div>'; }
    function rot(list) { return '<div class="gs-rot">' + list.map(function (r, i) { return '<div' + (i ? '' : ' class="on"') + '><small>' + esc(r[0]) + '</small><span>' + esc(r[1]) + '</span></div>'; }).join('') + '</div>'; }
    function lines(x) { var f = (x.facts || []).filter(Boolean).slice(0, 3), s = (x.shouts || []).filter(Boolean).slice(0, 3), out = f.map(function (v) { return ['Fun fact', v]; }); if (s.length) out.push(['Shoutouts', s.join('  ·  ')]); return out; }
    function foot(o, tn) { var n = o.n || 0, i = o.i || 0, pips = ''; if (n > 1 && n <= 26) for (var k = 0; k < n; k++) pips += '<i' + (k <= i ? ' class="on"' : '') + '></i>';
      return '<div class="gs-foot">' + (o.label ? '<span class="gs-label">' + esc(o.label) + '</span>' : '') + (n > 1 ? '<span class="gs-count">' + (i + 1) + ' / ' + n + '</span>' : '') + '<span class="gs-pips">' + pips + '</span><span class="gs-bug">▶ Game<b>Film</b>Now</span></div>'; }

    /* ---- one player ---- */
    function card(it, o) {
      o = o || {}; var tk = o._tk || ++token, sp = o.speed || 1, look = o.look || 'full', t = it.team || {}, tn = tone(t), p = it.player || {}, x = it.intro || {}, el = scene('gs-card look-' + look, tn, sp);
      var facts = (x.facts || []).filter(Boolean).slice(0, 3), shouts = (x.shouts || []).filter(Boolean).slice(0, 3), nm = String(p.name || '').trim().split(/\s+/), first = nm.length > 1 ? nm.slice(0, -1).join(' ') : nm[0] || '', last = nm.length > 1 ? nm[nm.length - 1] : '';
      var longest = Math.max(first.length, last.length), pos = POS[String(p.pos || '').toUpperCase()] || p.pos || '', num = p.num === 0 || p.num ? esc(p.num) : '';
      if (look === 'full') {
        var d = 1.0, fh = facts.map(function (f) { d += .34; return '<p style="--d:' + d.toFixed(2) + 's">' + esc(f) + '</p>'; }).join(''), d2 = facts.length ? d + .5 : 1.0, d2h = d2, sh = shouts.map(function (s) { d2 += .3; return '<p style="--d:' + d2.toFixed(2) + 's">' + esc(s) + '</p>'; }).join('');
        el.innerHTML = bg(t, num ? '<div class="gs-ghost gs-d">' + num + '</div>' : '') + '<div class="gs-media"><div class="gs-edge"></div>' + frame(it) + '</div>' +
          '<div class="gs-info"><div class="gs-team"><span class="gs-logo">' + logo(t, tn) + '</span><span><small>' + esc(parts(t).town) + '</small><b>' + esc(parts(t).nick) + '</b></span>' + (t.squad ? '<em>' + esc(t.squad) + '</em>' : '') + '</div>' +
          '<div class="gs-who">' + (num ? '<div class="gs-num gs-d">' + num + '</div>' : '') + '<h1 class="gs-name gs-d' + (longest > 12 ? ' xlong' : longest > 8 ? ' long' : '') + '"><span>' + esc(first) + '</span>' + (last ? '<span>' + esc(last) + '</span>' : '') + '</h1></div>' +
          (pos ? '<div class="gs-pos">' + esc(pos) + '</div>' : '') +
          (facts.length || shouts.length ? '<div class="gs-cols' + (facts.length && shouts.length ? '' : ' one') + '">' + (facts.length ? '<div class="gs-facts"><h4 style="--d:1s">Fun facts</h4>' + fh + '</div>' : '') + (shouts.length ? '<div class="gs-shouts"><h4 style="--d:' + d2h.toFixed(2) + 's">Shoutouts</h4>' + sh + '</div>' : '') + '</div>' : '') +
          '</div>' + foot(o, tn);
      } else {
        var plate = '<div class="gs-plate">' + (num ? '<span class="gs-num gs-d">' + num + '</span>' : '') + '<div><h1' + (String(p.name || '').length > 16 ? ' class="long"' : '') + '>' + esc(p.name || '') + '</h1><p>' + esc(pos) + '<span>' + esc((pos ? ' · ' : '') + teamLine(t)) + '</span></p></div><span class="gs-logo">' + logo(t, tn) + '</span></div>', L = lines(x);
        el.innerHTML = look === 'side' ? '<div class="gs-panel">' + frame(it) + plate + (L.length ? rot(L) : '') + '</div>' : '<div class="gs-bar">' + frame(it) + plate + (L.length ? rot(L) : '<div class="gs-rot"><div class="on"><small>' + esc(o.label || 'On the field') + '</small><span>' + esc(teamLine(t)) + '</span></div></div>') + '</div>';
      }
      put(el, sp); if (o.sfx !== false) sfx('whoosh', .16 * vol);
      var vid = el.querySelector('.gs-frame video'), aud = null, base = (facts.length || shouts.length) ? (look === 'full' ? 6.6 : 2.6 + 2.4 * lines(x).length) : 4.2, need = base, tick = null;
      el.querySelectorAll('video').forEach(function (v) { el._media.push(v); v.playbackRate = v === vid ? sp : 1; v.muted = true; var pr = v.play(); if (pr) pr.catch(function () {}); });
      if (vid) vid.addEventListener('loadedmetadata', function () { if (isFinite(vid.duration)) need = Math.max(need, Math.min(vid.duration, 9)); });
      if (safe(x.audio) && !o.mute) { aud = new Audio(src(x.audio)); aud.volume = vol; aud.playbackRate = sp; el._media.push(aud);
        aud.addEventListener('loadedmetadata', function () { if (isFinite(aud.duration)) need = Math.max(need, .45 + Math.min(aud.duration, 8) + .5); });
        setTimeout(function () { if (tk === token && !paused) { var pr = aud.play(); if (pr) pr.catch(function () {}); } }, 380 / sp); }
      var rots = el.querySelectorAll('.gs-rot div'), ri = 0;
      if (rots.length > 1) tick = setInterval(function () { if (paused || tk !== token) return; rots[ri].classList.remove('on'); ri = (ri + 1) % rots.length; rots[ri].classList.add('on'); }, 2400 / sp);
      emit({ on: true, kind: 'card', slug: p.slug, name: p.name, team: t.id, i: o.i || 0, n: o.n || 1, label: o.label || '', paused: false, hold: !!o.hold });
      return wait(700, tk).then(function (ok) { if (!ok) return false; return o.hold ? new Promise(function () {}) : wait(Math.max(need * 1000 / sp - 700, 600), tk); })
        .then(function (ok) { if (tick) clearInterval(tick); if (ok && !o._seq && tk === token) clear(); return ok; });
    }

    /* ---- a team's opening or closing card ---- */
    function bumper(t, o) {
      o = o || {}; var tk = o._tk || ++token, sp = o.speed || 1, look = o.look || 'full', tn = tone(t), p = parts(t), el = scene('gs-bump look-' + look + ' kind-' + (o.kind || 'in'), tn, sp), nick = p.nick || (t && t.name) || '';
      var label = o.label || (o.kind === 'out' ? 'Let\'s go ' + nick : 'Meet the team');
      if (look === 'full') el.innerHTML = bg(t) + '<div class="gs-bc"><div class="gs-bl">' + logo(t, tn) + '</div><div class="gs-bt">' + (p.town ? '<small>' + esc(p.town) + '</small>' : '') + '<b class="' + (nick.length > 13 ? 'xlong' : nick.length > 9 ? 'long' : '') + '">' + esc(nick) + '</b><em>' + esc(label) + '</em>' + (t && t.squad ? '<u>' + esc(t.squad) + '</u>' : '') + '</div></div>' + foot({}, tn);
      else { var plate = '<div class="gs-plate"><span class="gs-logo">' + logo(t, tn) + '</span><div><h1>' + esc(teamLine(t) || (t && t.name) || '') + '</h1><p>' + esc(label) + '</p></div></div>'; el.innerHTML = look === 'side' ? '<div class="gs-panel">' + plate + '</div>' : '<div class="gs-bar">' + plate + '</div>'; }
      put(el, sp); el.querySelectorAll('video').forEach(function (v) { el._media.push(v); var pr = v.play(); if (pr) pr.catch(function () {}); });
      if (o.sfx !== false) sfx('hit', .2 * vol);
      emit({ on: true, kind: 'bumper', team: t && t.id, i: o.i || 0, n: o.n || 0, label: label, paused: false });
      return wait((o.kind === 'out' ? 2500 : 3000) / sp, tk).then(function (ok) { if (ok && !o._seq && tk === token) clear(); return ok; });
    }

    /* ---- a whole lineup: opening card → every player → closing card ---- */
    function run(items, o) {
      o = o || {}; var tk = ++token, n = items.length, t = (items[0] || {}).team || o.team || {}, i = 0, base = { speed: o.speed, look: o.look, sfx: o.sfx, _tk: tk, _seq: true };
      function opt(more) { var x = {}; for (var k in base) x[k] = base[k]; for (var m in more) x[m] = more[m]; return x; }
      function step(ok) { if (ok === false || tk !== token) return false; if (i >= n) return o.outro === false ? true : bumper(t, opt({ kind: 'out', label: o.outLabel })); var it = items[i], at = i++; return card(it, opt({ label: o.label, i: at, n: n })).then(step); }
      return Promise.resolve(o.intro === false ? true : bumper(t, opt({ kind: 'in', label: o.label, n: n }))).then(step).then(function (ok) { if (ok && tk === token) clear(); return ok; });
    }

    function clear() { token++; paused = false; gs.classList.remove('paused'); var sp = parseFloat(gs.style.getPropertyValue('--sp')) || 1; drop(cur, sp); cur = null; emit({ on: false }); }
    function setPaused(v) { if (!cur || paused === v) return; paused = v; gs.classList.toggle('paused', v);
      (cur._media || []).forEach(function (m) { try { if (v) m.pause(); else { var pr = m.play(); if (pr) pr.catch(function () {}); } } catch (e) {} });
      var s = {}; for (var k in state) s[k] = state[k]; s.paused = v; emit(s); }
    /* fetch everything ahead of time, so nothing waits on the network once it's on air */
    function preload(urls, onStep) {
      var list = urls.filter(function (u, i) { return safe(u) && urls.indexOf(u) === i && !/^(data:|blob:)/.test(u); }), done = 0, bad = 0;
      if (!list.length) { if (onStep) onStep(0, 0, 0); return Promise.resolve(); }
      return Promise.all(list.map(function (u) { return (cache[u] ? Promise.resolve() : fetch(u).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { cache[u] = URL.createObjectURL(b); }))
        .catch(function () { bad++; }).then(function () { done++; if (onStep) onStep(done, list.length, bad); }); }));
    }
    return { card: function (it, o) { return card(it, o); }, bumper: function (t, o) { return bumper(t, o); }, run: run, clear: clear, pause: function () { setPaused(true); }, resume: function () { setPaused(false); },
      next: function () { skip = token; }, preload: preload, state: function () { return state; }, volume: function (v) { vol = v; }, el: wrap, fit: fit };
  }
  return { mount: mount, POS: POS, tone: tone, parts: parts };
})();
