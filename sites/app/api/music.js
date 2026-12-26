/* /api/music — the instrumental library players pick from in the Highlight builder.
   GET               (anyone) → { tracks: [{id, title, by, mood, bpm, url}] }
   GET ?play=<id>    (anyone) → the audio file
   PUT ?title=&by=&mood=&bpm=   raw audio body, max 4 MB     (music: Owner/Admin)
   DELETE ?id=                                               (music) */
const L = require('./_lib');
const MAX = 4 * 1024 * 1024;

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    const q = new URL(req.url, 'http://x').searchParams;
    const lib = await L.readDoc('music', []);
    if (req.method === 'GET' && q.get('play')) {
      const t = lib.find(x => x.id === q.get('play'));
      if (!t) return L.send(res, 404, { error: 'No such track.' });
      const r = await L.get(t.path, { access: 'private' });
      if (!r || r.statusCode !== 200) return L.send(res, 404, { error: 'Missing file.' });
      res.statusCode = 200;
      res.setHeader('Content-Type', t.type || 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
      const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
      res.setHeader('Content-Length', buf.length);
      return res.end(buf);
    }
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120');
      return L.send(res, 200, { tracks: lib.map(t => ({ id: t.id, title: t.title, by: t.by, mood: t.mood, bpm: t.bpm, size: t.size, url: '/api/music?play=' + t.id })) });
    }
    const me = await L.caller(req);
    if (!me || !L.can(me, 'music')) return L.send(res, 401, { error: 'Only the Owner or an Admin can change the music library.' });
    if (req.method === 'PUT') {
      const type = String(req.headers['content-type'] || '');
      if (!/^audio\//.test(type)) return L.send(res, 400, { error: 'Send an audio file (mp3, m4a or wav).' });
      let buf; try { buf = await L.rawBody(req, MAX); } catch (e) { return L.send(res, 413, { error: 'That file is over 4 MB. Export it as a 128 kbps mp3 and try again.' }); }
      const id = L.id('M'), path = 'music/' + id + (type.includes('mpeg') ? '.mp3' : type.includes('mp4') || type.includes('m4a') ? '.m4a' : '.wav');
      await L.put(path, buf, { access: 'private', addRandomSuffix: false, contentType: type });
      const t = { id, path, type, size: buf.length, title: L.clean(q.get('title'), 80) || 'Untitled beat', by: L.clean(q.get('by'), 60), mood: L.clean(q.get('mood'), 30), bpm: parseInt(q.get('bpm'), 10) || null, addedBy: me.name, at: Date.now() };
      lib.unshift(t); await L.writeDoc('music', lib);
      await L.audit(me, 'music', 'track-added', t.title, { by: t.by, mood: t.mood });
      return L.send(res, 200, { track: { id, title: t.title } });
    }
    if (req.method === 'DELETE') {
      const t = lib.find(x => x.id === q.get('id'));
      if (!t) return L.send(res, 404, { error: 'No such track.' });
      try { await L.del(t.path); } catch (e) {}
      await L.writeDoc('music', lib.filter(x => x.id !== t.id));
      await L.audit(me, 'music', 'track-removed', t.title);
      return L.send(res, 200, { ok: true });
    }
    return L.send(res, 405, { error: 'Method not allowed' });
  } catch (e) { console.error(e); return L.send(res, 500, { error: 'Server error — try again.' }); }
};
