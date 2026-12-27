/* /api/film — film coming in, being cut, checked and posted; team setup; crew. The rules live in assets/filmflow.js
   (shared with the demo). Stored as one JSON document, db/filmdesk.json.
   GET  ?status=1  (anyone)  → { games, teams, guests, logos }  "is my film ready?" for families, the teams that have a page, and the teams they played that
                               aren't on GameFilmNow yet (name, division, which games). No links, no names of people, nothing about who gets paid.
   GET  ?watch=ID  (that team's people, and families with a player or a pass on it, while the team's film is open)  → { film }
   GET             (staff / crew / team)  → { me, teams, games, crew, howto }  only what that person may see
   POST {act,…}    (staff / crew / team)  → the same, plus { ok, id?, mail:[{subject,to}] }
   POST {act:'league_save'|'league_teams'|'game_pay',…}  (staff, the same people who can add a team) → a league, all of its teams at once, who a game's sales go to
   POST {act:'person_link', team, person}  (staff) → { url }  a private link for one person on a team, no password needed
   Staff also get links: { <team>: { <person>: when their link was last made } } (the Staff Desk's "do people have their links?").
   What people do here goes in the staff activity log (L.audit), except saving plays while checking.

   Who's calling: a staff sign-in, a person's private link, or a customer account that staff made a coach. */
const L = require('./_lib');
const D = require('./_db');
const F = require('../assets/filmflow');
const SITE = 'https://app.mygamefilmnow.com';
const EMPTY = () => ({ teams: {}, games: [], crew: [], howto: [], links: {}, leagues: {} });
/* one line for the activity log: what was done, to what */
const SAY = { game_new: 'game-added', game_edit: 'game-changed', game_drop: 'game-removed', film_link: 'film-sent-in', film_step: 'film-step', film_plays: 'plays-added', film_back: 'film-sent-back', film_ok: 'film-checked',
  film_nudge: 'reminder-sent', film_rec: 'recording-ready', film_post: 'film-posted', film_down: 'film-taken-down', team_save: 'team-saved', crew_save: 'crew-saved', howto_save: 'howto-saved',
  game_pay: 'sales-set', league_save: 'league-saved', league_teams: 'league-teams-added' };
function logLine(b, r, st, about) {
  const g = st.games.find(x => x.id === (r.id || b.game)), t = g ? st.teams[g.team] : st.teams[r.id || b.team];
  if (b.act === 'team_save') return [b.create ? 'team-added' : 'team-saved', t ? F.label(t) : about, t && { plan: (F.PLANS[t.plan] || {}).name, people: t.people.length }];
  if (b.act === 'crew_save') return ['crew-saved', L.clean((b.data || {}).name, 60), null];
  if (b.act === 'howto_save') return ['howto-saved', '', { videos: st.howto.length }];
  if (b.act === 'league_save') { const lg = st.leagues[r.id] || {}; return [b.create ? 'league-added' : 'league-saved', lg.name || about, { divisions: (lg.divs || []).length, clubs: (lg.clubs || []).length }]; }
  if (b.act === 'league_teams') return ['league-teams-added', (st.leagues[r.id] || {}).name || about, { teams: (r.made || []).length, 'already there': (r.had || []).length || undefined }];
  if (b.act === 'game_pay') { const p = g && F.payee(st, g); return ['sales-set', g && t ? F.title(g, t) : about, p && { 'sales go to': p.names.join(' and '), how: p.set ? 'set by hand' : 'the usual rule' }]; }
  const more = b.act === 'film_plays' ? { plays: g.plays.length } : b.act === 'film_post' ? { film: b.film ? 'yes' : '', recording: b.rec ? 'yes' : '' } : b.act === 'film_back' ? { note: L.cleanText(b.note, 80), again: b.what === 'film' ? 'asked for the film again' : '' }
    : b.act === 'film_step' ? { step: (F.steps(t)[g.step] || {}).name } : b.act === 'film_rec' ? { ready: b.on !== false ? 'yes' : 'reopened' } : b.act === 'game_new' ? { date: g.date } : null;
  return [SAY[b.act] || b.act, g && t ? F.title(g, t) : about, more];
}

