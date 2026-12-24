/* ============================================================
   GameFilmNow — staff layer (same file in start/, app/, team/; loaded by demo.js)

   • GFNApi   — talks to the real API (/api/…, hosted on the store's Vercel project;
                the other two sites forward /api there — see vercel.json)
   • GFNStaff — staff sign-in (Owner / Admin / Support staff / Film uploader)
   • Page words the Owner or an Admin changed with "✏️ Edit page" are applied
     here for every visitor, on every page.
   ============================================================ */
(function () {
  if (window.GFNStaff) return;
  var host = location.hostname;
  var local = host === 'localhost' || host === '127.0.0.1' || location.protocol === 'file:';
  var BASE = localStorage.getItem('gfn_api_base') || (local ? 'https://mygamefilmnow.vercel.app/api' : '/api'); // gfn_api_base: local testing only
  var KEY = 'gfn_staff';

  /* which site + page this is, the same on every copy of the site ("start:/index.html") */
  function site() {
    var m = location.pathname.match(/\/sites\/(start|app|team)\//);
    if (m) return m[1];
    if (/^app\./.test(host) || /gamefilmnow-app/.test(host)) return 'app';
    if (/^team\./.test(host) || /mygamefilmnow-team/.test(host)) return 'team';
    return 'start';
  }
  function pageKey() {
    var p = location.pathname.replace(/^.*\/sites\/(start|app|team)/, '');
    if (!p || /\/$/.test(p)) p += 'index.html';
    if (!/\.html$/.test(p)) p += '.html';
    return site() + ':' + p;
  }

  function read() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } }
  function write(v) { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); }

  /* staff dashboard links hand the sign-in to the other sites in the #hash (never sent to a server) */
  (function receive() {
    var m = location.hash.match(/gfnst=([^&]+)/);
    if (!m) return;
    try { var v = JSON.parse(decodeURIComponent(escape(atob(m[1])))); if (v && v.token) write(v); } catch (e) {}
    var h = location.hash.replace(/[#&]?gfnst=[^&]+/, '').replace(/^#&/, '#');
    history.replaceState(null, '', location.pathname + location.search + (h === '#' ? '' : h));
  })();

  /* demo mode, nobody signed in as staff, and the page brought the sandbox (demodesk.js)? play with that instead of the server */
  function sandbox() { return window.GFNDemoApi && localStorage.getItem('gfn_demo_on') === '1' && !read() ? window.GFNDemoApi : null; }
  function api(path, opts) {
    opts = opts || {};
    if (sandbox()) return sandbox().call(path, opts);
    var s = read(), h = Object.assign({}, opts.headers || {});
    if (s && s.token) h.Authorization = 'Bearer ' + s.token;
    var init = { method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'), headers: h };
    if (opts.body !== undefined) {
      if (opts.raw) init.body = opts.body;
      else { h['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    }
    return fetch(BASE + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && s && path.indexOf('/auth') !== 0) { /* token no longer good */ }
        if (!r.ok) { var e = new Error(j.error || ('Error ' + r.status)); e.status = r.status; throw e; }
        return j;
      });
    }, function () { throw new Error('Could not reach GameFilmNow — check your connection.'); });
  }
  window.GFNApi = { base: BASE, call: api, pageKey: pageKey, site: site };

  window.GFNStaff = {
    user: function () { var s = read(), d = sandbox(); return s && s.user || d && d.user || null; },
    demo: function () { return !!sandbox(); },
    token: function () { var s = read(); return s && s.token || null; },
    can: function (what) { var u = this.user(); return !!(u && u.can && u.can.indexOf(what) >= 0); },
    status: function () { return api('/auth'); },
    login: function (email, password) { return api('/auth', { body: { action: 'login', email: email, password: password } }).then(function (r) { write({ token: r.token, user: r.user }); return r.user; }); },
    setup: function (o) { o.action = 'setup'; return api('/auth', { body: o }).then(function (r) { write({ token: r.token, user: r.user }); return r.user; }); },
    refresh: function () { if (sandbox()) return Promise.resolve(sandbox().user); if (!read()) return Promise.resolve(null); return api('/auth', { body: { action: 'me' } }).then(function (r) { var s = read(); s.user = r.user; write(s); return r.user; }, function (e) { if (e.status === 401) write(null); return null; }); },
    signOut: function () { write(null); },
    /* a link to another site that keeps this staff sign-in */
    link: function (url) { var s = read(); if (!s) return url; var t = btoa(unescape(encodeURIComponent(JSON.stringify(s)))); return url.split('#')[0] + '#gfnst=' + t; },
    api: api
  };

  /* ---------------- page words: apply saved edits for everyone ---------------- */
  var INLINE = /^(B|STRONG|I|EM|U|BR|SMALL|SPAN|A|MARK|SUP|SUB|S|CODE|WBR)$/;
  var SKIP = 'script,style,noscript,svg,canvas,video,audio,iframe,input,textarea,select,option,template,.gd-panel,.gd-fab,.gd-bar,.gh-root,.ge-bar,[data-noedit]';
  function norm(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
  function pathOf(el, root) {
    var parts = [];
    while (el && el !== root && el.nodeType === 1) {
      var i = 1, sib = el;
      while ((sib = sib.previousElementSibling)) if (sib.tagName === el.tagName) i++;
      parts.unshift(el.tagName.toLowerCase() + ':' + i);
      el = el.parentElement;
    }
    return parts.join('>');
  }
  function byPath(path, root) {
    var el = root;
    var parts = path.split('>');
    for (var k = 0; k < parts.length; k++) {
      var m = parts[k].split(':'), tag = m[0].toUpperCase(), n = +m[1], c = el && el.firstElementChild, i = 0, hit = null;
      while (c) { if (c.tagName === tag && ++i === n) { hit = c; break; } c = c.nextElementSibling; }
      if (!hit) return null; el = hit;
    }
    return el;
  }
  /* an element we let people edit: has its own words, only simple formatting inside */
  function editable(el) {
    if (el.closest(SKIP)) return false;
    if (!norm(el.textContent) || norm(el.textContent).length > 1200) return false;
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (!INLINE.test(c.tagName)) return false;
      if (c.querySelector('*:not(b):not(strong):not(i):not(em):not(br):not(small):not(span):not(u)')) return false;
    }
    if (INLINE.test(el.tagName) && el.parentElement && editableParent(el.parentElement)) return false; // edit the whole sentence, not a piece
    return true;
  }
  function editableParent(p) {
    if (p === document.body || !norm(p.textContent)) return false;
    for (var c = p.firstElementChild; c; c = c.nextElementSibling) if (!INLINE.test(c.tagName)) return false;
    return true;
  }

  var edits = {};
  function apply() {
    Object.keys(edits).forEach(function (p) {
      var e = edits[p], el = byPath(p, document.body);
      if (!el || el.dataset.gfnEdited === '1') return;
      if (norm(el.textContent) !== norm(e.orig)) return; // the page changed since — leave it
      el.innerHTML = e.html; el.dataset.gfnEdited = '1';
    });
  }
  function load(fresh) {
    return api('/content?page=' + encodeURIComponent(pageKey()) + (fresh ? '&fresh=1' : '')).then(function (r) {
      edits = r.edits || {}; apply(); return edits;
    }, function () { return {}; });
  }
  var canEdit = !!(read() && read().user && (read().user.can || []).indexOf('content') >= 0);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { load(canEdit); });
  else load(canEdit);
  window.addEventListener('load', apply);

  /* ---------------- ✏️ Edit page (Owner / Admins) ---------------- */
  function css() {
    if (document.getElementById('ge-css')) return;
    var s = document.createElement('style'); s.id = 'ge-css';
    s.textContent = '.ge-pill{position:fixed;left:16px;bottom:74px;z-index:298;all:unset;position:fixed;left:16px;bottom:74px;z-index:298;cursor:pointer;padding:.55rem .85rem;border-radius:999px;background:#1a1d26;color:#eef0f4;border:1px solid #3a3f4d;font:800 .8rem/1 system-ui,sans-serif;box-shadow:0 8px 22px rgba(0,0,0,.4)}.ge-pill:hover{border-color:#ffd200}' +
      'html.fr-shell .ge-pill{bottom:calc(150px + env(safe-area-inset-bottom))}@media(min-width:940px){html.fr-shell .ge-pill{bottom:74px}}' +
      '.ge-bar{position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:400;display:flex;flex-wrap:wrap;gap:.45rem;align-items:center;justify-content:center;padding:.6rem .7rem;border-radius:14px;background:#101218;color:#eef0f4;border:1px solid #ffd200;font:600 .82rem/1.3 system-ui,sans-serif;box-shadow:0 14px 40px rgba(0,0,0,.6);max-width:calc(100vw - 20px)}' +
      '.ge-bar button{all:unset;cursor:pointer;padding:.45rem .8rem;border-radius:9px;font-weight:800;border:1px solid #3a3f4d}.ge-bar button.pri{background:#ffd200;color:#0a0a0c;border-color:#ffd200}.ge-bar button:disabled{opacity:.45;cursor:default}.ge-bar .msg{color:#9aa0ad;font-size:.76rem}' +
      'html.ge-on [data-ge]{outline:1.5px dashed rgba(255,210,0,.55);outline-offset:3px;border-radius:3px;cursor:text}html.ge-on [data-ge]:hover{outline-color:#ffd200}html.ge-on [data-ge]:focus{outline:2px solid #ffd200;background:rgba(255,210,0,.07)}html.ge-on [data-ge].ge-changed{outline:2px solid #2ecc71}';
    document.head.appendChild(s);
  }
  var on = false, orig = {}, cands = [];
  function start() {
    if (on) return;
    on = true; document.documentElement.classList.add('ge-on');
    fetch(location.href.split('#')[0], { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (src) {
      var doc = new DOMParser().parseFromString(src, 'text/html'), all = doc.body.querySelectorAll('*');
      orig = {};
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        if (!editable(el)) continue;
        var p = pathOf(el, doc.body), live = byPath(p, document.body);
        if (!live || !editable(live)) continue;
        var o = norm(el.textContent), saved = edits[p];
        if (norm(live.textContent) !== o && !(saved && live.dataset.gfnEdited === '1')) continue; // JS changed it: not static
        orig[p] = o;
        live.setAttribute('contenteditable', 'true'); live.setAttribute('data-ge', p); live.dataset.geStart = live.innerHTML;
        cands.push(live);
      }
      bar();
    });
  }
  function stop() {
    on = false; document.documentElement.classList.remove('ge-on');
    cands.forEach(function (el) { el.removeAttribute('contenteditable'); el.removeAttribute('data-ge'); el.classList.remove('ge-changed'); });
    cands = []; var b = document.querySelector('.ge-bar'); if (b) b.remove();
  }
  function changed() { return cands.filter(function (el) { return el.innerHTML !== el.dataset.geStart; }); }
  function bar() {
    var b = document.createElement('div'); b.className = 'ge-bar';
    b.innerHTML = '<span>✏️ <b>Editing this page</b> — click any words to change them.</span><span class="msg" data-m>' + cands.length + ' editable spots</span>' +
      '<button class="pri" data-s disabled>Save for everyone</button><button data-u title="Put back the original words on this page">Undo all edits here</button><button data-c>Done</button>';
    document.body.appendChild(b);
    var msg = b.querySelector('[data-m]'), sv = b.querySelector('[data-s]');
    document.addEventListener('input', function (e) {
      var el = e.target.closest && e.target.closest('[data-ge]'); if (!el) return;
      el.classList.toggle('ge-changed', el.innerHTML !== el.dataset.geStart);
      var n = changed().length; sv.disabled = !n; sv.textContent = n ? 'Save ' + n + ' change' + (n > 1 ? 's' : '') + ' for everyone' : 'Save for everyone';
    });
    sv.onclick = function () {
      var out = {};
      changed().forEach(function (el) { var p = el.dataset.ge, txt = norm(el.textContent); out[p] = txt === orig[p] ? { html: null } : { orig: orig[p], html: el.innerHTML }; });
      sv.disabled = true; msg.textContent = 'Saving…';
      api('/content', { body: { page: pageKey(), edits: out } }).then(function () {
        changed().forEach(function (el) { el.dataset.geStart = el.innerHTML; el.classList.remove('ge-changed'); });
        Object.keys(out).forEach(function (p) { if (out[p].html == null) delete edits[p]; else edits[p] = out[p]; });
        msg.textContent = '✓ Saved — everyone sees it now (give it ~20 seconds)'; sv.textContent = 'Save for everyone';
      }, function (e) { sv.disabled = false; msg.textContent = '⚠️ ' + e.message; });
    };
    b.querySelector('[data-u]').onclick = function () {
      if (!confirm('Put back the original words everywhere on this page?')) return;
      api('/content?page=' + encodeURIComponent(pageKey()), { method: 'DELETE' }).then(function () { location.reload(); }, function (e) { msg.textContent = '⚠️ ' + e.message; });
    };
    b.querySelector('[data-c]').onclick = function () { if (changed().length && !confirm('Leave without saving your changes?')) return; stop(); };
  }
  /* links do nothing while editing */
  document.addEventListener('click', function (e) { if (on && e.target.closest && e.target.closest('[data-ge]')) { e.preventDefault(); } }, true);

  function pill() {
    var u = GFNStaff.user();
    if (!u || (u.can || []).indexOf('content') < 0 || document.querySelector('.ge-pill')) return;
    css();
    var p = document.createElement('button'); p.className = 'ge-pill'; p.type = 'button'; p.title = 'Signed in as ' + u.name + ' (' + u.roleLabel + ')';
    p.textContent = '✏️ Edit page';
    p.onclick = function () { if (on) stop(); else start(); };
    document.body.appendChild(p);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pill); else pill();
  /* staff: Alt+Shift+E toggles editing */
  document.addEventListener('keydown', function (e) { if (e.altKey && e.shiftKey && (e.key === 'E' || e.key === 'e') && GFNStaff.can('content')) { if (on) stop(); else start(); } });
})();
