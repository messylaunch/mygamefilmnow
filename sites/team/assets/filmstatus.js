/* ============================================================
   GameFilmNow — "is my film ready?" (same file in app/ and team/)
   Drop <div data-filmstatus></div> on any page and it shows the film that's
   being cut, being checked or just posted for this person's teams.
   Live: /api/film?status=1. Demo: the sandbox (filmdesk.js) or what it carried over.
   ============================================================ */
(function () {
  'use strict';
  var demo = localStorage.getItem('gfn_demo_on') === '1', H = 36e5, els = document.querySelectorAll('[data-filmstatus]'); if (!els.length) return;
  function E(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function teams() { var u = window.GFNAcct && GFNAcct.user(); if (!u) return []; var t = (u.players || []).map(function (p) { return p.team; }).concat(u.coachOf || []); (u.owned || []).forEach(function (k) { var m = k.match(/^pass_([\w-]+)/); if (m) t.push(m[1]); }); return t; }
  function day(ts) { return new Date(ts).toLocaleString('en-US', { weekday: 'long', hour: 'numeric' }); }
  function sample() { return [{ id: 'd102', team: 'eagles12u', opp: 'Mulberry Panthers 12U', stage: 'working', part: .54, step: 'Reading the scoreboard', due: { film: Date.now() + 9 * H, rec: Date.now() + 57 * H }, posted: {} }]; }
  function get() {
    if (demo) { if (window.GFNDesk) return GFNDesk.status(); try { var s = JSON.parse(localStorage.getItem('gfn_film_status')); if (s && s.length) return Promise.resolve(s); } catch (e) {} return Promise.resolve(sample()); }
    var base = window.GFNApi ? GFNApi.base : '/api'; return fetch(base + '/film?status=1').then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { return j.games || []; }, function () { return []; });
  }
  function css() { if (document.getElementById('fsCss')) return; var s = document.createElement('style'); s.id = 'fsCss'; s.textContent = '.fs{display:grid;gap:.6rem;margin:1rem 0}.fs-c{display:block;background:var(--surface,#141418);border:1px solid var(--line,#2a2b33);border-radius:12px;padding:.95rem 1.1rem;color:var(--ink,#fff);text-decoration:none}.fs-c b{display:block;font-size:1.02rem}.fs-c small{color:var(--muted,#a3a9b5);font-size:.88rem;display:block}.fs-f{position:relative;height:20px;border-radius:5px;overflow:hidden;margin:.65rem 0 .5rem;background:repeating-linear-gradient(90deg,#1b4d2c 0 10%,#205a33 10% 20%)}.fs-f:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 1px),rgba(255,255,255,.35) calc(10% - 1px) 10%)}.fs-f i{position:absolute;inset:0 auto 0 0;background:rgba(255,210,0,.42);border-right:4px solid #ffd200;min-width:4px}.fs-c.up{border-color:#1f8a48}'; document.head.appendChild(s); }
  function draw() {
    var mine = teams(); get().then(function (L) {
      L = L.filter(function (g) { return mine.indexOf(g.team) >= 0; }); var fresh = L.filter(function (g) { return g.posted && g.posted.film && Date.now() - g.posted.film < 3 * 24 * H; }), busy = L.filter(function (g) { return g.stage === 'working' || g.stage === 'review'; });
      busy.sort(function (a, b) { return (a.stage === 'working' ? 0 : 1) - (b.stage === 'working' ? 0 : 1); });
      els.forEach(function (el) { var n = +el.dataset.max || 2, link = el.dataset.link || '', watch = el.dataset.watch || ''; var html = fresh.concat(busy).slice(0, n).map(function (g) {
        var up = g.posted && g.posted.film, to = up ? watch || link : link, wrap = function (h) { return to ? '<a class="fs-c' + (up ? ' up' : '') + '" href="' + E(to.replace('{id}', g.id)) + '">' + h + '</a>' : '<div class="fs-c' + (up ? ' up' : '') + '">' + h + '</div>'; };
        if (up) return wrap('<b>The ' + E(g.opp) + ' film is up' + (to ? '. Watch it' : '') + '</b><small>' + (g.posted.rec ? 'Film study and the full recording are ready.' : 'Film study is ready. The full recording comes next.') + '</small>');
        if (g.stage === 'review') return wrap('<b>Almost there: vs ' + E(g.opp) + '</b><small>Every play is cut. It\'s getting one last check before it posts.</small>');
        return wrap('<b>Your film is getting ready: vs ' + E(g.opp) + '</b><div class="fs-f" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(g.part * 100) + '" aria-label="' + E(g.step) + '"><i style="width:' + Math.round(g.part * 100) + '%"></i></div><small>' + E(g.step) + '. Film study by ' + day(g.due.film) + ', full recording by ' + day(g.due.rec) + '.</small>'); }).join('');
        el.innerHTML = html; el.className = html ? 'fs' : ''; });
    });
  }
  css(); draw(); setInterval(function () { if (!document.hidden) draw(); }, demo ? 4000 : 60000); addEventListener('gfn:account', draw);
})();
