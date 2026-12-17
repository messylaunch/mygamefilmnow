/* /api/brand — each team's own look (white-label): colors, logo, where it shows.
   GET                       (anyone)  → { brands: { <teamId>: { c1, c2, logo, on:['store','room'], by, at } } }
   POST {team, brand|null}   (content) publish (null = back to GameFilmNow defaults)
   Coaches ask for a change from Coach Tools; it lands as a help case for staff to publish here. */
const L = require('./_lib');
const HEX = /^#[0-9a-f]{6}$/i;

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      return L.send(res, 200, { brands: await L.readDoc('brands', {}) });
    }
    const me = await L.caller(req);
    if (!me || !L.can(me, 'content')) return L.send(res, 401, { error: 'Only the Owner or an Admin can publish a team look.' });
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Method not allowed' });
    const b = await L.body(req), team = L.clean(b.team, 60).replace(/[^a-z0-9_-]/gi, '');
    if (!team) return L.send(res, 400, { error: 'Missing team.' });
    const all = await L.readDoc('brands', {});
    if (!b.brand) delete all[team];
    else {
      const x = b.brand, logo = String(x.logo || '');
      if (logo && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo)) return L.send(res, 400, { error: 'The logo must be a PNG, JPG or WebP image.' });
      if (logo.length > 300000) return L.send(res, 400, { error: 'That logo is too big — keep it under about 200 KB.' });
      all[team] = { c1: HEX.test(x.c1) ? x.c1 : undefined, c2: HEX.test(x.c2) ? x.c2 : undefined, logo: logo || undefined,
        on: (Array.isArray(x.on) ? x.on : []).filter(w => w === 'store' || w === 'room'), by: me.name, at: Date.now() };
    }
    await L.writeDoc('brands', all);
    return L.send(res, 200, { ok: true });
  } catch (e) { console.error(e); return L.send(res, 500, { error: 'Server error — try again.' }); }
};
