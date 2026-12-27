/* ============================================================
   GameFilmNow — "LIGHTS ON." footage scrub engine (Lane B)
   One continuous Higgsfield-generated shot, scrubbed on canvas.
   ImageBitmap sliding window (anti-jank core), lerped playhead,
   beat overlays, timecode/chapter readout, ambient dust,
   ?jump/__ready dev contract. Falls back to the static poster
   under reduced-motion / no frames.
   ============================================================ */
(function () {
  const FRAME_COUNT = window.FILM_FRAMES || 300;
  const FRAME_PATH = i => `assets/frames/f_${String(i).padStart(4, '0')}.jpg`;
  const SEAM = window.FILM_SEAM || '#0a0a0c';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const JUMP = new URLSearchParams(location.search).get('jump');
  if (JUMP !== null) history.scrollRestoration = 'manual';

  const stage = document.getElementById('filmStage');
  const canvas = document.getElementById('filmCanvas');
  if (!stage || !canvas) { window.__ready = true; return; }

  /* phones always get the video panels — even with Reduce Motion on (plain looping clips,
     no scroll-scrubbing or zooming), since Safari still plays muted video in that mode */
  /* ---------- phones: snap panels, each with its own clip that plays as it snaps in ---------- */
  if (matchMedia('(max-width:700px)').matches) {
    document.documentElement.classList.add('m-film');
    /* videos are written as real markup (autoplay muted playsinline), which iPhone Safari trusts
       more than videos assembled by script. If the phone still won't autoplay (e.g. Auto-Play
       Video Previews is off), a ▶ shows and one tap plays it. */
    document.querySelectorAll('.beat[data-clip]').forEach((b, k) => {
      const src = 'assets/mclips/' + b.dataset.clip;
      b.insertAdjacentHTML('afterbegin',
        `<div class="beat-media"><video class="beat-vid" autoplay muted loop playsinline webkit-playsinline disablepictureinpicture preload="${k ? 'metadata' : 'auto'}" poster="${src}.jpg?v=8" aria-hidden="true"><source src="${src}.mp4?v=8" type="video/mp4"></video>` +
        `<button class="beat-play" type="button" hidden aria-label="Play video">▶</button></div>`);
    });
    const tryPlay = (v, btn) => {
      v.muted = true; v.defaultMuted = true;
      const p = v.play();
      if (p && p.then) p.then(() => { btn.hidden = true; v.dataset.last = 'ok'; }).catch(err => { btn.hidden = false; v.dataset.last = err.name; });
    };
    document.querySelectorAll('.beat-media').forEach(m => {
      const v = m.querySelector('video'), btn = m.querySelector('.beat-play');
      v.addEventListener('playing', () => { btn.hidden = true; });
      btn.addEventListener('click', e => { e.preventDefault(); tryPlay(v, btn); });
    });
    const io = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target.querySelector('.beat-vid'), btn = e.target.querySelector('.beat-play'); if (!v) return;
      if (e.isIntersecting) {
        tryPlay(v, btn);
        setTimeout(() => { if (v.paused && e.target.dataset.vis === '1') btn.hidden = false; }, 1500);
        e.target.dataset.vis = '1';
      } else { e.target.dataset.vis = '0'; v.pause(); }
    }), { threshold: 0.45 });
    document.querySelectorAll('.beat').forEach(b => io.observe(b));
    /* any tap on the page counts as permission to play: start whatever is on screen */
    addEventListener('click', () => document.querySelectorAll('.beat[data-vis="1"] .beat-vid').forEach(v => { if (v.paused) tryPlay(v, v.parentNode.querySelector('.beat-play')); }), { capture: true });

    /* snapping: the browser's own scroll-snap (smooth and native on iPhone), switched on
       only while you're in the film. It lets go once the next section reaches the top,
       so the rest of the page scrolls normally. */
    const HDR = 67, nextSec = document.getElementById('sidelines'), root = document.documentElement;
    function snapState() { const t = nextSec ? nextSec.getBoundingClientRect().top : 9999; root.classList.toggle('snap-on', t > HDR + 2 && !root.classList.contains('going')); } // .going = a menu link is taking you further down (index.html)
    addEventListener('scroll', snapState, { passive: true }); snapState();
    window.__ready = true;
    return;
  }

  /* ---------- static fallback ---------- */
  if (reduced) {
    document.documentElement.classList.add('static-film');
    canvas.style.display = 'none';
    document.querySelectorAll('.beat').forEach(b => { b.style.opacity = 1; b.style.position = 'relative';
      if (b.dataset.still) b.style.setProperty('--still', `url(${new URL('assets/frames/' + b.dataset.still + '.jpg', location.href).href})`); });
    window.__ready = true;
    return;
  }

  const ctx = canvas.getContext('2d');
  const DPR = 1; // frames are 1280×720: a bigger canvas adds GPU work, not detail

  /* ---------- frame store ----------
     1) every frame's JPEG bytes are fetched once, in the background (≈13 MB, nearest first),
        so scrolling never waits on the network;
     2) only a window of frames around the playhead is decoded to ImageBitmaps (memory);
     3) each frame's top-strip brightness is measured once at decode, for the header. */
  const bitmaps = new Array(FRAME_COUNT + 1), blobs = new Array(FRAME_COUNT + 1), lum = new Array(FRAME_COUNT + 1);
  const decoding = new Set(), fetching = new Set();
  let fetchFlight = 0, decFlight = 0;
  const AHEAD = 42, BEHIND = 10, EVICT = 52, MAX_FETCH = 6, MAX_DEC = 6;
  const probe = document.createElement('canvas'); probe.width = 32; probe.height = 2;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  function measure(i, bm) {
    try { pctx.drawImage(bm, 0, 0, bm.width, Math.max(2, bm.height * 0.04), 0, 0, 32, 2);
      const d = pctx.getImageData(0, 0, 32, 2).data; let sum = 0;
      for (let k = 0; k < d.length; k += 4) sum += 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
      lum[i] = sum / (d.length / 4); } catch (e) { lum[i] = 0; }
  }
  let fetchCenter = 1;
  function fetchMore() {
    while (fetchFlight < MAX_FETCH) {
      let pick = -1; // nearest frame to the playhead that we don't have yet
      for (let d = 0; d < FRAME_COUNT && pick < 0; d++) for (const i of [fetchCenter + d, fetchCenter - d]) {
        if (i >= 1 && i <= FRAME_COUNT && !blobs[i] && !fetching.has(i)) { pick = i; break; } }
      if (pick < 0) return;
      const i = pick; fetching.add(i); fetchFlight++;
      fetch(FRAME_PATH(i)).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => { blobs[i] = b; })
        .catch(() => {}).finally(() => { fetching.delete(i); fetchFlight--; fetchMore(); });
    }
  }
  let dir = 1; // which way you're scrolling: decode ahead of you first
  function want(center) { // frames in the order they should be decoded
    const out = [center];
    for (let d = 1; d <= AHEAD; d++) out.push(center + dir * d);
    for (let d = 1; d <= BEHIND; d++) out.push(center - dir * d);
    return out;
  }
  function pump(center) {
    fetchCenter = center; fetchMore();
    for (const i of want(center)) {
      if (decFlight >= MAX_DEC) break;
      if (i < 1 || i > FRAME_COUNT || bitmaps[i] || !blobs[i] || decoding.has(i)) continue;
      decoding.add(i); decFlight++;
      createImageBitmap(blobs[i]).then(bm => { if (Math.abs(i - fetchCenter) > EVICT) { bm.close(); return; } bitmaps[i] = bm; if (lum[i] == null) measure(i, bm); })
        .catch(() => {}).finally(() => { decoding.delete(i); decFlight--; });
    }
    for (let i = 1; i <= FRAME_COUNT; i++) {
      if (bitmaps[i] && Math.abs(i - center) > EVICT) { bitmaps[i].close(); bitmaps[i] = null; }
    }
  }
  function nearest(i) { // closest decoded frame → its index (0 = none)
    if (bitmaps[i]) return i;
    for (let d = 1; d < FRAME_COUNT; d++) {
      if (bitmaps[i - d]) return i - d;
      if (bitmaps[i + d]) return i + d;
    }
    return 0;
  }

  /* ---------- layout ---------- */
  function size() {
    canvas.width = innerWidth * DPR;
    canvas.height = innerHeight * DPR;
    canvas.style.width = innerWidth + 'px';
    canvas.style.height = innerHeight + 'px';
  }
  size(); addEventListener('resize', size);

  function draw(bm) {
    if (!bm) return;
    const cw = canvas.width, ch = canvas.height;
    const s = Math.max(cw / bm.width, ch / bm.height);
    const w = bm.width * s, h = bm.height * s;
    ctx.drawImage(bm, (cw - w) / 2, (ch - h) / 2, w, h);
  }

  /* ---------- scroll → progress ---------- */
  let target = 1, current = 1, lastDrawn = -1;
  function progress() {
    const r = stage.getBoundingClientRect();
    const total = r.height - innerHeight;
    const p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
    target = 1 + p * (FRAME_COUNT - 1);
    return p;
  }

  /* ---------- beats (copy over the film) ---------- */
  const beats = Array.from(document.querySelectorAll('.beat')).map(el => ({
    el, from: +el.dataset.from, to: +el.dataset.to
  }));
  const chapters = [
    [0.00, 'Blackout'], [0.06, 'Lights on'], [0.22, 'The drive'],
    [0.42, 'The play'], [0.62, 'The lens'], [0.80, 'Every screen']
  ];
  const montage = document.getElementById('mMontage');
  const tc = document.getElementById('tc'), tcChap = document.getElementById('tcChap');
  const hdr = document.querySelector('.site-header');

  const lastO = new Map(); let lastTc = '', lastChap = '';
  const post = document.getElementById('afterFilm');
  function overlays(p, postTop) {
    for (const b of beats) {
      const inR = p >= b.from && p <= b.to;
      let o = 0;
      if (inR) {
        const span = b.to - b.from, e = 0.18 * span;
        // the opening beat is already up when the page loads — it only fades OUT
        o = Math.min(1, b.from === 0 ? 1 : (p - b.from) / e, (b.to - p) / e);
      }
      if (b.from === 0 && montage) montage.style.opacity = (o > 0.01 ? Math.max(o, 0) : 0).toFixed(3);
      const os = o.toFixed(3);
      if (lastO.get(b.el) !== os) { lastO.set(b.el, os); b.el.style.opacity = os; b.el.style.visibility = o > 0.01 ? 'visible' : 'hidden'; }
    }
    if (tc) {
      const totalF = Math.round(p * 24 * 30);
      const s = Math.floor(totalF / 24), f = totalF % 24;
      const tcs = `00:00:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
      if (tcs !== lastTc) { tc.textContent = tcs; lastTc = tcs; }
      let name = chapters[0][1];
      for (const [at, n] of chapters) if (p >= at) name = n;
      if (postTop < innerHeight * 0.5) name = 'The funnel';
      if (name !== lastChap) { tcChap.textContent = name; lastChap = name; }
    }
  }

  /* adaptive header: brightness of the frame on screen (measured once per frame at decode) */
  let lastLight = null;
  function headerTone(i) { const l = lum[i]; if (l == null || !hdr) return; const light = l > 140; if (light !== lastLight) { lastLight = light; hdr.classList.toggle('on-light', light); } }

  /* ---------- ambient dust over first 7% ---------- */
  const dustC = document.getElementById('filmDust');
  let dustAlpha = 1, dustSleeping = false, wakeDust = () => {};
  if (dustC) {
    const dctx = dustC.getContext('2d');
    const spr = document.createElement('canvas'); spr.width = spr.height = 32;
    const sc = spr.getContext('2d');
    const g = sc.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,235,160,.9)'); g.addColorStop(1, 'rgba(255,235,160,0)');
    sc.fillStyle = g; sc.fillRect(0, 0, 32, 32);
    const parts = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), z: .3 + Math.random() * .7, ph: Math.random() * 6.28 }));
    let t = 0;
    const dsize = () => { dustC.width = dustC.offsetWidth; dustC.height = dustC.offsetHeight; };
    dsize(); addEventListener('resize', dsize);
    const df = () => { // named here so wakeDust can start it again when you scroll back to the top
      if (dustAlpha > 0) {
        t += .016; dctx.clearRect(0, 0, dustC.width, dustC.height);
        for (const p of parts) {
          const tw = .55 + .45 * Math.sin(t * 1.4 + p.ph), s = 4 + p.z * 12;
          dctx.globalAlpha = dustAlpha * tw * p.z * .8;
          dctx.drawImage(spr, (p.x * dustC.width + t * 14 * p.z) % dustC.width, (p.y * dustC.height + Math.sin(t * .5 + p.ph) * 24 * p.z + dustC.height) % dustC.height, s, s);
        }
        requestAnimationFrame(df);
      } else { dctx.clearRect(0, 0, dustC.width, dustC.height); dustSleeping = true; }
    };
    df();
    wakeDust = () => { if (dustSleeping && dustAlpha > 0) { dustSleeping = false; requestAnimationFrame(df); } };
  }

  /* ---------- main loop ---------- */
  let jankLast = performance.now(), jankDeltas = [];
  let drawnFrame = 0; // the frame actually on screen (may be a stand-in while the exact one decodes)
  function tick(now) {
    requestAnimationFrame(tick);                           // book the next one first: one bad frame can never freeze the film
    const p = progress();                                  // reads first…
    const postTop = post ? post.getBoundingClientRect().top : 1e9;
    if (Math.abs(target - current) > 0.5) dir = target > current ? 1 : -1;
    current += (target - current) * 0.18;
    if (Math.abs(target - current) < 0.05) current = target;
    const idx = Math.round(current);
    const have = nearest(idx);
    // draw when the wanted frame changes OR a closer frame has arrived since the last draw
    if (have && (idx !== lastDrawn || have !== drawnFrame)) { draw(bitmaps[have]); lastDrawn = idx; drawnFrame = have; headerTone(have); }
    pump(idx);
    overlays(p, postTop);                                  // …then writes
    const da = Math.max(0, 1 - p / 0.06); if (da > 0 && dustAlpha <= 0) { dustAlpha = da; wakeDust(); } else dustAlpha = da;
    jankDeltas.push(now - jankLast); jankLast = now;
  }
  setInterval(() => { if (jankDeltas.length) { window.__jankMax = Math.max(...jankDeltas); jankDeltas = []; } }, 2000);

  /* scrolling is the browser's own (mouse wheel, trackpad, scrollbar, keys all behave normally);
     the film's playhead eases toward the scroll position in tick(), which keeps it smooth. */

  /* ---------- boot: decode first frame, then contract ---------- */
  fetch(FRAME_PATH(1)).then(r => r.blob()).then(b => { blobs[1] = b; return createImageBitmap(b); }).then(bm => {
    bitmaps[1] = bm; measure(1, bm); draw(bm); lastDrawn = 1; drawnFrame = 1; headerTone(1);
    requestAnimationFrame(tick);
    const settle = () => {
      if (JUMP !== null) {
        scrollTo(0, +JUMP || 0);
        const p = progress();
        current = target; // force-settle the lerp
        const idx = Math.round(current);
        const b2 = nearest(idx); if (b2) { draw(bitmaps[b2]); lastDrawn = idx; drawnFrame = b2; }
        overlays(p, post ? post.getBoundingClientRect().top : 1e9);
        // wait for the exact frame before declaring ready
        const t0 = Date.now();
        (function waitFrame() {
          if (bitmaps[idx] || Date.now() - t0 > 6000) {
            const b3 = nearest(idx); if (b3) { draw(bitmaps[b3]); lastDrawn = idx; drawnFrame = b3; }
            window.__ready = true;
          } else { pump(idx); setTimeout(waitFrame, 120); }
        })();
      } else window.__ready = true;
    };
    if (document.readyState === 'complete') setTimeout(settle, 120);
    else addEventListener('load', () => setTimeout(settle, 120));
  }).catch(() => {
    // frames missing → static poster fallback
    document.documentElement.classList.add('static-film');
    canvas.style.display = 'none';
    document.querySelectorAll('.beat').forEach(b => { if (b.dataset.still) b.style.setProperty('--still', `url(${new URL('assets/frames/' + b.dataset.still + '.jpg', location.href).href})`); });
    window.__ready = true;
  });
})();
