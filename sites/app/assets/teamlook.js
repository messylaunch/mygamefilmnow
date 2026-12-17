/* ============================================================
   Team look editor — a team's colors + logo (white-label).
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
    '.tl-acts{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.4rem}.tl-msg{font-size:.85rem;margin-top:.5rem}';
  function style() { if (document.getElementById('tlCss')) return; var s = document.createElement('style'); s.id = 'tlCss'; s.textContent = css; document.head.appendChild(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* shrink an uploaded logo to 256px so it stays small */
  function shrink(file, cb) {
    var r = new FileReader();
    r.onload = function () { var im = new Image(); im.onload = function () {
      var k = Math.min(1, 256 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      var d = c.toDataURL('image/webp', .9); if (d.indexOf('data:image/webp') !== 0) d = c.toDataURL('image/png'); cb(d); };
      im.onerror = function () { cb(null); }; im.src = r.result; };
    r.readAsDataURL(file);
  }
  function editor(el, team, opts) {
    opts = opts || {}; style();
    var B = window.GFNBrand, saved = (opts.staff ? B.published(team.id) : B.get(team.id)) || {};
    var st = { c1: saved.c1 || team.c1 || '#1e8a3c', c2: saved.c2 || team.c2 || '#0b3d1a', logo: saved.logo || '', on: saved.on || ['store', 'room'] };
    var defLogo = [team.logoFile, team.logo, window.GFX && (GFX.logoFor(team.name) || {}).file].filter(function (x) { return x && String(x).indexOf('data:') !== 0; })[0] || '';
    function draw() {
      var a = B.bright(st.c1), lg = st.logo || defLogo;
      el.style.setProperty('--tl1', st.c1); el.style.setProperty('--tl2', st.c2); el.style.setProperty('--tl-a', a);
      el.innerHTML = '<div class="tl"><div>' +
        '<div class="tl-sec"><h4>Logo</h4><div class="tl-logo"><div class="cr">' + (lg ? '<img src="' + esc(lg) + '" alt="">' : '<b style="color:#333">' + esc((team.name || '?').slice(0, 2)) + '</b>') + '</div>' +
        '<div><label class="btn btn-ghost" style="cursor:pointer">⬆ Upload logo<input type="file" accept="image/png,image/jpeg,image/webp" hidden data-f></label>' +
        (st.logo ? ' <button class="btn btn-ghost" type="button" data-nolog>Use the original</button>' : '') +
        '<div class="sm" style="font-size:.78rem;color:var(--muted);margin-top:.35rem">PNG with a clear background looks best.</div></div></div></div>' +
        '<div class="tl-sec"><h4>Team colors</h4><div class="tl-cols"><label>Main<input type="color" value="' + st.c1 + '" data-c="c1"></label><label>Second<input type="color" value="' + st.c2 + '" data-c="c2"></label></div>' +
        '<div class="tl-pre">' + PRESETS.map(function (p, i) { return '<button type="button" title="Use these colors" data-p="' + i + '" style="background:linear-gradient(135deg,' + p[0] + ' 50%,' + p[1] + ' 50%)"></button>'; }).join('') + '</div></div>' +
        '<div class="tl-sec tl-on"><h4>Show our colors on</h4>' +
        '<label><input type="checkbox" data-on="store"' + (st.on.indexOf('store') >= 0 ? ' checked' : '') + '><span>Our team page &amp; game pages<small>Where fans buy — buttons and highlights in your color.</small></span></label>' +
        '<label><input type="checkbox" data-on="room"' + (st.on.indexOf('room') >= 0 ? ' checked' : '') + '><span>Our Film Room<small>The app your players and coaches use every week.</small></span></label></div>' +
        '</div><div><h4>Preview</h4><div class="tl-prev"><div class="top"><div class="cr">' + (lg ? '<img src="' + esc(lg) + '" alt="">' : '') + '</div><div><b>' + esc(team.name + (team.squad ? ' ' + team.squad : '')) + '</b><div class="sm" style="color:#fff;opacity:.85">Fall Season 2026</div></div></div>' +
        '<div class="bd"><span class="chip">🎬 Recording available</span><div class="btnp">Buy &amp; Watch Now</div><div class="sm">Powered by GameFilmNow</div></div></div>' +
        '<div class="tl-acts">' + (opts.staff
          ? '<button class="btn btn-primary" type="button" data-save>Publish for everyone</button><button class="btn btn-ghost" type="button" data-reset>Back to defaults</button>'
          : '<button class="btn btn-primary" type="button" data-save>Save our look</button>' + (saved.c1 ? '<button class="btn btn-ghost" type="button" data-reset>Back to defaults</button>' : '')) +
        '</div><div class="tl-msg" data-msg></div></div></div>';
      el.querySelectorAll('[data-c]').forEach(function (i) { i.oninput = function () { st[i.dataset.c] = i.value; el.style.setProperty('--tl' + (i.dataset.c === 'c1' ? '1' : '2'), i.value); el.style.setProperty('--tl-a', B.bright(st.c1)); }; i.onchange = draw; });
      el.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { var p = PRESETS[+b.dataset.p]; st.c1 = p[0]; st.c2 = p[1]; draw(); }; });
      el.querySelectorAll('[data-on]').forEach(function (c) { c.onchange = function () { var w = c.dataset.on; st.on = st.on.filter(function (x) { return x !== w; }); if (c.checked) st.on.push(w); }; });
      var f = el.querySelector('[data-f]'); f.onchange = function () { var file = f.files[0]; if (!file) return; shrink(file, function (d) { if (!d) return msg('That image could not be read — try a PNG or JPG.', 1); st.logo = d; draw(); }); };
      var nl = el.querySelector('[data-nolog]'); if (nl) nl.onclick = function () { st.logo = ''; draw(); };
      el.querySelector('[data-save]').onclick = save;
      var rs = el.querySelector('[data-reset]'); if (rs) rs.onclick = reset;
    }
    function msg(t, bad) { var m = el.querySelector('[data-msg]'); if (m) { m.innerHTML = t; m.style.color = bad ? 'var(--red,#ff5d5d)' : 'var(--green,#2ee06f)'; } }
    function brand() { return { c1: st.c1, c2: st.c2, logo: st.logo || undefined, on: st.on }; }
    function save() {
      if (opts.staff) {
        return GFNStaff.api('/brand', { method: 'POST', body: { team: team.id, brand: brand() } }).then(function () { msg('✓ Published — everyone sees it within a minute.'); if (opts.onSave) opts.onSave(); }, function (e) { msg(e.message, 1); });
      }
      B.set(team.id, brand());
      var demo = window.GFNDemo && GFNDemo.on();
      if (demo) { msg('✓ Saved. Open your <a href="team.html?id=' + esc(team.id) + '" style="color:inherit;text-decoration:underline">team page</a> to see it.'); if (opts.onSave) opts.onSave(); return; }
      /* live: this browser shows it right away; GameFilmNow publishes it for everyone */
      var u = window.GFNAcct && GFNAcct.user(), h = location.hostname, base = (h === 'localhost' || h === '127.0.0.1') ? 'https://mygamefilmnow.vercel.app/api' : '/api';
      fetch(base + '/cases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        name: u ? u.name : 'Coach', email: u ? u.email : '', topic: 'Team look', page: location.href,
        message: 'Please publish our team look for ' + team.name + ' ' + (team.squad || '') + ' (' + team.id + '): main ' + st.c1 + ', second ' + st.c2 + ', show on ' + (st.on.join(' + ') || 'nothing') + '. ' + (st.logo ? 'We uploaded a new logo — please reply so we can send the file.' : 'Keep our current logo.') }) })
        .then(function (r) { msg(r.ok ? '✓ Saved on this device, and sent to GameFilmNow — your look goes live for everyone within a day.' : '✓ Saved on this device. We couldn\'t reach GameFilmNow — tap 💬 Help to send it.', !r.ok); })
        .catch(function () { msg('✓ Saved on this device. We couldn\'t reach GameFilmNow — tap 💬 Help to send it.', 1); });
      if (opts.onSave) opts.onSave();
    }
    function reset() {
      if (opts.staff) { return GFNStaff.api('/brand', { method: 'POST', body: { team: team.id, brand: null } }).then(function () { st = { c1: team.c1, c2: team.c2, logo: '', on: ['store', 'room'] }; draw(); msg('✓ Back to the GameFilmNow defaults.'); if (opts.onSave) opts.onSave(); }, function (e) { msg(e.message, 1); }); }
      B.set(team.id, null); location.reload();
    }
    draw();
  }
  return { editor: editor };
})();
