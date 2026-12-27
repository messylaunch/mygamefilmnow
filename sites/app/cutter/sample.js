/* Stands in for Play Cutter's own server so the editor can be tried on the website.
   Everything stays in this browser. The plays were found by the real Play Cutter on a practice game (the label guesses too: they stay as found, since
   nothing here re-reads the scoreboard); a pasted link
   shows the working screen and then opens that same practice game. */
window.PlayCutterSample = (function () {
  'use strict';
  const KEY = 'play_cutter_sample', WORK = 24e3, STEPS = [['Getting the game from YouTube', .4], ['Watching for every snap', .7], ['Listening for whistles', .82], ['Reading the scoreboard', .94], ['Lining up the plays', 1]];
  const base = fetch('sample/game.json').then(r => r.json()), copy = x => JSON.parse(JSON.stringify(x)); let shots = [];
  base.then(b => { shots = b.thumbs; });
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }, write = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  const reply = (d, status) => ({ ok: !status || status < 400, status: status || 200, json: () => Promise.resolve(d) });
  const job = g => { if (!g.from) return null; const part = (Date.now() - g.from) / WORK; if (part >= 1) return null; return { what: 'prepare', words: STEPS.find(s => part < s[1])[0], part, error: null, done: false }; };
  async function ask(url, o) {
    const B = await base, all = read(), [, , id, what] = url.split('?')[0].split('/'), body = o && typeof o.body === 'string' ? JSON.parse(o.body) : {}, method = o && o.method || 'GET';
    if (!all.sample) all.sample = { id: 'sample', title: B.title, plays: copy(B.plays), lead: B.lead, tail: B.tail, clear: [] };
    if (!id) {
      if (method === 'POST') {
        if (!/(youtu\.be\/|youtube\.com\/(watch\?|live\/|shorts\/|embed\/)|^[\w-]{11}$)/i.test(String(body.link || '').trim())) return reply({ error: 'That isn\'t a YouTube link. It should look like youtu.be/… or youtube.com/watch?v=…' }, 400);
        const n = 'g' + Date.now().toString(36); all[n] = { id: n, title: 'Your game (shows the sample)', plays: copy(B.plays), lead: B.lead, tail: B.tail, clear: [], from: Date.now() }; write(all); return reply({ id: n });
      }
      write(all); return reply({ games: Object.values(all).reverse().map(g => ({ id: g.id, title: g.title, status: 'ready', job: job(g), count: g.plays.filter(p => !p.out).length, look: g.plays.filter(p => p.look && !p.out).length, thumb: shots[0], exported: false })) });
    }
    const g = all[id]; if (!g) return reply({ error: 'That game isn\'t here any more.' }, 404);
    if (what === 'voice' && method === 'PUT') return voiceIn(o.body);
    if (method === 'GET') return reply(what === 'job' ? job(g) || { done: true, error: null } : what === 'loudness' ? { loud: B.loud } : Object.assign({}, g, { status: 'ready', info: B.info, found: B.found, job: job(g), folder: '', loud: B.loud, voice: g.voice && Object.assign({}, g.voice, { takes: (g.voice.takes || []).filter(t => voices[t.file]) }) }));
    if (method === 'PUT') { ['plays', 'title', 'lead', 'tail', 'clear', 'audio', 'voice'].forEach(k => { if (k in body) g[k] = body[k]; }); g.plays.forEach(p => { p.why = p.why || []; }); g.plays.sort((a, b) => a.start - b.start); write(all); return reply({ plays: copy(g.plays), title: g.title }); }
    if (what === 'export') return reply({ error: 'That\'s where the sample stops. On your computer this saves one video for each play, plus the playlist file you add to the game on the Film page.' }, 400);
    if (what === 'stop') { delete all[id]; write(all); location.hash = ''; }
    return reply({ ok: true });
  }
  /* a voice take from the microphone. The real Play Cutter evens it out and saves it in the game's folder; here it's evened out and kept in memory. */
  const voices = {};
  async function voiceIn(blob) {
    const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(); let buf;
    try { buf = await ctx.decodeAudioData(await blob.arrayBuffer()); } catch (e) { return reply({ error: 'This browser couldn\'t read that recording back. The Play Cutter on your computer handles it.' }, 400); } finally { ctx.close(); }
    const n = buf.length, mono = new Float32Array(n); let sq = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
    for (let i = 0; i < n; i++) sq += mono[i] * mono[i];
    const rms = Math.sqrt(sq / Math.max(1, n)); if (rms < 2e-4) return reply({ error: 'That recording came out silent. Check that the right microphone is picked and that it isn\'t muted, then try again.' }, 400);
    const gain = Math.min(31.6, .17 / rms) * .7071, wav = new DataView(new ArrayBuffer(44 + n * 2)), text = (at, t) => { for (let i = 0; i < t.length; i++) wav.setUint8(at + i, t.charCodeAt(i)); };
    text(0, 'RIFF'); wav.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, buf.sampleRate, true); wav.setUint32(28, buf.sampleRate * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); text(36, 'data'); wav.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) wav.setInt16(44 + i * 2, Math.max(-.79, Math.min(.79, mono[i] * gain)) * 32767, true);
    const name = Math.random().toString(16).slice(2, 10).padEnd(8, '0') + '.m4a'; voices[name] = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
    return reply({ file: name, len: n / buf.sampleRate, note: 'This sample forgets it when you leave the page. On your computer it\'s saved with the game.' });
  }
  function file(id, what) {
    if (what === 'video') return 'sample/game.mp4'; if (what.startsWith('voice/')) return voices[what.slice(6)] || ''; if (what.startsWith('strip')) return 'sample/strip.jpg';
    const t = +what.split('t=')[1]; return `sample/${(shots.length ? shots.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a) : t).toFixed(1)}.jpg`;
  }
  addEventListener('DOMContentLoaded', () => { const stop = e => { e.stopImmediatePropagation(); e.preventDefault(); const p = document.getElementById('addError'); p.textContent = 'Opening your own file works in the version on your computer. Paste a link here to see how it goes.'; p.hidden = false; }; document.getElementById('pickFile').addEventListener('click', stop, true); addEventListener('drop', stop, true); });
  return { ask, file };
})();
