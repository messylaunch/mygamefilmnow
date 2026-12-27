/* ============================================================
   GameFilmNow Intros — the control dock

   Pick tonight's two teams → their rosters, lineups and approved intro
   cards come from the website → tap a team to drop its roster down →
   tap a player to put them on screen, or play a whole lineup.
   Nothing is typed in here on game day: rosters, lineups and cards are
   set on the website ahead of time (intros.html and each player's profile).
   ============================================================ */
(function () {
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function (id) { return document.getElementById(id); }, I = GFNIntro, body = $('body');
  var read = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, write = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var q = new URLSearchParams(location.search), inObs = !!window.obsstudio || /\bOBS\//.test(navigator.userAgent), framed = parent !== window;
  var D = Object.assign({ sample: false, home: '', away: '', look: 'full', speed: 1.25, hold: false, sfx: true, bump: true, mini: false, open: {}, grp: {}, ws: {} }, read('gfn_intros_dock', {}));
  if (q.get('sample')) { D.sample = true; if (!D.home && !D.away) { D.home = 'eagles12u'; D.away = 'storm12u'; D.open = { eagles12u: true }; } }
  var PK = {}, RES = {}, TEAMS = null, OV = { at: 0, state: { on: false }, ready: {}, loaded: [] }, assumed = null, played = {}, bus = GFNBus('dock'), lastLoad = 0, err = '';
  function save() { write('gfn_intros_dock', D); }
  function toast(t, ms) { var el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('on'); }, ms || 2600); }
  function staff() { var s = read('gfn_staff', null); return s && s.token ? s.user || {} : null; }
  function sample() { return D.sample || I.demo(); }
  function ids() { return [D.home, D.away].filter(Boolean); }
  function logo(t) { var tn = GFNStage.tone(t); return '<span class="lg">' + (t.logo ? '<img alt="" src="' + E(t.logoUrl || t.logo) + '">' : '<i style="background:linear-gradient(135deg,' + tn.c1 + ',' + tn.c2 + ')">' + E(String(GFNStage.parts(t).nick || t.name || '?').slice(0, 2).toUpperCase()) + '</i>') + '</span>'; }
  function label(t) { return [t.name, t.squad].filter(Boolean).join(' '); }

  /* ---------- the overlay: is it there, and does it have tonight's teams? ---------- */
  function connected() { return Date.now() - OV.at < 5000; }
  function sendLoad() { if (!ids().length) return; lastLoad = Date.now(); bus.send('load', { teams: ids().map(function (id) { return PK[id]; }).filter(Boolean), settings: { look: D.look, speed: D.speed } }); }
  bus.on(function (m) {
    if (m.role !== 'overlay') return; var d = m.data || {}, was = connected(), before = JSON.stringify(OV.state);
    OV = { at: Date.now(), state: d.state || { on: false }, ready: d.ready || {}, loaded: d.loaded || [], obs: d.obs }; assumed = null;
    var want = ids().filter(function (id) { return PK[id]; });
    if (want.length && (m.type === 'hello' || want.some(function (id) { return OV.loaded.indexOf(id) < 0; })) && Date.now() - lastLoad > 2500) sendLoad();
    if (OV.state.on && OV.state.slug) played[OV.state.slug] = 1;
    if (!was || before !== JSON.stringify(OV.state)) drawAir();
    drawStatus();
  });
  setInterval(function () { drawStatus(); if (!connected()) bus.send('ping'); }, 1500);
  function air() { return connected() ? OV.state : assumed || { on: false }; }
  /* through OBS WebSocket the dock can't hear the overlay, so it can't tell if the overlay was reloaded: hand it the teams again now and then */
  function cmd(type, data) { if (!connected() && bus.obs.state() === 'on' && Date.now() - lastLoad > 20000) sendLoad(); bus.send(type, data); if (!connected()) { assumed = type === 'clear' ? null : (type === 'card' || type === 'run' || type === 'bumper') ? Object.assign({ on: true, assumed: true }, data) : assumed; drawAir(); } }

  function drawStatus() {
    var ok = connected(), ws = bus.obs.state() === 'on', dot = $('dot'); dot.className = 'dot ' + (ok ? 'ok' : ws ? 'warn' : '');
    dot.title = ok ? 'The overlay is connected' : ws ? 'Sending through OBS WebSocket' : 'The overlay isn\'t connected';
    var box = $('ovBox'); if (!box) return;
    var r = OV.ready || {}, want = ids().filter(function (id) { return PK[id]; });
    if (ok) { var all = want.every(function (id) { return OV.loaded.indexOf(id) >= 0; });
      box.className = 'note'; box.innerHTML = '<b style="color:var(--g)">● Overlay connected.</b> ' + (!want.length ? '' : !all ? 'Sending the teams…' : r.total && r.done < r.total ? 'Getting pictures and clips ready: ' + r.done + ' of ' + r.total + '…' : 'Everything is loaded' + (r.bad ? ' (' + r.bad + ' file' + (r.bad > 1 ? 's' : '') + ' didn\'t load)' : '') + '.'); }
    else if (ws) { box.className = 'note'; box.innerHTML = '<b style="color:var(--am)">● Sending through OBS WebSocket.</b> The overlay can\'t answer back this way, so this dock can\'t show what\'s on screen.'; }
    else { box.className = 'warnbox'; box.innerHTML = '<b>The overlay isn\'t connected yet.</b>' + (framed ? '' : ' In OBS, add a <b>Browser</b> source to your scene with this address, 1920 wide and 1080 high:' +
      '<div class="url"><input readonly id="ovUrl" value="' + E(new URL('overlay.html', location.href).href) + '"><button class="b" data-copy="ovUrl">Copy</button></div>' +
      (inObs ? '' : '<button class="b" id="popPrev">Open a preview window</button>')); }
  }

  function drawAir() {
    var a = air(), box = $('air'); document.querySelectorAll('.pl.on').forEach(function (x) { x.classList.remove('on'); });
    if (!a.on) { box.hidden = true; markPlayed(); return; }
    var p = PK[a.team] || {}, who = a.kind === 'card' || (a.assumed && a.slug) ? (p.roster || []).filter(function (r) { return r.slug === a.slug; })[0] : null, seq = (a.n || 0) > 1 || (a.assumed && a.slugs);
    var title = who ? (who.num !== '' && who.num != null ? '#' + who.num + ' ' : '') + who.name : a.kind === 'bumper' || a.assumed ? label(p) || 'On screen' : a.name || 'On screen';
    var sub = a.assumed ? 'Sent to OBS' : [a.label, a.kind === 'card' && a.n > 1 ? (a.i + 1) + ' of ' + a.n : '', a.hold ? 'staying up' : '', a.paused ? 'paused' : ''].filter(Boolean).join(' · ');
    box.hidden = false; box.innerHTML = '<span class="live">ON AIR</span><div class="what"><b>' + E(title) + '</b>' + (sub ? '<small>' + E(sub) + '</small>' : '') + '</div>' +
      '<button class="b" id="aPause" title="' + (a.paused ? 'Keep going' : 'Pause') + '">' + (a.paused ? '▶' : '❚❚') + '</button>' + (seq ? '<button class="b" id="aNext" title="Next player">⏭</button>' : '');
    $('aPause').onclick = function () { cmd(a.paused ? 'resume' : 'pause'); if (a.assumed) { a.paused = !a.paused; drawAir(); } };
    if ($('aNext')) $('aNext').onclick = function () { cmd('next'); };
    if (a.slug) { var row = document.querySelector('.pl[data-slug="' + CSS.escape(a.slug) + '"][data-team="' + CSS.escape(a.team || '') + '"]'); if (row) row.classList.add('on'); }
    markPlayed();
  }
  function markPlayed() { document.querySelectorAll('.pl').forEach(function (x) { x.classList.toggle('was', !!played[x.dataset.slug] && !x.classList.contains('on')); }); }

  /* ---------- 1. pick tonight's game ---------- */
  function drawPick() {
    $('match').textContent = ''; var s = sample(), me = staff(), need = !s && !me && !I.token();
    var side = function (k, name) { var t = (TEAMS || []).filter(function (x) { return x.id === D[k]; })[0];
      return '<div class="fld" data-side="' + k + '"><label>' + name + '</label>' + (t ? '<div class="pick">' + logo(t) + '<b>' + E(t.name) + ' <small>' + E(t.squad || '') + '</small></b><button class="ic" data-x="' + k + '" aria-label="Pick a different team">✕</button></div>'
        : '<input type="search" placeholder="Type a team name" autocomplete="off" data-find="' + k + '"><div class="res" hidden></div>') + '</div>'; };
    body.innerHTML = (inObs || framed ? '' : '<div class="warnbox"><b>This is the control dock.</b> It\'s made to sit inside OBS. <a href="index.html">See how to add it</a>, or just try it here.</div>') +
      '<div class="card"><h2>Tonight\'s game</h2><p class="note">Pick the two teams. Their rosters, lineups and intro cards come from the website.</p>' +
      (TEAMS === null ? '<p class="note" style="margin-top:10px">Getting the teams…</p>' : !TEAMS.length ? '<p class="note" style="margin-top:10px"><b>No teams are set up yet.</b> ' + (need ? 'Sign in below, or try the sample teams.' : 'Add a team in the Staff Desk, or try the sample teams.') + '</p>'
        : side('home', 'Home team') + '<div class="vs">VS</div>' + side('away', 'Away team') +
          '<button class="b pri big" id="pull" style="margin-top:12px" ' + (D.home || D.away ? '' : 'disabled') + '>Pull the rosters</button>') +
      (err ? '<p class="err">' + E(err) + '</p>' : '') + '</div>' +
      (I.demo() ? '<p class="note">You\'re in the demo, so these are the sample teams.</p>'
        : '<div class="card"><h3>' + (s ? 'Sample teams' : me ? 'Signed in' : 'Your teams') + '</h3>' +
          (s ? '<p class="note">These are made-up teams for trying things out.</p><button class="b" id="useLive" style="margin-top:8px">Use my real teams</button>'
            : me ? '<p class="note"><b>' + E(me.name || me.email || 'Staff') + '</b>' + (me.roleLabel ? ' · ' + E(me.roleLabel) : '') + '</p><div class="row" style="margin-top:8px"><button class="b" id="useSample">Try the sample teams</button><button class="b ghost" id="signOut">Sign out</button></div>'
            : '<p class="note">Sign in with your GameFilmNow staff or camera-crew login to pull real rosters.</p><form class="sign" id="signIn"><input type="email" name="email" placeholder="Email" autocomplete="username" required><input type="password" name="password" placeholder="Password" autocomplete="current-password" required><p class="err" id="signErr" hidden></p>' +
              '<div class="row" style="margin-top:8px"><button class="b pri">Sign in</button><button type="button" class="b" id="useSample">Try the sample teams</button></div></form>') + '</div>');
    wirePick();
  }
  function wirePick() {
    body.querySelectorAll('[data-find]').forEach(function (inp) {
      var k = inp.dataset.find, res = inp.nextElementSibling, hi = 0, list = [];
      var show = function () { var v = inp.value.trim().toLowerCase(), other = k === 'home' ? D.away : D.home;
        list = (TEAMS || []).filter(function (t) { return t.id !== other && (!v || (label(t) + ' ' + (t.city || '')).toLowerCase().indexOf(v) >= 0); }).slice(0, 30); hi = 0;
        res.hidden = false; res.innerHTML = list.length ? list.map(function (t, i) { return '<button type="button" data-i="' + i + '"' + (i ? '' : ' class="hi"') + '>' + logo(t) + '<span><b>' + E(label(t)) + '</b><small>' + E(t.city || '') + '</small></span></button>'; }).join('') : '<p>No team by that name.</p>';
        res.querySelectorAll('button').forEach(function (b) { b.onmousedown = function (e) { e.preventDefault(); pick(list[+b.dataset.i]); }; }); };
      var pick = function (t) { if (!t) return; D[k] = t.id; err = ''; save(); drawPick(); var nx = body.querySelector('[data-find]'); if (nx) nx.focus(); };
      inp.onfocus = inp.oninput = show; inp.onblur = function () { setTimeout(function () { res.hidden = true; }, 120); };
      inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); pick(list[hi]); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(0, Math.min(list.length - 1, hi + (e.key === 'ArrowDown' ? 1 : -1))); res.querySelectorAll('button').forEach(function (b, i) { b.classList.toggle('hi', i === hi); if (i === hi) b.scrollIntoView({ block: 'nearest' }); }); } };
    });
    body.querySelectorAll('[data-x]').forEach(function (b) { b.onclick = function () { D[b.dataset.x] = ''; save(); drawPick(); }; });
    if ($('pull')) $('pull').onclick = pull;
    if ($('useSample')) $('useSample').onclick = function () { pullSeq++; D.sample = true; D.home = 'eagles12u'; D.away = 'storm12u'; save(); loadTeams(); };
    if ($('useLive')) $('useLive').onclick = function () { pullSeq++; D.sample = false; D.home = D.away = ''; save(); loadTeams(); };
    if ($('signOut')) $('signOut').onclick = function () { localStorage.removeItem('gfn_staff'); D.home = D.away = ''; save(); loadTeams(); };
    if ($('signIn')) $('signIn').onsubmit = function (e) { e.preventDefault(); var f = e.target, btn = f.querySelector('button'), se = $('signErr'); btn.disabled = true; se.hidden = true;
      fetch((window.GFNApi ? GFNApi.base : '/api') + '/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'login', email: f.email.value.trim(), password: f.password.value }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'That didn\'t work.'); return j; }); })
        .then(function (j) { write('gfn_staff', { token: j.token, user: j.user }); loadTeams(); }, function (x) { btn.disabled = false; se.hidden = false; se.textContent = x.message || 'Couldn\'t sign in. Check your connection.'; }); };
  }
  /* only the newest answer counts: a slow answer for the real teams must not land on top of the sample teams picked meanwhile */
  var teamSeq = 0, pullSeq = 0;
  function loadTeams() { var n = ++teamSeq; TEAMS = null; drawPick(); I.teams({ sample: sample() }).then(function (l) { return Promise.all(l.map(function (t) { return I.resolve(t.logo).then(function (u) { t.logoUrl = u; }, function () {}); })).then(function () { return l; }); }, function () { return []; }).then(function (l) { if (n !== teamSeq) return; TEAMS = l.sort(function (a, b) { return label(a).localeCompare(label(b)); }); if (ids().some(function (id) { return !TEAMS.some(function (t) { return t.id === id; }); })) { D.home = D.away = ''; save(); } drawPick(); }); }

  /* ---------- 2. pull the rosters, lineups and cards ---------- */
  function pull(quiet) {
    var want = ids(); if (!want.length) return; var n = ++pullSeq, btn = $('pull'); if (btn) { btn.disabled = true; btn.textContent = 'Pulling the rosters…'; }
    return I.load(want, { sample: sample() }).then(function (list) {
      if (n !== pullSeq) return;
      if (!list.length) throw new Error('Those teams don\'t have a roster on the website yet.');
      PK = {}; list.forEach(function (p) { PK[p.id] = p; }); write('gfn_intros_pk', { at: Date.now(), ids: want, sample: sample(), teams: list });
      /* a new game starts from the home team's saved show settings (the website holds them); the operator can still change them here */
      var game = want.join('|'), hs = (list[0] || {}).show; if (hs && D.game !== game) { D.game = game; if (hs.look) D.look = hs.look; if (hs.speed) D.speed = +hs.speed; D.bump = hs.intro !== false || hs.outro !== false; D.sfx = hs.sfx !== false; save(); }
      return Promise.all(list.map(I.resolvePkg)).then(function (r) { RES = {}; r.forEach(function (p) { RES[p.id] = p; }); err = ''; if (!D.open || !Object.keys(D.open).length) D.open = {}; drawGame(); sendLoad(); if (quiet === true) toast('Rosters are up to date.'); });
    }).catch(function (x) { if (n !== pullSeq) return; if (!x.status) console.error(x); err = x.status === 401 ? 'Sign in to pull these rosters.' : x.message || 'Couldn\'t get the rosters.'; if (x.status === 401) localStorage.removeItem('gfn_staff'); if (Object.keys(PK).length) toast(err, 4000); else if (TEAMS) drawPick(); else loadTeams(); });
  }

  /* ---------- 3. the game: two teams, each folds open to its lineups and roster ---------- */
  function drawGame() {
    var list = ids().map(function (id) { return RES[id]; }).filter(Boolean);
    $('match').textContent = list.map(function (p) { return GFNStage.parts(p).nick || p.name; }).join(' vs ');
    body.innerHTML = '<div id="ovBox" class="note"></div><div class="teams">' + list.map(teamHtml).join('') + '</div>' +
      '<div class="set"><div class="ln"><span>Look</span><div class="seg" data-seg="look">' + [['full', 'Full screen'], ['side', 'Side card'], ['bar', 'Bottom bar']].map(function (x) { return '<button data-v="' + x[0] + '"' + (D.look === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="ln"><span>Speed</span><div class="seg" data-seg="speed">' + [1, 1.25, 1.5].map(function (v) { return '<button data-v="' + v + '"' + (+D.speed === v ? ' class="on"' : '') + '>' + v + '×</button>'; }).join('') + '</div></div>' +
      '<div class="ln"><label class="tg"><input type="checkbox" data-tg="bump"' + (D.bump ? ' checked' : '') + '>Team card first and last</label><label class="tg"><input type="checkbox" data-tg="sfx"' + (D.sfx ? ' checked' : '') + '>Sound effects</label><label class="tg"><input type="checkbox" data-tg="hold"' + (D.hold ? ' checked' : '') + '>Keep a player up until I clear</label></div></div>' +
      '<details class="adv" id="adv"><summary>OBS connection (only if the overlay won\'t connect)</summary><p class="note">In OBS: <b>Tools → WebSocket Server Settings</b>, tick <b>Enable WebSocket server</b>, then <b>Show Connect Info</b> for the password.</p>' +
        '<div class="row" style="margin-top:7px"><input id="wsPort" size="5" value="' + E(D.ws.port || 4455) + '" aria-label="Port"><input id="wsPw" type="password" placeholder="Server password" value="' + E(D.ws.password || '') + '" style="flex:1" aria-label="Password"><button class="b" id="wsGo">Connect</button></div>' +
        '<p class="note" id="wsNote" style="margin-top:7px"></p><button class="b" id="wsAdd" style="margin-top:7px" hidden>Add the overlay to the scene I\'m on</button></details>' +
      '<div class="foot"><button id="fChange">Change teams</button><button id="fRefresh">Get the newest rosters</button>' + (inObs || framed ? '' : '<button id="fPrev">Preview window</button>') + '<a href="index.html" target="_blank" rel="noopener">Help</a></div>';
    wireGame(); drawStatus(); drawAir();
  }
  function teamHtml(p) {
    var G = I.groups(p), gid = (G.filter(function (g) { return g.id === D.grp[p.id]; })[0] || G[0]).id, g = G.filter(function (x) { return x.id === gid; })[0], tn = GFNStage.tone(p);
    var rows = I.items(p, g.slugs), ready = (p.roster || []).filter(function (r) { return r.intro && !I.empty(r.intro); }).length;
    return '<section class="tm' + (D.open[p.id] ? ' open' : '') + '" data-team="' + E(p.id) + '" style="--t:' + tn.hi + ';--tk:' + tn.ink + '">' +
      '<button class="bar" aria-expanded="' + (D.open[p.id] ? 'true' : 'false') + '">' + logo(p) + '<span class="nm"><b>' + E(label(p)) + '</b><small>' + (p.roster || []).length + ' players · ' + ready + ' with an intro card</small></span><i class="ch"></i></button>' +
      '<div class="in"><div class="chips">' + G.map(function (x) { return '<button class="chip' + (x.id === gid ? ' on' : '') + '" data-grp="' + E(x.id) + '">' + E(x.name) + ' <small>' + x.slugs.length + '</small></button>'; }).join('') + '</div>' +
      '<div class="go"><button class="b big" data-run="' + E(gid) + '"' + (rows.length ? '' : ' disabled') + '>▶ Play ' + E(g.name.toLowerCase() === 'whole team' ? 'the whole team' : g.name.toLowerCase()) + ' (' + rows.length + ')</button><button class="b" data-bump="in" title="Show just the team card: logo and moving background">Team card</button></div>' +
      '<div class="pls">' + (rows.length ? rows.map(function (it) { var r = it.player, x = it.intro || {};
        return '<button class="pl" data-team="' + E(p.id) + '" data-slug="' + E(r.slug) + '" title="Put ' + E(r.name) + ' on screen"><span class="n">' + E(r.num === '' || r.num == null ? '–' : r.num) + '</span><span class="av">' + (x.photo ? '<img alt="" loading="lazy" src="' + E(x.photo) + '">' : E(r.pos || '')) + '</span>' +
          '<span class="nm">' + E(r.name) + '<small>' + E(r.pos || '') + '</small></span><span class="has">' + (x.video ? '<i class="v">clip</i>' : x.photo ? '<i>pic</i>' : '') + (x.audio ? '<i>voice</i>' : '') + (!x.video && !x.photo && !x.audio ? '<i class="no">name only</i>' : '') + '</span></button>'; }).join('')
        : '<div class="empty">Nobody is in this lineup yet. Set it on the website: Coach tools → Game-day intros.</div>') + '</div></div></section>';
  }
  function wireGame() {
    body.querySelectorAll('.tm').forEach(function (sec) {
      var id = sec.dataset.team, p = RES[id];
      sec.querySelector('.bar').onclick = function () { D.open[id] = !D.open[id]; save(); sec.classList.toggle('open', !!D.open[id]); this.setAttribute('aria-expanded', D.open[id] ? 'true' : 'false'); };
      sec.querySelectorAll('[data-grp]').forEach(function (b) { b.onclick = function () { D.grp[id] = b.dataset.grp; save(); var open = D.open[id]; sec.outerHTML = teamHtml(p); D.open[id] = open; wireGame(); drawAir(); }; });
      sec.querySelectorAll('[data-run]').forEach(function (b) { b.onclick = function () { var g = I.groups(p).filter(function (x) { return x.id === b.dataset.run; })[0]; if (!g || !g.slugs.length) return;
        cmd('run', { team: id, slugs: g.slugs, label: g.label, look: D.look, speed: D.speed, sfx: D.sfx, intro: D.bump, outro: D.bump }); }; });
      sec.querySelectorAll('[data-bump]').forEach(function (b) { b.onclick = function () { cmd('bumper', { team: id, kind: 'in', label: 'Game day', look: D.look, speed: D.speed, sfx: D.sfx }); }; });
      sec.querySelectorAll('.pl').forEach(function (b) { b.onclick = function () { var a = air();
        if (a.on && a.slug === b.dataset.slug && a.kind === 'card' && !(a.n > 1)) return cmd('clear');
        cmd('card', { team: id, slug: b.dataset.slug, look: D.look, speed: D.speed, sfx: D.sfx, hold: D.hold }); }; });
    });
    body.querySelectorAll('[data-seg]').forEach(function (seg) { seg.querySelectorAll('button').forEach(function (b) { b.onclick = function () { var k = seg.dataset.seg; D[k] = k === 'speed' ? +b.dataset.v : b.dataset.v; save(); seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); }; }); });
    body.querySelectorAll('[data-tg]').forEach(function (c) { c.onchange = function () { D[c.dataset.tg] = c.checked; save(); }; });
    $('fChange').onclick = function () { cmd('clear'); PK = {}; RES = {}; D.home = D.away = ''; D.open = {}; D.grp = {}; save(); localStorage.removeItem('gfn_intros_pk'); loadTeams(); };
    $('fRefresh').onclick = function () { pull(true); };
    if ($('fPrev')) $('fPrev').onclick = preview;
    var wsNote = $('wsNote'), wsGo = $('wsGo');
    var wsDraw = function (s, why) { wsNote.textContent = s === 'on' ? 'Connected to OBS. Players are sent this way too.' : s === 'connecting' ? 'Connecting…' : why || ''; $('wsAdd').hidden = s !== 'on'; wsGo.textContent = s === 'on' ? 'Disconnect' : 'Connect'; drawStatus(); };
    wsDraw(bus.obs.state());
    wsGo.onclick = function () { if (bus.obs.state() === 'on') { bus.obs.close(); D.ws.on = false; save(); return wsDraw('off'); }
      D.ws = { port: +$('wsPort').value || 4455, password: $('wsPw').value, on: true }; save(); wsDraw('connecting'); bus.obs.connect(D.ws).then(function () { wsDraw('on'); sendLoad(); }, function (x) { wsDraw('off', x.message); }); };
    $('wsAdd').onclick = function () { var b = this; b.disabled = true;
      Promise.all([bus.obs.call('GetCurrentProgramScene'), bus.obs.call('GetVideoSettings')]).then(function (r) { var sc = r[0].sceneName || r[0].currentProgramSceneName, v = r[1];
        return bus.obs.call('CreateInput', { sceneName: sc, inputName: 'GameFilmNow Intros', inputKind: 'browser_source', inputSettings: { url: new URL('overlay.html', location.href).href, width: v.baseWidth || 1920, height: v.baseHeight || 1080, reroute_audio: true, shutdown: false, restart_when_active: false }, sceneItemEnabled: true }).then(function () { return sc; }); })
        .then(function (sc) { toast('Added "GameFilmNow Intros" to ' + sc + '.', 4000); setTimeout(sendLoad, 1500); }, function (x) { toast(/exist/i.test(x.message) ? 'It\'s already in OBS. Look for "GameFilmNow Intros" in your sources.' : x.message, 5000); }).then(function () { b.disabled = false; }); };
  }
  function preview() { window.open('overlay.html?bg=1&quiet=1', 'gfnIntrosPreview', 'width=960,height=540'); setTimeout(sendLoad, 1200); }
  document.addEventListener('click', function (e) { var c = e.target.closest('[data-copy]'); if (c) { var inp = $(c.dataset.copy); inp.select(); try { (navigator.clipboard ? navigator.clipboard.writeText(inp.value) : Promise.reject()).catch(function () { document.execCommand('copy'); }); } catch (x) { document.execCommand('copy'); } c.textContent = 'Copied'; setTimeout(function () { c.textContent = 'Copy'; }, 1500); }
    if (e.target.id === 'popPrev') preview(); });

  $('clear').onclick = function () { cmd('clear'); };
  $('mini').onclick = function () { D.mini = !D.mini; save(); document.body.classList.toggle('mini', D.mini); };
  document.body.classList.toggle('mini', !!D.mini);
  addEventListener('keydown', function (e) { if (e.key === 'Escape') cmd('clear'); });

  /* ---------- start: straight back into the last game if there was one ---------- */
  var keep = read('gfn_intros_pk', null);
  if (D.ws.on) bus.obs.connect(D.ws).then(function () { drawStatus(); sendLoad(); }, function () {});
  if (keep && keep.teams && ids().length && keep.ids.join() === ids().join() && !!keep.sample === !!sample()) {
    keep.teams.forEach(function (p) { PK[p.id] = p; });
    Promise.all(keep.teams.map(I.resolvePkg)).then(function (r) { r.forEach(function (p) { RES[p.id] = p; }); drawGame(); sendLoad(); pull(); });
  } else if (q.get('sample') && ids().length) pull(); else loadTeams();
  drawStatus();
})();
