/* Play Cutter editor. One rule everywhere: nothing disappears without the person saying so. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const time = (t, tenth) => { t = Math.max(0, t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = tenth ? (t % 60).toFixed(1).padStart(4, '0') : String(Math.floor(t % 60)).padStart(2, '0'); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + s; };
const KINDS = { '': '', run: 'Run', pass: 'Pass', def: 'Defense', sweep: 'Sweep', deep: 'Deep ball', kick: 'Kick' };
async function api(path, method = 'GET', body) {
  let r;
  try { r = await ask('/games' + path, { method, headers: { 'X-Play-Cutter': '1' }, body: body && JSON.stringify(body) }); }
  catch { throw Error('Play Cutter isn\'t running. Open it again with the Start file, then reload this page.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(d.error || 'That didn\'t work. Try again.');
  return d;
}
/* the sample on the website has no Play Cutter behind it, so it answers these two itself (sites/app/cutter/sample.js) */
const ask = window.PlayCutterSample ? PlayCutterSample.ask : (url, o) => fetch(url, o), file = window.PlayCutterSample ? PlayCutterSample.file : (id, what) => `/games/${id}/${what}`;
const wait = ms => new Promise(r => setTimeout(r, ms));
let G = null, P = [], turn = 0;   // the open game, its plays, and a counter so old screens stop refreshing

/* ---------------------------------------------------------------- which screen */
function screen(name) { for (const s of ['home', 'work', 'edit']) $(s).hidden = s !== name; turn++; if (name !== 'edit') { v.pause(); } return turn; }
async function route() {
  await flush();
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) return home();
  try {
    const g = await api('/' + id);
    document.title = g.title + ' · Play Cutter';
    if ((g.job && !g.job.done && g.job.what === 'prepare') || g.status !== 'ready') return working(g);
    openGame(g);
  } catch (e) { location.hash = ''; home(e.message); }
}
addEventListener('hashchange', route);
/* opened from the website with a game's link: it's filled in, and the person still presses the button */
const handed = new URLSearchParams(location.search).get('link'); if (handed) { $('link').value = handed.slice(0, 300); history.replaceState(null, '', location.pathname + location.hash); }
document.addEventListener('click', e => { if (e.target.closest('[data-home]')) location.hash = ''; if (e.target.closest('[data-close]')) e.target.closest('dialog').close(); });

/* ---------------------------------------------------------------- home */
async function home(problem) {
  const me = screen('home'); document.title = 'Play Cutter · GameFilmNow'; G = null;
  oops(problem);
  while (me === turn) {
    let list = []; try { list = (await api('')).games; } catch (e) { oops(e.message); }
    if (me !== turn) return;
    const html = list.map(g => {
      const busy = g.job && !g.job.done;
      const line = busy ? `${esc(g.job.words)} · ${Math.round(g.job.part * 100)}%` : g.status !== 'ready' ? '<em class="err">Didn\'t finish. Open it to try again.</em>'
        : `${g.count} plays${g.look ? ` · <em>${g.look} need a look</em>` : ''}${g.exported ? ' · Exported' : ''}`;
      return `<button class="card" data-open="${esc(g.id)}">${g.thumb != null ? `<img alt="" src="${file(esc(g.id), 'thumb?t=' + g.thumb)}">` : '<span class="ph"></span>'}<span><b>${esc(g.title)}</b><small>${line}</small></span></button>`;
    }).join('');
    if ($('games').dataset.was !== html) { $('games').innerHTML = html; $('games').dataset.was = html; }
    if (!list.some(g => g.job && !g.job.done)) return;
    await wait(1500);
  }
}
function oops(m) { $('addError').hidden = !m; $('addError').textContent = m || ''; }
$('games').onclick = e => { const b = e.target.closest('[data-open]'); if (b) location.hash = b.dataset.open; };
$('addForm').onsubmit = async e => {
  e.preventDefault(); oops('');
  try { const d = await api('', 'POST', { link: $('link').value }); $('link').value = ''; location.hash = d.id; } catch (err) { oops(err.message); }
};
$('pickFile').onclick = () => $('file').click();
$('file').onchange = () => { if ($('file').files[0]) send($('file').files[0]); $('file').value = ''; };
let depth = 0;
addEventListener('dragenter', e => { if (!$('home').hidden && [...e.dataTransfer.types].includes('Files')) { depth++; $('drop').hidden = false; } });
addEventListener('dragleave', () => { if (depth && --depth === 0) $('drop').hidden = true; });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); depth = 0; $('drop').hidden = true; if (!$('home').hidden && e.dataTransfer.files[0]) send(e.dataTransfer.files[0]); });
function send(file) {
  oops(''); const bar = $('upBar'), x = new XMLHttpRequest(); bar.hidden = false;
  x.open('PUT', '/games?name=' + encodeURIComponent(file.name)); x.setRequestHeader('X-Play-Cutter', '1');
  x.upload.onprogress = e => { const p = Math.round(e.loaded / e.total * 100); bar.firstElementChild.style.width = p + '%'; bar.lastElementChild.textContent = `Bringing in ${file.name} · ${p}%`; };
  x.onload = () => { bar.hidden = true; let d = {}; try { d = JSON.parse(x.responseText); } catch {} if (x.status === 200) location.hash = d.id; else oops(d.error || 'That file didn\'t come through. Try again.'); };
  x.onerror = () => { bar.hidden = true; oops('That file didn\'t come through. If it isn\'t a video, pick a different one. Otherwise check that the Play Cutter window is still open.'); };
  x.send(file);
}

