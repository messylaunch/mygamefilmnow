/* /api/cases — support cases (help requests from the chat helper, the help page, or a shared "I'm stuck here" link).
   POST  (anyone)  {name, email, phone?, who?, page?, topic?, message, transcript?}  → { id }
   GET   (staff)   → { cases }
   PATCH (staff)   {id, status?, assignee?, note?, told?}   told = the note is what we told them, so the request counts as answered
   kind: help | buy | team | change | player. A new team's answers (onboard.html) ride along in form;
   so does a parent's Player Pass request (team, player, pass, the item to switch on). */
const L = require('./_lib');
const STATUS = ['new', 'open', 'waiting', 'resolved'], KINDS = ['help', 'buy', 'team', 'change', 'player'];
const FORM = ['name', 'squad', 'city', 'league', 'c1', 'c2', 'coach', 'coachEmail', 'coachPhone', 'more', 'films', 'filmer', 'filmerEmail', 'stream', 'tags', 'check', 'schedule', 'places', 'ends', 'players',
  'team', 'teamName', 'player', 'num', 'slug', 'pass', 'price', 'key', 'listed']; // the last row: a Player Pass request
function form(f) {
  if (!f || typeof f !== 'object') return undefined;
  const o = {}; FORM.forEach(k => { const v = L.cleanText(f[k], k === 'schedule' ? 4000 : 800); if (v) o[k] = v; });
  if (/^data:image\/(png|webp|jpeg);base64,[a-z0-9+/=]+$/i.test(f.logo || '') && f.logo.length < 1e5) o.logo = f.logo;
  return Object.keys(o).length ? o : undefined;
}

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    if (req.method === 'POST') {
      const b = await L.body(req);
      const email = L.clean(b.email, 120).toLowerCase();
      const message = L.cleanText(b.message, 3000);
      if (!L.emailOk(email)) return L.send(res, 400, { error: 'Add an email so we can answer you.' });
      if (message.length < 3) return L.send(res, 400, { error: 'Tell us what happened.' });
      if (b.website) return L.send(res, 200, { id: 'C-OK' }); // bot trap
      const cases = await L.readDoc('cases', []);
      const c = {
        id: 'C-' + (1001 + cases.length), createdAt: Date.now(), status: 'new',
        name: L.clean(b.name, 80), email, phone: L.clean(b.phone, 30), who: L.clean(b.who, 30),
        page: L.clean(b.page, 400), topic: L.clean(b.topic, 60), kind: KINDS.includes(b.kind) ? b.kind : 'help', form: b.kind === 'team' || b.kind === 'player' ? form(b.form) : undefined, message,
        transcript: Array.isArray(b.transcript) ? b.transcript.slice(-20).map(m => ({ by: L.clean(m.by, 10), text: L.cleanText(m.text, 600) })) : [],
        assignee: '', notes: []
      };
      c.ghl = await L.forward('support_case', Object.assign({}, c, { form: undefined, link: 'https://app.mygamefilmnow.com/staff.html#cases/' + c.id }));
      cases.unshift(c); await L.writeDoc('cases', cases.slice(0, 2000));
      return L.send(res, 200, { id: c.id });
    }
    const me = await L.caller(req);
    if (!me || !L.can(me, 'cases')) return L.send(res, 401, { error: 'Staff sign-in needed.' });
    const cases = await L.readDoc('cases', []);
    if (req.method === 'GET') return L.send(res, 200, { cases });
    if (req.method === 'PATCH') {
      const b = await L.body(req), c = cases.find(x => x.id === b.id);
      if (!c) return L.send(res, 404, { error: 'No such case.' });
      const was = { status: c.status, assignee: c.assignee };
      if (b.status && STATUS.includes(b.status)) c.status = b.status;
      if (b.assignee !== undefined) c.assignee = L.clean(b.assignee, 80);
      if (b.note) c.notes.push({ by: me.name, at: Date.now(), text: L.cleanText(b.note, 2000), told: b.told ? true : undefined });
      if (b.told && !c.answeredAt) c.answeredAt = Date.now();
      c.updatedAt = Date.now();
      await L.writeDoc('cases', cases);
      const moved = c.status !== was.status, gave = c.assignee !== was.assignee; // one line in the activity log for what changed
      if (moved || gave || b.note) await L.audit(me, 'requests', moved ? 'request-' + c.status : b.note ? (b.told ? 'request-answered' : 'request-note') : 'request-assigned', c.id + ' · ' + (c.name || c.email),
        { kind: c.kind || 'help', status: moved ? was.status + ' → ' + c.status : '', has: gave ? c.assignee || 'nobody' : '', note: b.note ? L.cleanText(b.note, 80) : '', told: b.note && b.told ? 'yes' : '' });
      return L.send(res, 200, { case: c });
    }
    return L.send(res, 405, { error: 'Method not allowed' });
  } catch (e) { console.error(e); return L.send(res, 500, { error: 'Server error — try again.' }); }
};
