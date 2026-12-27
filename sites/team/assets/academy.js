/* ============================================================
   GameFilmNow Academy — the free guides (same file in app/ and team/)

   Every guide = a few numbered steps + a quick check → a certificate with the
   person's name. app/academy.html shows one step at a time: "Step 2 of 6",
   a bar across the top, Back and Next.

   A step:
     id, t   its short name and its title
     h       a few lines of plain HTML. Keep it short.
             <div data-kb="tape reel"></div> drops in those answers from the
             knowledge base in help.js, so an answer is never written twice.
             (data-kid = the wording for players.)
             <div data-quick-guide></div> drops in the quick guide (quickguide.js).
     one     the one thing to do on this step
     go      ['Button words', link]: a button that takes them there
     skip    1 = not for everyone: the step gets "Skip this step"

   To add a guide: copy one of the objects below, give it a new id, write the
   steps and the quick check, and set soon: false.
   What's done, skipped and passed is kept on this phone or computer (localStorage gfn_academy).
   ============================================================ */
window.GFNAcademy = (function () {
  var A = 'https://app.mygamefilmnow.com/', T = 'https://team.mygamefilmnow.com/';
  var TRACKS = [
    { id: 'everyone', label: 'Start here', icon: '🚀', blurb: 'How GameFilmNow works, for everyone.' },
    { id: 'players', label: 'Players', icon: '🏈', blurb: 'Your Film Room, your Top 20 and the fundraiser.' },
    { id: 'parents', label: 'Parents', icon: '👪', blurb: 'Your parent account, and how to stay in the loop.' },
    { id: 'fans', label: 'Fans and family', icon: '📺', blurb: 'Buy once and watch anywhere, even on your TV.' },
    { id: 'coaches', label: 'Coaches', icon: '📋', blurb: 'Film study, your games and your fans.' },
    { id: 'leagues', label: 'League directors', icon: '🏟️', blurb: 'Start at sign-ups and earn on every sale.' }
  ];

  var C = [
  /* ------------------------------------------------------------------ */
  /* the first guide for everyone: short, plain words, and it ends with a certificate */
  { id: 'etiquette', track: 'everyone', icon: '🤝', title: 'Good Sport: house rules', mins: 5, level: 'Free · Everyone · Take this first',
    sub: 'How we cheer, chat and share. Five short steps and a certificate.',
    lessons: [
      { id: 'kids', t: 'These are kids', one: 'Cheer for every kid, on both teams.', h:
        '<p class="ac-big">Every player on the screen is somebody\'s child.</p>' +
        '<ul class="ac-big"><li>Never call out a kid for a mistake.</li><li>If you wouldn\'t say it to their parent, don\'t type it.</li></ul>' },
      { id: 'chat', t: 'Live chat', one: 'See something mean? Tap <b>Report</b>. Don\'t argue back.', h:
        '<div data-kb="chat"></div><ul class="ac-big"><li>No links. No phone numbers.</li><li>No names of kids who aren\'t on the field.</li></ul>' },
      { id: 'share', t: 'Sharing film', one: 'Send the game link, not a screen recording.', h:
        '<div data-kb="sharegame"></div><ul class="ac-big"><li>Ask before you share someone else\'s child.</li></ul>' },
      { id: 'coach', t: 'Coaches, refs and other parents', one: 'Keep the chat for cheering.', h:
        '<ul class="ac-big"><li>Let the coach coach.</li><li>Refs are often teenagers. No yelling at refs, online or at the field.</li><li>A worry about your child? Talk to the coach in private.</li></ul>' },
      { id: 'help', t: 'Getting help', one: 'Tap the help bubble once, so you know where it is.', h:
        '<div data-kb="helpperson"></div><p class="ac-big">Worried about a child\'s safety? Tell us right away. We act the same day.</p>' }
    ],
    quiz: [
      { q: 'You see a mean message about a player. What do you do?', a: ['Tap Report', 'Reply and argue', 'Copy it and share it'], c: 0 },
      { q: 'What happens after 4 warnings?', a: ['Nothing', 'Your chat is paused', 'You win a prize'], c: 1 },
      { q: 'What is the best way to share a game?', a: ['Record the screen', 'Send the game link', 'Post where the kids go to school'], c: 1 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'start', track: 'everyone', icon: '🚀', title: 'Getting started', mins: 6, level: 'Free · Everyone',
    sub: 'What it is, your first steps, and how to get help.',
    lessons: [
      { id: 'what', t: 'What GameFilmNow does', one: 'Find the part that\'s for you.', h:
        '<p>We film youth games. That turns into three things:</p>' +
        '<ul class="ac-big"><li><b>Games to watch.</b> Live, or the full recording.</li><li><b>The Film Room.</b> Where players study their own plays.</li><li><b>A fundraiser.</b> Every sale sends money back to the team.</li></ul>' },
      { id: 'first', t: 'Your first steps', one: 'Do the first step on your list.', h:
        '<p>This is your quick guide. It\'s in your account too.</p><div data-quick-guide></div>' },
      { id: 'buy', t: 'Buy and watch a game', skip: 1, one: 'Open a game and look at what it costs.', go: ['Find a game', A + 'index.html'], h:
        '<div data-kb="buy which"></div>' },
      { id: 'one', t: 'One account, your screens', one: 'Sign in on the screen you\'ll watch on.', h:
        '<div data-kb="acct devices"></div>' },
      { id: 'install', t: 'Put it on your home screen', skip: 1, one: 'Add GameFilmNow to your home screen.', h:
        '<div data-kb="install"></div>' },
      { id: 'help', t: 'Getting help', one: 'Tap the help bubble on any page.', h:
        '<div data-kb="helpperson helpfast"></div>' }
    ],
    quiz: [
      { q: 'How many accounts do you need for the store and the Film Room?', a: ['One', 'Two', 'One for each device'], c: 0 },
      { q: 'What does a Team Pass cover?', a: ['One game', 'Every game that team plays this season', 'Every team in the league'], c: 1 },
      { q: 'You open a request from the help bubble. What do we get with it?', a: ['Your password', 'The page you\'re on', 'Where you live'], c: 1 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'player', track: 'players', icon: '🏈', title: 'Player quick start', mins: 8, level: 'Free with your Player Pass',
    sub: 'Your Film Room, film study, homework and your Top 20.',
    lessons: [
      { id: 'room', t: 'Your Film Room', one: 'Open Home and look at <b>Up next</b>.', go: ['Go to Home', T + 'index.html'], h:
        '<ul class="ac-big"><li><b>Home.</b> What\'s due and what\'s new.</li><li><b>Film.</b> Every game, every play.</li><li><b>My Plays.</b> Every play you\'re in.</li><li><b>Top 20.</b> Your 20 best plays.</li><li><b>Board.</b> Your team\'s talk.</li></ul>' },
      { id: 'study', t: 'Watch film like a pro', one: 'Pick one thing to fix. Just one.', h:
        '<p>Watch each play three times:</p><ol class="ac-big"><li>Once for the ball.</li><li>Once for you.</li><li>Once for one thing to fix.</li></ol><div data-kb="studyq" data-kid></div>' },
      { id: 'hw', t: 'Homework', one: 'Do Coach\'s homework first.', h:
        '<div data-kb="hw homefirst" data-kid></div>' },
      { id: 'reel', t: 'Build your Top 20', one: 'Put your best play first.', go: ['Open My Top 20', T + 'highlights.html'], h:
        '<div data-kb="tape reel spot tapekeep" data-kid></div>' },
      { id: 'profile', t: 'Your profile, and staying safe', one: 'If anyone asks to message you, tell a parent.', h:
        '<div data-kb="profile seeall" data-kid></div><ul class="ac-big"><li>Don\'t put a phone number or your socials in your bio.</li></ul>' }
    ],
    quiz: [
      { q: 'When you study a play, how many things should you pick to fix?', a: ['One', 'Five', 'As many as you can'], c: 0 },
      { q: 'What goes first in your Top 20?', a: ['Warm-ups', 'Your best play', 'The team photo'], c: 1 },
      { q: 'A scout wants to talk to you. What happens?', a: ['They text you', 'They message your parent', 'They find you on social'], c: 1 },
      { q: 'How many plays go in your Top 20?', a: ['5', '20', '100'], c: 1 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'fund', track: 'players', icon: '💸', title: 'Fundraising 101: your Top 20 list', mins: 10, level: 'Free · Players and parents',
    sub: 'Your Top 20 list, what to say, and how to follow up.',
    lessons: [
      { id: 'mind', t: 'You\'re inviting them', one: 'Say your goal out loud: "I want 10 people watching my season."', h:
        '<p class="ac-big">The people who love you want to watch you play.</p><ul class="ac-big"><li>Lead with the game.</li><li>A no is fine. Say thank you.</li><li>Every yes helps your whole team.</li></ul>' },
      { id: 'list', t: 'Write your Top 20 list', one: 'Sit with a parent for 10 minutes and write 20 names.', go: ['Open my Top 20 list', T + 'fundraiser.html'], h:
        '<div data-kb="top20 fundwho" data-kid></div>' },
      { id: 'big', t: 'No family nearby?', skip: 1, one: 'Add one name that isn\'t family.', h:
        '<ul class="ac-big"><li>The pizza place, the barber, the dentist.</li><li>Church and neighborhood friends.</li><li>Teachers and old coaches.</li></ul><div class="ac-tip">Always go with a parent. Never walk into a business or a home alone.</div>' },
      { id: 'scripts', t: 'What to say', one: 'Send your first invite with a parent.', h:
        '<div data-kb="fundsay fundparent" data-kid></div><blockquote>"Hi Grandma! Our games are filmed this season. I\'d love for you to see me play. Here\'s my link."</blockquote>' },
      { id: 'follow', t: 'Follow up, then stop', one: 'Three tries, then stop. Still say thanks.', h:
        '<ol class="ac-big"><li><b>Day 1.</b> Ask.</li><li><b>Day 4.</b> "Just making sure you saw my link."</li><li><b>Game day.</b> "We play at 10. Here\'s the link."</li></ol><p>They said yes? Thank them within a day, with a clip of your best play.</p>' },
      { id: 'safe', t: 'Stay safe', one: 'A parent sends every invite.', h:
        '<ul class="ac-big"><li>Only ask people your family knows.</li><li>Never post your phone number or address.</li><li>You never handle money. People pay on GameFilmNow.</li></ul>' }
    ],
    quiz: [
      { q: 'What do you lead with when you ask?', a: ['The money', 'Wanting them to see you play', 'A discount'], c: 1 },
      { q: 'How many times do you ask before you stop?', a: ['Three', 'Every day', 'Ten'], c: 0 },
      { q: 'Who sends the invites?', a: ['A parent', 'You, to anyone online', 'Your coach'], c: 0 },
      { q: 'When do you say thank you?', a: ['Within a day, with a clip', 'At the end of the season', 'Never'], c: 0 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'parents', track: 'parents', icon: '👪', title: 'The parent guide', mins: 8, level: 'Free · Parents',
    sub: 'Getting your player in, your parent page, messages and the fundraiser.',
    lessons: [
      { id: 'pass', t: 'Get your player in', one: 'Add your player and sign the permission form.', go: ['Add my player', A + 'account.html#addplayer'], h:
        '<div data-kb="room consent"></div>' },
      { id: 'acct', t: 'Your free parent account', one: 'Open your parent page once.', go: ['Open my parent page', T + 'parent.html?as=parent'], h:
        '<div data-kb="parent parentsee"></div>' },
      { id: 'devices', t: 'Your devices', skip: 1, one: 'Check which devices are signed in.', go: ['Open Devices', A + 'account.html#devices'], h:
        '<div data-kb="devices"></div>' },
      { id: 'hw', t: 'Homework and the calendar', one: 'Tap <b>Remind</b> when homework is late.', h:
        '<div data-kb="hw remind"></div>' },
      { id: 'msgs', t: 'Messages and scouts', one: 'Read a scout\'s note before you share it.', h:
        '<div data-kb="safe scoutnote"></div>' },
      { id: 'keep', t: 'After the season', one: 'Watch your player\'s Top 20 together.', h:
        '<div data-kb="season tapecost"></div>' },
      { id: 'fund', t: 'Help with the fundraiser', skip: 1, one: 'Write the Top 20 list together: 20 people who would love to watch. It takes 10 minutes.', h:
        '<div data-kb="top20 fundparent"></div>' }
    ],
    quiz: [
      { q: 'How many devices does an account work on?', a: ['1', '3', '10'], c: 1 },
      { q: 'Who gets the messages from scouts?', a: ['The player', 'The parent', 'Nobody'], c: 1 },
      { q: 'What can a parent NOT see?', a: ['The calendar', 'Homework that\'s due', 'Film review and the team board'], c: 2 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'fans', track: 'fans', icon: '📺', title: 'Watch anywhere', mins: 4, level: 'Free · Fans and family',
    sub: 'Your phone, your laptop or the big screen.',
    lessons: [
      { id: 'tv', t: 'Get it on your TV', one: 'Start a game, then tap AirPlay or Cast.', go: ['Open My Games', A + 'account.html#mygames'], h:
        '<div data-kb="tv"></div><p>A smart TV with a web browser works too. Go to <b>app.mygamefilmnow.com</b>, sign in and open My Games.</p>' },
      { id: 'full', t: 'Full screen and jumping to a play', one: 'Turn your phone sideways.', h:
        '<div data-kb="full pbp"></div>' },
      { id: 'devices', t: 'Your 3 devices', skip: 1, one: 'Check which devices are signed in.', go: ['Open Devices', A + 'account.html#devices'], h:
        '<div data-kb="devices share"></div>' },
      { id: 'fix', t: 'If the video stutters', one: 'Get on Wi-Fi, then refresh.', h:
        '<div data-kb="buffer sound"></div>' }
    ],
    quiz: [
      { q: 'On an iPhone, which button sends the game to your TV?', a: ['AirPlay', 'Download', 'Share'], c: 0 },
      { q: 'How many devices does an account work on?', a: ['1', '3', '10'], c: 1 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'coach', track: 'coaches', icon: '📋', title: 'The coach playbook', mins: 15, level: 'Free · Coaches',
    sub: 'Your games, your film, your players and your fans.',
    lessons: [
      { id: 'games', t: 'Add your games', one: 'Add every game as soon as you know the date.', go: ['Open Film', A + 'film.html'], h:
        '<div data-kb="schedule addgame coachprice"></div>' },
      { id: 'look', t: 'Your team look', skip: 1, one: 'Pick your Main and Second color, add your logo, and switch on Our app.', go: ['Open Team look', A + 'coach.html#look'], h:
        '<div data-kb="look invite"></div>' },
      { id: 'post', t: 'Check film and post it', one: 'Open the game that says it\'s your turn.', go: ['Open Film', A + 'film.html'], h:
        '<div data-kb="posting cutrule fixfilm payee"></div>' },
      { id: 'film', t: 'Film study in 30 minutes a week', one: 'Pick 5 plays from your last game.', h:
        '<ol class="ac-big"><li><b>Sunday.</b> Pick 5 plays: 3 to teach, 2 wins.</li><li><b>Sunday.</b> One line on each: what to see, what to fix.</li><li><b>Monday.</b> One homework question.</li><li><b>Practice.</b> Show the 2 wins first.</li></ol>' },
      { id: 'hw', t: 'Homework', one: 'Assign one question this week.', go: ['Open the Film Booth', T + 'coach.html'], h:
        '<div data-kb="booth boothq groups"></div>' },
      { id: 'practice', t: 'Turn film into practice', skip: 1, one: 'Open practice with 2 clips of things that went right.', h:
        '<ul class="ac-big"><li><b>Start with wins.</b> Name the kid. Kids who feel good listen better.</li><li><b>Teach 3 plays.</b> One thing to fix on each.</li><li><b>Drill it, and say why.</b></li><li><b>Ask first.</b> "How did that tackle feel?" Then show the film.</li></ul>' },
      { id: 'promo', t: 'Get people watching', one: 'Post the game link 7 days before.', h:
        '<div data-kb="promo"></div><table class="ac-t"><tr><th>When</th><th>Do this</th></tr><tr><td>7 days before</td><td>Post the game link</td></tr><tr><td>2 days before</td><td>Remind people who haven\'t bought</td></tr><tr><td>Game morning</td><td>"Kickoff at 10. Watch live."</td></tr><tr><td>After a win</td><td>Say thanks, with a clip</td></tr></table>' },
      { id: 'crm', t: 'Fans and emails', skip: 1, one: 'Send one thank-you after a win.', go: ['Open Fans and emails', A + 'crm.html'], h:
        '<div data-kb="crm emails autoemails"></div>' },
      { id: 'fund', t: 'The team fundraiser', skip: 1, one: 'Give players 10 minutes with a parent to fill in their Top 20 list.', h:
        '<div data-kb="top20 share$"></div><ul class="ac-big"><li>Set a team goal at your first practice.</li><li>Shout out the effort, not the amounts.</li></ul>' }
    ],
    quiz: [
      { q: 'When should you add your games?', a: ['The morning of the game', 'As soon as you know the date', 'After the season'], c: 1 },
      { q: 'Where does a play start?', a: ['A few seconds before the snap', 'At the whistle', 'At halftime'], c: 0 },
      { q: 'What do you show first at practice?', a: ['The mistakes', 'Two things that went right', 'The other team'], c: 1 },
      { q: 'How long does the weekly film routine take?', a: ['About 30 minutes', '4 hours', 'All weekend'], c: 0 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'league', track: 'leagues', icon: '🏟️', title: 'League launch kit', mins: 12, level: 'Free · League directors',
    sub: 'Your teams, your price, sign-ups and your share.',
    lessons: [
      { id: 'teams', t: 'Your teams, made at once', one: 'Send us your clubs and divisions.', go: ['Contact us', A + 'contact.html'], h:
        '<div data-kb="leagueadd guest payee"></div>' },
      { id: 'price', t: 'Show what\'s inside the price', one: 'Put the Player Pass inside registration, so it\'s one decision.', h:
        '<p>Families notice a higher fee at sign-ups. Show what they get:</p><ul class="ac-big"><li>Every game filmed.</li><li>A Film Room for every player, all season.</li><li>A highlight tape each player builds.</li><li>A free parent account.</li><li>A fundraiser that pays the league back.</li></ul>' },
      { id: 'tiers', t: 'Your share grows', one: 'Find your tier on your dashboard.', go: ['Open the dashboard', A + 'league.html'], h:
        '<div data-kb="share$"></div><div data-tiers></div>' },
      { id: 'launch', t: 'Start at sign-ups', one: 'Say it at the parent meeting.', h:
        '<ol class="ac-big"><li>Put it in your registration email.</li><li>Have a coach say it at the parent meeting.</li><li>Turn on the fundraiser the same week.</li></ol><blockquote>"This year every game is filmed. Your player gets a Film Room and a highlight tape. Grandma can watch from anywhere. And every pass helps our league."</blockquote>' },
      { id: 'fb', t: 'Posts you can copy', skip: 1, one: 'Post the clip, not just the link.', h:
        '<blockquote>Every [League] game is filmed this season. Watch live from anywhere. Link in the comments.</blockquote><blockquote>Saturday: [Team] vs [Team], 10 AM. Can\'t make it? Watch live: [link]</blockquote><blockquote>What a game. The film is up: [link]</blockquote>' },
      { id: 'kit', t: 'Want us to run it with you?', skip: 1, one: 'Ask us about the Fast Start toolkit.', go: ['Contact us', A + 'contact.html'], h:
        '<p class="ac-big">The Fast Start toolkit adds graphics, a 30-day posting plan, parent-meeting slides and a kickoff call.</p>' }
    ],
    quiz: [
      { q: 'What\'s the best way to handle the price at sign-ups?', a: ['Raise it quietly', 'Show what\'s inside and put it in registration', 'Never mention it'], c: 1 },
      { q: 'What happens when the league sells more?', a: ['Its share goes up a tier', 'Nothing', 'The price goes up'], c: 0 },
      { q: 'What reaches more people?', a: ['A link alone', 'A post with the clip', 'A wall of text'], c: 1 }
    ] },

  /* ------------------------------------------------------------------ coming soon */
  { id: 'fb101', track: 'players', icon: '🏆', title: 'Football 101: rules and penalties', mins: 0, level: 'Certificate guide', soon: true,
    sub: 'Every rule and every penalty signal. Pass the check and get your certificate.', lessons: [], quiz: [] },
  { id: 'coachcert', track: 'coaches', icon: '🎓', title: 'Certified film coach', mins: 0, level: 'Certificate guide', soon: true,
    sub: 'Teach with film: breakdowns, install sessions and player growth.', lessons: [], quiz: [] }
  ];

  /* the revenue-share tiers (shared with the Fans & Emails page) */
  var TIERS = [
    { name: 'Rookie', from: 0, rate: 10, color: '#a3a9b5' },
    { name: 'Varsity', from: 2500, rate: 25, color: '#5ee1ff' },
    { name: 'All-Conference', from: 10000, rate: 30, color: '#ffd200' },
    { name: 'Champion', from: 20000, rate: 40, color: '#2ee06f' }
  ];
  function tierFor(sales) { var t = TIERS[0]; TIERS.forEach(function (x) { if (sales >= x.from) t = x; }); return t; }
  function nextTier(sales) { for (var i = 0; i < TIERS.length; i++) if (sales < TIERS[i].from) return TIERS[i]; return null; }

  var KEY = 'gfn_academy';
  function st() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function put(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function mine(s, id) { var p = s[id] = s[id] || { done: [], skipped: [], passed: false }; p.done = p.done || []; p.skipped = p.skipped || []; return p; }
  function drop(L, x) { var i = L.indexOf(x); if (i >= 0) L.splice(i, 1); }
  return {
    TRACKS: TRACKS, COURSES: C, TIERS: TIERS, tierFor: tierFor, nextTier: nextTier, A: A, T: T,
    course: function (id) { return C.filter(function (c) { return c.id === id; })[0]; },
    progress: function (id) { return mine(st(), id); },
    /* a step is done, or skipped, never both */
    markDone: function (id, lesson) { var s = st(), p = mine(s, id); drop(p.skipped, lesson); if (p.done.indexOf(lesson) < 0) p.done.push(lesson); put(s); },
    markSkipped: function (id, lesson) { var s = st(), p = mine(s, id); drop(p.done, lesson); if (p.skipped.indexOf(lesson) < 0) p.skipped.push(lesson); put(s); },
    /* how far along: the steps, plus the quick check as the last one */
    tally: function (id) { var c = this.course(id), p = this.progress(id), n = 0; if (!c) return { n: 0, of: 0 };
      c.lessons.forEach(function (l) { if (p.done.indexOf(l.id) >= 0 || p.skipped.indexOf(l.id) >= 0) n++; }); return { n: n + (p.passed ? 1 : 0), of: c.lessons.length + 1 }; },
    pass: function (id, name, score) { var s = st(), p = mine(s, id); p.passed = true; p.name = name; p.score = score; p.at = Date.now();
      p.cert = 'GFN-' + id.toUpperCase().slice(0, 4) + '-' + (Date.now().toString(36) + Math.random().toString(36).slice(2, 5)).toUpperCase(); put(s); return p; }
  };
})();
