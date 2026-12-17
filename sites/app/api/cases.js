/* /api/cases — support cases (help requests from the chat helper, the help page, or a shared "I'm stuck here" link).
   POST  (anyone)  {name, email, phone?, who?, page?, topic?, message, transcript?}  → { id }
   GET   (staff)   → { cases }
   PATCH (staff)   {id, status?, assignee?, note?} */
const L = require('./_lib');
const STATUS = ['new', 'open', 'waiting', 'resolved'];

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
        page: L.clean(b.page, 400), topic: L.clean(b.topic, 60), message,
        transcript: Array.isArray(b.transcript) ? b.transcript.slice(-20).map(m => ({ by: L.clean(m.by, 10), text: L.cleanText(m.text, 600) })) : [],
        assignee: '', notes: []
      };
      cases.unshift(c); await L.writeDoc('cases', cases.slice(0, 2000));
      await L.forward('support_case', c);
      return L.send(res, 200, { id: c.id });
    }
    const me = await L.caller(req);
    if (!me || !L.can(me, 'cases')) return L.send(res, 401, { error: 'Staff sign-in needed.' });
    const cases = await L.readDoc('cases', []);
    if (req.method === 'GET') return L.send(res, 200, { cases });
    if (req.method === 'PATCH') {
      const b = await L.body(req), c = cases.find(x => x.id === b.id);
      if (!c) return L.send(res, 404, { error: 'No such case.' });
      if (b.status && STATUS.includes(b.status)) c.status = b.status;
      if (b.assignee !== undefined) c.assignee = L.clean(b.assignee, 80);
      if (b.note) c.notes.push({ by: me.name, at: Date.now(), text: L.cleanText(b.note, 2000) });
      c.updatedAt = Date.now();
      await L.writeDoc('cases', cases);
      return L.send(res, 200, { case: c });
    }
    return L.send(res, 405, { error: 'Method not allowed' });
  } catch (e) { console.error(e); return L.send(res, 500, { error: 'Server error — try again.' }); }
};