/* ---------------------------------------------------------------- getting the plays */
async function working(g) {
  const me = screen('work'); let part = 0;
  const show = j => {
    $('workTitle').textContent = g.title === 'YouTube game' ? 'Getting your game' : g.title;
    const err = j && j.done && j.error; if (j && !j.done) part = j.part;
    $('workBall').style.width = Math.round(part * 100) + '%';
    $('workWords').textContent = err || (j && !j.done ? `${j.words} · ${Math.round(part * 100)}%` : 'This game didn\'t finish last time.');
    const stopped = !j || j.done; $('workStop').hidden = stopped; $('workRetry').hidden = !stopped; $('workNote').hidden = stopped;
  };
  $('workStop').onclick = () => api('/' + g.id + '/stop', 'POST').catch(() => {});
  $('workRetry').onclick = async () => { try { await api('/' + g.id + '/prepare', 'POST'); working(g); } catch (e) { $('workWords').textContent = e.message; } };
  let job = g.job; show(job);
  while (me === turn && job && !job.done) {
    await wait(800);
    try { job = await api('/' + g.id + '/job'); } catch (e) { $('workWords').textContent = e.message; continue; }
    if (me !== turn) return;
    if (job.done && !job.error) return route();
    show(job);
  }
}

/* ---------------------------------------------------------------- the open game */
const v = $('v');
let sel = null, tab = 'in', mode = 'plays', free = false, view = { a: 0, span: 150 }, undo = [], redo = [], strips = [], dirty = false, saving = null, timer = 0;
const len = () => G.info.duration;
const live = () => P.filter(p => !p.out);
const order = () => P.sort((a, b) => a.start - b.start);
const byId = id => P.find(p => p.id === id);
const at = t => live().find(p => t >= p.start - .02 && t < p.end);

function openGame(g) {
  screen('edit'); G = g; P = g.plays; G.clear = g.clear || []; undo = []; redo = []; dirty = false; free = false;
  $('title').value = g.title; $('lead').value = g.lead; $('tail').value = g.tail; $('saved').textContent = ''; $('keyBoard').hidden = !g.found.sawBoard;
  v.src = file(g.id, 'video'); strips = [];
  view = { a: 0, span: Math.min(150, len()) }; mode = 'plays'; tab = 'in'; setMode('plays');
  order(); sel = null; const first = live()[0]; if (first) pick(first.id, false);
  render(); buttons();
}

/* ---- saving + undo ---- */
const shot = () => JSON.stringify({ P, clear: G.clear });
function edit(fn, quiet) {
  undo.push(shot()); if (undo.length > 200) undo.shift(); redo = [];
  fn(); order(); touch(); if (!quiet) render(); buttons();
}
function step(from, to) { if (!from.length) return; to.push(shot()); const s = JSON.parse(from.pop()); P = s.P; G.clear = s.clear; if (!byId(sel)) sel = null; touch(); render(); buttons(); }
function buttons() { $('undo').disabled = !undo.length; }
function touch() { dirty = true; $('saved').textContent = 'Saving…'; $('saved').className = ''; clearTimeout(timer); timer = setTimeout(flush, 500); }
async function flush() {
  clearTimeout(timer); if (saving) await saving; if (!dirty || !G) return;
  dirty = false; const id = G.id;
  saving = api('/' + id, 'PUT', { plays: P, title: $('title').value, lead: +$('lead').value || 0, tail: +$('tail').value || 0, clear: G.clear }).then(d => {
    if (!G || G.id !== id) return;
    $('saved').textContent = dirty ? 'Saving…' : 'Saved';
    for (const s of d.plays) { const p = byId(s.id); if (p) for (const k of ['q', 'down', 'gain', 'pts']) if (!(p.hand || []).includes(k)) p[k] = s[k]; }
    heads();
  }).catch(e => { dirty = true; $('saved').textContent = 'Not saved. ' + e.message; $('saved').className = 'bad'; timer = setTimeout(flush, 4000); }).finally(() => { saving = null; });
  return saving;
}
addEventListener('beforeunload', e => { if (dirty || saving) { flush(); e.preventDefault(); } });
$('title').onchange = touch;
$('title').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };

