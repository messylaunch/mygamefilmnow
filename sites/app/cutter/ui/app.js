/* Play Cutter editor. One rule everywhere: nothing disappears without the person saying so. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const time = (t, tenth) => { t = Math.max(0, t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = tenth ? (t % 60).toFixed(1).padStart(4, '0') : String(Math.floor(t % 60)).padStart(2, '0'); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + s; };
/* what kind of play it was and how it came out. One tap or one key each, and never required: a whole game can go out with none of it filled in.
   The chips are the short list; the kinds after them are older names a saved game may still carry. The letters are the keys. */
const KINDS = { '': '', run: 'Run', pass: 'Pass', punt: 'Punt', kickoff: 'Kickoff', fg: 'Field goal', pat: 'Extra point', def: 'Defense', sweep: 'Sweep', deep: 'Deep ball', kick: 'Kick' };
const RESULTS = { td: 'Touchdown', first: 'First down', turnover: 'Turnover', flag: 'Flag', good: 'Kick good' };
const NAMES = { kind: KINDS, result: RESULTS };
const CHIPS = { kind: [['run', 'u'], ['pass', 'p'], ['punt', 'b'], ['kickoff', 'c'], ['fg', 'g'], ['pat', 'e']], result: [['td', 'd'], ['first', 'w'], ['turnover', 'v'], ['flag', 'q'], ['good', 'h']] };
const FLOOR = 1;   // a clip never opens less than this before its snap, or stops less than this after its end (detect.py and play_cutter.py hold the same line)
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
  if (rec) markEnd(now(), true);
  voStop(); if (V.saving) await V.saving;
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
const v = $('v'), S = $('screen');
let sel = null, tab = 'in', mode = 'plays', free = false, view = { a: 0, span: 150 }, undo = [], redo = [], strips = [], dirty = false, saving = null, timer = 0;
let rec = null, details = false;   // the play being marked as the game rolls, and whether "More details" is open in the list
const len = () => G.info.duration;
const live = () => P.filter(p => !p.out);
const order = () => P.sort((a, b) => a.start - b.start);
const byId = id => P.find(p => p.id === id);
const at = t => live().find(p => t >= p.start - .02 && t < p.end);

function openGame(g) {
  screen('edit'); G = g; P = g.plays; G.clear = g.clear || []; G.audio = sound(g.audio); G.voice = voice(g.voice); voReset(); undo = []; redo = []; dirty = false; free = false; rec = null;
  G.lead = clamp(+g.lead || 3, FLOOR, 15); G.tail = clamp(+g.tail || 2, FLOOR, 15);
  $('title').value = g.title; $('lead').value = G.lead; $('tail').value = G.tail; $('saved').textContent = ''; $('keyBoard').hidden = !g.found.sawBoard;
  v.src = file(g.id, 'video'); strips = [];
  view = { a: 0, span: Math.min(150, len()) }; tab = 'in'; setMode(live().length ? 'plays' : 'all');   // nothing found yet: just watch, and mark plays as they happen
  order(); sel = null; const first = live()[0]; if (first) pick(first.id, false);
  render(); buttons(); markUI(); soundUI(); voUI(); tune(); wake();
}

