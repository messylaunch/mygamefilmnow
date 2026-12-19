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
  var DEMO = 'https://app.mygamefilmnow.com/demo.html', STORE = 'https://app.mygamefilmnow.com/', ROOM = 'https://team.mygamefilmnow.com/';
  /* the knowledge base — the chat, the Help Center (app/help.html) and the FAQ page (start/faq.html) all read this one list.
     k = extra words people use for it. Keep answers short; link to the Academy for the long version. */
  var CATS = [['watch', '📺 Watching'], ['buy', '🎟️ Buying & your account'], ['room', '🎬 Film Room (players)'], ['parent', '👪 Parents'], ['fund', '💸 Fundraiser'], ['coach', '📋 Coaches'], ['league', '🏟️ Leagues & pricing'], ['scout', '🔭 Scouts'], ['fix', '🛠️ Something\'s not right']];
  var FAQ = [
    { id: 'tv', cat: 'watch', k: 'tv airplay chromecast cast television roku firestick apple smart big screen', q: 'How do I watch on my TV?',
      a: 'Three easy ways: <b>iPhone/iPad →</b> tap the <b>AirPlay</b> button on the player. <b>Android/Chrome →</b> tap <b>Cast 📺</b>. <b>Any TV with HDMI →</b> plug in a laptop and go full screen. Smart TVs, Roku and Fire TV work through AirPlay or Cast too.', more: ACAD + '#fans-tv' },
    { id: 'full', cat: 'watch', k: 'full screen fullscreen bigger rotate landscape', q: 'How do I make the video full screen?',
      a: 'Tap <b>⛶</b> in the bottom-right of the player, or turn your phone sideways. Press Esc (or swipe down) to leave.', more: ACAD + '#fans-full' },
    { id: 'where', cat: 'watch', k: 'where find bought purchased my games library lost link', q: 'Where are the games I bought?',
      a: 'Sign in and open <b>My Games</b> (top menu). Everything you bought is there for good. We also email you the watch link right after you buy.', more: STORE + 'account.html' },
    { id: 'live', cat: 'watch', k: 'live stream start time when begins starts countdown', q: 'When does the live stream start?',
      a: 'The game page shows a countdown. The stream starts right on that page at game time — no other link to find — and comes off sale when the game ends. Missed it? The full recording follows.' },
    { id: 'rec', cat: 'watch', k: 'recording replay after later edited how long ready 72 hours', q: 'When is the recording ready, and how long do I keep it?',
      a: 'Edited recordings go on sale within <b>72 hours</b> of the final whistle (players see play-by-play in their Film Room within 24). Once you buy it, it\'s yours to re-watch any time.' },
    { id: 'pbp', cat: 'watch', k: 'play by play plays jump skip specific play my kid', q: 'Can I jump to a certain play?',
      a: 'Yes — recordings with play-by-play have a play list next to the video. Tap any play to jump straight to it.' },
    { id: 'share', cat: 'watch', k: 'share login password family grandma another person send', q: 'Can I share my account with family?',
      a: 'Your account works on your own devices (up to 3). For family far away, send them the game link — buying their own costs less than a movie ticket, and every pass sends money back to the team.' },
    { id: 'buy', cat: 'buy', k: 'buy purchase pay price cost how much checkout order', q: 'How do I buy a game?',
      a: '<b>1.</b> Find your team on the store. <b>2.</b> Open the game. <b>3.</b> Tap <b>Buy</b> and pay. It unlocks right on that page and saves to <b>My Games</b>.', more: ACAD + '#start-buy' },
    { id: 'which', cat: 'buy', k: 'difference stream recording bundle team pass season pass player pass which one options', q: 'Stream, recording, bundle, Team Pass — which do I need?',
      a: '<b>Live Stream</b> — watch it live. <b>Recording</b> — the full edited game, yours to keep. <b>Bundle</b> — both, for less. <b>Team Pass</b> — every game of the season. <b>Player Pass</b> — for players: their own Film Room, highlight tape and a free parent account.' },
    { id: 'acct', cat: 'buy', k: 'account sign up register create need', q: 'Do I need an account?',
      a: 'Only when you buy. Browse and search freely; at checkout we ask for your name, email and a password so your purchases follow you to any device.' },
    { id: 'signin', cat: 'buy', k: 'login log in sign in password forgot reset locked cant', q: 'I can\'t sign in.',
      a: 'Use the email you bought with. Forgot the password? Tap <b>Forgot password?</b> on the sign-in box — a person on our team checks it\'s you and sends a temporary password (usually within a few hours), then you change it under <b>My Account → Devices</b>. Already on all your devices? The sign-in box lets you pick one to sign out.', human: true },
    { id: 'moved', cat: 'buy', k: 'old site new website moved migrate previous purchases before youtube', q: 'I bought games on the old site — where are they?',
      a: 'GameFilmNow moved to a new, faster site. Sign in with the <b>same email</b> and set a new password the first time — your past games are waiting in <b>My Games</b>. Anything missing? Talk to a person and we\'ll add it.', human: false },
    { id: 'refund', cat: 'buy', k: 'refund money back charged twice wrong cancelled rained out', q: 'Refunds & double charges',
      a: 'If a game was cancelled or you were charged twice, tap <b>Talk to a person</b> — we fix money problems same day.', human: true },
    { id: 'renew', cat: 'buy', k: 'renew subscription cancel monthly recurring auto', q: 'Does anything renew automatically?',
      a: 'No. Games and passes are one-time purchases for that game or season — nothing renews unless you buy it again.' },
    { id: 'devices', cat: 'buy', k: 'device devices limit phone laptop another too many kicked out', q: 'How many devices can I use?',
      a: 'Every account works on <b>3 devices</b> — like your phone, laptop and TV. <b>One live game plays at a time</b>, so a pass can\'t be passed around. New device and you\'re full? Pick one to sign out right there, or swap any time in <b>My Account → Devices</b>.', more: STORE + 'account.html#devices' },
    { id: 'room', cat: 'room', k: 'film room player pass kid child son daughter access get in', q: 'How does my player get into the Film Room?',
      a: 'A parent gets the <b>Player Pass</b> and signs the consent form. Your player then signs in with their own login — and the parent gets a free parent account.', more: ACAD + '#start-first' },
    { id: 'roomuse', cat: 'room', k: 'how use film room what do first start week routine', q: 'What should a player do in the Film Room each week?',
      a: '<b>1.</b> Do the homework Coach posted. <b>2.</b> Watch your own plays from the last game. <b>3.</b> Tap <b>📚 Study</b> on any play you have a question about — it goes straight to Coach. About 30 minutes a week.', more: ACAD + '#player-study' },
    { id: 'hw', cat: 'room', k: 'homework assignment coach notes due question answer', q: 'How does film homework work?',
      a: 'Coach picks plays and asks a question. Players answer in the Film Room; parents get a nudge if it\'s not done. Parents see the to-do list, not the film review itself.' },
    { id: 'tag', cat: 'room', k: 'tag tagged me teammate mention find my plays', q: 'How do I find the plays I\'m in?',
      a: 'Open <b>My Plays → Tagged me</b>. If a play is missing, open it and tap <b>Tag me</b>.' },
    { id: 'reel', cat: 'room', k: 'highlight reel tape make build edit', q: 'How do I make my highlight tape?',
      a: 'Open <b>Reel</b> in the Film Room. Pick your best plays, put them in order, trim the ends, spotlight yourself and add music. Save up to 3 versions and publish one to your player page.', more: ACAD + '#player-reel' },
    { id: 'music', cat: 'room', k: 'music song instrumental beat upload own audio', q: 'Can I put music on my tape?',
      a: 'Yes — pick a beat from the GameFilmNow library, or upload up to 3 of your own songs (they stay on your device).' },
    { id: 'profile', cat: 'room', k: 'profile public page player page share link scouts see', q: 'Who can see my player page?',
      a: 'Your published tape and stats are public so family and scouts can watch. Your contact info never shows — messages go to your parent.' },
    { id: 'parent', cat: 'parent', k: 'parent account free mom dad guardian', q: 'What does the free parent account do?',
      a: 'It comes with every Player Pass and is synced to your player: homework nudges, the team calendar, every coach and scout message, and the fundraiser — on 3 devices.', more: ACAD + '#parents-acct' },
    { id: 'safe', cat: 'parent', k: 'safe safety privacy contact strangers kids children messages scout dm', q: 'Is it safe for my kid?',
      a: 'Yes. Nobody can message a player directly — coaches\' notes, scout messages and invites all go to the parent. Contact info is never shown. You decide what your player sees.' },
    { id: 'consent', cat: 'parent', k: 'consent form sign permission', q: 'Why do I sign a consent form?',
      a: 'So a parent says yes before a player gets Film Room access or a public player page. You can change your privacy choices any time in the parent view.' },
    { id: 'top20', cat: 'fund', k: 'fundraiser fundraising top 20 sell raise money supporters list', q: 'How does the Top 20 fundraiser work?',
      a: 'Each player lists 20 people who\'d love to watch them play — grandparents, aunts, uncles, old coaches. A parent sends each one the player\'s link. Every pass they buy sends money back to the team.', more: ACAD + '#fund-list' },
    { id: 'fundsay', cat: 'fund', k: 'what to say script text message ask awkward', q: 'What do I say when I ask?',
      a: 'Lead with wanting them to watch, not the money: <i>"Grandma, I\'m on film every game this season — here\'s my link so you can watch from home."</i> The Fundraiser page has copy-and-send scripts.', more: ACAD + '#fund-scripts' },
    { id: 'share$', cat: 'fund', k: 'team share revenue percent money back earn tiers how much does the team get', q: 'How much does the team earn?',
      a: 'A share of <b>every</b> sale, from the very first one. Sell more and you move up a tier — Rookie, Varsity ($2,500 in season sales), All-Conference ($10,000), Champion ($20,000) — and the bigger share counts for the <b>whole season</b>. We go over your league\'s exact numbers on a call.', more: 'https://start.mygamefilmnow.com/leagues.html' },
    { id: 'addgame', cat: 'coach', k: 'coach add game schedule new when create', q: 'Coaches: when should I add a game?',
      a: 'As soon as the schedule is set — 2+ weeks out is best, so pre-orders can start. <b>Coach Tools → + Add game</b>.', more: ACAD + '#coach-games' },
    { id: 'promo', cat: 'coach', k: 'promote promotion market advertise sell more get people', q: 'Coaches: how do I promote a game?',
      a: 'Post the link 7 days out, again 2 days out, and on game morning. Game-week emails go out by themselves; use <b>Fans & Emails</b> for a thank-you after big wins.', more: ACAD + '#coach-promo' },
    { id: 'emails', cat: 'coach', k: 'email blast emails send fans list how many credits more buy', q: 'Coaches: how do team emails work?',
      a: 'You get 10,000 team emails a season (1 email to 1 person = 1). Automatic emails — receipts and "your film is ready" — are free. Need more? Add 5,000 for $10 in <b>Fans & Emails → Email credits</b>.', more: STORE + 'crm.html' },
    { id: 'crm', cat: 'coach', k: 'who bought buyers customers list fans purchases see', q: 'Coaches: can I see who bought?',
      a: 'Yes — <b>Fans & Emails</b> shows everyone who follows your team, what they bought and when, with emails partly hidden to protect them.', more: STORE + 'crm.html' },
    { id: 'look', cat: 'coach', k: 'colors logo brand white label customize team look theme', q: 'Coaches: can we use our own colors and logo?',
      a: 'Yes — <b>Coach Tools → Team Look</b>. Pick your colors, upload your logo, and choose where they show: your team page, game pages and your Film Room.', more: STORE + 'coach.html#look' },
    { id: 'booth', cat: 'coach', k: 'assign homework booth questions answer players film session', q: 'Coaches: how do I assign film homework?',
      a: 'Open the <b>Film Booth</b> (Film Room → Coach), tap <b>+ Assign homework</b>, pick plays and ask one question. Players\' questions show up there too.', more: ACAD + '#coach-hw' },
    { id: 'invite', cat: 'coach', k: 'invite players roster add parents sign up passes', q: 'Coaches: how do I get my players signed up?',
      a: 'In Coach Tools, add each player with a <b>parent\'s</b> email or mobile. We invite the parent to get the Player Pass and sign consent — kids are never contacted.' },
    { id: 'cost', cat: 'league', k: 'cost price league director upfront how much fee pay us', q: 'Leagues: what does it cost?',
      a: '<b>$0 up front.</b> We film your games and earn when families buy — and your league gets a share of every sale. The optional <b>$250 Fast Start Toolkit</b> adds the fundraising and coach toolkits and a launch kit.', more: 'https://start.mygamefilmnow.com/leagues.html' },
    { id: 'start', cat: 'league', k: 'get started filmed sign up league team book call', q: 'Leagues & teams: how do we get started?',
      a: 'Take the 5-minute demo or book a call — we\'ll plan your season, add your games and send your launch kit.', more: 'https://start.mygamefilmnow.com/book.html' },
    { id: 'scout', cat: 'scout', k: 'scout recruit college coach access message contact', q: 'Scouts: how does access work?',
      a: 'Verified scouts pay once for Scout Access and can watch every public player\'s film and search by position. Messages always go to a parent — never to the player.' },
    { id: 'broken', cat: 'fix', k: 'broken bug error not working wont doesnt work loading stuck', q: 'Something isn\'t working.',
      a: 'Sorry! Refresh the page first. Still broken? Tap <b>Talk to a person</b> — we attach the page you\'re on so we see exactly what you see.', human: true },
    { id: 'buffer', cat: 'fix', k: 'buffering slow lag choppy freezing black screen video wont play quality', q: 'The video is buffering or won\'t play.',
      a: 'Try Wi-Fi or move closer to the router, close other apps, then refresh. The player lowers quality on slow connections automatically. Still black? Talk to a person.', more: ACAD + '#fans-fix' },
    { id: 'sound', cat: 'fix', k: 'sound audio no volume mute muted hear', q: 'There\'s no sound.',
      a: 'Tap the 🔇/🔊 button on the player — videos start muted on phones. Check your phone isn\'t on silent.' },
    { id: 'demo', cat: 'fix', k: 'demo try trial test sandbox see how it works', q: 'Can I try it first?',
      a: 'Yes — the demo is a sandbox where you can click anything. It takes about 5 minutes.', more: DEMO }
  ];
  /* step-by-step quick starts, one per person — the Help Center shows them */
  var GUIDES = {
    fan: { t: 'Fans & family', i: '📺', s: ['Find your team on the store — search a team, town or player.', 'Open a game and tap <b>Buy</b>. Make your account at checkout (name, email, password).', 'Watch right there. It\'s saved in <b>My Games</b> for good.', 'Watch on your TV with <b>AirPlay</b>, <b>Cast</b> or full screen ⛶.', 'Want every game? Get the <b>Team Pass</b>.'], more: ACAD + '#fans' },
    parent: { t: 'Parents', i: '👪', s: ['Get your player\'s <b>Player Pass</b> and sign the consent form.', 'Your free parent account opens — you see homework, the calendar and every message.', 'Help with the <b>Top 20</b>: send your player\'s link to family who\'d love to watch.', 'Scouts and coaches write to <b>you</b> — you decide what your player sees.', 'Use it on 3 devices (one live stream at a time); swap any time in My Account → Devices.'], more: ACAD + '#parents' },
    player: { t: 'Players', i: '🏈', s: ['Sign in to the Film Room with your own login.', 'Do Coach\'s <b>homework</b> first — it\'s on your Home screen.', 'Watch your plays. Tap <b>📚 Study</b> to send Coach a question.', 'Build your <b>highlight tape</b> in Reel — music, spotlight, 3 versions.', 'Fill your <b>Top 20</b> and ask a parent to send the invites.'], more: ACAD + '#player' },
    coach: { t: 'Coaches', i: '📋', s: ['Add your games as soon as the schedule is set (<b>Coach Tools → + Add game</b>).', 'Invite your players through their parents — one tap each.', 'Set your <b>Team Look</b>: colors and logo.', 'Every week: post film homework in the <b>Film Booth</b> (30 minutes).', 'Promote each game 7 days, 2 days and game-morning; thank your fans after a win in <b>Fans & Emails</b>.'], more: ACAD + '#coach' },
    league: { t: 'League directors', i: '🏟️', s: ['Take the 5-minute demo or book a call.', 'We plan your season and add every team\'s games.', 'Launch at sign-ups with the kit: posts, graphics, parent-meeting slides.', 'Families buy; your league earns a share of every sale, and it grows with each tier.', 'Watch the season totals and tiers grow in your dashboard.'], more: ACAD + '#league' }
  };
  var STOP = ' a an the i my me do does is it to of for on in how can what when where why who we our you your get be are am with and or there this that any'.split(' ');
  /* rank the whole knowledge base for some words: keywords count most, then the question, then the answer */
  function search(text, n) {
    var words = String(text).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function (w) { return w && STOP.indexOf(w) < 0; });
    if (!words.length) return [];
    return FAQ.map(function (f) {
      var keys = f.k.split(' '), qq = f.q.toLowerCase(), aa = f.a.replace(/<[^>]+>/g, '').toLowerCase(), s = 0;
      words.forEach(function (w) {
        if (keys.indexOf(w) >= 0) s += 3;
        else if (w.length > 3 && keys.some(function (k) { return k.length > 3 && (k.indexOf(w) === 0 || w.indexOf(k) === 0); })) s += 2;
        if (new RegExp('\\b' + w).test(qq)) s += 2;
        if (w.length > 3 && aa.indexOf(w) >= 0) s += 1;
      });
      return { f: f, s: s };
    }).filter(function (x) { return x.s >= 2; }).sort(function (a, b) { return b.s - a.s; }).slice(0, n || 5).map(function (x) { x.f._s = x.s; return x.f; });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function route(h) { return window.GFNLinks && GFNLinks.route(h) || h; }
  function match(text) { var r = search(text, 3); return r.length && r[0]._s >= 3 ? r[0] : null; }
  function byId(id) { return FAQ.filter(function (f) { return f.id === id; })[0]; }

  /* the Help Center: search box + quick start by person + every question by topic.
     GFNHelp.center(el) — used by app/help.html and start/faq.html */
  function center(el, opts) {
    opts = opts || {};
    if (!document.getElementById('hcCss')) { var st = document.createElement('style'); st.id = 'hcCss';
      st.textContent = '.hc-s{position:relative;margin:0 0 1.4rem}.hc-s input{width:100%;box-sizing:border-box;font:inherit;font-size:1.05rem;padding:1rem 1.1rem 1rem 3rem;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:inherit}.hc-s input:focus{outline:none;border-color:#ffd200;box-shadow:0 0 0 3px rgba(255,210,0,.2)}.hc-s span{position:absolute;left:1.1rem;top:50%;transform:translateY(-50%);font-size:1.1rem;opacity:.7}' +
        '.hc-h{font-size:.78rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.6;margin:1.6rem 0 .6rem}' +
        '.hc-roles{display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.8rem}.hc-roles button{all:unset;cursor:pointer;padding:.5rem .85rem;border-radius:999px;border:1px solid rgba(255,255,255,.16);font-weight:700;font-size:.88rem}.hc-roles button.on{border-color:#ffd200;color:#ffd200;background:rgba(255,210,0,.1)}' +
        '.hc-steps{list-style:none;margin:0;padding:0;display:grid;gap:.5rem;counter-reset:s}.hc-steps li{counter-increment:s;display:flex;gap:.75rem;align-items:flex-start;padding:.8rem .9rem;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);font-size:.95rem;line-height:1.45}.hc-steps li::before{content:counter(s);flex:none;width:1.7rem;height:1.7rem;border-radius:50%;background:#ffd200;color:#0a0a0c;font-weight:900;display:grid;place-items:center;font-size:.85rem}' +
        '.hc-more{display:inline-block;margin-top:.7rem;font-weight:800;color:#ffd200}' +
        '.hc-cats{display:flex;gap:.35rem;flex-wrap:wrap;margin-bottom:.8rem}.hc-cats button{all:unset;cursor:pointer;padding:.38rem .7rem;border-radius:999px;font-size:.8rem;font-weight:700;opacity:.75;border:1px solid transparent}.hc-cats button.on{opacity:1;border-color:rgba(255,255,255,.25);background:rgba(255,255,255,.06)}' +
        '.hc-q details{border:1px solid rgba(255,255,255,.1);border-radius:12px;margin-bottom:.5rem;background:rgba(255,255,255,.03)}.hc-q summary{cursor:pointer;padding:.85rem 1rem;font-weight:700;list-style:none;display:flex;gap:.6rem;justify-content:space-between}.hc-q summary::after{content:"+";opacity:.6;font-weight:400;font-size:1.2rem;line-height:1}.hc-q details[open] summary::after{content:"–"}' +
        '.hc-q details div{padding:0 1rem 1rem;opacity:.85;font-size:.94rem;line-height:1.55}.hc-q details a{color:#ffd200;font-weight:700}.hc-q mark{background:rgba(255,210,0,.25);color:inherit;border-radius:3px}' +
        '.hc-none{padding:1rem;border:1px dashed rgba(255,255,255,.2);border-radius:12px;opacity:.85}.hc-none button{all:unset;cursor:pointer;color:#ffd200;font-weight:800}';
      document.head.appendChild(st); }
    var role = opts.role || 'fan', cat = 'all', q = '';
    var R = Object.keys(GUIDES);
    el.innerHTML = '<div class="hc-s"><span>🔎</span><input type="search" placeholder="Search — e.g. watch on TV, refund, highlight tape…" aria-label="Search help" data-q></div>' +
      '<div data-guide></div><div class="hc-h">Questions &amp; answers</div><div class="hc-cats" data-cats></div><div class="hc-q" data-list></div>';
    function guide() {
      var g = GUIDES[role];
      el.querySelector('[data-guide]').innerHTML = q ? '' : '<div class="hc-h" style="margin-top:0">Quick start — pick who you are</div><div class="hc-roles">' + R.map(function (k) { return '<button data-r="' + k + '" class="' + (k === role ? 'on' : '') + '">' + GUIDES[k].i + ' ' + GUIDES[k].t + '</button>'; }).join('') + '</div>' +
        '<ol class="hc-steps">' + g.s.map(function (x) { return '<li><span>' + x + '</span></li>'; }).join('') + '</ol><a class="hc-more" href="' + esc(route(g.more)) + '">Read the full guide →</a>';
      el.querySelectorAll('[data-r]').forEach(function (b) { b.onclick = function () { role = b.dataset.r; guide(); }; });
    }
    function hi(t) { if (!q) return t; var ws = q.toLowerCase().split(/\s+/).filter(function (w) { return w.length > 2 && STOP.indexOf(w) < 0; }); if (!ws.length) return t;
      return t.replace(/(<[^>]+>)|([^<]+)/g, function (m, tag, txt) { return tag || txt.replace(new RegExp('(' + ws.map(function (w) { return w.replace(/[^a-z0-9]/g, ''); }).filter(Boolean).join('|') + ')', 'gi'), '<mark>$1</mark>'); }); }
    function list() {
      var items = q ? search(q, 8) : FAQ.filter(function (f) { return cat === 'all' || f.cat === cat; });
      el.querySelector('[data-cats]').innerHTML = q ? '' : '<button data-c="all" class="' + (cat === 'all' ? 'on' : '') + '">All</button>' + CATS.map(function (c) { return '<button data-c="' + c[0] + '" class="' + (cat === c[0] ? 'on' : '') + '">' + c[1] + '</button>'; }).join('');
      el.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { cat = b.dataset.c; list(); }; });
      el.querySelector('[data-list]').innerHTML = items.length ? items.map(function (f, n) { return '<details' + (q && n === 0 ? ' open' : '') + '><summary>' + hi(esc(f.q)) + '</summary><div>' + hi(f.a) + (f.more ? ' <a href="' + esc(route(f.more)) + '">Show me how →</a>' : '') + '</div></details>'; }).join('')
        : '<div class="hc-none">No answer for that yet. <button data-ask>Ask our helper or a person →</button></div>';
      var a = el.querySelector('[data-ask]'); if (a) a.onclick = function () { if (window.GFNHelp && GFNHelp.ask) GFNHelp.ask(q); };
    }
    var qi = el.querySelector('[data-q]'), tm;
    qi.oninput = function () { clearTimeout(tm); tm = setTimeout(function () { q = qi.value.trim(); guide(); list(); }, 120); };
    var start = new URLSearchParams(location.search).get('q'); if (start) { qi.value = start; q = start; }
    guide(); list();
  }
  function kidMode() { return document.documentElement.classList.contains('fr-shell') && localStorage.getItem('gfn_fr_mode') !== 'parent' && localStorage.getItem('gfn_fr_mode') !== 'coach'; }

  var log = [];
  function css() {
    var s = document.createElement('style');
    s.textContent = '.gh-fab{position:fixed;left:16px;bottom:16px;z-index:297;all:unset;position:fixed;left:16px;bottom:16px;z-index:297;cursor:pointer;display:flex;align-items:center;gap:.35rem;padding:.6rem .9rem;border-radius:999px;background:#1a1d26;color:#eef0f4;border:1px solid #3a3f4d;font:800 .82rem/1 system-ui,sans-serif;box-shadow:0 8px 22px rgba(0,0,0,.4)}.gh-fab:hover{border-color:#ffd200}' +
      '@media(max-width:760px){.gh-fab{width:44px;height:44px;padding:0;justify-content:center;font-size:1.15rem;left:12px}.gh-fab span{display:none}}html.fr-shell .gh-fab{bottom:calc(90px + env(safe-area-inset-bottom))}@media(min-width:940px){html.fr-shell .gh-fab{bottom:18px}}' +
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
    var pick = kidMode() ? ['hw', 'reel', 'top20', 'tag', 'broken'] : ['tv', 'buy', 'where', 'devices', 'room', 'top20', 'broken'];
    var tour = window.GFNTips && GFNTips.has();
    d.innerHTML = (tour ? '<button data-tour>👀 Show me around this page</button>' : '') + pick.map(function (id) { var f = byId(id); return f ? '<button data-q="' + id + '">' + esc(f.q) + '</button>' : ''; }).join('') + '<button class="hum" data-h>🙋 Talk to a person</button>';
    box.appendChild(d); box.scrollTop = box.scrollHeight;
    d.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { var f = byId(b.dataset.q); ask(f.q, f); }; });
    var t = d.querySelector('[data-tour]'); if (t) t.onclick = function () { document.querySelector('.gh-root').classList.remove('open'); GFNTips.replay(); };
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
      if (f) return answer(f);
      var maybe = search(text, 3);
      if (maybe.length) {
        say('bot', 'Is it one of these?');
        var d = document.createElement('div'); d.className = 'gh-chips';
        d.innerHTML = maybe.map(function (m) { return '<button data-q="' + m.id + '">' + esc(m.q) + '</button>'; }).join('') + '<button class="hum" data-h>🙋 None — talk to a person</button>';
        document.querySelector('.gh-log').appendChild(d);
        d.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { d.remove(); var m = byId(b.dataset.q); ask(m.q, m); }; });
        d.querySelector('[data-h]').onclick = function () { d.remove(); human(); };
      } else { say('bot', 'I\'m not sure about that one — a person can help. Want me to pass it to our team?'); chips(); }
    }, 350);
  }
  function human(msg, email) {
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
    if (msg) f.message.value = msg; if (email && !f.email.value) f.email.value = email;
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
    var fab = document.createElement('button'); fab.type = 'button'; fab.className = 'gh-fab'; fab.innerHTML = '💬<span> Help</span>'; fab.setAttribute('aria-label', 'Help');
    var root = document.createElement('div'); root.className = 'gh-root'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Help chat');
    root.innerHTML = '<div class="gh-h"><div><b>💬 GameFilmNow Help</b><small>Answers right away · a real person when you need one</small></div><button aria-label="Close" data-x>✕</button></div><div class="gh-log"></div>' +
      '<form class="gh-in"><input placeholder="Ask anything… e.g. how do I watch on my TV?" aria-label="Your question"><button>Ask</button></form>';
    document.body.appendChild(fab); document.body.appendChild(root);
    var started = false;
    function open() {
      root.classList.add('open');
      if (!started) { started = true; say('bot', 'Hi! 👋 Ask me anything about watching, buying, the Film Room, the fundraiser or coaching — or pick one below.'); chips(); }
      setTimeout(function () { root.querySelector('.gh-in input').focus(); }, 50);
    }
    fab.onclick = function () { if (root.classList.contains('open')) root.classList.remove('open'); else open(); };
    root.querySelector('[data-x]').onclick = function () { root.classList.remove('open'); };
    root.querySelector('.gh-in').onsubmit = function (e) { e.preventDefault(); var i = this.querySelector('input'); if (!i.value.trim()) return; ask(i.value.trim()); i.value = ''; };
    window.GFNHelp = { open: open, human: function (msg, email) { open(); human(msg, email); }, faq: FAQ, cats: CATS, guides: GUIDES, search: search, center: center, ask: function (q) { open(); ask(q); } };
    if (/[?&]help=1/.test(location.search)) open();
  }
  window.GFNHelp = { open: function () {}, faq: FAQ, cats: CATS, guides: GUIDES, search: search, center: center };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
