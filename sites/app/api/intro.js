/* /api/intro — game-day intros: each team's roster for the broadcast, its lineups, and each player's intro card
   (a picture, a short clip, the player saying their name, three fun facts, three shoutouts).
   Stored as one JSON document per team (db/intro-<team>.json); pictures, clips and voices as files under intro/.

   THE RULE: nothing about a player goes on air until a parent says yes. A change by the player, a coach or staff
   waits ("pending"). Only the approved card ("live") is ever sent to the broadcast. Staff and coaches can take a
   card OFF the air, never put one on.

   Who's calling (Authorization: Bearer …):
     staff / camera crew / a team's people (their film link or coach account)  — same as /api/film
     a player's link  {k:'ik'}   may change the card → it waits for the parent
     a parent's link  {k:'ip'}   may change and approve the card
     a family account that owns the player — may change it; approving needs the parent PIN

   GET  ?teams=a,b                 (staff / crew / team people) → { teams:[ package ] }   approved cards only: what OBS pulls
   GET  ?mine=1                    (anyone signed in)           → { kind, teams: [ids] | '*' } the teams this sign-in can set up
   GET  ?team=ID&manage=1          (staff / crew / that team)   → package + status of every card, for the coach's page
   GET  ?team=ID&card=SLUG         (anyone who may change that card) → { team, player, live, pending, note, off, role, pin }
   GET  ?file=NAME                 (anyone with the address)    → the picture, clip or voice
   PUT  ?team=&slug=&kind=photo|video|audio   raw file, max 4 MB → { url }
   POST { act:'roster_save', team, roster:[{slug?,name,num,pos}] }      (staff / crew / that team)
   POST { act:'presets_save', team, presets, show }                     (staff / crew / that team)
   POST { act:'link', team, slug, as:'parent'|'player', fresh? }        (staff / crew / that team) → { url }; fresh: the old links stop working
   POST { act:'card_save', team, slug, card, approve?, pin? }           → waits for the parent, unless a parent approves it here
   POST { act:'card_ok' | 'card_no', team, slug, note?, pin? }          (a parent)
   POST { act:'card_off', team, slug, pin? }                            (a parent, staff, crew, that team) → off the air
   POST { act:'pin_set', pin, password }                                (a family account) the parent PIN */
const crypto = require('crypto');
const L = require('./_lib');
const D = require('./_db');
const F = require('../assets/filmflow');

