/* ============================================================
   GameFilmNow — welcome questions (store home, first visit)

   Three quick taps: why you're here, who invited you, and whether to put
   the app on your home screen. The answer picks the next steps.
   Saved in localStorage 'gfn_welcome' (never sent anywhere yet).
   Open it again any time: GFNWelcome.open()  ·  ?welcome=1 forces it.
   ============================================================ */
(function () {
  var KEY = 'gfn_welcome', E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var WHY = [
    ['family', '❤️', 'Watching someone I love play', 'My kid, grandkid, niece, nephew, a friend\'s kid…'],
    ['player', '🏈', 'I\'m a player', 'Film Room, my plays, my highlight tape'],
    ['coach', '📋', 'I coach a team', 'Film study, games, fans'],
    ['league', '🏟️', 'I run a league', 'Get our games filmed'],
    ['fan', '📣', 'Just a fan — no family on the team', 'Local business, neighbor, alumni, coach friend']
  ];
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  var ACAD = 'academy.html', ROOM = 'https://team.mygamefilmnow.com/';

  function css() {
    if (document.getElementById('gw-css')) return;
    var s = document.createElement('style'); s.id = 'gw-css';
    s.textContent = '.gw{max-width:520px}.gw h3{font-size:1.35rem;margin-bottom:.2rem}.gw .sub{color:var(--muted);font-size:.9rem;margin-bottom:1rem}' +
      '.gw-o{all:unset;box-sizing:border-box;cursor:pointer;display:flex;gap:.8rem;align-items:center;width:100%;padding:.8rem .9rem;border:1px solid var(--line);border-radius:12px;margin-bottom:.5rem;background:var(--surface)}' +
      '.gw-o:hover,.gw-o:focus-visible{border-color:var(--yellow)}.gw-o.on{border-color:var(--yellow);background:var(--yellow-dim)}.gw-o i{font-style:normal;font-size:1.5rem;flex:none}.gw-o b{display:block;font-size:1rem}.gw-o small{color:var(--muted);font-size:.8rem}' +
      '.gw-steps{counter-reset:s;list-style:none;padding:0;margin:.4rem 0 1rem}.gw-steps li{counter-increment:s;display:flex;gap:.7rem;align-items:flex-start;padding:.55rem 0;border-bottom:1px solid var(--line);font-size:1rem}' +
      '.gw-steps li::before{content:counter(s);flex:none;width:26px;height:26px;border-radius:50%;background:var(--yellow);color:#111;font-weight:900;display:grid;place-items:center;font-size:.85rem}' +
      '.gw-steps a{color:var(--yellow);font-weight:700}.gw-dots{display:flex;gap:5px;justify-content:center;margin-top:.8rem}.gw-dots span{width:7px;height:7px;border-radius:50%;background:var(--line)}.gw-dots span.on{background:var(--yellow)}' +
      '.gw .field input{width:100%}.gw-skip{all:unset;cursor:pointer;color:var(--muted);font-size:.85rem;display:block;margin:.7rem auto 0;text-align:center}';
    document.head.appendChild(s);
  }
  function save(a) { localStorage.setItem(KEY, JSON.stringify(Object.assign({ at: new Date().toISOString() }, a))); }

  function open() {
    if (typeof GFN === 'undefined' || !GFN.modal) return;
    css();
    var back = GFN.modal(), a = { why: [], invited: null, by: '' }, step = 0;
    function dots() { return '<div class="gw-dots">' + [0, 1, 2].map(function (i) { return '<span class="' + (i === step ? 'on' : '') + '"></span>'; }).join('') + '</div>'; }
    function shell(h) { back.innerHTML = '<div class="modal"><div class="modal-body gw" role="dialog" aria-label="Welcome">' + h + dots() + '<button class="gw-skip" id="gwSkip">Skip for now</button></div></div>'; back.classList.add('open');
      back.querySelector('#gwSkip').onclick = function () { save({ skipped: true }); back.classList.remove('open'); window.GFNWelcomePending = false; }; }
    function q1() {
      step = 0;
      shell('<h3>👋 Welcome to GameFilmNow!</h3><p class="sub">What brings you here? Pick all that fit.</p>' +
        WHY.map(function (w) { return '<button class="gw-o' + (a.why.indexOf(w[0]) >= 0 ? ' on' : '') + '" data-w="' + w[0] + '" aria-pressed="' + (a.why.indexOf(w[0]) >= 0) + '"><i>' + w[1] + '</i><span><b>' + w[2] + '</b><small>' + w[3] + '</small></span></button>'; }).join('') +
        '<button class="btn btn-primary btn-block btn-lg" id="gwN" style="margin-top:.4rem">Next</button>');
      back.querySelectorAll('[data-w]').forEach(function (b) { b.onclick = function () { var k = b.dataset.w, i = a.why.indexOf(k); if (i >= 0) a.why.splice(i, 1); else a.why.push(k); q1(); }; });
      back.querySelector('#gwN').onclick = function () { if (!a.why.length) a.why = ['fan']; q2(); };
    }
    function q2() {
      step = 1;
      shell('<h3>Did someone invite you?</h3><p class="sub">Like a player who sent you their link.</p>' +
        '<button class="gw-o' + (a.invited === true ? ' on' : '') + '" data-i="1"><i>💌</i><span><b>Yes, someone sent me a link</b></span></button>' +
        '<button class="gw-o' + (a.invited === false ? ' on' : '') + '" data-i="0"><i>🔎</i><span><b>No, I found it myself</b></span></button>' +
        (a.invited ? '<div class="field" style="margin-top:.6rem"><label for="gwBy">Who invited you? (first name is fine)</label><input id="gwBy" maxlength="40" value="' + E(a.by) + '" placeholder="e.g. Zach #22"></div>' : '') +
        '<button class="btn btn-primary btn-block btn-lg" id="gwN" style="margin-top:.4rem">Next</button>');
      back.querySelectorAll('[data-i]').forEach(function (b) { b.onclick = function () { a.invited = b.dataset.i === '1'; q2(); if (a.invited) back.querySelector('#gwBy').focus(); }; });
      back.querySelector('#gwN').onclick = function () { var i = back.querySelector('#gwBy'); if (i) a.by = i.value.trim(); q3(); };
    }
    function q3() {
      step = 2;
      var how = ios ? '<li>Tap <b>Share ⬆️</b> at the bottom of Safari.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>'
                    : '<li>Tap <b>⋮</b> at the top right of Chrome.</li><li>Tap <b>Install app</b> (or <b>Add to Home screen</b>).</li>';
      shell('<h3>📲 Want the app?</h3><p class="sub">No app store needed. It sits on your home screen like any app.</p>' +
        (standalone ? '<p class="ac-tip" style="font-size:.95rem">✅ You already have it — nice!</p>' : '<ol class="gw-steps">' + how + '</ol>') +
        '<button class="btn btn-primary btn-block btn-lg" id="gwN">' + (standalone ? 'Next' : 'Done — show my next steps') + '</button>');
      back.querySelector('#gwN').onclick = done;
    }
    function done() {
      save(a);
      var w = a.why, steps = [];
      steps.push('<a href="' + ACAD + '#etiquette">Take <b>Good Sport</b></a> — 5 short pages on how we cheer and chat. You get a certificate.');
      if (a.invited && a.by) steps.push('Find <b>' + E(a.by) + '</b>\'s team on <a href="index.html">Browse games</a> and tap <b>Follow</b>. You\'ll get a ping when their plays are up.');
      if (w.indexOf('family') >= 0) steps.push('Grab the <b>Team Pass</b> — every game this season, live and recorded. One screen at a time, on 3 devices.');
      if (w.indexOf('player') >= 0) steps.push('Ask a parent to get your <b>Player Pass</b> and finish the setup. Then open the <a href="' + ROOM + '">Film Room</a>.');
      if (w.indexOf('coach') >= 0) steps.push('Open <a href="coach.html">Coach Tools</a> and add your next game. Then take the <a href="' + ACAD + '#coach">Coach Playbook</a>.');
      if (w.indexOf('league') >= 0) steps.push('See <a href="https://start.mygamefilmnow.com/leagues.html">how leagues earn</a>, then book a 15-minute call.');
      if (w.indexOf('fan') >= 0 && w.indexOf('family') < 0) steps.push('No family on the team? You\'re still welcome. Pick a local team to follow — and if you own a business, ask about <b>presenting a game</b>.');
      back.innerHTML = '<div class="modal"><div class="modal-body gw"><h3>🎉 You\'re all set</h3><p class="sub">Here\'s what to do first:</p><ol class="gw-steps">' +
        steps.slice(0, 4).map(function (s) { return '<li><span>' + s + '</span></li>'; }).join('') + '</ol><button class="btn btn-primary btn-block btn-lg" id="gwX">Let\'s go</button></div></div>';
      back.querySelector('#gwX').onclick = function () { back.classList.remove('open'); window.GFNWelcomePending = false; };
    }
    q1();
  }

  window.GFNWelcome = { open: open, answers: function () { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } } };
  var force = /[?&]welcome=1/.test(location.search);
  var demo = window.GFNDemo && GFNDemo.on();
  if (force || (!localStorage.getItem(KEY) && !demo && !localStorage.getItem('gfn_tips_off'))) {
    window.GFNWelcomePending = true;
    setTimeout(open, force ? 200 : 1200);
  }
})();
