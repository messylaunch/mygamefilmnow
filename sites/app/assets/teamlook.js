/* ============================================================
   Team look editor — a team's logo, colors, picture and short video.
   Used in Coach Tools (coach.html) and the Staff Desk (staff.html).
   GFNTeamLook.editor(el, team, { staff:true|false, onSave })
   team = { id, name, squad, c1, c2, logoFile|logo }
   ============================================================ */
window.GFNTeamLook = (function () {
  var PRESETS = [['#1e8a3c', '#0b3d1a'], ['#2563eb', '#101d4d'], ['#dc2626', '#5f1111'], ['#7c3aed', '#2e1065'], ['#ea580c', '#1c1917'], ['#0d9488', '#0f172a'], ['#ca8a04', '#111111'], ['#111827', '#6b7280']];
  var css = '.tl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:1.2rem}@media(max-width:760px){.tl{grid-template-columns:1fr}}' +
    '.tl h4{font-size:.8rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:0 0 .45rem}.tl-sec{margin-bottom:1rem}' +
    '.tl-logo{display:flex;gap:.8rem;align-items:center}.tl-logo .cr{width:72px;height:72px;border-radius:50%;background:#f7f8fb;display:grid;place-items:center;overflow:hidden;flex:none;border:4px solid var(--tl1)}.tl-logo .cr img{width:80%;height:80%;object-fit:contain}' +
    '.tl-cols{display:flex;gap:.8rem;flex-wrap:wrap}.tl-cols label{display:flex;flex-direction:column;gap:.25rem;font-size:.8rem;font-weight:700}.tl-cols input[type=color]{width:64px;height:40px;border:1px solid var(--line);border-radius:10px;background:none;padding:2px;cursor:pointer}' +
    '.tl-pre{display:flex;gap:.35rem;flex-wrap:wrap;margin-top:.55rem}.tl-pre button{all:unset;cursor:pointer;width:30px;height:30px;border-radius:50%;border:2px solid var(--line)}.tl-pre button:hover{border-color:#fff}' +
    '.tl-on label{display:flex;gap:.5rem;align-items:flex-start;font-size:.9rem;margin-bottom:.45rem;cursor:pointer}.tl-on input{margin-top:.2rem;accent-color:var(--tl-a)}.tl-on small{display:block;color:var(--muted);font-size:.78rem}' +
    '.tl-prev{border:1px solid var(--line);border-radius:16px;overflow:hidden;background:#0b0c10}.tl-prev .top{display:flex;align-items:center;gap:.7rem;padding:1rem;background:linear-gradient(120deg,var(--tl1),var(--tl2))}' +
    '.tl-prev .top .cr{width:52px;height:52px;border-radius:50%;background:#f7f8fb;display:grid;place-items:center;overflow:hidden;border:3px solid #fff}.tl-prev .top .cr img{width:80%;height:80%;object-fit:contain}' +
    '.tl-prev .top b{color:#fff;font-size:1.05rem;text-shadow:0 1px 6px rgba(0,0,0,.4)}.tl-prev .bd{padding:1rem;display:grid;gap:.6rem}.tl-prev .btnp{background:var(--tl-a);color:#0a0a0c;font-weight:800;border-radius:10px;padding:.6rem .9rem;text-align:center;font-size:.88rem}' +
    '.tl-prev .chip{display:inline-block;border:1px solid var(--tl-a);color:var(--tl-a);border-radius:99px;padding:.2rem .6rem;font-size:.75rem;font-weight:800}.tl-prev .sm{color:#9aa0ad;font-size:.78rem}' +
    '.tl-prev .top{position:relative;overflow:hidden;min-height:132px;align-items:flex-end}.tl-prev .top>:not(.ta){position:relative;z-index:1}.tl-pic{display:flex;gap:.5rem;flex-wrap:wrap}.tl-pic .btn{cursor:pointer}.tl-hint{font-size:.84rem;color:var(--muted);margin-top:.45rem;line-height:1.45}' +
    '.tl-acts{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.4rem}.tl-msg{font-size:.85rem;margin-top:.5rem}' +
    /* what the team's app looks like with their logo, name and both colors */
    '.tl-app{border:1px solid var(--line);border-radius:16px;overflow:hidden;background:#060a10;margin:0 0 1rem;max-width:340px}.tl-app .bar{display:flex;align-items:center;gap:.5rem;padding:.6rem .7rem;background:#0b111b}' +
    '.tl-app .cr{width:36px;height:36px;border-radius:50%;background:#f7f8fb;display:grid;place-items:center;overflow:hidden;flex:none}.tl-app .cr img{width:80%;height:80%;object-fit:contain}' +
    '.tl-app .nm{display:flex;flex-direction:column;line-height:1;flex:1;min-width:0}.tl-app .nm b{font-family:var(--display,Anton,Impact,sans-serif);font-weight:400;text-transform:uppercase;letter-spacing:.04em;color:#fff;font-size:1.05rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tl-app .nm small{font-size:.6rem;font-weight:800;letter-spacing:.14em;color:var(--tl-a);margin-top:3px}' +
    '.tl-app .dot{width:30px;height:30px;border-radius:50%;background:#172131;display:grid;place-items:center;font-size:.8rem}.tl-app .trim{height:3px;background:linear-gradient(90deg,var(--tl1) 0 62%,var(--tl2s) 62%)}' +
    '.tl-app .bd{padding:.8rem .7rem;display:grid;gap:.5rem}.tl-app .ln{height:9px;border-radius:5px;background:#172131}.tl-app .btnp{background:var(--tl-a);color:#06121a;font-weight:800;border-radius:10px;padding:.55rem .8rem;text-align:center;font-size:.86rem}' +
    '.tl-app .tabs{display:flex;border-top:1px solid #1c2738}.tl-app .tabs span{flex:1;text-align:center;padding:.5rem 0 .55rem;font-size:.62rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#77839a;position:relative}.tl-app .tabs .on{color:var(--tl-a)}.tl-app .tabs .on::after{content:"";position:absolute;top:0;left:50%;transform:translateX(-50%);width:24px;height:3px;border-radius:0 0 4px 4px;background:var(--tl-a)}';
  function style() { if (document.getElementById('tlCss')) return; var s = document.createElement('style'); s.id = 'tlCss'; s.textContent = css; document.head.appendChild(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* make an uploaded picture small: 256px for a logo, 1280px for the team picture */
  function shrink(file, cb, max, q) {
    var r = new FileReader();
    r.onload = function () { var im = new Image(); im.onload = function () {
      var k = Math.min(1, (max || 256) / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      var d = c.toDataURL('image/webp', q || .9); if (d.indexOf('data:image/webp') !== 0) d = max ? c.toDataURL('image/jpeg', q || .8) : c.toDataURL('image/png'); cb(d); };
      im.onerror = function () { cb(null); }; im.src = r.result; };
    r.readAsDataURL(file);
  }
  /* any phone video → its first 4 seconds, no sound, small enough for a card. Gives back { blob, still }. */
  function clip(file, tell) {
    return new Promise(function (ok, no) {
      var v = document.createElement('video'), c = document.createElement('canvas'), url = URL.createObjectURL(file), rec, bits = [], still, over;
      var bad = function (m) { clearTimeout(over); URL.revokeObjectURL(url); no(new Error(m)); };
      v.muted = true; v.playsInline = true; v.preload = 'auto'; over = setTimeout(function () { bad('That video took too long. Try a shorter one.'); }, 30000);
      v.onerror = function () { bad('This browser can\'t read that video. Try an MP4.'); };
      v.onloadeddata = function () {
        var k = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * k / 2) * 2; c.height = Math.round(v.videoHeight * k / 2) * 2;
        var x = c.getContext('2d'), type = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].filter(function (m) { return window.MediaRecorder && MediaRecorder.isTypeSupported(m); })[0];
        x.drawImage(v, 0, 0, c.width, c.height); still = c.toDataURL('image/jpeg', .78);
        if (!type || !c.captureStream) return file.size <= 4e6 ? done(file) : bad('This browser can\'t shorten videos. Use one under 4 MB, or try Chrome.');
        rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 1800000 });
        rec.ondataavailable = function (e) { if (e.data.size) bits.push(e.data); }; rec.onstop = function () { done(new Blob(bits, { type: type.split(';')[0] })); };
        var end = Math.min(4, v.duration || 4), step = function () { if (rec.state !== 'recording') return; x.drawImage(v, 0, 0, c.width, c.height); tell(Math.round(100 * v.currentTime / end)); if (v.ended || v.currentTime >= end) rec.stop(); else requestAnimationFrame(step); };
        v.play().then(function () { rec.start(); step(); }, function () { bad('That video wouldn\'t play. Try another one.'); });
      };
      function done(b) { clearTimeout(over); v.pause(); URL.revokeObjectURL(url); b.size ? ok({ blob: b, still: still }) : no(new Error('That video wouldn\'t play. Try another one.')); }
      v.src = url;
    });
  }
  function toBlob(d) { var p = d.split(','), b = atob(p[1]), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type: p[0].slice(5).split(';')[0] }); }
  function editor(el, team, opts) {
    opts = opts || {}; style();
    var B = window.GFNBrand, saved = (opts.staff ? B.published(team.id) : B.get(team.id)) || {};
    var st = { c1: saved.c1 || team.c1 || '#1e8a3c', c2: saved.c2 || team.c2 || '#0b3d1a', logo: saved.logo || '', photo: saved.photo || '', video: saved.video || '', clip: null, on: saved.on || ['store', 'room'], own: !!saved.c1 }; // own = they chose their colors; a new picture alone doesn't change them
    var defLogo = [team.logoFile, team.logo, typeof GFX !== 'undefined' && (GFX.logoFor(team.name) || {}).file].filter(function (x) { return x && String(x).indexOf('data:') !== 0; })[0] || '';
    /* the preview: what's picked here, saved or not */
    function art() {
      if (!window.GFNArt) return ''; var u = st.clip ? st.clip.url : st.video === 'here' ? '' : st.video;
      if (!st.photo && !st.video && !st.clip) return GFNArt.layer({ name: team.name, squad: team.squad, c1: st.c1, c2: st.c2 }, 'card');
      return '<span class="ta ta-card" style="--t1:' + st.c1 + ';--ax:50%;--ay:30%">' + (st.photo ? '<img alt="" src="' + esc(st.photo) + '">' : '') + (u ? '<video class="on" muted playsinline autoplay loop src="' + esc(u) + '"></video>' : '') + '</span>';
    }
    function draw() {
      var a = st.own ? B.bright(st.c1) : '#ffd200', lg = st.logo || defLogo;
      el.style.setProperty('--tl1', st.c1); el.style.setProperty('--tl2', st.c2); el.style.setProperty('--tl-a', a);
      el.style.setProperty('--tl2s', /^#(0|1)[0-9a-f](0|1)[0-9a-f](0|1)[0-9a-f]$/i.test(st.c2) ? '#59606e' : st.c2); // a near-black trim shows as dark grey on the dark app
      el.innerHTML = '<div class="tl"><div>' +
        '<div class="tl-sec"><h4>Logo</h4><div class="tl-logo"><div class="cr">' + (lg ? '<img src="' + esc(lg) + '" alt="">' : '<b style="color:#333">' + esc((team.name || '?').slice(0, 2)) + '</b>') + '</div>' +
        '<div><label class="btn btn-ghost" style="cursor:pointer">⬆ Upload logo<input type="file" accept="image/png,image/jpeg,image/webp" hidden data-f></label>' +
        (st.logo ? ' <button class="btn btn-ghost" type="button" data-nolog>Use the original</button>' : '') +
        '<div class="sm" style="font-size:.78rem;color:var(--muted);margin-top:.35rem">PNG with a clear background looks best.</div></div></div></div>' +
        (window.GFNArt ? '<div class="tl-sec"><h4>Team picture</h4><div class="tl-pic"><label class="btn btn-ghost">Add a picture<input type="file" accept="image/*" hidden data-pic></label><label class="btn btn-ghost">Add a video<input type="file" accept="video/*" hidden data-vid></label>' +
          (st.photo || st.video ? '<button class="btn btn-ghost" type="button" data-nopic>Use the original</button>' : '') + '</div><div class="tl-msg" data-pmsg role="status"></div><p class="tl-hint">It goes behind your team card and the top of your team page. From a video we use the first 4 seconds, without sound. If kids are in it, ask their parents first.</p></div>' : '') +
        '<div class="tl-sec"><h4>Team colors</h4><div class="tl-cols"><label>Main<input type="color" value="' + st.c1 + '" data-c="c1"></label><label>Second<input type="color" value="' + st.c2 + '" data-c="c2"></label></div>' +
        '<p class="tl-hint" style="margin-top:.5rem">Main is for buttons and whatever is switched on. Second is the trim.</p>' +
        '<div class="tl-pre">' + PRESETS.map(function (p, i) { return '<button type="button" title="Use these colors" data-p="' + i + '" style="background:linear-gradient(135deg,' + p[0] + ' 50%,' + p[1] + ' 50%)"></button>'; }).join('') + '</div></div>' +
        '<div class="tl-sec tl-on"><h4>Show our colors on</h4>' +
        '<label><input type="checkbox" data-on="store"' + (st.on.indexOf('store') >= 0 ? ' checked' : '') + '><span>Our team page and game pages<small>Where fans buy. Buttons and trim in your colors.</small></span></label>' +
        '<label><input type="checkbox" data-on="room"' + (st.on.indexOf('room') >= 0 ? ' checked' : '') + '><span>Our app<small>The app your players, parents and coaches open every week. Your logo and name go at the top.</small></span></label></div>' +
        '</div><div><h4>Your app</h4><div class="tl-app"><div class="bar"><span class="cr">' + (lg ? '<img src="' + esc(lg) + '" alt="">' : '') + '</span><span class="nm"><b>' + esc(String(team.name || '').split(' ').slice(-1)[0]) + '</b><small>FILM ROOM</small></span><span class="dot">🔔</span></div><div class="trim"></div>' +
        '<div class="bd"><div class="ln" style="width:70%"></div><div class="ln" style="width:45%"></div><div class="btnp">Watch this week\'s film</div></div><div class="tabs"><span class="on">Home</span><span>Film</span><span>Top 20</span><span>Profile</span></div></div>' +
        '<h4>Your team page</h4><div class="tl-prev"><div class="top">' + art() + '<div class="cr">' + (lg ? '<img src="' + esc(lg) + '" alt="">' : '') + '</div><div><b>' + esc(team.name + (team.squad ? ' ' + team.squad : '')) + '</b><div class="sm" style="color:#fff;opacity:.85">Fall Season 2026</div></div></div>' +
        '<div class="bd"><span class="chip">🎬 Recording available</span><div class="btnp">Buy &amp; Watch Now</div><div class="sm">Powered by GameFilmNow</div></div></div>' +
        '<div class="tl-acts">' + (opts.staff
          ? '<button class="btn btn-primary" type="button" data-save>Publish for everyone</button><button class="btn btn-ghost" type="button" data-reset>Back to defaults</button>'
          : '<button class="btn btn-primary" type="button" data-save>Save our look</button>' + (Object.keys(saved).length ? '<button class="btn btn-ghost" type="button" data-reset>Back to defaults</button>' : '')) +
        '</div><div class="tl-msg" data-msg></div></div></div>';
      el.querySelectorAll('[data-c]').forEach(function (i) { i.oninput = function () { st.own = true; st[i.dataset.c] = i.value; el.style.setProperty('--tl' + (i.dataset.c === 'c1' ? '1' : '2'), i.value); if (i.dataset.c === 'c2') el.style.setProperty('--tl2s', i.value); el.style.setProperty('--tl-a', B.bright(st.c1)); }; i.onchange = draw; });
      el.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { var p = PRESETS[+b.dataset.p]; st.own = true; st.c1 = p[0]; st.c2 = p[1]; draw(); }; });
      el.querySelectorAll('[data-on]').forEach(function (c) { c.onchange = function () { var w = c.dataset.on; st.on = st.on.filter(function (x) { return x !== w; }); if (c.checked) st.on.push(w); }; });
      var f = el.querySelector('[data-f]'); f.onchange = function () { var file = f.files[0]; if (!file) return; shrink(file, function (d) { if (!d) return msg('That image could not be read — try a PNG or JPG.', 1); st.logo = d; draw(); }); };
      var nl = el.querySelector('[data-nolog]'); if (nl) nl.onclick = function () { st.logo = ''; draw(); };
      var pf = el.querySelector('[data-pic]'); if (pf) pf.onchange = function () { var file = pf.files[0]; if (!file) return; shrink(file, function (d) { if (!d) return msg('That picture could not be read. Try a JPG or PNG.', 1); st.photo = d; st.video = ''; st.clip = null; draw(); look(); }, 1280, .74); };
      var vf = el.querySelector('[data-vid]'); if (vf) vf.onchange = function () { var file = vf.files[0]; if (!file) return; msg('Making your clip…');
        clip(file, function (p) { msg('Making your clip… ' + Math.min(99, p) + '%'); }).then(function (r) { st.clip = { blob: r.blob, url: URL.createObjectURL(r.blob) }; st.photo = r.still; st.video = 'here'; draw(); look(); }, function (e) { msg(esc(e.message), 1); }); };
      var np = el.querySelector('[data-nopic]'); if (np) np.onclick = function () { st.photo = ''; st.video = ''; st.clip = null; draw(); };
      el.querySelector('[data-save]').onclick = function (e) { var b = e.currentTarget; if (b.disabled) return; b.disabled = true; Promise.resolve(save()).then(function () { b.disabled = false; }, function () { b.disabled = false; }); };
      var rs = el.querySelector('[data-reset]'); if (rs) rs.onclick = reset;
    }
    function look() { msg('Looks good? Save it.'); var p = el.querySelector('.tl-prev'); if (p) p.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center' }); }
    function msg(t, bad) { el.querySelectorAll('[data-msg],[data-pmsg]').forEach(function (m) { m.innerHTML = t; m.style.color = bad ? 'var(--red,#ff5d5d)' : 'var(--green,#2ee06f)'; }); }
    function brand() { return { c1: st.own ? st.c1 : undefined, c2: st.own ? st.c2 : undefined, logo: st.logo || undefined, photo: st.photo || undefined, video: st.video || undefined, on: st.on }; }
    /* staff: the files go up first, then the look points at them */
    function put(blob) { return GFNStaff.api('/brand?team=' + encodeURIComponent(team.id), { method: 'PUT', body: blob, raw: true, headers: { 'Content-Type': blob.type } }).then(function (r) { return r.url; }); }
    function save() {
      if (opts.staff) {
        msg('Publishing…');
        return Promise.all([st.photo.indexOf('data:') === 0 ? put(toBlob(st.photo)) : st.photo, st.clip ? put(st.clip.blob) : st.video]).then(function (u) { st.photo = u[0]; st.video = u[1]; st.clip = null; return GFNStaff.api('/brand', { method: 'POST', body: { team: team.id, brand: brand() } }); }).then(function () { msg('✓ Published — everyone sees it within a minute.'); if (opts.onSave) opts.onSave(); }, function (e) { msg(e.message, 1); });
      }
      B.set(team.id, brand());
      if (window.GFNArt) GFNArt.setVideo(team.id, st.video === 'here' ? (st.clip ? st.clip.blob : undefined) : null);
      var demo = window.GFNDemo && GFNDemo.on();
      if (demo) { msg('✓ Saved. Open your <a href="team.html?id=' + esc(team.id) + '" style="color:inherit;text-decoration:underline">team page</a> to see it.'); if (opts.onSave) opts.onSave(); return; }
      /* live: this browser shows it right away; GameFilmNow publishes it for everyone */
      var u = window.GFNAcct && GFNAcct.user(), h = location.hostname, base = (h === 'localhost' || h === '127.0.0.1') ? 'https://mygamefilmnow.vercel.app/api' : '/api';
      fetch(base + '/cases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        name: u ? u.name : 'Coach', email: u ? u.email : '', topic: 'Team look', page: location.href,
        message: 'Please publish our team look for ' + team.name + ' ' + (team.squad || '') + ' (' + team.id + '): ' + (st.own ? 'main ' + st.c1 + ', second ' + st.c2 : 'keep our colors') + ', show on ' + (st.on.join(' + ') || 'nothing') + '. ' + (st.logo || st.photo ? 'We have a new ' + [st.logo && 'logo', st.photo && (st.video ? 'video' : 'picture')].filter(Boolean).join(' and ') + '. Please reply so we can send the file.' : 'Keep our current logo and picture.') }) })
        .then(function (r) { msg(r.ok ? '✓ Saved on this device, and sent to GameFilmNow — your look goes live for everyone within a day.' : '✓ Saved on this device. We couldn\'t reach GameFilmNow — tap 💬 Help to send it.', !r.ok); })
        .catch(function () { msg('✓ Saved on this device. We couldn\'t reach GameFilmNow — tap 💬 Help to send it.', 1); });
      if (opts.onSave) opts.onSave();
    }
    function reset() {
      if (opts.staff) { return GFNStaff.api('/brand', { method: 'POST', body: { team: team.id, brand: null } }).then(function () { st = { c1: team.c1, c2: team.c2, logo: '', photo: '', video: '', clip: null, on: ['store', 'room'] }; draw(); msg('✓ Back to the GameFilmNow defaults.'); if (opts.onSave) opts.onSave(); }, function (e) { msg(e.message, 1); }); }
      B.set(team.id, null); location.reload();
    }
    draw();
  }
  return { editor: editor };
})();
