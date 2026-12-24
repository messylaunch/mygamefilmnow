/* ============================================================
   GameFilmNow Academy — the free guides & courses (same file in app/ and team/)

   Every course = lessons + a short quiz → a certificate with the person's name.
   To add a course (e.g. Football 101 once the material is ready): copy one of
   the objects below, give it a new id, write the lessons and quiz, and set
   soon:false. Lessons are plain HTML.
   ============================================================ */
window.GFNAcademy = (function () {
  var A = 'https://app.mygamefilmnow.com/', T = 'https://team.mygamefilmnow.com/';
  var TRACKS = [
    { id: 'everyone', label: 'Start here', icon: '🚀', blurb: 'How GameFilmNow works, for everyone.' },
    { id: 'players', label: 'Players', icon: '🏈', blurb: 'Free quick-start guides that come with your Player Pass.' },
    { id: 'parents', label: 'Parents', icon: '👪', blurb: 'Your free parent account, devices and staying in the loop.' },
    { id: 'fans', label: 'Fans & family', icon: '📺', blurb: 'Buy once, watch anywhere — including your TV.' },
    { id: 'coaches', label: 'Coaches', icon: '📋', blurb: 'Run film study, add and promote games, reach your fans.' },
    { id: 'leagues', label: 'League directors', icon: '🏟️', blurb: 'Launch it at sign-ups and earn back on every sale.' }
  ];

  var C = [
  /* ------------------------------------------------------------------ */
  /* first course for everyone: short, big words-free, and ends with a certificate */
  { id: 'etiquette', track: 'everyone', icon: '🤝', title: 'Good Sport: House Rules', mins: 5, level: 'Free · Everyone · Take this first',
    sub: 'Five short pages on how we cheer, chat and share. Get your Good Sport certificate.',
    lessons: [
      { id: 'kids', t: 'These are kids', h:
        '<p class="ac-big">Every player on the screen is somebody\'s child.</p>' +
        '<ul class="ac-big"><li>Cheer for <b>every</b> kid — on both teams.</li><li>Never call out a kid for a mistake.</li><li>If you wouldn\'t say it to their parent\'s face, don\'t type it.</li></ul>' +
        '<div class="ac-tip">💛 A kind word in the chat can make a kid\'s whole week.</div>' },
      { id: 'chat', t: 'Live chat', h:
        '<ul class="ac-big"><li>Keep it positive. Cheer, react, have fun.</li><li>No links. No phone numbers. No names of kids who aren\'t on the field.</li><li>See something mean? Tap <b>Report</b>. Don\'t argue back.</li></ul>' +
        '<p>A mean message gets checked right away and removed. Each one is a warning. <b>After 4 warnings, your chat is paused.</b></p>' },
      { id: 'share', t: 'Sharing film', h:
        '<ul class="ac-big"><li>Share <b>your own</b> player\'s clips. Ask before sharing someone else\'s child.</li><li>Share the game <b>link</b>, not a screen recording. The link keeps the money going to the team.</li><li>Never post where a kid lives or goes to school.</li></ul>' },
      { id: 'coach', t: 'Coaches, refs and other parents', h:
        '<ul class="ac-big"><li>Don\'t coach from the chat. Let the coach coach.</li><li>Refs are often teenagers. No yelling at refs — online or at the field.</li><li>Have a worry about your child? Talk to the coach in private, not in the chat.</li></ul>' },
      { id: 'help', t: 'Getting help', h:
        '<ul class="ac-big"><li>Stuck? Tap <b>💬 Help</b> at the bottom of any page.</li><li>Tap <b>Talk to a person</b> and a real person answers.</li><li>Worried about a child\'s safety? Tell us right away. We act the same day.</li></ul>' +
        '<div class="ac-tip">🎓 Last step: 3 easy questions, then your Good Sport certificate.</div>' }
    ],
    quiz: [
      { q: 'You see a mean message about a player. What do you do?', a: ['Tap Report', 'Reply and argue', 'Copy it and share it'], c: 0 },
      { q: 'What happens after 4 warnings?', a: ['Nothing', 'Your chat is paused', 'You win a prize'], c: 1 },
      { q: 'What is the best way to share a game?', a: ['Record the screen', 'Send the game link', 'Post where the kids go to school'], c: 1 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'start', track: 'everyone', icon: '🚀', title: 'Getting Started with GameFilmNow', mins: 8, level: 'Free · Everyone',
    sub: 'What it is, the first things to do, and how to get help.',
    lessons: [
      { id: 'what', t: 'What GameFilmNow does', h:
        '<p>GameFilmNow films youth games and turns them into three things:</p>' +
        '<ul><li><b>Live streams & full-game recordings</b> for family and fans — buy once, watch anywhere.</li>' +
        '<li><b>The Film Room</b> for players and coaches — every play tagged to the kid who made it, with coach notes, homework and a highlight-reel builder.</li>' +
        '<li><b>A fundraiser that sells itself</b> — every sale gives money back to the team and league.</li></ul>' +
        '<div class="ac-tip">💡 One login works everywhere: the store, the Film Room, and your team page.</div>' },
      { id: 'first', t: 'Your first 5 things to do', h:
        '<p>Pick the list that fits you.</p>' +
        '<h4>🏈 Players (with a Player Pass)</h4><ol><li>Sign in to the <b>Film Room</b> and finish your profile (number, position, a photo).</li><li>Watch your last game\'s plays — tap any play to see coach notes.</li><li>Do any <b>homework</b> on your Home screen.</li><li>Open <b>Fundraiser → My Top 20</b> and list your 20 people.</li><li>Take the free <b>Player Quick Start</b> course here.</li></ol>' +
        '<h4>👪 Parents</h4><ol><li>Buy the <b>Player Pass</b> and sign the consent form — that turns on your player\'s Film Room.</li><li>Sign in on your phone: your <b>free parent account</b> comes with it.</li><li>Turn on notifications (homework, game days, messages).</li><li>Help your player send their first 5 fundraiser links — from <b>your</b> phone.</li><li>Add the season to your calendar.</li></ol>' +
        '<h4>📋 Coaches</h4><ol><li>Check your roster — every player listed with the right number.</li><li><b>Add your next game</b> (2+ weeks out is best).</li><li>Turn on the automatic "film is ready" email.</li><li>Post a welcome on the <b>Team Board</b>.</li><li>Take the <b>Coach Playbook</b> course.</li></ol>' +
        '<h4>🎟️ Fans</h4><ol><li>Find your team on <b>Browse games</b>.</li><li>Buy the game (or the Season Pass).</li><li>Follow your player to get a ping when their plays are up.</li><li>Set it up on your TV (see <b>Watch Anywhere</b>).</li><li>Share the game link with family.</li></ol>' },
      { id: 'buy', t: 'Buying & watching a game', h:
        '<ol><li>Open <b>Browse games</b> and tap your game.</li><li>Pick <b>Live stream</b> (watch it as it happens) or <b>Recording</b> (full game + every play, usually ready within 24 hours).</li><li>Create your free account and pay — it unlocks right there.</li><li>It stays in <b>My Games</b> forever, and we text you the link.</li></ol>' +
        '<div class="ac-tip">💡 A <b>Season Pass</b> covers every game for one team — the best deal for parents and grandparents.</div>' +
        '<p>Pre-ordered a recording? We email you the moment the film is ready.</p>' },
      { id: 'one', t: 'One account, every screen', h:
        '<p>Your account holds everything you bought, the players you follow, and (for families) your Player Pass. Sign in on any device to pick up where you left off.</p>' +
        '<table class="ac-t"><tr><th>Account</th><th>Devices</th><th>Watching at once</th></tr><tr><td>Everyone — fans, parents, players</td><td>3 (e.g. phone, laptop, TV)</td><td>1 live game</td></tr></table>' +
        '<p>Need another device? Remove an old one in <b>My Account → Devices</b>. Each family member who wants their own screen can get their own pass — that\'s what keeps the money going back to the team.</p>' },
      { id: 'install', t: 'Put it on your home screen', h:
        '<p>GameFilmNow works like an app. No app store. It takes 10 seconds.</p>' +
        '<h4>📱 iPhone or iPad</h4><ol class="ac-big"><li>Open the site in <b>Safari</b>.</li><li>Tap <b>Share</b> (the square with the arrow ⬆️).</li><li>Scroll down. Tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>.</li></ol>' +
        '<h4>🤖 Android</h4><ol class="ac-big"><li>Open the site in <b>Chrome</b>.</li><li>Tap <b>⋮</b> (top right).</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li></ol>' +
        '<div class="ac-tip">💡 Players: add the <b>Film Room</b> (team.mygamefilmnow.com). Family: add the <b>store</b> (app.mygamefilmnow.com). Then turn on notifications so you never miss a game.</div>' },
      { id: 'help', t: 'Getting help', h:
        '<p>Tap <b>💬 Help</b> (bottom-left on every page). It answers the common questions right away. Tap <b>Talk to a person</b> and our team gets your question <b>plus the page you\'re on</b> — so we see exactly what you see.</p><p>You can also send anyone the help link: <b>app.mygamefilmnow.com/help.html</b>.</p>' }
    ],
    quiz: [
      { q: 'How many logins do you need for the store and the Film Room?', a: ['One', 'Two', 'One per device'], c: 0 },
      { q: 'What does a Season Pass cover?', a: ['One game', 'Every game for one team this season', 'Every team in the league'], c: 1 },
      { q: 'When you tap "Talk to a person", what do we get automatically?', a: ['Your password', 'The page you\'re on', 'Your location'], c: 1 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'player', track: 'players', icon: '🏈', title: 'Player Quick Start', mins: 15, level: 'Free with your Player Pass',
    sub: 'Get the most out of your Film Room — film study, homework and your highlight tape.',
    lessons: [
      { id: 'room', t: 'Your Film Room in 2 minutes', h:
        '<ul><li><b>Home</b> — what\'s due, what\'s new, your next game.</li><li><b>Film</b> — every game, every play. Plays you\'re in are marked.</li><li><b>Board</b> — your team\'s threads: coach notes, film breakdowns, game talk.</li><li><b>My Plays</b> — every play tagged to you.</li><li><b>Reel</b> — build your highlight tape.</li><li><b>Profile</b> — what fans and scouts see.</li></ul>' +
        '<div class="ac-tip">🛡️ Your parent sees your homework and messages — never your private film notes. Scouts can\'t message you; they talk to your parent.</div>' },
      { id: 'study', t: 'How to watch film like a pro', h:
        '<p>Great players watch every play <b>three times</b>:</p><ol><li><b>Once for the ball</b> — what happened?</li><li><b>Once for you</b> — where were your eyes, feet and hands at the snap?</li><li><b>Once for one thing to fix</b> — just one. Write it in your notes.</li></ol>' +
        '<p>Use slow-mo (0.5×) and the ⟲ 5s button. 20 focused minutes beats 2 hours of scrolling.</p>' +
        '<div class="ac-tip">💡 Watch your <b>best</b> play last. You remember the last thing you see.</div>' },
      { id: 'hw', t: 'Homework (and why your parent gets a ping)', h:
        '<p>Coaches attach homework to real plays: "What did you see before the snap?" Answer in your own words — there\'s no wrong answer for a thinking question.</p><p>If homework sits for 2 days, your parent gets a friendly nudge. Do it early and nobody gets a nudge. 😉</p>' },
      { id: 'reel', t: 'Build your highlight tape', h:
        '<ol><li>Open <b>Reel</b> and pick your best plays (8–12 is perfect; under 3 minutes).</li><li>Put your <b>best play first</b> — coaches decide in the first 20 seconds.</li><li>Pick a beat: choose from our <b>instrumental library</b> or upload your own (you can keep up to <b>3</b> of your own tracks).</li><li>Save it. You can keep up to <b>3 versions</b> — e.g. "Offense", "Defense", "Full season".</li><li>Share the link — or send it to a scout through your parent.</li></ol>' +
        '<div class="ac-tip">🎵 Use instrumentals (no lyrics) — they\'re cleaner and won\'t get your video muted on social media.</div>' },
      { id: 'profile', t: 'Your public profile & staying safe', h:
        '<p>Your profile shows your name, number, position, team and best plays. It <b>never</b> shows your phone, email, school schedule or address.</p><ul><li>Don\'t put contact info in your bio or comments.</li><li>If anyone asks to talk to you directly, tell your parent.</li><li>Scouts contact your parent through GameFilmNow — that\'s how it\'s supposed to work.</li></ul>' }
    ],
    quiz: [
      { q: 'When you study a play, how many things should you pick to fix?', a: ['One', 'Five', 'As many as possible'], c: 0 },
      { q: 'What should go first on your highlight tape?', a: ['Warm-ups', 'Your best play', 'The team photo'], c: 1 },
      { q: 'A scout wants to talk to you. What happens?', a: ['They text you', 'They message your parent through GameFilmNow', 'They DM you on social'], c: 1 },
      { q: 'How many versions of your highlight tape can you save?', a: ['1', '3', 'Unlimited'], c: 1 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'fund', track: 'players', icon: '💸', title: 'Fundraising 101: The Top 20 Method', mins: 20, level: 'Free · Players & parents',
    sub: 'The mindset, your Top 20 list, word-for-word scripts, and techniques that actually work.',
    lessons: [
      { id: 'mind', t: 'The mindset: you\'re inviting, not begging', h:
        '<p>Here\'s the secret: the people who love you <b>want</b> to watch you play. Grandparents three states away, the aunt who never makes it to games, your old coach. You\'re not asking for a favor — you\'re giving them a front-row seat.</p>' +
        '<ul><li><b>Lead with the game, not the money.</b> "I want you to see me play" beats "please donate."</li><li><b>Every yes helps your whole team</b> — part of every sale goes back to your team and league.</li><li><b>No is fine.</b> Say thank you and move on. Your list has 19 other people.</li><li><b>Gratitude closes the loop.</b> A thank-you text with a clip of your best play makes them buy again next season.</li></ul>' +
        '<div class="ac-tip">🎯 Set a goal you can say out loud: "I want 10 people watching my season."</div>' },
      { id: 'list', t: 'Build your Top 20', h:
        '<p>Open <b>Fundraiser → My Top 20</b> in the Film Room. Sit down with a parent for 10 minutes and fill it in. Think in circles:</p>' +
        '<ol><li><b>Family</b> — grandparents, aunts, uncles, cousins, godparents.</li><li><b>Family friends</b> — neighbors, parents\' best friends, church family.</li><li><b>Your people</b> — old coaches, teachers you like, a family business owner.</li><li><b>Far-away fans</b> — the ones who can never make it to a game. They\'re your <b>best</b> buyers.</li></ol>' +
        '<p>For each person, pick how you\'ll ask: a text from a parent\'s phone, a call together, or in person.</p>' +
        '<div class="ac-tip">🛡️ Your list stays with your family. We only email your Top 20 if your parent turns on <b>Let GameFilmNow send the invites</b> — one invite, a game-week reminder, a thank-you, and a one-tap unsubscribe. We never sell or share the list.</div>' },
      { id: 'big', t: 'Dream big: who else is on your list?', h:
        '<p>Not everyone has family nearby — and that\'s fine. Your Top 20 can be <b>anyone who\'d cheer for you</b>.</p>' +
        '<ul><li>🏪 <b>Local business owners</b> — the pizza place, the barber, the dentist, the car shop. They love backing hometown kids, and many buy a Season Pass and share it with their staff.</li><li>⛪ Church, club and neighborhood friends.</li><li>🍎 Teachers and old coaches.</li><li>💼 A parent\'s boss or coworkers.</li></ul>' +
        '<h4>3 ideas that work (try one this week)</h4><ol><li><b>The "Hometown Hero" card.</b> Hand the owner a small card with your photo, number and link. "Can I count you as one of my 20 fans?"</li><li><b>The 15-second thank-you.</b> After they buy, film a quick "Thanks, Papa\'s Pizza!" in uniform. Many businesses post it — free ads for them, more fans for you.</li><li><b>Game of the Week.</b> Ask a business to "present" one game: they buy passes for their staff and get a shout-out on the team page.</li></ol>' +
        '<div class="ac-tip">🛡️ Always go with a parent. Never go alone into a business or a stranger\'s home.</div>' },
      { id: 'scripts', t: 'The ask: scripts that work', h:
        '<h4>📱 Text (sent from a parent\'s phone)</h4><blockquote>Hi Grandma! It\'s Zach 🏈 Our games are being filmed this season and you can watch every one — live or later. I\'d love for you to see me play! Here\'s my link: [your link] ❤️</blockquote>' +
        '<h4>📞 Phone call (with a parent on speaker)</h4><blockquote>"Hey Uncle Ray, it\'s Zach. Our season starts Saturday and every game is filmed this year. I wanted to ask if you\'d watch — I\'ll text you my link. And part of it helps our team."</blockquote>' +
        '<h4>🤝 In person</h4><blockquote>"Coach Davis! I\'m playing for the Lumberjacks this year. Our games are online — can I send you my link so you can see how I\'m doing?"</blockquote>' +
        '<p>Then: <b>mark them in your Top 20</b> (asked → bought → thanked).</p>' },
      { id: 'tech', t: '7 techniques that raise more', h:
        '<ol><li><b>The 10-second video.</b> Record yourself in uniform: "Hi, it\'s me — I want you to watch my season." Videos get 3× more yeses than texts.</li>' +
        '<li><b>Game-day reminder.</b> Morning of the game: "Kickoff at 10! Link here." People forget, not refuse.</li>' +
        '<li><b>Share a clip after a big play.</b> Post-game: "Did you see my catch? 👀" with the clip — the best sales pitch there is.</li>' +
        '<li><b>The milestone push.</b> "I\'m 3 people away from my goal of 10!" People love helping you finish.</li>' +
        '<li><b>The team challenge.</b> Coaches can set a team goal; every sale moves the bar for everyone.</li>' +
        '<li><b>Lead with the Season Pass.</b> For your closest fans, one yes = the whole season.</li>' +
        '<li><b>The thank-you loop.</b> Within 24 hours of a yes: thank-you text + your best clip. They become your biggest fan — and say yes next year.</li></ol>' },
      { id: 'follow', t: 'Follow up without being annoying', h:
        '<p>Use the <b>3-touch rule</b>: ask, one reminder a few days later, and one game-day reminder. After that, stop — and still say thanks for being in your corner.</p><ul><li>Day 1 — the ask.</li><li>Day 4 — "Just making sure you saw my link!"</li><li>Game day — "We play at 10! Here\'s the link if you want to watch."</li></ul>' },
      { id: 'safe', t: 'Fundraising safely', h:
        '<ul><li>Links go out from a <b>parent\'s</b> phone or email — not your own social DMs to strangers.</li><li>Only ask people you or your family actually know.</li><li>Never post your phone number or address.</li><li>Money never goes through you — buyers pay GameFilmNow securely, and your team gets its share.</li></ul>' }
    ],
    quiz: [
      { q: 'What should you lead with when you ask?', a: ['The money', 'Wanting them to see you play', 'A discount'], c: 1 },
      { q: 'Who are often your BEST buyers?', a: ['Far-away family who can\'t make it to games', 'Strangers online', 'Other players'], c: 0 },
      { q: 'What is the 3-touch rule?', a: ['Ask 3 times a day', 'Ask, one reminder, one game-day reminder — then stop', 'Ask 3 people only'], c: 1 },
      { q: 'Whose phone should fundraiser links be sent from?', a: ['A parent\'s', 'Your own DMs to anyone', 'Your coach\'s'], c: 0 },
      { q: 'When should you send a thank-you?', a: ['Within 24 hours, with a clip', 'At the end of the season', 'Never'], c: 0 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'parents', track: 'parents', icon: '👪', title: 'The Parent Guide', mins: 10, level: 'Free · Parents',
    sub: 'Your free parent account, devices, homework nudges, messages and the fundraiser.',
    lessons: [
      { id: 'acct', t: 'Your free parent account', h:
        '<p>Every Player Pass comes with a <b>free parent account</b> linked to your player. You get: homework nudges, the team calendar, game-day reminders, every message (including scouts), and the fundraiser.</p><p>What you <b>don\'t</b> see: your player\'s film-review space and the team\'s private board. That\'s their locker room — it\'s what makes them actually use it.</p>' },
      { id: 'devices', t: 'Devices: how many and how to swap', h:
        '<table class="ac-t"><tr><th>Account</th><th>Devices</th><th>Watching at once</th></tr><tr><td>Parent (free)</td><td>3 — e.g. both parents\' phones + the TV</td><td>1 live game</td></tr><tr><td>Fan</td><td>3 — phone, laptop, TV</td><td>1 live game</td></tr></table>' +
        '<ol><li>Open <b>My Account → Devices</b>.</li><li>Tap <b>Remove</b> next to an old device.</li><li>Sign in on the new one.</li></ol>' +
        '<div class="ac-tip">💡 Relatives, family friends and anyone cheering from far away should get their own pass. It\'s quick for them — and every pass sends money back to the team.</div>' },
      { id: 'hw', t: 'Homework nudges & the calendar', h:
        '<p>If your player\'s homework sits for 2 days, you get a nudge: <i>"Zach hasn\'t done 1 homework yet."</i> Tap <b>📲 Remind Zach</b> to send a friendly push to their phone.</p><p>The calendar shows games, practices and film sessions. Tap any event to add it to your phone\'s calendar.</p>' },
      { id: 'msgs', t: 'Messages & scouts', h:
        '<p>Every message about your player comes to <b>you</b> — coaches, the team, and verified scouts. Scouts can never contact your player directly.</p><p>When a scout writes, you can reply, share the note with your player (they\'ll see a short, kid-safe version), say "not right now", or block.</p>' },
      { id: 'fund', t: 'Helping with the fundraiser', h:
        '<p>Sit down for 10 minutes and build the <b>Top 20</b> together. Send the links from your phone using the scripts in <b>Fundraising 101</b>. Track who said yes, and send thank-yous with a clip.</p>' }
    ],
    quiz: [
      { q: 'How many devices does a free parent account include?', a: ['1', '2', '5'], c: 1 },
      { q: 'Who receives messages from scouts?', a: ['The player', 'The parent', 'Nobody'], c: 1 },
      { q: 'What can a parent account NOT see?', a: ['The calendar', 'Homework due', 'The player\'s film-review space and team board'], c: 2 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'fans', track: 'fans', icon: '📺', title: 'Watch Anywhere (TV, AirPlay & Cast)', mins: 6, level: 'Free · Fans & family',
    sub: 'Buy once and watch on your phone, laptop or the big screen.',
    lessons: [
      { id: 'tv', t: 'Get it on your TV', h:
        '<h4>🍎 iPhone / iPad → Apple TV or AirPlay TV</h4><ol><li>Start the video.</li><li>Tap the <b>AirPlay</b> button on the player (or go full screen and tap AirPlay).</li><li>Pick your TV.</li></ol>' +
        '<h4>🤖 Android or Chrome → Chromecast / Google TV</h4><ol><li>Start the video.</li><li>Tap the <b>Cast</b> button on the player.</li><li>Pick your TV.</li></ol>' +
        '<h4>💻 Any TV with HDMI</h4><ol><li>Plug your laptop into the TV.</li><li>Open the game and tap <b>⛶ full screen</b>.</li></ol>' +
        '<h4>📺 Smart TV with a web browser</h4><p>Open the browser, go to <b>app.mygamefilmnow.com</b>, sign in, and open <b>My Games</b>.</p>' },
      { id: 'full', t: 'Full screen & the controls', h:
        '<ul><li><b>⛶</b> — full screen (or just turn your phone sideways).</li><li><b>⟲ 5s</b> — jump back 5 seconds.</li><li><b>0.5×</b> — slow motion.</li><li><b>Play list</b> — jump straight to any play.</li></ul>' },
      { id: 'devices', t: 'Your 3 devices', h:
        '<p>A Fan Pass works on up to <b>3 devices</b> (say: phone, laptop and TV), one watching at a time. To add a new one, remove an old one in <b>My Account → Devices</b>.</p>' },
      { id: 'fix', t: 'If the video stutters', h:
        '<ol><li>Pause for 10 seconds to let it load ahead.</li><li>Move closer to your Wi-Fi router or switch to Wi-Fi from cellular.</li><li>Refresh the page — you won\'t lose your place in My Games.</li><li>Still stuck? <b>💬 Help → Talk to a person.</b></li></ol>' }
    ],
    quiz: [
      { q: 'On an iPhone, which button sends the game to your Apple TV?', a: ['AirPlay', 'Download', 'Share to Facebook'], c: 0 },
      { q: 'How many devices does a Fan Pass include?', a: ['1', '3', '10'], c: 1 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'coach', track: 'coaches', icon: '📋', title: 'The Coach Playbook', mins: 25, level: 'Free · Coaches',
    sub: 'Film study in 30 minutes a week, adding and promoting games, and reaching your fans.',
    lessons: [
      { id: 'film', t: 'Film study in 30 minutes a week', h:
        '<ol><li><b>Sunday (10 min):</b> skim the game. Star 5 plays: 3 teaching moments, 2 wins.</li><li><b>Sunday (10 min):</b> add a one-line note to each — what to see, what to fix.</li><li><b>Monday (5 min):</b> assign 1 homework question to the players in those plays.</li><li><b>Practice (5 min):</b> show the 2 wins first. Celebrate, then teach.</li></ol><div class="ac-tip">💡 Kids study what\'s about <b>them</b>. Tag the player in every note.</div>' },
      { id: 'practice', t: 'Turn film into practice', h:
        '<p><b>Start with wins.</b> Open practice with 2 clips of things that went right. Name the kid. Kids who feel good listen better.</p>' +
        '<h4>🏈 Pick 3–4 offense plays</h4><ul><li>A run that worked — what did the line do right?</li><li>A pass that almost worked — where should the QB look first?</li><li>A missed block — whose job was it?</li><li>A penalty — what caused it?</li></ul>' +
        '<h4>🛡️ Pick 3–4 defense plays</h4><ul><li>A great tackle — show the form.</li><li>A missed tackle — freeze the frame on the feet.</li><li>A long run against you — who missed their gap?</li><li>A turnover — what did we do right?</li></ul>' +
        '<h4>🔁 Then drill it — and say why</h4><table class="ac-t"><tr><th>Drill</th><th>Why it matters</th></tr><tr><td>Form tackling (fit and freeze)</td><td>Safe, low tackles. Fewer misses, fewer injuries.</td></tr><tr><td>Gap fits (walk-through)</td><td>Every player knows their hole. Stops the long run.</td></tr><tr><td>Hand-off and mesh</td><td>No fumbles in the backfield.</td></tr><tr><td>Route on air</td><td>QB and receiver get on the same timing.</td></tr></table>' +
        '<h4>💭 Feeling vs. doing</h4><p>Kids often <i>feel</i> they did it right. Film shows what they <i>did</i>. Ask first: "How did that tackle feel?" Then show it: "You felt low — look, your head came up and you hit high." Now they believe it, and fix it.</p>' +
        '<div class="ac-tip">💡 Pause on the moment that matters. One frame teaches more than the whole play.</div>' },
      { id: 'games', t: 'Adding a game — and when', h:
        '<p><b>Add every game as soon as your schedule is set</b> — ideally 2+ weeks out. That\'s what lets families pre-order, and pre-orders are your best sales.</p><ol><li>Coach Tools → <b>Add a game</b>.</li><li>Pick the opponent, date, time and field.</li><li>Choose: live stream, recording, or both.</li><li>Publish. It shows on your team page right away.</li></ol>' +
        '<table class="ac-t"><tr><th>When</th><th>What</th></tr><tr><td>Schedule set</td><td>Add every game for the season</td></tr><tr><td>Game changes</td><td>Edit it — buyers get an automatic update</td></tr><tr><td>After the game</td><td>Film goes up within 24h; pre-order buyers get "your film is ready"</td></tr></table>' },
      { id: 'promo', t: 'Promoting a game: the 5-touch timeline', h:
        '<table class="ac-t"><tr><th>When</th><th>Do this</th><th>Who it reaches</th></tr>' +
        '<tr><td>14 days out</td><td>"Season schedule is up — every game filmed." Email blast + Team Board post</td><td>All fans & parents</td></tr>' +
        '<tr><td>7 days out</td><td>Social post with the game graphic</td><td>Your league\'s Facebook / Instagram</td></tr>' +
        '<tr><td>2 days out</td><td>Reminder email to people who haven\'t bought</td><td>"Didn\'t buy yet" list</td></tr>' +
        '<tr><td>Game morning</td><td>"Kickoff at 10 — watch live" text/email</td><td>Buyers + parents</td></tr>' +
        '<tr><td>After a win</td><td>"Big win! Thanks for coming — see you Saturday" + next game link</td><td>Everyone who watched</td></tr></table>' +
        '<p><b>Promotion help we give you:</b> ready-made game graphics, email templates, the <b>sponsored list</b> (featured placement on Browse games), and a share link per player.</p>' },
      { id: 'crm', t: 'Fans & Emails: your team\'s CRM', h:
        '<p><b>Coach Tools → Fans & Emails</b> shows every fan and family: what they bought (single game, Season Pass, pre-order), which player they follow, and when.</p>' +
        '<h4>Automatic emails (on for you)</h4><ul><li>Receipt + watch link after every purchase</li><li>"Your film is ready" to pre-order and Season Pass buyers</li><li>"We\'re live!" at kickoff</li><li>Game change / cancellation notices</li></ul>' +
        '<h4>Your own emails</h4><p>Pick a template — <b>Big win</b>, <b>Next game</b>, <b>Fundraiser push</b>, <b>Thank you</b> — choose who gets it (everyone, bought this game, Season Pass holders, didn\'t buy yet, roster parents), and send. Your plan includes a monthly email allowance; buy more packs any time.</p>' +
        '<div class="ac-tip">💡 We don\'t do your bookkeeping — but sign-ups, film, fan emails and parent communication all live here.</div>' },
      { id: 'hw', t: 'Homework & coach notes', h:
        '<p>Attach a question to any play: "What did the safety do before the snap?" Use the ✨ button to tidy your wording. Players answer in the Film Room; parents get a nudge if it sits for 2 days.</p>' },
      { id: 'board', t: 'The Team Board', h:
        '<p>A Reddit-style board for your team. Post film breakdowns, practice notes, game talk. Pin what matters, lock threads, remove anything off. Tick <b>Also tell parents</b> for logistics posts. Contact info and bad words are filtered automatically.</p>' },
      { id: 'fund', t: 'Running the team fundraiser', h:
        '<ul><li>Set a team goal at your first practice ("40 fans watching our season").</li><li>Give players 10 minutes with a parent to fill in their <b>Top 20</b>.</li><li>Shout out the top sellers at practice — not the amounts, the effort.</li><li>Watch your tier: the more the team sells, the bigger the share that comes back.</li></ul>' }
    ],
    quiz: [
      { q: 'When should you add your games?', a: ['The morning of the game', 'As soon as the schedule is set — 2+ weeks out', 'After the season'], c: 1 },
      { q: 'Who automatically gets "your film is ready"?', a: ['Pre-order and Season Pass buyers', 'Nobody', 'Only the coach'], c: 0 },
      { q: 'Best email after a big win?', a: ['Nothing', '"Big win! Thanks for coming — here\'s the next game"', 'A price increase'], c: 1 },
      { q: 'How long does the weekly film routine take?', a: ['About 30 minutes', '4 hours', 'All weekend'], c: 0 }
    ] },

  /* ------------------------------------------------------------------ */
  { id: 'league', track: 'leagues', icon: '🏟️', title: 'League Launch Kit', mins: 20, level: 'Free · League directors',
    sub: 'Pricing your season, launching at sign-ups, revenue share tiers, and marketing that works.',
    lessons: [
      { id: 'price', t: 'Pricing: a solid price, packed with value', h:
        '<p>Families notice an $80 jump at sign-ups. Don\'t raise the fee and hope — <b>show what\'s inside</b>:</p>' +
        '<table class="ac-t"><tr><th>What every family gets</th><th>Normally</th></tr><tr><td>Every game filmed (2 cameras)</td><td>$650+/game for a crew</td></tr><tr><td>Film Room + coach notes all season</td><td>$300+</td></tr><tr><td>DIY highlight tape with music</td><td>$100–$150 per tape</td></tr><tr><td>Free parent account + messages</td><td>included</td></tr><tr><td>Fundraiser that pays the league back</td><td>money in, not out</td></tr></table>' +
        '<p>Bundle the Player Pass into registration so it\'s one decision — and let the fundraiser pay for the rest.</p>' },
      { id: 'tiers', t: 'Revenue share tiers', h:
        '<p>Your league earns a share of every sale your families and fans make. Sell more, earn a bigger share:</p><div data-tiers></div><p>The rate applies to <b>all</b> season sales once you reach the tier — so pushing into the next tier pays off on everything.</p>' },
      { id: 'launch', t: 'Launching at sign-ups', h:
        '<ol><li>Announce it in your registration email: "This season every game is filmed."</li><li>Put the 30-second video on your sign-up page.</li><li>Have a coach say it at the parent meeting (script below).</li><li>Turn on the fundraiser the same week — momentum matters.</li></ol>' +
        '<blockquote>"This year every game is filmed. Your player gets their own Film Room with coach notes and their own highlight tape, you get a free parent account, and grandma can watch from anywhere. And every pass helps fund our league."</blockquote>' },
      { id: 'fb', t: 'Posting on Facebook (copy & paste)', h:
        '<h4>Post 1 — announcement</h4><blockquote>🎥 BIG NEWS: Every [League] game is filmed this season! Watch live from anywhere, rewatch every play, and every player gets their own highlight tape. Part of every pass supports our league. Link in comments 👇</blockquote>' +
        '<h4>Post 2 — game week</h4><blockquote>🏈 Saturday: [Team] vs [Team], 10 AM. Can\'t make it? Watch live → [link]</blockquote>' +
        '<h4>Post 3 — after the game</h4><blockquote>What a game! 🔥 Film is up — relive every play here → [link]</blockquote>' +
        '<div class="ac-tip">💡 Post the clip, not just the link. Video posts reach far more people.</div>' },
      { id: 'kit', t: 'The Fast Start toolkit', h:
        '<p>Want us to run the launch with you? The <b>Fast Start toolkit</b> adds done-for-you graphics, a 30-day posting calendar, parent-meeting slides, email sequences and a kickoff call. Ask us from the <b>For leagues</b> page.</p>' }
    ],
    quiz: [
      { q: 'Best way to handle the price at sign-ups?', a: ['Raise it quietly', 'Show the value inside and bundle it into registration', 'Make it optional and never mention it'], c: 1 },
      { q: 'What happens when the league sells more?', a: ['Its share goes up a tier', 'Nothing', 'The price goes up'], c: 0 },
      { q: 'What reaches more people on Facebook?', a: ['A link alone', 'A post with the video clip', 'A wall of text'], c: 1 }
    ] },

  /* ------------------------------------------------------------------ coming soon */
  { id: 'fb101', track: 'players', icon: '🏆', title: 'Football 101: Rules, Penalties & Regulations', mins: 0, level: 'Certificate course', soon: true,
    sub: 'Every rule, every penalty signal, and league regulations — pass the test and earn your certificate.', lessons: [], quiz: [] },
  { id: 'coachcert', track: 'coaches', icon: '🎓', title: 'Certified Film Coach', mins: 0, level: 'Certificate course', soon: true,
    sub: 'Teach with film like the pros — breakdowns, install sessions and player development.', lessons: [], quiz: [] }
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
  function put(s) { localStorage.setItem(KEY, JSON.stringify(s)); }
  return {
    TRACKS: TRACKS, COURSES: C, TIERS: TIERS, tierFor: tierFor, nextTier: nextTier, A: A, T: T,
    course: function (id) { return C.filter(function (c) { return c.id === id; })[0]; },
    progress: function (id) { return st()[id] || { done: [], passed: false }; },
    markDone: function (id, lesson) { var s = st(); s[id] = s[id] || { done: [], passed: false }; if (s[id].done.indexOf(lesson) < 0) s[id].done.push(lesson); put(s); },
    pass: function (id, name, score) { var s = st(); s[id] = s[id] || { done: [], passed: false }; s[id].passed = true; s[id].name = name; s[id].score = score; s[id].at = Date.now();
      s[id].cert = 'GFN-' + id.toUpperCase().slice(0, 4) + '-' + (Date.now().toString(36) + Math.random().toString(36).slice(2, 5)).toUpperCase(); put(s); return s[id]; }
  };
})();
