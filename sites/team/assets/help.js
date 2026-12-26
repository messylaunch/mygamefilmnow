/* ============================================================
   GameFilmNow — the help bubble (same file in start/, app/, team/; loaded by demo.js)

   One bubble on every page, and nothing pops up by itself. Tap it (or press ?)
   and it knows the page you're on: a walkthrough of that page (tips.js), what
   people ask there, open a request (POST /api/cases → Staff Desk → Requests),
   or type any question. Answers come from the FAQ list below, nowhere else.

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
      a: 'Three ways. <b>iPhone or iPad:</b> tap <b>AirPlay</b> on the player. <b>Android or Chrome:</b> tap <b>Cast 📺</b>. <b>Any TV with HDMI:</b> plug in a laptop and go full screen. Roku, Fire TV and smart TVs work with AirPlay or Cast.', more: ACAD + '#fans-tv' },
    { id: 'full', cat: 'watch', k: 'full screen fullscreen bigger rotate landscape', q: 'How do I make the video full screen?',
      a: 'Tap <b>⛶</b> at the bottom right of the video, or turn your phone sideways. Swipe down or press Esc to go back.', more: ACAD + '#fans-full' },
    { id: 'where', cat: 'watch', k: 'where find bought purchased my games library lost link', q: 'Where are the games I bought?',
      a: 'Sign in and tap <b>My Games</b> at the top. Everything you bought is there. We also email you the link right after you buy.', more: STORE + 'account.html' },
    { id: 'live', cat: 'watch', k: 'live stream start time when begins starts countdown', q: 'When does the live stream start?',
      a: 'The game page counts down to kickoff. The live game starts right there, on that page. Before it starts you\'ll see a short promo video. <b>Lives are not replayed</b> — when the game ends, the live ends. The edited recording goes on sale after.' },
    { id: 'rec', cat: 'watch', k: 'recording replay after later edited how long ready 72 hours', q: 'When is the recording ready, and how long do I keep it?',
      a: 'The edited game goes on sale within <b>72 hours</b>. Players see their plays in the Film Room within 24 hours. Once you buy it, you can watch it again any time.' },
    { id: 'pbp', cat: 'watch', k: 'play by play plays jump skip specific play my kid', q: 'Can I jump to a certain play?',
      a: 'Yes. Most recordings have a list of plays next to the video. Tap a play to jump to it.' },
    { id: 'share', cat: 'watch', k: 'share login password family grandma another person send', q: 'Can I share my account with family?',
      a: 'Your account is for your own phone, laptop and TV (3 devices). For someone else, send them the game link. Their own pass costs less than a movie ticket — and every pass helps the team.' },
    { id: 'install', cat: 'watch', k: 'app download install home screen icon pwa add phone iphone android', q: 'Is there an app?',
      a: 'Yes — add it to your home screen. It takes 10 seconds and needs no app store. <b>iPhone:</b> open the site in Safari → tap <b>Share ⬆️</b> → <b>Add to Home Screen</b>. <b>Android:</b> open it in Chrome → tap <b>⋮</b> → <b>Install app</b> (or <b>Add to Home screen</b>).', more: ACAD + '#start-install' },
    { id: 'chat', cat: 'watch', k: 'live chat comments mean rude report warning muted blocked', q: 'How does live chat work?',
      a: 'Anyone watching the live can chat. Be kind — these are kids. Tap <b>Report</b> on a mean message. Our AI checks it right away and a person can double-check. Unkind messages come down, and after <b>4 warnings</b> your chat is paused. No links or phone numbers.' },
    { id: 'season', pic: 'season', cat: 'room', k: 'season end over access download keep film after expire', q: 'What happens when the season ends?',
      a: 'The team\'s Film Room closes at season end. Players get <b>one more month</b> to download their film. After that, one download a year. Parents can still watch everything they bought — any time.' },
    { id: 'manners', cat: 'parent', k: 'etiquette rules manners course certificate behavior comments', q: 'What are the house rules?',
      a: 'Be kind, cheer for every kid, and keep it positive. Take the free 5-minute <b>Good Sport</b> course — you get a certificate at the end.', more: ACAD + '#etiquette' },
    { id: 'buy', pic: 'watch', cat: 'buy', k: 'buy purchase pay price cost how much checkout order', q: 'How do I buy a game?',
      a: '<b>1.</b> Find your team. <b>2.</b> Open the game. <b>3.</b> Tap <b>Buy</b> and pay. It opens right away and stays in <b>My Games</b>.', more: ACAD + '#start-buy' },
    { id: 'which', cat: 'buy', k: 'difference stream recording bundle team pass season pass player pass which one options', q: 'Stream, recording, bundle, Team Pass — which do I need?',
      a: '<b>Live</b> — watch it as it happens. <b>Recording</b> — the full edited game to keep. <b>Bundle</b> — both, for less. <b>Team Pass</b> — every game this season. <b>Player Pass</b> — for players: their own Film Room, highlight tape and a free parent account.' },
    { id: 'acct', cat: 'buy', k: 'account sign up register create need', q: 'Do I need an account?',
      a: 'Yes, to buy. Your account keeps what you bought safe, so it works on any of your devices. Looking around is free — no account needed.' },
    { id: 'signin', cat: 'buy', k: 'login log in sign in password forgot reset locked cant', q: 'I can\'t sign in.',
      a: 'Use the email you bought with. Forgot your password? Open a request. A real person checks it\'s you and sends a temporary password. Then change it in <b>My account</b>. All 3 devices full? The sign-in box lets you sign one out.', ticket: 'signin' },
    { id: 'moved', cat: 'buy', k: 'old site new website moved migrate previous purchases before youtube', q: 'I bought games on the old site — where are they?',
      a: 'We moved to a new, faster site. Sign in with the <b>same email</b> and make a new password the first time. Your old games are in <b>My Games</b>. Missing one? Open a request and we\'ll add it.', ticket: 'other' },
    { id: 'refund', cat: 'buy', k: 'refund money back charged twice wrong cancelled rained out', q: 'Refunds & double charges',
      a: 'Game cancelled, or charged twice? Open a request and tell us which game. A person takes it from there.', ticket: 'refund' },
    { id: 'wrong', cat: 'buy', k: 'wrong game bought mistake switch swap different date team', q: 'I bought the wrong game.',
      a: 'It happens. Open a request with the game you bought and the one you wanted, and we\'ll sort it out.', ticket: 'wrong' },
    { id: 'renew', cat: 'buy', k: 'renew subscription cancel monthly recurring auto', q: 'Does anything renew automatically?',
      a: 'No. You pay once for a game or a season. Nothing renews unless you buy it again.' },
    { id: 'devices', cat: 'buy', k: 'device devices limit phone laptop another too many kicked out', q: 'How many devices can I use?',
      a: 'Every account works on <b>3 devices</b> — like a phone, a laptop and a TV. <b>One live game plays at a time.</b> Full? Sign one out right there, or in <b>My Account → Devices</b>.', more: STORE + 'account.html#devices' },
    { id: 'room', cat: 'room', k: 'film room player pass kid kids child son daughter access get in set setup up account create sign profile', q: 'How does my player get into the Film Room?',
      a: 'Open your team\'s page and tap <b>Player Pass</b>. After you pay, fill out the 2-minute form (your player\'s profile and who can see it). Then your player signs in. The parent gets a free parent account too.', more: ACAD + '#start-first' },
    { id: 'roomuse', cat: 'room', k: 'how use film room what do first start week routine', q: 'What should a player do in the Film Room each week?',
      a: '<b>1.</b> Do Coach\'s homework. <b>2.</b> Watch your own plays from the last game. <b>3.</b> Stuck on a play? Tap <b>📚 Study</b> — it goes to Coach. About 30 minutes a week.', more: ACAD + '#player-study' },
    { id: 'hw', cat: 'room', k: 'homework assignment coach notes due question answer', q: 'How does film homework work?',
      a: 'Coach picks a few plays and asks a question. The player answers in the Film Room. The parent gets a reminder if it isn\'t done.' },
    { id: 'tag', cat: 'room', k: 'tag tagged me teammate mention find my plays', q: 'How do I find the plays I\'m in?',
      a: 'Open <b>My Plays → Tagged me</b>. Missing a play? Open it and tap <b>Tag me</b>.' },
    { id: 'reel', cat: 'room', k: 'highlight reel tape make build edit', q: 'How do I make my highlight tape?',
      a: 'Open <b>Reel</b> in the Film Room. Pick your best plays, put them in order, trim them, and add music. Save up to 3 tapes. Publish your favorite to your player page.', more: ACAD + '#player-reel' },
    { id: 'music', cat: 'room', k: 'music song instrumental beat upload own audio', q: 'Can I put music on my tape?',
      a: 'Yes. Pick a beat from our library, or add up to 3 of your own songs.' },
    { id: 'profile', cat: 'room', k: 'profile public page player page share link scouts see', q: 'Who can see my player page?',
      a: 'The parent picks: <b>Public</b> (anyone can see the page and buy games), <b>Family</b> (only people the family shares it with) or <b>Approved friends</b>. Contact info never shows. Messages always go to a parent.' },
    { id: 'parent', cat: 'parent', k: 'parent account free mom dad guardian', q: 'What does the free parent account do?',
      a: 'It comes free with every Player Pass. You see everything your player sees: homework, the team calendar, and every message from coaches or scouts. Works on 3 devices.', more: ACAD + '#parents-acct' },
    { id: 'safe', pic: 'safe', cat: 'parent', k: 'safe safety privacy contact strangers kids children messages scout dm', q: 'Is it safe for my kid?',
      a: 'Yes. No one can message a kid directly. Coaches, scouts and fans all go through the parent. We never show a phone number, email or address. In live chat, mean messages get reported, checked and removed.' },
    { id: 'consent', cat: 'parent', k: 'consent form sign permission', q: 'Why do I sign a consent form?',
      a: 'So a parent says yes before a kid gets the Film Room or a player page. You pick who can see the page. Kids under 13 always need a parent\'s okay — that\'s the law (COPPA). You can change your choices any time.' },
    { id: 'top20', cat: 'fund', k: 'fundraiser fundraising top 20 sell raise money supporters list', q: 'How does the Top 20 fundraiser work?',
      a: 'Each player lists 20 people who\'d love to watch them play. Think big: family, family friends, neighbors, old coaches, teachers — and <b>local business owners</b> who like to back hometown kids. A parent sends each one the link. Every pass helps the team.', more: ACAD + '#fund-list' },
    { id: 'fundsay', cat: 'fund', k: 'what to say script text message ask awkward', q: 'What do I say when I ask?',
      a: 'Lead with the game, not the money: <i>"I\'m on film every game this season. Here\'s my link so you can watch me play."</i> Then ask for one thing. The Fundraiser page has ready-to-send scripts.', more: ACAD + '#fund-scripts' },
    { id: 'share$', pic: 'money', cat: 'fund', k: 'team share revenue percent money back earn tiers how much does the team get', q: 'How much does the team earn?',
      a: 'A share of <b>every</b> sale, from the very first one. Sell more and you move up a tier — Rookie, Varsity ($2,500 in season sales), All-Conference ($10,000), Champion ($20,000) — and the bigger share counts for the <b>whole season</b>. We go over your league\'s exact numbers on a call.', more: 'https://start.mygamefilmnow.com/leagues.html' },
    { id: 'addgame', cat: 'coach', k: 'coach add game schedule new when create', q: 'Coaches: when should I add a game?',
      a: 'As soon as you know the date — 2 weeks ahead or more is best, so people can buy early. <b>Coach Tools → + Add game</b>.', more: ACAD + '#coach-games' },
    { id: 'promo', cat: 'coach', k: 'promote promotion market advertise sell more get people', q: 'Coaches: how do I promote a game?',
      a: 'Post the game link 7 days before, 2 days before, and on game morning. Game-week emails send by themselves. After a big win, send a thank-you with a clip.', more: ACAD + '#coach-promo' },
    { id: 'emails', cat: 'coach', k: 'email blast emails send fans list how many credits more buy', q: 'Coaches: how do team emails work?',
      a: 'You get 10,000 team emails a season (1 email to 1 person = 1). Receipts and "your film is ready" emails are free. Need more? Add 5,000 for $10 in <b>Fans & Emails</b>. Each player also gets <b>100 clip emails</b> a season — the player picks, a parent approves. Mid-season and season-end Top Plays emails are free.', more: STORE + 'crm.html' },
    { id: 'crm', cat: 'coach', k: 'who bought buyers customers list fans purchases see', q: 'Coaches: can I see who bought?',
      a: 'Yes. <b>Fans & Emails</b> shows who follows your team and what they bought. Emails are partly hidden to keep people safe.', more: STORE + 'crm.html' },
    { id: 'look', cat: 'coach', k: 'colors logo brand white label customize team look theme', q: 'Coaches: can we use our own colors and logo?',
      a: 'Yes. <b>Coach Tools → Team Look</b>. Pick your colors and add your logo.', more: STORE + 'coach.html#look' },
    { id: 'booth', cat: 'coach', k: 'assign homework booth questions answer players film session', q: 'Coaches: how do I assign film homework?',
      a: 'Open the <b>Film Booth</b> in the Film Room. Tap <b>+ Assign homework</b>, pick plays, ask one question.', more: ACAD + '#coach-hw' },
    { id: 'invite', cat: 'coach', k: 'invite players roster add parents sign up passes', q: 'Coaches: how do I get my players signed up?',
      a: 'Coaches: in Coach Tools, add each player with a <b>parent\'s</b> email. We invite the parent — never the kid. Each invite link works once.' },
    { id: 'cost', cat: 'league', k: 'cost price league director upfront how much fee pay us', q: 'Leagues: what does it cost?',
      a: '<b>$0 up front.</b> We film your games and get paid when families buy. Your league gets a share of every sale. The optional <b>$250 Fast Start Toolkit</b> adds a launch kit and training.', more: 'https://start.mygamefilmnow.com/leagues.html' },
    { id: 'start', cat: 'league', k: 'get started filmed sign up league team book call', q: 'Leagues & teams: how do we get started?',
      a: 'Take the demo, then book a call at the end of it. Or send us a note and we\'ll write back.', more: STORE + 'demo.html' },
    { id: 'scout', cat: 'scout', k: 'scout recruit college coach access message contact', q: 'Scouts: how does access work?',
      a: 'Verified scouts pay for Scout Access. They can watch public players\' film and search by position. Messages always go to a parent — never to the player.' },
    { id: 'broken', cat: 'fix', k: 'broken bug error not working wont doesnt work loading stuck', q: 'Something isn\'t working.',
      a: 'Refresh the page first. Still stuck? Open a request. We see the page you\'re on, so you don\'t have to explain.', ticket: 'broken' },
    { id: 'buffer', cat: 'fix', k: 'buffering slow lag choppy freezing black screen video wont play quality', q: 'The video is buffering or won\'t play.',
      a: 'Get on Wi-Fi or move closer to the router. Close other apps. Refresh. Slow internet? The video drops quality by itself so it keeps playing.', more: ACAD + '#fans-fix' },
    { id: 'sound', cat: 'fix', k: 'sound audio no volume mute muted hear', q: 'There\'s no sound.',
      a: 'Tap 🔇 on the player — videos start muted on phones. Also check your phone isn\'t on silent.' },
    { id: 'gotlink', cat: 'watch', k: 'someone sent me link shared text message opened what now', q: 'Someone sent me a link. Now what?',
      a: 'Tap it. It opens that game\'s page. Buy the game right there and it plays on the same page.' },
    { id: 'sharegame', cat: 'watch', k: 'share game link post facebook text send etiquette polite', q: 'What\'s the right way to share a game?',
      a: 'Send the link to the game page, never your sign-in. Cheer for every kid, on both teams. Leave out phone numbers, addresses and anything you wouldn\'t say in the stands.' },
    { id: 'justmine', cat: 'watch', k: 'only my kid player plays number filter just', q: 'Can I see only my player\'s plays?',
      a: 'Yes. Open the film and tap your player\'s number above the list. If their number isn\'t there, nobody has tagged them in that game yet.' },
    { id: 'filmtime', cat: 'coach', k: 'when film ready how long wait cut getting', q: 'How long until our film is ready?',
      a: 'Players see their plays within 24 hours and the full recording follows within 72. The line on each game shows how far along it is.' },
    { id: 'posting', cat: 'coach', k: 'post film check approve publish send families review', q: 'How do I check film and post it?',
      a: '<b>1.</b> Open the game that says it\'s your turn. <b>2.</b> Look at the plays marked for you. <b>3.</b> Press <b>Post it</b>. Families can watch right away.' },
    { id: 'fixfilm', cat: 'coach', k: 'play cut wrong missing early late trim fix film mistake', q: 'A play is cut wrong or missing. What do I do?',
      a: 'Open the game, tap the play, and move the start or the end a second at a time. Missing one, or not sure? Press <b>Ask for a fix</b> and tell us what you saw.' },
    { id: 'schedule', cat: 'coach', k: 'schedule paste whole season add games import list bulk', q: 'Can I add my whole schedule at once?',
      a: 'Yes. On the <b>Film</b> page press <b>Paste a schedule</b>, one game per line. It shows you what it read before anything is added.' },
    { id: 'crewsend', cat: 'coach', k: 'crew camera send film upload link youtube after game', q: 'Crew: how do I send in my film?',
      a: 'Paste the YouTube link on the game and press <b>Send it in</b>. The coach gets told it\'s on the way. You\'re done.' },
    { id: 'ytlink', cat: 'coach', k: 'youtube unlisted private public setting link wont work', q: 'Which YouTube setting should I use?',
      a: 'Unlisted. Only people with the link can see it, and we can still cut it. Private won\'t work.' },
    { id: 'crewcall', cat: 'coach', k: 'crew where when be there field address call time bring', q: 'Where do I go, and when?',
      a: 'Your next game is on this page with the time to be there, the field, a map and a packing list. Something look wrong? Open a request.' },
    { id: 'whodoes', cat: 'coach', k: 'who films uploads tags checks posts setup change responsible', q: 'Who films, checks and posts for a team?',
      a: 'You choose, team by team. The sentence at the top of <b>Team setup</b> says how it works right now, and it changes as you change the answers.' },
    { id: 'whofilms', cat: 'league', k: 'who films camera crew our own record yourself', q: 'Who films the games?',
      a: 'We can send a crew, or your team can film and send us the link. Either way we cut every play and build your pages.' },
    { id: 'obtime', cat: 'league', k: 'how long setup questions save come back finish later', q: 'How long does this take?',
      a: 'About five minutes. It saves on this phone or computer as you go, so you can stop and come back.' },
    { id: 'obsched', cat: 'league', k: 'no schedule yet leave blank later', q: 'I don\'t have my schedule yet.',
      a: 'Leave it blank and keep going. You can send it any time after.' },
    { id: 'studyq', cat: 'room', k: 'ask coach question play study button', q: 'How do I ask Coach about a play?',
      a: 'Open the play and tap <b>Study</b>. Type your question and it goes to Coach with the play attached.' },
    { id: 'demo', cat: 'fix', k: 'demo try trial test sandbox see how it works', q: 'Can I try it first?',
      a: 'Yes. The demo is a practice copy — tap anything, nothing is real. It takes about 5 minutes.', more: DEMO }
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
  /* a link to our own store stays on the copy of the store you're already on */
  function route(h) { if (where() === 'app' && ME && h.indexOf(STORE) === 0) return ME + h.slice(STORE.length); return window.GFNLinks && GFNLinks.route(h) || h; }
  function match(text) { var r = search(text, 3); return r.length && r[0]._s >= 3 ? r[0] : null; }
  function byId(id) { return FAQ.filter(function (f) { return f.id === id; })[0]; }

  /* the Help Center: search box + quick start by person + every question by topic.
     GFNHelp.center(el) — used by app/help.html and start/faq.html */
  /* hand-drawn style pictures for the Help Center / FAQ (wobbly lines via an SVG filter, marker-style font) */
  var SK_FONT = "'Comic Neue','Chalkboard SE','Marker Felt','Comic Sans MS','Segoe Print',cursive";
  function skBox(x, y, w, h, fill, rot) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="16" fill="' + fill + '" stroke="#111" stroke-width="3" filter="url(#skw)" transform="rotate(' + (rot || 0) + ' ' + (x + w / 2) + ' ' + (y + h / 2) + ')"/>'; }
  function skT(x, y, t, size, fill, weight) { return '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-family="' + SK_FONT + '" font-size="' + (size || 18) + '" font-weight="' + (weight || 700) + '" fill="' + (fill || '#111') + '">' + t + '</text>'; }
  function skA(x1, y1, x2, y2, dash) { var mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - 14;
    return '<path d="M' + x1 + ' ' + y1 + ' Q' + mx + ' ' + my + ' ' + x2 + ' ' + y2 + '" fill="none" stroke="#111" stroke-width="3.2" stroke-linecap="round"' + (dash ? ' stroke-dasharray="7 7"' : '') + ' marker-end="url(#ska)" filter="url(#skw)"/>'; }
  function skSvg(bg, inner, label) {
    return '<svg viewBox="0 0 640 280" role="img" aria-label="' + label + '" style="width:100%;height:auto;display:block"><defs>' +
      '<filter id="skw"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>' +
      '<marker id="ska" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#111"/></marker></defs>' +
      '<rect x="6" y="6" width="628" height="268" rx="22" fill="' + bg + '" stroke="#111" stroke-width="3" filter="url(#skw)"/>' + inner + '</svg>';
  }
  var SKETCH = {
    watch: { t: 'How watching works', s: function () { return skSvg('#fff4c2',
      skT(320, 46, 'Watching a game = 3 steps', 26, '#111', 800) +
      skBox(40, 80, 160, 130, '#ffd200', -2) + skT(120, 135, '🔎', 40) + skT(120, 178, 'Find your team', 18) +
      skBox(240, 80, 160, 130, '#7ee0ff', 1.5) + skT(320, 135, '💳', 40) + skT(320, 178, 'Pay once', 18) +
      skBox(440, 80, 160, 130, '#9cf2b4', -1.5) + skT(520, 132, '📱💻📺', 30) + skT(520, 178, 'Watch on 3 screens', 17) +
      skA(203, 145, 236, 145) + skA(403, 145, 436, 145) +
      skT(320, 250, 'One live game at a time · saved in My Games', 17, '#333', 700), 'Find your team, pay once, watch on 3 screens'); } },
    safe: { t: 'How we keep kids safe', s: function () { return skSvg('#e6f4ff',
      skT(320, 44, 'Everything goes through the parent', 24, '#111', 800) +
      skBox(30, 70, 150, 50, '#fff', -1) + skT(105, 102, '📋 Coach', 18) +
      skBox(30, 135, 150, 50, '#fff', 1) + skT(105, 167, '🔭 Scout', 18) +
      skBox(30, 200, 150, 50, '#fff', -1.5) + skT(105, 232, '📣 Fans', 18) +
      skBox(250, 110, 150, 100, '#ffd200', 1.5) + skT(325, 152, '👪', 36) + skT(325, 192, 'Parent', 20, '#111', 800) +
      skBox(480, 120, 130, 80, '#9cf2b4', -2) + skT(545, 155, '🏈', 30) + skT(545, 188, 'Player', 18) +
      skA(184, 95, 246, 140) + skA(184, 160, 246, 160) + skA(184, 225, 246, 180) + skA(404, 160, 476, 160, true) +
      skT(440, 140, 'parent OKs', 14, '#333') +
      '<path d="M190 255 Q340 275 480 215" fill="none" stroke="#e11" stroke-width="3" stroke-dasharray="6 6" filter="url(#skw)"/>' + skT(400, 262, '✖ no direct messages to kids', 15, '#c00', 800), 'Coaches, scouts and fans all go through the parent'); } },
    money: { t: 'Where your money goes', s: function () { return skSvg('#ffe3ef',
      skT(320, 44, 'Every pass helps the team', 26, '#111', 800) +
      skBox(40, 90, 170, 120, '#ffd200', -2) + skT(125, 140, '🎟️', 40) + skT(125, 182, 'You buy a pass', 18) +
      skBox(300, 70, 300, 70, '#9cf2b4', 1) + skT(450, 113, '🏈 Your team & league get a share', 18) +
      skBox(300, 160, 300, 70, '#7ee0ff', -1) + skT(450, 203, '🎥 Pays the film crew & cameras', 18) +
      skA(214, 135, 296, 105) + skA(214, 165, 296, 195) +
      skT(320, 258, 'The more the team sells, the bigger its share', 17, '#333'), 'Each pass sends a share to the team and league'); } },
    season: { t: 'When the season ends', s: function () { return skSvg('#eef0ff',
      skT(320, 44, 'Your film after the season', 26, '#111', 800) +
      '<path d="M50 150 L600 150" stroke="#111" stroke-width="4" filter="url(#skw)"/>' +
      skBox(30, 80, 140, 50, '#9cf2b4', -1) + skT(100, 112, '🏈 Season', 18) +
      skBox(190, 80, 150, 50, '#ffd200', 1) + skT(265, 112, '🔒 Team app closes', 16) +
      skBox(360, 80, 120, 50, '#7ee0ff', -1) + skT(420, 112, '⬇️ +1 month', 17) +
      skBox(495, 80, 120, 50, '#ffc2d8', 1.5) + skT(555, 112, '1 download/yr', 16) +
      skT(265, 190, 'Players: download your film', 16, '#333') + skT(555, 190, 'after that', 16, '#333') +
      skBox(130, 210, 380, 46, '#fff', -0.5) + skT(320, 240, '👪 Parents can still watch what they bought — always', 16, '#111', 800), 'Team app closes at season end, one month to download, then one download a year'); } }
  };
  function sketch(id) { var k = SKETCH[id]; return k ? '<figure class="hc-sk"><div>' + k.s() + '</div><figcaption>' + k.t + '</figcaption></figure>' : ''; }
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
        '.hc-sks{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:1rem;margin:0 0 .4rem}.hc-sk{margin:0}.hc-sk>div{transform:rotate(-.6deg);filter:drop-shadow(4px 5px 0 rgba(0,0,0,.35))}.hc-sk:nth-child(2n)>div{transform:rotate(.7deg)}.hc-sk figcaption{font-size:.8rem;opacity:.7;margin-top:.45rem;text-align:center;font-weight:700}' +
        '.hc-q .hc-sk{max-width:520px;margin:.8rem 0 .3rem}' +
        '.hc-none{padding:1rem;border:1px dashed rgba(255,255,255,.2);border-radius:12px;opacity:.85}.hc-none button{all:unset;cursor:pointer;color:#ffd200;font-weight:800}';
      document.head.appendChild(st); }
    var role = opts.role || 'fan', cat = 'all', q = '';
    var R = Object.keys(GUIDES);
    el.innerHTML = '<div class="hc-s"><span>🔎</span><input type="search" placeholder="Search — e.g. watch on TV, refund, highlight tape…" aria-label="Search help" data-q></div>' +
      '<div data-guide></div><div data-pics></div><div class="hc-h">Questions &amp; answers</div><div class="hc-cats" data-cats></div><div class="hc-q" data-list></div>';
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
      el.querySelector('[data-list]').innerHTML = items.length ? items.map(function (f, n) { return '<details' + (q && n === 0 ? ' open' : '') + '><summary>' + hi(esc(f.q)) + '</summary><div>' + hi(f.a) + (f.pic ? sketch(f.pic) : '') + (f.more ? ' <a href="' + esc(route(f.more)) + '">Show me how →</a>' : '') + '</div></details>'; }).join('')
        : '<div class="hc-none">No answer for that yet. <button data-ask>Ask our helper or a person →</button></div>';
      var a = el.querySelector('[data-ask]'); if (a) a.onclick = function () { if (window.GFNHelp && GFNHelp.ask) GFNHelp.ask(q); };
    }
    var qi = el.querySelector('[data-q]'), tm;
    qi.oninput = function () { clearTimeout(tm); tm = setTimeout(function () { q = qi.value.trim(); guide(); list(); }, 120); };
    var start = new URLSearchParams(location.search).get('q'); if (start) { qi.value = start; q = start; }
    function pics() { el.querySelector('[data-pics]').innerHTML = q ? '' : '<div class="hc-h">How it works — in pictures</div><div class="hc-sks">' + ['watch', 'safe', 'money', 'season'].map(sketch).join('') + '</div>'; }
    var _g = guide; guide = function () { _g(); pics(); };
    guide(); list();
  }
  /* ============================================================
     The bubble. Tap it (or press ?) and it opens on the page you're on:
       1. walk me through this page   2. what people ask on this page
       3. open a request              4. type any question
     Last line: want your team on GameFilmNow? → contact.html (a form).
     Inside the player app there is no store talk, and a kid's request
     always goes through a parent's email.
     ============================================================ */
  var ME = (document.currentScript && document.currentScript.src || '').replace(/assets\/help\.js.*$/, '');
  function where() { return window.GFNSite || 'app'; }
  function kidMode() { return document.documentElement.classList.contains('fr-shell') && localStorage.getItem('gfn_fr_mode') !== 'parent' && localStorage.getItem('gfn_fr_mode') !== 'coach' && !(window.GFNAcct && (GFNAcct.user() || {}).role === 'coach'); }

  /* page → what to call it, and the questions people have there (ids from FAQ) */
  var PAGES = {
    app: {
      index: ['Find a game', ['gotlink', 'buy', 'which', 'sharegame']], game: ['This game', ['which', 'tv', 'rec', 'sharegame']], account: ['Your account', ['where', 'rec', 'devices', 'signin']],
      team: ['The team page', ['which', 'rec', 'sharegame']], player: ['Player page', ['profile', 'safe', 'sharegame']], tournament: ['Tournament', ['which', 'buy', 'live']], watch: ['Film', ['justmine', 'pbp', 'tv', 'rec']],
      coach: ['Coach tools', ['schedule', 'addgame', 'look', 'invite']], crm: ['Fans and emails', ['emails', 'crm', 'promo']], film: ['Film', ['posting', 'fixfilm', 'filmtime', 'schedule']], crew: ['Your games', ['crewsend', 'ytlink', 'crewcall']],
      'team-setup': ['Team setup', ['whodoes', 'schedule', 'season']], onboard: ['Set up your team', ['obtime', 'obsched', 'cost']], league: ['League dashboard', ['share$', 'promo', 'cost']], scout: ['Scout desk', ['scout', 'safe']],
      demo: ['The demo', ['demo', 'cost', 'start']], contact: ['Contact us', ['cost', 'start', 'whofilms']], academy: ['How-to guides', ['roomuse', 'top20', 'booth']], help: ['Help', ['signin', 'refund', 'tv']] },
    team: {
      index: ['Home', ['roomuse', 'hw', 'install']], 'film-room': ['Film', ['tag', 'studyq', 'hw']], plays: ['Your plays', ['tag', 'reel']], highlights: ['Your reel', ['reel', 'music']], fundraiser: ['Fundraiser', ['top20', 'fundsay', 'share$']],
      board: ['Team board', ['manners', 'studyq']], profile: ['Your profile', ['profile', 'reel']], parent: ['Parent home', ['parent', 'safe', 'consent', 'profile']], coach: ['Film Booth', ['booth', 'invite', 'fixfilm']], playbook: ['Team playbook', ['top20', 'booth', 'promo']] },
    start: {
      index: ['GameFilmNow', ['cost', 'whofilms', 'buy', 'safe']], leagues: ['For leagues', ['cost', 'share$', 'start']], services: ['Services', ['cost', 'whofilms', 'start']], book: ['Book a call', ['start', 'cost']], 'request-film': ['Contact us', ['cost', 'whofilms']] }
  };
  function page() {
    var n = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') || 'index', s = where(), p = (PAGES[s] || {})[n];
    var name = p ? p[0] : (document.title.split(/ [—·] /)[0] || 'This page'), ids = (p ? p[1] : ['buy', 'tv', 'signin']).slice(), kid = kidMode();
    var L = ids.map(byId).filter(function (f) { return f && (!kid || ['room', 'watch', 'parent', 'fund'].indexOf(f.cat) >= 0 && f.id !== 'share$'); });
    return { name: name, faq: L };
  }

  /* why someone opens a request: [id, button, what we ask, kind on the Staff Desk] */
  var WHY = [['refund', 'Refund', 'Which game, and what happened?', 'buy'], ['wrong', 'Wrong game', 'Which game did you buy, and which one did you want?', 'buy'],
    ['broken', 'Something\'s not working', 'What were you trying to do, and what happened?', 'help'], ['signin', 'Can\'t sign in', 'What do you see when you try?', 'help'], ['other', 'Something else', 'How can we help?', 'help']];
  var KIDWHY = ['broken', 'signin', 'other'];

  var root, body, foot, talkBox, log = [];
  var ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#ffd200"/><path d="M9.6 8.6c.2-1.3 1.2-2 2.5-2 1.4 0 2.4.8 2.4 2 0 1.7-2.2 1.8-2.2 3.3" fill="none" stroke="#0a0a0c" stroke-width="1.7" stroke-linecap="round"/><circle cx="12.3" cy="14.2" r="1.05" fill="#0a0a0c"/></svg>';
  function css() {
    var s = document.createElement('style'), F = 'Inter,system-ui,-apple-system,sans-serif';
    s.textContent = '.gh-fab{all:unset;box-sizing:border-box;position:fixed;right:16px;bottom:16px;z-index:297;cursor:pointer;display:flex;align-items:center;gap:.5rem;padding:.6rem 1rem .6rem .8rem;border-radius:999px;background:#141418;color:#fff;border:1px solid #3a3b45;font:800 .88rem/1 ' + F + ';box-shadow:0 8px 22px rgba(0,0,0,.45)}.gh-fab:hover,.gh-fab:focus-visible{border-color:#ffd200}' +
      '@media(max-width:760px){.gh-fab{width:50px;height:50px;padding:0;justify-content:center;right:12px;bottom:12px}.gh-fab span{display:none}}html.fr-shell .gh-fab{bottom:calc(86px + env(safe-area-inset-bottom))}@media(min-width:940px){html.fr-shell .gh-fab{bottom:18px}}' +
      '.gh-root,.gh-root *{box-sizing:border-box}.gh-root{position:fixed;right:16px;bottom:78px;z-index:9992;width:min(384px,calc(100vw - 24px));max-height:min(640px,calc(100dvh - 100px));display:none;flex-direction:column;background:#141418;color:#fff;border:1px solid #2a2b33;border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.65);font:400 15px/1.5 ' + F + ';overflow:hidden;text-align:left}' +
      'html.fr-shell .gh-root{bottom:calc(144px + env(safe-area-inset-bottom));max-height:min(620px,calc(100dvh - 170px))}@media(min-width:940px){html.fr-shell .gh-root{bottom:76px;max-height:min(640px,calc(100dvh - 100px))}}@media(max-width:760px){.gh-root{right:12px;bottom:70px}}' +
      'html.gfn-demo .gh-fab,html.gfn-demo .gh-root{right:auto;left:16px}@media(min-width:940px){html.fr-shell.gfn-demo .gh-fab,html.fr-shell.gfn-demo .gh-root{left:104px}}@media(max-width:760px){html.gfn-demo .gh-fab,html.gfn-demo .gh-root{left:12px}}html:has(.fr-sheet.open,.nav-links.open) .gh-fab,html:has(.fr-sheet.open,.nav-links.open) .gd-fab{visibility:hidden}' +
      '.gh-root.open{display:flex}:where(.gh-root) button{font:inherit}.gh-h{display:flex;align-items:center;gap:.6rem;padding:.85rem 1rem .8rem}.gh-h div{flex:1;min-width:0}.gh-h b{display:block;font:400 1.35rem/1.1 Anton,"Arial Narrow",Impact,sans-serif;text-transform:uppercase;letter-spacing:.02em}.gh-h small{display:block;color:#a3a9b5;font-size:.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.gh-h button{all:unset;cursor:pointer;width:36px;height:36px;border-radius:9px;display:grid;place-items:center;color:#a3a9b5;font-size:1.1rem;flex:none}.gh-h button:hover,.gh-h button:focus-visible{background:#22232b;color:#fff}' +
      '.gh-b{flex:1;min-height:0;overflow-y:auto;padding:0 1rem .9rem;overscroll-behavior:contain}' +
      '.gh-two{display:flex;gap:.5rem;margin:.5rem 0 .2rem}.gh-two button{all:unset;box-sizing:border-box;cursor:pointer;flex:1;padding:.65rem .8rem;border:1px solid #3a3b45;border-radius:12px;font-weight:700;line-height:1.35}.gh-two small{display:block;font-weight:400;font-size:.8rem;color:#a3a9b5}.gh-two button:hover,.gh-two button:focus-visible{border-color:#ffd200}' +
      '.gh-walk{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:.75rem;width:100%;padding:.85rem 1rem;border-radius:12px;background:#ffd200;color:#0a0a0c;font-weight:800;margin-bottom:.4rem}.gh-walk span{flex:1}.gh-walk small{display:block;font-weight:600;font-size:.8rem;opacity:.75}.gh-walk:hover{background:#ffdf4d}.gh-walk:focus-visible{outline:3px solid #fff}' +
      '.gh-t{margin:1rem 0 .1rem;font-size:.82rem;font-weight:700;color:#a3a9b5}.gh-l{border-top:1px solid #2a2b33}.gh-l button{all:unset;cursor:pointer;display:flex;gap:.7rem;align-items:center;width:100%;padding:.72rem .1rem;border-bottom:1px solid #2a2b33;font-weight:600;font-size:.95rem;line-height:1.35}.gh-l button:after{content:"›";margin-left:auto;color:#ffd200;font-size:1.25rem;line-height:1}.gh-l button:hover,.gh-l button:focus-visible{color:#ffd200}.gh-l small{display:block;font-weight:400;color:#a3a9b5;font-size:.82rem}' +
      '.gh-m{max-width:92%;padding:.6rem .8rem;border-radius:13px;font-size:.93rem;margin-bottom:.55rem;width:fit-content}.gh-m.bot{background:#22232b;border-top-left-radius:4px}.gh-m.me{margin-left:auto;background:#ffd200;color:#0a0a0c;font-weight:600;border-top-right-radius:4px}.gh-m a{color:#ffd200;font-weight:700}' +
      '.gh-c{display:flex;flex-wrap:wrap;gap:.4rem;margin:.1rem 0 .8rem}.gh-c button,.gh-why button{all:unset;cursor:pointer;font-size:.86rem;font-weight:700;padding:.5rem .8rem;border-radius:9px;border:1px solid #3a3b45}.gh-c button:hover,.gh-c button:focus-visible,.gh-why button:hover,.gh-why button:focus-visible{border-color:#ffd200;color:#ffd200}' +
      '.gh-why{display:flex;flex-wrap:wrap;gap:.4rem;margin:.2rem 0 1rem}.gh-why button[aria-pressed=true]{background:#ffd200;color:#0a0a0c;border-color:#ffd200}' +
      '.gh-in{display:flex;gap:.45rem;padding:.7rem 1rem;border-top:1px solid #2a2b33}.gh-in input,.gh-form input,.gh-form textarea{width:100%;min-width:0;background:#0a0a0c;border:1px solid #3a3b45;color:#fff;border-radius:10px;padding:.65rem .8rem;font:inherit;font-size:16px}.gh-in input:focus,.gh-form input:focus,.gh-form textarea:focus{outline:2px solid #ffd200;outline-offset:-1px}.gh-go{all:unset;box-sizing:border-box;cursor:pointer;background:#ffd200;color:#0a0a0c;font-weight:800;padding:.6rem 1rem;border-radius:10px;text-align:center}.gh-go:hover{background:#ffdf4d}.gh-go:focus-visible{outline:3px solid #fff}.gh-go[disabled]{opacity:.6}' +
      '.gh-form{display:grid;gap:.75rem}.gh-form label{display:grid;gap:.3rem;font-weight:700;font-size:.88rem}.gh-form textarea{min-height:92px;resize:vertical}.gh-form small{color:#a3a9b5;font-size:.8rem;font-weight:400}.gh-err{color:#ff8080;font-size:.88rem;min-height:0}.gh-err:empty{display:none}' +
      '.gh-join{padding:.65rem 1rem .8rem;border-top:1px solid #2a2b33;font-size:.86rem;color:#a3a9b5}.gh-join a{color:#ffd200;font-weight:700}.gh-vids{display:grid;gap:.5rem}.gh-vids button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:.75rem;width:100%;padding:.45rem;border:1px solid #3a3b45;border-radius:12px}.gh-vids button:hover,.gh-vids button:focus-visible{border-color:#ffd200}.gh-vids img{flex:none;width:104px;aspect-ratio:16/9;object-fit:cover;border-radius:8px;background:#000}.gh-vids b{display:block;line-height:1.25}.gh-vids small{display:block;color:#a3a9b5;font-size:.8rem;line-height:1.35;margin-top:.1rem}.gh-more{margin:.6rem 0 .2rem;font-size:.9rem}.gh-more a{color:#ffd200;font-weight:700}.gh-v{width:100%;aspect-ratio:16/9;background:#000;border-radius:12px;display:block;margin-bottom:.8rem}.gh-ol{margin:0;padding-left:1.2rem;display:grid;gap:.45rem;font-size:.93rem}';
    document.head.appendChild(s);
  }

  function head(t, sub, back) {
    var h = root.querySelector('.gh-h'); h.innerHTML = (back ? '<button data-back aria-label="Back">←</button>' : '') + '<div><b>' + t + '</b><small>' + esc(sub || '') + '</small></div><button data-x aria-label="Close help">✕</button>';
    h.querySelector('[data-x]').onclick = close; if (back) h.querySelector('[data-back]').onclick = home;
  }
  function join(on) { foot.style.display = on && !document.documentElement.classList.contains('fr-shell') && !/\/contact(\.html)?$/.test(location.pathname) ? '' : 'none'; }
  function asking(on) { root.querySelector('.gh-in').style.display = on ? '' : 'none'; }

  /* ---------- the first screen ---------- */
  function home() {
    var p = page(), n = window.GFNTips ? GFNTips.count() : 0, kid = kidMode(), room = document.documentElement.classList.contains('fr-shell');
    head('Need a hand?', 'You\'re on: ' + p.name); join(true); asking(true);
    body.innerHTML = (n ? '<button class="gh-walk" data-walk><span>Walk me through this page<small>' + n + ' quick ' + (n === 1 ? 'stop' : 'stops') + '</small></span>→</button>' : '') +
      '<div class="gh-two">' + '<button data-basics>How-to videos<small>Short, with a voice</small></button>' + '<button data-ticket>Open a request<small>' + (kid ? 'Get a person' : 'Refund, wrong game, a problem') + '</small></button></div>' +
      (p.faq.length ? '<p class="gh-t">People ask here</p><div class="gh-l">' + p.faq.map(function (f) { return '<button data-q="' + f.id + '">' + esc(f.q) + '</button>'; }).join('') + '</div>' : '');
    var w = body.querySelector('[data-walk]'); if (w) w.onclick = function () { close(); GFNTips.replay(); };
    var b = body.querySelector('[data-basics]'); if (b) b.onclick = basics;
    body.querySelector('[data-ticket]').onclick = function () { ticket(); };
    body.querySelectorAll('[data-q]').forEach(function (x) { x.onclick = function () { var f = byId(x.dataset.q); ask(f.q, f); }; }); body.scrollTop = 0;
  }

  /* ---------- how-to videos: the ones for this person, then the five lines everyone should know ---------- */
  function basics() {
    var W = window.GFNWalk, room = document.documentElement.classList.contains('fr-shell');
    head('How-to videos', 'A voice walks you through it', true); join(true); asking(true);
    if (!W) { body.innerHTML = '<video class="gh-v" controls playsinline preload="metadata" poster="' + esc(route(STORE + 'assets/walk/basics.jpg')) + '" src="' + esc(route(STORE + 'assets/walk/basics.mp4')) + '"></video>'; }
    else {
      var ids = W.mine().filter(function (id) { return W.all().indexOf(id) >= 0; }); if (room) ids = ids.filter(function (id) { return id !== 'basics'; }).concat(['basics']);
      body.innerHTML = '<div class="gh-vids">' + ids.map(function (id) { var v = W.get(id); return '<button type="button" data-walk="' + id + '"><img alt="" loading="lazy" src="' + esc(W.poster(id, true)) + '"><span><b>' + esc(v.t) + '</b><small>' + esc(v.len) + ' · ' + esc(v.d) + '</small></span></button>'; }).join('') + '</div>' +
        '<p class="gh-more"><a href="' + esc(route(STORE + 'academy.html#watch')) + '">See every video →</a></p>';
    }
    body.innerHTML += '<p class="gh-t">The short version</p><ol class="gh-ol"><li>Search for your team, or tap the link someone sent you.</li><li>The game has its own page. Buy it there and it plays right there.</li><li>Everything you buy stays in <b>My games</b>.</li><li>Sharing? Send the link, never your sign-in. Cheer for every kid.</li><li>Stuck on any page? Tap this bubble.</li></ol>';
    body.scrollTop = 0;
  }

  /* ---------- questions and answers ---------- */
  function talk() { head('Need a hand?', 'You\'re on: ' + page().name, true); join(true); asking(true); if (talkBox.parentNode !== body) { body.innerHTML = ''; body.appendChild(talkBox); } }
  function say(who, html) {
    var d = document.createElement('div'); d.className = 'gh-m ' + who; d.innerHTML = html; talkBox.appendChild(d);
    log.push({ by: who === 'me' ? 'them' : 'helper', text: d.textContent }); body.scrollTop = body.scrollHeight; return d;
  }
  function picks(L) { // [[label, fn], …] — gone once one is tapped
    var d = document.createElement('div'); d.className = 'gh-c';
    L.forEach(function (x) { var b = document.createElement('button'); b.type = 'button'; b.textContent = x[0]; b.onclick = function () { d.remove(); x[1](); }; d.appendChild(b); });
    talkBox.appendChild(d); body.scrollTop = body.scrollHeight;
  }
  function answer(f) {
    say('bot', f.a + (f.more ? ' <a href="' + esc(route(f.more)) + '">Show me how</a>' : ''));
    picks([f.ticket ? ['Open a request', function () { ticket(f.ticket); }] : ['That helped', function () { say('bot', 'Good. I\'m here if anything else comes up.'); }],
      ['Ask something else', home]].concat(f.ticket ? [] : [['I need a person', function () { ticket('other'); }]]));
  }
  function ask(text, f) {
    talk(); talkBox.querySelectorAll('.gh-c').forEach(function (x) { x.remove(); }); say('me', esc(text)); f = f || match(text);
    if (f) return answer(f);
    var maybe = search(text, 3);
    if (maybe.length) { say('bot', 'Is it one of these?'); picks(maybe.map(function (m) { return [m.q, function () { answer(m); }]; }).concat([['None of these', function () { ticket('other', text); }]])); }
    else { say('bot', 'I don\'t have an answer for that one. Send it to us and a person will write back.'); picks([['Open a request', function () { ticket('other', text); }], ['Ask something else', home]]); }
  }

  /* ---------- open a request ---------- */
  function ticket(why, msg, email) {
    var kid = kidMode(), acct = window.GFNAcct && GFNAcct.user(), list = WHY.filter(function (w) { return !kid || KIDWHY.indexOf(w[0]) >= 0; });
    head('Open a request', 'A person reads every one', true); join(false); asking(false);
    body.innerHTML = '<div class="gh-why" role="group" aria-label="What\'s it about?">' + list.map(function (w) { return '<button type="button" data-w="' + w[0] + '" aria-pressed="' + (w[0] === why) + '">' + esc(w[1]) + '</button>'; }).join('') + '</div><div data-f></div>';
    body.querySelectorAll('[data-w]').forEach(function (b) { b.onclick = function () { var m = body.querySelector('textarea'); ticket(b.dataset.w, m && m.value || msg, email); }; });
    var w = list.filter(function (x) { return x[0] === why; })[0]; body.scrollTop = 0; if (!w) return;
    var f = document.createElement('form'); f.className = 'gh-form'; f.noValidate = true;
    f.innerHTML = '<label>' + esc(w[2]) + '<textarea name="message">' + esc(msg || '') + '</textarea></label>' +
      '<label>' + (kid ? 'Your first name' : 'Your name') + '<input name="name" autocomplete="' + (kid ? 'off' : 'name') + '" value="' + esc(acct && !kid ? acct.name : '') + '"></label>' +
      '<label>' + (kid ? 'Your parent\'s email' : 'Email') + '<input name="email" type="email" inputmode="email" autocomplete="' + (kid ? 'off' : 'email') + '" value="' + esc(email || (acct && !kid ? acct.email : '')) + '">' + (kid ? '<small>We write back to your parent, never to you.</small>' : '') + '</label>' +
      '<input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true"><div class="gh-err" role="alert"></div><button class="gh-go">Send it</button><small>We also get the page you\'re on, so you don\'t have to explain where.</small>';
    body.querySelector('[data-f]').appendChild(f); if (!msg) f.message.focus({ preventScroll: true });
    f.onsubmit = function (e) {
      e.preventDefault(); var er = f.querySelector('.gh-err'), btn = f.querySelector('.gh-go'), o = {}; new FormData(f).forEach(function (v, k) { o[k] = String(v).trim(); });
      if (o.message.length < 3) { er.textContent = 'Tell us what happened first.'; f.message.focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(o.email)) { er.textContent = kid ? 'Add your parent\'s email so we can answer.' : 'Add your email so we can answer.'; f.email.focus(); return; }
      o.page = new URLSearchParams(location.search).get('page') || location.href.split('#')[0]; o.kind = w[3]; o.topic = w[1]; o.transcript = log;
      o.who = kid ? 'player (parent email)' : acct ? GFNAcct.roleLabel(acct) : 'visitor';
      er.textContent = ''; btn.disabled = true; btn.textContent = 'Sending…';
      GFNApi.call('/cases', { body: o }).then(function (r) {
        head('Got it', 'Request ' + r.id, true); join(true); asking(true);
        body.innerHTML = '<p style="margin:.2rem 0 .8rem">Your request number is <b>' + esc(r.id) + '</b>. We\'ll write back to <b>' + esc(o.email) + '</b>.</p><div class="gh-c"><button type="button" data-ok>Back to the page</button></div>'; body.querySelector('[data-ok]').onclick = close;
      }, function (x) { btn.disabled = false; btn.textContent = 'Send it'; er.textContent = x.message; });
    };
  }

  function open(then) { if (window.GFNTips) GFNTips.close(); root.classList.add('open'); if (typeof then === 'function') then(); else home(); }
  function close() { root.classList.remove('open'); var v = body.querySelector('video'); if (v) v.pause(); document.querySelector('.gh-fab').focus({ preventScroll: true }); }
  function build() {
    if (document.querySelector('.gh-fab') || /\/staff(\.html)?$|\/cutter\//.test(location.pathname)) return;
    if (!window.GFNApi) { setTimeout(build, 200); return; }
    css();
    var fab = document.createElement('button'); fab.type = 'button'; fab.className = 'gh-fab'; fab.innerHTML = ICON + '<span>Help</span>'; fab.setAttribute('aria-label', 'Help with this page'); fab.title = 'Help (press ?)';
    root = document.createElement('div'); root.className = 'gh-root'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Help');
    root.innerHTML = '<div class="gh-h"></div><div class="gh-b"></div><form class="gh-in"><input placeholder="Ask a question" aria-label="Ask a question" autocomplete="off"><button class="gh-go">Ask</button></form><div class="gh-join">Want your team on GameFilmNow? <a href="' + esc(route(STORE + 'contact.html')) + '">Contact us for more info</a></div>';
    body = root.querySelector('.gh-b'); foot = root.querySelector('.gh-join'); talkBox = document.createElement('div');
    document.body.appendChild(fab); document.body.appendChild(root);
    fab.onclick = function () { if (root.classList.contains('open')) close(); else open(); };
    root.querySelector('.gh-in').onsubmit = function (e) { e.preventDefault(); var i = this.querySelector('input'), v = i.value.trim(); if (!v) return i.focus(); i.value = ''; ask(v); };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && root.classList.contains('open')) return close();
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !e.target.isContentEditable) { e.preventDefault(); if (root.classList.contains('open')) close(); else open(); }
    });
    Object.assign(window.GFNHelp, { open: open, close: close, basics: function () { open(basics); }, ticket: function (why, msg, email) { open(function () { ticket(why, msg, email); }); },
      human: function (msg, email) { open(function () { ticket(/password|sign in/i.test(msg || '') ? 'signin' : 'other', msg, email); }); }, ask: function (q) { open(function () { ask(q); }); } });
    if (/[?&]help=1/.test(location.search)) open(); else if (/[?&]welcome=1/.test(location.search)) open(basics);
  }
  window.GFNHelp = { open: function () {}, faq: FAQ, cats: CATS, guides: GUIDES, search: search, center: center };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
