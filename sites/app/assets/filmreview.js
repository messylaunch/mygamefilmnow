/* Check the film: watch each play, take out bad ones, fix starts and ends. Used by film.html.
   Plays from YouTube are just start and end times on the full game, so there are no clip files to store. */
window.GFNReview = (function () {
  'use strict';
  const D = GFNDesk, E = D.E;
  const KINDS = { '': 'Not set', run: 'Run', pass: 'Pass', def: 'Defense', sweep: 'Sweep', deep: 'Deep ball', kick: 'Kick' };
  const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');

  /* one small player for both kinds of film */
  function screen(el, g, cb) {
    let cur = null, timer = 0, yt = null, ytReady = null, v = null;
    const base = p => p.play ? +p.play.split('-')[1] * 30 : 0;   // sample clips start at their own slot in the game
    clearInterval(screen.t);
    const poll = () => { if (!cur) return; const t = time(); if (t == null) return; cb.time(t, playing()); if (t >= cur.e - .06 && playing()) { pause(); cb.end(); } };
    const time = () => v ? v.currentTime + base(cur) : yt && yt.getCurrentTime ? yt.getCurrentTime() : null;
    const playing = () => v ? !v.paused : !!(yt && yt.getPlayerState && yt.getPlayerState() === 1);
    const pause = () => { if (v) v.pause(); else if (yt && yt.pauseVideo) yt.pauseVideo(); };
    const play = () => { if (v) v.play().catch(() => {}); else if (yt && yt.playVideo) yt.playVideo(); };
    const seek = t => { if (v) { const s = Math.max(0, t - base(cur)); if (v.readyState) v.currentTime = s; else v.onloadedmetadata = () => { v.currentTime = s; }; } else if (yt && yt.seekTo) yt.seekTo(t, true); };
    if (g.plays[0] && g.plays[0].play) { v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.onended = () => cb.end(); v.onclick = () => (playing() ? pause() : play()); el.prepend(v); }
    else if (g.src && g.src.type === 'youtube') {
      const box = document.createElement('div'); box.className = 'yt'; const spot = document.createElement('div'); box.append(spot); el.prepend(box);
      ytReady = new Promise((ok, no) => { const make = () => { yt = new YT.Player(spot, { width: '100%', height: '100%', videoId: g.src.id, playerVars: { playsinline: 1, rel: 0, modestbranding: 1 }, events: { onReady: ok, onError: () => { no(); cb.fail('YouTube won\'t play this video here. Check that it\'s Public or Unlisted, and that embedding is allowed in YouTube Studio.'); } } }); };
        if (window.YT && YT.Player) return make(); window.onYouTubeIframeAPIReady = make; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { no(); cb.fail('Couldn\'t reach YouTube. Check your connection and reload.'); }; document.head.append(s); });
      ytReady.catch(() => {});
    } else cb.fail('This film isn\'t on YouTube, so it can\'t play here. Open the link to watch it.');
    screen.t = timer = setInterval(poll, 120);
    return { time, playing, pause, play, seek, rate(r) { if (v) { v.defaultPlaybackRate = v.playbackRate = r; } else if (yt && yt.setPlaybackRate) yt.setPlaybackRate(r); },
      show(p, go) { const was = cur; cur = p; if (v) { const src = 'assets/clips/' + p.play.split('-')[0] + '.mp4'; if (!was || !v.src.endsWith(src)) { v.poster = src.replace('.mp4', '.jpg'); v.src = src; } seek(p.s); if (go) play(); } else if (ytReady) ytReady.then(() => { seek(p.s); if (go) play(); else pause(); }, () => {}); },
      longest: p => p.play ? { a: base(p), b: base(p) + 13 } : { a: 0, b: Infinity }, close() { clearInterval(timer); } };
  }

  function open(root, g, t, on) {
    let P = JSON.parse(JSON.stringify(g.plays)), sel = 0, tab = P.some(p => p.look && !p.out) ? 'look' : 'all', undo = [], timer = 0, saving = 0;
    const me = D.me, posting = me.kind !== 'staff' || t.reviews === 'gfn' || !!g.okGfn, shown = () => P.filter(p => !p.out);
    root.innerHTML = `<div class="rv"><div><div class="rv-screen"><span class="rv-tag"></span></div><div class="rv-map" role="group" aria-label="Every play in order"></div>
        <div class="rv-deck"><button class="btn btn-ghost btn-sm" data-k="prev">← Last</button><button class="btn btn-navy btn-sm" data-k="toggle">Play</button><button class="btn btn-ghost btn-sm" data-k="next">Next →</button><span style="flex:1"></span><button class="btn btn-ghost btn-sm" data-k="undo" disabled>Undo</button></div>
        <div class="rv-trim"><div><span>Starts</span><button data-trim="s,-1" aria-label="Start one second earlier">1s earlier</button><button data-trim="s,1" aria-label="Start one second later">1s later</button></div><div><span>Ends</span><button data-trim="e,-1" aria-label="End one second earlier">1s earlier</button><button data-trim="e,1" aria-label="End one second later">1s later</button></div></div>
        <p class="fd-err" data-err role="alert" hidden></p></div>
      <div class="rv-list"><div class="rv-tabs" role="tablist"><button role="tab" data-tab="look"></button><button role="tab" data-tab="all"></button><button role="tab" data-tab="out"></button></div><div class="rv-rows"></div></div></div>
      <div class="rv-bar"><p><b data-sum></b><small data-saved></small></p><button class="btn btn-ghost" data-k="back">${me.kind === 'staff' ? 'Something\'s wrong' : 'Ask for a fix'}</button><button class="btn btn-primary" data-k="done">${posting ? 'Post it' : 'Send to the team'}</button></div>`;
    const q = s => root.querySelector(s), err = m => { const e = q('[data-err]'); e.textContent = m; e.hidden = false; };
    const S = screen(q('.rv-screen'), g, { time() { q('[data-k=toggle]').textContent = S.playing() ? 'Pause' : 'Play'; }, end() { q('[data-k=toggle]').textContent = 'Play again'; }, fail: err });

    function save() { clearTimeout(timer); q('[data-saved]').textContent = 'Saving…'; timer = setTimeout(async () => { const n = ++saving; try { await D.act({ act: 'film_save', game: g.id, plays: pack() }); if (n === saving) q('[data-saved]').textContent = 'Saved'; } catch (e) { q('[data-saved]').textContent = 'Not saved. ' + e.message; } timer = 0; }, 400); }
    const pack = () => P.map(p => ({ start: p.s, end: p.e, q: p.q, down: p.down, label: p.label, kind: p.kind, players: p.who, out: p.out, look: p.look, play: p.play }));
    const change = fn => { undo.push(JSON.stringify(P)); if (undo.length > 60) undo.shift(); fn(P[sel]); save(); draw(); };
    const list = () => tab === 'look' ? P.filter(p => p.look && !p.out) : tab === 'out' ? P.filter(p => p.out) : P.filter(p => !p.out);
    function pick(i, go) { if (!P[i]) return; sel = i; S.show(P[i], go); draw(); const r = q('.rv-play.on'); if (r && innerWidth > 860) r.scrollIntoView({ block: 'nearest' }); }
    function after() { const L = list(), nx = L.find(p => p.n > P[sel].n) || L[0]; if (nx) pick(P.indexOf(nx), true); else { if (tab === 'look') { tab = 'all'; D.toast('That\'s all of them. Post it when you\'re ready.'); } draw(); } }
    function draw() {
      const look = P.filter(p => p.look && !p.out).length, out = P.filter(p => p.out).length, cur = P[sel], num = p => shown().indexOf(p) + 1;
      [['look', 'Check these', look], ['all', 'All plays', P.length - out], ['out', 'Taken out', out]].forEach(x => { const b = q(`[data-tab=${x[0]}]`); b.textContent = `${x[1]} ${x[2]}`; b.setAttribute('aria-selected', tab === x[0]); });
      q('.rv-map').innerHTML = P.map((p, i) => `<button data-i="${i}" class="${i === sel ? 'on ' : ''}${p.out ? 'out' : p.look ? 'look' : ''}" aria-label="Play ${p.out ? 'taken out' : num(p)}">${p.out ? '' : P.length > 40 ? '' : num(p)}</button>`).join('');
      const tag = q('.rv-tag'); tag.textContent = cur.out ? 'Taken out' : 'Play ' + num(cur) + (cur.down ? ' · ' + cur.down : ''); tag.className = 'rv-tag ' + (cur.out ? 'out' : cur.look ? 'look' : '');
      q('.rv-rows').innerHTML = list().map(p => { const i = P.indexOf(p), on = i === sel; return `<div class="rv-play ${on ? 'on' : ''} ${p.out ? 'out' : p.look ? 'look' : ''}"><button data-i="${i}"><i>${p.out ? '–' : num(p)}</i><span><b>${E(p.label || KINDS[p.kind] !== 'Not set' && KINDS[p.kind] || p.down || 'Play')}</b><small>${E([p.q, p.label && p.down, p.who.length ? '#' + p.who.join(' #') : ''].filter(Boolean).join(' · ') || mmss(p.s))}</small></span><small>${(p.e - p.s).toFixed(0)}s</small></button>${on ? more(p) : ''}</div>`; }).join('') || `<p class="fd-none" style="border:0">${tab === 'look' ? 'Nothing left to check here.' : tab === 'out' ? 'Plays you take out land here. You can always put them back.' : 'No plays.'}</p>`;
      q('[data-sum]').textContent = `${P.length - out} play${P.length - out === 1 ? '' : 's'}` + (look ? `, ${look} left to check` : ', all checked'); q('[data-k=undo]').disabled = !undo.length;
    }
    const more = p => `<div class="rv-more">${p.look && !p.out ? '<p class="fd-hint" style="margin:0">The cutter wasn\'t sure about this one. Is it a real play?</p>' : ''}<div class="rv-deck" style="margin:0">${p.look && !p.out ? '<button class="btn btn-primary btn-sm" data-k="keep">Keep it</button>' : ''}<button class="btn btn-ghost btn-sm" data-k="out">${p.out ? 'Put it back' : 'Take it out'}</button></div>
      <details><summary>Fix the details</summary><div class="fd-form"><label>What happened<input data-f="label" value="${E(p.label)}" placeholder="Sweep right, touchdown"></label><div class="fd-two"><label>Down<input data-f="down" value="${E(p.down)}"></label><label>Type<select data-f="kind">${Object.entries(KINDS).map(k => `<option value="${k[0]}" ${k[0] === p.kind ? 'selected' : ''}>${k[1]}</option>`).join('')}</select></label></div>${t.tags === 'none' ? '' : `<label>Player numbers<input data-f="who" value="${E(p.who.join(', '))}" placeholder="7, 22"></label>`}</div></details></div>`;
    const K = {
      prev() { const L = list(), i = L.indexOf(P[sel]); pick(P.indexOf(L[Math.max(0, i - 1)]), true); }, next() { const L = list(), i = L.indexOf(P[sel]); pick(P.indexOf(L[Math.min(L.length - 1, i + 1)]), true); },
      toggle() { if (S.playing()) S.pause(); else { if (S.time() >= P[sel].e - .2) S.seek(P[sel].s); S.play(); } }, undo() { if (!undo.length) return; P = JSON.parse(undo.pop()); save(); S.show(P[sel], false); draw(); },
      keep() { change(p => { p.look = false; }); after(); }, out() { const was = P[sel].out; change(p => { p.out = !p.out; if (!p.out) p.look = false; }); if (!was) { D.toast('Taken out. Undo brings it back.'); after(); } },
      async done(b) { if (timer) { clearTimeout(timer); timer = 0; await D.press(b, () => D.act({ act: 'film_save', game: g.id, plays: pack() })); } on.done(b, P.filter(p => p.look && !p.out).length, shown().length); }, back: () => on.back()
    };
    root.onclick = e => { const k = e.target.closest('[data-k]'), i = e.target.closest('[data-i]'), tb = e.target.closest('[data-tab]'), tr = e.target.closest('[data-trim]');
      if (k) return K[k.dataset.k](k); if (i) return pick(+i.dataset.i, true); if (tb) { tab = tb.dataset.tab; draw(); return; }
      if (tr) { const [f, d] = tr.dataset.trim.split(','), lim = S.longest(P[sel]), p = P[sel], v = p[f] + +d; if (v < lim.a - .01 || v > lim.b + .01) return D.toast(p.play ? 'That\'s the end of this sample clip. Real games can go as far as you want.' : 'That\'s the start of the video.'); if (f === 's' ? v > p.e - 1 : v < p.s + 1) return D.toast('A play has to be at least a second long.');
        change(x => { x[f] = +v.toFixed(2); }); if (f === 's') { S.seek(v); S.play(); } else { S.seek(Math.max(P[sel].s, v - 2.5)); S.play(); } D.toast(`Play is ${(P[sel].e - P[sel].s).toFixed(0)} seconds now.`, 1800); } };
    root.onchange = e => { const f = e.target.dataset.f; if (!f) return; undo.push(JSON.stringify(P)); P[sel][f] = f === 'who' ? e.target.value.split(/[\s,#]+/).filter(Boolean) : e.target.value.trim(); save(); };
    const first = P.findIndex(p => tab === 'look' ? p.look && !p.out : !p.out); pick(Math.max(0, first), false);
    return { close() { S.close(); if (timer) { clearTimeout(timer); D.act({ act: 'film_save', game: g.id, plays: pack() }).catch(() => {}); } } };
  }
  return { open, screen, KINDS, mmss };
})();
