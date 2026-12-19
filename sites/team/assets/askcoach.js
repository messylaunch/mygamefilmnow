/* ============================================================
   Film Room — "Ask Coach" (🧢 button in the top bar)

   A kid-safe football helper. Live site: answers come from /api/coach
   (Claude, with youth-coach rules). Demo, signed out, or no AI key: it
   answers from the built-in playbook below. Never asks for personal info.
   Kept on this device only: localStorage 'gfn_askcoach' (last 12 turns).
   ============================================================ */
(function () {
  if (window.GFNAskCoach) return;
  var KEY = 'gfn_askcoach';
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var demo = window.GFNDemo && GFNDemo.on();
  /* built-in answers: [words that match, answer] */
  var BOOK = [
    [/hurt|pain|injur|concuss|dizzy|head ?ache|sprain|blood|ice/, 'Stop and tell a parent and your coach right away — even if it seems small. Never play through pain or a hit to the head. They\'ll know what to do. 💛'],
    [/playing time|start(er|ing)|bench|play more|move me|position change/, 'That\'s a question for your coach — and a great one to ask! After practice, try: "Coach, what can I work on to earn more snaps?" Then do exactly that every day. Coaches notice effort.'],
    [/tackl/, 'Tackling cue: <b>eyes up, hips low, wrap and drive</b>. Aim your shoulder at the ball carrier\'s belly button, head to the side, never lead with your helmet. Drill: "fit and freeze" — get in the perfect tackle position slowly with a partner, 10 reps. Then watch your tackles on film: you may <i>feel</i> low but see your head pop up.'],
    [/catch|drop|hands/, 'Catching cue: <b>see it into your hands</b>. Make a diamond with your thumbs for balls above your chest, pinkies together below it. Drill: 20 catches a day against a wall or with a parent — say the color of the ball\'s laces out loud to keep your eyes on it.'],
    [/block/, 'Blocking cue: <b>first step fast, hands inside, feet keep moving</b>. Stay low — the low player wins. Drill: 5-yard "fit and drive" on a bag or a partner holding a pad. On film, check your feet: do they stop when you hit? Keep them chopping.'],
    [/throw|qb|quarterback|pass|spiral/, 'QB cue: <b>feet point at the target, elbow up, follow through to your opposite pocket</b>. Drill: 10 throws from one knee (works your upper body), then 10 standing. On film, watch your eyes — look at your first read before the snap.'],
    [/fast|speed|quick|faster|sprint/, 'Speed cue: <b>pump your arms (cheek to pocket) and stay on the balls of your feet</b>. Drill: 4 × 10-yard starts from a 3-point stance, full rest between. Speed comes from good starts — most plays are won in the first 3 steps.'],
    [/nerv|scared|afraid|anxious|confiden|mistake|messed up|bad game/, 'Everybody gets nervous — even the pros. Take 3 slow breaths and think about your <b>first job</b> on the next play, not the last one. Mistakes are how you learn. Watch one play you did well on film before every game. 💪'],
    [/film|study|watch|homework/, 'Film study in 3 steps: <b>1)</b> Watch the play once at normal speed. <b>2)</b> Watch it again only watching <i>you</i> — your feet, eyes and first step. <b>3)</b> Pick one thing to fix and one thing you did well. About 10 minutes is plenty.'],
    [/run|rb|running back|carry|fumble|ball security/, 'Ball carrier cue: <b>5 points of pressure</b> — fingertips over the tip, forearm, bicep, chest, and the ball high and tight. Drill: run through a line of teammates trying to slap the ball out. Fewer fumbles = more carries.'],
    [/defen|lineback|safety|corner|coverage/, 'Defense cue: <b>read your key, then react</b>. Linebackers watch the guard; safeties watch the QB\'s eyes. Drill: a partner points left or right — you shuffle and break on the ball. On film, check: did you take your first step the right way?'],
    [/eat|food|drink|water|sleep|stretch|warm/, 'Game-day basics: drink water all day before (not just at the game), eat a normal meal 2–3 hours before, and get a good night\'s sleep two nights before. Always warm up — jog, skip, high knees — before you go hard.']
  ];
  var DEFAULT = 'Great question! Here\'s a coach\'s rule that fits most things: pick <b>one</b> thing to get better at this week, practice it a little every day, and check it on film after the next game. Ask me about tackling, catching, blocking, speed, nerves or film study — or ask your coach at practice.';
  function bookAnswer(q) { q = q.toLowerCase(); for (var i = 0; i < BOOK.length; i++) if (BOOK[i][0].test(q)) return BOOK[i][1]; return DEFAULT; }
  var hist = []; try { hist = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
  function keep() { localStorage.setItem(KEY, JSON.stringify(hist.slice(-12))); }
  var STARTERS = ['How do I tackle better?', 'I get nervous before games', 'How do I stop dropping passes?', 'How should I watch my film?'];

  function css() {
    if (document.getElementById('acCss')) return;
    var s = document.createElement('style'); s.id = 'acCss';
    s.textContent = '.ac-log{display:flex;flex-direction:column;gap:.55rem;padding:.8rem 1rem;max-height:52vh;overflow:auto}' +
      '.ac-m{max-width:86%;padding:.6rem .8rem;border-radius:14px;font-size:.92rem;line-height:1.45}.ac-m.me{align-self:flex-end;background:var(--yellow,#ffd200);color:#111;border-bottom-right-radius:4px}' +
      '.ac-m.co{align-self:flex-start;background:var(--surface-2,#222);border-bottom-left-radius:4px;white-space:pre-line}.ac-m.co b{color:var(--yellow,#ffd200)}' +
      '.ac-start{display:flex;flex-wrap:wrap;gap:.35rem;padding:0 1rem .6rem}.ac-start button{all:unset;cursor:pointer;font-size:.8rem;font-weight:700;padding:.4rem .7rem;border-radius:99px;border:1px solid var(--line,#333)}' +
      '.ac-f{display:flex;gap:.45rem;padding:.6rem 1rem 1rem;border-top:1px solid var(--line,#333)}.ac-f input{flex:1;min-width:0;font:inherit;font-size:16px;padding:.65rem .8rem;border-radius:12px;border:1px solid var(--line,#333);background:var(--bg,#111);color:inherit}' +
      '.ac-note{font-size:.72rem;color:var(--muted,#999);padding:0 1rem .7rem}.ac-dots::after{content:"…";animation:acd 1s steps(3) infinite}@keyframes acd{0%{content:"."}50%{content:".."}100%{content:"..."}}';
    document.head.appendChild(s);
  }
  var sheet, back;
  function build() {
    css();
    back = document.getElementById('sheetBack');
    sheet = document.createElement('div'); sheet.className = 'fr-sheet'; sheet.id = 'askSheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Ask Coach');
    sheet.innerHTML = '<div class="grab"></div><div class="fr-sheet-head"><h3>🧢 Ask Coach</h3><button data-close aria-label="Close">✕</button></div>' +
      '<div class="ac-log" id="acLog"></div><div class="ac-start" id="acStart"></div>' +
      '<form class="ac-f" id="acF"><input id="acQ" maxlength="400" placeholder="Ask about a play, a drill, nerves…" aria-label="Your question" autocomplete="off"><button class="btn btn-primary" style="padding:.6rem .9rem">Ask</button></form>' +
      '<p class="ac-note">Coach is an AI helper for football tips. Don\'t share your full name, school or phone. Hurt? Tell a parent and your coach.</p>';
    document.body.appendChild(sheet);
    sheet.querySelector('[data-close]').onclick = close;
    sheet.querySelector('#acF').onsubmit = function (e) { e.preventDefault(); var i = sheet.querySelector('#acQ'); ask(i.value); i.value = ''; };
    draw();
  }
  function draw() {
    var log = sheet.querySelector('#acLog');
    log.innerHTML = '<div class="ac-m co">Hey! I\'m Coach 🧢 Ask me anything about football — technique, drills, film study, or game-day nerves.</div>' +
      hist.map(function (h) { return '<div class="ac-m me">' + E(h.q) + '</div><div class="ac-m co">' + (h.html ? h.a : E(h.a)) + '</div>'; }).join('');
    sheet.querySelector('#acStart').innerHTML = hist.length ? '' : STARTERS.map(function (s) { return '<button type="button">' + s + '</button>'; }).join('');
    sheet.querySelectorAll('#acStart button').forEach(function (b) { b.onclick = function () { ask(b.textContent); }; });
    log.scrollTop = log.scrollHeight;
  }
  var busy = false;
  function ask(q) {
    q = String(q || '').trim(); if (!q || busy) return; busy = true;
    var log = sheet.querySelector('#acLog');
    log.insertAdjacentHTML('beforeend', '<div class="ac-m me">' + E(q) + '</div><div class="ac-m co ac-dots" id="acWait">Coach is thinking</div>');
    sheet.querySelector('#acStart').innerHTML = ''; log.scrollTop = log.scrollHeight;
    var me = window.FR && FR.me || {}, srv = !demo && window.GFNAcct && GFNAcct.server && GFNAcct.server.on();
    var p = srv ? GFNAcct.server.api('/coach', { question: q, pos: me.pos || '', history: hist.filter(function (h) { return !h.html; }).slice(-4) }) : Promise.resolve({ off: true });
    p.then(function (j) {
      var h = j.answer ? { q: q, a: j.answer } : j.off || j.signedOut ? { q: q, a: bookAnswer(q), html: true } : { q: q, a: j.error || 'Try again in a minute.' };
      hist.push(h); keep(); busy = false; draw();
    });
  }
  function open() {
    if (!sheet) build();
    if (back) back.classList.add('open'); sheet.classList.add('open');
    setTimeout(function () { var i = sheet.querySelector('#acQ'); if (i && innerWidth > 700) i.focus(); }, 250);
    if (back && !back._ac) { back._ac = 1; back.addEventListener('click', close); }
  }
  function close() { if (sheet) sheet.classList.remove('open'); if (back && !document.querySelector('.fr-sheet.open')) back.classList.remove('open'); }
  window.GFNAskCoach = { open: open, close: close, answer: bookAnswer };
})();
