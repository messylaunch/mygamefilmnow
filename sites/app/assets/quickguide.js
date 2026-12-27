/* ============================================================
   GameFilmNow — the quick guide (same file in app/ and team/)

   A short list of first steps for whoever is signed in, with a bar that fills
   as they go. It draws itself into any element marked like this:

       <div data-quick-guide></div>

   and brings its own styles. Add data-role="coach" to show one guide no matter
   who is signed in (the Help Center does that).

   • The steps: GUIDES below. One line each. Keep them short.
       t     the step, in a few words          d    one short line under it
       go    [button words, link]: goes there. With walk: 1 the page's walkthrough
             (tips.js) starts when they land, the first time.
       kb    the id of an answer in help.js: the button opens that answer in the
             help bubble. The answer itself lives in help.js, never here.
   • Tapping the button ticks the step. Every step has Skip. What's ticked or
     skipped is remembered on this phone or computer (localStorage gfn_quick).
   • GFNQuick.fill(el) draws again after you add the element yourself.
   ============================================================ */
(function () {
  if (window.GFNQuick) return;
  var STORE = 'https://app.mygamefilmnow.com/', ROOM = 'https://team.mygamefilmnow.com/', KEY = 'gfn_quick';
  var FAN = [
    { id: 'find', t: 'Find your team', d: 'Search a team, a town or a player\'s name.', go: ['Find a game', STORE + 'index.html'], walk: 1 },
    { id: 'buy', t: 'Buy a game or get a pass', d: 'One game, or every game with a Team Pass.', kb: 'which', btn: 'Which one do I need?' },
    { id: 'watch', t: 'Watch', d: 'Everything you bought is in My Games.', go: ['Open My Games', STORE + 'account.html#mygames'] },
    { id: 'share', t: 'Share the game', d: 'Send the game link to family. Never your sign-in.', kb: 'sharegame', btn: 'How to share' }
  ];
  var GUIDES = {
    fan: { name: 'Fans and family', steps: FAN },
    parent: { name: 'Parents', steps: FAN.concat([
      { id: 'page', t: 'Open your parent page', d: 'Homework, the calendar and every message about your player.', go: ['Open my parent page', ROOM + 'parent.html?as=parent'], walk: 1 } ]) },
    player: { name: 'Players', steps: [
      { id: 'plays', t: 'Watch your plays', d: 'Every play you\'re in, from every game.', go: ['Open My Plays', ROOM + 'plays.html'], walk: 1 },
      { id: 'tape', t: 'Build your Top 20', d: 'Pick your 20 best plays. Your best one goes first.', go: ['Open My Top 20', ROOM + 'highlights.html'], walk: 1 },
      { id: 'hw', t: 'Do Coach\'s homework', d: 'It\'s at the top of Home, under Up next.', go: ['Go to Home', ROOM + 'index.html'], walk: 1 } ] },
    coach: { name: 'Coaches', steps: [
      { id: 'sched', t: 'Add your schedule', d: 'Paste the whole season at once, one game per line.', go: ['Open Film', STORE + 'film.html'], walk: 1 },
      { id: 'look', t: 'Set your team look', d: 'A Main color, a Second color and your logo.', go: ['Open Team look', STORE + 'coach.html#look'] },
      { id: 'film', t: 'Check and post film', d: 'Open the game that says it\'s your turn.', go: ['Open Film', STORE + 'film.html'], walk: 1 },
      { id: 'msgs', t: 'Answer your players', d: 'Their questions land in the Film Booth.', go: ['Open the Film Booth', ROOM + 'coach.html#inbox'], walk: 1 } ] },
    scout: { name: 'Scouts', steps: [
      { id: 'find', t: 'Find a player', d: 'Pick a position or a team, or type a name.', go: ['Open the Scout desk', STORE + 'scout.html'], walk: 1 },
      { id: 'watch', t: 'Watch their plays', d: 'Open a player. The spotlight shows you who they are.', kb: 'seeall', btn: 'What you can watch' },
      { id: 'msg', t: 'Message a parent', d: 'Your note goes to the parent, never to the player.', go: ['Open Messages', STORE + 'scout.html#messages'] } ] },
    league: { name: 'League directors', steps: [
      { id: 'see', t: 'See your league', d: 'Every team, in one place.', go: ['Open the dashboard', STORE + 'league.html'], walk: 1 },
      { id: 'teams', t: 'Add your teams', d: 'Tell us your clubs and divisions.', kb: 'leagueadd', btn: 'How it works' },
      { id: 'list', t: 'Download a list', d: 'Purchases, ready for your board meeting.', kb: 'leaguecsv', btn: 'Show me how' } ] },
    crew: { name: 'Camera crew', steps: [
      { id: 'next', t: 'Check your next game', d: 'When to be there, and which field.', go: ['Open My games', STORE + 'crew.html'], walk: 1 },
      { id: 'cam', t: 'Set up the camera', d: 'Tripod on the 50, as high as you can.', kb: 'crewcam', btn: 'How to set up' },
      { id: 'send', t: 'Send in your film', d: 'Paste the link and press Send it in.', go: ['Open My games', STORE + 'crew.html'] } ] },
    staff: { name: 'GameFilmNow staff', steps: [
      { id: 'req', t: 'Answer requests', d: 'Late ones are on top.', go: ['Open Requests', STORE + 'staff.html#cases'] },
      { id: 'setup', t: 'Set up a team', d: 'Check the coach\'s answers, save, send the links.', go: ['Open Team setup', STORE + 'team-setup.html'], walk: 1 },
      { id: 'film', t: 'Move the film along', d: 'Every game, and whose turn it is.', go: ['Open Film', STORE + 'film.html'], walk: 1 } ] }
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function write(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }

  /* ---------- where they are, and who they are ---------- */
  var ME = (document.currentScript && document.currentScript.src || '').replace(/assets\/quickguide\.js.*$/, '');
  var SIDE = /^(localhost|127\.)/.test(location.hostname) && location.pathname.match(/^(.*\/)(app|team|start)\/[^\/]*$/) || null; // the sites side by side in one folder on this computer
  function site() { return SIDE && !/\/sites\/$/.test(SIDE[1]) ? SIDE[2] : window.GFNSite || 'app'; }
  function isRoom() { return document.documentElement.classList.contains('fr-shell'); }
  function kid() {
    if (!isRoom()) return false;
    try { if (typeof FRShell !== 'undefined' && FRShell.mode) return FRShell.mode() === 'kid'; } catch (e) {}
    var m = localStorage.getItem('gfn_fr_mode'); return m !== 'parent' && m !== 'coach';
  }
  function staffIn() { try { var s = JSON.parse(localStorage.getItem('gfn_staff') || 'null'); return !!(s && s.user); } catch (e) { return false; } }
  function user() { return window.GFNAcct && GFNAcct.user ? GFNAcct.user() : null; }
  function role() {
    if (kid()) return 'player';
    var u = user(), r = u && u.role;
    if (r === 'admin' || (staffIn() && (!u || r === 'fan'))) return 'staff';
    if (!u) return 'fan';
    if (isRoom()) return r === 'coach' || r === 'league' ? 'coach' : 'parent';
    if (r === 'player' || (u.players || []).length) return 'parent';
    return GUIDES[r] ? r : 'fan';
  }
  function route(h) {
    if (site() === 'app' && ME && h.indexOf(STORE) === 0) return ME + h.slice(STORE.length);
    if (site() === 'team' && ME && h.indexOf(ROOM) === 0) return ME + h.slice(ROOM.length);
    var out = window.GFNLinks && GFNLinks.route(h) || h;
    if (SIDE && out === h) out = h.replace(STORE, SIDE[1] + 'app/').replace(ROOM, SIDE[1] + 'team/');
    return out;
  }
  function file(u) { try { return new URL(u, location.href).pathname.split('/').pop().replace(/\.html$/, '') || 'index'; } catch (e) { return ''; } }
  function here(raw) { return (raw.indexOf(ROOM) === 0) === (site() === 'team') && file(raw) === file(location.href); }
  function withWalk(u) { var h = u.indexOf('#'), base = h < 0 ? u : u.slice(0, h); return base + (base.indexOf('?') < 0 ? '?' : '&') + 'walk=1' + (h < 0 ? '' : u.slice(h)); }

  /* ---------- what's done ---------- */
  /* a few steps tick themselves from the account: they already follow a team, or already own a game */
  function auto(r, id) {
    var u = user(); if (!u || (r !== 'fan' && r !== 'parent')) return false;
    var own = (u.owned || []).length > 0;
    return id === 'find' ? own || (u.follows || []).length > 0 : id === 'buy' ? own : false;
  }
  function stateOf(r, id) { var v = (read()[r] || {})[id]; return v === 'done' || v === 'skip' || v === 'open' ? v : auto(r, id) ? 'done' : ''; }
  function mark(r, id, v) { var o = read(); o[r] = o[r] || {}; if (v) o[r][id] = v; else delete o[r][id]; write(o); }
  /* a family whose player only has the Highlight Builder (their team isn't on GameFilmNow): there is no parent page for them, so their last step is the Top 20 */
  var TAPE = { id: 'top20', t: 'Build the Top 20', d: 'Your player picks their 20 best plays, in order.', go: ['Open the Top 20', ROOM + 'highlights.html'], walk: 1 };
  function tapeOnly() { var u = user(), P = u && u.players || []; return P.length > 0 && P.every(function (p) { return p.kind === 'builder'; }); }
  function stepsOf(r) { var S = GUIDES[r].steps; return r === 'parent' && tapeOnly() ? S.slice(0, -1).concat([TAPE]) : S; }
  function tally(r) { var S = stepsOf(r), n = 0; S.forEach(function (s) { var v = stateOf(r, s.id); if (v === 'done' || v === 'skip') n++; }); return { n: n, of: S.length }; }

  function css() {
    if (document.getElementById('qgCss')) return; var s = document.createElement('style'); s.id = 'qgCss';
    var A = 'var(--acc,var(--yellow,#ffd200))';
    s.textContent = '.qg,.qg *{box-sizing:border-box}.qg{background:var(--surface,#141418);border:1px solid var(--line,#2a2b33);border-radius:14px;padding:1rem 1.1rem 1.1rem;color:var(--ink,#fff);font:400 16px/1.5 var(--font,Inter,system-ui,-apple-system,sans-serif);text-align:left;max-width:100%}' +
      '.qg-top{display:flex;align-items:baseline;justify-content:space-between;gap:.8rem}.qg-h{margin:0;font:400 1.3rem/1.15 var(--display,Anton,"Arial Narrow",Impact,sans-serif);text-transform:uppercase;letter-spacing:.02em;color:inherit}.qg-n{font-size:.9rem;font-weight:700;color:var(--muted,#a3a9b5);white-space:nowrap}' +
      '.qg-bar{height:10px;border-radius:99px;background:var(--line,#2a2b33);overflow:hidden;margin:.6rem 0 .5rem}.qg-bar i{display:block;height:100%;width:0;border-radius:99px;background:' + A + ';transition:width .35s ease}' +
      '.qg-list{list-style:none;margin:0;padding:0}.qg-s{border-top:1px solid var(--line,#2a2b33)}.qg-s:first-child{border-top:0}' +
      '.qg-row{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:.75rem;width:100%;min-height:52px;padding:.5rem 0}.qg-row:focus-visible{outline:2px solid ' + A + ';outline-offset:2px;border-radius:8px}' +
      '.qg-dot{flex:none;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:.9rem;border:2px solid var(--line,#3a3b45);color:var(--muted,#a3a9b5)}.qg-s.now .qg-dot{border-color:' + A + ';color:' + A + '}.qg-s.done .qg-dot{background:' + A + ';border-color:' + A + ';color:#0a0a0c}' +
      '.qg-t{flex:1;min-width:0;font-weight:700;font-size:1rem;line-height:1.3}.qg-s.done .qg-t,.qg-s.skip .qg-t{color:var(--muted,#a3a9b5)}.qg-st{flex:none;font-size:.82rem;font-weight:700;color:var(--muted,#a3a9b5)}' +
      '.qg-more{padding:0 0 .9rem 2.6rem}.qg-more p{margin:0 0 .7rem;font-size:1rem;line-height:1.5;color:var(--ink,#fff);opacity:.86}' +
      '.qg-acts{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}.qg-go,.qg-x{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:.5rem 1.05rem;border-radius:11px;font-weight:800;font-size:.97rem;line-height:1.2;text-align:center}' +
      '.qg-go{background:' + A + ';color:#0a0a0c}.qg-go:hover{filter:brightness(1.08)}.qg-x{border:1px solid var(--line,#3a3b45);color:var(--ink,#fff);font-weight:700}.qg-x:hover{border-color:' + A + '}.qg-go:focus-visible,.qg-x:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
      '.qg-end{margin:.3rem 0 0;padding-top:.8rem;border-top:1px solid var(--line,#2a2b33);display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;justify-content:space-between;font-size:1rem}.qg-end b{font-weight:700}' +
      '@media(max-width:420px){.qg{padding:.9rem .9rem 1rem}.qg-more{padding-left:0}}@media(prefers-reduced-motion:reduce){.qg-bar i{transition:none}}';
    document.head.appendChild(s);
  }

  function draw(el) {
    var r = el.getAttribute('data-role'); if (!GUIDES[r]) r = role();
    var S = stepsOf(r), T = tally(r), open = el._qgOpen, now = null;
    S.forEach(function (s) { var v = stateOf(r, s.id); if (!now && v !== 'done' && v !== 'skip') now = s.id; });
    if (open === undefined) open = now;
    el.innerHTML = '<section class="qg" aria-label="Quick guide"><div class="qg-top"><h3 class="qg-h">Quick guide</h3><span class="qg-n">' + (T.n >= T.of ? 'All done' : T.n + ' of ' + T.of + ' done') + '</span></div>' +
      '<div class="qg-bar" role="progressbar" aria-label="Quick guide" aria-valuemin="0" aria-valuemax="' + T.of + '" aria-valuenow="' + T.n + '"><i style="width:' + Math.round(T.n / T.of * 100) + '%"></i></div>' +
      '<ol class="qg-list">' + S.map(function (s, i) {
        var v = stateOf(r, s.id), on = open === s.id, done = v === 'done', skip = v === 'skip';
        var href = s.go ? route(s.go[1]) : '#', label = s.go ? s.go[0] : s.btn;
        if (s.go && s.walk && !done && !here(s.go[1])) href = withWalk(href);
        return '<li class="qg-s' + (done ? ' done' : skip ? ' skip' : '') + (now === s.id ? ' now' : '') + '">' +
          '<button type="button" class="qg-row" data-open="' + s.id + '" aria-expanded="' + on + '"><span class="qg-dot" aria-hidden="true">' + (done ? '✓' : i + 1) + '</span><span class="qg-t">' + esc(s.t) + '</span>' +
          (done || skip ? '<span class="qg-st">' + (done ? 'Done' : 'Skipped') + '</span>' : '') + '</button>' +
          (on ? '<div class="qg-more"><p>' + esc(s.d) + '</p><div class="qg-acts"><a class="qg-go" href="' + esc(href) + '" data-go="' + s.id + '">' + esc(label) + '</a>' +
            (done || skip ? '<button type="button" class="qg-x" data-undo="' + s.id + '">' + (done ? 'Not done yet' : 'Bring it back') + '</button>' : '<button type="button" class="qg-x" data-skip="' + s.id + '">Skip</button>') + '</div></div>' : '') + '</li>';
      }).join('') + '</ol>' +
      (T.n >= T.of ? '<div class="qg-end"><b>' + (r === 'player' ? 'Nice work. That\'s the basics.' : 'That\'s the basics. The help bubble has the rest.') + '</b><button type="button" class="qg-x" data-again>Start over</button></div>' : '') + '</section>';
    function step(id) { return S.filter(function (s) { return s.id === id; })[0]; }
    function next(after) { var i = S.indexOf(step(after)), k, v; for (k = 1; k <= S.length; k++) { var s = S[(i + k) % S.length]; v = stateOf(r, s.id); if (v !== 'done' && v !== 'skip') return s.id; } return null; }
    el.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { el._qgOpen = open === b.dataset.open ? null : b.dataset.open; draw(el); var n = el.querySelector('[data-open="' + b.dataset.open + '"]'); if (n) n.focus({ preventScroll: true }); }; });
    el.querySelectorAll('[data-skip]').forEach(function (b) { b.onclick = function () { mark(r, b.dataset.skip, 'skip'); el._qgOpen = next(b.dataset.skip); draw(el); }; });
    el.querySelectorAll('[data-undo]').forEach(function (b) { b.onclick = function () { mark(r, b.dataset.undo, auto(r, b.dataset.undo) ? 'open' : ''); el._qgOpen = b.dataset.undo; draw(el); }; });
    var again = el.querySelector('[data-again]'); if (again) again.onclick = function () { var o = read(); o[r] = {}; S.forEach(function (s) { if (auto(r, s.id)) o[r][s.id] = 'open'; }); write(o); el._qgOpen = undefined; draw(el); };
    el.querySelectorAll('[data-go]').forEach(function (a) { a.onclick = function (e) {
      var s = step(a.dataset.go), was = stateOf(r, s.id); mark(r, s.id, 'done');
      if (s.kb) { e.preventDefault(); if (window.GFNHelp && GFNHelp.show) GFNHelp.show(s.kb); else if (r !== 'player') location.href = route(STORE + 'help.html#q-' + s.kb); el._qgOpen = s.id; draw(el); return; }
      if (here(s.go[1])) { // already on that page: point at it right here
        e.preventDefault(); var h = s.go[1].split('#')[1]; el._qgOpen = next(s.id); draw(el);
        if (h) { var l = document.querySelector('a[href="#' + h + '"]'); if (l) l.click(); else location.hash = h; var t = document.getElementById('sec-' + h) || document.getElementById(h); if (t) t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        else if (s.walk && was !== 'done' && window.GFNTips && GFNTips.has()) GFNTips.replay();
      }
    }; });
  }
  function fill(box) { css(); (box || document).querySelectorAll('[data-quick-guide]').forEach(draw); }

  window.GFNQuick = { fill: fill, role: role, has: function (r) { return !!GUIDES[r]; }, guides: GUIDES, steps: function (r) { return stepsOf(GUIDES[r] ? r : role()); }, progress: function (r) { return tally(GUIDES[r] ? r : role()); },
    roles: function () { return Object.keys(GUIDES).filter(function (k) { return k !== 'staff' || role() === 'staff'; }).map(function (k) { return [k, GUIDES[k].name]; }); },
    mark: function (r, id, v) { mark(r, id, v); fill(); }, reset: function () { write({}); fill(); } };
  window.GFNQuickGuide = window.GFNQuick;   // the Film Room profile calls it by this name
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { fill(); }); else fill();
})();
