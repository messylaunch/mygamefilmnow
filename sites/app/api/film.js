/* /api/film — film coming in, being cut, checked and posted; team setup; crew. The rules live in assets/filmflow.js
   (shared with the demo). Stored as one JSON document, db/filmdesk.json.
   GET  ?status=1  (anyone)  → { games, teams }  "is my film ready?" for families, and the teams that have a page. No links, no names of people.
   GET  ?watch=ID  (that team's people, and families with a player or a pass on it, while the team's film is open)  → { film }
   GET             (staff / crew / team)  → { me, teams, games, crew, howto }  only what that person may see
   POST {act,…}    (staff / crew / team)  → the same, plus { ok, id?, mail:[{subject,to}] }
   POST {act:'person_link', team, person}  (staff) → { url }  a private link for one person on a team, no password needed

   Who's calling: a staff sign-in, a person's private link, or a customer account that staff made a coach. */
const L = require('./_lib');
const D = require('./_db');
const F = require('../assets/filmflow');
const SITE = 'https://app.mygamefilmnow.com';
const EMPTY = () => ({ teams: {}, games: [], crew: [], howto: [] });

async function who(req, st) {
  const staff = await L.caller(req);
  if (staff) {
    if (staff.role !== 'uploader') return { kind: 'staff', name: staff.name, email: staff.email };
    const c = st.crew.find(x => x.email === String(staff.email).toLowerCase());
    return { kind: 'crew', id: c ? c.id : '-', name: staff.name, email: staff.email };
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

const open = st => ({
  teams: Object.values(st.teams).filter(t => t.on).map(t => ({ id: t.id, name: t.name, squad: t.squad, city: t.city, league: t.league, c1: t.c1, c2: t.c2, logo: t.logo })),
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
      return L.send(res, 200, { url: `${SITE}/film.html#k=${L.sign({ k: 'f', team: t.id, p: p.id, exp: Date.now() + 400 * F.DAY })}` });
    }
    delete b.run; // the sped-up clock is for the demo only
    const r = F.apply(st, b, me);
    if (r.error) return L.send(res, 400, { error: r.error });
    await Promise.all(r.mail.map(async m => {
      const done = await Promise.all(m.to.filter(p => p.email).map(p => L.forward('film_update', { type: m.key, name: p.name, email: p.email, subject: m.subject, message: m.body, link: `${SITE}/film.html#g=${m.game}` })));
      m.how = !done.length ? 'no-email' : done.every(x => x === 'sent') ? 'sent' : done.includes('off') ? 'off' : 'failed';
    }));
    await L.writeDoc('filmdesk', st);
    return L.send(res, 200, answer({ ok: true, id: r.id, families: r.families, mail: r.mail.map(m => ({ subject: m.subject, how: m.how, to: m.to.map(p => ({ name: p.name })) })) }));
  } catch (e) { console.error(e); return L.send(res, 500, { error: 'Something went wrong on our side. Try again.' }); }
};
