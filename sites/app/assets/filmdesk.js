/* ============================================================
   GameFilmNow — film desk (browser side): who's looking, loading and saving,
   the demo sandbox, and the pieces the film pages share.
   The rules are in filmflow.js. Pages: film.html, crew.html, team-setup.html,
   onboard.html, coach.html, account.html.
   ============================================================ */
window.GFNDesk = (function () {
  'use strict';
  const F = GFNFlow, KEY = 'gfn_film', VER = 5, demo = () => !!(window.GFNDemo && GFNDemo.on());
  const E = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RUN = 75e3; // demo: a pasted link is "cut" in about a minute

  /* ---------- demo sandbox ---------- */
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  function seed() {
    const now = Date.now(), H = F.HOUR, S = { kind: 'staff', name: 'GameFilmNow' }, st = { v: VER, teams: {}, games: [], howto: [], leagues: {}, crew: [
      { id: 'dre', name: 'Dre Wallace', email: 'crew@demo.gfn', phone: '(863) 555-0166', city: 'Lakeland' }, { id: 'tasha', name: 'Tasha King', email: 'tasha@demo.gfn', phone: '(863) 555-0171', city: 'Winter Haven' }, { id: 'luis', name: 'Luis Ortega', email: 'luis@demo.gfn', phone: '(863) 555-0184', city: 'Auburndale' }] };
    st.howto = [{ title: 'Set up the camera', text: 'Tripod on the 50, as high as you can get. Both teams and the ball stay in the picture. Never zoom in tighter than the box.', url: '' }, { title: 'Start the live stream', text: 'Set YouTube to Unlisted before you press start. Let it run through halftime.', url: '' }, { title: 'After the game', text: 'End the stream, copy the YouTube link, and paste it on your game here. That\'s it. We do the rest.', url: '' }];
    const FIELDS = [{ name: 'Bryant Stadium', address: '1125 N Florida Ave, Lakeland, FL', notes: 'Gate 2 for crew. Power is behind the home bleachers.' }, { name: 'Denison Stadium', address: '350 Ave M SE, Winter Haven, FL', notes: 'Press box is open. Ask for the key at the ticket table.' }];
    const mk = (id, extra) => { const g = (typeof GFN !== 'undefined' && GFN.teams[id]) || {}; const r = F.apply(st, { act: 'team_save', create: true, data: Object.assign({ name: g.name, squad: g.squad, city: g.city, league: g.league, c1: g.c1, c2: g.c2, places: FIELDS }, extra) }, S, now), t = st.teams[r.id]; if (t && r.id !== id) { delete st.teams[r.id]; t.id = id; st.teams[id] = t; } };
    const P = (name, job, email, can, phone) => ({ name, job, email, can, phone });
    mk('eagles12u', { plan: 'full', reviews: 'both', crew: ['dre', 'tasha'], people: [P('Mike Daniels', 'Head coach', 'coach@demo.gfn', ['upload', 'review', 'news'], '(863) 555-0190'), P('Dana Reyes', 'Team mom', 'dana@demo.gfn', ['news'], '(863) 555-0133')], access: { ends: day(24), extra: 60, after: 'off' }, note: 'Prefers texts. Always wants the full recording by Tuesday.' });
    mk('storm12u', { plan: 'cut', people: [P('Alex Brooks', 'Head coach', 'alex@demo.gfn', ['review', 'news'], '(863) 555-0151'), P('Sam Otero', 'Films the games', 'sam@demo.gfn', ['upload'], '(863) 555-0152')], access: { ends: day(24), extra: 30, after: 'off' } });
    mk('rams10u', { plan: 'self', people: [P('Terry Hill', 'Head coach', 'terry@demo.gfn', ['upload', 'review', 'news'], '(863) 555-0127')], access: { ends: day(24), extra: 0, after: 'off' } });
    /* the league these three play in, the way the league builder would have made it. The sample teams were here before the sample games */
    { const r = F.apply(st, { act: 'league_save', create: true, data: { name: 'Mid-Florida Youth League', city: 'Polk County, FL', starts: day(-70), ends: day(24), defaults: { plan: 'full', places: FIELDS },
        divs: [{ name: '10U' }, { name: '12U' }], clubs: ['Lakeland Lumberjacks', 'Winter Haven Storm', 'Auburndale Rams', 'TB Cardinals'].map(n => { const L = typeof GFX !== 'undefined' && GFX.logoFor(n) || {}; return { name: n, c1: L.c1, c2: L.c2 }; }) } }, S, now);
      Object.values(st.teams).forEach(t => { t.since = now - 80 * F.DAY; t.lg = r.id; t.div = t.squad; }); st.leagues[r.id].since = now - 80 * F.DAY; }
    const G = (id, team, opp, d, time, call, place, crew, more) => { F.apply(st, { act: 'game_new', team, opp, date: day(d), time, call, place, crew, event: 'Fall Season 2026' }, S, now + (d - .2) * F.DAY); const g = st.games[st.games.length - 1]; g.id = id; g.log.forEach(l => { l.at = now - 9 * F.DAY; }); Object.assign(g, more); return g; };
    const sent = (id, hrsAgo) => { const g = st.games.find(x => x.id === id), t = st.teams[g.team], at = now - hrsAgo * H; F.apply(st, { act: 'film_link', game: id, link: 'https://youtu.be/GFNdemo' + String(id).padStart(4, '0').slice(-4) }, S, at); g.src.by = t.uploads === 'team' ? t.people.find(p => p.can.includes('upload')).name : st.crew.find(c => c.id === g.crew[0]).name; g.log[g.log.length - 1].by = g.src.by; return g; };
    const cut = (id, hrsAgo) => F.apply(st, { act: 'film_plays', game: id, plays: samples(id) }, { kind: 'staff', name: 'Jess (GameFilmNow)' }, now - hrsAgo * H);
    G('d101', 'eagles12u', 'Auburndale Rams 12U', -1, '7:00 PM', '6:15 PM', 'Bryant Stadium', ['dre'], { notes: 'Homecoming. Get the halftime walk too.' });
    G('d102', 'eagles12u', 'Mulberry Panthers 12U', -2, '10:00 AM', '9:15 AM', 'Bryant Stadium', ['tasha']); { const g = sent('d102', 14); g.run = { from: now - 14 * H, ms: 26 * H }; }
    G('d103', 'eagles12u', 'Lake Wales Hornets 12U', -4, '1:00 PM', '12:15 PM', 'Bryant Stadium', ['dre']); sent('d103', 40); cut('d103', 20);
    G('d104', 'eagles12u', 'Kathleen Chiefs 12U', -6, '9:00 AM', '8:15 AM', 'Bryant Stadium', ['dre', 'tasha']); sent('d104', 90); cut('d104', 70); F.apply(st, { act: 'film_ok', game: 'd104' }, { kind: 'staff', name: 'Jess (GameFilmNow)' }, now - 5 * H); st.games.find(g => g.id === 'd104').recReady = true;
    G('d105', 'storm12u', 'Bartow Bulldogs 12U', -1, '11:00 AM', '', 'Denison Stadium', []);
    G('d106', 'rams10u', 'Lake Wales Hornets 10U', -3, '2:00 PM', '', 'Denison Stadium', []); sent('d106', 30); cut('d106', 12);
    G('d107', 'eagles12u', 'Winter Haven Storm 12U', 3, '7:00 PM', '6:15 PM', 'Bryant Stadium', ['dre', 'tasha'], { notes: 'Rivalry night. Live stream on. Two cameras: Dre on the 50, Tasha in the end zone.' });
    G('d108', 'eagles12u', 'Lake Alfred Lions 12U', 10, '10:00 AM', '9:15 AM', 'Denison Stadium', ['dre']);
    G('d109', 'eagles12u', 'Haines City Hornets 12U', -13, '6:00 PM', '5:15 PM', 'Bryant Stadium', ['dre']); sent('d109', 300); cut('d109', 285); { const g = st.games.find(g => g.id === 'd109'); g.recReady = true; F.apply(st, { act: 'film_ok', game: 'd109' }, S, now - 283 * H); F.apply(st, { act: 'film_post', game: 'd109', film: true, rec: true }, { kind: 'staff', name: 'Mike Daniels' }, now - 280 * H); }
    /* a game against a team that isn't on GameFilmNow yet: its sales go to the Lumberjacks, and the Yellow Jackets get a simple page of their own in the store */
    G('d111', 'eagles12u', 'Bartow Yellow Jackets 12U', -9, '6:00 PM', '5:15 PM', 'Bryant Stadium', ['dre']); sent('d111', 210); cut('d111', 196); { const g = st.games.find(g => g.id === 'd111'); g.recReady = true; F.apply(st, { act: 'film_ok', game: 'd111' }, S, now - 194 * H); F.apply(st, { act: 'film_post', game: 'd111', film: true, rec: true }, { kind: 'staff', name: 'Mike Daniels' }, now - 190 * H); }
    /* a real game. Nothing about it is made up: it waits here until its plays are cut with Play Cutter */
    G('d110', 'eagles12u', 'TB Cardinals 12U', -2, '', '', '', [], { date: '2025-08-25', event: 'MFYC Rivals Clash', notes: 'A real game from the GameFilmNow channel. The date is the day the video went up.' }); { F.apply(st, { act: 'film_link', game: 'd110', link: 'https://youtu.be/lb3QPwp4FGA' }, S, now - H); const g = st.games.find(x => x.id === 'd110'); g.due = { film: now + 14 * F.DAY, rec: now + 14 * F.DAY }; delete g.run; }
    return st;
  }
  /* sample plays: the six clips that ship with the site, dressed up as a game. play 'c2-14' = clip 2, 14th slot in the game */
  function samples(id) {
    const from = window.GFNPlays ? GFNPlays.forGame(id === 'd104' ? 'g7' : 'g3') : [], base = from.length ? from : Array.from({ length: 12 }, (_, i) => ({ clip: i % 6, q: 'Q' + (1 + (i / 3 | 0)), down: ['1st & 10', '2nd & 6', '3rd & 2'][i % 3], label: '', kind: '', tags: [] }));
    const names = window.GFNPlayers ? s => { const p = GFNPlayers.get(s); return p ? String(p.num) : ''; } : () => '';
    return base.map((p, i) => ({ start: (i + 1) * 30, end: (i + 1) * 30 + 13, q: p.q, down: p.down, label: p.label, kind: p.kind, players: (p.tags || []).map(names).filter(Boolean), look: i % 9 === 4, play: 'c' + p.clip + '-' + (i + 1) }));
  }
  /* demo only: the store's sample teams have a page too, so a game against one of them is a game against a team with an account */
  const known = s => { s.known = typeof GFN !== 'undefined' && GFN.teams ? Object.values(GFN.teams).filter(t => !s.teams[t.id] && !t.added).map(t => ({ id: t.id, name: t.name, squad: t.squad, league: t.league })) : []; return s; };
  const readDemo = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === VER) return known(s); } catch (e) {} const s = seed(); writeDemo(s); return known(s); };
  const writeDemo = s => { try { localStorage.setItem(KEY, JSON.stringify(s, (k, v) => k === 'known' ? undefined : v)); localStorage.setItem('gfn_film_status', JSON.stringify(publicList(s).filter(g => g.team === 'eagles12u' && (g.id !== 'd110' || g.stage === 'posted') && (g.stage !== 'posted' || Date.now() - g.posted.film < 3 * F.DAY)).slice(0, 5).map(g => ({ id: g.id, team: g.team, opp: g.opp, stage: g.stage, part: +g.part.toFixed(2), step: g.step, due: g.due, posted: g.posted })))); } catch (e) { toast('This browser is out of space for the demo. Reset the demo to start over.'); } };
  /* films that finished "cutting" while nobody was looking */
  function settle(st) { let n = 0; st.games.forEach(g => { if (g.stage === 'working' && g.run && Date.now() >= g.run.from + g.run.ms) { F.apply(st, { act: 'film_plays', game: g.id, plays: samples(g.id) }, { kind: 'staff', name: 'GameFilmNow' }); n++; } }); if (n) writeDemo(st); return n; }
  function demoMe() {
    const u = window.GFNAcct && GFNAcct.user(); if (!u) return null;
    if (u.role === 'admin') return { kind: 'staff', name: 'Jess (GameFilmNow)', email: u.email };
    if (u.role === 'crew') return { kind: 'crew', id: 'dre', name: u.name, email: u.email };
    if (u.role === 'coach' || u.role === 'league') return { kind: 'team', name: u.name, email: u.email, teams: u.coachOf || [], head: true };
    return null;
  }

  /* ---------- load + save (same calls in the demo and live) ---------- */
  let S = null, me = null;
  /* a private link (film.html#k=…) signs in one person on a team without a password. Kept on this device only */
  (function () { const m = location.hash.match(/k=([\w.-]+)/); if (m) { localStorage.setItem('gfn_film_key', m[1]); history.replaceState(null, '', location.pathname + location.search); } })();
  /* the link pasted into a film page that is already open only changes the part after #, so the page doesn't load again by itself */
  addEventListener('hashchange', function () { const m = location.hash.match(/k=([\w.-]+)/); if (m) { localStorage.setItem('gfn_film_key', m[1]); sessionStorage.removeItem('gfn_film_key_bad'); history.replaceState(null, '', location.pathname + location.search); location.reload(); } });
  const filmKey = () => localStorage.getItem('gfn_film_key');
  const badKey = () => { try { const b = sessionStorage.getItem('gfn_film_key_bad'); sessionStorage.removeItem('gfn_film_key_bad'); return !!b; } catch (e) { return false; } };
  const viaStaff = () => !!(window.GFNStaff && GFNStaff.token && GFNStaff.token());
  function call(body, q) {
    const path = '/film' + (q || '');
    if (viaStaff()) return GFNStaff.api(path, body ? { body } : {});
    if (filmKey()) return fetch(GFNApi.base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + filmKey() }, body: body ? JSON.stringify(body) : undefined }).then(async r => { const j = await r.json().catch(() => ({})); if (r.status === 401) { localStorage.removeItem('gfn_film_key'); try { sessionStorage.setItem('gfn_film_key_bad', '1'); } catch (e) {} } if (!r.ok) throw Object.assign(new Error(j.error || 'That didn\'t work. Try again.'), { status: r.status }); return j; });
    return GFNAcct.server.api(path, body).then(j => { if (j.error || j._status >= 400) { const e = new Error(j.error || 'That didn\'t work. Try again.'); e.status = j._status; throw e; } return j; });
  }
  const NONE = () => ({ teams: {}, games: [], crew: [], howto: [], leagues: {} });
  function took(r) { S = { teams: r.teams || {}, games: r.games || [], crew: r.crew || [], howto: r.howto || [], leagues: r.leagues || {} }; me = r.me || null; return S; }
  async function load() {
    if (demo()) { const st = readDemo(); settle(st); me = demoMe(); S = me ? Object.assign(NONE(), JSON.parse(JSON.stringify(F.view(st, me)))) : NONE(); return S; }
    if (!viaStaff() && !filmKey() && !(window.GFNAcct && GFNAcct.server.on())) { me = null; return S = NONE(); }
    return took(await call());
  }
  async function act(a) {
    if (demo()) { const st = readDemo(); if (a.act === 'film_link') a = Object.assign({ run: RUN }, a); const r = F.apply(st, a, demoMe()); if (r.error) throw new Error(r.error); writeDemo(st); await load(); return r; }
    const r = await call(a); if (r.games) took(r); return r;
  }
  /* what families see: no links, no names, just "is my film ready" */
  async function status(teams) {
    let L; if (demo()) { const st = readDemo(); settle(st); L = publicList(st).filter(g => g.id !== 'd110' || g.stage === 'posted'); } else { try { const r = await fetch((window.GFNApi ? GFNApi.base : '/api') + '/film?status=1'); L = (await r.json()).games || []; } catch (e) { L = []; } }
    return teams ? L.filter(g => teams.includes(g.team)) : L;
  }
  /* the plays of one posted game, for whoever is allowed to watch it */
  async function watch(id) {
    if (demo()) { const st = readDemo(); settle(st); const g = st.games.find(x => x.id === id), t = g && st.teams[g.team], who = demoMe(), u = window.GFNAcct && GFNAcct.user(); if (!g || !t) throw new Error('That film isn\'t here.'); const no = who && F.can('see', g, t, who) ? (g.posted.film ? '' : 'This film isn\'t up yet.') : u ? F.family(g, t, u) : 'Sign in to watch.'; if (no) throw Object.assign(new Error(no), { status: u ? 403 : 401 }); return F.reel(g, t); }
    if (!viaStaff() && !filmKey() && !(window.GFNAcct && GFNAcct.server.on())) throw Object.assign(new Error('Sign in to watch.'), { status: 401 });
    return (await call(null, '?watch=' + encodeURIComponent(id))).film;
  }
  const publicList = st => st.games.filter(g => g.stage !== 'scheduled' || F.stage(g) === 'film').map(g => { const t = st.teams[g.team], p = F.progress(g, t); return { id: g.id, team: g.team, name: F.label(t), opp: g.opp, date: g.date, stage: F.stage(g), part: p.part, due: g.due, posted: g.posted, step: p.steps[Math.min(p.at, p.steps.length - 1)].name }; });

  /* ---------- words + pieces ---------- */
  const nice = (d, o) => { const x = new Date(d + 'T12:00:00'); return x.toLocaleDateString('en-US', o || (Math.abs(x - Date.now()) > 200 * F.DAY ? { month: 'short', day: 'numeric', year: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' })); };
  const at = ts => new Date(ts).toLocaleString('en-US', Math.abs(ts - Date.now()) > 6 * F.DAY ? { month: 'short', day: 'numeric' } : { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
  const left = ms => { const h = ms / F.HOUR; return h <= 0 ? 'any minute' : h < 1 ? 'about ' + Math.max(1, Math.round(h * 60)) + ' min left' : h > 200 ? 'waiting to be cut' : h < 36 ? 'about ' + Math.round(h) + (Math.round(h) === 1 ? ' hour' : ' hours') + ' left' : 'about ' + Math.round(h / 24) + ' days left'; };
  const days = g => { const d = Math.round((new Date(g.date + 'T12:00') - new Date(day(0) + 'T12:00')) / F.DAY); return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : d > 0 ? 'In ' + d + ' days' : -d + ' days ago'; };
  const map = g => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([g.place, g.address].filter(Boolean).join(', '));
  const team = id => S.teams[id];
  function badge(t, cls) { const x = { name: t.name, abbr: (t.name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(), c1: t.c1 || '#4b5563', c2: t.c2 || '#1f2937', logoFile: t.logo || t.clubLogo || (t.lg && S && F.logoOf(S, t)) || undefined }; const L = GFX.logoFor(x.name); if (!t.c1 && L) { x.c1 = L.c1; x.c2 = L.c2; } return GFX.logo(x, cls || 'fd-badge'); }
  const pair = (g, t) => `<span class="fd-pair">${badge(t)}${badge({ name: g.opp })}</span>`;
  function field(g, t, big) {
    const p = F.progress(g, t), pc = Math.round(p.part * 100);
    return `<div class="fd-field ${big ? 'big' : ''}" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100" aria-label="${E(p.steps[Math.min(p.at, p.steps.length - 1)].name)}" data-run="${E(g.id)}"><i style="width:${pc}%"></i></div>`;
  }
  /* move every progress bar on the page without redrawing it; calls done() when a film finishes */
  function ticking(done) {
    clearInterval(ticking.t); ticking.t = setInterval(() => {
      if (!S || document.hidden) return; if (demo()) { const st = readDemo(); if (settle(st)) return load().then(done); }
      document.querySelectorAll('[data-run]').forEach(el => { const g = S.games.find(x => x.id === el.dataset.run); if (!g) return; const t = S.teams[g.team], p = F.progress(g, t), pc = p.part * 100; el.firstElementChild.style.width = pc + '%'; el.setAttribute('aria-valuenow', Math.round(pc));
        const box = el.closest('[data-card]'); if (!box) return; const w = box.querySelector('[data-step]'), l = box.querySelector('[data-left]'); if (w) w.textContent = p.steps[p.at].name; if (l) l.textContent = left(p.left); box.querySelectorAll('[data-s]').forEach((li, i) => { li.className = i < p.at ? 'ok' : i === p.at ? 'on' : ''; }); });
    }, 1000);
  }
  function toast(msg, ms) { let t = document.getElementById('fdToast'); if (!t) { t = document.createElement('div'); t.id = 'fdToast'; t.className = 'fd-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms || 4500); }
  function dialog(html, wire) {
    let d = document.getElementById('fdDialog'); if (!d) { d = document.createElement('dialog'); d.id = 'fdDialog'; d.className = 'fd-dialog'; document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }); }
    d.innerHTML = html; d.showModal(); if (wire) wire(d); return d;
  }
  /* run something from a button: no double taps, and the reason shows up if it fails */
  async function press(btn, fn, err) { btn.disabled = true; try { return await fn(); } catch (e) { if (err) { err.textContent = e.message; err.hidden = false; } else toast(e.message); } finally { btn.disabled = false; } }
  const told = r => { const m = (r.mail || [])[0]; return m ? ' ' + m.to.map(p => p.name).filter(Boolean).join(' and ') + (m.to.length > 1 ? ' were' : ' was') + ' told.' : ''; };

  /* the "send us the film" box, same on the crew page, the film page and the coach page */
  function sendBox(g, t, done) {
    const id = 'l' + g.id;
    return { html: `<form class="fd-send" data-send="${E(g.id)}"><label for="${id}">Paste the video link</label><div class="fd-row"><input id="${id}" name="link" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://youtu.be/…"><button class="btn btn-primary">Send it in</button></div>
        <p class="fd-hint">YouTube is best. Unlisted is fine, Private isn't.${demo() ? ' <button type="button" class="fd-link" data-try>Use a sample link</button>' : ''}</p><p class="fd-err" role="alert" hidden></p></form>`,
      wire(root) { const f = root.querySelector(`[data-send="${g.id}"]`); if (!f) return; const er = f.querySelector('.fd-err'), tr = f.querySelector('[data-try]'); if (tr) tr.onclick = () => { f.link.value = 'https://youtu.be/lb3QPwp4FGA'; f.link.focus(); };
        f.onsubmit = e => { e.preventDefault(); er.hidden = true; if (!F.source(f.link.value)) { er.textContent = f.link.value.trim() ? 'That isn\'t a link to a video. A YouTube link looks like youtu.be/… or youtube.com/watch?v=…' : 'Paste the link first.'; er.hidden = false; f.link.focus(); return; }
          press(f.querySelector('.btn'), async () => { const r = await act({ act: 'film_link', game: g.id, link: f.link.value }); toast('Got it.' + told(r)); done(r); }, er); }; } };
  }
  const nav = on => me && me.kind === 'staff' ? `<nav class="fd-nav" aria-label="Film desk">${[['film', 'film.html', 'Film'], ['teams', 'team-setup.html', 'Teams'], ['leagues', 'league-setup.html', 'Leagues'], ['crew', 'team-setup.html#crew', 'Crew'], ['desk', 'staff.html#cases', 'Requests']].map(x => `<a href="${x[1]}" ${x[0] === on ? 'aria-current="page"' : ''}>${x[2]}</a>`).join('')}</nav>` : '';

  /* ---------- who gets paid: one card, shown to staff and to the team's own people. Never to the crew, fans or parents ---------- */
  const payOf = g => me && me.kind === 'staff' ? F.payee(S, g) : g.payee || null;
  function payCard(g) {
    const p = payOf(g); if (!p) return '';
    return `<div class="fd-card fd-pay" data-pay="${E(g.id)}"><div class="fd-between"><div><b>${E(F.payLine(p))}</b><p class="fd-sub">${E(F.payWhy(p))}${me.kind === 'staff' ? '' : ' Only your team\'s coaches and GameFilmNow see this.'}</p></div>${me.kind === 'staff' ? '<button class="btn btn-ghost btn-sm" data-paychange>Change</button>' : ''}</div></div>`;
  }
  /* st = the film desk as the page holds it (the Staff Desk keeps its own copy); left out = this page's */
  function payDialog(g, done, st) {
    st = st || S; const p = F.payee(st, g), cur = F.PAY.includes(g.pay) && p.set ? g.pay : '', not = /s$/i.test(p.awayName) ? 'aren\'t' : 'isn\'t';
    const usual = F.payee(st, Object.assign({}, g, { pay: '' })), row = (v, name, sub, off) => `<label class="fd-check" ${off ? 'style="opacity:.55;cursor:default"' : ''}><input type="radio" name="to" value="${v}" ${cur === v ? 'checked' : ''} ${off ? 'disabled' : ''}><span>${E(name)}<small>${E(sub)}</small></span></label>`;
    dialog(`<h2>Who gets the sales from this game?</h2><form class="fd-form">
      ${row('', 'The usual rule', F.payLine(usual).replace(/^Sales from this game go/, 'Right now that means sales go') + ' ' + F.payWhy(usual))}
      ${row('home', p.home, 'The team this game was filmed for')}
      ${row('away', p.away, p.guest ? `${p.awayName} ${not} on GameFilmNow yet, so they can't be paid` : 'The team they played', p.guest)}
      ${row('both', 'Both teams', p.guest ? 'Only when both teams are on GameFilmNow' : 'Split evenly', p.guest)}
      ${row('league', 'The league', p.league || 'This team isn\'t in a league', !p.league)}
      <p class="fd-err" role="alert" hidden></p><div class="fd-end"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>`, d => {
      const f = d.querySelector('form'); f.onsubmit = e => { e.preventDefault(); press(f.querySelector('.btn-primary'), async () => { await act({ act: 'game_pay', game: g.id, to: (new FormData(f).get('to')) || '' }); d.close(); toast('Saved.'); done && done(); }, f.querySelector('.fd-err')); }; });
  }
  /* the Film page builds a game's page by itself (film.html). When it does, the card goes in above the game details */
  (function () {
    if (!/\/film\.html$/.test(location.pathname) || !window.MutationObserver) return;
    const put = () => { const P = document.getElementById('page'), id = (location.hash.match(/g=([\w-]+)/) || [])[1], g = id && S && S.games.find(x => x.id === id);
      if (!P || !g || !me || me.kind === 'crew' || !P.querySelector(':scope > .fd-line.one') || P.querySelector('[data-pay]')) return;
      const box = P.lastElementChild, html = payCard(g); if (!html || !box || box.id === 'mainbit') return; box.insertAdjacentHTML('afterbegin', html.replace('class="fd-card fd-pay"', 'class="fd-card fd-pay" style="margin-bottom:1rem"'));
      const b = P.querySelector('[data-paychange]'); if (b) b.onclick = () => payDialog(S.games.find(x => x.id === id), () => { const old = P.querySelector('[data-pay]'); if (old) old.remove(); put(); }); };
    const watch = () => { const P = document.getElementById('page'); if (!P || P.dataset.paywatch) return; P.dataset.paywatch = '1'; new MutationObserver(put).observe(P, { childList: true }); put(); };
    watch(); addEventListener('DOMContentLoaded', watch); // the page is usually above this script, so it can be watched before the first game is drawn
  })();
  /* nobody signed in, or this account has no film */
  function door(el, want) {
    el.innerHTML = demo() ? `<div class="fd-door"><h1>Pick who you are</h1><p>This is the demo. Tap one to see this page the way they do.</p><div class="fd-who">${[['crew', '🎥', 'Camera crew', 'Sends in the film'], ['admin', '🛠️', 'GameFilmNow staff', 'Cuts, checks, sets up teams'], ['coach', '📋', 'Coach', 'Checks and posts']].map(r => `<button data-who="${r[0]}"><i>${r[1]}</i><b>${r[2]}</b><small>${r[3]}</small></button>`).join('')}</div></div>`
      : `<div class="fd-door"><h1>${want === 'crew' ? 'Crew sign-in' : 'Film'}</h1>${badKey() ? `<div class="fd-note" style="border-color:#ff4d4d"><b>That private link didn't open</b>It may be an old one, or the end got cut off when it was copied. <a href="help.html?new=1" style="color:var(--yellow);font-weight:700">Ask GameFilmNow for a fresh link</a>, or sign in below if you have a password.</div>` : ''}<p>${me === null && viaStaff() ? 'Your account isn\'t set up for film yet. Ask GameFilmNow to add you.' : me === null && window.GFNAcct && GFNAcct.server.on() ? 'This account isn\'t on a team\'s film yet. Coaches and helpers get in with the private link GameFilmNow sent them. Families watch from <a href="watch.html" style="color:var(--yellow);font-weight:700">their film page</a>.' : 'Sign in to see your games.'}</p><form id="fdIn" class="fd-form"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="pw" type="password" autocomplete="current-password" required></label><p class="fd-err" role="alert" hidden></p><button class="btn btn-primary btn-block">Sign in</button></form><p class="fd-hint">Crew and GameFilmNow staff use their staff sign-in. Coaches use the same sign-in as the rest of the site.</p>
        <p class="fd-hint">${want === 'crew' ? 'No sign-in yet? GameFilmNow makes one for each camera crew member. <a href="help.html?new=1">Ask us</a>.' : 'Coach or team helper with no password? Open the private link GameFilmNow sent you. It signs you in by itself. <a href="help.html?new=1">Lost it? Ask us for a new one</a>. New team? <a href="onboard.html">Start here</a>.'} <a href="academy.html#watch">▶ Watch how it works</a></p></div>`;
    el.querySelectorAll('[data-who]').forEach(b => { b.onclick = () => GFNDemo.here(b.dataset.who); });
    const f = el.querySelector('#fdIn'); if (f) f.onsubmit = e => { e.preventDefault(); press(f.querySelector('button'), async () => {
      try { await GFNStaff.login(f.email.value, f.pw.value); } catch (e1) { const j = await GFNAcct.server.signIn(f.email.value, f.pw.value); if (!j.user) throw new Error(j.full ? 'This account is signed in on too many devices. Sign out on one first.' : j.error || e1.message); }
      location.reload(); }, f.querySelector('.fd-err')); };
  }
  /* who am I here, in one line: people who came in by private link have no account menu, so the page says who they are and how to leave */
  function you(el) { if (!me || me.kind === 'staff' || demo()) return;
    const link = !viaStaff() && !!filmKey();
    el.insertAdjacentHTML('beforeend', `<p class="fd-sub fd-you" style="margin:.4rem 0 0">You're in as <b style="color:var(--ink)">${E(me.name)}</b>.${link ? ' Your private link keeps you signed in on this device.' : ''} ${link ? '<button type="button" data-leave style="all:unset;cursor:pointer;text-decoration:underline">Not you?</button> · ' : ''}<a href="academy.html#watch" style="color:var(--yellow);font-weight:700">▶ Watch how this works</a></p>`);
    const b = el.querySelector('[data-leave]'); if (b) b.onclick = () => { if (confirm('Leave this team\'s film on this device? You can come back any time with your private link.')) { localStorage.removeItem('gfn_film_key'); location.href = 'film.html'; } }; }
  return { F, E, demo, load, act, status, watch, day, nice, at, ago, left, days, map, badge, pair, field, ticking, toast, dialog, press, told, sendBox, nav, door, you, readDemo, writeDemo, samples, payOf, payCard, payDialog,
    get me() { return me; }, get state() { return S; }, team };
})();