/* ---- saving + undo ---- */
const shot = () => JSON.stringify({ P, clear: G.clear, takes: G.voice.takes });
function edit(fn, quiet) {
  undo.push(shot()); if (undo.length > 200) undo.shift(); redo = [];
  fn(); order(); touch(); if (!quiet) render(); buttons();
}
function step(from, to) { if (!from.length) return; to.push(shot()); const s = JSON.parse(from.pop()); P = s.P; G.clear = s.clear; G.voice.takes = s.takes || []; if (!byId(sel)) sel = null; if (rec && !byId(rec.id)) { rec = null; markUI(); } touch(); render(); buttons(); voUI(); }
function buttons() { $('undo').disabled = !undo.length; }
function touch() { dirty = true; $('saved').textContent = 'Saving…'; $('saved').className = ''; clearTimeout(timer); timer = setTimeout(flush, 500); }
async function flush() {
  clearTimeout(timer); if (saving) await saving; if (!dirty || !G) return;
  dirty = false; const id = G.id;
  saving = api('/' + id, 'PUT', { plays: P, title: $('title').value, lead: +$('lead').value || 0, tail: +$('tail').value || 0, clear: G.clear, audio: G.audio, voice: G.voice }).then(d => {
    if (!G || G.id !== id) return;
    $('saved').textContent = dirty ? 'Saving…' : 'Saved';
    for (const s of d.plays) { const p = byId(s.id); if (p) { for (const k of ['q', 'down', 'gain', 'pts']) if (!(p.hand || []).includes(k)) p[k] = s[k]; p.guess = s.guess || {}; } }   // the guesses come back fresh: confirm a touchdown and the next play becomes "Extra point?"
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
  for (const m of (G.found && G.found.maybe) || []) {
    const g = gaps.find(g => m.t >= g.a && m.end <= g.b); if (!g || g.why || G.clear.some(t => t >= g.a && t <= g.b)) continue;
    g.why = `Players were moving at ${time(m.t)}, but there's no play marked.`; g.a2 = Math.max(g.a, m.t - 5); g.m = m;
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
  $('rows').innerHTML = items.map(x => x.html).join('') || `<p class="none">${tab === 'look' ? 'Nothing left to check. Watch <b>Dead time</b> once if you want to be certain no play is missing, then export.' : tab === 'out' ? 'Plays you take out land here. You can always put them back.' : 'No plays yet. Scrub to one and press <b>+ Add play</b>.'}</p>`;
  if (!$('vo').hidden) voUI();
  draw();
}
const number = p => live().indexOf(p) + 1;
/* a label somebody picked reads as plain words. A guess from the scoreboard reads lighter, with a question mark, until somebody says yes */
const guessed = (p, f) => !p[f] && p.guess && NAMES[f][p.guess[f]] ? p.guess[f] : '';
const said = (p, f) => p[f] && NAMES[f][p[f]] ? esc(NAMES[f][p[f]]) : guessed(p, f) ? `<i class="maybe">${esc(NAMES[f][guessed(p, f)])}?</i>` : '';
function headHtml(p) {
  const bits = [esc(p.down || ''), said(p, 'kind'), said(p, 'result')].filter(Boolean).join(' · ');
  const sub = [p.label && bits, esc(p.q || ''), esc(p.clock || ''), p.gain ? (p.gain > 0 ? '+' : '') + p.gain + ' yds' : '', p.pts ? '+' + p.pts + ' pts' : '', p.players && esc('#' + p.players.replace(/#/g, '').trim().split(/[\s,]+/).join(' #'))].filter(Boolean).join(' · ');
  return `<div class="n">${p.out ? '–' : number(p)}</div><img loading="lazy" alt="" src="${file(G.id, 'thumb?t=' + (p.snap ?? p.start + 1).toFixed(1))}"><span><b>${p.label ? esc(p.label) : bits || 'Play'}</b><small>${sub || time(p.start)}</small></span><div class="len">${rec && rec.id === p.id ? 'marking…' : (p.end - p.start).toFixed(1) + 's'}</div>`;
}
function labels(p) {
  const chip = (f, k, key) => { const g = guessed(p, f) === k; return `<button class="chip${g ? ' maybe' : ''}" data-set="${f}" data-val="${k}" aria-pressed="${p[f] === k}"${g ? ' title="A guess from the scoreboard. Tap it if it\'s right"' : ''}>${esc(NAMES[f][k] || k)}${g ? '?' : ''}${key ? `<kbd>${key.toUpperCase()}</kbd>` : ''}</button>`; };
  const row = (f, name) => `<div class="chips" role="group" aria-label="${name}">${CHIPS[f].map(([k, key]) => chip(f, k, key)).join('')}${p[f] && !CHIPS[f].some(c => c[0] === p[f]) ? chip(f, p[f]) : ''}</div>`;
  return row('kind', 'Kind of play') + row('result', 'What happened') + (guessed(p, 'kind') || guessed(p, 'result') ? '<p class="hint">Dashed is a guess from the scoreboard. Tap it or press Y if it\'s right.</p>' : '');
}
function row(p) {
  const on = p.id === sel; const F = (k, label, extra = '') => `<label ${extra}>${label}<input data-f="${k}" value="${esc(p[k])}"></label>`;
  return `<div class="row ${p.look && !p.out ? 'look' : ''} ${p.out ? 'out' : ''} ${on ? 'on' : ''}" data-id="${p.id}"><button class="head">${headHtml(p)}</button>${on ? `<div class="more">
    ${(p.why || []).length ? `<p class="why">${p.look ? 'Not sure about this one. ' : ''}${esc(p.why.join('. '))}.</p>` : ''}
    <div class="acts">${p.look && !p.out ? '<button class="btn go" data-act="ok">Looks good</button>' : ''}<button class="btn" data-act="out">${p.out ? 'Put it back' : 'Take it out'}</button></div>
    ${p.out ? '' : `<div class="labels">${labels(p)}</div>`}
    <details class="extra"${details ? ' open' : ''}><summary>More details</summary><div class="fields">${F('down', 'Down')}${F('q', 'Quarter')}
      ${F('label', 'What happened, in your words', 'class="wide"')}${F('players', 'Player numbers', 'class="wide"')}</div></details></div>` : ''}</div>`;
}
function hole(h) {
  return `<div class="gap" data-a="${h.a2 ?? h.a}" data-b="${h.b}" data-g="${h.a}"${h.m ? ` data-mt="${h.m.t}" data-me="${h.m.end}"` : ''}><b>Missed play?</b><p>${esc(h.why)}</p><div class="acts">${h.m ? '<button class="btn" data-hole="add">Add it</button>' : ''}<button class="btn" data-hole="watch">Watch it fast</button><button class="btn" data-hole="clear">Nothing here</button></div></div>`;
}
function heads() {
  document.querySelectorAll('#rows .row').forEach(r => { const p = byId(r.dataset.id); if (!p) return;
    const h = r.querySelector('.head'), html = headHtml(p); if (h.dataset.was !== html) { h.innerHTML = html; h.dataset.was = html; }
    const l = r.querySelector('.labels'); if (l) { const html = labels(p); if (l.dataset.was !== html) { const at = document.activeElement && l.contains(document.activeElement) ? document.activeElement.dataset : null; l.innerHTML = html; l.dataset.was = html; if (at) { const b = l.querySelector(`[data-set="${at.set}"][data-val="${at.val}"]`); if (b) b.focus(); } } } });
  draw();
}
$('rows').onclick = e => {
  const h = e.target.closest('[data-hole]');
  if (h) { const g = h.closest('.gap'), a = +g.dataset.a, b = +g.dataset.b;
    if (h.dataset.hole === 'clear') { edit(() => G.clear.push((+g.dataset.g + b) / 2)); return say('Marked as nothing here.', ['Undo', () => step(undo, redo)]); }   // the video stays where it is
    if (h.dataset.hole === 'add') return addPlay(+g.dataset.mt, +g.dataset.me, { look: true, why: ['Players were moving here, with no snap to see'] }, 'Added. It\'s blue until you say it looks good.');
    setMode('dead'); seek(a); follow(a, true); return v.play(); }
  const r = e.target.closest('.row'); if (!r) return; const act = e.target.closest('[data-act]'), chip = e.target.closest('[data-set]');
  if (chip) return label(byId(r.dataset.id), chip.dataset.set, chip.dataset.val);
  if (act) return act.dataset.act === 'ok' ? good() : toggleOut();
  if (e.target.closest('.head')) pick(r.dataset.id, true);
};
$('rows').addEventListener('change', e => {
  const f = e.target.dataset.f; if (!f) return; const p = byId(e.target.closest('.row').dataset.id);
  edit(() => { p[f] = e.target.value.trim(); p.hand = [...new Set([...(p.hand || []), f])]; }, true); heads();
});
$('rows').addEventListener('toggle', e => { if (e.target.matches('.extra')) details = e.target.open; }, true);
document.querySelector('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.tab; render(); } };

/* ---- labels: one tap or one key, on the play that's picked. Nothing here moves the video ---- */
function label(p, f, val) {
  if (!p || p.out) return say('Pick a play first.');
  const off = p[f] === val; edit(() => { p[f] = off ? '' : val; }, true); heads();
  say(`Play ${number(p)}: ${off ? 'not ' + NAMES[f][val].toLowerCase() + ' any more' : NAMES[f][val].toLowerCase()}`);
}
function yes() {      // the guesses on this play are right
  const p = byId(sel); if (!p || p.out) return say('Pick a play first.'); const g = ['kind', 'result'].filter(f => guessed(p, f));
  if (!g.length) return say('There\'s no guess on this play.');
  const words = g.map(f => NAMES[f][p.guess[f]].toLowerCase()).join(', '); edit(() => { for (const f of g) p[f] = p.guess[f]; }, true); heads(); say(`Play ${number(p)}: ${words}`);
}
function same() {     // the same labels as the play before
  const p = byId(sel); if (!p || p.out) return say('Pick a play first.'); const L = live(), q = L[L.indexOf(p) - 1];
  if (!q || !(q.kind || q.result)) return say('The play before has no labels to copy.');
  edit(() => { p.kind = q.kind || ''; p.result = q.result || ''; }, true); heads(); say(`Play ${number(p)}: ${[KINDS[q.kind], RESULTS[q.result]].filter(Boolean).join(', ').toLowerCase()}, same as the play before`);
}

/* ---- choosing + watching ---- */
function pick(id, play) {
  const p = byId(id); if (!p) return; if (rec && rec.id !== id) markEnd(now(), true); sel = id; free = false;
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
  if (rec && m !== 'all') markEnd(now(), true);
  mode = m; free = false; speedUI();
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
  if (rec) markGrow();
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
  voTick();
  draw();
}

/* ---- marking plays while the game keeps rolling: press once when it starts, once when it ends ---- */
const newId = () => Math.random().toString(16).slice(2, 10);
const wall = p => Math.min(len(), ...live().filter(q => q !== p && q.start > p.start).map(q => q.start));   // a marked play stops where the next one starts
function markUI() { const on = !!rec; document.querySelectorAll('[data-do=mark]').forEach(b => b.classList.toggle('on', on)); $('markBtn').lastElementChild.textContent = on ? 'End play' : 'Mark play'; $('rec').hidden = !on; }
const before = p => Math.max(0, ...live().filter(q => q !== p && q.start < p.start).map(q => q.end)), after = p => Math.min(len(), ...live().filter(q => q !== p && q.start > p.start).map(q => q.start));
const newPlay = (snap, start, end, more) => ({ id: newId(), start: +start.toFixed(3), end: +end.toFixed(3), snap: +snap.toFixed(3), look: false, out: false, mine: true, why: [], kind: '', result: '', label: '', players: '', q: '', down: '', hand: [], ...more });
const secs = x => +x.toFixed(1) + (Math.abs(x - 1) < .05 ? ' second' : ' seconds');
/* T is pressed when the ball is snapped, so the clip opens G.lead seconds before that (or right after the play before, if that's closer) */
function markStart(t, from) {
  const inside = at(t); if (inside) return say(`You're already inside play ${number(inside)}. "End here" ends it at this spot.`);
  if (mode !== 'all') setMode('all');
  const prev = Math.max(0, ...live().filter(p => p.end <= t + .01).map(p => p.end)), start = from ?? Math.max(prev, t - G.lead), p = newPlay(t, start, Math.min(len(), t + .5));
  edit(() => { P.push(p); }, true);
  rec = { id: p.id }; sel = p.id; tab = 'in'; render(); showRow(); markUI();
  say(t - start > .05 ? `Marking from ${secs(t - start)} back. Press T again when the play is over.` : 'Marking. Press T again when the play is over.');
}
/* ...and again when it's over, so the clip runs G.tail seconds past that (or up to the next play) */
function markEnd(t, quiet, to) {
  const p = byId(rec && rec.id); rec = null; markUI(); if (!p) return;
  p.end = +clamp(to ?? t + G.tail, p.start + .5, wall(p)).toFixed(3); p.stop = +clamp(to == null ? t : to - FLOOR, Math.min(p.snap, p.end), p.end).toFixed(3);
  order(); touch(); render(); showRow(); free = !at(now());
  if (!quiet) say(`Play ${number(p)} marked, ${secs(p.end - p.start)}.`, ['Undo', () => step(undo, redo)]);
}
function markGrow() {
  const p = byId(rec.id); if (!p) { rec = null; return markUI(); }
  const t = now(), w = wall(p);
  if (!v.paused && t >= w - .03) { markEnd(w, true, w); return say('Stopped where the next play starts.'); }
  p.end = +clamp(t + .3, p.start + .5, w).toFixed(3);
  put($('recWords'), `Marking play ${number(p)} · ${Math.max(0, t - p.start).toFixed(1)}s`);
}
function markDrop() { const i = P.findIndex(p => p.id === rec.id); rec = null; if (i >= 0) { P.splice(i, 1); undo.pop(); } sel = null; markUI(); touch(); render(); buttons(); say('Not marked.'); }

/* ---- changing plays ---- */
function say(text, ...acts) {      // a line of words over the video, with a button or two when there is something to do about it: say('Taken out.', ['Undo', fn], ['Next play', fn])
  const f = $('flash'); acts = acts.filter(Boolean);
  f.innerHTML = `<span>${esc(text)}</span>` + acts.map((a, i) => `<button data-i="${i}">${esc(a[0])}</button>`).join(''); f.hidden = false;
  f.onclick = e => { const b = e.target.closest('button'); if (!b && acts.length) return; f.hidden = true; if (b) acts[+b.dataset.i][1](); };
  clearTimeout(say.t); say.t = setTimeout(() => { f.hidden = true; }, acts.length ? 8000 : 3800);
}
function mark(p, side, t) { p[side] = +t.toFixed(3); p.hand = [...new Set([...(p.hand || []), side])]; }   // an edge the person put exactly here: the two numbers under the timeline leave it alone
const unhand = (p, side) => { p.hand = (p.hand || []).filter(x => x !== side); };
/* Taking a play out leaves the video right where it is, still rolling. Nothing skips ahead: what comes next may be the very thing you wanted to see. */
function toggleOut() {
  const p = byId(sel); if (!p) return; const n = number(p);
  edit(() => { p.out = !p.out; if (!p.out) p.look = false; }, true);
  if (p.out) { free = true; say(`Play ${n} taken out.`, ['Undo', () => step(undo, redo)], live().length ? ['Next play', () => go(1)] : null); }
  else { tab = 'in'; free = !at(now()); say('Back in.'); }
  render(); showRow();
}
/* Same for "Looks good": the play is checked and the video carries on. Going to the next one to check is its own button. */
function good() {
  const p = byId(sel); if (!p || p.out) return; const n = number(p), was = p.look;
  if (was) edit(() => { p.look = false; }, true);
  render(); showRow();
  const left = live().filter(q => q.look), next = left.find(q => q.start > p.start) || left[0];
  if (next) say(`Play ${n} looks good. ${left.length} more to check.`, ['Next to check', () => pick(next.id, true)], was ? ['Undo', () => step(undo, redo)] : null);
  else say(holes().length ? 'Every play is checked. A few gaps are left to look at.' : 'All checked. Ready to export.');
}
/* a new play around a snap and an end: the buffer goes on, and it never runs into the plays beside it */
function addPlay(snap, stop, more, words) {
  const L = live(), prev = Math.max(0, ...L.filter(p => p.end <= snap).map(p => p.end)), next = Math.min(len(), ...L.filter(p => p.start > snap).map(p => p.start));
  const end = Math.max(Math.min(next, stop + G.tail), snap + .5), p = newPlay(snap, Math.max(prev, snap - G.lead), end, { stop: +Math.min(stop, end).toFixed(3), ...more });
  edit(() => { P.push(p); }, true);
  if (mode === 'dead') setMode('plays'); tab = p.look && tab === 'look' ? 'look' : 'in'; pick(p.id, false); say(words);
}
/* plays that got pushed into each other (the numbers under the timeline grew) meet in the gap: each keeps its second, and an edge a person placed isn't moved */
function apart() {
  const L = live().sort((a, b) => a.start - b.start);
  for (let i = 0; i + 1 < L.length; i++) {
    const a = L[i], b = L[i + 1]; if (a.end <= b.start) continue;
    const ha = (a.hand || []).includes('end'), hb = (b.hand || []).includes('start'), lo = a.stop != null ? a.stop + FLOOR : a.start + .5, hi = b.snap != null ? b.snap - FLOOR : b.end - .5;
    const m = ha && !hb ? a.end : hb && !ha ? b.start : lo <= hi ? clamp((a.end + b.start) / 2, lo, hi) : (lo + hi) / 2;
    a.end = b.start = +clamp(m, a.start + .5, b.end - .5).toFixed(3);
  }
}
const DO = {
  toggle() { if (v.paused) { if (mode === 'plays') { const p = byId(sel); if (p && !free && now() >= p.end - .05 && now() < p.end + .3 && p === live().at(-1)) seek(p.start); } v.play().catch(() => {}); } else v.pause(); },
  prev: () => go(-1), next: () => go(1),
  /* "Start here" means the snap is here: the clip opens G.lead seconds before it, so it never starts right on the ball. For an exact edge there are the arrows and the timeline. */
  setIn() {
    const p = byId(sel), t = now(); if (!p) return say('Pick a play first.'); if (t > p.end - .5) return say('That\'s past the end of this play. Press T to mark a new play here.');
    const start = clamp(t - G.lead, before(p), p.end - .5);
    edit(() => { p.snap = +t.toFixed(3); p.start = +start.toFixed(3); unhand(p, 'start'); p.look = false; }); if (!at(now())) free = true;
    say(t - start > .05 ? `Play ${number(p)} starts ${secs(t - start)} before this spot now.` : `Play ${number(p)} starts here now, right after the play before.`);
  },
  /* ending a play no longer jumps anywhere: the game keeps rolling from where you are */
  setOut() {
    if (rec) return markEnd(now()); const p = byId(sel), t = now(); if (!p) return say('Pick a play first.'); if (t < p.start + .5) return say('That\'s before this play starts. Press T to mark a new play here.');
    const end = clamp(t + G.tail, p.start + .5, after(p));
    edit(() => { p.stop = +t.toFixed(3); p.end = +end.toFixed(3); unhand(p, 'end'); p.look = false; }); free = !at(now());
    say(end - t > .05 ? `Play ${number(p)} ends ${secs(end - t)} after this spot now.` : `Play ${number(p)} ends here now, right before the next play.`);
  },
  mark() { if (rec) markEnd(now()); else markStart(now()); },
  inBack: () => nudge('start', -.5), inFwd: () => nudge('start', .5), outBack: () => nudge('end', -.5), outFwd: () => nudge('end', .5),
  back10: () => hand(now() - 10), fwd10: () => hand(now() + 10),
  add() { const t = now(); if (at(t)) return say('You\'re already inside a play. Press S to split it.'); v.pause(); addPlay(t, t + 6, {}, `Play added, starting ${secs(Math.min(G.lead, t))} before this spot. Press I and O as you watch to fit it.`); },
  /* the second play starts a second before the spot, so pressing S right on its snap still leaves it a run-up */
  split() {
    if (rec) { const t = now(), cut = Math.max(byId(rec.id).start + .5, t - FLOOR); markEnd(t, true, cut); return markStart(t, cut); }   // while marking: this play ends and the next one starts
    const p = byId(sel), t = now(); if (!p || t < p.start + 1.5 || t > p.end - .5) return say('Put the playhead inside the play, then split.');
    const cut = +(t - FLOOR).toFixed(3);
    edit(() => {
      const q = { ...p, id: newId(), start: cut, snap: +t.toFixed(3), clock: '', why: [], guess: {}, hand: (p.hand || []).filter(x => x !== 'start') }; if (q.stop != null && q.stop <= t) delete q.stop;
      p.end = cut; unhand(p, 'end'); p.stop = +clamp(p.stop ?? cut, Math.min(p.snap ?? p.start, cut), Math.max(p.start, cut - FLOOR)).toFixed(3); P.push(q);
    });
    say('Split in two. The second play starts 1 second before this spot.');
  },
  zoomIn: () => zoom(.6), zoomOut: () => zoom(1 / .6)
};
/* a half-second earlier or later, without stopping the game */
function nudge(side, d) {
  const p = byId(sel); if (!p || p.out) return say('Pick a play first.');
  const t = side === 'start' ? clamp(p.start + d, 0, p.end - .5) : clamp(p.end + d, p.start + .5, len());
  edit(() => { mark(p, side, t); p.look = false; }, true); heads(); if (!at(now())) free = true;
  say(`Play ${number(p)} ${side === 'start' ? 'starts' : 'ends'} at ${time(t, true)} now.`);
}
document.querySelectorAll('[data-do]').forEach(b => { b.onclick = () => { DO[b.dataset.do](); b.blur(); wake(); }; });
$('undo').onclick = () => step(undo, redo);
/* The two numbers: seconds before the snap, seconds after the whistle. Never under one. A new number goes on every play, except an edge somebody dragged into place. */
$('lead').onchange = $('tail').onchange = () => {
  const a = clamp(+$('lead').value || FLOOR, FLOOR, 15), b = clamp(+$('tail').value || FLOOR, FLOOR, 15), dl = a - G.lead, dt = b - G.tail; $('lead').value = a; $('tail').value = b; if (!dl && !dt) return;
  edit(() => {
    for (const p of P) { const h = p.hand || [];
      if (!h.includes('start')) p.start = +clamp(Math.min(p.start - dl, p.snap != null ? p.snap - a : Infinity), 0, p.end - .5).toFixed(3);      // moved by the difference, and never later than the snap minus the new number
      if (!h.includes('end')) p.end = +clamp(Math.max(p.end + dt, p.stop != null ? p.stop + b : 0), p.start + .5, len()).toFixed(3); }
    G.lead = a; G.tail = b; apart();
  });
  undo = []; buttons(); howUI(); say(`Every play now starts ${secs(a)} before the snap and ends ${secs(b)} after the whistle. Edges you dragged stay put.`);
};
function howUI() { put($('howLead'), String(G ? G.lead : 3)); put($('howTail'), String(G ? G.tail : 2)); }
$('howBtn').onclick = () => { howUI(); $('howBox').showModal(); };
addEventListener('keydown', e => {
  if ($('edit').hidden || e.metaKey || e.ctrlKey && e.key !== 'z' || e.altKey || document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.target.closest('.snd')) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, t = now();
  const map = { ' ': DO.toggle, ArrowUp: DO.prev, ArrowDown: DO.next, ArrowLeft: () => hand(t - (e.shiftKey ? 5 : 1)), ArrowRight: () => hand(t + (e.shiftKey ? 5 : 1)), ',': () => { v.pause(); hand(t - 1 / 30); }, '.': () => { v.pause(); hand(t + 1 / 30); },
    k: DO.toggle, j: DO.back10, l: DO.fwd10, m: () => setVol(vol, !muted), f: full, t: DO.mark, r: voToggle, '[': DO.inBack, ']': DO.inFwd, ';': DO.outBack, "'": DO.outFwd, '<': () => faster(-1), '>': () => faster(1),
    1: () => setSpeed(1), 2: () => setSpeed(2), 3: () => setSpeed(3), 4: () => setSpeed(4), 0: () => setSpeed(.5), y: yes, a: same,
    Escape: () => { if (!$('spdPop').hidden) { $('spdPop').hidden = true; $('spdBtn').setAttribute('aria-expanded', false); } else if (rec) markDrop(); else if (!$('vo').hidden && !V.rec) voPanel(false); else if (!$('snd').hidden) soundPanel(false); },
    i: DO.setIn, o: DO.setOut, n: DO.add, s: DO.split, x: toggleOut, Delete: toggleOut, Backspace: toggleOut, Enter: good, z: () => e.shiftKey ? step(redo, undo) : step(undo, redo), '+': DO.zoomIn, '=': DO.zoomIn, '-': DO.zoomOut, '?': () => $('keysBox').showModal() };
  for (const f of ['kind', 'result']) for (const [val, key] of CHIPS[f]) map[key] = () => label(byId(sel), f, val);      // u p b c g e · d w v q h
  if (map[k]) { e.preventDefault(); if (e.target.tagName === 'BUTTON' && !e.target.closest('.chips')) e.target.blur(); map[k](); wake(); }
});
$('keysBtn').onclick = () => $('keysBox').showModal();

/* ---------------------------------------------------------------- the player on the video */
const ICON = { play: '<path d="M8 5v14l11-7z"/>', pause: '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>', prev: '<path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/>', next: '<path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z"/>',
  back: '<path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/><text x="12" y="16" font-size="7" font-weight="700" text-anchor="middle" font-family="system-ui,sans-serif">10</text>',
  fwd: '<path d="M12 5V1l5 5-5 5V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z"/><text x="12" y="16" font-size="7" font-weight="700" text-anchor="middle" font-family="system-ui,sans-serif">10</text>',
  vol: '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>',
  mute: '<path d="M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z"/>',
  mic: '<path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/>',
  tune: '<path d="M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z"/>',
  full: '<path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>', small: '<path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/>' };
const icon = (b, name) => { if (b.dataset.ic !== name || !b.firstChild) { b.dataset.ic = name; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`; } };
document.querySelectorAll('[data-ic]').forEach(b => icon(b, b.dataset.ic));
v.onplay = () => { icon($('pp'), 'pause'); wake(); if (G && (G.audio.gate || G.audio.norm)) wire(); else if (A.ctx) wire(); };
v.onpause = () => { icon($('pp'), 'play'); S.classList.remove('idle'); draw(); };

/* the controls step back while the game plays and nobody is touching anything */
let idle = 0;
function wake() { S.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { if (!v.paused && $('snd').hidden && $('vo').hidden && $('spdPop').hidden && !$('ctl').matches(':hover') && !scrubbing) S.classList.add('idle'); else if (!v.paused) wake(); }, 2600); }
S.addEventListener('pointermove', wake); S.addEventListener('pointerdown', wake);

/* click: play or pause. Twice quickly: full screen (on a phone, the left and right thirds jump 10 seconds instead) */
let tapAt = 0;
v.addEventListener('click', e => {
  const n = performance.now(), r = v.getBoundingClientRect(), x = (e.clientX - r.left) / r.width; wake();
  if (n - tapAt < 320) { tapAt = 0; DO.toggle(); if (e.pointerType === 'touch' && x < .36) DO.back10(); else if (e.pointerType === 'touch' && x > .64) DO.fwd10(); else full(); return; }
  tapAt = n; DO.toggle();
});
function full() {
  const d = document; if (d.fullscreenElement || d.webkitFullscreenElement) return (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  const f = S.requestFullscreen || S.webkitRequestFullscreen; if (f) { const r = f.call(S); if (r && r.catch) r.catch(() => {}); } else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();   // an iPhone can only make the video itself full screen
}
$('fsBtn').onclick = full;
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { icon($('fsBtn'), document.fullscreenElement || document.webkitFullscreenElement ? 'small' : 'full'); draw(); });

/* speed: anywhere from half speed to four times, on a slider, with 1× 2× 3× 4× one tap away. There are two numbers, one for watching
   and one for racing through dead time, and both are remembered until the tab is closed. A voice recording always runs at 1×. */
const SP = { play: 1, dead: 4 }; try { const was = JSON.parse(sessionStorage.getItem('play_cutter_speed') || '{}'); for (const k of ['play', 'dead']) if (was[k] >= .5 && was[k] <= 4) SP[k] = +was[k]; } catch {}
const which = () => mode === 'dead' ? 'dead' : 'play', rate = () => V.one ? 1 : SP[which()], times = x => +x.toFixed(2) + '×';
function speedUI() {
  const x = rate(); if (v.playbackRate !== x) v.playbackRate = x;
  document.querySelectorAll('[data-speed]').forEach(b => { b.setAttribute('aria-pressed', +b.dataset.speed === x); b.disabled = !!V.one; });
  document.querySelectorAll('.spd-range').forEach(r => { r.value = x; r.disabled = !!V.one; r.setAttribute('aria-valuetext', times(x)); r.style.setProperty('--at', (x - .5) / 3.5 * 100 + '%'); });
  document.querySelectorAll('.spd-num').forEach(n => put(n, times(x)));
  put($('deadBtn'), 'Dead time ×' + +SP.dead.toFixed(2)); $('spdBtn').title = V.one ? 'A recording runs at normal speed' : 'Speed (keys 1 2 3 4, or < >)';
}
function setSpeed(x, quiet) {
  if (V.one) return say('A recording runs at normal speed. Stop recording to change it.');
  SP[which()] = clamp(Math.round(x * 4) / 4, .5, 4); try { sessionStorage.setItem('play_cutter_speed', JSON.stringify(SP)); } catch {}
  speedUI(); if (!quiet) say(times(SP[which()]) + (mode === 'dead' ? ' through dead time' : ' speed'));
}
const faster = d => setSpeed(SP[which()] + d * .25);
document.addEventListener('click', e => {      // the little speed box on the video: its button opens and shuts it, a pick shuts it, the slider doesn't
  const b = e.target.closest('[data-speed]'), pop = $('spdPop'), open = e.target.closest('#spdBtn') ? pop.hidden : !pop.hidden && pop.contains(e.target) && !b;
  if (b) { setSpeed(+b.dataset.speed, true); b.blur(); wake(); }
  if (pop.hidden === open) { pop.hidden = !open; $('spdBtn').setAttribute('aria-expanded', open); wake(); }
});
document.addEventListener('input', e => { if (e.target.matches('.spd-range')) { setSpeed(+e.target.value, true); wake(); } });
document.addEventListener('change', e => { if (e.target.matches('.spd-range')) e.target.blur(); });

/* volume. Once the sound runs through the clean-up below, the video itself stays at full and the last step does the turning down, so the gate hears the real level */
let vol = 1, muted = false, bed = 1; try { vol = clamp(+(localStorage.getItem('play_cutter_vol') ?? 1), 0, 1); muted = localStorage.getItem('play_cutter_muted') === '1'; } catch {}
function setVol(x, m) {
  vol = clamp(x, 0, 1); muted = m; try { localStorage.setItem('play_cutter_vol', vol); localStorage.setItem('play_cutter_muted', muted ? '1' : '0'); } catch {}
  level();
  $('vol').value = muted ? 0 : vol; icon($('mute'), muted || !vol ? 'mute' : 'vol'); $('mute').setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
}
function level() { if (A.out) { v.volume = 1; v.muted = false; A.out.gain.value = muted ? 0 : vol; } else { v.volume = clamp(vol * bed, 0, 1); v.muted = muted; } }   // bed: how much of the game sound is let through right now (see voice-over)
$('vol').oninput = e => setVol(+e.target.value, +e.target.value === 0); $('vol').onchange = e => e.target.blur();
$('mute').onclick = () => setVol(vol || .6, !muted && vol > 0);

/* the bar across the video: the whole game, drag to move, hover to peek */
const scrub = $('scrub'); let scrubbing = null;
const barT = e => clamp((e.clientX - scrub.getBoundingClientRect().left) / scrub.clientWidth, 0, 1) * len();
function peek(e) {
  const t = barT(e), w = scrub.clientWidth, p = at(t), i = Math.floor(clamp(t, 0, len() - 1) / G.found.stripEvery), im = strip(Math.floor(i / 100));
  $('tip').hidden = false; $('tip').style.left = clamp(e.clientX - scrub.getBoundingClientRect().left, Math.min(84, w / 2), Math.max(w - 84, w / 2)) + 'px';
  $('tipWords').textContent = time(t) + (p ? ' · Play ' + number(p) : ''); $('tipPic').style.backgroundImage = `url("${im.src}")`; $('tipPic').style.backgroundPosition = `-${i % 10 * 160}px -${Math.floor(i % 100 / 10) * 90}px`;
}
scrub.onpointerdown = e => { scrub.setPointerCapture(e.pointerId); scrub.classList.add('on'); scrubbing = { was: !v.paused }; v.pause(); seek(barT(e)); peek(e); };
scrub.onpointermove = e => { if (scrubbing) seek(barT(e)); peek(e); };
scrub.onpointerup = scrub.onpointercancel = e => { if (!scrubbing) return; const was = scrubbing.was; scrubbing = null; scrub.classList.remove('on'); free = !at(now()); follow(now(), true); if (e.pointerType !== 'mouse') $('tip').hidden = true; if (was) v.play().catch(() => {}); wake(); };
scrub.onpointerleave = () => { if (!scrubbing) $('tip').hidden = true; };

/* ---------------------------------------------------------------- sound: a gate for side talk, and one even volume
   The same three steps run here and in the export (media.py): gate, then level, then a limiter. Change one, change the other. */
const A = { ctx: null, gate: null, gain: null, lim: null, duck: null, out: null, level: -90, open: true, raw: false, dead: false, tap: null };
const CUTS = [12, 24, 60], TARGETS = [-20, -16, -14];
const gateDb = sens => -60 + sens * .45;     // the knob: 0 lets everything through, 100 cuts everything but a shout
const sound = a => { a = a || {}; return { gate: !!a.gate, sens: Number.isFinite(+a.sens) ? Math.round(clamp(+a.sens, 0, 100) * 10) / 10 : 45, cut: CUTS.includes(+a.cut) ? +a.cut : 24, norm: !!a.norm, target: TARGETS.includes(+a.target) ? +a.target : -16 }; };
/* runs on the sound thread. It listens only to the part of the sound where voices live, the way the export does. */
const GATE = `registerProcessor('gate', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [['on', 0], ['thr', -45], ['cut', 24]].map(([name, defaultValue]) => ({ name, defaultValue, automationRate: 'k-rate' })); }
  constructor() { super(); this.e = 0; this.n = 0; this.top = 0; this.h = [0, 0, 0, 0]; this.l = [0, 0, 0, 0];
    const bi = (f, hp) => { const w = 2 * Math.PI * f / sampleRate, c = Math.cos(w), al = Math.sin(w) / 1.4142, a0 = 1 + al, b0 = (hp ? 1 + c : 1 - c) / 2; return [b0 / a0, (hp ? -2 : 2) * b0 / a0, b0 / a0, -2 * c / a0, (1 - al) / a0]; };
    this.H = bi(150, true); this.L = bi(4000, false); this.up = Math.min(1, 4000 / (5 * sampleRate)); this.down = Math.min(1, 4000 / (400 * sampleRate)); }
  process(ins, outs, par) {
    const I = ins[0], O = outs[0]; if (!I.length) return true;
    const on = par.on[0] > .5, thr = Math.pow(10, par.thr[0] / 20), floor = Math.pow(10, -par.cut[0] / 20), H = this.H, L = this.L, h = this.h, l = this.l, n = I[0].length;
    for (let i = 0; i < n; i++) {
      let m = 0; for (let c = 0; c < I.length; c++) m += I[c][i]; m /= I.length;
      const y = H[0] * m + H[1] * h[0] + H[2] * h[1] - H[3] * h[2] - H[4] * h[3]; h[1] = h[0]; h[0] = m; h[3] = h[2]; h[2] = y;
      const z = L[0] * y + L[1] * l[0] + L[2] * l[1] - L[3] * l[2] - L[4] * l[3]; l[1] = l[0]; l[0] = y; l[3] = l[2]; l[2] = z;
      const d = Math.abs(z); this.e += (d - this.e) * (d > this.e ? this.up : this.down); if (this.e > this.top) this.top = this.e;
      const g = !on || this.e >= thr ? 1 : Math.max(floor, Math.pow(this.e / thr, 3));
      for (let c = 0; c < O.length; c++) O[c][i] = (I[c] || I[0])[i] * g;
    }
    if ((this.n += n) >= 2048) { this.port.postMessage([this.top, this.e >= thr]); this.n = 0; this.top = 0; }
    return true;
  } });`;
let wiring = null;
function wire() {   // run the video's sound through the clean-up. Built once, on the first play that needs it.
  if (A.dead) return Promise.resolve();
  if (!wiring) wiring = build().catch(() => { A.dead = true; });
  return wiring.then(() => { if (A.ctx && A.ctx.state === 'suspended') return A.ctx.resume().catch(() => {}); });
}
async function build() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw Error('no sound engine');
  const ctx = new AC(); let gate = null;
  if (ctx.audioWorklet) try {
    const url = URL.createObjectURL(new Blob([GATE], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    gate = new AudioWorkletNode(ctx, 'gate'); gate.port.onmessage = e => { A.level = 20 * Math.log10(e.data[0] + 1e-9); A.open = e.data[1]; if (A.tap) A.tap(A.level); };
  } catch { gate = null; }
  const src = ctx.createMediaElementSource(v), gain = ctx.createGain(), lim = ctx.createDynamicsCompressor(), duck = ctx.createGain(), out = ctx.createGain();
  lim.knee.value = 0; lim.attack.value = .003; lim.release.value = .1;
  (gate ? src.connect(gate) : src).connect(gain).connect(lim).connect(duck).connect(out).connect(ctx.destination);
  Object.assign(A, { ctx, gate, gain, lim, duck, out }); bed = 1; V.to = null; setVol(vol, muted); tune();
}
function tune() {
  if (!A.ctx || !G) return; const s = G.audio, on = !A.raw && !!G.info.acodec;
  if (A.gate) { const p = A.gate.parameters; p.get('on').value = on && s.gate ? 1 : 0; p.get('thr').value = gateDb(s.sens); p.get('cut').value = s.cut; }
  const lift = on && s.norm && G.loud != null ? clamp(s.target - G.loud, -20, 30) : 0;
  A.gain.gain.setTargetAtTime(10 ** (lift / 20), A.ctx.currentTime, .04);
  A.lim.threshold.value = on && s.norm ? -2 : 0; A.lim.ratio.value = on && s.norm ? 20 : 1;
}
let hearing = false;
async function measure() {   // how loud the whole game is: found once, then remembered with the game
  if (!G || G.loud !== undefined || hearing || !G.info.acodec) return; hearing = true; soundUI(); const id = G.id;
  try { const d = await api('/' + id + '/loudness'); if (G && G.id === id) G.loud = d.loud; } catch (e) { say(e.message); }
  hearing = false; if (G && G.id === id) { tune(); soundUI(); }
}
function setSound(change) { Object.assign(G.audio, change); G.audio = sound(G.audio); touch(); soundUI(); tune(); if (G.audio.norm) measure(); if (G.audio.gate || G.audio.norm) wire(); }
function soundUI() {
  if (!G) return; const s = G.audio, has = !!G.info.acodec, lift = G.loud != null ? clamp(s.target - G.loud, -20, 30) : null;
  $('sndNone').hidden = has; $('sndBody').hidden = !has; $('sndBtn').classList.toggle('lit', has && (s.gate || s.norm));
  $('gateOn').checked = s.gate; $('normOn').checked = s.norm; $('cut').value = s.cut; $('target').value = s.target; $('gateBox').classList.toggle('off', !s.gate);
  $('knob').style.setProperty('--turn', -135 + s.sens * 2.7 + 'deg'); $('knob').setAttribute('aria-valuenow', Math.round(s.sens)); $('knob').setAttribute('aria-valuetext', `${Math.round(s.sens)} of 100`); put($('sensNum'), String(Math.round(s.sens)));
  put($('normWords'), hearing ? 'Listening to the whole game once to find its level. This can take a minute…' : !s.norm ? 'Brings a quiet or uneven game up to a normal level, and keeps the loud moments from crackling.'
    : G.loud === null ? 'There\'s no sound loud enough to measure in this game.' : lift == null ? 'Brings the game up to a normal level.' : Math.abs(lift) < 1 ? 'This game is already at the right level.' : `This game is ${lift > 0 ? 'quiet' : 'loud'}. Turning it ${lift > 0 ? 'up' : 'down'} ${Math.abs(lift).toFixed(0)} dB.`);
  $('abBtn').setAttribute('aria-pressed', A.raw); $('abBtn').textContent = A.raw ? 'Hearing the original' : 'Hear the original';
}
function soundPanel(open) { if (open) voPanel(false); $('snd').hidden = !open; $('sndBtn').setAttribute('aria-expanded', open); if (open) { soundUI(); wire(); if (G.audio.norm) measure(); } wake(); }
$('sndBtn').onclick = () => soundPanel($('snd').hidden); $('sndX').onclick = () => soundPanel(false);
$('gateOn').onchange = e => setSound({ gate: e.target.checked }); $('normOn').onchange = e => setSound({ norm: e.target.checked });
$('cut').onchange = e => setSound({ cut: +e.target.value }); $('target').onchange = e => setSound({ target: +e.target.value });
$('abBtn').onclick = () => { A.raw = !A.raw; tune(); soundUI(); };
$('autoGate').onclick = async e => {   // listen for a few seconds and put the line between the quiet moments and the talking
  const b = e.currentTarget; await wire(); if (!A.gate) return say('This browser can\'t listen in. Set the knob by ear.');
  const heard = []; A.tap = x => heard.push(x); b.disabled = true; b.textContent = 'Listening…'; v.play().catch(() => {}); await wait(6000); A.tap = null; b.disabled = false; b.textContent = 'Set it for me';
  if (heard.length < 40 || !G) return say('Couldn\'t hear enough. Press play and try again.');
  heard.sort((a, b) => a - b); const low = heard[Math.floor(heard.length * .3)], high = heard[Math.floor(heard.length * .92)];
  setSound({ gate: true, sens: (clamp(low + (high - low) * .45, -58, -17) + 60) / .45 }); say('Set. If you still hear side talk, turn the knob up a little.');
};
/* the knob: drag it, scroll it, or use the arrow keys */
{ const k = $('knob'); let from = null;
  k.onpointerdown = e => { k.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY, s: G.audio.sens }; };
  k.onpointermove = e => { if (from) setSound({ sens: from.s + (e.clientX - from.x - (e.clientY - from.y)) * .5 }); };
  k.onpointerup = k.onpointercancel = () => { from = null; };
  k.addEventListener('wheel', e => { e.preventDefault(); setSound({ sens: G.audio.sens - Math.sign(e.deltaY) * 2 }); }, { passive: false });
  k.onkeydown = e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key]; if (d) { e.preventDefault(); setSound({ sens: G.audio.sens + d * (e.shiftKey ? 5 : 1) }); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); setSound({ sens: e.key === 'Home' ? 0 : 100 }); } };
  const m = $('meter'), set = e => setSound({ sens: (clamp((e.clientX - m.getBoundingClientRect().left) / m.clientWidth, 0, 1) * 72 - 72 + 60) / .45 });
  m.onpointerdown = e => { m.setPointerCapture(e.pointerId); set(e); m.onpointermove = set; }; m.onpointerup = m.onpointercancel = () => { m.onpointermove = null; }; }
/* the meter: how loud the voices are right now, and the line the gate opens at */
function meter() {
  const [g, w, h] = fit($('meter')), x = db => clamp((db + 72) / 72, 0, 1) * w, s = G.audio, open = !s.gate || A.open, live = A.gate && !v.paused;
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, w, h); g.fillStyle = '#23272d'; for (let db = -60; db < 0; db += 12) g.fillRect(x(db), 0, 1, h);
  if (live) { g.fillStyle = open ? '#6fe08d' : '#6b7480'; g.fillRect(0, 7, x(A.level), h - 14); }
  const t = x(gateDb(s.sens)); g.fillStyle = s.gate ? C.play : C.soft; g.fillRect(t - 1.5, 0, 3, h); g.beginPath(); g.moveTo(t - 6, 0); g.lineTo(t + 6, 0); g.lineTo(t, 7); g.fill();
  const lamp = $('lamp'), words = !A.gate && A.ctx ? 'Preview not available here' : !s.gate ? 'Gate is off' : !live ? 'Press play to hear it' : open ? 'Letting sound through' : 'Holding it back';
  put(lamp, words); lamp.className = 'lamp' + (s.gate && live ? open ? ' open' : ' shut' : '');
}
setVol(vol, muted);

/* ---------------------------------------------------------------- voice-over: your own commentary, recorded while the game plays
   One recording is one sound file. Where it sits on the game is kept as pieces: { id, file, at (seconds into the game), off (seconds into the file), len }.
   Talking while you watch "Plays only" makes one piece per play, because the game jumps between them. Recording over a spot replaces what was there.
   The export (media.py) mixes in the same pieces with the same step-back of the game sound: change one, change the other. */
const DUCK = .22, HUSH = .3;     // how much game sound is left under your voice; and while you record, so the microphone hears less of it
const V = { rec: null, stream: null, chunks: [], t0: 0, cur: null, pieces: [], els: {}, saving: null, starting: false, count: 0, one: false, ctx: null, an: null, buf: null, peak: -90, quiet: 0, to: null };
const voice = d => { d = d || {}; return { takes: (Array.isArray(d.takes) ? d.takes : []).filter(k => k && k.file && +k.len > 0).map(k => ({ id: String(k.id), file: String(k.file), at: +k.at, off: +k.off, len: +k.len })).sort((a, b) => a.at - b.at),
  vol: d.vol != null && Number.isFinite(+d.vol) ? clamp(+d.vol, 0, 1) : 1, under: ['duck', 'keep', 'mute'].includes(d.under) ? d.under : 'duck' }; };
const takeAt = t => G.voice.takes.find(k => t >= k.at && t < k.at + k.len);
const onPlay = k => live().find(p => k.at < p.end && k.at + k.len > p.start);
const voAll = () => V.rec ? [...G.voice.takes, ...V.pieces.map(k => ({ ...k, live: true })), ...(V.cur ? [{ ...V.cur, live: true }] : [])] : G.voice.takes;   // what's saved, plus what is being said right now
function voEl(k) { let a = V.els[k.file]; if (!a) { a = V.els[k.file] = new Audio(file(G.id, 'voice/' + k.file)); a.preload = 'auto'; } return a; }
function voReady() { if (!G || V.rec) return; for (const k of G.voice.takes) { const a = voEl(k); if (!a.ready && a.paused) { a.ready = true; const go = a.play(); a.pause(); if (go) go.catch(() => {}); } } }
addEventListener('click', voReady, true); addEventListener('keydown', voReady, true); addEventListener('touchend', voReady, true);
function voReset() { for (const f in V.els) { V.els[f].pause(); V.els[f].removeAttribute('src'); } V.els = {}; V.to = null; if (bed !== 1) { bed = 1; level(); } }
/* every frame: play the take that sits here, in step with the picture, and move the game sound out of its way */
function voSync() {
  const t = v.currentTime, rolling = !v.paused && !v.seeking && want == null && mode !== 'dead' && !V.rec, k = rolling ? takeAt(t) : null, on = k && voEl(k);
  for (const f in V.els) if (V.els[f] !== on && !V.els[f].paused) V.els[f].pause();
  if (on) {
    const spot = k.off + (t - k.at); on.volume = muted ? 0 : clamp(vol * G.voice.vol, 0, 1); if (on.playbackRate !== v.playbackRate) on.playbackRate = v.playbackRate;
    if (on.paused) { on.currentTime = spot; on.play().catch(() => {}); } else if (Math.abs(on.currentTime - spot) > .18) on.currentTime = spot;
  } else if (rolling) { const next = G.voice.takes.find(q => q.at > t && q.at - t < 1.5); if (next) { const a = voEl(next); if (a.paused && !a.seeking && Math.abs(a.currentTime - next.off) > .05) a.currentTime = next.off; } }   // line the next one up so it starts on time
  const to = V.rec ? HUSH : k && G.voice.under !== 'keep' ? (G.voice.under === 'mute' ? 0 : DUCK) : 1;
  if (A.duck) { if (to !== V.to) { V.to = to; A.duck.gain.setTargetAtTime(to, A.ctx.currentTime, .07); } }
  else if (Math.abs(bed - to) > .004) { bed += (to - bed) * .16; level(); } else if (bed !== to) { bed = to; level(); }
}
function voTick() {
  if (V.rec) {
    const ft = (performance.now() - V.t0) / 1000, t = v.currentTime;     // seconds into the recording, and where the game is
    if (v.paused || v.ended || t >= len() - .06) voStop();
    else {
      if (v.playbackRate !== 1) v.playbackRate = 1;
      if (v.seeking || want != null) voClose();                                                                  // mid-jump: this piece is done
      else if (!V.cur) V.cur = { at: t, off: ft, len: 0 };
      else if (Math.abs(t - (V.cur.at + ft - V.cur.off)) > .3) { voClose(); V.cur = { at: t, off: ft, len: 0 }; }   // the game jumped (the next play, or you moved it): a new piece starts here
      else V.cur.len = ft - V.cur.off;
      if (V.an) { V.an.getFloatTimeDomainData(V.buf); let m = 0; for (let i = 0; i < V.buf.length; i++) m = Math.max(m, Math.abs(V.buf[i])); const db = 20 * Math.log10(m + 1e-6); V.peak = Math.max(db, V.peak - 1.2); V.quiet = db > -48 ? 0 : V.quiet + 1; }
      put($('voWords'), `Recording your voice · ${time(ft)}`);
      put($('voTip'), V.quiet > 240 ? 'Not hearing you. Check that the right microphone is picked and that it isn\'t muted.' : 'Talk as the game plays. Press the button again, or pause, to stop.');
    }
  }
  if (G) voSync();
}
function voClose() { const c = V.cur; V.cur = null; if (c && c.len >= .4) V.pieces.push(c); }
function voPunch(a, b) {     // make room for a new take: older voice on that stretch is trimmed, split or dropped
  const out = [];
  for (const k of G.voice.takes) { const e = k.at + k.len;
    if (e <= a || k.at >= b) { out.push(k); continue; }
    if (k.at < a) out.push({ ...k, len: +(a - k.at).toFixed(3) });
    if (e > b) out.push({ ...k, id: k.at < a ? newId() : k.id, at: +b.toFixed(3), off: +(k.off + b - k.at).toFixed(3), len: +(e - b).toFixed(3) }); }
  G.voice.takes = out.filter(k => k.len >= .2);
}
const voMime = () => ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(m => MediaRecorder.isTypeSupported(m)) || '';
async function voStart() {
  if (V.rec || V.starting || V.saving || !G) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) return say('This browser can\'t record sound. Open Play Cutter in Chrome, Edge, Firefox or Safari.');
  if (now() > len() - 1.5) return say('You\'re at the end of the game. Go back to where you want to start talking.');
  let picked = ''; try { picked = localStorage.getItem('play_cutter_mic') || ''; } catch {}
  const get = id => navigator.mediaDevices.getUserMedia({ audio: Object.assign({ echoCancellation: true, noiseSuppression: true, autoGainControl: true }, id ? { deviceId: { exact: id } } : {}) });
  V.starting = true; voUI(); let stream, R;
  const drop = words => { V.count = 0; if (stream) stream.getTracks().forEach(x => x.stop()); if (V.ctx) { V.ctx.close().catch(() => {}); V.ctx = V.an = null; } V.starting = false; voUI(); if (words) say(words); };
  try { stream = await get(picked).catch(e => picked && e.name !== 'NotAllowedError' ? get('') : Promise.reject(e)); }     // the microphone picked last time may be unplugged: fall back to whichever is there
  catch (e) { return drop(e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'The browser didn\'t let Play Cutter use the microphone. Click the lock or microphone icon in the address bar, allow it, then press Record again.'
    : e.name === 'NotFoundError' ? 'No microphone found. Plug one in, then press Record again.' : 'The microphone wouldn\'t start. Close other apps that are using it, then try again.'); }
  if ($('edit').hidden || !G) return drop();
  voMics(stream);
  try { const m = voMime(); R = new MediaRecorder(stream, m ? { mimeType: m } : undefined); } catch { return drop('This browser can\'t record sound here. Try Chrome or Edge.'); }
  try { const AC = window.AudioContext || window.webkitAudioContext; V.ctx = new AC(); V.an = V.ctx.createAnalyser(); V.an.fftSize = 1024; V.ctx.createMediaStreamSource(stream).connect(V.an); V.buf = new Float32Array(V.an.fftSize); } catch { V.an = null; }   // only listens, for the level bar. Nothing is played back into your ears.
  if (mode === 'dead') setMode('all');
  v.pause();
  for (V.count = 3; V.count > 0; V.count--) { voUI(); wake(); await new Promise(r => setTimeout(r, 650)); if (!V.starting || $('edit').hidden || !G) break; }   // 3, 2, 1: time to get ready. The game waits on the spot.
  if (V.count) { V.count = 0; return drop(); }
  V.one = true; speedUI();
  try { await v.play(); } catch {}
  if (v.paused || $('edit').hidden) { V.one = false; speedUI(); return drop('The video didn\'t start. Press play, then Record.'); }
  V.stream = stream; V.chunks = []; V.pieces = []; V.quiet = 0; V.peak = -90; V.starting = false;
  R.ondataavailable = e => { if (e.data && e.data.size) V.chunks.push(e.data); };
  R.start(1000); V.t0 = performance.now(); V.cur = { at: v.currentTime, off: 0, len: 0 }; V.rec = R;
  voUI(); wake();
}
function voStop() {
  const R = V.rec; if (!R) return; V.rec = null; voClose();
  const id = G.id, pieces = V.pieces, stream = V.stream, mime = R.mimeType || '', ran = (performance.now() - V.t0) / 1000, total = pieces.reduce((s, p) => s + p.len, 0); V.pieces = []; V.stream = null;
  V.one = false; speedUI(); if (V.ctx) { V.ctx.close().catch(() => {}); V.ctx = V.an = null; }
  V.saving = new Promise(done => { R.onstop = done; try { R.stop(); } catch { done(); } setTimeout(done, 4000); }).then(async () => {
    stream.getTracks().forEach(x => x.stop()); const blob = new Blob(V.chunks, { type: mime }); V.chunks = [];
    if (total < 1 || !blob.size) return say(ran > 3 && blob.size ? 'The video wasn\'t moving, so there was nowhere to put your voice. Check that it plays, then record again.' : 'That was too short to keep. Press Record and talk for a second or more.');
    let r; try { r = await ask('/games/' + id + '/voice?ext=' + (/mp4/.test(mime) ? 'mp4' : /ogg/.test(mime) ? 'ogg' : 'webm'), { method: 'PUT', headers: { 'X-Play-Cutter': '1' }, body: blob }); }
    catch { throw Error('Play Cutter isn\'t running, so that recording wasn\'t saved. Open it again with the Start file, then record again.'); }
    const d = await r.json().catch(() => ({})); if (!r.ok) throw Error(d.error || 'That recording didn\'t save. Try again.');
    if (!G || G.id !== id) return;
    const fresh = pieces.map(p => ({ id: newId(), file: d.file, at: +p.at.toFixed(3), off: +p.off.toFixed(3), len: +Math.min(p.len, d.len - p.off).toFixed(3) })).filter(p => p.len >= .4);
    if (!fresh.length) return say('That recording came out empty. Try again.');
    edit(() => { for (const p of fresh) voPunch(p.at, p.at + p.len); G.voice.takes.push(...fresh); G.voice.takes.sort((a, b) => a.at - b.at); }, true);
    say(d.note ? `Your voice is on the film: ${time(total)}. ${d.note}` : `Your voice is saved: ${time(total)}${fresh.length > 1 ? `, in ${fresh.length} pieces` : ''}.`, d.note ? null : ['Undo', () => step(undo, redo)]);
  }).catch(e => say(e.message)).finally(() => { V.saving = null; voUI(); draw(); });
  voUI();
}
function voToggle() { if (V.rec) voStop(); else if (V.count) V.starting = false; else voStart(); }     // pressed during the count-in: never mind
async function voMics(stream) {     // once the browser has said yes, it tells us the microphones' names
  try {
    const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId), tr = stream.getAudioTracks()[0], using = tr && tr.getSettings && tr.getSettings().deviceId;
    $('voMic').innerHTML = all.map(d => `<option value="${esc(d.deviceId)}" ${d.deviceId === using ? 'selected' : ''}>${esc(d.label || 'Microphone')}</option>`).join(''); $('voMicRow').hidden = all.length < 2;
  } catch {}
}
function voUI() {
  if (!G) return; const K = G.voice.takes, on = !!V.rec, b = $('voRec'), dead = K.filter(k => !onPlay(k)).length;
  b.classList.toggle('on', on); b.disabled = (V.starting && !V.count) || !!V.saving;
  put(b.lastElementChild, on ? 'Stop recording' : V.saving ? 'Saving your voice…' : V.count ? `Get ready… ${V.count}` : V.starting ? 'Starting the microphone…' : K.length ? 'Record more' : 'Record my voice');
  $('voBadge').hidden = !on && !V.count; $('voBadge').classList.toggle('wait', !on); if (V.count) put($('voWords'), `Get ready… ${V.count}`); $('voBtn').classList.toggle('lit', K.length > 0 && !on); $('voBtn').classList.toggle('hot', on); $('keyVoice').hidden = !K.length; $('voMeter').hidden = !on;
  if (!on) put($('voTip'), V.count ? 'Recording starts when the game starts moving. Press the button again to cancel.' : K.length ? 'Record over a spot again and the new take replaces the old one there.' : 'Press it and talk while the game plays. Headphones keep the game sound out of your microphone.');
  $('voUnder').value = G.voice.under; $('voVol').value = G.voice.vol; put($('voVolNum'), Math.round(G.voice.vol * 100) + '%'); $('voSet').hidden = !K.length; $('voAll').hidden = K.length < 2;
  const html = K.map(k => { const p = onPlay(k); return `<div class="take" data-id="${esc(k.id)}"><button class="tk-go" title="Hear it"><span>▶</span><b>${p ? 'Play ' + number(p) : 'Between plays'}</b><small>${time(k.at)} · ${k.len < 59.5 ? Math.round(k.len) + 's' : time(k.len)}</small></button><button class="ic tk-x" title="Delete this take" aria-label="Delete this take">×</button></div>`; }).join('');
  const box = $('voTakes'); if (box.dataset.was !== html) { box.innerHTML = html; box.dataset.was = html; } box.hidden = !K.length;
  $('voNote').hidden = !dead; put($('voNote'), dead ? `${dead === K.length ? (dead === 1 ? 'This take sits' : 'These takes sit') : dead + (dead === 1 ? ' take sits' : ' takes sit')} between plays. Only plays are exported, so ${dead === 1 ? 'it' : 'they'} won't be in the clips.` : '');
}
function voMeter() {     // how loud the microphone hears you, while recording
  if (!V.rec) return; const [g, w, h] = fit($('voMeter')), x = clamp((V.peak + 60) / 60, 0, 1) * w;
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, w, h); g.fillStyle = V.peak > -3 ? C.rec : V.peak > -48 ? '#6fe08d' : '#6b7480'; g.fillRect(0, 0, x, h);
}
function voPanel(open) { if (open && !$('snd').hidden) soundPanel(false); $('vo').hidden = !open; $('voBtn').setAttribute('aria-expanded', open); if (open) voUI(); wake(); }
$('voBtn').onclick = () => voPanel($('vo').hidden); $('voX').onclick = () => voPanel(false);
$('voRec').onclick = e => { voToggle(); e.currentTarget.blur(); };
$('voUnder').onchange = e => { G.voice.under = e.target.value; touch(); e.target.blur(); };
$('voVol').oninput = e => { G.voice.vol = clamp(+e.target.value, 0, 1); put($('voVolNum'), Math.round(G.voice.vol * 100) + '%'); touch(); };
$('voVol').onchange = e => e.target.blur();     // so Space and R work again straight after
$('voMic').onchange = e => { try { localStorage.setItem('play_cutter_mic', e.target.value); } catch {} e.target.blur(); };
$('voTakes').onclick = e => {
  const row = e.target.closest('.take'), k = row && G.voice.takes.find(q => q.id === row.dataset.id); if (!k) return;
  if (e.target.closest('.tk-x')) { edit(() => { G.voice.takes = G.voice.takes.filter(q => q !== k); }, true); voUI(); draw(); return say('Take deleted.', ['Undo', () => step(undo, redo)]); }
  if (V.rec) return; if (mode === 'dead') setMode('all'); hand(k.at); v.play().catch(() => {});
};
$('voAll').onclick = () => { if (V.rec || !G.voice.takes.length) return; edit(() => { G.voice.takes = []; }, true); voUI(); draw(); say('All of your voice is off this game.', ['Undo', () => step(undo, redo)]); };

/* ---------------------------------------------------------------- timeline */
const line = $('line'), mini = $('mini'), C = { play: '#ffd200', look: '#5ee1ff', rec: '#e5382d', voice: '#c79bff', ink: '#f4f5f6', soft: '#a0a7b1', line: '#2c3037', bg: '#0b0c0e' };
const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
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
  put($('clock'), `${time(t, true)} / ${time(len())}`); put($('pclock'), innerWidth > 600 ? `${time(t)} / ${time(len())}` : time(t));
  $('thin').style.width = $('scrubDot').style.left = t / len() * 100 + '%';
  /* the bar on the video: the whole game, plays lit up */
  { const [g, w, h] = fit($('scrubC')), x = s => s / len() * w; g.fillStyle = 'rgba(255,255,255,.26)'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, 0, x(t), h);
    for (const p of L) { g.globalAlpha = p.start <= t ? 1 : .6; g.fillStyle = rec && rec.id === p.id ? C.rec : p.look ? C.look : C.play; g.fillRect(x(p.start), 0, Math.max(1.5, x(Math.min(p.end, p.start <= t && t < p.end ? t : p.end)) - x(p.start)), h);
      if (p.start <= t && t < p.end) { g.globalAlpha = .6; g.fillRect(x(t), 0, x(p.end) - x(t), h); } }
    g.globalAlpha = 1; }
  if (!$('snd').hidden) meter();
  if (!$('vo').hidden) voMeter();
  const tag = $('tag'), shown = here || (cur && cur.out && t >= cur.start && t < cur.end ? cur : null);
  tag.className = 'tag' + (!shown || shown.out ? ' dead' : shown.look ? ' look' : ''); tag.textContent = !shown ? 'Dead time' : shown.out ? 'Taken out' : 'Play ' + number(shown) + (shown.down ? ' · ' + shown.down : '');
  /* whole game */
  { const [g, w, h] = fit(mini), x = s => s / len() * w; g.fillStyle = C.bg; g.fillRect(0, 0, w, h);
    for (const p of L) { g.fillStyle = rec && rec.id === p.id ? C.rec : p.look ? C.look : C.play; g.fillRect(x(p.start), 4, Math.max(1.5, x(p.end) - x(p.start)), h - 8); }
    for (const k of voAll()) { g.fillStyle = k.live ? C.rec : C.voice; g.fillRect(x(k.at), h - 3, Math.max(1.5, x(k.len)), 3); }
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
  for (const p of P) { const a = X(p.start), b = X(p.end); if (b < 0 || a > w) continue; const on = p.id === sel, c = rec && rec.id === p.id ? C.rec : p.look ? C.look : C.play;
    if (p.out) { g.setLineDash([4, 4]); g.strokeStyle = on ? C.ink : C.soft; g.lineWidth = 1; g.strokeRect(a + .5, RULE + .5, b - a - 1, FILM - 1); g.setLineDash([]); continue; }
    g.strokeStyle = c; g.lineWidth = on ? 4 : 2; g.strokeRect(a + g.lineWidth / 2, RULE + g.lineWidth / 2, Math.max(1, b - a - g.lineWidth), FILM - g.lineWidth);
    if (on) { g.fillStyle = c; g.fillRect(a, RULE, 8, FILM); g.fillRect(b - 8, RULE, 8, FILM); }
    /* on the play that's picked: where the snap and the end are, so the buffer on each side can be seen */
    if (on && b - a > 110) for (const [k, word] of [['snap', 'snap'], ['stop', 'end']]) if (p[k] != null && p[k] > p.start + .05 && p[k] < p.end - .05) {
      const x = X(p[k]); g.font = '700 10px Inter,system-ui,sans-serif'; const tw = g.measureText(word).width + 8, lx = k === 'snap' ? x : x - tw;
      g.fillStyle = c; g.fillRect(x - 1, RULE + FILM - 20, 2, 20); g.fillRect(lx, RULE + FILM - 18, tw, 14); g.fillStyle = '#14130a'; g.fillText(word, lx + 4, RULE + FILM - 10.5); g.font = '11px Inter,system-ui,sans-serif'; }
    if (b - a > 26) { const n = String(number(p)); g.font = '15px Anton,Impact,sans-serif'; const nw = g.measureText(n).width + 12, nx = Math.max(a, 0) + (on ? 8 : 0); g.fillStyle = c; g.fillRect(nx, RULE, nw, 21); g.fillStyle = '#14130a'; g.fillText(n, nx + 6, RULE + 11); g.font = '11px Inter,system-ui,sans-serif'; } }
  for (const k of voAll()) { const a = X(k.at), b = X(k.at + k.len); if (b > 0 && a < w) { g.fillStyle = k.live ? C.rec : C.voice; g.fillRect(a, RULE + FILM, Math.max(2, b - a), 5); } }   // your voice, as a strip under the film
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
  await flush(); const L = live(), D = $('exportBox'), look = L.filter(p => p.look).length + holes().length, sum = L.reduce((s, p) => s + p.end - p.start, 0), said = L.filter(p => G.voice.takes.some(k => k.at < p.end && k.at + k.len > p.start)).length; v.pause();
  if (!L.length) return say('There are no plays to export yet.');
  D.innerHTML = `<h2>Export ${L.length} plays</h2><p>${time(sum)} of football out of a ${time(len())} video.</p>
    ${look ? `<p style="color:var(--look)">${look} ${look === 1 ? 'spot still needs' : 'spots still need'} a look. You can export now and come back to ${look === 1 ? 'it' : 'them'} later.</p>` : ''}
    ${G.info.acodec && (G.audio.gate || G.audio.norm) ? `<p>Sound clean-up is on: ${[G.audio.gate && 'side talk gated out', G.audio.norm && 'volume evened out'].filter(Boolean).join(', ')}.</p>` : ''}
    ${G.voice.takes.length ? `<p>Voice-over: your voice is on ${said} of ${L.length} plays${said ? '' : ', so it won\'t be in the clips. Only plays are exported'}.</p>` : ''}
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
