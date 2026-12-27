/* ============================================================
   GameFilmNow — how film moves (the rules, in one place)

   Camera crew or team sends a link → we cut the plays → someone checks →
   someone posts → the team hears about it at every step.

   Used twice, so the demo and the live site can never disagree:
     • in the browser (demo sandbox): assets/filmdesk.js
     • on the server (live):          api/film.js

   apply(state, action, me, now) changes `state` and returns { ok, mail } or { error }.
   state = { teams:{id:team}, games:[game], crew:[person], howto:[video], leagues:{id:league} }
   me    = { kind:'staff'|'crew'|'team', name, email, id?, teams:[] }
   ============================================================ */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.GFNFlow = make(); })(this, function () {
  'use strict';
  const HOUR = 36e5, DAY = 24 * HOUR;

  /* what a team buys. Picking one fills in "who does what"; every line can still be changed by itself */
  const PLANS = {
    full: { name: 'We do it all', line: 'We film, cut, tag and check. The team just watches.', films: 'gfn', uploads: 'gfn', tags: 'gfn', reviews: 'gfn', film: 24, rec: 72 },
    cut:  { name: 'You film, we cut', line: 'The team films and sends us the link. We cut and tag every play.', films: 'team', uploads: 'team', tags: 'gfn', reviews: 'team', film: 24, rec: 72 },
    self: { name: 'You run it', line: 'The team films, uploads and checks. We only cut the plays. No tagging.', films: 'team', uploads: 'team', tags: 'none', reviews: 'team', film: 24, rec: 72 }
  };
  /* the switches. [value, short label, what it means on the summary line] */
  const WHO = {
    films:   { ask: 'Who films the games?', opts: [['gfn', 'GameFilmNow crew'], ['team', 'The team']] },
    uploads: { ask: 'Who sends in the film?', opts: [['gfn', 'GameFilmNow crew'], ['team', 'The team'], ['both', 'Either one']] },
    tags:    { ask: 'Who tags players on each play?', opts: [['gfn', 'GameFilmNow'], ['team', 'The team'], ['none', 'Nobody (not in plan)']] },
    reviews: { ask: 'Who checks the film before it posts?', opts: [['gfn', 'GameFilmNow'], ['team', 'The team'], ['both', 'We check, then the team posts']] }
  };
  const CAN = { upload: 'Send in film', review: 'Check and post', news: 'Get updates' };
  const TELL = {
    got:    'We got the film and started on it',
    check:  'The film is ready to check',
    posted: 'The film is up'
  };
  /* what happens while the team waits. share = how much of the wait each one takes */
  const STEPS = [
    { id: 'get',   name: 'Getting the video',        share: .12 },
    { id: 'find',  name: 'Finding every play',       share: .38 },
    { id: 'board', name: 'Reading the scoreboard',   share: .15 },
    { id: 'tag',   name: 'Tagging players',          share: .25, only: t => t.tags === 'gfn' },
    { id: 'list',  name: 'Building the playlist',    share: .10 }
  ];
  const STAGES = { scheduled: 'Scheduled', film: 'Needs film', working: 'Getting ready', review: 'Ready to check', posted: 'Posted' };
  /* a league is built from a ready list of divisions, and "add your own" */
  const DIVS = ['6U', '8U', '10U', '12U', '14U', 'JV', 'Varsity'];
  /* who a game's sales can go to. '' = the usual rule (see payee) */
  const PAY = ['home', 'away', 'both', 'league'];

  const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 200);
  const text = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n || 1000);
  const slug = s => clean(s, 60).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
  const num = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
  const pickFrom = (v, list, d) => list.includes(v) ? v : d;
  const dayOk = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(Date.parse(d));
  const newId = p => p + Math.random().toString(36).slice(2, 8);
  const label = t => t ? [t.name, t.squad].filter(Boolean).join(' ') : 'Team';
  const title = (g, t) => `${label(t)} vs ${g.opp}`;
  /* two spellings of one team name are the same team: "Bartow Yellow Jackets 12U" = "bartow yellow-jackets 12u" */
  const key = s => clean(s, 140).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  /* "Bartow Yellow Jackets 12U" → the club and its division. No division typed = the same one as the team they played */
  function oppParts(opp, squad) {
    opp = clean(opp, 60); squad = clean(squad, 24); const m = opp.match(/^(.*\S)\s+(\d{1,2}U|JV|Varsity)(\s+\S.*)?$/i);
    if (squad && opp.toLowerCase().endsWith(' ' + squad.toLowerCase())) return { name: opp.slice(0, -squad.length).trim(), squad };
    return m ? { name: m[1], squad: (m[2] + (m[3] || '')).trim() } : { name: opp, squad: squad.split(' ')[0] };
  }

  /* the link someone pastes. YouTube is what we can cut from; Drive, Dropbox and the rest we download by hand */
  function source(link) {
    link = clean(link, 500); if (!link) return null;
    if (!/^https?:\/\//i.test(link)) link = 'https://' + link;
    let u; try { u = new URL(link); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol) || !/\.[a-z]{2,}$/i.test(u.hostname)) return null;
    const y = link.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|live\/|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i);
    if (y) return { type: 'youtube', id: y[1], url: 'https://youtu.be/' + y[1] };
    if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(u.hostname)) return null; // a YouTube page that isn't a video
    return { type: 'link', url: u.toString() };
  }

  /* every team is on Eastern time, and the server isn't, so dates are worked out there on purpose */
  function eastern(date, h, m) {
    const utc = Date.parse(date + 'T' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00Z'); if (isNaN(utc)) return NaN;
    const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(utc).forEach(x => { p[x.type] = +x.value; });
    return utc + (utc - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute));
  }
  /* when does the game start? times are typed the way people say them ("7:00 PM") */
  function kickoff(g) {
    const m = String(g.time || '').match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i); let h = m ? +m[1] % 12 + (/pm/i.test(m[3] || '') ? 12 : 0) : 12;
    if (m && !m[3]) h = +m[1];
    return eastern(g.date, Math.min(23, h), +(m && m[2] || 0));
  }
  /* a game that has been played and has no film yet needs film — nobody has to flip a switch */
  const stage = (g, now) => g.stage === 'scheduled' && (now || Date.now()) > kickoff(g) + 1.5 * HOUR ? 'film' : g.stage;

  const steps = t => STEPS.filter(s => !s.only || s.only(t));
  /* how far along, which step, and when it should be done */
  function progress(g, t, now) {
    now = now || Date.now(); const L = steps(t), total = L.reduce((a, s) => a + s.share, 0);
    if (g.stage !== 'working') return { part: g.stage === 'review' || g.stage === 'posted' ? 1 : 0, at: L.length, steps: L, left: 0 };
    let part, at;
    if (g.run) { // demo: runs by the clock
      part = Math.min(1, Math.max(0, (now - g.run.from) / g.run.ms)); let sum = 0; at = L.length - 1;
      for (let i = 0; i < L.length; i++) { sum += L[i].share / total; if (part < sum) { at = i; break; } }
    } else { // live: whoever is cutting moves it along
      at = Math.min(g.step || 0, L.length - 1); part = L.slice(0, at).reduce((a, s) => a + s.share, 0) / total + L[at].share / total * .3;
    }
    const left = g.run ? (1 - part) * (t.hours.film || 24) * HOUR * .3 : Math.max(0, (g.due.film || now) - now);
    return { part, at, steps: L, left, late: !g.run && g.due.film && now > g.due.film };
  }

  /* ---------- who may do what ---------- */
  const person = (t, me) => (t.people || []).find(p => p.email && me.email && p.email.toLowerCase() === me.email.toLowerCase());
  const onTeam = (t, me) => me.kind === 'team' && (me.teams || []).includes(t.id);
  function allowed(t, me, what) { const p = person(t, me); return onTeam(t, me) && (p ? (p.can || []).includes(what) : !!me.head); }
  const assigned = (g, me) => me.kind === 'crew' && (g.crew || []).includes(me.id);
  function can(what, g, t, me) {
    if (!me || !t) return false;
    if (me.kind === 'staff') return true;                       // we can always step in
    if (what === 'upload') return assigned(g, me) && t.uploads !== 'team' || allowed(t, me, 'upload') && t.uploads !== 'gfn';
    if (what === 'review') return allowed(t, me, 'review') && (t.reviews === 'team' || t.reviews === 'both' && !!g.okGfn);
    if (what === 'see') return assigned(g, me) || onTeam(t, me);
    if (what === 'games') return allowed(t, me, 'upload') || allowed(t, me, 'review');
    return false;
  }
  /* whose move is it? → { who:'gfn'|'crew'|'team', do, mine } */
  function turn(g, t, me, now) {
    const s = stage(g, now); let who = '', act = '';
    if (s === 'film') { who = t.uploads === 'team' ? 'team' : 'crew'; act = 'Send in the film'; }
    else if (s === 'working') { who = 'gfn'; act = 'Cut the plays'; }
    else if (s === 'review' && g.fix) { who = 'gfn'; act = 'Fix what the team asked'; }
    else if (s === 'review') { who = t.reviews === 'gfn' || t.reviews === 'both' && !g.okGfn ? 'gfn' : 'team'; act = who === 'team' || t.reviews === 'gfn' ? 'Check and post' : 'Check it'; }
    else if (s === 'posted' && !g.posted.rec && !g.recReady) { who = 'gfn'; act = 'Finish the full recording'; }
    else if (s === 'posted' && !g.posted.rec) { who = t.reviews === 'gfn' || t.reviews === 'both' ? 'gfn' : 'team'; act = 'Post the full recording'; }
    const mine = !!who && (s === 'film' ? can('upload', g, t, me) && (me.kind !== 'staff') : who === 'gfn' ? me.kind === 'staff' : me.kind !== 'staff' && can('review', g, t, me)); // staff can step in on a team's turn, but it isn't on their list
    return { who, do: act, mine };
  }

  /* one plain sentence: who does what for this team */
  function summary(t) {
    const us = 'We', them = 'the team', poster = (t.people || []).find(p => (p.can || []).includes('review')), boss = poster ? poster.name : them;
    const film = t.films === 'gfn' ? us + ' film' : 'The team films';
    const send = t.uploads === t.films || t.uploads === 'both' && t.films === 'gfn' ? '' : t.uploads === 'team' ? ', the team sends it in' : t.uploads === 'gfn' ? ', our crew sends it in' : ', either side can send it in';
    const tag = t.tags === 'gfn' ? 'We cut and tag every play' : t.tags === 'team' ? 'We cut the plays, the team tags them' : 'We cut the plays, no tagging';
    const check = t.reviews === 'gfn' ? 'We check it and post it' : t.reviews === 'team' ? `${boss[0].toUpperCase() + boss.slice(1)} checks it and posts it` : `We check it, then ${boss} posts it`;
    return `${film}${send}. ${tag}. ${check}.`;
  }

  /* how long can families keep watching after the season? */
  function access(t, now) {
    const a = t.access || {}; if (!dayOk(a.ends)) return { open: true, until: null };
    const until = eastern(a.ends, 23, 59) + (a.extra || 0) * DAY;
    return { open: a.after === 'keep' || (now || Date.now()) <= until, until: a.after === 'keep' ? null : until };
  }

  /* may this family watch? their player is on the team, or they own a pass for it, and the team's film is still open */
  function family(g, t, u, now) {
    if (!g || !t || !g.posted.film) return 'This film isn\'t up yet.';
    const mine = (u.players || []).some(p => p.team === t.id && p.status !== 'consent-pending') || (u.owned || []).some(k => k === 'pass_' + t.id || k === 'rec_' + g.id || k.indexOf('playerpass_' + t.id + '_') === 0);
    if (!mine) return 'This film is for players and families on ' + label(t) + '.'; const a = access(t, now);
    return a.open ? '' : 'Film for ' + label(t) + ' closed on ' + new Date(a.until).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/New_York' }) + '. Ask your coach or GameFilmNow about keeping it longer.';
  }
  /* ---------- the other team, and who gets paid ---------- */
  /* the team with an account that a game's "playing against" points at: same name and division. null = they aren't on GameFilmNow yet */
  function rival(st, g) {
    const home = st.teams[g.team]; if (!home || !g.opp) return null;
    const want = key(g.opp), all = Object.values(st.teams).concat(st.known || []).filter(x => x.id !== home.id), hit = all.find(x => key(label(x)) === want); if (hit) return hit;
    const same = all.filter(x => key(x.name) === want), div = key(home.div || home.squad), near = same.filter(x => key(x.div || x.squad) === div);
    return same.find(x => key(x.squad) === key(home.squad)) || (near.length === 1 ? near[0] : null);
  }
  /* a team with no account still gets a simple page of its own. Its address is its name and division, so the page turns into the real one the day the team is set up */
  function guest(st, g) { const t = st.teams[g.team]; if (!t || !g.opp || rival(st, g)) return null; const o = oppParts(g.opp, t.div || t.squad), id = key(o.name + ' ' + o.squad); return id ? { id, name: o.name, squad: o.squad } : null; }
  function guests(st) {
    /* only games that were played and have film, and only the day: where and when a game will be played is never public */
    const out = {}; st.games.forEach(g => { const t = st.teams[g.team], o = t && t.on !== false && (g.src || (g.posted && g.posted.film)) && guest(st, g); if (!o) return;
      (out[o.id] = out[o.id] || Object.assign(o, { games: [] })).games.push({ id: g.id, team: t.id, name: label(t), date: g.date, posted: !!(g.posted && g.posted.film) }); });
    return Object.values(out);
  }
  /* Who a game's sales go to → { to:'home'|'away'|'both'|'league', why, home, away, league, names:[…], guest, set }
     The usual rule: only one team has an account → that team. Both do → they split it evenly, unless their league takes its games' sales.
     A team that joined after the game was played doesn't get a share of it by itself. Staff can set any game by hand (g.pay). A team with no account is never paid. */
  function payee(st, g) {
    const home = st.teams[g.team] || {}, away = rival(st, g), o = oppParts(g.opp, home.div || home.squad), lg = home.lg && (st.leagues || {})[home.lg], league = (lg && lg.name) || home.league || '';
    let to = pickFrom(g.pay, PAY, ''), why = 'set';
    if (!away && (to === 'away' || to === 'both') || to === 'league' && !league) to = '';
    if (!to) {
      if (!away) { to = 'home'; why = 'guest'; }
      else if (away.since && away.since > kickoff(g) + DAY) { to = 'home'; why = 'later'; }
      else if (lg && lg.pay === 'league' && away.lg === home.lg) { to = 'league'; why = 'league'; }
      else { to = 'both'; why = 'both'; }
    }
    const H = label(home), A = away ? label(away) : [o.name, o.squad].filter(Boolean).join(' ');
    return { to, why, home: H, away: A, awayName: away ? away.name : o.name, homeName: home.name || H, league, guest: !away, set: why === 'set', names: to === 'home' ? [H] : to === 'away' ? [A] : to === 'both' ? [H, A] : [league] };
  }
  /* the same thing in words, for staff and the team's coach. Never shown to fans or parents */
  const payLine = p => p.to === 'league' ? `Sales from this game go to the league, ${p.league}.` : `Sales from this game go to ${p.names.join(' and ')}${p.to === 'both' ? ', split evenly' : ''}.`;
  function payWhy(p) {
    const are = n => /s$/i.test(n) ? 'aren\'t' : 'isn\'t';
    return p.why === 'guest' ? `${p.awayName} ${are(p.awayName)} on GameFilmNow yet.` : p.why === 'later' ? `${p.awayName} joined GameFilmNow after this game was played.`
      : p.why === 'league' ? `${p.league} takes the sales from its own games.` : p.why === 'both' ? 'Both teams are on GameFilmNow.' : 'GameFilmNow staff set this for this game.';
  }

  /* what a viewer gets: the plays that were posted, nothing about who did what */
  const reel = (g, t) => ({ id: g.id, team: t.id, name: label(t), title: title(g, t), c1: t.c1, c2: t.c2, logo: t.logo, squad: t.squad, teamName: t.name, opp: g.opp, date: g.date, event: g.event, place: g.place, src: g.src && { type: g.src.type, id: g.src.id, url: g.src.url }, posted: g.posted, plays: g.plays.filter(p => !p.out) });

  /* ---------- cleaning what people type ---------- */
  function team(b, old) {
    old = old || {}; const p = PLANS[b.plan] ? b.plan : old.plan || 'full', P = PLANS[p], s = (k) => pickFrom(b[k], WHO[k].opts.map(o => o[0]), old[k] || P[k]);
    const name = clean(b.name != null ? b.name : old.name, 60), squad = clean(b.squad != null ? b.squad : old.squad, 24), hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v || '') ? v : d;
    const list = (v, d, n, f) => (Array.isArray(v) ? v : d || []).slice(0, n).map(f).filter(Boolean), a = b.access || old.access || {}, h = b.hours || old.hours || {}, tell = b.tell || old.tell || {};
    return {
      id: old.id || slug(b.id || name + ' ' + squad), name, squad, city: clean(b.city != null ? b.city : old.city, 60), league: clean(b.league != null ? b.league : old.league, 80),
      lg: clean(b.lg != null ? b.lg : old.lg, 40), div: clean(b.div != null ? b.div : old.div, 12), grp: clean(b.grp != null ? b.grp : old.grp, 10), // the league it was built in (lg = its id), its division and group. All empty = not in a league we built
      c1: hex(b.c1, old.c1 || '#1e8a3c'), c2: hex(b.c2, old.c2 || '#0b3d1a'),
      logo: typeof b.logo === 'string' && (b.logo === '' || /^data:image\/(png|webp|jpeg);base64,[a-z0-9+/=]+$/i.test(b.logo) && b.logo.length < 12e4 || /^assets\/logos\/[\w-]+\.(svg|png|webp)$/.test(b.logo)) ? b.logo : old.logo || '',
      plan: p, films: s('films'), uploads: s('uploads'), tags: s('tags'), reviews: s('reviews'),
      people: list(b.people, old.people, 20, x => { const n = clean(x.name, 60), e = clean(x.email, 120).toLowerCase(); return (n || e) && { id: clean(x.id, 20) || newId('p'), name: n, job: clean(x.job, 40), email: emailOk(e) ? e : '', phone: clean(x.phone, 30), can: Object.keys(CAN).filter(k => (x.can || []).includes(k)) }; }),
      crew: list(b.crew, old.crew, 12, x => clean(x, 20)),
      places: list(b.places, old.places, 20, x => { const n = clean(x.name, 80); return n && { name: n, address: clean(x.address, 160), notes: text(x.notes, 400) }; }),
      hours: { film: num(h.film, 1, 240, P.film), rec: num(h.rec, 1, 480, P.rec) },
      tell: Object.fromEntries(Object.keys(TELL).map(k => [k, tell[k] !== false])), families: b.families != null ? !!b.families : old.families !== false,
      access: { ends: dayOk(a.ends) ? a.ends : '', extra: num(a.extra, 0, 730, 60), after: pickFrom(a.after, ['off', 'keep'], 'off') },
      note: text(b.note != null ? b.note : old.note, 1500), on: b.on != null ? !!b.on : old.on !== false, since: old.since || Date.now()
    };
  }
  /* a league: its name and season, what every new team in it starts with, its divisions (each can have groups) and its clubs.
     The defaults are a team's own settings without the team, so team setup and the league builder can never disagree */
  function league(b, old) {
    old = old || {}; const name = clean(b.name != null ? b.name : old.name, 80), d = team(Object.assign({}, b.defaults || old.defaults || {}, { name: 'x', squad: '', people: [], logo: '' })), hex = (v, dflt) => /^#[0-9a-f]{6}$/i.test(v || '') ? v : dflt;
    const uniq = (L, n, f) => { const seen = {}; return (Array.isArray(L) ? L : []).map(f).filter(x => { const k = x && key(x.name); if (!k || seen[k]) return false; seen[k] = 1; return true; }).slice(0, n); };
    return { id: old.id || slug(b.id || name), name, city: clean(b.city != null ? b.city : old.city, 60), starts: dayOk(b.starts) ? b.starts : b.starts === '' ? '' : old.starts || '', ends: dayOk(b.ends) ? b.ends : b.ends === '' ? '' : old.ends || '',
      pay: pickFrom(b.pay, ['teams', 'league'], old.pay || 'teams'),
      defaults: { plan: d.plan, films: d.films, uploads: d.uploads, tags: d.tags, reviews: d.reviews, crew: d.crew, places: d.places, hours: d.hours, tell: d.tell, families: d.families, access: { extra: d.access.extra, after: d.access.after } },
      divs: uniq(b.divs || old.divs, 30, x => ({ name: clean(x && x.name, 12), groups: uniq(((x && x.groups) || []).map(n => ({ name: n })), 6, y => ({ name: clean(y.name, 10) })).map(y => y.name) })),
      clubs: uniq(b.clubs || old.clubs, 80, x => { const o = { name: clean(x && x.name, 60), c1: hex(x && x.c1, ''), c2: hex(x && x.c2, '') };
        if (x && typeof x.logo === 'string' && /^data:image\/(png|webp|jpeg);base64,[a-z0-9+/=]+$/i.test(x.logo) && x.logo.length < 12e4) o.logo = x.logo; return o; }),
      since: old.since || Date.now() };
  }
  /* a team made in a league wears its club's logo and colors until it gets its own */
  function club(st, t) { const lg = t && t.lg && (st.leagues || {})[t.lg]; return lg && lg.clubs.find(c => key(c.name) === key(t.name)) || null; }
  const logoOf = (st, t) => t.logo || (club(st, t) || {}).logo || '';
  function gameIn(b, old, st) {
    old = old || {}; const v = (k, n) => clean(b[k] != null ? b[k] : old[k], n);
    return { opp: v('opp', 60), event: v('event', 80), date: dayOk(b.date) ? b.date : old.date || '', time: v('time', 12), call: v('call', 12), place: v('place', 80), address: v('address', 160),
      notes: text(b.notes != null ? b.notes : old.notes, 600), crew: (Array.isArray(b.crew) ? b.crew : old.crew || []).filter(id => st.crew.some(c => c.id === id)).slice(0, 8) };
  }
  /* plays from Play Cutter's playlist.json (or edited on the review screen) */
  function playsIn(list) {
    return (Array.isArray(list) ? list : []).slice(0, 500).map((p, i) => {
      const s = num(p.start, 0, 86400, 0), e = Math.max(s + .5, num(p.end, 0, 86400, s + 10)), o = { n: i + 1, s: +s.toFixed(2), e: +e.toFixed(2), q: clean(p.q, 6), down: clean(p.down, 20), label: clean(p.label, 80), kind: clean(p.kind, 10),
        who: (Array.isArray(p.players || p.who) ? p.players || p.who : []).slice(0, 12).map(x => clean(x, 20)).filter(Boolean), out: !!p.out, look: !!p.look };
      if (/^[\w-]{1,40}$/.test(p.play || '')) o.play = p.play; // demo games point at a sample clip
      return o;
    });
  }

  /* ---------- everything that can happen ---------- */
  function apply(st, a, me, now) {
    now = now || Date.now(); const mail = [];
    const no = error => ({ error }), staff = me && me.kind === 'staff', g = a.game && st.games.find(x => x.id === a.game), t = g ? st.teams[g.team] : a.team && st.teams[a.team];
    const log = (g, what) => { (g.log = g.log || []).push({ at: now, by: me.name || 'GameFilmNow', what }); if (g.log.length > 60) g.log.shift(); };
    const send = (g, t, key, to, subject, body) => { if (!to.length) return; const m = { at: now, game: g.id, key, to: to.map(p => ({ name: p.name, email: p.email })), subject, body }; mail.push(m); (g.mail = g.mail || []).push(m); };
    const news = t => (t.people || []).filter(p => p.can.includes('news')), checkers = t => (t.people || []).filter(p => p.can.includes('review'));
    if (!me) return no('Sign in first.');
    if (/^game_(?!new)|^film_/.test(a.act)) { if (!g || !t) return no('That game isn\'t here any more.'); if (!can('see', g, t, me)) return no('That game belongs to another team.'); }
    st.leagues = st.leagues || {};

    switch (a.act) {
    /* --- schedule --- */
    case 'game_new': {
      if (!t) return no('Pick a team.'); if (!staff && !(onTeam(t, me) && can('games', {}, t, me))) return no('Only GameFilmNow or the team\'s film people can add games.');
      const n = gameIn(a, null, st); if (!n.opp) return no('Who are they playing?'); if (!n.date) return no('Pick the date.');
      if (!n.address) { const pl = t.places.find(p => p.name === n.place); if (pl) n.address = pl.address; }
      if (!Array.isArray(a.crew) && t.films === 'gfn') n.crew = t.crew.slice(); if (!staff) n.crew = t.films === 'gfn' ? t.crew.slice() : [];
      const x = Object.assign({ id: newId('f'), team: t.id, stage: 'scheduled', plays: [], posted: {}, due: {}, log: [], mail: [] }, n); st.games.push(x); log(x, 'Added the game'); return { ok: true, id: x.id, mail };
    }
    case 'game_edit': {
      if (!staff && !(onTeam(t, me) && can('games', g, t, me))) return no('Only GameFilmNow or the team\'s film people can change games.');
      const n = gameIn(a, g, st); if (!n.opp || !n.date) return no('A game needs an opponent and a date.'); if (!staff) n.crew = g.crew;
      Object.assign(g, n); log(g, 'Changed the game details'); return { ok: true, id: g.id, mail };
    }
    /* who this game's sales go to. Leave it empty to go back to the usual rule */
    case 'game_pay': {
      if (!staff) return no('Only GameFilmNow sets who gets paid.'); const to = pickFrom(a.to, PAY, ''), p = payee(st, g);
      if ((to === 'away' || to === 'both') && p.guest) return no(`${p.awayName} ${/s$/i.test(p.awayName) ? 'aren\'t' : 'isn\'t'} on GameFilmNow yet, so they can't be paid. Set the team up first.`);
      if (to === 'league' && !p.league) return no('This team isn\'t in a league.');
      if (to) g.pay = to; else delete g.pay; const now2 = payee(st, g); log(g, (to ? 'Set who gets paid: ' : 'Back to the usual rule: ') + now2.names.join(' and ')); return { ok: true, id: g.id, mail };
    }
    case 'game_drop': {
      if (!staff) return no('Ask GameFilmNow to take a game off.'); if (g.posted.film || g.posted.rec) return no('This film is already posted. Take the film down first.');
      st.games = st.games.filter(x => x !== g); return { ok: true, mail };
    }
    /* --- film comes in --- */
    case 'film_link': {
      if (!can('upload', g, t, me)) return no(t.uploads === 'gfn' ? 'GameFilmNow\'s crew sends in the film for this team.' : 'You\'re not set up to send film for this team. Ask GameFilmNow to turn it on.');
      if (g.stage === 'posted') return no('This film is already posted.');
      const src = source(a.link); if (!src) return no('That isn\'t a link to a video. A YouTube link looks like youtu.be/… or youtube.com/watch?v=…');
      g.src = Object.assign(src, { at: now, by: me.name }); g.from = clean(me.email, 120); g.said = text(a.note, 600); g.stage = 'working'; g.step = 0; g.plays = []; delete g.okGfn; delete g.back; delete g.recReady;
      g.due = { film: now + t.hours.film * HOUR, rec: now + t.hours.rec * HOUR }; if (a.run) g.run = { from: now, ms: a.run }; else delete g.run;
      log(g, 'Sent in the film');
      if (t.tell.got) send(g, t, 'got', news(t), `We have your film: ${title(g, t)}`, `We're cutting the plays now. Film study should be ready by ${when(g.due.film)}, and the full game recording by ${when(g.due.rec)}. You don't need to do anything.`);
      return { ok: true, mail };
    }
    case 'film_step': {
      if (!staff) return no('Only GameFilmNow moves this along.'); if (g.stage !== 'working') return no('This film isn\'t being cut right now.');
      delete g.run; g.step = num(a.step, 0, steps(t).length - 1, 0); log(g, steps(t)[g.step].name); return { ok: true, mail };
    }
    case 'film_plays': {
      if (!staff) return no('Only GameFilmNow can add the plays.'); if (!g.src) return no('There\'s no film for this game yet.');
      const L = playsIn(a.plays); if (!L.length) return no('That file has no plays in it. Export again from Play Cutter and use playlist.json.');
      g.plays = L; g.stage = 'review'; delete g.run; delete g.okGfn; log(g, `Finished cutting: ${L.length} plays`);
      if (t.tell.check && t.reviews === 'team') send(g, t, 'check', checkers(t), `Ready to check: ${title(g, t)}`, `${L.length} plays are ready. Look them over and post when you're happy.`);
      return { ok: true, mail };
    }
    /* --- checking --- */
    case 'film_save': {
      if (!can('review', g, t, me)) return no('You\'re not set up to check this team\'s film.'); if (!['review', 'posted'].includes(g.stage)) return no('This film isn\'t ready to check yet.');
      const L = playsIn(a.plays); if (!L.length) return no('Something went wrong saving. Reload and try again.'); g.plays = L; return { ok: true, mail };
    }
    case 'film_back': {
      if (!can('review', g, t, me)) return no('You\'re not set up to check this team\'s film.'); if (g.stage !== 'review') return no('This film isn\'t waiting to be checked.');
      const why = text(a.note, 600); if (!why) return no('Say what needs fixing.'); g.back = { at: now, by: me.name, note: why }; delete g.okGfn;
      if (a.what === 'film') { if (!staff) return no('Tell us what\'s wrong and we\'ll sort out the film.'); g.stage = 'film'; g.plays = []; log(g, 'Asked for the film again: ' + why); if (g.from) send(g, t, 'back', [{ name: g.src && g.src.by, email: g.from }], `We need the film again: ${title(g, t)}`, why); delete g.src; }
      else if (!staff) { log(g, 'Asked GameFilmNow to fix: ' + why); g.fix = true; }
      else log(g, 'Note: ' + why);
      return { ok: true, mail };
    }
    case 'film_ok': {
      if (!staff) return no('This one is for GameFilmNow.'); if (g.stage !== 'review') return no('This film isn\'t waiting to be checked.');
      g.okGfn = { at: now, by: me.name }; delete g.back; delete g.fix; log(g, 'Checked it');
      if (t.tell.check) send(g, t, 'check', checkers(t), `Ready for you to post: ${title(g, t)}`, `We checked all ${g.plays.filter(p => !p.out).length} plays. Watch it, then press Post when you're happy.`);
      return { ok: true, mail };
    }
    case 'film_nudge': {
      if (!staff) return no('Only GameFilmNow sends reminders.'); const w = turn(g, t, me, now); if (g.nudged && now - g.nudged < 4 * HOUR) return no('They were just reminded. Give it a few hours.');
      const to = w.who === 'crew' ? st.crew.filter(c => (g.crew || []).includes(c.id)) : w.who === 'team' ? (t.people || []).filter(p => p.can.includes(stage(g, now) === 'film' ? 'upload' : 'review')) : [];
      if (!to.length) return no(w.who === 'crew' ? 'Nobody is assigned to this game.' : 'There\'s nobody to remind.'); g.nudged = now;
      send(g, t, 'nudge', to, `Still need you: ${title(g, t)}`, stage(g, now) === 'film' ? 'We don\'t have the film from this game yet. Open your games and paste the link.' : 'The film is ready. Give it a quick look and press Post.'); log(g, 'Reminded ' + to.map(p => p.name).join(' and '));
      return { ok: true, mail };
    }
    case 'film_rec': {
      if (!staff) return no('Only GameFilmNow edits the recording.'); g.recReady = a.on !== false; log(g, g.recReady ? 'Finished the full recording' : 'Reopened the full recording'); return { ok: true, mail };
    }
    case 'film_post': {
      if (!can('review', g, t, me)) return no(t.reviews === 'both' && !g.okGfn ? 'GameFilmNow checks this one first.' : 'You\'re not set up to post this team\'s film.');
      if (g.stage !== 'review' && g.stage !== 'posted') return no('This film isn\'t ready to post.');
      const film = !!a.film && !g.posted.film, rec = !!a.rec && !g.posted.rec; if (!film && !rec) return no('Pick what to post.'); if (rec && !g.recReady) return no('The full recording is still being edited.');
      const live = g.plays.filter(p => !p.out); if (film && !live.length) return no('Every play is taken out. Put some back first.');
      if (film) { g.posted.film = now; g.stage = 'posted'; } if (rec) g.posted.rec = now; g.posted.by = me.name; delete g.back; delete g.fix;
      const what = [film && `film study (${live.length} plays)`, rec && 'the full game recording'].filter(Boolean).join(' and '); log(g, 'Posted ' + what);
      if (t.tell.posted) send(g, t, 'posted', news(t), `Your film is up: ${title(g, t)}`, `${what[0].toUpperCase() + what.slice(1)} ${film && rec ? 'are' : 'is'} ready to watch.`);
      return { ok: true, mail, families: !!t.families };
    }
    case 'film_down': {
      if (!staff && !can('review', g, t, me)) return no('You\'re not set up to do this.'); if (!g.posted.film && !g.posted.rec) return no('Nothing is posted.');
      g.posted = {}; g.stage = 'review'; log(g, 'Took the film down'); return { ok: true, mail };
    }
    /* --- teams + crew --- */
    case 'team_save': {
      if (a.create && !staff) return no('Only GameFilmNow can add a team.');
      if (!a.create && !t) return no('That team isn\'t here any more.');
      let b = a.data || {};
      if (!staff) { if (!onTeam(t, me) || !(allowed(t, me, 'review') || me.head)) return no('Only the team\'s film people can change this.'); b = { people: b.people, places: b.places }; // a team runs its own people and fields; the plan is ours
        if (b.people && !b.people.some(p => (p.can || []).includes('review')) && t.reviews !== 'gfn') return no('Somebody has to be able to check and post.'); }
      const x = team(b, a.create ? null : t); if (!x.name) return no('What\'s the team called?');
      if (a.create) { if (!x.id) return no('What\'s the team called?'); if (st.teams[x.id]) return no('There\'s already a team with that name and squad.'); }
      if (x.reviews !== 'gfn' && !x.people.some(p => p.can.includes('review'))) return no('This team posts its own film, so somebody on the team has to have "Check and post" turned on.');
      if (x.uploads === 'team' && !x.people.some(p => p.can.includes('upload'))) return no('This team sends in its own film, so somebody on the team has to have "Send in film" turned on.');
      st.teams[x.id] = x; return { ok: true, id: x.id, mail };
    }
    /* --- leagues: the league, then every team in it at once --- */
    case 'league_save': {
      if (!staff) return no('Only GameFilmNow can set up a league.'); const old = a.create ? null : st.leagues[a.league]; if (!a.create && !old) return no('That league isn\'t here any more.');
      const x = league(a.data || {}, old); if (!x.name || !x.id) return no('What\'s the league called?'); if (a.create && st.leagues[x.id]) return no('There\'s already a league with that name.');
      if (x.starts && x.ends && x.ends < x.starts) return no('The last day of the season is before the first day.');
      st.leagues[x.id] = x; if (old && old.name !== x.name) Object.values(st.teams).forEach(t => { if (t.lg === x.id) t.league = x.name; }); return { ok: true, id: x.id, mail };
    }
    case 'league_teams': {
      if (!staff) return no('Only GameFilmNow can add teams.'); const lg = st.leagues[a.league]; if (!lg) return no('That league isn\'t here any more.');
      const want = (Array.isArray(a.teams) ? a.teams : []).slice(0, 400), made = [], had = [], d = lg.defaults; if (!want.length) return no('Tick at least one team.');
      for (const w of want) {
        const c = lg.clubs.find(x => key(x.name) === key(w.club)), dv = lg.divs.find(x => key(x.name) === key(w.div)), grp = dv && (dv.groups.find(n => key(n) === key(w.grp)) || '');
        if (!c || !dv || (w.grp && !grp)) return no(`${clean(w.club, 60) || 'A club'} ${clean(w.div, 12)} isn't in this league. Add the club and the division first.`);
        const squad = [dv.name, grp].filter(Boolean).join(' '), same = Object.values(st.teams).find(t => key(label(t)) === key(c.name + ' ' + squad));
        if (same) { if (!same.lg && (!same.league || key(same.league) === key(lg.name))) Object.assign(same, { lg: lg.id, league: lg.name, div: dv.name, grp }); had.push(same.id); continue; } // made by hand earlier: it joins the league as it is
        const x = team({ name: c.name, squad, city: lg.city, league: lg.name, lg: lg.id, div: dv.name, grp, c1: c.c1 || undefined, c2: c.c2 || undefined, plan: d.plan, films: d.films, uploads: d.uploads, tags: d.tags, reviews: d.reviews,
          crew: d.crew, places: d.places, hours: d.hours, tell: d.tell, families: d.families, access: { ends: lg.ends, extra: d.access.extra, after: d.access.after } });
        if (!x.id) return no('A club has no name.'); if (st.teams[x.id]) x.id = x.id.slice(0, 33) + '-' + newId('').slice(0, 5); // two long names that shorten to the same address
        st.teams[x.id] = x; made.push(x.id);
      }
      return { ok: true, id: lg.id, made, had, mail };
    }
    case 'crew_save': {
      if (!staff) return no('Only GameFilmNow can change the crew.');
      const old = st.crew.find(c => c.id === (a.data || {}).id), d = a.data || {}, x = { id: old ? old.id : newId('c'), name: clean(d.name, 60), email: clean(d.email, 120).toLowerCase(), phone: clean(d.phone, 30), city: clean(d.city, 60), off: !!d.off };
      if (!x.name) return no('What\'s their name?'); if (!emailOk(x.email)) return no('Add their email. It\'s how they sign in and see their games.');
      if (old) Object.assign(old, x); else st.crew.push(x); return { ok: true, id: x.id, mail };
    }
    case 'howto_save': {
      if (!staff) return no('Only GameFilmNow can change the how-to videos.');
      st.howto = (Array.isArray(a.data) ? a.data : []).slice(0, 12).map(h => ({ title: clean(h.title, 80), text: text(h.text, 400), url: h.url ? (source(h.url) || {}).url || '' : '' })).filter(h => h.title); return { ok: true, mail };
    }
    }
    return no('Unknown action.');
  }

  function when(ts) { return new Date(ts).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }); }

  /* only what this person should see. Teams never see other teams, crew never see customer contacts */
  function view(st, me) {
    if (me.kind === 'staff') return st;
    const games = st.games.filter(g => can('see', g, st.teams[g.team] || {}, me)), ids = new Set(games.map(g => g.team).concat(me.kind === 'team' ? me.teams : []));
    const teams = {}; ids.forEach(id => { const t = st.teams[id]; if (!t) return; const x = Object.assign({}, t); delete x.note; if (me.kind === 'crew') { x.people = t.people.filter(p => p.can.includes('upload') || p.can.includes('review')).slice(0, 2).map(p => ({ id: p.id, name: p.name, job: p.job, phone: p.phone, can: [] })); } teams[id] = x; });
    const near = new Set(games.flatMap(g => g.crew || []));
    Object.values(teams).forEach(x => { const c = !x.logo && club(st, x); if (c && c.logo) x.clubLogo = c.logo; }); // shown as the team's badge, never saved as the team's own
    /* a team's own people see who their game's sales go to (worked out here, because they can't see the other team). The crew never does */
    return { teams, howto: st.howto, crew: st.crew.filter(c => near.has(c.id)).map(c => ({ id: c.id, name: c.name, phone: me.kind === 'crew' || me.kind === 'team' ? c.phone : '' })),
      games: games.map(g => { const x = Object.assign({}, g); delete x.from; delete x.pay; if (me.kind === 'team' && onTeam(st.teams[g.team] || {}, me)) x.payee = payee(st, g);
        x.mail = (g.mail || []).filter(m => m.to.some(p => p.email && p.email === (me.email || '').toLowerCase())).map(m => ({ at: m.at, key: m.key, subject: m.subject, body: m.body })); return x; }) };
  }

  /* "Sat Sep 12, 10:00 AM vs Auburndale Rams, Bryant Stadium" → a game. One per line; anything it can't read comes back with a reason */
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function schedule(text, now) {
    const today = new Date(now || Date.now()), pad = n => String(n).padStart(2, '0');
    return String(text || '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 60).map(line => {
      let l = ' ' + line.replace(/\s+/g, ' ') + ' ', date = '', time = '', m;
      if ((m = l.match(/\b(20\d\d)-(\d\d?)-(\d\d?)\b/))) date = [m[1], pad(m[2]), pad(m[3])];
      else if ((m = l.match(/\b(\d\d?)\/(\d\d?)(?:\/(\d{2,4}))?\b/))) date = [m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : '', pad(m[1]), pad(m[2])];
      else if ((m = l.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d\d?)(?:st|nd|rd|th)?(?:,? (20\d\d))?\b/i))) date = [m[3] || '', pad(MON.indexOf(m[1].toLowerCase()) + 1), pad(m[2])];
      if (date) { l = l.replace(m[0], ' '); if (!date[0]) { date[0] = today.getFullYear(); if (new Date(date.join('-') + 'T23:59') < today - 60 * DAY) date[0]++; } date = +date[1] >= 1 && +date[1] <= 12 && +date[2] >= 1 && +date[2] <= 31 ? date.join('-') : ''; }
      if ((m = l.match(/\b(\d\d?)(?::(\d\d))? ?([ap])\.?m\.?(?![a-z])/i))) { time = `${m[1]}:${m[2] || '00'} ${m[3].toUpperCase()}M`; l = l.replace(m[0], ' '); }
      else if ((m = l.match(/\b(\d\d?):(\d\d)\b/))) { const h = +m[1]; time = `${h % 12 || 12}:${m[2]} ${h >= 12 || h < 8 ? 'PM' : 'AM'}`; l = l.replace(m[0], ' '); }
      l = l.replace(/\b(mon|tues?|wed(nes)?|thu(rs?)?|fri|sat(ur)?|sun)(day)?\b\.?/ig, ' ');
      m = l.match(/(?:^|[\s,–-])(vs?\.?|versus|at|@)\s+(.+)$/i); const away = m && /^(at|@)$/i.test(m[1]); let rest = (m ? m[2] : l).split(/\s*,\s*|\s+[–-]\s+|\s+(?:at|@)\s+/i).map(x => x.replace(/^[\s,–-]+|[\s,–-]+$/g, '')).filter(Boolean);
      const g = { line, date, time, opp: clean(rest[0], 60), place: clean(rest.slice(1).join(', '), 80), away: !!away };
      g.why = !g.date ? 'No date found' : !g.opp ? 'No opponent found' : ''; return g;
    });
  }

  return { schedule, family, reel, PLANS, WHO, CAN, TELL, STEPS, STAGES, DIVS, PAY, HOUR, DAY, source, kickoff, stage, steps, progress, can, turn, summary, access, team, league, plays: playsIn, apply, view, label, title, slug, key, emailOk, person,
    oppParts, rival, guest, guests, payee, payLine, payWhy, club, logoOf };
});
