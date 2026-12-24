/* ============================================================
   GameFilmNow — tournament bracket (demo: saved in this browser)

   A bracket is rounds of games. A game's team can be fixed, or come from
   another game: "W:s1" = winner of s1, "L:r1a" = loser of r1a. Enter a
   score and the winner moves on by itself (auto-advance).

   Organizers update it in two steps (GFNBracket.update()):
     1. Scores  — snap the paper bracket (AI reads the scores, 5 credits)
                  or type them. Check every row, fix what's wrong.
     2. Next up — the games that are now set, with time & field. Add extra
                  games (3rd place, consolation, "if necessary") as needed.
   Regular season doesn't use this — those games are typed in as usual.
   ============================================================ */
window.GFNBracket = (function () {
  const KEY = 'gfn_bracket_whc2026', AI_COST = 5;
  const T = k => { const L = GFX.LOGOS.find(l => l[1] === k); return { key: k, name: L[0] + ' 12U', short: L[0].split(' ').slice(-1)[0], abbr: L[0].split(' ').map(w => w[0]).join(''), c1: L[2], c2: L[3], logoFile: 'assets/logos/' + k + '.svg' }; };
  const TEAMS = ['lumberjacks', 'chiefs', 'pcraiders', 'bulldogs', 'storm', 'panthers', 'rams', 'lions'];
  const SEED = {
    type: 'single',
    rounds: [
      { id: 'r1', label: 'Round 1', when: 'Sat Jun 27', games: [
        { id: 'r1a', a: 'lumberjacks', b: 'chiefs', sa: 20, sb: 13, time: '9:00 AM', field: 'Field 1', film: 'g7' },
        { id: 'r1b', a: 'pcraiders', b: 'bulldogs', sa: 14, sb: 12, time: '9:00 AM', field: 'Field 2' },
        { id: 'r1c', a: 'storm', b: 'panthers', sa: 21, sb: 7, time: '11:00 AM', field: 'Field 1' },
        { id: 'r1d', a: 'rams', b: 'lions', sa: 17, sb: 20, time: '11:00 AM', field: 'Field 2' } ] },
      { id: 'r2', label: 'Semifinals', when: 'Sun Jun 28', games: [
        { id: 's1', a: 'W:r1a', b: 'W:r1b', sa: 28, sb: 7, time: '1:00 PM', field: 'Field 1', film: 'g3' },
        { id: 's2', a: 'W:r1c', b: 'W:r1d', sa: null, sb: null, time: '3:00 PM', field: 'Field 1' } ] },
      { id: 'c1', label: 'Consolation', when: 'Sun Jun 28', games: [
        { id: 'c1a', a: 'L:r1a', b: 'L:r1b', sa: 6, sb: 14, time: '1:00 PM', field: 'Field 2' },
        { id: 'c1b', a: 'L:r1c', b: 'L:r1d', sa: null, sb: null, time: '3:00 PM', field: 'Field 2' } ] },
      { id: 'f', label: 'Championship', when: 'Mon Jun 29', games: [
        { id: 'f1', a: 'W:s1', b: 'W:s2', sa: null, sb: null, time: '', field: '' } ] }
    ]
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.rounds) return s; } catch (e) {} return clone(SEED); }
  function save(s) { localStorage.setItem(KEY, JSON.stringify(s)); }
  const all = s => s.rounds.flatMap(r => r.games.map(g => Object.assign(g, { round: r })));
  const find = (s, id) => all(s).find(g => g.id === id);
  const final = g => g.sa != null && g.sb != null && g.sa !== '' && g.sb !== '';
  function winner(s, g) { if (!final(g)) return null; const a = team(s, g.a), b = team(s, g.b); if (+g.sa === +g.sb) return g.win ? (g.win === 'a' ? a : b) : null; return +g.sa > +g.sb ? a : b; }
  function loser(s, g) { const w = winner(s, g); if (!w) return null; const a = team(s, g.a), b = team(s, g.b); return w === a ? b : a; }
  /* resolve a slot: a team key, "W:id"/"L:id", or null */
  function team(s, slot) { if (!slot) return null; const m = /^([WL]):(.+)$/.exec(slot); if (!m) return slot; const g = find(s, m[2]); return g ? (m[1] === 'W' ? winner(s, g) : loser(s, g)) : null; }
  function slotLabel(s, slot) { const m = /^([WL]):(.+)$/.exec(slot || ''); if (!m) return 'TBD'; const g = find(s, m[2]); return (m[1] === 'W' ? 'Winner of ' : 'Loser of ') + (g ? gameName(s, g) : m[2]); }
  function gameName(s, g) { const r = g.round, i = r.games.indexOf(g); return r.label + (r.games.length > 1 ? ' ' + (i + 1) : ''); }
  const ready = (s, g) => !final(g) && team(s, g.a) && team(s, g.b);
  function upNext(s) { return all(s).filter(g => ready(s, g)); }
  function champ(s) { const r = s.rounds[s.rounds.length - 1]; const g = r && r.games[0]; return r && /champ/i.test(r.label) && g && winner(s, g); }

  /* ---------- drawing (fan tournament page) ---------- */
  const E = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function teamRow(s, g, side) {
    const k = team(s, g[side]), sc = g['s' + side], w = winner(s, g);
    if (!k) return `<div class="bk-t tbd"><span class="bk-logo"></span><span class="bk-n">${E(slotLabel(s, g[side]))}</span><b></b></div>`;
    const t = T(k), cls = w ? (w === k ? 'win' : 'lose') : '';
    return `<div class="bk-t ${cls}"><span class="bk-logo">${GFX.logo(t)}</span><span class="bk-n">${E(t.name.replace(' 12U', ''))}</span><b>${final(g) ? E(sc) : ''}</b></div>`;
  }
  function gameCard(s, g) {
    const st = final(g) ? 'Final' : ready(s, g) ? (g.time ? `${E(g.round.when)} · ${E(g.time)}${g.field ? ' · ' + E(g.field) : ''}` : 'Time TBA') : 'Waiting on earlier games';
    return `<div class="bk-g${ready(s, g) ? ' next' : ''}">${teamRow(s, g, 'a')}${teamRow(s, g, 'b')}<div class="bk-st">${final(g) ? '✓ ' : ready(s, g) ? '⏱ ' : ''}${st}${g.film ? ` · <a href="game.html?id=${g.film}">▶ film</a>` : ''}</div></div>`;
  }
  function draw(el) {
    const s = load(), c = champ(s), nx = upNext(s);
    el.innerHTML = `${c ? `<div class="bk-champ">🏆 <span>${GFX.logo(T(c))}</span><div><small>Champion</small><b>${E(T(c).name)}</b></div></div>` : ''}
      <div class="bk-next"><h4>⏱ Up next</h4>${nx.length ? nx.map(g => `<div class="bk-nr"><b>${E(T(team(s, g.a)).short)} vs ${E(T(team(s, g.b)).short)}</b><small>${E(gameName(s, g))} · ${E(g.round.when)}${g.time ? ' · ' + E(g.time) : ''}${g.field ? ' · ' + E(g.field) : ''}</small></div>`).join('') : `<p>${c ? 'That\'s a wrap — every game is final.' : 'Next games show here as soon as scores are in.'}</p>`}</div>
      <div class="bk-wrap"><div class="bk">${s.rounds.map(r => `<div class="bk-col"><div class="bk-h">${E(r.label)}<small>${E(r.when)}</small></div><div class="bk-gs">${r.games.map(g => gameCard(s, g)).join('')}</div></div>`).join('')}</div></div>
      ${s.updated ? `<p class="bk-upd">Updated ${E(s.updated)}${s.photo ? ' · from the bracket photo' : ''}</p>` : ''}`;
  }

  /* ---------- the 2-step update sheet (organizers / admin) ---------- */
  function credits() { return +(localStorage.getItem('gfn_ai_credits') || 412); }
  function update(after) {
    let s = load(), step = 1, aiRead = false;
    const back = GFN.modal();
    const pick = (sel, cur, withSlots) => `<select data-f="${sel}">${withSlots ? `<option value="">TBD</option>` : ''}${TEAMS.map(k => `<option value="${k}"${cur === k ? ' selected' : ''}>${E(T(k).name)}</option>`).join('')}${withSlots ? all(s).map(g => ['W', 'L'].map(x => `<option value="${x}:${g.id}"${cur === x + ':' + g.id ? ' selected' : ''}>${x === 'W' ? 'Winner' : 'Loser'} of ${E(gameName(s, g))}</option>`).join('')).join('') : ''}</select>`;
    function scoreRow(g) {
      const a = team(s, g.a), b = team(s, g.b), tie = final(g) && +g.sa === +g.sb;
      return `<div class="bu-row${g.check ? ' warn' : ''}" data-g="${g.id}"><div class="bu-gn">${E(gameName(s, g))}${g.check ? `<em>⚠ ${E(g.check)}</em>` : ''}</div>
        <div class="bu-sc"><span>${E(T(a).short)}</span><input type="number" min="0" max="99" inputmode="numeric" data-s="a" value="${final(g) || g.sa != null ? E(g.sa) : ''}" aria-label="${E(T(a).name)} score">
        <i>–</i><input type="number" min="0" max="99" inputmode="numeric" data-s="b" value="${final(g) || g.sb != null ? E(g.sb) : ''}" aria-label="${E(T(b).name)} score"><span>${E(T(b).short)}</span></div>
        ${tie ? `<div class="bu-tie">Tie — who moved on? <label><input type="radio" name="w_${g.id}" value="a"${g.win === 'a' ? ' checked' : ''}> ${E(T(a).short)}</label><label><input type="radio" name="w_${g.id}" value="b"${g.win === 'b' ? ' checked' : ''}> ${E(T(b).short)}</label></div>` : ''}</div>`;
    }
    function step1() {
      const open = all(s).filter(g => team(s, g.a) && team(s, g.b) && (!final(g) || g.check || g.fresh)), done = all(s).filter(g => final(g) && !open.includes(g));
      return `<div class="bu-photo">${aiRead ? `<b>✨ Read ${open.filter(g => g.fresh).length} scores from your photo.</b> Check each row — anything the AI wasn't sure about is marked ⚠.`
          : `<label class="btn btn-ghost">📷 Snap the bracket or score sheet<input type="file" accept="image/*" capture="environment" id="buFile" hidden></label><button type="button" class="btn btn-ghost" id="buSample">Use sample photo</button>
             <small>AI reads the scores · ${AI_COST} credits · ${credits()} left. Or just type them below — free.</small>`}</div>
        <h4 class="bu-h">Games to confirm</h4>${open.length ? open.map(scoreRow).join('') : '<p class="bu-none">No games are waiting on a score.</p>'}
        ${done.length ? `<details class="bu-done"><summary>Earlier games (${done.length}) — fix a score</summary>${done.map(scoreRow).join('')}</details>` : ''}`;
    }
    function step2() {
      const nx = all(s).filter(g => !final(g));
      const semis = s.rounds.find(r => /semi/i.test(r.label)), has3 = all(s).some(g => /3rd/i.test(g.round.label));
      return `<p class="bu-lead">Winners moved on by themselves. Set times &amp; fields, and add any extra games.</p>
        ${nx.length ? nx.map(g => { const a = team(s, g.a), b = team(s, g.b);
          return `<div class="bu-row" data-g="${g.id}"><div class="bu-gn">${E(gameName(s, g))} <small>${E(g.round.when)}</small>${a && b ? '<em class="ok">✓ set</em>' : ''}</div>
            <div class="bu-mt">${a ? `<b>${E(T(a).short)}</b>` : `<small>${E(slotLabel(s, g.a))}</small>`} vs ${b ? `<b>${E(T(b).short)}</b>` : `<small>${E(slotLabel(s, g.b))}</small>`}</div>
            <div class="bu-tf"><input data-f="time" placeholder="Time" value="${E(g.time)}"><input data-f="field" placeholder="Field" value="${E(g.field)}"></div></div>`; }).join('') : '<p class="bu-none">Every game is final. 🏆</p>'}
        <div class="bu-add">${semis && !has3 ? `<button type="button" class="btn btn-ghost" id="bu3rd">＋ 3rd-place game (semifinal losers)</button>` : ''}
          <button type="button" class="btn btn-ghost" id="buAddT">＋ Add a game</button></div>
        <div id="buNew" hidden class="bu-newg"><div class="field-row"><div class="field"><label>Round</label><select id="nuR">${s.rounds.map(r => `<option value="${r.id}">${E(r.label)}</option>`).join('')}<option value="+">New round…</option></select></div>
          <div class="field"><label>Day</label><input id="nuW" value="${E(s.rounds[s.rounds.length - 1].when)}"></div></div>
          <div class="field" id="nuRL" hidden><label>New round name</label><input id="nuRN" placeholder="If necessary · Losers bracket · Pool play…"></div>
          <div class="field-row"><div class="field"><label>Team 1</label>${pick('nuA', '', true)}</div><div class="field"><label>Team 2</label>${pick('nuB', '', true)}</div></div>
          <button type="button" class="btn btn-primary" id="nuGo">Add game</button></div>`;
    }
    function readRows() {
      back.querySelectorAll('.bu-row[data-g]').forEach(r => { const g = find(s, r.dataset.g);
        const was = final(g); r.querySelectorAll('[data-s]').forEach(i => { const v = i.value.trim(); const k = 's' + i.dataset.s; g[k] = v === '' ? null : +v; }); if (!was && final(g)) g.fresh = 1;
        const w = r.querySelector('input[type=radio]:checked'); if (w) g.win = w.value;
        r.querySelectorAll('[data-f]').forEach(i => { g[i.dataset.f] = i.value.trim(); }); });
    }
    function paint() {
      back.innerHTML = `<div class="modal bu"><div class="modal-head"><div><h3>Update the tournament</h3><small>Step ${step} of 2 · ${step === 1 ? 'Confirm the scores' : 'Next games'}</small></div>
        <button class="modal-x" aria-label="Close" data-x>✕</button></div>
        <div class="bu-steps"><span class="${step === 1 ? 'on' : 'done'}">1 Scores</span><span class="${step === 2 ? 'on' : ''}">2 Next games</span></div>
        <div class="modal-body">${step === 1 ? step1() : step2()}</div>
        <div class="bu-foot">${step === 2 ? '<button type="button" class="btn btn-ghost" id="buBack">← Scores</button>' : '<span></span>'}
          <button type="button" class="btn btn-primary" id="buNext">${step === 1 ? 'Scores look right →' : 'Save &amp; update the page'}</button></div></div>`;
      back.classList.add('open');
      back.querySelector('[data-x]').onclick = () => back.classList.remove('open');
      const f = back.querySelector('#buFile'), sm = back.querySelector('#buSample');
      const read = () => { if (credits() < AI_COST) return alert('Out of AI credits — type the scores instead (free).');
        localStorage.setItem('gfn_ai_credits', credits() - AI_COST);
        /* demo "read": the photo's scores for every game still waiting. Phase 1 = vision model on the server. */
        const demo = { s2: [24, 21], c1b: [13, 18], f1: [27, 20] };
        upNext(s).forEach(g => { const d = demo[g.id] || [14, 7]; g.sa = d[0]; g.sb = d[1]; g.fresh = 1; if (g.id === 'c1b') g.check = 'Hard to read — 13 or 18?'; });
        s.photo = 1; aiRead = true; paint(); };
      if (sm) sm.onclick = read; if (f) f.onchange = () => f.files[0] && read();
      back.querySelectorAll('.bu-row input[data-s]').forEach(i => i.oninput = () => { const g = find(s, i.closest('[data-g]').dataset.g); delete g.check; i.closest('.bu-row').classList.remove('warn'); });
      back.querySelector('#buNext').onclick = () => {
        readRows();
        if (step === 1) {
          const tie = all(s).find(g => final(g) && +g.sa === +g.sb && !g.win); if (tie) { paint(); return alert('A game is tied — pick who moved on (overtime, tiebreaker).'); }
          const half = all(s).find(g => (g.sa == null) !== (g.sb == null)); if (half) { return alert(gameName(s, half) + ' has only one score.'); }
          step = 2; paint(); return;
        }
        all(s).forEach(g => { delete g.fresh; delete g.check; delete g.round; });
        s.updated = new Date().toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }); save(s);
        back.classList.remove('open');
        const msg = '🏆 Tournament updated — fans following these teams get the new times by email (automated, free).';
        (window.GFNPlays && GFNPlays.toast) ? GFNPlays.toast(msg) : alert(msg); if (after) after();
      };
      const bk = back.querySelector('#buBack'); if (bk) bk.onclick = () => { readRows(); step = 1; paint(); };
      const t3 = back.querySelector('#bu3rd'); if (t3) t3.onclick = () => { readRows(); const sm = s.rounds.find(r => /semi/i.test(r.label));
        s.rounds.splice(s.rounds.length - 1, 0, { id: 'p3', label: '3rd place', when: s.rounds[s.rounds.length - 1].when, games: [{ id: 'p3a', a: 'L:' + sm.games[0].id, b: 'L:' + sm.games[1].id, sa: null, sb: null, time: '', field: '' }] }); paint(); };
      const at = back.querySelector('#buAddT'); if (at) at.onclick = () => { back.querySelector('#buNew').hidden = false; at.hidden = true; };
      const nr = back.querySelector('#nuR'); if (nr) nr.onchange = () => { back.querySelector('#nuRL').hidden = nr.value !== '+'; };
      const ng = back.querySelector('#nuGo'); if (ng) ng.onclick = () => { readRows();
        const A = back.querySelector('[data-f=nuA]').value, B = back.querySelector('[data-f=nuB]').value;
        if (!A || !B || A === B) return alert('Pick two different teams (or “Winner of…”).');
        let r = s.rounds.find(x => x.id === nr.value);
        if (!r) { const nm = back.querySelector('#nuRN').value.trim() || 'Extra games'; r = { id: 'x' + Date.now().toString(36), label: nm, when: back.querySelector('#nuW').value.trim(), games: [] }; s.rounds.splice(s.rounds.length - 1, 0, r); }
        r.games.push({ id: 'g' + Date.now().toString(36), a: A, b: B, sa: null, sb: null, time: '', field: '' }); paint(); };
    }
    paint();
  }
  function reset() { localStorage.removeItem(KEY); }
  return { load, draw, update, reset, upNext, champ, team: k => T(k) };
})();