const SITE = 'https://app.mygamefilmnow.com', DAY = 864e5, MAX = 4 * 1024 * 1024, MAXF = 70, MAXS = 40, MAXP = 99;
const KINDS = { photo: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }, video: { 'video/mp4': 'mp4', 'video/webm': 'webm' }, audio: { 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/webm': 'weba' } };
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', weba: 'audio/webm' };
const FILE = /^([a-z0-9_-]{1,60})\.([a-z0-9-]{1,80})\.(photo|video|audio)\.([a-f0-9]{20})\.(jpg|png|webp|mp4|webm|wav|mp3|m4a|weba)$/, OURS = /^\/api\/intro\?file=([\w.-]+)$/;
const idOf = s => L.clean(s, 60).replace(/[^a-z0-9_-]/gi, ''), slugOk = s => /^[a-z0-9-]{1,80}$/.test(s || '');
const EMPTY = () => ({ roster: [], presets: {}, show: {}, cards: {}, links: {}, rev: {} });
const SHOW = { speed: 1.25, look: 'full', intro: true, outro: true, sfx: true };

/* is this really the kind of file it says it is? (the first bytes) */
function looks(buf, ext) {
  const s = (a, b) => buf.subarray(a, b).toString('latin1');
  if (ext === 'jpg') return buf[0] === 0xff && buf[1] === 0xd8;
  if (ext === 'png') return s(1, 4) === 'PNG';
  if (ext === 'webp') return s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP';
  if (ext === 'wav') return s(0, 4) === 'RIFF' && s(8, 12) === 'WAVE';
  if (ext === 'mp4' || ext === 'm4a') return s(4, 8) === 'ftyp';
  if (ext === 'webm' || ext === 'weba') return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  if (ext === 'mp3') return s(0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
  return false;
}

/* words on air: short, kind, and nothing that points at a kid. Keep in step with assets/intros.js */
const BAD = /\b(f+u+c+k+\w*|sh[i1]+t+\w*|b[i1]tch\w*|a+ss+hole|dumb ?ass|damn|hell|crap|retard\w*|stupid|idiot|loser|sucks?|trash|garbage|ugly|kill|hate|sexy|hot girl|drunk|beer|weed|vape)\b/i;
const LINK = /(https?:\/\/|www\.|\.(com|net|org|gg|tv|io)\b|@[a-z0-9_.]{3,}|\b(snap|snapchat|insta|instagram|tiktok|ig|discord|cashapp|venmo)\b)/i, PHONE = /(\d[\s().-]?){7,}/;
function check(t, max) {
  t = L.clean(t, 300).replace(/\s+/g, ' '); if (!t) return { ok: true, text: '' };
  if (t.length > max) return { ok: false, why: 'Keep it under ' + max + ' letters.' };
  if (PHONE.test(t)) return { ok: false, why: 'No phone numbers.' }; if (LINK.test(t)) return { ok: false, why: 'No links or social media names.' };
  if (BAD.test(t)) return { ok: false, why: 'Keep it kind. Pick different words.' }; return { ok: true, text: t };
}
/* only a file that was sent here for this same player */
const ours = (u, team, slug, kind) => { const m = OURS.exec(String(u || '')), f = m && FILE.exec(m[1]); return f && f[1] === team && f[2] === slug && f[3] === kind ? m[1] : ''; };
function tidy(card, team, slug) {
  const out = { photo: '', video: '', audio: '', facts: [], shouts: [] }; card = card || {};
  for (const k of ['photo', 'video', 'audio']) { if (card[k] && !ours(card[k], team, slug, k)) return { error: 'Add that ' + (k === 'audio' ? 'recording' : k === 'video' ? 'clip' : 'picture') + ' again.' }; out[k] = card[k] || ''; }
  for (const k of ['facts', 'shouts']) for (const v of (Array.isArray(card[k]) ? card[k] : []).slice(0, 3)) { const r = check(v, k === 'facts' ? MAXF : MAXS); if (!r.ok) return { error: r.why }; if (r.text) out[k].push(r.text); }
  return { card: out };
}
const bare = c => c ? { photo: c.photo || '', video: c.video || '', audio: c.audio || '', facts: c.facts || [], shouts: c.shouts || [] } : null;
const same = (a, b) => JSON.stringify(bare(a)) === JSON.stringify(bare(b));
const blank = c => !c || !(c.photo || c.video || c.audio || (c.facts || []).length || (c.shouts || []).length);
const files = c => c ? ['photo', 'video', 'audio'].map(k => (OURS.exec(c[k] || '') || [])[1]).filter(Boolean) : [];
/* a file nobody points at any more is thrown away */
async function sweep(before, cd) { const keep = new Set(files(cd.live).concat(files(cd.pending))); for (const f of before) if (!keep.has(f)) await L.del('intro/' + f).catch(() => {}); }

function slugify(name, num, taken) {
  let s = L.clean(name, 80).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'player';
  if (taken.has(s)) s += '-' + (num !== '' && num != null ? num : crypto.randomBytes(2).toString('hex'));
  while (taken.has(s)) s += 'x'; return s;
}
function cleanRoster(list, old) {
  const taken = new Set(), known = new Set((old || []).map(r => r.slug)), out = [];
  for (const r of (Array.isArray(list) ? list : []).slice(0, MAXP)) {
    const name = L.clean(r && r.name, 60); if (!name) continue;
    const n = parseInt(r.num, 10), num = Number.isFinite(n) && n >= 0 && n <= 99 ? n : '';
    const slug = slugOk(r.slug) && known.has(r.slug) && !taken.has(r.slug) ? r.slug : slugify(name, num, new Set([...taken, ...known]));
    taken.add(slug); out.push({ slug, name, num, pos: L.clean(r.pos, 4).toUpperCase().replace(/[^A-Z]/g, '') });
  }
  return out;
}
function cleanPresets(p, roster) {
  const has = new Set(roster.map(r => r.slug)), pick = v => [...new Set((Array.isArray(v) ? v : []).filter(s => has.has(s)))].slice(0, MAXP), out = {}; p = p || {};
  for (const k of ['all', 'offense', 'defense', 'special']) { const v = pick(p[k]); if (v.length) out[k] = v; }
  out.custom = (Array.isArray(p.custom) ? p.custom : []).slice(0, 8).map(c => ({ id: idOf(c && c.id).slice(0, 20) || 'g' + crypto.randomBytes(3).toString('hex'), name: L.clean(c && c.name, 24), slugs: pick(c && c.slugs) })).filter(c => c.name && !check(c.name, 24).why);
  return out;
}
function cleanShow(s) { s = s || {}; return { speed: [1, 1.25, 1.5].includes(+s.speed) ? +s.speed : 1.25, look: ['full', 'side', 'bar'].includes(s.look) ? s.look : 'full', intro: s.intro !== false, outro: s.outro !== false, sfx: s.sfx !== false }; }

/* what a broadcast needs to know about a team */
function teamOf(st, t, brands) {
  const b = brands[t.id] || {};
  return { id: t.id, name: t.name, squad: t.squad, city: t.city, c1: b.c1 || t.c1, c2: b.c2 || t.c2, logo: b.logo || F.logoOf(st, t) || '', art: { img: b.photo || '', video: b.video || '' } };
}
function pack(st, t, doc, brands) {
  const p = teamOf(st, t, brands);
  p.show = Object.assign({}, SHOW, doc.show); p.presets = doc.presets || {};
  p.roster = doc.roster.map(r => { const cd = doc.cards[r.slug] || {}; return Object.assign({}, r, { intro: cd.live && !cd.off ? bare(cd.live) : null }); });
  return p;
}

/* the parent PIN on a family account: four numbers, five wrong tries locks it for 15 minutes */
async function pinCheck(a, pin) {
  if (!a.parent_pin_hash) return { no: 'Make a parent PIN first.', code: 'pin_none' };
  if (a.parent_pin_locked_until && new Date(a.parent_pin_locked_until) > new Date()) return { no: 'Too many wrong tries. Wait 15 minutes, then try again.', code: 'pin_locked' };
  if (/^\d{4}$/.test(String(pin || '')) && L.checkPw(String(pin), { salt: a.parent_pin_salt, hash: a.parent_pin_hash })) { if (a.parent_pin_fails) await D.q(`UPDATE accounts SET parent_pin_fails=0, parent_pin_locked_until=NULL WHERE id=$1`, [a.id]); return { ok: true }; }
  const n = (a.parent_pin_fails || 0) + 1;
  await D.q(`UPDATE accounts SET parent_pin_fails=$2, parent_pin_locked_until=$3 WHERE id=$1`, [a.id, n >= 5 ? 0 : n, n >= 5 ? new Date(Date.now() + 15 * 60000) : null]);
  return { no: 'That\'s not the parent PIN.', code: 'pin_bad' };
}

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    const q = new URL(req.url, 'http://x').searchParams;

    /* ---- a picture, a clip or a voice ---- */
    if (req.method === 'GET' && q.get('file')) {
      const f = FILE.exec(q.get('file')); if (!f) return L.send(res, 404, { error: 'No such file.' });
      const r = await L.get('intro/' + f[0], { access: 'private' }).catch(() => null); if (!r || r.statusCode !== 200) return L.send(res, 404, { error: 'No such file.' });
      const buf = Buffer.from(await new Response(r.stream).arrayBuffer()), rg = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      res.setHeader('Content-Type', TYPES[f[5]]); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Accept-Ranges', 'bytes'); res.setHeader('X-Robots-Tag', 'noindex');
      if (rg && +rg[1] < buf.length) { // iPhones only play a clip that can be sent in pieces
        const a = +rg[1], b = Math.min(buf.length - 1, rg[2] ? +rg[2] : buf.length - 1);
        if (b >= a) { res.statusCode = 206; res.setHeader('Cache-Control', 'private, max-age=86400'); res.setHeader('Content-Range', `bytes ${a}-${b}/${buf.length}`); res.setHeader('Content-Length', b - a + 1); return res.end(buf.subarray(a, b + 1)); }
      }
      res.statusCode = 200; res.setHeader('Cache-Control', 'private, max-age=31536000, immutable'); res.setHeader('Content-Length', buf.length); return res.end(buf);
    }

    const st = Object.assign({ teams: {}, games: [], crew: [], links: {}, leagues: {} }, await L.readDoc('filmdesk', null));
    const me = await require('./film').who(req, st).catch(() => null); // staff, camera crew, or a team's people
    const key = L.verify(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    const link = key && (key.k === 'ip' || key.k === 'ik') ? key : null;
    const mine = id => !!me && (me.kind !== 'team' || (me.teams || []).includes(id));
    const load = async id => Object.assign(EMPTY(), await L.readDoc('intro-' + id, null));
    const brands = () => L.readDoc('brands', {});

    /* ---- who am I here: which teams this sign-in can set up ('*' = every team) ---- */
    if (req.method === 'GET' && q.get('mine')) return L.send(res, me ? 200 : 401, me ? { name: me.name || '', kind: me.kind, teams: me.kind === 'team' ? (me.teams || []).filter(id => st.teams[id]) : '*' } : { error: 'Sign in to set up intros.' });

    /* ---- what OBS pulls: approved cards only ---- */
    if (req.method === 'GET' && q.get('teams')) {
      if (!me) return L.send(res, 401, { error: 'Sign in to pull rosters.' });
      const ids = q.get('teams').split(',').map(idOf).filter(Boolean).slice(0, 4), B = await brands(), out = [];
      for (const id of ids) { const t = st.teams[id]; if (t) out.push(pack(st, t, await load(id), B)); }
      return L.send(res, 200, { teams: out });
    }

    const b = req.method === 'POST' ? await L.body(req) : {};
    const team = idOf(req.method === 'POST' ? b.team : q.get('team')), slug = String((req.method === 'POST' ? b.slug : q.get('slug') || q.get('card')) || '');

    /* ---- the parent PIN ---- */
    if (req.method === 'POST' && b.act === 'pin_set') {
      const c = D.configured() ? await require('./account').customer(req).catch(() => null) : null;
      if (!c) return L.send(res, 401, { error: 'Sign in to your family account first.' });
      if (!/^\d{4}$/.test(String(b.pin || ''))) return L.send(res, 400, { error: 'The PIN is four numbers.' });
      if (c.a.pw_kind !== 'scrypt' || !L.checkPw(b.password || '', { salt: c.a.pw_salt, hash: c.a.pw_hash })) return L.send(res, 400, { error: 'That\'s not the account password. Only the parent can set the PIN.' });
      const h = L.hashPw(String(b.pin));
      await D.q(`UPDATE accounts SET parent_pin_hash=$2, parent_pin_salt=$3, parent_pin_fails=0, parent_pin_locked_until=NULL WHERE id=$1`, [c.a.id, h.hash, h.salt]);
      await D.q(`INSERT INTO audit_log(who, action, target) VALUES($1,'parent-pin-set',$2)`, [c.a.id, c.a.email]).catch(() => {});
      return L.send(res, 200, { ok: true });
    }

    const t = st.teams[team];
    if (!team || !t) return L.send(res, 404, { error: 'That team isn\'t set up on GameFilmNow yet.' });
    const doc = await load(team);
    /* write only the part this request changed, onto the newest copy, then look that it stuck: two families saving at the same moment must not undo each other */
    const J = JSON.stringify, save = async part => {
      for (let i = 0; i < 4; i++) {
        const now = await load(team);
        if (part === 'card') now.cards[slug] = doc.cards[slug];
        else if (part === 'roster') { now.roster = doc.roster; now.presets = doc.presets; for (const k of Object.keys(now.cards)) if (!doc.cards[k]) delete now.cards[k]; for (const k of Object.keys(now.links)) if (!(k in doc.links)) delete now.links[k]; Object.assign(now.rev, doc.rev); }
        else if (part === 'presets') { now.presets = doc.presets; now.show = doc.show; }
        else if (part === 'link') { if (doc.links[slug]) now.links[slug] = doc.links[slug]; now.rev[slug] = doc.rev[slug] || 0; }
        await L.writeDoc('intro-' + team, now);
        const got = await load(team);
        if (part === 'card' ? J(got.cards[slug]) === J(doc.cards[slug]) : part === 'roster' ? J(got.roster) === J(doc.roster) : part === 'presets' ? J([got.presets, got.show]) === J([doc.presets, doc.show]) : (got.rev[slug] || 0) === (doc.rev[slug] || 0) && (got.links[slug] || 0) === (doc.links[slug] || 0)) return;
      }
      throw new Error('intro save did not stick: ' + team);
    };

    /* ---- the coach's page ---- */
    if (req.method === 'GET' && q.get('manage')) {
      if (!mine(team)) return L.send(res, me ? 403 : 401, { error: me ? 'That\'s not one of your teams.' : 'Sign in to set up intros.' });
      const p = pack(st, t, doc, await brands()); p.status = {};
      doc.roster.forEach(r => { const cd = doc.cards[r.slug] || {}; p.status[r.slug] = { live: !blank(cd.live) && !cd.off, pending: !!cd.pending, off: !!cd.off, note: cd.note || '', by: (cd.pending || {}).by || '', link: doc.links[r.slug] || 0 }; });
      p.can = { edit: true }; return L.send(res, 200, p);
    }
    if (req.method === 'POST' && (b.act === 'roster_save' || b.act === 'presets_save' || b.act === 'link')) {
      if (!mine(team)) return L.send(res, me ? 403 : 401, { error: me ? 'That\'s not one of your teams.' : 'Sign in to set up intros.' });
      if (b.act === 'roster_save') {
        const was = doc.roster; doc.roster = cleanRoster(b.roster, doc.roster); doc.presets = cleanPresets(doc.presets, doc.roster);
        const bad = doc.roster.map(r => check(r.name, 60)).find(r => !r.ok); if (bad) return L.send(res, 400, { error: bad.why });
        /* a player who comes off the roster: their card and files are deleted and their private links stop working */
        const gone = was.filter(r => !doc.roster.some(x => x.slug === r.slug)), dead = [];
        for (const g of gone) { const c = doc.cards[g.slug]; if (c) { dead.push(...files(c.live), ...files(c.pending)); delete doc.cards[g.slug]; } delete doc.links[g.slug]; doc.rev[g.slug] = (doc.rev[g.slug] || 0) + 1; }
        await save('roster'); for (const f of dead) await L.del('intro/' + f).catch(() => {});
        await L.audit(me, 'intros', 'roster-saved', F.label(t), { players: doc.roster.length, removed: gone.length });
        return L.send(res, 200, { ok: true, roster: doc.roster });
      }
      if (b.act === 'presets_save') {
        doc.presets = cleanPresets(b.presets, doc.roster); if (b.show) doc.show = cleanShow(b.show);
        await save('presets'); await L.audit(me, 'intros', 'lineups-saved', F.label(t));
        return L.send(res, 200, { ok: true });
      }
      const r = doc.roster.find(x => x.slug === slug); if (!r) return L.send(res, 404, { error: 'Save the roster first, then get the link.' });
      const as = b.as === 'player' ? 'ik' : 'ip', host = String(req.headers['x-forwarded-host'] || req.headers.host || ''), site = /^(app\.mygamefilmnow\.com|gamefilmnow-app\.vercel\.app|gamefilmnow-[a-z0-9-]+-messylaunchs-projects\.vercel\.app)$/.test(host) ? 'https://' + host : SITE;
      /* fresh: the links made before stop working (one went to the wrong person, say) */
      if (b.fresh) doc.rev[slug] = (doc.rev[slug] || 0) + 1;
      if (as === 'ip') doc.links[slug] = Date.now();
      if (b.fresh || as === 'ip') await save('link');
      await L.audit(me, 'intros', b.fresh ? 'links-replaced' : as === 'ip' ? 'parent-link-made' : 'player-link-made', r.name + ' · ' + F.label(t));
      return L.send(res, 200, { url: `${site}/intro.html#k=${L.sign({ k: as, team, slug, v: doc.rev[slug] || 0, exp: Date.now() + 200 * DAY })}` });
    }

    /* ---- one player's card ---- */
    if (!slugOk(slug)) return L.send(res, 400, { error: 'Which player?' });
    const onRoster = doc.roster.find(x => x.slug === slug);
    /* who is this, for this card? a parent's link, a player's link, the family account, or the team's people */
    let role = '', acct = null;
    if (link && link.team === team && link.slug === slug && (link.v || 0) === (doc.rev[slug] || 0)) role = link.k === 'ip' ? 'parent' : 'player';
    else if (mine(team)) role = 'coach';
    else if (D.configured()) {
      const c = await require('./account').customer(req).catch(() => null);
      const kid = c && await D.one(`SELECT slug, display_name FROM players WHERE parent_account_id=$1 AND slug=$2 AND team_id=$3`, [c.a.id, slug, team]);
      if (kid) { role = 'family'; acct = c.a; }
    }
    if (!role) return L.send(res, 401, { error: 'Open this from your link, or sign in.' });
    if (!onRoster && role !== 'family') return L.send(res, 404, { error: 'That player isn\'t on this team\'s roster.' });
    const cd = doc.cards[slug] = doc.cards[slug] || {}, who = onRoster || { slug, name: slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), num: '', pos: '' };
    /* may this caller say yes for the parent? */
    const parent = async () => role === 'parent' ? { ok: true } : role === 'family' ? pinCheck(acct, b.pin) : { no: 'Only a parent can do that.', code: 'parent_only' };
    const by = { name: role === 'coach' ? me.name : role === 'family' ? acct.name : (role === 'parent' ? 'Parent of ' : '') + who.name, email: role === 'coach' ? me.email : role === 'family' ? acct.email : '', role: role === 'coach' ? me.role || me.kind : role };

    if (req.method === 'GET') {
      return L.send(res, 200, { team: teamOf(st, t, await brands()), player: who, onRoster: !!onRoster, live: cd.off ? null : bare(cd.live), pending: cd.pending || null, note: cd.note || '', off: !!cd.off, okAt: cd.okAt || 0,
        role, pin: role === 'parent' ? 'link' : role === 'family' ? (acct.parent_pin_hash ? 'set' : 'none') : 'no' });
    }
    if (req.method === 'PUT') {
      const kind = q.get('kind'), type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase(), ext = (KINDS[kind] || {})[type];
      if (!ext) return L.send(res, 400, { error: kind === 'photo' ? 'Send a JPG, PNG or WebP picture.' : kind === 'video' ? 'Send an MP4 or WebM clip.' : 'That recording didn\'t come through. Try again.' });
      let buf; try { buf = await L.rawBody(req, MAX); } catch (e) { return L.send(res, 413, { error: 'That file is over 4 MB. Use a shorter clip or a smaller picture.' }); }
      if (!buf.length || !looks(buf, ext)) return L.send(res, 400, { error: 'That file can\'t be read. Try another one.' });
      /* files that were sent but never saved on a card don't pile up: the newest few are kept */
      try { const used = new Set(files(cd.live).concat(files(cd.pending))), spare = ((await L.list({ prefix: 'intro/' + team + '.' + slug + '.' })).blobs || []).filter(x => !used.has(x.pathname.slice(6))).sort((a, c) => new Date(a.uploadedAt) - new Date(c.uploadedAt));
        while (spare.length >= 8) await L.del(spare.shift().pathname).catch(() => {}); } catch (e) {}
      const name = `${team}.${slug}.${kind}.${crypto.randomBytes(10).toString('hex')}.${ext}`;
      await L.put('intro/' + name, buf, { access: 'private', addRandomSuffix: false, contentType: TYPES[ext] });
      return L.send(res, 200, { url: '/api/intro?file=' + name });
    }
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Method not allowed' });
    const before = files(cd.live).concat(files(cd.pending)), label = who.name + ' · ' + F.label(t);

    if (b.act === 'card_save') {
      const x = tidy(b.card, team, slug); if (x.error) return L.send(res, 400, { error: x.error });
      if (b.approve) {
        const p = await parent(); if (!p.ok) return L.send(res, 403, { error: p.no, code: p.code });
        cd.live = x.card; delete cd.pending; delete cd.off; cd.note = ''; cd.okAt = Date.now();
        await save('card'); await sweep(before, cd); await L.audit(by, 'intros', 'card-approved', label);
        return L.send(res, 200, { ok: true, live: true });
      }
      if (same(x.card, cd.live) && !cd.off) delete cd.pending;
      else cd.pending = Object.assign(x.card, { by: role === 'family' ? 'player' : role, at: Date.now() });
      cd.note = ''; await save('card'); await sweep(before, cd);
      if (cd.pending) await L.audit(by, 'intros', 'card-waiting', label);
      return L.send(res, 200, { ok: true, live: false, waiting: !!cd.pending });
    }
    if (b.act === 'card_ok' || b.act === 'card_no') {
      const p = await parent(); if (!p.ok) return L.send(res, 403, { error: p.no, code: p.code });
      if (b.act === 'card_ok' && cd.pending) { cd.live = bare(cd.pending); delete cd.off; cd.okAt = Date.now(); cd.note = ''; }
      if (b.act === 'card_no') cd.note = L.cleanText(b.note, 200);
      delete cd.pending; await save('card'); await sweep(before, cd);
      await L.audit(by, 'intros', b.act === 'card_ok' ? 'card-approved' : 'card-sent-back', label);
      return L.send(res, 200, { ok: true });
    }
    if (b.act === 'card_off') {
      if (role !== 'coach') { const p = await parent(); if (!p.ok) return L.send(res, 403, { error: p.no, code: p.code }); }
      cd.live = null; cd.off = true; delete cd.pending; await save('card'); await sweep(before, cd);
      await L.audit(by, 'intros', 'card-taken-off', label);
      return L.send(res, 200, { ok: true });
    }
    return L.send(res, 400, { error: 'Unknown request.' });
  } catch (e) { console.error(e); return L.send(res, 500, { error: 'Something went wrong on our side. Try again.' }); }
};
