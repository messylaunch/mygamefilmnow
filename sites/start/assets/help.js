/* ============================================================
   GameFilmNow — help chat (same file in start/, app/, team/; loaded by demo.js)

   A "💬 Help" bubble on every page. The helper answers the common questions
   from the Academy; "Talk to a person" opens a support case (POST /api/cases)
   with the page they're on and the chat so far — staff see it in the
   Staff Desk (app/staff.html → Cases). If GHL_WEBHOOK_URL is set on Vercel,
   every case is also sent to GoHighLevel.

   Anyone can also send the "I'm stuck here" link: …/help.html?page=<link>
   ============================================================ */
(function () {
  if (window.GFNHelp) return;
  var ACAD = 'https://app.mygamefilmnow.com/academy.html';
  var FAQ = [
    { k: 'tv airplay chromecast cast television roku firestick smart big screen', q: 'Watch on my TV',
      a: 'Three easy ways: <b>iPhone/iPad →</b> tap the <b>AirPlay</b> button on the player (or the full-screen button, then AirPlay). <b>Android/Chrome →</b> tap <b>Cast</b>. <b>Any TV with HDMI →</b> plug in a laptop and go full screen. Your Fan Pass works on up to 3 devices.', more: ACAD + '#fans-tv' },
    { k: 'full screen fullscreen bigger rotate landscape', q: 'Make the video full screen',
      a: 'Tap the <b>⛶</b> button in the bottom-right of the player, or turn your phone sideways. Press Esc (or swipe down) to leave full screen.', more: ACAD + '#fans-tv' },
    { k: 'buy purchase pay price cost how much game pass season checkout', q: 'Buy a game or season pass',
      a: 'Open the game from <b>Browse games</b>, tap <b>Buy</b>, and pay. It unlocks right there and stays in <b>My Games</b> — we also text you the link. A Season Pass covers every game for that team.', more: ACAD + '#start-buy' },
    { k: 'refund money back charged twice wrong', q: 'Refunds & double charges',
      a: 'If a game didn\'t play or you were charged twice, tap <b>Talk to a person</b> below — we fix money problems same day.', human: true },
    { k: 'login log in sign in password forgot account locked', q: 'I can\'t sign in',
      a: 'Use the same email you bought with. On the sign-in screen tap <b>Forgot password</b> and we text/email you a code. Still stuck? Talk to a person below.' },
    { k: 'device devices limit phone laptop another too many kicked out share sharing', q: 'Device limits',
      a: '<b>Parent account</b> (free with a Player Pass): 2 devices, one watching at a time. <b>Fan Pass</b>: up to 3 devices (phone, laptop, TV). Swap a device any time in <b>My Account → Devices</b>.', more: ACAD + '#parents-devices' },
    { k: 'film room player pass kid child son daughter access consent', q: 'Get my player into the Film Room',
      a: 'A parent buys the <b>Player Pass</b> (season or tournament) and signs the consent form. Your player then signs in with their own login — and you get a free parent account that sees homework, the calendar and messages.', more: ACAD + '#start-first' },
    { k: 'homework assignment coach notes missing', q: 'Homework & coach notes',
      a: 'Coaches post homework on plays in the Film Room. Players answer there; parents get a nudge if it\'s not done. Parents see the to-do list but not the film review itself.' },
    { k: 'fundraiser fundraising top 20 sell link raise money supporters', q: 'Fundraiser / Top 20',
      a: 'Every player has a fundraiser link. In the Film Room open <b>Fundraiser → My Top 20</b>, list 20 people who\'d love to support you, and send each one your link (from a parent\'s phone). The Academy has scripts that work.', more: ACAD + '#fund-list' },
    { k: 'highlight reel tape music song instrumental beat', q: 'Highlight tape & music',
      a: 'In the Film Room open <b>Reel</b>. Pick your best plays, choose a beat from our library or upload your own (keep up to 3), and save up to 3 versions of your tape.' },
    { k: 'coach add game schedule upload when promote email blast fans', q: 'Coaches: add & promote a game',
      a: 'In <b>Coach Tools → Add a game</b> as soon as the schedule is set (2+ weeks out is best), then promote it 7 days, 2 days and game-morning. The <b>Fans & Emails</b> page sends blasts and shows who bought what.', more: ACAD + '#coach-games' },
    { k: 'scout recruit college message contact', q: 'Scouts & recruiting',
      a: 'Verified scouts pay once for Scout Access and can watch every public player\'s film. Messages always go to a parent — never to the player.' },
    { k: 'broken bug error not working wont play loading black screen buffering stuck', q: 'Something isn\'t working',
      a: 'Sorry! Try refreshing the page first. If it\'s still broken, tap <b>Talk to a person</b> — we\'ll get the page you\'re on automatically so we can see exactly what you see.', human: true },
    { k: 'demo try trial test sandbox', q: 'Try the demo',
      a: 'Open the demo at <b>app.mygamefilmnow.com/demo.html</b> — it\'s a sandbox, so play with anything.', more: 'https://app.mygamefilmnow.com/demo.html' }
  ];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function route(h) { return window.GFNLinks && GFNLinks.route(h) || h; }
  function match(text) {
    var words = String(text).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean), best = null, score = 0;
    FAQ.forEach(function (f) {
      var keys = f.k.split(' '), s = 0;
      words.forEach(function (w) {
        if (keys.indexOf(w) >= 0) s += 2;                                   // whole word (tv, buy, login…)
        else if (w.length > 3 && keys.some(function (k) { return k.length > 3 && (k.indexOf(w) === 0 || w.indexOf(k) === 0); })) s += 1; // watching → watch
      });
      if (s > score) { score = s; best = f; }
    });
    return score >= 2 ? best : null;
  }
  function kidMode() { return document.documentElement.classList.contains('fr-shell') && localStorage.getItem('gfn_fr_mode') !== 'parent' && localStorage.getItem('gfn_fr_mode') !== 'coach'; }

  var log = [];
  function css() {
    var s = document.createElement('style');
    s.textContent = '.gh-fab{position:fixed;left:16px;bottom:16px;z-index:297;all:unset;position:fixed;left:16px;bottom:16px;z-index:297;cursor:pointer;display:flex;align-items:center;gap:.35rem;padding:.6rem .9rem;border-radius:999px;background:#1a1d26;color:#eef0f4;border:1px solid #3a3f4d;font:800 .82rem/1 system-ui,sans-serif;box-shadow:0 8px 22px rgba(0,0,0,.4)}.gh-fab:hover{border-color:#ffd200}' +
      'html.fr-shell .gh-fab{bottom:calc(90px + env(safe-area-inset-bottom))}@media(min-width:940px){html.fr-shell .gh-fab{bottom:18px}}' +
      '.gh-root{position:fixed;left:16px;bottom:70px;z-index:302;width:min(370px,calc(100vw - 32px));height:min(560px,calc(100vh - 110px));display:none;flex-direction:column;background:#101218;color:#eef0f4;border:1px solid #2a2d38;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.6);font:14px/1.45 system-ui,sans-serif;overflow:hidden}' +
      'html.fr-shell .gh-root{bottom:calc(144px + env(safe-area-inset-bottom))}@media(min-width:940px){html.fr-shell .gh-root{bottom:72px}}' +
      '.gh-root.open{display:flex}.gh-h{display:flex;justify-content:space-between;align-items:center;padding:.8rem 1rem;border-bottom:1px solid #22252f}.gh-h b{font-size:.98rem}.gh-h small{display:block;color:#9aa0ad;font-size:.72rem}.gh-h button{all:unset;cursor:pointer;color:#9aa0ad;font-size:1.1rem;padding:.2rem}' +
      '.gh-log{flex:1;overflow-y:auto;padding:.8rem 1rem;display:flex;flex-direction:column;gap:.55rem}.gh-m{max-width:88%;padding:.55rem .75rem;border-radius:13px;font-size:.86rem}.gh-m.bot{background:#1a1d26;border-top-left-radius:4px}.gh-m.me{align-self:flex-end;background:#ffd200;color:#0a0a0c;border-top-right-radius:4px}.gh-m a{color:#ffd200;font-weight:700}' +
      '.gh-chips{display:flex;flex-wrap:wrap;gap:.35rem}.gh-chips button{all:unset;cursor:pointer;font-size:.76rem;font-weight:700;padding:.35rem .6rem;border-radius:999px;border:1px solid #2a2d38}.gh-chips button:hover{border-color:#ffd200;color:#ffd200}.gh-chips button.hum{border-color:#2ecc71;color:#2ecc71}' +
      '.gh-in{display:flex;gap:.4rem;padding:.6rem;border-top:1px solid #22252f}.gh-in input{flex:1;min-width:0;background:#0b0c10;border:1px solid #2a2d38;color:#eef0f4;border-radius:10px;padding:.55rem .7rem;font:inherit}.gh-in button{all:unset;cursor:pointer;background:#ffd200;color:#0a0a0c;font-weight:800;padding:.5rem .8rem;border-radius:10px}' +
      '.gh-form{display:grid;gap:.45rem}.gh-form input,.gh-form textarea{background:#0b0c10;border:1px solid #2a2d38;color:#eef0f4;border-radius:9px;padding:.5rem .6rem;font:inherit;font-size:.85rem}.gh-form textarea{min-height:70px;resize:vertical}.gh-form button{all:unset;cursor:pointer;text-align:center;background:#2ecc71;color:#06140b;font-weight:800;padding:.55rem;border-radius:9px}.gh-form small{color:#9aa0ad;font-size:.72rem}.gh-err{color:#ff6b6b;font-size:.78rem}';
    document.head.appendChild(s);
  }
  function say(who, html) {
    var box = document.querySelector('.gh-log'), d = document.createElement('div');
    d.className = 'gh-m ' + who; d.innerHTML = html; box.appendChild(d); box.scrollTop = box.scrollHeight;
    log.push({ by: who === 'me' ? 'them' : 'helper', text: d.textContent });
    return d;
  }
  function chips() {
    var box = document.querySelector('.gh-log'), d = document.createElement('div'); d.className = 'gh-chips';
    var pick = kidMode() ? [0, 7, 8, 9, 12] : [0, 2, 5, 6, 8, 10, 12];
    d.innerHTML = pick.map(function (i) { return '<button data-q="' + i + '">' + esc(FAQ[i].q) + '</button>'; }).join('') + '<button class="hum" data-h>🙋 Talk to a person</button>';
    box.appendChild(d); box.scrollTop = box.scrollHeight;
    d.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { ask(FAQ[+b.dataset.q].q, FAQ[+b.dataset.q]); }; });
    d.querySelector('[data-h]').onclick = human;
  }
  function answer(f) {
    say('bot', f.a + (f.more ? ' <a href="' + esc(route(f.more)) + '">Show me how →</a>' : ''));
    if (f.human) human(); else {
      var d = document.createElement('div'); d.className = 'gh-chips';
      d.innerHTML = '<button data-ok>👍 That helped</button><button class="hum" data-h>🙋 Talk to a person</button><button data-more>Something else</button>';
      document.querySelector('.gh-log').appendChild(d);
      d.querySelector('[data-ok]').onclick = function () { d.remove(); say('bot', 'Great! I\'m right here if you need anything else.'); };
      d.querySelector('[data-h]').onclick = function () { d.remove(); human(); };
      d.querySelector('[data-more]').onclick = function () { d.remove(); chips(); };
    }
  }
  function ask(text, f) {
    say('me', esc(text));
    f = f || match(text);
    setTimeout(function () {
      if (f) answer(f);
      else { say('bot', 'I\'m not sure about that one — a person can help. Want me to pass it to our team?'); chips(); }
    }, 350);
  }
  function human() {
    var kid = kidMode(), box = document.querySelector('.gh-log');
    say('bot', kid ? 'No problem — we\'ll get help. We always answer <b>your parent</b>, so add their email.' : 'Sure — tell us what\'s going on. We\'ll include the page you\'re on so we can see it too.');
    var f = document.createElement('form'); f.className = 'gh-form gh-m bot'; f.style.maxWidth = '100%';
    var acct = window.GFNAcct && GFNAcct.user();
    f.innerHTML = '<input name="name" placeholder="' + (kid ? 'Your first name' : 'Your name') + '" value="' + esc(acct && !kid ? acct.name : '') + '">' +
      '<input name="email" type="email" required placeholder="' + (kid ? 'Your parent\'s email' : 'Email for our reply') + '" value="' + esc(acct && !kid ? acct.email : '') + '">' +
      (kid ? '' : '<input name="phone" type="tel" placeholder="Mobile (optional — for a call back)">') +
      '<textarea name="message" required placeholder="What happened? What were you trying to do?"></textarea>' +
      '<input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">' +
      '<button type="submit">Send to the GameFilmNow team</button><small>📎 We\'ll attach this page: ' + esc(location.href.split('#')[0].slice(0, 70)) + '</small><div class="gh-err"></div>';
    box.appendChild(f); box.scrollTop = box.scrollHeight;
    f.onsubmit = function (e) {
      e.preventDefault();
      var o = {}; new FormData(f).forEach(function (v, k) { o[k] = v; });
      o.page = (new URLSearchParams(location.search).get('page')) || location.href.split('#')[0];
      o.who = kid ? 'player (parent email)' : (acct ? (window.GFNAcct ? GFNAcct.roleLabel(acct) : '') : 'visitor');
      o.transcript = log; o.topic = 'chat';
      var btn = f.querySelector('button'); btn.textContent = 'Sending…';
      GFNApi.call('/cases', { body: o }).then(function (r) {
        f.remove(); say('bot', '✅ Got it — your case number is <b>' + esc(r.id) + '</b>. We\'ll reply to ' + esc(o.email) + ' (usually within a few hours).');
      }, function (err) { btn.textContent = 'Send to the GameFilmNow team'; f.querySelector('.gh-err').textContent = err.message; });
    };
  }
  function build() {
    if (document.querySelector('.gh-fab') || /\/staff\.html$/.test(location.pathname)) return;
    if (!window.GFNApi) { setTimeout(build, 200); return; }
    css();
    var fab = document.createElement('button'); fab.type = 'button'; fab.className = 'gh-fab'; fab.innerHTML = '💬 Help'; fab.setAttribute('aria-label', 'Help');
    var root = document.createElement('div'); root.className = 'gh-root'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Help chat');
    root.innerHTML = '<div class="gh-h"><div><b>💬 GameFilmNow Help</b><small>Answers right away · a real person when you need one</small></div><button aria-label="Close" data-x>✕</button></div><div class="gh-log"></div>' +
      '<form class="gh-in"><input placeholder="Ask anything… e.g. how do I watch on my TV?" aria-label="Your question"><button>Ask</button></form>';
    document.body.appendChild(fab); document.body.appendChild(root);
    var started = false;
    function open() {
      root.classList.add('open');
      if (!started) { started = true; say('bot', 'Hi! 👋 I can help with watching, buying, the Film Room, and more. Pick one or type your question.'); chips(); }
      setTimeout(function () { root.querySelector('.gh-in input').focus(); }, 50);
    }
    fab.onclick = function () { if (root.classList.contains('open')) root.classList.remove('open'); else open(); };
    root.querySelector('[data-x]').onclick = function () { root.classList.remove('open'); };
    root.querySelector('.gh-in').onsubmit = function (e) { e.preventDefault(); var i = this.querySelector('input'); if (!i.value.trim()) return; ask(i.value.trim()); i.value = ''; };
    window.GFNHelp = { open: open, human: function () { open(); human(); }, faq: FAQ };
    if (/[?&]help=1/.test(location.search)) open();
  }
  window.GFNHelp = { open: function () {}, faq: FAQ };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
