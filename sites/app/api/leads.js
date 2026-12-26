/* /api/leads — people who asked for the demo, joined a waitlist, or asked us to reach out.
   POST (anyone) {name, email, phone?, org?, who?, source?, note?, page?}
   GET  (staff)  → { leads }
   PATCH (staff) {id, status?, note?} */
const L = require('./_lib');

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    if (req.method === 'POST') {
      const b = await L.body(req);
      const email = L.clean(b.email, 120).toLowerCase();
      if (!L.emailOk(email)) return L.send(res, 400, { error: 'Enter a real email.' });
      if (b.website) return L.send(res, 200, { ok: true });
      const leads = await L.readDoc('leads', []);
      const old = leads.find(x => x.email === email && x.source === (b.source || 'demo'));
      const lead = old || { id: L.id('L'), createdAt: Date.now(), status: 'new', notes: [] };
      Object.assign(lead, {
        name: L.clean(b.name, 80) || lead.name, email, phone: L.clean(b.phone, 30) || lead.phone || '',
        org: L.clean(b.org, 120) || lead.org || '', who: L.clean(b.who, 40) || lead.who || '',
        source: L.clean(b.source, 40) || 'demo', page: L.clean(b.page, 400), lastSeen: Date.now(),
        visits: (lead.visits || 0) + 1
      });
      if (b.note) lead.notes.push({ by: 'them', at: Date.now(), text: L.cleanText(b.note, 1000) });
      if (!old) leads.unshift(lead);
      await L.writeDoc('leads', leads.slice(0, 5000));
      await L.forward('lead', lead);
      return L.send(res, 200, { ok: true, id: lead.id });
    }
    const me = await L.caller(req);
    if (!me || !L.can(me, 'leads')) return L.send(res, 401, { error: 'Staff sign-in needed.' });
    const leads = await L.readDoc('leads', []);
    if (req.method === 'GET') return L.send(res, 200, { leads });
    if (req.method === 'PATCH') {
      const b = await L.body(req), l = leads.find(x => x.id === b.id);
      if (!l) return L.send(res, 404, { error: 'No such lead.' });
      const was = l.status;
      if (b.status) l.status = L.clean(b.status, 20);
      if (b.note) l.notes.push({ by: me.name, at: Date.now(), text: L.cleanText(b.note, 1000) });
      await L.writeDoc('leads', leads);
      if (l.status !== was || b.note) await L.audit(me, 'leads', l.status !== was ? 'lead-status' : 'lead-note', l.name || l.email, { status: l.status !== was ? was + ' → ' + l.status : '', note: b.note ? L.cleanText(b.note, 80) : '' });
      return L.send(res, 200, { lead: l });
    }
    return L.send(res, 405, { error: 'Method not allowed' });
  } catch (e) { console.error(e); return L.send(res, 500, { error: 'Server error — try again.' }); }
};
