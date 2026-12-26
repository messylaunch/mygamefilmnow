/* /api/content — words the Owner/Admins changed on the live pages (the ✏️ Edit page tool).
   GET  ?page=<site>:<path>        (anyone)  → { edits: { <elementPath>: { orig, html, by, at } } }
   GET  ?all=1                     (content) → { pages: { <page>: count } }
   POST {page, edits:{path:{orig, html}}}    (content) save (html null = undo that one)
   DELETE ?page=…                  (content) undo every edit on a page */
const L = require('./_lib');

function safeHtml(h) { // keep simple formatting only
  return String(h || '').slice(0, 8000)
    .replace(/<\s*(script|style|iframe|object|embed|form|input|textarea|select|meta|link)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*\/?\s*(script|style|iframe|object|embed|form|input|textarea|select|meta|link)[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1="#"');
}

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    const q = new URL(req.url, 'http://x').searchParams;
    const page = L.clean(q.get('page'), 200);
    if (req.method === 'GET' && !q.get('all')) {
      const all = await L.readDoc('content', {});
      res.setHeader('Cache-Control', q.get('fresh') ? 'no-store' : 'public, s-maxage=20, stale-while-revalidate=60');
      return L.send(res, 200, { edits: all[page] || {} });
    }
    const me = await L.caller(req);
    if (!me || !L.can(me, 'content')) return L.send(res, 401, { error: 'Only the Owner or an Admin can edit pages.' });
    const all = await L.readDoc('content', {});
    if (req.method === 'GET') return L.send(res, 200, { pages: Object.fromEntries(Object.entries(all).map(([k, v]) => [k, Object.keys(v).length])) });
    if (req.method === 'POST') {
      const b = await L.body(req), p = L.clean(b.page, 200);
      if (!p) return L.send(res, 400, { error: 'Missing page.' });
      const cur = all[p] || {};
      Object.entries(b.edits || {}).slice(0, 300).forEach(([path, e]) => {
        path = L.clean(path, 300);
        if (!e || e.html == null) { delete cur[path]; return; }
        cur[path] = { orig: L.cleanText(e.orig, 4000), html: safeHtml(e.html), by: me.name, at: Date.now() };
      });
      if (Object.keys(cur).length) all[p] = cur; else delete all[p];
      await L.writeDoc('content', all);
      await L.audit(me, 'site words', 'words-saved', p, { spots: Object.keys(b.edits || {}).length, changed: Object.keys(cur).length });
      return L.send(res, 200, { ok: true, count: Object.keys(cur).length });
    }
    if (req.method === 'DELETE') { delete all[page]; await L.writeDoc('content', all); await L.audit(me, 'site words', 'words-undone', page); return L.send(res, 200, { ok: true }); }
    return L.send(res, 405, { error: 'Method not allowed' });
  } catch (e) { console.error(e); return L.send(res, 500, { error: 'Server error — try again.' }); }
};