/* ---- places a play might be missing ---- */
function moved(a, b) { return (a.down != null && (a.down !== b.down || a.dist !== b.dist)) || ['s1', 's2'].some(k => a[k] != null && b[k] != null && b[k] > a[k]); }
const downText = s => s.down ? ['', '1st', '2nd', '3rd', '4th'][s.down] + (s.dist == null ? ' down' : s.dist === 0 ? ' & goal' : ' & ' + s.dist) : '';
function holes() {
  const all = [...P].sort((a, b) => a.start - b.start); if (!all.length) return [{ a: 0, b: len(), why: 'No plays marked yet.' }];
  const gaps = []; let last = 0; for (const p of all) { if (p.start > last) gaps.push({ a: last, b: p.start }); last = Math.max(last, p.end); } gaps.push({ a: last, b: len(), tail: true });
  const mid = gaps.slice(1, -1).map(g => g.b - g.a).sort((x, y) => x - y), usual = mid[mid.length >> 1] || 30, tooLong = Math.max(75, usual * 2.5);
  const B = (G.found && G.found.board) || [];
  for (let i = 1; i < B.length; i++) {
    const x = B[i - 1], y = B[i]; if (!moved(x, y) || all.some(p => p.start < y.t && p.end > x.t - 5)) continue;
    const g = gaps.find(g => y.t >= g.a && y.t <= g.b); if (!g) continue;
    const from = downText(x), to = downText(y);
    g.why = from && to && from !== to ? `The scoreboard went from ${from} to ${to}, but there's no play marked.` : 'The score changed, but there\'s no play marked.'; g.a2 = Math.max(g.a, x.t - 5);
  }
  gaps.forEach((g, i) => { if (!g.why && i && !g.tail && g.b - g.a > tooLong) g.why = `${time(g.b - g.a)} with no play. Could be a timeout or halftime.`; });
  return gaps.filter(g => g.why && !G.clear.some(t => t >= g.a && t <= g.b));
}

