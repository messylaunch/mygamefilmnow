/* ============================================================
   GameFilmNow — the intro card editor (same file in app/ and team/)

   Where a player makes their game-day intro, and where a parent
   looks it over and says yes:
     a picture · a 5-second clip · their own voice saying their name
     three fun facts · three shoutouts

   The player can change anything. It only goes on the broadcast
   after a parent approves it. A coach can fix a card too, and that
   also waits for the parent.

   GFNIntroCard.mount(box, { team, slug, as: 'player' | 'parent' | 'coach', sample, onDone })
   Needs introstage.js and intros.js on the page.
   ============================================================ */
window.GFNIntroCard = (function () {
  var I = window.GFNIntro, E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var CLIP = 5, VOICE = 4, MAXB = 4 * 1024 * 1024;
  var CSS = '.ic{--y:#ffd200;--bg:#0e0f13;--s1:#16171d;--s2:#1e2028;--line:#2c2f3a;--mut:#a3a9b5;--g:#2ee06f;--r:#ff5a52;color:#f3f4f6;font:500 16px/1.5 Inter,"Segoe UI",system-ui,-apple-system,Arial,sans-serif;display:grid;gap:18px;grid-template-columns:minmax(0,1fr);-webkit-font-smoothing:antialiased}' +
  '.ic *{box-sizing:border-box}.ic button{font:inherit;color:inherit;cursor:pointer}.ic :focus-visible{outline:2px solid var(--y);outline-offset:2px}' +
  '.ic-top{grid-area:top}.ic-side{grid-area:side}.ic-main{grid-area:main}.ic{grid-template-areas:"top" "side" "main"}' +
  '@media(min-width:980px){.ic{grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);grid-template-areas:"top side" "main side";grid-template-rows:auto 1fr;align-items:start;column-gap:22px}.ic-side{position:sticky;top:14px}}' +
  '.ic-head{display:flex;align-items:center;gap:12px;margin-bottom:12px}.ic-top .ic-st{margin-bottom:0}.ic-head .n{font:400 44px/1 Anton,Impact,sans-serif;color:var(--y)}.ic-head h1{font:400 30px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0}.ic-head small{color:var(--mut);font-weight:700;display:block;margin-top:3px}' +
  '.ic-st{border-radius:12px;padding:12px 14px;font-weight:700;margin-bottom:12px;display:flex;gap:10px;align-items:flex-start;line-height:1.4}.ic-st i{flex:none;width:10px;height:10px;border-radius:50%;margin-top:7px;background:var(--mut)}' +
  '.ic-st.live{background:rgba(46,224,111,.12);border:1px solid rgba(46,224,111,.4)}.ic-st.live i{background:var(--g)}.ic-st.wait{background:rgba(255,210,0,.1);border:1px solid rgba(255,210,0,.4)}.ic-st.wait i{background:var(--y)}.ic-st.none{background:var(--s1);border:1px solid var(--line)}.ic-st.note{background:rgba(255,90,82,.1);border:1px solid rgba(255,90,82,.4)}.ic-st.note i{background:var(--r)}.ic-st span{font-weight:500;color:#d6d9df}' +
  '.ic-prev{position:relative;aspect-ratio:16/9;background:#06070b;border-radius:14px;overflow:hidden;border:1px solid var(--line)}' +
  '.ic-pbar{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center}.ic-seg{display:inline-flex;background:var(--s1);border:1px solid var(--line);border-radius:10px;padding:3px}.ic-seg button{border:0;background:none;padding:8px 12px;border-radius:7px;font-weight:800;font-size:13.5px;color:var(--mut)}.ic-seg button.on{background:var(--s2);color:#fff}' +
  '.ic-b{min-height:48px;padding:0 18px;border-radius:11px;border:1px solid var(--line);background:var(--s2);font-weight:800;display:inline-flex;align-items:center;justify-content:center;gap:8px;text-align:center}.ic-b:hover{border-color:#4a4f5e}.ic-b.pri{background:var(--y);border-color:var(--y);color:#0a0a0c}.ic-b.pri:hover{filter:brightness(1.07)}' +
  '.ic-b.big{width:100%;min-height:56px;font-size:17px}.ic-b.red{background:#3a1614;border-color:#6b2a25;color:#ffb1ab}.ic-b.ghost{background:none}.ic-b[disabled]{opacity:.5;cursor:default}.ic-b.sm{min-height:40px;padding:0 13px;font-size:14px}' +
  '.ic-sec{background:var(--s1);border:1px solid var(--line);border-radius:14px;padding:16px;margin-bottom:12px}.ic-sec h2{margin:0 0 2px;font-size:18px;display:flex;align-items:center;gap:9px}.ic-sec h2 b{width:26px;height:26px;border-radius:8px;background:var(--y);color:#0a0a0c;display:grid;place-items:center;font:400 16px Anton,Impact,sans-serif;flex:none}' +
  '.ic-sec h2 em{margin-left:auto;font-style:normal;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--g)}.ic-sec p.h{margin:0 0 12px;color:var(--mut);font-size:14.5px}' +
  '.ic-media{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.ic-thumb{width:84px;height:100px;border-radius:10px;overflow:hidden;background:#0a0b0e;border:1px solid var(--line);flex:none;display:grid;place-items:center;color:var(--mut);font-size:12px;font-weight:700;text-align:center}.ic-thumb img,.ic-thumb video{width:100%;height:100%;object-fit:cover;object-position:50% 22%}' +
  '.ic-acts{display:flex;gap:8px;flex-wrap:wrap;flex:1;min-width:200px}.ic-acts .ic-b{flex:1}' +
  '.ic-in{position:relative;margin-bottom:8px}.ic-in input,.ic-ta{width:100%;height:50px;border-radius:10px;border:1px solid var(--line);background:#0a0b0e;color:#fff;font:inherit;padding:0 54px 0 14px}.ic-ta{height:90px;padding:12px 14px;resize:vertical}.ic-in input::placeholder{color:#6f7684}.ic-in input.bad{border-color:var(--r)}' +
  '.ic-in small{position:absolute;right:12px;top:16px;font-size:12px;font-weight:700;color:var(--mut)}.ic-why{color:#ffb1ab;font-size:13.5px;font-weight:700;margin:-2px 0 8px}' +
  '.ic-rec{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.ic-mic{width:64px;height:64px;border-radius:50%;border:3px solid #fff;background:var(--r);flex:none;display:grid;place-items:center;transition:transform .12s}.ic-mic:active{transform:scale(.94)}.ic-mic i{width:22px;height:22px;border-radius:50%;background:#fff;display:block}.ic-mic.on i{border-radius:5px}.ic-mic.on{animation:icPulse 1s infinite}' +
  '.ic-meter{flex:1;min-width:140px}.ic-meter div{height:8px;border-radius:5px;background:#0a0b0e;overflow:hidden;border:1px solid var(--line)}.ic-meter div i{display:block;height:100%;width:0;background:var(--r)}.ic-meter span{display:block;font-weight:700;margin-bottom:6px}' +
  '.ic-foot{position:sticky;bottom:var(--bot,0px);background:linear-gradient(180deg,rgba(14,15,19,0),var(--bg) 30%);padding:18px 0 10px;display:grid;gap:8px;z-index:5}.ic-more{display:grid;gap:8px}.ic-more p{margin:0;color:var(--mut);font-size:14px;text-align:center}.ic-err{color:#ffb1ab;font-weight:700;text-align:center;margin:0}' +
  '.ic-row{display:flex;gap:8px;flex-wrap:wrap}.ic-row .ic-b{flex:1}' +
  '.ic-ov{position:fixed;inset:0;z-index:1000;background:rgba(4,5,9,.86);display:grid;place-items:center;padding:16px;font:500 16px/1.5 Inter,"Segoe UI",system-ui,-apple-system,Arial,sans-serif;color:#f3f4f6}.ic-ov *{box-sizing:border-box}.ic-ov button{font:inherit;cursor:pointer}' +
  '.ic-dlg{--y:#ffd200;--line:#2c2f3a;--mut:#a3a9b5;--r:#ff5a52;--s2:#1e2028;width:min(440px,100%);background:#16171d;border:1px solid var(--line);border-radius:16px;padding:20px;max-height:92vh;overflow:auto}.ic-dlg h3{margin:0 0 6px;font-size:21px}.ic-dlg p{margin:0 0 14px;color:#d6d9df}' +
  '.ic-pin{width:100%;height:60px;border-radius:12px;border:1px solid var(--line);background:#0a0b0e;color:#fff;font:700 30px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.5em;text-align:center;margin-bottom:10px}.ic-dlg input.t{width:100%;height:50px;border-radius:10px;border:1px solid var(--line);background:#0a0b0e;color:#fff;font:inherit;padding:0 14px;margin-bottom:10px}.ic-dlg label{display:block;font-weight:700;font-size:14px;margin-bottom:5px}' +
  '.ic-cam{position:relative;aspect-ratio:3/4;max-height:56vh;margin:0 auto 14px;background:#000;border-radius:12px;overflow:hidden}.ic-cam video{width:100%;height:100%;object-fit:cover}.ic-cam.mir video{transform:scaleX(-1)}.ic-cam b{position:absolute;inset:0;display:grid;place-items:center;font:400 120px Anton,Impact,sans-serif;color:#fff;text-shadow:0 6px 30px #000}' +
  '.ic-cam u{position:absolute;left:0;bottom:0;height:6px;background:var(--r);width:0;text-decoration:none}' +
  '@keyframes icPulse{50%{box-shadow:0 0 0 12px rgba(255,90,82,.22)}}';
  function css() { if (document.getElementById('icCss')) return; var s = document.createElement('style'); s.id = 'icCss'; s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- pictures, clips and voices, made small enough to send ---------- */
  function shrink(file) { // a picture → a JPG no bigger than 1080 on its long side
    return new Promise(function (ok, no) { var u = URL.createObjectURL(file), img = new Image();
      img.onload = function () { var k = Math.min(1, 1080 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function (b) { b ? ok(b) : no(new Error('That picture can\'t be read. Try another one.')); }, 'image/jpeg', .86); };
      img.onerror = function () { URL.revokeObjectURL(u); no(new Error('That picture can\'t be read. Try a JPG or PNG.')); }; img.src = u; });
  }
  function recType() { var M = window.MediaRecorder; if (!M) return ''; return ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].filter(function (t) { return M.isTypeSupported(t); })[0] || ''; }
  function record(stream, secs, type, tick) { // a stream → one file, this many seconds long
    return new Promise(function (ok, no) { var rec, parts = [], t0 = Date.now(), iv;
      try { rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 2400000, audioBitsPerSecond: 96000 } : undefined); } catch (e) { return no(new Error('This browser can\'t record here.')); }
      rec.ondataavailable = function (e) { if (e.data && e.data.size) parts.push(e.data); };
      rec.onstop = function () { clearInterval(iv); ok(new Blob(parts, { type: (rec.mimeType || type || '').split(';')[0] })); }; rec.onerror = function () { clearInterval(iv); no(new Error('The recording stopped. Try again.')); };
      rec.start(250); iv = setInterval(function () { var d = (Date.now() - t0) / 1000; if (tick) tick(Math.min(1, d / secs)); if (d >= secs && rec.state !== 'inactive') rec.stop(); }, 60);
      record.stop = function () { if (rec.state !== 'inactive') rec.stop(); }; });
  }
  /* a clip from the phone → the first 5 seconds, no sound, small enough to send and playable everywhere */
  function trim(file, tick) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(file), v = document.createElement('video'), type = recType(); v.muted = true; v.playsInline = true; v.preload = 'auto';
      var plain = function () { URL.revokeObjectURL(u); if (/^video\/(mp4|webm)$/.test(file.type) && file.size <= MAXB) ok(file); else no(new Error('That clip is too big for this browser to shrink. Record a new one here instead.')); };
      v.onerror = function () { URL.revokeObjectURL(u); no(new Error('That clip can\'t be played here. Record a new one instead.')); };
      v.onloadeddata = function () {
        var c = document.createElement('canvas'), k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * k / 2) * 2; c.height = Math.round(v.videoHeight * k / 2) * 2;
        if (!type || !c.captureStream || !c.width) return plain();
        var g = c.getContext('2d'), dur = Math.min(CLIP, v.duration || CLIP), raf, draw = function () { g.drawImage(v, 0, 0, c.width, c.height); raf = requestAnimationFrame(draw); };
        var p = v.play(); (p || Promise.resolve()).then(function () { draw(); return record(c.captureStream(30), dur, type, tick); }).then(function (b) { cancelAnimationFrame(raf); v.pause(); URL.revokeObjectURL(u); b.size > MAXB ? no(new Error('That clip came out too big. Try a shorter one.')) : ok(b); }, function () { cancelAnimationFrame(raf); plain(); });
      };
      v.src = u;
    });
  }
  function frameOf(blob) { // one frame from a clip, to stand in as the picture
    return new Promise(function (ok) { var u = URL.createObjectURL(blob), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
      var done = function (b) { URL.revokeObjectURL(u); ok(b || null); }, shot = function () { try { var c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; if (!c.width) return done(); c.getContext('2d').drawImage(v, 0, 0); c.toBlob(done, 'image/jpeg', .86); } catch (e) { done(); } };
      v.onloadeddata = function () { v.onseeked = shot; try { v.currentTime = Math.min(.6, (isFinite(v.duration) ? v.duration : 1) / 2); } catch (e) { shot(); } setTimeout(function () { if (u) shot(); }, 1500); }; v.onerror = function () { done(); }; v.src = u; });
  }
  /* a voice recording → a small WAV that plays everywhere: quiet ends cut off, made evenly loud */
  function toWav(blob) {
    return blob.arrayBuffer().then(function (buf) { var AC = window.AudioContext || window.webkitAudioContext, ac = new AC(); return new Promise(function (ok, no) { ac.decodeAudioData(buf, ok, no); }).then(function (a) { try { ac.close(); } catch (e) {} return a; }); }).then(function (a) {
      var rate = 22050, src = a.getChannelData(0), n = Math.floor(src.length * rate / a.sampleRate), d = new Float32Array(n), i, peak = 0;
      for (i = 0; i < n; i++) { d[i] = src[Math.min(src.length - 1, Math.floor(i * a.sampleRate / rate))]; }
      var th = .02, s = 0, e = n - 1; while (s < n && Math.abs(d[s]) < th) s++; while (e > s && Math.abs(d[e]) < th) e--;
      s = Math.max(0, s - Math.floor(rate * .06)); e = Math.min(n - 1, e + Math.floor(rate * .12)); if (e - s < rate * .25) throw new Error('We couldn\'t hear anything. Get closer and try again.');
      for (i = s; i <= e; i++) peak = Math.max(peak, Math.abs(d[i])); var gain = Math.min(8, .9 / (peak || 1)), len = e - s + 1, out = new DataView(new ArrayBuffer(44 + len * 2)), w = function (o, t) { for (var k = 0; k < t.length; k++) out.setUint8(o + k, t.charCodeAt(k)); };
      w(0, 'RIFF'); out.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, len * 2, true);
      for (i = 0; i < len; i++) { var fade = Math.min(1, i / 200, (len - i) / 400), v = Math.max(-1, Math.min(1, d[s + i] * gain * fade)); out.setInt16(44 + i * 2, v * 32767, true); }
      return new Blob([out], { type: 'audio/wav' });
    }, function (e) { throw new Error(e && e.message && /hear/.test(e.message) ? e.message : 'That recording didn\'t work. Try again.'); });
  }
  function stopAll(s) { if (s) s.getTracks().forEach(function (t) { t.stop(); }); }
  function overlay(html) { var o = document.createElement('div'); o.className = 'ic-ov'; o.innerHTML = '<div class="ic-dlg" role="dialog" aria-modal="true">' + html + '</div>'; document.body.appendChild(o); return o; }

  function mount(box, cfg) {
    css(); cfg = cfg || {};
    var team = cfg.team, slug = cfg.slug, as = cfg.as || 'player', O = { sample: cfg.sample, link: cfg.link && cfg.as === 'parent' }, C = null, draft = { photo: '', video: '', audio: '', facts: ['', '', ''], shouts: ['', '', ''] }, fresh = {}, shown = {}, look = 'full', stage = null, busy = false, err = '', dirty = false, root = document.createElement('div');
    root.className = 'ic'; if (cfg.bg) root.style.setProperty('--bg', cfg.bg); box.innerHTML = ''; box.appendChild(root); root.innerHTML = '<p style="color:#a3a9b5">Getting the card…</p>';
    var first = function () { return (C.player.name || '').split(' ')[0] || 'Your player'; }, kid = as === 'player', par = as === 'parent';

    function fill(c) { c = c || {}; draft = { photo: c.photo || '', video: c.video || '', audio: c.audio || '', facts: [0, 1, 2].map(function (i) { return (c.facts || [])[i] || ''; }), shouts: [0, 1, 2].map(function (i) { return (c.shouts || [])[i] || ''; }) }; fresh = {}; dirty = false; }
    function load() { return I.card(team, slug, O).then(function (c) { C = c; if (c.role === 'parent' || c.role === 'player' || c.role === 'coach') { as = c.role; kid = as === 'player'; par = as === 'parent'; } fill(c.pending || c.live); return teamReady(); }).then(show).then(draw, function (e) { root.innerHTML = '<div class="ic-st note"><i></i><div>' + E(e.message) + '</div></div>'; if (cfg.onError) cfg.onError(e); }); }
    /* what the page can play for each thing on the card (a new one that isn't sent yet, or the saved one) */
    function show() { return Promise.all(['photo', 'video', 'audio'].map(function (k) { return fresh[k] ? Promise.resolve(shown[k] = fresh[k].url) : I.resolve(draft[k]).then(function (u) { shown[k] = u; }); })); }
    function item() { return { team: C.team, player: C.player, intro: { photo: shown.photo, video: shown.video, audio: shown.audio, facts: draft.facts.filter(Boolean), shouts: draft.shouts.filter(Boolean) } }; }
    function teamReady() { return I.resolvePkg(Object.assign({}, C.team, { roster: [] })).then(function (t) { C.team = t; }); }

    function status() {
      var n = first();
      if (C.note && !C.pending) return ['note', '<b>' + (kid ? 'Your parent asked for a change.' : 'You asked for a change.') + '</b> <span>“' + E(C.note) + '”</span>'];
      if (C.pending) return ['wait', par ? '<b>' + E(n) + '\'s card is waiting for you.</b> <span>' + (C.pending.by === 'coach' ? 'The coach made a change. ' : C.pending.by === 'player' ? E(n) + ' made a change. ' : '') + 'Look it over below, fix anything you like, then approve it. ' + (C.live ? 'The old card stays on the broadcast until you do.' : 'Nothing is on the broadcast until you do.') + '</span>'
        : '<b>Waiting for ' + (kid ? 'your parent' : 'the parent') + '.</b> <span>' + (C.live ? 'The old card stays on the broadcast until they say yes.' : 'It goes on the broadcast when they say yes.') + '</span>'];
      if (C.off) return ['none', '<b>This card was taken off the broadcast.</b> <span>Only the name and number show. ' + (par ? 'Approve it again to put it back.' : 'A parent has to approve it again.') + '</span>'];
      if (C.live && !I.empty(C.live)) return ['live', '<b>On the broadcast.</b> <span>This is what plays when ' + (kid ? 'you\'re' : E(n) + ' is') + ' introduced.</span>'];
      return ['none', '<b>No card yet.</b> <span>' + (kid ? 'Add a picture, a clip and your name. Your parent says yes, and it\'s on the broadcast.' : 'Only the name and number show until a card is approved.') + '</span>'];
    }

    function draw() {
      var p = C.player, t = C.team, s = status(), has = function (k) { return !!(fresh[k] || draft[k]); }, done = '<em>Done</em>';
      var words = function (k, title, max, ph) { return [0, 1, 2].map(function (i) { return '<div class="ic-in"><input data-k="' + k + '" data-i="' + i + '" maxlength="' + max + '" placeholder="' + E(ph[i]) + '" value="' + E(draft[k][i]) + '" aria-label="' + title + ' ' + (i + 1) + '"><small>' + (max - draft[k][i].length) + '</small></div><div class="ic-why" data-why="' + k + i + '" hidden></div>'; }).join(''); };
      var side = '<div class="ic-side"><div class="ic-prev" id="icPrev"></div><div class="ic-pbar"><button class="ic-b pri" id="icPlay">▶ Play ' + (kid ? 'my' : 'the') + ' intro</button>' +
          '<div class="ic-seg" id="icLook">' + [['full', 'Full screen'], ['side', 'Side card'], ['bar', 'Bottom bar']].map(function (x) { return '<button data-v="' + x[0] + '"' + (look === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div></div>' +
          '<p style="color:var(--mut);font-size:14px;margin:10px 0 0">This is what viewers see. The people running the broadcast pick which of the three looks to use.</p></div>';
      root.innerHTML = '<div class="ic-top"><div class="ic-head">' + (p.num !== '' && p.num != null ? '<span class="n">' + E(p.num) + '</span>' : '') + '<div><h1>' + E(p.name) + '</h1><small>' + E([GFNStage.POS[p.pos] || p.pos, [t.name, t.squad].filter(Boolean).join(' ')].filter(Boolean).join(' · ')) + '</small></div></div>' +
        '<div class="ic-st ' + s[0] + '"><i></i><div>' + s[1] + '</div></div></div>' + side + '<div class="ic-main">' +
        '<div class="ic-sec"><h2><b>1</b>' + (kid ? 'Your picture' : 'Picture') + (has('photo') ? done : '') + '</h2><p class="h">In uniform works best. Helmet on or off is up to your family.</p><div class="ic-media"><div class="ic-thumb">' + (shown.photo ? '<img alt="" src="' + E(shown.photo) + '">' : 'No picture') + '</div><div class="ic-acts">' +
          '<label class="ic-b">' + (has('photo') ? 'Change picture' : 'Add a picture') + '<input type="file" accept="image/*" id="icPhoto" hidden></label>' + (has('photo') ? '<button class="ic-b ghost sm" data-rm="photo">Remove</button>' : '') + '</div></div></div>' +
        '<div class="ic-sec"><h2><b>2</b>' + (kid ? 'Your flex clip' : 'Flex clip') + (has('video') ? done : '') + '</h2><p class="h">Five seconds of ' + (kid ? 'you' : 'them') + ' doing ' + (kid ? 'your' : 'their') + ' thing: a flex, a spin, a point at the camera. No sound is used.</p><div class="ic-media"><div class="ic-thumb">' + (shown.video ? '<video muted loop autoplay playsinline src="' + E(shown.video) + '"></video>' : 'No clip') + '</div><div class="ic-acts">' +
          '<button class="ic-b" id="icCam">' + (has('video') ? 'Record a new one' : 'Record 5 seconds') + '</button><label class="ic-b">Choose a clip<input type="file" accept="video/*" id="icVideo" hidden></label>' + (has('video') ? '<button class="ic-b ghost sm" data-rm="video">Remove</button>' : '') + '</div></div><p class="ic-why" id="icVmsg" hidden></p></div>' +
        '<div class="ic-sec"><h2><b>3</b>Say ' + (kid ? 'your' : 'their') + ' name' + (has('audio') ? done : '') + '</h2><p class="h">Tap the red button and say it loud, like the announcer would. It plays when the card comes up.</p><div class="ic-rec"><button class="ic-mic" id="icMic" aria-label="Record the name"><i></i></button>' +
          '<div class="ic-meter"><span id="icMt">' + (has('audio') ? 'Recorded. Tap the red button to do it again.' : 'Tap to record (up to ' + VOICE + ' seconds)') + '</span><div><i id="icMb"></i></div></div>' + (has('audio') ? '<button class="ic-b sm" id="icHear">▶ Hear it</button><button class="ic-b ghost sm" data-rm="audio">Remove</button>' : '') + '</div></div>' +
        '<div class="ic-sec"><h2><b>4</b>Three fun facts</h2><p class="h">Short and fun. No last names of other kids, no phone numbers, no social media.</p>' + words('facts', 'Fun fact', I.MAXF, ['Favorite play: 24 Power', 'Eats pancakes before every game', 'Wants to make varsity by 9th grade']) + '</div>' +
        '<div class="ic-sec"><h2><b>5</b>Three shoutouts</h2><p class="h">Who do ' + (kid ? 'you' : 'they') + ' want to say hi to?</p>' + words('shouts', 'Shoutout', I.MAXS, ['Mom and Dad', 'Grandma', 'Coach Mike']) + '</div>' +
        '<div class="ic-foot">' + (err ? '<p class="ic-err">' + E(err) + '</p>' : '') + foot() + '</div><div class="ic-more">' + more() + '</div></div>';
      stage = GFNStage.mount(root.querySelector('#icPrev'), {}); hold(); wire();
    }
    /* the one big button: it shows up when there is something to send or approve */
    function foot() { var b = function (id, t, t2) { return '<button class="ic-b pri big" id="' + id + '"' + (busy ? ' disabled' : '') + '>' + (busy ? t2 : t) + '</button>'; };
      if (par) return C.pending || !C.live || C.off ? b('icOk', 'Approve and put it on the broadcast', 'Saving…') : dirty ? b('icOk', 'Save and put it on the broadcast', 'Saving…') : '';
      return dirty || busy ? (as === 'coach' ? b('icSend', 'Save and send to the parent', 'Saving…') : b('icSend', 'Send it to my parent', 'Sending…')) : ''; }
    function more() {
      if (par) return '<div class="ic-row">' + (C.pending ? '<button class="ic-b" id="icNo">Ask for a change</button>' : '') + (C.live || C.pending ? '<button class="ic-b red" id="icOff">Take it off the broadcast</button>' : '') + '</div><p>You\'re the parent, so what you approve is what plays. You can change or remove it any time.</p>';
      if (as === 'coach') return (C.live ? '<button class="ic-b red" id="icOff">Take it off the broadcast</button>' : '') + '<p>Only a parent can put a card on the broadcast. Your changes wait for them.</p>';
      return '<p>Your parent has to say yes before anything shows on the broadcast.</p>';
    }
    /* the card sits in the preview without sound; "Play" runs it the way it airs */
    function hold() { if (stage && C) stage.card(item(), { look: look, hold: true, sfx: false, mute: true, speed: 1.25 }); }
    var holdSoon = function () { clearTimeout(holdSoon.t); holdSoon.t = setTimeout(hold, 600); };
    function fail(m) { err = m || ''; var f = root.querySelector('.ic-foot'); if (f) { f.innerHTML = (err ? '<p class="ic-err">' + E(err) + '</p>' : '') + foot(); wireFoot(); } }
    function changed() { var was = dirty; dirty = true; err = ''; if (!was) fail(''); }
    function setMedia(k, blob) { if (fresh[k]) URL.revokeObjectURL(fresh[k].url); fresh[k] = { blob: blob, url: URL.createObjectURL(blob) }; changed(); return show().then(draw); }

    function wire() {
      root.querySelector('#icPlay').onclick = function () { stage.card(item(), { look: look, speed: 1.25, sfx: true }).then(function (ok) { if (ok) hold(); }); };
      root.querySelectorAll('#icLook button').forEach(function (b) { b.onclick = function () { look = b.dataset.v; root.querySelectorAll('#icLook button').forEach(function (x) { x.classList.toggle('on', x === b); }); hold(); }; });
      root.querySelector('#icPhoto').onchange = function () { var f = this.files[0]; if (!f) return; shrink(f).then(function (b) { return setMedia('photo', b); }, function (e) { fail(e.message); }); };
      root.querySelector('#icVideo').onchange = function () { var f = this.files[0], msg = root.querySelector('#icVmsg'); if (!f) return; msg.hidden = false; msg.style.color = '#a3a9b5'; msg.textContent = 'Getting the first ' + CLIP + ' seconds ready…';
        trim(f, function (k) { msg.textContent = 'Getting the first ' + CLIP + ' seconds ready… ' + Math.round(k * 100) + '%'; }).then(gotClip, function (e) { msg.style.color = ''; msg.textContent = e.message; }); };
      root.querySelector('#icCam').onclick = camera;
      root.querySelector('#icMic').onclick = voice;
      var hear = root.querySelector('#icHear'); if (hear) hear.onclick = function () { var a = new Audio(shown.audio); a.play().catch(function () {}); };
      root.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { var k = b.dataset.rm; if (fresh[k]) { URL.revokeObjectURL(fresh[k].url); delete fresh[k]; } draft[k] = ''; changed(); show().then(draw); }; });
      root.querySelectorAll('input[data-k]').forEach(function (inp) { inp.oninput = function () { var k = inp.dataset.k, i = +inp.dataset.i, max = k === 'facts' ? I.MAXF : I.MAXS, r = I.check(inp.value, max), why = root.querySelector('[data-why="' + k + i + '"]');
        draft[k][i] = inp.value; inp.nextElementSibling.textContent = max - inp.value.length; inp.classList.toggle('bad', !r.ok); why.hidden = r.ok; why.textContent = r.ok ? '' : r.why; changed(); holdSoon(); }; });
      wireFoot();
    }
    function wireFoot() {
      var q = function (id) { return root.querySelector('#' + id); };
      if (q('icSend')) q('icSend').onclick = function () { save(false); };
      if (q('icOk')) q('icOk').onclick = function () { parentPin(function (pin) { save(true, pin); }); };
      if (q('icNo')) q('icNo').onclick = function () { var o = overlay('<h3>Ask for a change</h3><p>Tell ' + E(first()) + ' what to fix. Their card won\'t change on the broadcast.</p><textarea class="ic-ta" style="width:100%;margin-bottom:12px" maxlength="200" placeholder="Pick a picture in your uniform, please."></textarea><div class="ic-row"><button class="ic-b" data-x>Cancel</button><button class="ic-b pri" data-go>Send it back</button></div>');
        o.querySelector('[data-x]').onclick = function () { o.remove(); }; o.querySelector('[data-go]').onclick = function () { var note = o.querySelector('textarea').value; o.remove(); parentPin(function (pin) { act(I.decline(team, slug, note, pin, O)); }); }; };
      if (q('icOff')) q('icOff').onclick = function () { var o = overlay('<h3>Take it off the broadcast?</h3><p>The picture, clip, voice, fun facts and shoutouts stop showing. ' + E(first()) + '\'s name and number still show with the team.</p><div class="ic-row"><button class="ic-b" data-x>Keep it</button><button class="ic-b red" data-go>Take it off</button></div>');
        o.querySelector('[data-x]').onclick = function () { o.remove(); }; o.querySelector('[data-go]').onclick = function () { o.remove(); if (as === 'coach') act(I.remove(team, slug, '', Object.assign({ coach: true }, O))); else parentPin(function (pin) { act(I.remove(team, slug, pin, O)); }); }; };
    }
    function act(p) { busy = true; fail(''); p.then(function () { busy = false; return load(); }, function (e) { busy = false; fail(e.message); }).then(function () { if (cfg.onDone) cfg.onDone(); }); }

    /* send what's new, then save the card. approve = a parent is putting it on the broadcast */
    function save(approve, pin) {
      var t = I.tidy({ facts: draft.facts, shouts: draft.shouts }); if (t.error) return fail(t.error);
      if (!approve && I.empty({ photo: fresh.photo || draft.photo, video: fresh.video || draft.video, audio: fresh.audio || draft.audio, facts: t.card.facts, shouts: t.card.shouts })) return fail('Add at least one thing first: a picture, a clip, your name, or a fun fact.');
      busy = true; fail('');
      var jobs = ['photo', 'video', 'audio'].filter(function (k) { return fresh[k]; }).reduce(function (p, k) { return p.then(function () { return I.upload(team, slug, k, fresh[k].blob, O).then(function (r) { draft[k] = r.url; URL.revokeObjectURL(fresh[k].url); delete fresh[k]; }); }); }, Promise.resolve());
      jobs.then(function () { return I.saveCard(team, slug, { photo: draft.photo, video: draft.video, audio: draft.audio, facts: draft.facts, shouts: draft.shouts }, Object.assign({ approve: approve, pin: pin, by: as }, O)); })
        .then(function (r) { busy = false; return load().then(function () { said(approve || r.live ? 'It\'s on the broadcast.' : kid ? 'Sent! Your parent has to say yes before it shows on the broadcast.' : 'Saved. It\'s waiting for the parent.'); if (cfg.onDone) cfg.onDone(); }); },
          function (e) { busy = false; var code = (e.info || {}).code || ''; if (e.pin || code === 'pin_bad' || code === 'pin_none') { if (code === 'pin_none') C.pin = 'none'; fail(''); return parentPin(function (p2) { save(true, p2); }, e.message); } fail(e.message); });
    }
    function said(t) { var o = overlay('<h3>' + E(t) + '</h3><div class="ic-row" style="margin-top:14px"><button class="ic-b pri" data-x>OK</button></div>'); o.querySelector('[data-x]').onclick = function () { o.remove(); }; }

    /* only a parent can say yes: a parent's private link is enough, a family account asks for the parent PIN */
    function parentPin(go, why) {
      if (C.pin === 'link') return go('');
      var make = C.pin === 'none', acct = make && !C.sample && !I.demo();
      var o = overlay('<h3>' + (make ? 'Make a parent PIN' : 'Parent PIN') + '</h3><p>' + (make ? 'Four numbers only you know. We ask for it every time something is approved, so a card can\'t go on the broadcast without you.' : 'Type your four numbers to approve this.') + '</p>' + (why && !make ? '<p class="ic-err" style="text-align:left">' + E(why) + '</p>' : '') +
        '<input class="ic-pin" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="Parent PIN">' + (acct ? '<label>Your account password</label><input class="t" type="password" autocomplete="current-password" aria-label="Account password">' : '') +
        '<p class="ic-err" data-e hidden style="text-align:left"></p><div class="ic-row"><button class="ic-b" data-x>Cancel</button><button class="ic-b pri" data-go>' + (make ? 'Save the PIN' : 'Approve') + '</button></div>');
      var pin = o.querySelector('.ic-pin'), e = o.querySelector('[data-e]'); pin.focus();
      pin.oninput = function () { pin.value = pin.value.replace(/\D/g, '').slice(0, 4); }; pin.onkeydown = function (ev) { if (ev.key === 'Enter') o.querySelector('[data-go]').click(); };
      o.querySelector('[data-x]').onclick = function () { o.remove(); };
      o.querySelector('[data-go]').onclick = function () { if (!/^\d{4}$/.test(pin.value)) { e.hidden = false; e.textContent = 'The PIN is four numbers.'; return; }
        if (!make) { o.remove(); return go(pin.value); }
        I.setPin(pin.value, acct ? o.querySelector('input.t').value : '', O).then(function () { C.pin = 'set'; o.remove(); go(pin.value); }, function (x) { e.hidden = false; e.textContent = x.message; }); };
    }

    /* ---- record a 5-second clip with the camera ---- */
    function gotClip(blob) { return setMedia('video', blob).then(function () { if (fresh.photo || draft.photo) return; return frameOf(blob).then(function (pic) { if (pic) return setMedia('photo', pic); }); }); }
    function camera() {
      if (!navigator.mediaDevices || !window.MediaRecorder) return fail('This browser can\'t record here. Tap “Choose a clip” instead.');
      var o = overlay('<h3>Record your flex</h3><p>Get your whole upper body in the picture. It records for ' + CLIP + ' seconds.</p><div class="ic-cam mir"><video autoplay muted playsinline></video><b hidden></b><u></u></div><div class="ic-row"><button class="ic-b" data-x>Cancel</button><button class="ic-b pri" data-go disabled>Start</button></div>');
      var v = o.querySelector('video'), n = o.querySelector('.ic-cam b'), bar = o.querySelector('.ic-cam u'), go = o.querySelector('[data-go]'), stream = null, shut = function () { stopAll(stream); o.remove(); };
      o.querySelector('[data-x]').onclick = shut;
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } }, audio: false }).then(function (s) { stream = s; v.srcObject = s; go.disabled = false; }, function () { o.querySelector('p').textContent = 'We couldn\'t use the camera. Allow it in your browser, or close this and tap “Choose a clip”.'; });
      go.onclick = function () { go.disabled = true; var c = 3; n.hidden = false; n.textContent = c;
        var iv = setInterval(function () { c--; if (c > 0) { n.textContent = c; return; } clearInterval(iv); n.textContent = 'GO'; setTimeout(function () { n.hidden = true; }, 500);
          record(stream, CLIP, recType(), function (k) { bar.style.width = (k * 100) + '%'; }).then(function (b) { shut(); if (b.size > MAXB) return fail('That clip came out too big. Try again.'); gotClip(b); }, function (e) { shut(); fail(e.message); }); }, 800); };
    }
    /* ---- record the name ---- */
    function voice() {
      var mic = root.querySelector('#icMic'), txt = root.querySelector('#icMt'), bar = root.querySelector('#icMb');
      if (mic.classList.contains('on')) { if (record.stop) record.stop(); return; }
      if (!navigator.mediaDevices || !window.MediaRecorder) return fail('This browser can\'t record here. Try Chrome or Safari.');
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (s) {
        mic.classList.add('on'); txt.textContent = 'Recording… say ' + (kid ? 'your' : 'the') + ' name! Tap again to stop.';
        var type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0] || '';
        return record(s, VOICE, type, function (k) { bar.style.width = (k * 100) + '%'; }).then(function (b) { stopAll(s); mic.classList.remove('on'); txt.textContent = 'Getting it ready…'; return toWav(b); }).then(function (wav) { return setMedia('audio', wav); })
          .catch(function (e) { stopAll(s); mic.classList.remove('on'); bar.style.width = 0; txt.textContent = e.message; });
      }, function () { txt.textContent = 'We couldn\'t use the microphone. Allow it in your browser, then try again.'; });
    }

    load();
    return { reload: load };
  }

  return { mount: mount };
})();