async function who(req, st) {
  const staff = await L.caller(req);
  if (staff) {
    if (staff.role !== 'uploader') return { kind: 'staff', name: staff.name, email: staff.email, role: staff.role };
    const c = st.crew.find(x => x.email === String(staff.email).toLowerCase());
    return { kind: 'crew', id: c ? c.id : '-', name: staff.name, email: staff.email, role: 'uploader' };
  }
  const key = L.verify(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  if (key && key.k === 'f') { // a private link: works as long as that person is still on the team
    const t = st.teams[key.team], p = t && t.people.find(x => x.id === key.p);
    return p ? { kind: 'team', name: p.name, email: p.email, teams: [t.id] } : null;
  }
  if (!D.configured()) return null;
  const c = await require('./account').customer(req).catch(() => null);
  if (!c || !['coach', 'league'].includes(c.a.role)) return null; // sign-up emails aren't checked, so an email alone never opens a team
  return { kind: 'team', name: c.a.name, email: c.a.email, teams: c.a.coach_of || [], head: true };
}

/* a club's logo is kept once on its league, so a league of 80 teams doesn't send the same picture 80 times */
function openTeams(st) {
  const logos = {}, teams = Object.values(st.teams).filter(t => t.on).map(t => {
    const x = { id: t.id, name: t.name, squad: t.squad, city: t.city, league: t.league, c1: t.c1, c2: t.c2, logo: t.logo, since: t.since }, c = !t.logo && F.club(st, t);
    if (c && c.logo) { x.logoOf = t.lg + '/' + F.key(c.name); logos[x.logoOf] = c.logo; } return x; });
  return { teams, logos };
}
const open = st => Object.assign(openTeams(st), {
  guests: F.guests(st),
  games: st.games.filter(g => g.src && st.teams[g.team] && st.teams[g.team].families && Date.now() - g.src.at < 30 * F.DAY).map(g => {
    const t = st.teams[g.team], p = F.progress(g, t);
    return { id: g.id, team: g.team, name: F.label(t), opp: g.opp, date: g.date, stage: g.stage, part: p.part, step: p.steps[Math.min(p.at, p.steps.length - 1)].name, due: g.due, posted: { film: g.posted.film, rec: g.posted.rec } };
  })
});

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    const st = Object.assign(EMPTY(), await L.readDoc('filmdesk', null));
    if (req.method === 'GET' && /[?&]status=1/.test(req.url)) { res.setHeader('Cache-Control', 'public, max-age=20'); return L.send(res, 200, open(st)); }
    const me = await who(req, st), wid = (req.url.match(/[?&]watch=([\w-]+)/) || [])[1];
    if (req.method === 'GET' && wid) {
      const g = st.games.find(x => x.id === wid), t = g && st.teams[g.team]; let no = '';
      if (!g || !t) return L.send(res, 404, { error: 'That film isn\'t here.' });
      if (me && F.can('see', g, t, me)) no = g.posted.film ? '' : 'This film isn\'t up yet.';
      else {
        const A = require('./account'), c = D.configured() ? await A.customer(req).catch(() => null) : null; if (!c) return L.send(res, 401, { error: 'Sign in to watch.' });
        no = F.family(g, t, await A.userOf(c.a));
      }
      return no ? L.send(res, 403, { error: no }) : L.send(res, 200, { film: F.reel(g, t) });
    }
    if (!me) return L.send(res, 401, { error: 'Sign in to see film.' });
    const answer = more => Object.assign({ me }, F.view(st, me), more);
    if (req.method === 'GET') return L.send(res, 200, answer());
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Method not allowed' });
    const b = await L.body(req);
    if (b.act === 'person_link') {
      const t = st.teams[b.team], p = t && t.people.find(x => x.id === b.person);
      if (me.kind !== 'staff' || !p) return L.send(res, 403, { error: 'Save the person first, then get their link.' });
      (st.links[t.id] = st.links[t.id] || {})[p.id] = Date.now(); await L.writeDoc('filmdesk', st);
      await L.audit(me, 'teams', 'link-made', p.name + ' · ' + F.label(t));
      return L.send(res, 200, { url: `${SITE}/film.html#k=${L.sign({ k: 'f', team: t.id, p: p.id, exp: Date.now() + 400 * F.DAY })}` });
    }
    delete b.run; // the sped-up clock is for the demo only
    const old = st.games.find(x => x.id === b.game), about = old && st.teams[old.team] ? F.title(old, st.teams[old.team]) : ''; // a removed game still gets its name in the log
    const r = F.apply(st, b, me);
    if (r.error) return L.send(res, 400, { error: r.error });
    await Promise.all(r.mail.map(async m => {
      const done = await Promise.all(m.to.filter(p => p.email).map(p => L.forward('film_update', { type: m.key, name: p.name, email: p.email, subject: m.subject, message: m.body, link: `${SITE}/film.html#g=${m.game}` })));
      m.how = !done.length ? 'no-email' : done.every(x => x === 'sent') ? 'sent' : done.includes('off') ? 'off' : 'failed';
    }));
    await L.writeDoc('filmdesk', st);
    if (b.act !== 'film_save') { const line = logLine(b, r, st, about); await L.audit(me, /^(team|crew|howto|league)_/.test(b.act) ? 'teams' : 'film', line[0], line[1], line[2]); }
    return L.send(res, 200, answer({ ok: true, id: r.id, made: r.made, had: r.had, families: r.families, mail: r.mail.map(m => ({ subject: m.subject, how: m.how, to: m.to.map(p => ({ name: p.name })) })) }));
  } catch (e) { console.error(e); return L.send(res, 500, { error: 'Something went wrong on our side. Try again.' }); }
};
module.exports.who = who; // api/intro.js: the same sign-ins open game-day intros