/* ---- the list ---- */
function render() {
  const H = holes(), L = live(), look = L.filter(p => p.look), out = P.filter(p => p.out);
  const names = { in: ['Plays', L.length], look: ['Needs a look', look.length + H.length], out: ['Taken out', out.length] };
  document.querySelectorAll('.tabs button').forEach(b => { b.innerHTML = `${names[b.dataset.tab][0]}<b>${names[b.dataset.tab][1]}</b>`; b.setAttribute('aria-selected', b.dataset.tab === tab); });
  const items = (tab === 'out' ? out : tab === 'look' ? look : L).map(p => ({ t: p.start, html: row(p) }));
  if (tab !== 'out') H.forEach(h => items.push({ t: h.a + .01, html: hole(h) }));
  items.sort((a, b) => a.t - b.t);
  $('rows').innerHTML = items.map(x => x.html).join('') || `<p class="none">${tab === 'look' ? 'Nothing left to check. Watch <b>Dead time ×4</b> once if you want to be certain no play is missing, then export.' : tab === 'out' ? 'Plays you take out land here. You can always put them back.' : 'No plays yet. Scrub to one and press <b>+ Add play</b>.'}</p>`;
  draw();
}
const number = p => live().indexOf(p) + 1;
function headHtml(p) {
  const name = p.label || [p.down, KINDS[p.kind]].filter(Boolean).join(' · ') || 'Play';
  const sub = [p.label && p.down, p.q, p.clock, p.gain ? (p.gain > 0 ? '+' : '') + p.gain + ' yds' : '', p.pts ? '+' + p.pts + ' pts' : '', p.players && '#' + p.players.replace(/#/g, '').trim().split(/[\s,]+/).join(' #')].filter(Boolean).join(' · ');
  return `<div class="n">${p.out ? '–' : number(p)}</div><img loading="lazy" alt="" src="${file(G.id, 'thumb?t=' + (p.snap ?? p.start + 1).toFixed(1))}"><span><b>${esc(name)}</b><small>${esc(sub || time(p.start))}</small></span><div class="len">${(p.end - p.start).toFixed(1)}s</div>`;
}
function row(p) {
  const on = p.id === sel; const F = (k, label, extra = '') => `<label ${extra}>${label}<input data-f="${k}" value="${esc(p[k])}"></label>`;
  return `<div class="row ${p.look && !p.out ? 'look' : ''} ${p.out ? 'out' : ''} ${on ? 'on' : ''}" data-id="${p.id}"><button class="head">${headHtml(p)}</button>${on ? `<div class="more">
    ${(p.why || []).length ? `<p class="why">${p.look ? 'Not sure about this one. ' : ''}${esc(p.why.join('. '))}.</p>` : ''}
    <div class="acts">${p.look && !p.out ? '<button class="btn go" data-act="ok">Looks good</button>' : ''}<button class="btn" data-act="out">${p.out ? 'Put it back' : 'Take it out'}</button></div>
    <div class="fields">${F('down', 'Down')}${F('q', 'Quarter')}<label>Type<select data-f="kind">${Object.entries(KINDS).map(([k, n]) => `<option value="${k}" ${k === (p.kind || '') ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${F('label', 'What happened', 'class="wide"')}${F('players', 'Player numbers', 'class="wide"')}</div></div>` : ''}</div>`;
}
function hole(h) {
  return `<div class="gap" data-a="${h.a2 ?? h.a}" data-b="${h.b}" data-g="${h.a}"><b>Missed play?</b><p>${esc(h.why)}</p><div class="acts"><button class="btn" data-hole="watch">Watch it fast</button><button class="btn" data-hole="clear">Nothing here</button></div></div>`;
}
function heads() { document.querySelectorAll('#rows .row').forEach(r => { const p = byId(r.dataset.id); if (p) { const h = r.querySelector('.head'), html = headHtml(p); if (h.dataset.was !== html) { h.innerHTML = html; h.dataset.was = html; } } }); draw(); }
$('rows').onclick = e => {
  const h = e.target.closest('[data-hole]');
  if (h) { const g = h.closest('.gap'), a = +g.dataset.a, b = +g.dataset.b;
    if (h.dataset.hole === 'clear') return edit(() => G.clear.push((+g.dataset.g + b) / 2));
    setMode('dead'); seek(a); follow(a, true); return v.play(); }
  const r = e.target.closest('.row'); if (!r) return; const act = e.target.closest('[data-act]');
  if (act) return act.dataset.act === 'ok' ? good() : toggleOut();
  if (e.target.closest('.head')) pick(r.dataset.id, true);
};
$('rows').addEventListener('change', e => {
  const f = e.target.dataset.f; if (!f) return; const p = byId(e.target.closest('.row').dataset.id);
  edit(() => { p[f] = e.target.value.trim(); p.hand = [...new Set([...(p.hand || []), f])]; }, true); heads();
});
document.querySelector('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.tab; render(); } };

/* ---- choosing + watching ---- */
function pick(id, play) {
  const p = byId(id); if (!p) return; sel = id; free = false;
  if (mode === 'dead') setMode('plays');
  if (p.out ? tab !== 'out' : tab === 'out' || (tab === 'look' && !p.look)) tab = p.out ? 'out' : 'in';
  seek(p.start); follow(p.start); render(); showRow(); if (play) v.play().catch(() => {}); 
}
function showRow() { const r = $('rows').querySelector('.row.on'); if (r && innerWidth > 900) r.scrollIntoView({ block: 'nearest' }); }   // on a phone the video stays put
let want = null;
function seek(t) { t = clamp(t, 0, len() - .05); want = t; if (!v.seeking) { v.currentTime = t; } draw(); }
v.addEventListener('seeked', () => { if (want != null && Math.abs(v.currentTime - want) > .04) v.currentTime = want; else want = null; draw(); });
v.addEventListener('loadedmetadata', () => { if (want != null) v.currentTime = want; });
const now = () => want ?? v.currentTime;
function hand(t) { seek(t); free = !at(t); follow(t); }          // the person moved the playhead: let them watch from right there
function setMode(m) {
  mode = m; free = false; v.playbackRate = m === 'dead' ? 4 : 1;
  document.querySelectorAll('.modes button').forEach(b => b.setAttribute('aria-checked', b.dataset.mode === m));
}
document.querySelector('.modes').onclick = e => { const b = e.target.closest('button'); if (!b) return; setMode(b.dataset.mode); if (mode === 'dead') { const p = at(now()); if (p) seek(p.end); } v.play().catch(() => {}); };
function go(d) {
  const L = tab === 'look' ? live().filter(p => p.look) : tab === 'out' ? P.filter(p => p.out) : live(); if (!L.length) return;
  const i = L.findIndex(p => p.id === sel), t = now();
  const q = i >= 0 ? L[clamp(i + d, 0, L.length - 1)] : d > 0 ? L.find(p => p.start > t) || L[L.length - 1] : [...L].reverse().find(p => p.start < t) || L[0];
  pick(q.id, true);
}
function tick() {
  requestAnimationFrame(tick);
  if ($('edit').hidden || !G) return;
  if (!v.paused && !v.seeking && want == null) {
    const t = v.currentTime, p = at(t);
    if (mode === 'plays') {
      if (p) { free = false; if (p.id !== sel) { sel = p.id; render(); showRow(); } }
      else if (!free) {
        const cur = byId(sel), chosenOut = cur && cur.out && t >= cur.start - .05 && t < cur.end;
        if (!chosenOut) { const n = live().find(q => q.start > t - .01); if (n && !(cur && cur.out)) { sel = n.id; seek(n.start); render(); showRow(); } else v.pause(); }
      }
    } else if (mode === 'dead' && p) seek(p.end);
    else if (mode === 'all' && p && p.id !== sel) { sel = p.id; render(); showRow(); }
    follow(t);
  }
  draw();
}
$('pp').textContent = '▶'; v.onplay = () => { $('pp').textContent = '❚❚'; }; v.onpause = () => { $('pp').textContent = '▶'; draw(); };
v.onclick = () => DO.toggle();

/* ---- changing plays ---- */
function say(text, fn) { const f = $('flash'); f.textContent = text; f.hidden = false; f.onclick = () => { f.hidden = true; if (fn) fn(); }; clearTimeout(say.t); say.t = setTimeout(() => { f.hidden = true; }, 3800); }
function mark(p, side, t) { p[side] = +t.toFixed(3); p.hand = [...new Set([...(p.hand || []), side])]; }
function toggleOut() {
  const p = byId(sel); if (!p) return; const L = live(), i = L.indexOf(p), n = number(p);
  edit(() => { p.out = !p.out; if (!p.out) p.look = false; }, true);
  if (p.out) { const next = L[i + 1] || L[i - 1]; say(`Play ${n} taken out. Click to undo.`, () => step(undo, redo)); if (next && tab !== 'out') return pick(next.id, !v.paused); }
  else { tab = 'in'; say('Back in.'); }
  render(); showRow();
}
function good() {
  const p = byId(sel); if (!p || p.out) return; const next = live().find(q => q.look && q.start > p.start) || live().find(q => q.look && q !== p);
  if (p.look) edit(() => { p.look = false; }, true);
  if (next) { tab = tab === 'look' ? 'look' : 'in'; pick(next.id, true); } else { render(); say(holes().length ? 'Every play is checked. A few gaps are left to look at.' : 'All checked. Ready to export.'); }
}
const DO = {
  toggle() { if (v.paused) { if (mode === 'plays') { const p = byId(sel); if (p && !free && now() >= p.end - .05 && now() < p.end + .3 && p === live().at(-1)) seek(p.start); } v.play().catch(() => {}); } else v.pause(); },
  prev: () => go(-1), next: () => go(1),
  setIn() { const p = byId(sel), t = now(); if (!p) return say('Pick a play first.'); if (t > p.end - .5) return say('That\'s past the end of this play. Press N to add a new play here.'); edit(() => { mark(p, 'start', t); p.look = false; }); say(`Play ${number(p)} starts here now.`); },
  setOut() { const p = byId(sel), t = now(); if (!p) return say('Pick a play first.'); if (t < p.start + .5) return say('That\'s before this play starts. Press N to add a new play here.'); edit(() => { mark(p, 'end', t); p.look = false; }); say(`Play ${number(p)} ends here now.`); },
  add() {
    const t = now(); if (at(t)) return say('You\'re already inside a play. Press S to split it.'); v.pause(); const id = Math.random().toString(16).slice(2, 10);
    const L = live(), prev = Math.max(0, ...L.filter(p => p.end <= t).map(p => p.end)), next = Math.min(len(), ...L.filter(p => p.start > t).map(p => p.start));
    edit(() => { P.push({ id, start: +Math.max(prev, t - 3).toFixed(3), end: +Math.max(Math.min(next, t + 8), t + .5).toFixed(3), snap: +t.toFixed(3), look: false, out: false, mine: true, why: [], kind: '', label: '', players: '', q: '', down: '', hand: ['start', 'end'] }); }, true);
    if (mode === 'dead') setMode('plays'); tab = 'in'; pick(id, false); say('Play added. Drag its edges to fit, or press I and O as you watch.');
  },
  split() {
    const p = byId(sel), t = now(); if (!p || t < p.start + .5 || t > p.end - .5) return say('Put the playhead inside the play, then split.');
    edit(() => { const q = { ...p, id: Math.random().toString(16).slice(2, 10), start: +t.toFixed(3), snap: +t.toFixed(3), clock: '', hand: ['start', 'end'], why: [] }; mark(p, 'end', t); P.push(q); }); say('Split in two.');
  },
  zoomIn: () => zoom(.6), zoomOut: () => zoom(1 / .6)
};
document.querySelectorAll('[data-do]').forEach(b => { b.onclick = () => { DO[b.dataset.do](); b.blur(); }; });
$('undo').onclick = () => step(undo, redo);
$('lead').onchange = $('tail').onchange = () => {
  const a = clamp(+$('lead').value || 0, 0, 15), b = clamp(+$('tail').value || 0, 0, 15), dl = a - G.lead, dt = b - G.tail; $('lead').value = a; $('tail').value = b;
  edit(() => { for (const p of P) { const h = p.hand || []; if (!h.includes('start')) p.start = +clamp(p.start - dl, 0, p.end - .5).toFixed(3); if (!h.includes('end')) p.end = +clamp(p.end + dt, p.start + .5, len()).toFixed(3); } });
  G.lead = a; G.tail = b; undo = []; buttons(); say('Changed on every play you haven\'t trimmed by hand.');
};
addEventListener('keydown', e => {
  if ($('edit').hidden || e.metaKey || e.ctrlKey && e.key !== 'z' || e.altKey || document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, t = now();
  const map = { ' ': DO.toggle, ArrowUp: DO.prev, ArrowDown: DO.next, ArrowLeft: () => hand(t - (e.shiftKey ? 5 : 1)), ArrowRight: () => hand(t + (e.shiftKey ? 5 : 1)), ',': () => { v.pause(); hand(t - 1 / 30); }, '.': () => { v.pause(); hand(t + 1 / 30); },
    i: DO.setIn, o: DO.setOut, n: DO.add, s: DO.split, x: toggleOut, Delete: toggleOut, Backspace: toggleOut, Enter: good, z: () => e.shiftKey ? step(redo, undo) : step(undo, redo), '+': DO.zoomIn, '=': DO.zoomIn, '-': DO.zoomOut, '?': () => $('keysBox').showModal() };
  if (map[k]) { e.preventDefault(); if (e.target.tagName === 'BUTTON') e.target.blur(); map[k](); }
});
$('keysBtn').onclick = () => $('keysBox').showModal();

/* ---------------------------------------------------------------- timeline */
const line = $('line'), mini = $('mini'), C = { play: '#ffd200', look: '#5ee1ff', ink: '#f4f5f6', soft: '#a0a7b1', line: '#2c3037', bg: '#0b0c0e' };
const RULE = 18, FILM = 78, X = t => (t - view.a) / view.span * line.clientWidth, T = x => view.a + x / line.clientWidth * view.span;
let drag = null, queued = false;
function setView(a, span) { view.span = clamp(span, Math.min(12, len()), len()); view.a = clamp(a, 0, len() - view.span); draw(); }
function zoom(f, x = X(now())) { const w = line.clientWidth, k = clamp(x / w, 0, 1), t = T(k * w), s = clamp(view.span * f, Math.min(12, len()), len()); setView(t - k * s, s); }
function follow(t, center) { if (drag) return; if (center || t < view.a || t > view.a + view.span) setView(t - view.span * .15, view.span); }
function draw() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } }
function fit(c) { const r = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; }
function strip(n) { if (!strips[n]) { const i = strips[n] = new Image(); i.onload = draw; i.src = file(G.id, 'strip/' + (n + 1)); } return strips[n]; }
function paint() {
  if ($('edit').hidden || !G) return;
  const t = now(), L = live(), here = at(t), cur = byId(sel);
  $('clock').textContent = `${time(t, true)} / ${time(len())}`;
  const tag = $('tag'), shown = here || (cur && cur.out && t >= cur.start && t < cur.end ? cur : null);
  tag.className = 'tag' + (!shown || shown.out ? ' dead' : shown.look ? ' look' : ''); tag.textContent = !shown ? 'Dead time' : shown.out ? 'Taken out' : 'Play ' + number(shown) + (shown.down ? ' · ' + shown.down : '');
  /* whole game */
  { const [g, w, h] = fit(mini), x = s => s / len() * w; g.fillStyle = C.bg; g.fillRect(0, 0, w, h);
    for (const p of L) { g.fillStyle = p.look ? C.look : C.play; g.fillRect(x(p.start), 4, Math.max(1.5, x(p.end) - x(p.start)), h - 8); }
    g.strokeStyle = C.ink; g.strokeRect(x(view.a) + .5, .5, Math.max(6, x(view.span)) - 1, h - 1); g.fillStyle = '#fff'; g.fillRect(x(t) - 1, 0, 2, h); }
  /* zoomed in */
  const [g, w, h] = fit(line); g.fillStyle = C.bg; g.fillRect(0, 0, w, h); g.font = '11px Inter,system-ui,sans-serif'; g.textBaseline = 'middle';
  const gap = [1, 2, 5, 10, 30, 60, 120, 300, 600, 1200].find(s => s / view.span * w > 64) || 1800;
  g.fillStyle = C.soft; for (let s = Math.ceil(view.a / gap) * gap; s < view.a + view.span; s += gap) { const x = X(s); g.fillRect(x, 0, 1, 5); g.fillText(time(s), x + 4, 9); }
  const every = G.found.stripEvery, tw = FILM * 16 / 9, from = Math.floor(view.a / view.span * w / tw) * tw - view.a / view.span * w;
  for (let x = from; x < w; x += tw) { const i = Math.floor(clamp(T(x + tw / 2), 0, len() - 1) / every), im = strip(Math.floor(i / 100)); if (im.complete && im.naturalWidth) g.drawImage(im, i % 10 * 160, Math.floor(i % 100 / 10) * 90, 160, 90, x, RULE, tw, FILM); }
  const low = RULE + FILM + 4, deep = h - low;
  /* dead time goes dark, plays stay lit */
  g.fillStyle = 'rgba(11,12,14,.74)'; let x0 = 0; for (const p of L) { const a = X(p.start), b = X(p.end); if (b < 0 || a > w) continue; if (a > x0) g.fillRect(x0, RULE, a - x0, FILM); x0 = Math.max(x0, b); } if (x0 < w) g.fillRect(x0, RULE, w - x0, FILM);
  const M = G.found.move, mh = G.found.moveHz; for (let x = 0; x < w; x += 2) { const s = T(x), y = (M[Math.floor(s * mh)] || 0) / 99 * (deep - 8); g.fillStyle = '#3b414a'; g.fillRect(x, h - y, 1.5, y); }
  g.fillStyle = '#6fe08d'; const B = G.found.board; for (let i = 1; i < B.length; i++) if (moved(B[i - 1], B[i])) { const x = X(B[i].t); if (x > -80 && x < w) { g.fillRect(x, low, 2, deep); g.fillText(downText(B[i]), x + 5, low + 7); } }
  g.fillStyle = '#fff'; for (const [s, k] of G.found.whistles) if (k >= .6) { const x = X(s); if (x > -3 && x < w) g.fillRect(x, low + 12, 2, deep - 12); }
  for (const p of P) { const a = X(p.start), b = X(p.end); if (b < 0 || a > w) continue; const on = p.id === sel, c = p.look ? C.look : C.play;
    if (p.out) { g.setLineDash([4, 4]); g.strokeStyle = on ? C.ink : C.soft; g.lineWidth = 1; g.strokeRect(a + .5, RULE + .5, b - a - 1, FILM - 1); g.setLineDash([]); continue; }
    g.strokeStyle = c; g.lineWidth = on ? 4 : 2; g.strokeRect(a + g.lineWidth / 2, RULE + g.lineWidth / 2, Math.max(1, b - a - g.lineWidth), FILM - g.lineWidth);
    if (on) { g.fillStyle = c; g.fillRect(a, RULE, 8, FILM); g.fillRect(b - 8, RULE, 8, FILM); }
    if (b - a > 26) { const n = String(number(p)); g.font = '15px Anton,Impact,sans-serif'; const nw = g.measureText(n).width + 12, nx = Math.max(a, 0) + (on ? 8 : 0); g.fillStyle = c; g.fillRect(nx, RULE, nw, 21); g.fillStyle = '#14130a'; g.fillText(n, nx + 6, RULE + 11); g.font = '11px Inter,system-ui,sans-serif'; } }
  const px = X(t); g.fillStyle = '#fff'; g.fillRect(px - 1, 0, 2, h); g.beginPath(); g.moveTo(px - 6, 0); g.lineTo(px + 6, 0); g.lineTo(px, 9); g.fill();
}
function grabbed(e) {
  const r = line.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (y < RULE || y > RULE + FILM) return { x };
  let best = null; for (const p of live()) for (const side of ['start', 'end']) { const d = Math.abs(X(p[side]) + (side === 'start' ? 3 : -3) - x) - (p.id === sel ? 4 : 0); if (d < 8 && (!best || d < best.d)) best = { d, p, side }; }
  return best ? { x, ...best } : { x, on: P.find(p => p.out === false && x >= X(p.start) && x <= X(p.end)) };
}
line.onpointermove = e => {
  if (!drag) { const h = grabbed(e); line.style.cursor = h.side ? 'ew-resize' : 'pointer'; return; }
  const x = e.clientX - line.getBoundingClientRect().left;
  if (drag.side) {
    if (!drag.moving) { if (Math.abs(x - drag.x) < 3) return; drag.moving = true; undo.push(shot()); redo = []; }
    const p = byId(drag.id), t = clamp(T(x) + drag.off, drag.side === 'end' ? p.start + .5 : 0, drag.side === 'start' ? p.end - .5 : len()); mark(p, drag.side, t); p.look = false; seek(drag.side === 'end' ? t - .04 : t);
  } else seek(T(x));
};
line.onpointerdown = e => {
  line.setPointerCapture(e.pointerId); const h = grabbed(e); v.pause();
  if (h.side) { if (sel !== h.p.id) { sel = h.p.id; render(); showRow(); } drag = { side: h.side, id: h.p.id, x: h.x, off: h.p[h.side] - T(h.x) }; seek(h.side === 'end' ? h.p.end - .04 : h.p.start); }
  else { drag = { x: h.x }; if (h.on && h.on.id !== sel) { sel = h.on.id; if (tab !== 'in') tab = 'in'; render(); showRow(); } seek(T(h.x)); }
};
line.onpointerup = line.onpointercancel = () => { if (!drag) return; const d = drag; drag = null; if (d.moving) { order(); touch(); render(); buttons(); showRow(); } free = !at(now()); };
line.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey) zoom(Math.exp(e.deltaY * .01), e.clientX - line.getBoundingClientRect().left); else setView(view.a + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / line.clientWidth * view.span, view.span); }, { passive: false });
const jump = e => { const t = clamp((e.clientX - mini.getBoundingClientRect().left) / mini.clientWidth, 0, 1) * len(); seek(t); free = !at(t); setView(t - view.span / 2, view.span); };
mini.onpointerdown = e => { mini.setPointerCapture(e.pointerId); v.pause(); drag = null; jump(e); mini.onpointermove = jump; };
mini.onpointerup = mini.onpointercancel = () => { mini.onpointermove = null; };
addEventListener('resize', draw);

/* ---------------------------------------------------------------- export */
$('exportBtn').onclick = async () => {
  await flush(); const L = live(), D = $('exportBox'), look = L.filter(p => p.look).length + holes().length, sum = L.reduce((s, p) => s + p.end - p.start, 0); v.pause();
  if (!L.length) return say('There are no plays to export yet.');
  D.innerHTML = `<h2>Export ${L.length} plays</h2><p>${time(sum)} of football out of a ${time(len())} video.</p>
    ${look ? `<p style="color:var(--look)">${look} ${look === 1 ? 'spot still needs' : 'spots still need'} a look. You can export now and come back to ${look === 1 ? 'it' : 'them'} later.</p>` : ''}
    <label class="opt"><input type="checkbox" checked disabled><span>One clip per play<small>Plus a picture for each, and a playlist file for the player app.</small></span></label>
    <label class="opt"><input type="checkbox" id="xMovie" checked><span>One video with every play back to back<small>No dead time. Ready to put on YouTube.</small></span></label>
    <label class="opt"><span>Quality <select id="xH"><option value="720">720p, smaller files</option>${G.info.h > 720 ? `<option value="1080">1080p, sharper</option>` : ''}</select></span></label>
    <p class="oops" id="xErr" hidden></p><div class="end"><button class="btn go" id="xGo">Export</button><button class="btn" data-close>Not yet</button></div>`;
  D.showModal();
  $('xGo').onclick = async () => {
    const id = G.id, stop = m => { $('xErr').hidden = false; $('xErr').textContent = m; };
    try { await api('/' + id + '/export', 'POST', { height: +$('xH').value, movie: $('xMovie').checked }); } catch (e) { return stop(e.message); }
    const movie = $('xMovie').checked;
    D.innerHTML = `<h2>Exporting</h2><div class="bar"><i></i><span></span></div><p class="quiet">You can close this and keep working. The export uses the plays as they are now.</p><div class="end"><button class="btn" id="xStop">Stop</button><button class="btn" data-close>Close</button></div>`;
    $('xStop').onclick = () => api('/' + id + '/stop', 'POST').catch(() => {});
    for (;;) {
      await wait(700); let j; try { j = await api('/' + id + '/job'); } catch { continue; }
      const bar = D.querySelector('.bar');
      if (!j.done) { if (bar) { bar.firstElementChild.style.width = j.part * 100 + '%'; bar.lastElementChild.textContent = `${j.words} · ${Math.round(j.part * 100)}%`; } continue; }
      D.innerHTML = j.error ? `<h2>Export stopped</h2><p>${esc(j.error)}</p><div class="end"><button class="btn" data-close>Close</button></div>`
        : `<h2>${L.length} plays exported</h2><ul style="padding-left:1.1rem"><li><code>clips</code> one video per play</li>${movie ? '<li><code>all-plays.mp4</code> the game with no dead time</li><li><code>youtube-description.txt</code> a time for every play, to paste under the video</li>' : ''}<li><code>plays.csv</code> opens in Excel or Google Sheets</li><li><code>playlist.json</code> for the player app</li></ul><div class="end"><button class="btn go" id="xOpen">Open the folder</button><button class="btn" data-close>Done</button></div>`;
      if (!j.error) $('xOpen').onclick = () => api('/' + id + '/open', 'POST').catch(e => say(e.message));
      if (!D.open && G && G.id === id) say(j.error || 'Export finished.'); return;
    }
  };
};

requestAnimationFrame(tick); route();
})();
