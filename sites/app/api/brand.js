/* /api/brand — each team's own look (white-label): colors, logo, picture, short video, where it shows.
   GET                       (anyone)  → { brands: { <teamId>: { c1, c2, logo, photo, video, on:['store','room'], by, at } } }
   GET ?art=<file>           (anyone)  → a team's picture or video
   PUT ?team=<id>            (content) raw picture or video, max 4 MB → { url }, for the POST below
   POST {team, brand|null}   (content) publish (null = back to GameFilmNow defaults)
   Coaches ask for a change from Coach Tools; it lands as a help case for staff to publish here. */
const L = require('./_lib');
const HEX = /^#[0-9a-f]{6}$/i;
const MAX = 4 * 1024 * 1024, KINDS = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/webm': 'webm' };
const FILE = /^([a-z0-9_-]{1,60})\.([A-Z0-9]{4,20})\.(webp|jpg|png|mp4|webm)$/i, OURS = /^\/api\/brand\?art=([\w.-]+)$/;
/* only a file that was uploaded here for this same team */
const ours = (u, team) => { const m = OURS.exec(String(u || '')), f = m && FILE.exec(m[1]); return f && f[1] === team ? m[1] : ''; };

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    const q = new URL(req.url, 'http://x').searchParams;
    if (req.method === 'GET' && q.get('art')) {
      const f = FILE.exec(q.get('art')); if (!f) return L.send(res, 404, { error: 'No such picture.' });
      const r = await L.get('brand/' + f[0], { access: 'private' }).catch(() => null); if (!r || r.statusCode !== 200) return L.send(res, 404, { error: 'No such picture.' });
      const buf = Buffer.from(await new Response(r.stream).arrayBuffer()), rg = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      res.setHeader('Content-Type', Object.keys(KINDS).find(k => KINDS[k] === f[3])); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Accept-Ranges', 'bytes');
      if (rg && +rg[1] < buf.length) { // iPhones only play a video that can be sent in pieces
        const a = +rg[1], b = Math.min(buf.length - 1, rg[2] ? +rg[2] : buf.length - 1);
        if (b >= a) { res.statusCode = 206; res.setHeader('Cache-Control', 'private, max-age=86400'); res.setHeader('Content-Range', `bytes ${a}-${b}/${buf.length}`); res.setHeader('Content-Length', b - a + 1); return res.end(buf.subarray(a, b + 1)); }
      }
      res.statusCode = 200; res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); res.setHeader('Content-Length', buf.length); return res.end(buf);
    }
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      return L.send(res, 200, { brands: await L.readDoc('brands', {}) });
    }
    const me = await L.caller(req);
    if (!me || !L.can(me, 'content')) return L.send(res, 401, { error: 'Only the Owner or an Admin can publish a team look.' });
    if (req.method === 'PUT') {
      const team = L.clean(q.get('team'), 60).replace(/[^a-z0-9_-]/gi, ''), type = String(req.headers['content-type'] || '').split(';')[0].trim(), ext = KINDS[type];
      if (!team || !ext) return L.send(res, 400, { error: 'Send a picture (JPG, PNG, WebP) or a video (MP4, WebM).' });
      let buf; try { buf = await L.rawBody(req, MAX); } catch (e) { return L.send(res, 413, { error: 'That file is over 4 MB. Use a shorter video or a smaller picture.' }); }
      if (!buf.length) return L.send(res, 400, { error: 'That file is empty.' });
      const name = team + '.' + L.id('A') + '.' + ext;
      await L.put('brand/' + name, buf, { access: 'private', addRandomSuffix: false, contentType: type });
      return L.send(res, 200, { url: '/api/brand?art=' + name });
    }
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Method not allowed' });
    const b = await L.body(req), team = L.clean(b.team, 60).replace(/[^a-z0-9_-]/gi, '');
    if (!team) return L.send(res, 400, { error: 'Missing team.' });
    const all = await L.readDoc('brands', {}), was = all[team] || {};
    if (!b.brand) delete all[team];
    else {
      const x = b.brand, logo = String(x.logo || '');
      if (logo && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo)) return L.send(res, 400, { error: 'The logo must be a PNG, JPG or WebP image.' });
      if (logo.length > 300000) return L.send(res, 400, { error: 'That logo is too big — keep it under about 200 KB.' });
      all[team] = { c1: HEX.test(x.c1) ? x.c1 : undefined, c2: HEX.test(x.c2) ? x.c2 : undefined, logo: logo || undefined,
        photo: ours(x.photo, team) ? x.photo : undefined, video: ours(x.video, team) ? x.video : undefined,
        on: (Array.isArray(x.on) ? x.on : []).filter(w => w === 'store' || w === 'room'), by: me.name, at: Date.now() };
    }
    await L.writeDoc('brands', all);
    await L.audit(me, 'team looks', all[team] ? 'look-published' : 'look-reset', team, all[team] ? { shows: all[team].on.join(' + ') || 'nowhere yet', logo: all[team].logo ? 'yes' : '', picture: all[team].photo ? 'yes' : '', video: all[team].video ? 'yes' : '' } : null);
    for (const k of ['photo', 'video']) { const old = ours(was[k], team); if (old && was[k] !== (all[team] || {})[k]) await L.del('brand/' + old).catch(() => {}); }
    return L.send(res, 200, { ok: true });
  } catch (e) { console.error(e); return L.send(res, 500, { error: 'Server error — try again.' }); }
};
