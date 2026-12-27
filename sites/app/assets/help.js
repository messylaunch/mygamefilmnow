/* ============================================================
   GameFilmNow — the help bubble and the knowledge base
   (same file in app/ and team/; loaded by demo.js on every page)

   ONE LIST OF ANSWERS. The bubble, the Help Center (app/help.html) and the
   guides (the Academy, the quick guide) all read the FAQ list below. An answer
   is written once, here, and nowhere else.

   To change an answer: find it in FAQ and change `a`.
   To add one: add a line to FAQ, then put its id on the pages it belongs to in PAGES.
     id    a short name, used by PAGES and by data-kb="…" in a guide
     cat   which group it sits under in the Help Center (see CATS)
     k     extra words people might type for it (the search reads these first)
     q, a  the question and the answer: two or three short sentences
     go    ['Button words', link]: a button that takes them to the right place
     more  a link to the longer guide ("Read the guide")
     ticket  refund | wrong | broken | signin | other: offers "Open a request", already filled in
     who   who sees it in "People ask here" (visitor fan parent player coach scout league crew staff). Left out = everyone but players
     kid   1 = fine to show a player as written; or a shorter answer just for players.
           Players only ever see answers that have `kid`. No prices, no buying: "ask a parent".
     kq    the question the way a player would ask it (only if it reads differently)
   FACTS holds the wording for things still being built (the Highlight Builder,
   teams that aren't on GameFilmNow yet, the Play Cutter…). Each fact is written
   once there and answers point at it with {name}, so one edit changes it everywhere.

   The bubble never opens by itself. Tap it (or press ?) and it shows the page
   you're on: a search box, a walkthrough of that page (tips.js), what people
   ask there, the how-to videos (walk.js) and "Open a request"
   (POST /api/cases → Staff Desk → Requests). Nothing answers it? The request
   opens already filled in with the page, who they are and what they typed.

   Anyone can also send the "I'm stuck here" link: …/help.html?page=<link>
   ============================================================ */
(function () {
  if (window.GFNHelp) return;
  var STORE = 'https://app.mygamefilmnow.com/', ROOM = 'https://team.mygamefilmnow.com/', ACAD = STORE + 'academy.html', DEMO = STORE + 'demo.html';

  /* ---------- facts that are still being built: [for everyone, said to a player] ---------- */
  var FACTS = {
    tape:      ['A highlight tape is a player\'s top 20 plays. A bar fills up as they add plays.', 'Your Top 20 is your highlight tape: your 20 best plays. A bar fills up as you add them.'],
    tapeHow:   ['They pick plays one by one and drag them into order. On each play they can change where it starts and ends, and where the spotlight shows.', 'Pick your plays one by one and drag them into order. On each play you can change where it starts and ends, and where the spotlight shows.'],
    spot:      ['The spotlight is the circle that points out the player.', 'The spotlight is the circle that points you out.'],
    tapeCost:  ['The Highlight Builder comes with a player\'s season package, the Player Pass. For a player whose team isn\'t on GameFilmNow it costs $40 one time, and it\'s theirs for good. No paying again next season.', 'Building your Top 20 comes with your Player Pass. Not sure you have one? Ask a parent.'],
    tapeGames: ['It doesn\'t include games. They still buy the games they want to pull plays from, or a Team Pass.'],
    keep:      ['The Film Room goes season by season. A player\'s highlight tape and the plays on their profile stay on their profile after the season.', 'The Film Room goes season by season. Your Top 20 and the plays on your profile stay on your profile after the season.'],
    clips:     ['A player can add up to 20 clips of their own over their whole career, for seasons their team wasn\'t on GameFilmNow. Each clip is 15 seconds or shorter.', 'You can add up to 20 clips of your own over your whole career, for seasons your team wasn\'t on GameFilmNow. Each clip is 15 seconds or shorter.'],
    seeAll:    ['Anyone who can open a player\'s profile can watch every play that player is in, with the spotlight on them.', 'Anyone who can open your profile can watch every play you\'re in, with the spotlight on you.'],
    guest:     ['A team that isn\'t on GameFilmNow yet still gets a simple page with the games it played. Its families can find those games, buy them and share them.'],
    guestPay:  ['Sales from that page go to the team that has the account.'],
    guestJoin: ['Is this your team? Get your own GameFilmNow package.'],
    payee:     ['Each game shows which team its sales go to. Staff and the coach can see it.'],
    league:    ['Staff set up a league once: pick the divisions, add the clubs, tick the boxes, and every team is made at once.'],
    cut:       ['A play starts a few seconds before the snap and ends a couple of seconds after the whistle. There\'s always at least one second on each side.'],
    cutSpeed:  ['Speed goes from half speed up to 4×.'],
    cutNo:     ['Saying no to a suggested play doesn\'t jump ahead any more. You stay right where you are.'],
    look:      ['A team picks a Main color, a Second color and its logo. Switch on <b>Our app</b> and the logo and team name sit at the top of the player app.']
  };

  /* ---------- the knowledge base ---------- */
  var CATS = [['watch', '📺 Watching'], ['buy', '🎟️ Buying & your account'], ['parent', '👪 Parents'], ['room', '🏈 Film Room (players)'], ['tape', '🎬 Highlight tape'], ['fund', '💸 Fundraiser'],
    ['coach', '📋 Coaches'], ['crew', '🎥 Camera crew'], ['league', '🏟️ Teams & leagues'], ['scout', '🔭 Scouts'], ['staff', '🛡️ GameFilmNow staff'], ['fix', '🛠️ Something\'s not right']];
  var FAQ = [
    /* ----- watching ----- */
    { id: 'findteam', cat: 'watch', k: 'find search team town league look up where is my team', q: 'How do I find my team?',
      a: 'Type the team, the town, the league or a player\'s name in the search box. Tap the team or a game to open it.', go: ['Find a game', STORE + 'index.html'] },
    { id: 'noteam', cat: 'watch', k: 'team not here missing cant find not listed isnt on not on gamefilmnow', q: 'My team isn\'t here. What now?',
      a: 'It may not be on GameFilmNow yet. {guest} Never played one of our teams? Tell us the team and the coach, and we\'ll reach out.', go: ['Tell us about your team', STORE + 'contact.html'] },
    { id: 'gotlink', cat: 'watch', k: 'someone sent me link shared text message opened what now', q: 'Someone sent me a link. Now what?',
      a: 'Tap it. It opens that game\'s page. Buy the game right there and it plays on the same page.' },
    { id: 'tv', cat: 'watch', k: 'tv airplay chromecast cast television roku firestick apple smart big screen hdmi', q: 'How do I watch on my TV?',
      a: 'Three ways. <b>iPhone or iPad:</b> tap <b>AirPlay</b> on the player. <b>Android or Chrome:</b> tap <b>Cast</b>. <b>Any TV with HDMI:</b> plug in a laptop and go full screen.', more: ACAD + '#fans-tv' },
    { id: 'full', cat: 'watch', k: 'full screen fullscreen bigger rotate landscape', q: 'How do I make the video full screen?',
      a: 'Tap <b>⛶</b> at the bottom right of the video, or turn your phone sideways. Swipe down or press Esc to go back.', kid: 1 },
    { id: 'where', cat: 'watch', k: 'where find bought purchased my games library lost link', q: 'Where are the games I bought?',
      a: 'Sign in and tap <b>My Games</b>. Everything you bought is there. We also email you the link right after you buy.', go: ['Open My Games', STORE + 'account.html#mygames'] },
    { id: 'live', cat: 'watch', k: 'live stream start time when begins starts countdown kickoff', q: 'When does the live stream start?',
      a: 'The game\'s page counts down to kickoff, and the live game starts right there. <b>Lives are not replayed.</b> When the game ends, the live ends. The edited recording goes on sale after.' },
    { id: 'livefix', cat: 'fix', k: 'live stream not working wont start black nothing showing trouble problem cant see down', q: 'The live stream isn\'t working.',
      a: 'Check the countdown on the game\'s page. Past kickoff? Refresh the page, then get on Wi-Fi if you can. Still nothing? Open a request and we look right away.', ticket: 'broken' },
    { id: 'rec', cat: 'watch', k: 'recording replay after later edited how long ready 72 hours when keep', q: 'When is the recording ready, and how long do I keep it?',
      a: 'The edited game goes on sale within <b>72 hours</b>. Players see their plays in the Film Room within 24 hours. Once you buy a game, you can watch it again any time.', kid: 'Your plays show up in the Film Room within a day of the game.', kq: 'When do my plays show up?' },
    { id: 'pbp', cat: 'watch', k: 'play by play plays jump skip specific play list', q: 'Can I jump to a certain play?',
      a: 'Yes. Most recordings have a list of plays next to the video. Tap a play to jump to it.' },
    { id: 'justmine', cat: 'watch', k: 'only my kid player plays number filter just', q: 'Can I see only my player\'s plays?',
      a: 'Yes. Open the film and tap your player\'s number above the list. If their number isn\'t there, nobody has tagged them in that game yet.' },
    { id: 'nofilm', cat: 'watch', k: 'dont see film missing not showing empty no games posted yet', q: 'I don\'t see my team\'s film.',
      a: 'Film shows up here once the coach posts it, usually a day or two after the game. Been longer than that? Open a request and we\'ll check.', ticket: 'other' },
    { id: 'share', cat: 'watch', k: 'share login password family grandma another person send account', q: 'Can I share my account with family?',
      a: 'Your account is for your own phone, laptop and TV (3 devices). For someone else, send them the game link so they can get their own. Every pass helps the team.' },
    { id: 'sharegame', cat: 'watch', k: 'share game link post facebook text send etiquette polite', q: 'What\'s the right way to share a game?',
      a: 'Send the link to the game\'s page, never your sign-in. Cheer for every kid, on both teams. Leave out phone numbers, addresses and anything you wouldn\'t say in the stands.' },
    { id: 'install', cat: 'watch', k: 'app download install home screen icon add phone iphone android store', q: 'Is there an app?',
      a: 'Yes, and it needs no app store. <b>iPhone:</b> open the site in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>. <b>Android:</b> open it in Chrome, tap <b>⋮</b>, then <b>Install app</b>.', more: ACAD + '#start-install', kid: 1 },
    { id: 'chat', cat: 'watch', k: 'live chat mean rude report warning muted blocked paused', q: 'How does live chat work?',
      a: 'Anyone watching the live game can chat. Be kind. These are kids. Tap <b>Report</b> on a mean message and it gets checked right away. After <b>4 warnings</b> your chat is paused.' },
    { id: 'comments', cat: 'watch', k: 'comment comments post say write removed taken down', q: 'What can I say in the comments?',
      a: 'Cheer the effort and keep it about the game. Nothing negative about any player, on either team. Unkind comments come down.' },
    { id: 'follow', cat: 'watch', k: 'follow following team button feed told new game posted', q: 'What does Follow do?',
      a: 'You hear when a new game is posted for that team. Their games also show up in <b>My Feed</b> on your account.' },
    { id: 'followp', cat: 'watch', k: 'follow player following kid new plays told', q: 'What happens when I follow a player?',
      a: 'You hear when new plays of theirs go up, and their games show in <b>My Feed</b>. The player only sees a count of followers.' },

    /* ----- buying and your account ----- */
    { id: 'prices', cat: 'buy', k: 'price prices cost how much dollars fee expensive cheap', q: 'How much does it cost?',
      a: 'Each team sets its own prices, and the price is on the game\'s page before you pay. One game is usually under $10. A Team Pass covers every game of the season for one price.', go: ['Find a game', STORE + 'index.html'] },
    { id: 'buy', pic: 'watch', cat: 'buy', k: 'buy purchase pay checkout order get a game', q: 'How do I buy a game?',
      a: '<b>1.</b> Find your team. <b>2.</b> Open the game. <b>3.</b> Tap <b>Buy</b> and pay. It opens right away and stays in <b>My Games</b>.', more: ACAD + '#start-buy' },
    { id: 'which', cat: 'buy', k: 'difference stream recording bundle team pass season pass player pass which one options', q: 'Live, recording, bundle or pass: which do I need?',
      a: '<b>Live:</b> watch it as it happens. <b>Recording:</b> the full edited game, to keep. <b>Bundle:</b> both, for less. <b>Team Pass:</b> every game this season.' },
    { id: 'teampass', cat: 'buy', k: 'team pass season pass every game all games whole season', q: 'What is a Team Pass?',
      a: 'Every game that team plays this season, live and recorded, for one price. It\'s the better deal if you\'ll watch more than a few games.' },
    { id: 'tpass', cat: 'buy', k: 'tournament pass bracket weekend every game per team', q: 'What is a Tournament Pass?',
      a: 'Every game your team plays in that tournament, live and recorded. You follow one team through the bracket, so each pass is for one team.' },
    { id: 'playerpass', cat: 'buy', k: 'player pass season package what is included get comes with film room', q: 'What is a Player Pass?',
      a: 'It\'s a player\'s season package: every play they\'re in, the team\'s film, homework from Coach, the Highlight Builder and a free parent account. A parent gets it and signs the permission form.', go: ['Add my player', STORE + 'account.html#addplayer'] },
    { id: 'bracket', cat: 'watch', k: 'bracket scores winners tournament update next round', q: 'How does the bracket work?',
      a: 'Scores move the winners forward on their own. A finished game with a film mark is ready to watch. Tap it.' },
    { id: 'acct', cat: 'buy', k: 'account sign up register create need', q: 'Do I need an account?',
      a: 'Yes, to buy. Your account keeps what you bought safe, so it works on any of your devices. Looking around is free, with no account.' },
    { id: 'signin', cat: 'buy', k: 'login log in sign in password forgot reset locked cant', q: 'I can\'t sign in.',
      a: 'Use the email you bought with. Forgot your password? Open a request. A real person checks it\'s you and sends a temporary password.', ticket: 'signin', kid: 'Ask a parent to help you sign in. Still stuck? Open a request and a person helps your parent.' },
    { id: 'password', cat: 'buy', k: 'change password new update reset', q: 'How do I change my password?',
      a: 'Open <b>Devices</b> in your account. The password box is under your devices. Forgot the old one? Open a request and a person helps you back in.', go: ['Open Devices', STORE + 'account.html#devices'] },
    { id: 'moved', cat: 'buy', k: 'old site new website moved previous purchases before youtube', q: 'I bought games on the old site. Where are they?',
      a: 'We moved to a new, faster site. Sign in with the <b>same email</b> and make a new password the first time. Your old games are in <b>My Games</b>. Missing one? Open a request.', ticket: 'other' },
    { id: 'refund', cat: 'buy', k: 'refund money back charged twice double charge cancelled rained out', q: 'Refunds and double charges',
      a: 'Game cancelled, or charged twice? Open a request and tell us which game. A person takes it from there.', ticket: 'refund' },
    { id: 'wrong', cat: 'buy', k: 'wrong game bought mistake switch swap different date team purchase', q: 'I bought the wrong game.',
      a: 'It happens. Open a request with the game you bought and the one you wanted, and we\'ll switch it.', ticket: 'wrong' },
    { id: 'renew', cat: 'buy', k: 'renew subscription cancel monthly recurring auto', q: 'Does anything renew by itself?',
      a: 'No. You pay once for a game or a season. Nothing renews unless you buy it again.' },
    { id: 'devices', cat: 'buy', k: 'device devices limit phone laptop another too many kicked out', q: 'How many devices can I use?',
      a: 'Every account works on <b>3 devices</b>, like a phone, a laptop and a TV. One live game plays at a time. Full? Sign one out in <b>Devices</b>.', go: ['Open Devices', STORE + 'account.html#devices'] },
    { id: 'notify', cat: 'buy', k: 'notifications told when film ready reminder alert email text hear bell', q: 'How do I hear when film is ready?',
      a: 'Follow your team or your player. New film and game reminders show up under the <b>bell</b> at the top right, and we email you too.', go: ['Open Notifications', STORE + 'account.html#notifications'] },
    { id: 'bell', cat: 'buy', k: 'bell alerts number red dot mark all read clear notifications top right change what i get', q: 'What is the bell at the top?',
      a: 'Your alerts. Tap one to open it, and it counts as read. <b>Mark all read</b> clears the number. <b>Change what I get</b> picks which ones you hear about.',
      kid: 'Your alerts: new film, homework and team news. Tap one to open it. <b>Mark all read</b> clears the number. Pick what you get on your profile, under <b>Change what I get</b>.', who: 'fan parent coach scout' },
    { id: 'nobell', cat: 'staff', k: 'no bell missing alerts notifications staff league owner', q: 'Why is there no bell for me?',
      a: 'Staff, league and owner accounts don\'t get a bell. What needs you is on the Staff Desk.', go: ['Open the Staff Desk', STORE + 'staff.html'], who: 'staff league' },
    { id: 'quick', cat: 'buy', k: 'quick guide first steps checklist getting started where to start', q: 'What is the Quick guide?',
      a: 'A short list of first steps for you, with a bar that fills as you go. Tap a step to go there, or skip one that isn\'t for you.', kid: 'Your first steps, in order. Tap one to go there. A bar fills up as you finish them.' },
    { id: 'sponsor', cat: 'buy', k: 'sponsor business back the team advertise logo local', q: 'How do I sponsor a team?',
      a: 'Open the team\'s page and tap <b>Sponsor us</b>. Send the short note and the team gets back to you. Sponsor money goes to the team.' },

    /* ----- parents ----- */
    { id: 'room', cat: 'parent', k: 'film room player pass kid child son daughter access get in setup account open', q: 'How does my player get into the Film Room?',
      a: 'Add your player and choose a <b>Player Pass</b>. Then sign the permission form. It takes two minutes, and the film opens as soon as you do.', go: ['Add my player', STORE + 'account.html#addplayer'], more: ACAD + '#parents-pass' },
    { id: 'addplayer', cat: 'parent', k: 'add my player kid child another second sibling', q: 'How do I add my player?',
      a: 'Open <b>My Players</b> and tap <b>Add a player</b>. Pick the team, pick your player, choose the pass. Each player gets their own.', go: ['Add my player', STORE + 'account.html#addplayer'] },
    { id: 'parent', cat: 'parent', k: 'parent account free mom dad guardian what do i get', q: 'What does the free parent account do?',
      a: 'It comes with every Player Pass. You see your player\'s homework, the team calendar, and every message from coaches or scouts. It works on 3 devices.', more: ACAD + '#parents-acct' },
    { id: 'safe', pic: 'safe', cat: 'parent', k: 'safe safety privacy private contact strangers kids children messages dm', q: 'Is it safe for my kid?',
      a: 'Yes. Nobody can message a kid directly. Coaches, scouts and fans all go through the parent. We never show a phone number, an email or an address.' },
    { id: 'consent', cat: 'parent', k: 'consent permission form sign why ok law coppa', q: 'Why do I sign a permission form?',
      a: 'So a parent says yes before a kid gets the Film Room or a profile. You pick who can see the profile. Kids under 13 always need a parent\'s OK. That\'s the law.' },
    { id: 'hidekid', cat: 'parent', k: 'hide private profile change who sees privacy public family only turn off', q: 'Can I change who sees my player\'s profile?',
      a: 'Yes, any time. Open <b>Privacy and pass</b> on your parent page and pick <b>Public</b>, <b>Family only</b> or <b>Approved friends</b>.', go: ['Open Privacy', ROOM + 'parent.html#privacy'] },
    { id: 'changemind', cat: 'parent', k: 'change my mind dont want cancel pass not sign undo', q: 'What if I change my mind?',
      a: 'Don\'t sign, and nothing about your player is shown. Already signed? You can still change who sees the profile, or open a request and we turn the pass off.', ticket: 'other' },
    { id: 'birthyear', cat: 'parent', k: 'birth year age birthday why ask how old under 13', q: 'Why do you ask for a birth year?',
      a: 'Kids under 13 need a parent\'s OK by law, and the year tells us that. We never show it to anyone.' },
    { id: 'name', cat: 'parent', k: 'name spelled wrong misspelled number jersey change fix player kid typo', q: 'My player\'s name or number is wrong.',
      a: 'Open a request with the right spelling and number. A person fixes it, usually the same day.', ticket: 'other' },
    { id: 'scoutnote', cat: 'parent', k: 'scout wrote message coach contacted recruit reply block what do i do', q: 'A scout wrote to me. What do I do?',
      a: 'Read it and decide. You can reply, share the good news with your player, say not right now, or block. Your player never sees it unless you share it.', go: ['Open Messages', ROOM + 'parent.html#inbox'] },
    { id: 'remind', cat: 'parent', k: 'remind homework nudge late not done push', q: 'How do I remind my player about homework?',
      a: 'Open <b>Calendar and homework</b> and tap <b>Remind</b>. Your player gets a nudge in their app.', go: ['Open homework', ROOM + 'parent.html#week'] },
    { id: 'parentsee', cat: 'parent', k: 'cant see film review board blocked parents not allowed why', q: 'What can\'t a parent see?',
      a: 'Film review, homework answers and the team board stay with players and coaches. You still get every heads-up: homework that isn\'t done, coach notes, the calendar and scout messages.' },
    { id: 'manners', cat: 'parent', k: 'etiquette rules manners behavior house good sport kind', q: 'What are the house rules?',
      a: 'Be kind, cheer for every kid, and keep it about the game. The free <b>Good Sport</b> guide takes five minutes and ends with a certificate.', more: ACAD + '#etiquette', kid: 'Be kind, cheer for every teammate, and keep it about football.' },

    /* ----- the Film Room (players) ----- */
    { id: 'homefirst', cat: 'room', k: 'what first start where begin up next', q: 'What should I do first?',
      a: 'Start with <b>Up next</b> at the top of Home. That\'s what Coach wants done first. Everything else can wait.', go: ['Go to Home', ROOM + 'index.html'], kid: 1 },
    { id: 'roomuse', cat: 'room', k: 'how use film room what do each week routine', q: 'What should a player do each week?',
      a: '<b>1.</b> Do Coach\'s homework. <b>2.</b> Watch your own plays from the last game. <b>3.</b> Stuck on a play? Tap <b>Study</b> and it goes to Coach. About 30 minutes a week.', more: ACAD + '#player-study', kid: '<b>1.</b> Do Coach\'s homework. <b>2.</b> Watch your plays from the last game. <b>3.</b> Stuck on one? Tap <b>Study</b> and Coach gets it.', kq: 'What should I do each week?' },
    { id: 'hw', cat: 'room', k: 'homework assignment coach due question answer', q: 'How does film homework work?',
      a: 'Coach picks a few plays and asks a question. The player answers in the Film Room. The parent gets a reminder if it isn\'t done.', kid: 'Coach picks a few plays and asks you a question. Watch them and type your answer. There\'s no wrong answer when you\'re thinking it through.' },
    { id: 'tag', cat: 'room', k: 'tag tagged me teammate find my plays missing in a play', q: 'How do I find the plays I\'m in?',
      a: 'Open <b>My Plays</b>, then <b>Tagged me</b>. Missing one? Open that play in Film and tap <b>Tag me</b>.', go: ['Open My Plays', ROOM + 'plays.html'], kid: 1 },
    { id: 'studyq', cat: 'room', k: 'ask coach question play study button help', q: 'How do I ask Coach about a play?',
      a: 'Open the play and tap <b>Study</b>. Type your question and it goes to Coach with the play attached.', kid: 1 },
    { id: 'streak', cat: 'room', k: 'streak days in a row fire study number', q: 'What is a study streak?',
      a: 'It counts the days in a row you watched film. Open one play a day to keep it going.', kid: 1 },
    { id: 'vote', cat: 'room', k: 'play of the week vote winner huddle', q: 'How does Play of the week work?',
      a: 'Tap a play to vote for it. The winner is shown at the team huddle.', kid: 1 },
    { id: 'autoplay', cat: 'room', k: 'whole game auto play autoplay next play in a row', q: 'How do I watch the whole game?',
      a: 'Tap <b>Watch the whole game</b>, or turn on <b>Auto-play</b> and the plays run one after another.', kid: 1 },
    { id: 'mineonly', cat: 'room', k: 'only my plays just mine filter all plays', q: 'How do I see only my plays?',
      a: 'Tap <b>My plays</b> above the list. <b>All plays</b> shows the whole game again.', kid: 1 },
    { id: 'talk', cat: 'room', k: 'comment discussion talk teammate mention at tag write', q: 'How do I talk about a play?',
      a: 'Type under the play. Use <b>@</b> to tag a teammate. Keep it about football.', kid: 1 },
    { id: 'likes', cat: 'room', k: 'heart like save list plus button what does', q: 'What do the heart and Save do?',
      a: 'The heart is a like. <b>Save</b> puts the play on one of your lists so you can find it later.', kid: 1 },
    { id: 'playall', cat: 'room', k: 'play all watch all my plays back to back', q: 'How do I watch all my plays in a row?',
      a: 'Tap <b>Play all</b> at the top of My Plays. They run back to back.', go: ['Open My Plays', ROOM + 'plays.html'], kid: 1 },
    { id: 'lists', cat: 'room', k: 'my lists folders playlist saved plays organize', q: 'What are My Lists?',
      a: 'Folders for plays you saved. Make one for anything, like your best runs or plays to fix.', kid: 1 },
    { id: 'locked', cat: 'room', k: 'locked lock cant open play different team squad season pass needed', q: 'Why are some plays locked?',
      a: 'They\'re from a team or a season the Player Pass doesn\'t cover, like a tournament squad. That squad needs its own pass.', kid: 'They\'re from a team or a season your pass doesn\'t cover. Ask a parent about it.' },
    { id: 'boardwho', cat: 'room', k: 'team board who can see private parents read', q: 'Who can see the team board?',
      a: 'Only your team\'s players and coaches. No parents, fans or scouts. Coaches see everything.', kid: 1 },
    { id: 'boardpost', cat: 'room', k: 'post new post board write share topic', q: 'How do I post on the board?',
      a: 'Tap <b>New post</b>, pick a topic and type. Keep it about football and your team. No phone numbers or socials.', kid: 1 },
    { id: 'boardflag', cat: 'room', k: 'mean rude bully flag report bad post unkind', q: 'Someone posted something mean.',
      a: 'Tap the flag on the post and Coach sees it. Tell a parent or your coach too. You did the right thing.', kid: 1 },
    { id: 'profile', cat: 'room', k: 'profile public page who can see share link scouts private', q: 'Who can see a player\'s profile?',
      a: 'The parent picks: <b>Public</b> (anyone with the link), <b>Family only</b>, or <b>Approved friends</b>. Contact info never shows, and messages always go to a parent.', kid: 'A parent picks who can see it. Your phone number, email and address never show.', kq: 'Who can see my profile?' },
    { id: 'seeall', cat: 'room', k: 'which plays can i watch profile every play spotlight see all tagged', q: 'Which plays can people watch on a profile?',
      a: '{seeAll}', kid: 1, kq: 'Which plays can people watch on my profile?' },
    { id: 'profileedit', cat: 'room', k: 'edit profile photo picture bio stats change update', q: 'How do I change my profile?',
      a: 'Tap <b>Edit profile</b>. Change your photo, your bio or your stats. A parent says OK before it shows.', kid: 1 },
    { id: 'kidnotify', cat: 'room', k: 'notifications alerts told new film homework bell turn on change what i get', q: 'How do I hear about new film and homework?',
      a: 'Tap the <b>bell</b> at the top right. To pick what you get, open your profile and find <b>Change what I get</b>. Alerts only come to this app. Emails go to your parent.', go: ['Open my profile', ROOM + 'profile.html#notify'], kid: 1 },
    { id: 'shareprofile', cat: 'room', k: 'share profile page link send post player', q: 'Can I share a player\'s page?',
      a: 'Yes, if the family made it public. Send the link to the page. Never post a kid\'s phone number, school or address.' },
    { id: 'season', pic: 'season', cat: 'room', k: 'season end over access keep film after expire next year closes', q: 'What happens when the season ends?',
      a: '{keep} Games a family bought stay in <b>My Games</b>.', kid: '{keep}' },
    { id: 'askparent', cat: 'room', k: 'buy buying pay price cost money card charge refund how much purchase pass dollars get a game games team pass order', q: 'How do I buy a game or a pass?',
      a: 'Buying is a parent\'s job. Ask a parent to open their page.', who: 'player', kid: 1 },

    /* ----- the highlight tape ----- */
    { id: 'tape', cat: 'tape', k: 'highlight tape reel what is top 20 top20 twenty plays how many', q: 'What is a highlight tape?',
      a: '{tape}', go: ['Open My Top 20', ROOM + 'highlights.html'], kid: 1, kq: 'What is my Top 20?' },
    { id: 'reel', cat: 'tape', k: 'highlight reel tape make build edit order drag start end trim', q: 'How do I build my highlight tape?',
      a: '{tapeHow}', go: ['Open My Top 20', ROOM + 'highlights.html'], more: ACAD + '#player-reel', kid: 1, kq: 'How do I build my Top 20?' },
    { id: 'spot', cat: 'tape', k: 'spotlight circle point out which one is me arrow', q: 'What is the spotlight?',
      a: '{spot} It moves to wherever it\'s set on each play.', kid: '{spot} You choose where it shows on each play.' },
    { id: 'tapecost', cat: 'tape', k: 'highlight builder cost price 40 pay included player pass free one time', q: 'What does the Highlight Builder cost?',
      a: '{tapeCost} {tapeGames}', kid: '{tapeCost}', kq: 'Do I get to build a Top 20?' },
    { id: 'tapekeep', cat: 'tape', k: 'keep tape after season gone lose stays profile next year', q: 'Does the tape go away after the season?',
      a: '{keep}', kid: 1, kq: 'Does my Top 20 go away after the season?' },
    { id: 'clips', cat: 'tape', k: 'add my own clips upload video old season other team phone', q: 'Can I add my own clips?',
      a: '{clips}', kid: 1 },
    { id: 'music', cat: 'tape', k: 'music song beat upload own audio sound', q: 'Can I put music on my tape?',
      a: 'Yes. Pick a beat from our library. Beats with no words work best.', kid: 1, kq: 'Can I put music on my Top 20?' },

    /* ----- the fundraiser ----- */
    { id: 'top20', cat: 'fund', k: 'fundraiser fundraising top 20 sell raise money supporters list', q: 'How does the Top 20 fundraiser work?',
      a: 'Each player lists 20 people who\'d love to watch them play: family, neighbors, old coaches, teachers. A parent sends each one the link. Every pass helps the team.', more: ACAD + '#fund-list', kid: 'List 20 people who\'d love to watch you play: family, neighbors, old coaches, teachers. A parent sends them your link.' },
    { id: 'fundwho', cat: 'fund', k: 'who put on list people names ideas nobody family far', q: 'Who goes on the list?',
      a: 'Anyone who\'d cheer for the player: grandparents, aunts and uncles, family friends, neighbors, old coaches, teachers. No family nearby? That\'s fine.', kid: 'Anyone who\'d cheer for you: grandparents, aunts and uncles, family friends, neighbors, old coaches, teachers. A parent helps you pick.' },
    { id: 'fundlink', cat: 'fund', k: 'my link copy what is it for counts', q: 'What is the link for?',
      a: 'It\'s the player\'s own page. When someone gets a pass through it, it counts for that player and the team.', kid: 'It\'s your own page. When someone uses it, it counts for you and your team. A parent sends it for you.' },
    { id: 'fundparent', cat: 'fund', k: 'why parent sends ask parent button cant send myself', q: 'Why does a parent send the invites?',
      a: 'So grown-ups hear from a grown-up. The player taps <b>Ask</b> and the parent gets it on their phone to send.', kid: 'So grown-ups hear from a grown-up. Tap <b>Ask</b> and your parent gets it on their phone.' },
    { id: 'fundsay', cat: 'fund', k: 'what to say script text message ask awkward words', q: 'What do I say when I ask?',
      a: 'Lead with the game, not the money: <i>"I\'m on film every game this season. Here\'s my link so you can watch me play."</i> The <b>What to say</b> tab has more.', more: ACAD + '#fund-scripts', kid: 'Say it like this: <i>"I\'m on film every game this season. Here\'s my link so you can watch me play."</i> The <b>What to say</b> tab has more.' },
    { id: 'share$', pic: 'money', cat: 'fund', k: 'team share revenue percent money back earn tiers how much does the team get', q: 'How much does the team earn?',
      a: 'A share of every sale, from the first one. Sell more and the team moves up a tier, and the bigger share counts for the whole season. We go over your exact numbers on a call.' },

    /* ----- coaches ----- */
    { id: 'schedule', cat: 'coach', k: 'schedule paste whole season add games import list bulk', q: 'Can I add my whole schedule at once?',
      a: 'Yes. On the <b>Film</b> page press <b>Paste a schedule</b>, one game per line. It shows you what it read before anything is added.', go: ['Open Film', STORE + 'film.html'], who: 'coach league staff' },
    { id: 'addgame', cat: 'coach', k: 'coach add game new when create', q: 'When should I add a game?',
      a: 'As soon as you know the date. Two weeks ahead or more is best, so families can buy early. Use <b>Add game</b> in Coach tools.', go: ['Open Coach tools', STORE + 'coach.html'], more: ACAD + '#coach-games', who: 'coach league staff' },
    { id: 'coachprice', cat: 'coach', k: 'set price change cost of game stream recording time', q: 'Who sets the price of a game?',
      a: 'You do, in your schedule. Change a price or a time and your team page updates. Scores post by themselves.', go: ['Open Coach tools', STORE + 'coach.html'], who: 'coach staff' },
    { id: 'look', cat: 'coach', k: 'colors logo brand team look customize theme two colors', q: 'How do we get our own colors and logo?',
      a: '{look} It\'s all under <b>Team look</b> in Coach tools.', go: ['Open Team look', STORE + 'coach.html#look'], who: 'coach league staff visitor' },
    { id: 'invite', cat: 'coach', k: 'invite players roster add parents sign up passes', q: 'How do I get my players signed up?',
      a: 'Add each player with a <b>parent\'s</b> email. We invite the parent, never the kid. Each invite link works once.', go: ['Open the roster', STORE + 'coach.html#roster'], who: 'coach staff' },
    { id: 'rosterfix', cat: 'coach', k: 'roster fix name number wrong player spelled change', q: 'A name or number on my roster is wrong.',
      a: 'Open <b>Team look, page and roster</b> and fix it there. Can\'t change it? Open a request and we will.', go: ['Open the roster', STORE + 'coach.html#roster'], ticket: 'other', who: 'coach staff' },
    { id: 'promo', cat: 'coach', k: 'promote promotion market advertise sell more get people', q: 'How do I get more people watching?',
      a: 'Post the game link 7 days before, 2 days before, and on game morning. After a big win, send a thank-you with a clip.', more: ACAD + '#coach-promo', who: 'coach league staff' },
    { id: 'emails', cat: 'coach', k: 'email blast emails send fans list how many credits more', q: 'How do team emails work?',
      a: 'You get 10,000 team emails a season. One email to one person counts as one. Need more? Add 5,000 for $10 under <b>Email credits</b>.', go: ['Open Fans and emails', STORE + 'crm.html'], who: 'coach staff' },
    { id: 'autoemails', cat: 'coach', k: 'automatic emails sent for me free receipts film ready reminders', q: 'Which emails go out by themselves?',
      a: 'Receipts, game-week reminders and "your film is ready". They\'re free and don\'t count against your emails.', who: 'coach staff' },
    { id: 'crm', cat: 'coach', k: 'who bought buyers customers list fans purchases see hidden', q: 'Can I see who bought?',
      a: 'Yes. <b>Fans and emails</b> shows who follows your team and what they bought. Emails are partly hidden to keep people safe.', go: ['Open Fans and emails', STORE + 'crm.html'], who: 'coach staff' },
    { id: 'booth', cat: 'coach', k: 'assign homework booth questions players film session', q: 'How do I assign film homework?',
      a: 'In the <b>Film Booth</b> tap <b>Assign homework</b>. Pick a few plays and ask one question.', go: ['Open the Film Booth', ROOM + 'coach.html'], more: ACAD + '#coach-hw', who: 'coach staff' },
    { id: 'boothq', cat: 'coach', k: 'questions players asked answer reply study where', q: 'Where do my players\' questions go?',
      a: 'The <b>Questions</b> tab in the Film Booth. Tap the clip, watch it, and reply. Their parent gets a copy.', go: ['Open Questions', ROOM + 'coach.html#inbox'], who: 'coach staff' },
    { id: 'groups', cat: 'coach', k: 'groups position running backs line send to some players', q: 'What are groups for?',
      a: 'Send homework to just one group, like the running backs or the kick return team.', go: ['Open Groups', ROOM + 'coach.html#groups'], who: 'coach staff' },
    { id: 'boothcal', cat: 'coach', k: 'calendar practice film session zoom add event schedule team', q: 'How do I add a practice or a film session?',
      a: 'Tap <b>Add to team calendar</b> in the Film Booth. Players see it, and parents get the reminder.', who: 'coach staff' },
    { id: 'nopass', cat: 'coach', k: 'which players no pass missing not signed up who', q: 'Which players still need a pass?',
      a: 'The <b>Team</b> tab in the Film Booth shows who has a Player Pass and who doesn\'t. Invite the rest through their parents.', go: ['Open Team', ROOM + 'coach.html#team'], who: 'coach staff' },
    { id: 'filmtime', cat: 'coach', k: 'when film ready how long wait cut getting', q: 'How long until our film is ready?',
      a: 'Players see their plays within 24 hours and the full recording follows within 72. The line on each game shows how far along it is.', who: 'coach league staff parent' },
    { id: 'turn', cat: 'coach', k: 'your turn what does it mean waiting on me', q: 'What does "Your turn" mean?',
      a: 'That game is cut and waiting on you. Open it, look at the plays marked for you, and post it.', go: ['Open Film', STORE + 'film.html'], who: 'coach league staff' },
    { id: 'posting', cat: 'coach', k: 'post film check approve publish send families review', q: 'How do I check film and post it?',
      a: '<b>1.</b> Open the game that says it\'s your turn. <b>2.</b> Look at the plays marked for you. <b>3.</b> Press <b>Post it</b>. Families can watch right away.', go: ['Open Film', STORE + 'film.html'], who: 'coach league staff' },
    { id: 'fixfilm', cat: 'coach', k: 'play cut wrong missing early late trim fix film mistake', q: 'A play is cut wrong or missing.',
      a: 'Open the game, tap the play, and move the start or the end a second at a time. Missing one? Press <b>Ask for a fix</b> and tell us what you saw.', who: 'coach league staff' },
    { id: 'cutrule', cat: 'coach', k: 'where play start end snap whistle buffer second before after cut early late', q: 'Where does a play start and end?',
      a: '{cut}', who: 'coach league staff crew' },
    { id: 'payee', cat: 'coach', k: 'who gets paid money sales which team payee goes to earnings', q: 'Which team gets the money from a game?',
      a: '{payee}', who: 'coach league staff' },
    { id: 'whodoes', cat: 'coach', k: 'who films uploads tags checks posts setup change responsible', q: 'Who films, checks and posts for a team?',
      a: 'You choose, team by team. The sentence at the top of <b>Team setup</b> says how it works right now, and it changes as you change the answers.', go: ['Open Team setup', STORE + 'team-setup.html'], who: 'coach league staff' },
    { id: 'plans', cat: 'coach', k: 'plan plans we do it all you film we cut you run it difference', q: 'What do the three plans mean?',
      a: '<b>We do it all:</b> we film, cut, tag and check. <b>You film, we cut:</b> the team films and sends the link. <b>You run it:</b> the team films and checks, and we only cut the plays.', who: 'coach league staff visitor' },
    { id: 'links', cat: 'coach', k: 'sign in link private link helpers coaches no password copy email', q: 'How do coaches and helpers sign in?',
      a: 'Each person gets their own private link. They tap it and they\'re in. There\'s no password to forget.', who: 'coach league staff' },
    { id: 'keepwatch', cat: 'coach', k: 'after the season how long watch extra days keep for good last day', q: 'How long can families watch after the season?',
      a: 'The team sets the last day of the season and how many days come after it. Staff can add 30 or 90 more, or leave it open for good. {keep}', who: 'coach league staff' },
    { id: 'playbookuse', cat: 'coach', k: 'playbook how to use chapters checkboxes workbook', q: 'How do I use the playbook?',
      a: 'Go chapter by chapter with your team and tick the boxes as you go. They save on this phone or computer.', who: 'coach staff' },
    { id: 'playbookprint', cat: 'coach', k: 'print handout paper pdf playbook', q: 'Can I print the playbook?',
      a: 'Yes. Tap <b>Print as a handout</b> under the chapters.', who: 'coach staff' },
    { id: 'filmsession', cat: 'coach', k: 'film session how long 30 minutes routine weekly', q: 'How long should a film session be?',
      a: 'About 30 minutes. Five plays, and one thing to fix on each.', more: ACAD + '#coach-film', who: 'coach staff' },

    /* ----- camera crew ----- */
    { id: 'crewsend', cat: 'crew', k: 'crew camera send film upload link youtube after game', q: 'How do I send in my film?',
      a: 'Paste the YouTube link on the game and press <b>Send it in</b>. The coach hears it\'s on the way. You\'re done.', go: ['Open My games', STORE + 'crew.html'], who: 'crew coach staff' },
    { id: 'ytlink', cat: 'crew', k: 'youtube unlisted private public setting link wont work', q: 'Which YouTube setting should I use?',
      a: 'Unlisted. Only people with the link can see it, and we can still cut it. Private won\'t work.', who: 'crew coach staff' },
    { id: 'crewcall', cat: 'crew', k: 'crew where when be there field address call time bring', q: 'Where do I go, and when?',
      a: 'Your next game is on this page with the time to be there, the field, a map and a checklist. Something look wrong? Open a request.', ticket: 'other', who: 'crew staff' },
    { id: 'crewcam', cat: 'crew', k: 'camera set up tripod where stand zoom frame angle', q: 'How should I set up the camera?',
      a: 'Tripod on the 50, as high as you can get. Keep both teams and the ball in the picture. Never zoom in tighter than the box.', who: 'crew coach staff' },
    { id: 'crewfix', cat: 'crew', k: 'sent wrong link mistake resend replace change film', q: 'I sent the wrong link.',
      a: 'Open a request with the game and the right link. We swap it before the plays are cut.', ticket: 'other', who: 'crew coach staff' },

    /* ----- teams and leagues ----- */
    { id: 'cost', cat: 'league', k: 'cost price league director upfront how much fee pay us team', q: 'What does it cost a team or league?',
      a: '<b>$0 up front.</b> We film your games and get paid when families buy. Your team or league gets a share of every sale.', go: ['Contact us', STORE + 'contact.html'] },
    { id: 'start', cat: 'league', k: 'get started filmed sign up league team book call join', q: 'How do we get started?',
      a: 'Take the demo, then book a call at the end of it. Or send us a note and a person writes back.', go: ['Take the demo', DEMO] },
    { id: 'whofilms', cat: 'league', k: 'who films camera crew our own record yourself', q: 'Who films the games?',
      a: 'We can send a crew, or your team can film and send us the link. Either way we cut every play and build your pages.' },
    { id: 'guest', cat: 'league', k: 'other team not on gamefilmnow opponent simple page is this your team their families', q: 'What about a team that isn\'t on GameFilmNow yet?',
      a: '{guest} {guestPay} {guestJoin}', go: ['Get your team on', STORE + 'contact.html'] },
    { id: 'obtime', cat: 'league', k: 'how long setup questions save come back finish later', q: 'How long does setup take?',
      a: 'About five minutes. It saves on this phone or computer as you go, so you can stop and come back.' },
    { id: 'obsched', cat: 'league', k: 'no schedule yet leave blank later', q: 'I don\'t have my schedule yet.',
      a: 'Leave it blank and keep going. You can send it any time after.' },
    { id: 'oblogo', cat: 'league', k: 'no logo file picture dont have image shield', q: 'I don\'t have a logo.',
      a: 'Skip it. Your team gets a simple shield with its letters until you send one.' },
    { id: 'obafter', cat: 'league', k: 'what happens after finish next sent submitted', q: 'What happens after I finish?',
      a: 'We build your team page and send each coach and helper a private link. That link is their sign-in.' },
    { id: 'contactnext', cat: 'league', k: 'after i send contact form reply when hear back', q: 'What happens after I send this?',
      a: 'A person reads it and writes back, usually within a day. Nothing is signed up or charged.' },
    { id: 'demo', cat: 'league', k: 'demo try trial test sandbox see how it works', q: 'Can I try it first?',
      a: 'Yes. The demo is a practice copy. Tap anything, nothing is real. It takes about five minutes.', go: ['Take the demo', DEMO] },
    { id: 'demoreal', cat: 'league', k: 'demo real fake pretend card saved charged leave exit', q: 'Is anything in the demo real?',
      a: 'No. It\'s a practice copy with sample teams and a pretend card. Nothing is saved or charged. The yellow bar has <b>Leave the demo</b>.' },
    { id: 'demosteps', cat: 'league', k: 'demo how long steps lessons skip minutes', q: 'How long is the demo?',
      a: 'A handful of steps, about five minutes. A bar shows how far along you are, and you can skip a step that isn\'t for you.' },
    { id: 'democall', cat: 'league', k: 'call book meeting what happens 15 minutes', q: 'What happens on the call?',
      a: 'Fifteen minutes. Bring your schedule and your roster size. You leave knowing what filming your season costs and what your team would earn.', go: ['Book the call', DEMO + '#book'] },
    { id: 'leaguesee', cat: 'league', k: 'league dashboard what can i see numbers sales teams', q: 'What can I see on the league dashboard?',
      a: 'Every team in your league: sales, passes, tickets and games. Buyers show as a first name and a last initial.', go: ['Open the dashboard', STORE + 'league.html'], who: 'league staff' },
    { id: 'leaguecoach', cat: 'league', k: 'coach activity who is posting nudge', q: 'What is Coach activity?',
      a: 'It shows which coaches are posting film and who could use a nudge.', who: 'league staff' },
    { id: 'leaguecsv', cat: 'league', k: 'download csv export spreadsheet list board meeting', q: 'Can I download a list?',
      a: 'Yes. Open <b>Purchases</b> and press <b>Download CSV</b>. It opens in any spreadsheet.', who: 'league staff' },
    { id: 'leagueadd', cat: 'league', k: 'add team division club new league set up more', q: 'How do I add teams or divisions?',
      a: 'Tell us which clubs and divisions. {league}', ticket: 'other', who: 'league coach' },

    /* ----- scouts ----- */
    { id: 'scout', cat: 'scout', k: 'scout recruit college coach access how works', q: 'How does scouting work?',
      a: 'Verified scouts get Scout Access. They can watch public players\' film and search by position. Messages always go to a parent, never to the player.', go: ['Open the Scout desk', STORE + 'scout.html'] },
    { id: 'scoutfind', cat: 'scout', k: 'find player search position team name grade', q: 'How do I find a player?',
      a: 'Pick a position or a team, or type a name. Open a player to watch their plays.', who: 'scout staff' },
    { id: 'scoutmsg', cat: 'scout', k: 'message contact reach player parent request talk', q: 'How do I reach a player?',
      a: 'Tap <b>Request contact</b>. Your note goes to the parent, never to the player. The parent decides what happens next.', who: 'scout staff' },
    { id: 'scoutverify', cat: 'scout', k: 'verify verified program check id how long approve', q: 'How do I get verified?',
      a: 'Ask for Scout Access and tell us your program. A person checks it. That takes one or two business days.', who: 'scout visitor fan staff' },
    { id: 'scoutboard', cat: 'scout', k: 'my board saved players list star save', q: 'What is My board?',
      a: 'The players you saved. Tap <b>Save</b> on any player to put them there.', who: 'scout staff' },

    /* ----- GameFilmNow staff (only staff see these) ----- */
    { id: 'staffreq', cat: 'staff', k: 'requests where help cases late answer', q: 'Where do help requests go?',
      a: 'Staff Desk, <b>Requests</b>. Late ones are on top. Answer from there and it counts as answered.', go: ['Open Requests', STORE + 'staff.html#cases'], who: 'staff' },
    { id: 'staffteam', cat: 'staff', k: 'new team set up onboard answers links', q: 'How do I set up a new team?',
      a: 'Send the coach the new team link. Their answers land under <b>Needs you now</b>. Press <b>Set up this team</b>, check it, save, then send each person their link.', who: 'staff' },
    { id: 'staffleague', cat: 'staff', k: 'league set up divisions clubs all teams at once new league build', q: 'How do I set up a whole league?',
      a: '{league}', go: ['Open Leagues', STORE + 'league-setup.html'], who: 'staff' },
    { id: 'lgroups', cat: 'staff', k: 'two groups same division red blue more than one team age group split', q: 'A division has two groups. How do I add them?',
      a: 'On the <b>Divisions</b> step, add a group to that division, like 12U Red and 12U Blue. Each group gets its own column of boxes, so a club can have a team in both.', who: 'staff' },
    { id: 'lcustom', cat: 'staff', k: 'customize one team different change single team coach link defaults', q: 'One team needs to be different. How?',
      a: 'Every team starts with what you picked for the league. Open the league, find the team and press <b>Customize</b>. That\'s also where you add its coach and send their sign-in link.', who: 'staff' },
    { id: 'lmore', cat: 'staff', k: 'add club division later after new teams more league grew', q: 'How do I add a club or a division later?',
      a: 'Open the league and add it. The boxes come back for just the new ones. Tick them and press create. The teams you already made don\'t change.', who: 'staff' },
    { id: 'lsales', cat: 'staff', k: 'two league teams play each other who gets the sales split evenly league money', q: 'Two teams in the league play each other. Who gets the sales?',
      a: 'You choose once for the league: the two teams split it evenly, or the league gets it. You can still set any single game by hand on that game\'s page.', who: 'staff' },
    { id: 'lsolo', cat: 'staff', k: 'one team not in a league on its own single team', q: 'What about one team that isn\'t in a league?',
      a: 'Don\'t build a league for it. Add the team on its own and choose <b>Not in a league</b>.', go: ['Add a team', STORE + 'team-setup.html#new'], who: 'staff' },
    { id: 'stafffilm', cat: 'staff', k: 'film cut check post pipeline whose turn', q: 'What do I do with film?',
      a: 'The <b>Film</b> tab shows every game and whose turn it is. Cut the plays in Play Cutter, add the file to the game, then check it and post it.', go: ['Open Film', STORE + 'film.html'], who: 'staff' },
    { id: 'staffname', cat: 'staff', k: 'fix customer email phone player name change', q: 'How do I fix an email or a player\'s name?',
      a: '<b>Customers:</b> find the person, press <b>Fix their info</b>, change it and save. It shows in the Audit.', go: ['Open Customers', STORE + 'staff.html#customers'], who: 'staff' },
    { id: 'staffwrong', cat: 'staff', k: 'wrong game purchase switch add remove', q: 'Someone bought the wrong game.',
      a: '<b>Customers:</b> find them, take the wrong game off and add the right one. Say why. It doesn\'t touch their card.', go: ['Open Customers', STORE + 'staff.html#customers'], who: 'staff' },
    { id: 'staffrefund', cat: 'staff', k: 'refund card money back cancelled game', q: 'How do I refund someone?',
      a: 'Take the purchase off under <b>Customers</b> so it no longer plays. That doesn\'t refund the card. The money part is still done by hand.', who: 'staff' },
    { id: 'staffaccounts', cat: 'staff', k: 'staff accounts add someone roles admin owner uploader', q: 'Who can add staff?',
      a: 'The owner and admins, under <b>Accounts</b>. Only the owner can make an admin.', who: 'staff' },
    { id: 'admingrid', cat: 'staff', k: 'schedule grid rows games admin edit cell', q: 'What is the schedule grid?',
      a: 'One row per game: teams, date, time, prices and crew. Change a cell and it saves.', who: 'staff' },
    { id: 'cutget', cat: 'staff', k: 'play cutter get download install computer mac windows first time open anyway blocked', q: 'How do I get Play Cutter on my computer?',
      a: 'Press <b>Download Play Cutter</b>, open the file from your Downloads and double-click <b>Start</b>. The first start takes a few minutes. Then its page opens by itself.', who: 'staff coach' },
    { id: 'cutfile', cat: 'staff', k: 'video file not a link mp4 drop upload no youtube', q: 'I have the video file, not a link.',
      a: 'Start Play Cutter and drop the file onto its page.', who: 'staff coach' },
    { id: 'cutstart', cat: 'staff', k: 'play cutter cant connect wont open black window start', q: 'Play Cutter says it can\'t connect.',
      a: 'Start Play Cutter on your computer first and leave its black window open. Then press <b>Open in Play Cutter</b> again.', who: 'staff coach' },
    { id: 'cutspeed', cat: 'staff', k: 'speed faster slower 2x 4x half slow motion play cutter', q: 'Can I speed the film up?',
      a: 'Yes. {cutSpeed}', who: 'staff coach' },
    { id: 'cutno', cat: 'staff', k: 'say no suggested play skip jumps ahead next play cutter', q: 'What happens when I say no to a suggested play?',
      a: '{cutNo}', who: 'staff coach' },
    { id: 'cutexport', cat: 'staff', k: 'export plays playlist json put on gamefilmnow upload add', q: 'How do the plays get onto GameFilmNow?',
      a: 'Press <b>Export plays</b>. Then open the game on the Film page and add the file called playlist.json. That part needs a staff sign-in.', who: 'staff coach' },
    { id: 'cutvoice', cat: 'staff', k: 'voice over talk record microphone commentary', q: 'Can I talk over the film?',
      a: 'Yes. Press record and talk while the game plays. Your voice goes into the clips, and the game sound steps back under you.', who: 'staff coach' },

    /* ----- something's not right, and getting help ----- */
    { id: 'broken', cat: 'fix', k: 'broken bug error not working wont doesnt work loading stuck', q: 'Something isn\'t working.',
      a: 'Refresh the page first. Still stuck? Open a request. We get the page you\'re on, so you don\'t have to explain where.', ticket: 'broken', kid: 'Refresh the page first. Still stuck? Open a request and a person helps.' },
    { id: 'buffer', cat: 'fix', k: 'buffering slow lag choppy freezing black screen video wont play quality', q: 'The video is buffering or won\'t play.',
      a: 'Get on Wi-Fi or move closer to the router. Close other apps, then refresh. On slow internet the picture gets a little softer so it keeps playing.', more: ACAD + '#fans-fix', kid: 'Get on Wi-Fi, close other apps, then refresh the page.' },
    { id: 'sound', cat: 'fix', k: 'sound audio no volume mute muted hear', q: 'There\'s no sound.',
      a: 'Tap the speaker on the player. Videos start muted on phones. Also check your phone isn\'t on silent.', kid: 1 },
    { id: 'helpperson', cat: 'fix', k: 'real person human talk someone contact support help', q: 'How do I reach a real person?',
      a: 'Tap <b>Open a request</b> and tell us what happened. A person reads every one and writes back to your email.', ticket: 'other', kid: 'Tap <b>Open a request</b> and say what happened. A person writes back to your parent.' },
    { id: 'helpfast', cat: 'fix', k: 'how fast long answer reply wait hours', q: 'How fast do you answer?',
      a: 'Usually within a few hours. A game that\'s live right now goes to the top.' },
    { id: 'stuckpage', cat: 'fix', k: 'send page stuck show you where link screenshot', q: 'Can I show you the page I\'m stuck on?',
      a: 'Yes. Open the request from the help bubble on that page. We get the page with it.', ticket: 'broken' },
    { id: 'guidework', cat: 'fix', k: 'guides how work steps course academy learn progress bar', q: 'How do the guides work?',
      a: 'Each guide is a few numbered steps with a bar across the top. Go one step at a time. Your place is saved on this phone or computer.', go: ['Open the guides', ACAD], kid: 1 },
    { id: 'skipstep', cat: 'fix', k: 'skip step not for me dont need later', q: 'Can I skip a step?',
      a: 'Yes. A step that isn\'t for everyone has <b>Skip this step</b>. You can come back to it any time.', kid: 1 },
    { id: 'cert', cat: 'fix', k: 'certificate finish quiz print name', q: 'How do I get a certificate?',
      a: 'Finish the steps and get the quick check right. Then type your name and print it or save it.' },
    { id: 'videos', cat: 'fix', k: 'how to videos watch voice short where', q: 'Where are the how-to videos?',
      a: 'In this bubble under <b>How-to videos</b>, and at the top of the guides page. Each one is a minute or two and goes step by step. Tap a step to jump to it, or tap Read it to see the words.', go: ['See the videos', ACAD + '#watch'], kid: 'In this bubble under <b>How-to videos</b>. Each one is about a minute and goes step by step. Tap a step to jump to it.' }
  ];

  /* ---------- which questions belong to which page: [what to call the page, the ids people ask there, best first] ---------- */
  var PAGES = {
    app: {
      index: ['Find a game', 'findteam gotlink noteam buy prices which'], game: ['This game', 'which rec tv pbp comments sharegame livefix payee guest'],
      account: ['Your account', 'where quick addplayer devices notify bell password signin'], team: ['The team page', 'teampass playerpass follow guest sponsor rec'],
      player: ['Player page', 'seeall profile followp shareprofile tapekeep name'], tournament: ['Tournament', 'tpass bracket which live buy'],
      watch: ['Film', 'justmine pbp nofilm tv rec'], consent: ['Set up your player', 'consent profile birthyear changemind safe'],
      coach: ['Coach tools', 'schedule addgame coachprice look invite rosterfix payee'], crm: ['Fans and emails', 'emails autoemails crm promo share$'],
      film: ['Film', 'turn posting fixfilm cutrule filmtime schedule payee'], crew: ['Your games', 'crewsend ytlink crewcall crewcam crewfix'],
      'team-setup': ['Team setup', 'whodoes plans links keepwatch look staffleague schedule'], onboard: ['Set up your team', 'obtime obsched oblogo obafter look cost'],
      league: ['League dashboard', 'leaguesee share$ leaguecoach leaguecsv leagueadd payee nobell'], scout: ['Scout desk', 'scoutfind scoutmsg scoutverify scoutboard seeall scout safe'],
      demo: ['The demo', 'demoreal demosteps democall demo cost start'], contact: ['Contact us', 'contactnext cost whofilms guest start'],
      academy: ['Guides', 'guidework skipstep cert videos'], help: ['Help', 'helpperson helpfast stuckpage signin refund'],
      admin: ['Admin', 'admingrid staffrefund staffreq payee staffleague'], staff: ['Staff Desk', 'staffreq staffteam stafffilm staffleague staffname staffwrong payee staffaccounts nobell'],
      'play-cutter': ['Play Cutter', 'cutget cutstart cutrule cutspeed cutno cutexport cutfile cutvoice'],
      'league-setup': ['League setup', 'staffleague lgroups lcustom lmore lsales lsolo guest'] },
    team: {
      index: ['Home', 'homefirst roomuse hw bell streak vote install'], 'film-room': ['Film', 'tag studyq autoplay mineonly talk likes hw'],
      plays: ['Your plays', 'tag playall lists locked clips reel'], highlights: ['My Top 20', 'tape reel spot tapecost tapekeep clips music'],
      fundraiser: ['Fundraiser', 'top20 fundwho fundlink fundparent fundsay share$'], board: ['Team board', 'boardwho boardpost boardflag manners studyq'],
      profile: ['Your profile', 'profileedit profile seeall tapekeep clips kidnotify quick'], parent: ['Parent home', 'parent scoutnote remind bell hidekid parentsee safe tapecost'],
      coach: ['Film Booth', 'booth boothq groups boothcal nopass invite fixfilm'], playbook: ['Team playbook', 'playbookuse playbookprint filmsession top20 booth promo'] }
  };
  /* on any page that isn't listed */
  var ANYWHERE = { adult: 'buy prices signin refund helpperson', kid: 'homefirst tag studyq helpperson' };

  /* ---------- reading the list ---------- */
  var STOP = ' a an the i my me do does is it to of for on in how can what when where why who we our you your get be are am with and or there this that any im its if so as at up'.split(' ');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function plain(h) { return String(h).replace(/<[^>]+>/g, ''); }
  function fact(k, kid) { var f = FACTS[k]; return f ? (kid && f[1]) || f[0] : ''; }
  function fill(t, kid) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return fact(k, kid); }); }
  function byId(id) { for (var i = 0; i < FAQ.length; i++) if (FAQ[i].id === id) return FAQ[i]; return null; }
  /* the answer as this person should read it (a player gets the player wording) */
  function ques(f, kid) { if (kid == null) kid = kidMode(); return kid && f.kq ? f.kq : f.q; }
  function ans(f, kid) { if (kid == null) kid = kidMode(); return fill(kid && typeof f.kid === 'string' ? f.kid : f.a, kid); }

  /* ---------- where they are, and who they are ---------- */
  var ME = (document.currentScript && document.currentScript.src || '').replace(/assets\/help\.js.*$/, '');
  /* a copy of the sites side by side in one folder on this computer (…/app/, …/team/) */
  var SIDE = /^(localhost|127\.)/.test(location.hostname) && location.pathname.match(/^(.*\/)(app|team|start)\/[^\/]*$/) || null;
  function where() { return SIDE && !/\/sites\/$/.test(SIDE[1]) ? SIDE[2] : window.GFNSite || 'app'; }
  function isRoom() { return document.documentElement.classList.contains('fr-shell'); }
  function kidMode() {
    if (!isRoom()) return false;
    try { if (typeof FRShell !== 'undefined' && FRShell.mode) return FRShell.mode() === 'kid'; } catch (e) {}
    var m = localStorage.getItem('gfn_fr_mode'); return m !== 'parent' && m !== 'coach' && !(window.GFNAcct && (GFNAcct.user() || {}).role === 'coach');
  }
  /* a real staff sign-in. (In the demo, staff is the Admin persona; the demo's pretend desk user doesn't count.) */
  function staffIn() { try { var s = JSON.parse(localStorage.getItem('gfn_staff') || 'null'); return !!(s && s.user); } catch (e) { return false; } }
  var WHO = { visitor: 'Visitor', fan: 'Fan', parent: 'Parent', player: 'Player', coach: 'Coach', scout: 'Scout', league: 'League director', crew: 'Camera crew', staff: 'GameFilmNow staff' };
  function role() {
    if (kidMode()) return 'player';
    var u = window.GFNAcct && GFNAcct.user ? GFNAcct.user() : null, r = u && u.role;
    if (r === 'admin' || (staffIn() && (!u || r === 'fan'))) return 'staff';
    if (!u) return 'visitor';
    if (isRoom()) return r === 'coach' || r === 'league' ? 'coach' : 'parent';
    if (r === 'player' || (u.players || []).length) return 'parent';
    return { coach: 'coach', scout: 'scout', league: 'league', crew: 'crew' }[r] || 'fan';
  }
  function inWho(f, r) { return (' ' + f.who + ' ').indexOf(' ' + r + ' ') >= 0; }
  /* may this person be shown this answer at all (search, the Help Center)? A player only gets the ones marked for players */
  function finds(f, r) { if (r === 'player') return !!f.kid; if (f.who === 'player') return false; return r === 'staff' || f.cat !== 'staff' || inWho(f, r); }
  /* is it one of theirs (what goes under "People ask here")? */
  function asks(f, r) { return finds(f, r) && (!f.who || r === 'staff' || r === 'player' || inWho(f, r)); }
  /* a link to our own store stays on the copy of the store you're already on */
  function route(h) {
    if (where() === 'app' && ME && h.indexOf(STORE) === 0) return ME + h.slice(STORE.length);
    var out = window.GFNLinks && GFNLinks.route(h) || h;
    if (SIDE && out === h) out = h.replace(STORE, SIDE[1] + 'app/').replace(ROOM, SIDE[1] + 'team/');
    return out;
  }
  function file(u) { try { return new URL(u, location.href).pathname.split('/').pop().replace(/\.html$/, '') || 'index'; } catch (e) { return ''; } }
  /* the button under an answer: not for a player unless it stays in the Film Room, and not when it only leads to the page they're on */
  function goBtn(f, cls) {
    var g = f.go; if (!g || (kidMode() && g[1].indexOf(ROOM) !== 0)) return '';
    var u = route(g[1]), same = file(u) === file(location.href) && (g[1].indexOf(ROOM) === 0) === (where() === 'team');
    if (same && u.indexOf('#') < 0) return '';
    return '<a class="' + cls + '" href="' + esc(u) + '">' + esc(g[0]) + '</a>';
  }
  function moreLink(f) { return f.more && !kidMode() ? '<a class="gh-ml" href="' + esc(route(f.more)) + '">Read the guide</a>' : ''; }

  /* the how-to video that shows this very thing being done, and the step it starts at (walk.js). A player only gets the Film Room ones */
  var WATCH = {
    findteam: ['basics', 1], gotlink: ['basics', 2], acct: ['basics', 2], where: ['basics', 3], pbp: ['basics', 3],
    addplayer: ['parent'], playerpass: ['parent', 3], room: ['parent'], consent: ['parent', 4], hidekid: ['parent', 4], birthyear: ['parent', 4],
    noteam: ['guest'], guest: ['guest'], tapecost: ['guest', 3],
    homefirst: ['player', 1], roomuse: ['player'], hw: ['player', 1], studyq: ['player', 2], tag: ['player', 3],
    tape: ['reel'], reel: ['reel'], spot: ['reel', 3], music: ['reel', 4],
    turn: ['coach', 1], posting: ['coach'], fixfilm: ['coach', 1], booth: ['coach', 3],
    crewsend: ['crew', 1], ytlink: ['crew', 1], crewcall: ['crew', 2], crewcam: ['crew', 2],
    leaguesee: ['league'], leaguecsv: ['league', 1], leaguecoach: ['league', 3],
    staffteam: ['staff'], cutrule: ['cutter', 2], cutspeed: ['cutter', 1], cutvoice: ['cutter', 4], cutexport: ['cutter', 5]
  };
  function watchBtn(f, cls) {
    var w = WATCH[f.id], W = window.GFNWalk; if (!w || !W || !W.get(w[0]) || W.all().indexOf(w[0]) < 0 || (kidMode() && ['player', 'reel'].indexOf(w[0]) < 0)) return '';
    return '<button type="button" class="' + cls + '" data-walk="' + w[0] + '"' + (w[1] ? ' data-step="' + w[1] + '"' : '') + '>▶ Watch it done</button>';
  }

  /* ---------- search: any word order, and a typo or two is fine ---------- */
  function words(t) { return String(t).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9$]+/g, ' ').split(' ').filter(Boolean); }
  function stem(w) { return w.length > 4 ? w.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '') : w; }
  function bag(t, min) { var o = {}; words(t).forEach(function (w) { if (STOP.indexOf(w) < 0 && w.length >= (min || 1)) o[stem(w)] = 1; }); return Object.keys(o); }
  /* is one word the other with a slip? Two letters swapped in a short word, one slip in a middle one, two in a long one */
  function near(a, b) {
    var la = a.length, lb = b.length, lo = Math.min(la, lb), max = lo >= 7 ? 2 : 1, i, j;
    if (lo < 4 || Math.abs(la - lb) > max || a[0] !== b[0]) return false;
    if (lo === 4 && (la !== lb || a.split('').sort().join('') !== b.split('').sort().join(''))) return false;
    var p2 = null, p = [], c;
    for (j = 0; j <= lb; j++) p[j] = j;
    for (i = 1; i <= la; i++) {
      c = [i]; var best = i;
      for (j = 1; j <= lb; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
        if (c[j] < best) best = c[j];
      }
      if (best > max) return false; p2 = p; p = c;
    }
    return p[lb] <= max;
  }
  /* 1 the word is there · .7 it starts the same (still typing) · .5 it's a slip away · 0 not there */
  function hit(w, list) {
    var best = 0, i, k;
    for (i = 0; i < list.length; i++) {
      k = list[i]; if (k === w) return 1;
      if (best < .7 && w.length >= 3 && (k.indexOf(w) === 0 || (k.length > 3 && w.length > k.length + 2 && w.indexOf(k) === 0))) best = .7;
      else if (!best && near(w, k)) best = .5;
    }
    return best;
  }
  var IDX;
  function index() {
    return IDX || (IDX = FAQ.map(function (f) { return { f: f, k: bag(f.k), q: bag(f.q + ' ' + (f.kq || '')), a: bag(plain(fill(f.a)) + ' ' + (typeof f.kid === 'string' ? plain(fill(f.kid, true)) : ''), 4) }; }));
  }
  /* rank the whole list for some words: the extra words count most, then the question, then the answer.
     o.role = who is asking (default: whoever is here) · o.here = ids that belong to the page they're on (they win a tie) */
  function search(text, n, o) {
    o = o || {}; var r = o.role || role(), here = o.here || [], ws = bag(text);
    if (!ws.length || ws.join('').length < 2) return [];
    var out = index().map(function (x) {
      if (!finds(x.f, r)) return null;
      var s = 0, got = 0;
      ws.forEach(function (w) { var k = hit(w, x.k), q = hit(w, x.q), a = w.length > 3 ? hit(w, x.a) : 0; if (k || q || a >= .7) got++; s += 3 * k + 2 * q + (a >= .7 ? a : 0); });
      if (!got || got / ws.length < .5 || s < 1.3) return null;
      s = s * (.6 + .4 * got / ws.length) * (x.f.who && r !== 'staff' && !inWho(x.f, r) ? .6 : 1) + (here.indexOf(x.f.id) >= 0 ? 1 : 0) + (x.f.who && inWho(x.f, r) ? .5 : 0);
      return { f: x.f, s: s };
    }).filter(Boolean).sort(function (a, b) { return b.s - a.s; });
    var top = out.length ? out[0].s : 0;
    return out.filter(function (x) { return x.s >= top * .34; }).slice(0, n || 5).map(function (x) { x.f._s = x.s; return x.f; });
  }

  /* ---------- for the guides: the same answers, dropped into a lesson ----------
     <div data-kb="tape reel"></div> becomes those questions and answers. GFNHelp.answer('tape') hands one back. */
  function answer(id, kid) { var f = byId(id); return f ? { id: f.id, q: ques(f, !!kid), a: ans(f, !!kid), go: f.go || null, more: f.more || null } : null; }
  function kb(box) {
    (box || document).querySelectorAll('[data-kb]').forEach(function (el) {
      var kid = el.hasAttribute('data-kid') || kidMode();
      el.innerHTML = el.getAttribute('data-kb').split(/\s+/).map(byId).filter(Boolean).map(function (f) {
        return '<div class="kb-qa"><b>' + esc(ques(f, kid)) + '</b><p>' + ans(f, kid) + '</p></div>'; }).join('');
    });
  }

  /* ---------- the Help Center: a search box, first steps for who you are, then every question by topic.
     GFNHelp.center(el), used by app/help.html. The first steps are the quick guide (quickguide.js), not a second copy. */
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
      skT(320, 44, 'After the season', 26, '#111', 800) +
      skBox(40, 72, 250, 56, '#9cf2b4', -1) + skT(165, 107, '🏈 The season', 19) +
      skBox(350, 72, 250, 56, '#ffd200', 1) + skT(475, 107, '🔒 Film Room closes', 19) +
      skA(294, 100, 346, 100) +
      skT(320, 160, 'What stays', 18, '#333', 800) +
      skBox(30, 176, 180, 76, '#7ee0ff', -1.5) + skT(120, 208, '🎬 The', 17) + skT(120, 232, 'highlight tape', 17) +
      skBox(230, 176, 180, 76, '#ffc2d8', 1) + skT(320, 208, '⭐ Plays on', 17) + skT(320, 232, 'the profile', 17) +
      skBox(430, 176, 180, 76, '#fff', -1) + skT(520, 208, '👪 Games', 17) + skT(520, 232, 'you bought', 17), 'The Film Room goes season by season. The highlight tape, the plays on the profile and the games you bought stay.'); } }
  };
  function sketch(id) { var k = SKETCH[id]; return k ? '<figure class="hc-sk"><div>' + k.s() + '</div><figcaption>' + k.t + '</figcaption></figure>' : ''; }
  function center(el, opts) {
    opts = opts || {};
    if (!document.getElementById('hcCss')) { var st = document.createElement('style'); st.id = 'hcCss';
      st.textContent = '.hc-s{position:relative;margin:0 0 1.4rem}.hc-s input{width:100%;box-sizing:border-box;font:inherit;font-size:1.05rem;min-height:56px;padding:.9rem 1.1rem .9rem 3rem;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:inherit}.hc-s input:focus{outline:none;border-color:#ffd200;box-shadow:0 0 0 3px rgba(255,210,0,.2)}.hc-s span{position:absolute;left:1.1rem;top:50%;transform:translateY(-50%);font-size:1.1rem;opacity:.7}' +
        '.hc-h{font-size:.82rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.65;margin:1.8rem 0 .7rem}' +
        '.hc-roles,.hc-cats{display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.9rem}.hc-roles button,.hc-cats button{all:unset;box-sizing:border-box;cursor:pointer;min-height:44px;display:inline-flex;align-items:center;padding:.4rem .9rem;border-radius:999px;border:1px solid rgba(255,255,255,.16);font-weight:700;font-size:.92rem}.hc-roles button:focus-visible,.hc-cats button:focus-visible{outline:2px solid #ffd200}.hc-roles button.on{border-color:#ffd200;color:#ffd200;background:rgba(255,210,0,.1)}' +
        '.hc-cats button{border-color:transparent;opacity:.8}.hc-cats button.on{opacity:1;border-color:rgba(255,255,255,.28);background:rgba(255,255,255,.06)}' +
        '.hc-q details{border:1px solid rgba(255,255,255,.1);border-radius:12px;margin-bottom:.5rem;background:rgba(255,255,255,.03)}.hc-q summary{cursor:pointer;min-height:52px;box-sizing:border-box;padding:.85rem 1rem;font-weight:700;font-size:1rem;list-style:none;display:flex;gap:.6rem;justify-content:space-between;align-items:center}.hc-q summary::-webkit-details-marker{display:none}.hc-q summary::after{content:"+";opacity:.6;font-weight:400;font-size:1.3rem;line-height:1}.hc-q details[open] summary::after{content:"–"}' +
        '.hc-q details>div{padding:0 1rem 1rem;font-size:1rem;line-height:1.6;color:rgba(255,255,255,.86)}.hc-q mark{background:rgba(255,210,0,.25);color:inherit;border-radius:3px}' +
        '.hc-act{display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;margin-top:.8rem}.hc-act a,.hc-act button{all:unset;box-sizing:border-box;cursor:pointer;min-height:44px;display:inline-flex;align-items:center;font-weight:800;font-size:.95rem;color:#ffd200}.hc-act a:focus-visible,.hc-act button:focus-visible{outline:2px solid #fff;border-radius:8px}.hc-act .hc-go{padding:.4rem 1rem;border-radius:10px;background:#ffd200;color:#0a0a0c}.hc-act .gh-ml{color:#ffd200;text-decoration:underline;text-underline-offset:3px}' +
        '.hc-sks{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:1rem;margin:0 0 .4rem}.hc-sk{margin:0}.hc-sk>div{transform:rotate(-.6deg);filter:drop-shadow(4px 5px 0 rgba(0,0,0,.35))}.hc-sk:nth-child(2n)>div{transform:rotate(.7deg)}.hc-sk figcaption{font-size:.84rem;opacity:.75;margin-top:.45rem;text-align:center;font-weight:700}' +
        '.hc-q .hc-sk{max-width:520px;margin:.8rem 0 .3rem}' +
        '.hc-none{padding:1rem;border:1px dashed rgba(255,255,255,.2);border-radius:12px;font-size:1rem}.hc-none button{all:unset;cursor:pointer;color:#ffd200;font-weight:800;min-height:44px;display:inline-flex;align-items:center}';
      document.head.appendChild(st); }
    var r = role(), cat = 'all', q = '', Q = window.GFNQuick;
    var who = opts.role && Q && Q.has(opts.role) ? opts.role : Q ? Q.role() : '';
    var cats = CATS.filter(function (c) { return FAQ.some(function (f) { return f.cat === c[0] && finds(f, r); }); });
    el.innerHTML = '<div class="hc-s"><span>🔎</span><input type="search" placeholder="Type your question" aria-label="Search help" data-q></div>' +
      '<div data-guide></div><div data-pics></div><div class="hc-h">Questions and answers</div><div class="hc-cats" data-cats></div><div class="hc-q" data-list></div>';
    function guide() {
      var g = el.querySelector('[data-guide]');
      if (q || !Q) { g.innerHTML = ''; return; }
      g.innerHTML = '<div class="hc-h" style="margin-top:0">First steps. Who are you?</div><div class="hc-roles">' + Q.roles().map(function (k) { return '<button type="button" data-r="' + k[0] + '" class="' + (k[0] === who ? 'on' : '') + '" aria-pressed="' + (k[0] === who) + '">' + esc(k[1]) + '</button>'; }).join('') + '</div>' +
        '<div data-quick-guide data-role="' + who + '"></div>';
      Q.fill(g);
      g.querySelectorAll('[data-r]').forEach(function (b) { b.onclick = function () { who = b.dataset.r; guide(); }; });
    }
    function hi(t) { if (!q) return t; var ws = words(q).filter(function (w) { return w.length > 2 && STOP.indexOf(w) < 0; }); if (!ws.length) return t;
      return t.replace(/(<[^>]+>)|([^<]+)/g, function (m, tag, txt) { return tag || txt.replace(new RegExp('\\b(' + ws.join('|') + ')', 'gi'), '<mark>$1</mark>'); }); }
    function list() {
      var items = q ? search(q, 8, { role: r }) : FAQ.filter(function (f) { return finds(f, r) && (cat === 'all' || f.cat === cat); });
      el.querySelector('[data-cats]').innerHTML = q ? '' : '<button type="button" data-c="all" class="' + (cat === 'all' ? 'on' : '') + '">All</button>' + cats.map(function (c) { return '<button type="button" data-c="' + c[0] + '" class="' + (cat === c[0] ? 'on' : '') + '">' + c[1] + '</button>'; }).join('');
      el.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { cat = b.dataset.c; list(); }; });
      el.querySelector('[data-list]').innerHTML = items.length ? items.map(function (f, n) {
        var act = goBtn(f, 'hc-go') + watchBtn(f, 'hc-w') + moreLink(f) + (f.ticket ? '<button type="button" data-tk="' + f.ticket + '">Open a request</button>' : '');
        return '<details id="q-' + f.id + '"' + (q && n === 0 ? ' open' : '') + '><summary>' + hi(esc(f.q)) + '</summary><div>' + hi(ans(f, false)) + (f.pic ? sketch(f.pic) : '') + (act ? '<div class="hc-act">' + act + '</div>' : '') + '</div></details>'; }).join('')
        : '<div class="hc-none">No answer for that yet. <button type="button" data-ask>Send it to a person</button></div>';
      var a = el.querySelector('[data-ask]'); if (a) a.onclick = function () { GFNHelp.ticket(guess(q), q); };
      el.querySelectorAll('[data-tk]').forEach(function (b) { b.onclick = function () { GFNHelp.ticket(b.dataset.tk); }; });
    }
    function pics() { el.querySelector('[data-pics]').innerHTML = q ? '' : '<div class="hc-h">How it works, in pictures</div><div class="hc-sks">' + ['watch', 'safe', 'money', 'season'].map(sketch).join('') + '</div>'; }
    var qi = el.querySelector('[data-q]'), tm;
    qi.oninput = function () { clearTimeout(tm); tm = setTimeout(function () { q = qi.value.trim(); guide(); pics(); list(); }, 120); };
    var start = new URLSearchParams(location.search).get('q'); if (start) { qi.value = start; q = start; }
    guide(); pics(); list();
    var one = (location.hash.match(/^#q-([\w$-]+)$/) || [])[1], d = one && document.getElementById('q-' + one); if (d) { d.open = true; setTimeout(function () { d.scrollIntoView({ block: 'center' }); }, 60); }
  }

  /* ============================================================
     The bubble. Tap it (or press ?) and it opens on the page you're on:
       1. a search box: answers show up as you type
       2. walk me through this page
       3. what people ask on this page (for who you are)
       4. how-to videos · open a request
     Nothing found? The request opens already filled in: the page, who they
     are and what they typed. They only press Send.
     Inside the player app there is no store talk, and a player's request
     always goes to a parent's email.
     ============================================================ */
  function page() {
    var n = file(location.href), p = (PAGES[where()] || {})[n], r = role(), kid = r === 'player';
    var own = (p ? p[1].split(' ') : []).map(byId).filter(function (f) { return f && asks(f, r); }), L = own.slice(0, 6);
    if (L.length < 4) ANYWHERE[kid ? 'kid' : 'adult'].split(' ').map(byId).forEach(function (f) { if (f && L.length < 5 && L.indexOf(f) < 0 && finds(f, r)) L.push(f); });
    return { name: p ? p[0] : (document.title.split(/ [—·|] /)[0] || 'This page'), faq: L, own: own.length, ids: p ? p[1].split(' ') : [], role: r };
  }

  /* why someone opens a request: [id, button, what we ask, kind on the Staff Desk] */
  var WHY = [['refund', 'Refund', 'Which game, and what happened?', 'buy'], ['wrong', 'Wrong game', 'Which game did you buy, and which one did you want?', 'buy'],
    ['broken', 'Something\'s not working', 'What were you trying to do, and what happened?', 'help'], ['signin', 'Can\'t sign in', 'What do you see when you try?', 'help'], ['other', 'Something else', 'How can we help?', 'help']];
  var KIDWHY = ['broken', 'signin', 'other'];
  /* which reason fits what they typed */
  function guess(t) {
    t = String(t || '').toLowerCase();
    var w = /refund|money back|charged|double|cancel/.test(t) ? 'refund' : /wrong game|wrong team|wrong one|by mistake|meant to buy/.test(t) ? 'wrong' : /sign in|signin|log ?in|password|locked out/.test(t) ? 'signin' : /not working|doesn.?t work|won.?t|broken|error|stuck|black|buffer|freez|no sound/.test(t) ? 'broken' : 'other';
    return kidMode() && KIDWHY.indexOf(w) < 0 ? 'other' : w;
  }

  var root, body, foot, log = [], typed = '';
  function note(by, text) { log.push({ by: by, text: String(text).slice(0, 600) }); if (log.length > 20) log.shift(); }
  var ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#ffd200"/><path d="M9.6 8.6c.2-1.3 1.2-2 2.5-2 1.4 0 2.4.8 2.4 2 0 1.7-2.2 1.8-2.2 3.3" fill="none" stroke="#0a0a0c" stroke-width="1.7" stroke-linecap="round"/><circle cx="12.3" cy="14.2" r="1.05" fill="#0a0a0c"/></svg>';
  var LENS = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  function css() {
    var s = document.createElement('style'), F = 'Inter,system-ui,-apple-system,sans-serif';
    s.textContent = '.gh-fab{all:unset;box-sizing:border-box;position:fixed;right:16px;bottom:16px;z-index:297;cursor:pointer;display:flex;align-items:center;gap:.5rem;min-height:46px;padding:.6rem 1rem .6rem .8rem;border-radius:999px;background:#141418;color:#fff;border:1px solid #3a3b45;font:800 .95rem/1 ' + F + ';box-shadow:0 8px 22px rgba(0,0,0,.45)}.gh-fab:hover,.gh-fab:focus-visible{border-color:#ffd200}' +
      '@media(max-width:760px){.gh-fab{width:50px;height:50px;padding:0;justify-content:center;right:12px;bottom:12px}.gh-fab span{display:none}}html.fr-shell .gh-fab{bottom:calc(86px + env(safe-area-inset-bottom))}@media(min-width:940px){html.fr-shell .gh-fab{bottom:18px}}' +
      '.gh-root,.gh-root *{box-sizing:border-box}.gh-root{position:fixed;right:16px;bottom:78px;z-index:9992;width:min(392px,calc(100vw - 24px));max-height:min(660px,calc(100dvh - 100px));display:none;flex-direction:column;background:#141418;color:#fff;border:1px solid #2a2b33;border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.65);font:400 16px/1.5 ' + F + ';overflow:hidden;text-align:left}' +
      'html.fr-shell .gh-root{bottom:calc(144px + env(safe-area-inset-bottom));max-height:min(640px,calc(100dvh - 170px))}@media(min-width:940px){html.fr-shell .gh-root{bottom:76px;max-height:min(660px,calc(100dvh - 100px))}}@media(max-width:760px){.gh-root{right:12px;bottom:70px}}' +
      'html.gfn-demo .gh-fab,html.gfn-demo .gh-root{right:auto;left:16px}@media(min-width:940px){html.fr-shell.gfn-demo .gh-fab,html.fr-shell.gfn-demo .gh-root{left:104px}}@media(max-width:760px){html.gfn-demo .gh-fab,html.gfn-demo .gh-root{left:12px}}html:has(.fr-sheet.open,.nav-links.open) .gh-fab,html:has(.fr-sheet.open,.nav-links.open) .gd-fab{visibility:hidden}' +
      '.gh-root.open{display:flex}:where(.gh-root) button{font:inherit}.gh-root [hidden]{display:none!important}' +
      '.gh-h{display:flex;align-items:center;gap:.4rem;padding:.6rem .6rem .5rem 1rem}.gh-h div{flex:1;min-width:0}.gh-h b{display:block;font:400 1.35rem/1.1 Anton,"Arial Narrow",Impact,sans-serif;text-transform:uppercase;letter-spacing:.02em}.gh-h small{display:block;color:#a3a9b5;font-size:.84rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.gh-h button{all:unset;cursor:pointer;width:44px;height:44px;border-radius:10px;display:grid;place-items:center;color:#a3a9b5;font-size:1.15rem;flex:none}.gh-h button[data-back]{margin-left:-.6rem}.gh-h button:hover,.gh-h button:focus-visible{background:#22232b;color:#fff}' +
      '.gh-b{flex:1;min-height:0;overflow-y:auto;padding:.2rem 1rem 1rem;overscroll-behavior:contain}' +
      '.gh-s{position:relative;margin:0 0 .7rem}.gh-s svg{position:absolute;left:.85rem;top:50%;transform:translateY(-50%);color:#a3a9b5;pointer-events:none}.gh-s input{width:100%;height:50px;background:#0a0a0c;border:1px solid #3a3b45;color:#fff;border-radius:12px;padding:0 .9rem 0 2.7rem;font:inherit;font-size:16px;-webkit-appearance:none;appearance:none}.gh-s input::placeholder{color:#8c92a0}.gh-s input:focus{outline:2px solid #ffd200;outline-offset:-1px}.gh-s input::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none;height:18px;width:18px;cursor:pointer;background:linear-gradient(45deg,transparent 45%,#a3a9b5 45%,#a3a9b5 55%,transparent 55%),linear-gradient(-45deg,transparent 45%,#a3a9b5 45%,#a3a9b5 55%,transparent 55%)}' +
      '.gh-two{display:flex;gap:.5rem;margin:.9rem 0 0}.gh-two button{all:unset;box-sizing:border-box;cursor:pointer;flex:1;min-height:56px;padding:.6rem .8rem;border:1px solid #3a3b45;border-radius:12px;font-weight:700;font-size:.97rem;line-height:1.3}.gh-two small{display:block;font-weight:400;font-size:.8rem;color:#a3a9b5;margin-top:.1rem}.gh-two button:hover,.gh-two button:focus-visible{border-color:#ffd200}' +
      '.gh-walk{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:.75rem;width:100%;min-height:56px;padding:.7rem 1rem;border-radius:12px;background:#ffd200;color:#0a0a0c;font-weight:800;line-height:1.3}.gh-walk span{flex:1}.gh-walk small{display:block;font-weight:600;font-size:.82rem;opacity:.75}.gh-walk:hover{background:#ffdf4d}.gh-walk:focus-visible{outline:3px solid #fff}' +
      '.gh-t{margin:1rem 0 .1rem;font-size:.84rem;font-weight:700;color:#a3a9b5}.gh-l{border-top:1px solid #2a2b33}.gh-l button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;gap:.7rem;align-items:center;width:100%;min-height:50px;padding:.6rem .1rem;border-bottom:1px solid #2a2b33;font-weight:600;font-size:1rem;line-height:1.35}.gh-l button:after{content:"›";margin-left:auto;color:#ffd200;font-size:1.3rem;line-height:1}.gh-l button:hover,.gh-l button:focus-visible{color:#ffd200}.gh-l button.gh-p{color:#ffd200;font-weight:700}' +
      '.gh-none{margin:.2rem 0 .8rem;font-size:1rem}.gh-all{display:inline-flex;align-items:center;min-height:44px;margin-top:.3rem;color:#ffd200;font-weight:700;font-size:.95rem}' +
      '.gh-a h3{margin:.2rem 0 .5rem;font:700 1.12rem/1.3 ' + F + ';letter-spacing:0;text-transform:none;color:#fff}.gh-a p{margin:0;font-size:1rem;line-height:1.55;color:#e6e8ee}.gh-a p b{color:#fff}' +
      '.gh-acts{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1rem;margin-top:.9rem}.gh-acts:empty{display:none}.gh-w{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;min-height:48px;padding:.5rem 1rem;border-radius:12px;border:1.5px solid #ffd200;color:#ffd200;font-weight:800;font-size:.95rem}.gh-w:hover{background:rgba(255,210,0,.12)}.gh-w:focus-visible{outline:3px solid #fff}.gh-ml{display:inline-flex;align-items:center;min-height:44px;color:#ffd200;font-weight:700;font-size:.95rem;text-decoration:underline;text-underline-offset:3px}' +
      '.gh-go{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-height:48px;background:#ffd200;color:#0a0a0c;font-weight:800;font-size:1rem;padding:.55rem 1.1rem;border-radius:12px;text-align:center}.gh-go:hover{background:#ffdf4d}.gh-go:focus-visible{outline:3px solid #fff}.gh-go[disabled]{opacity:.6}' +
      '.gh-c{display:flex;flex-wrap:wrap;gap:.5rem;margin:1.1rem 0 .2rem;padding-top:1rem;border-top:1px solid #2a2b33}.gh-c button,.gh-why button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;min-height:44px;font-size:.95rem;font-weight:700;padding:.4rem .9rem;border-radius:10px;border:1px solid #3a3b45}.gh-c button:hover,.gh-c button:focus-visible,.gh-why button:hover,.gh-why button:focus-visible{border-color:#ffd200;color:#ffd200}' +
      '.gh-why{display:flex;flex-wrap:wrap;gap:.4rem;margin:.1rem 0 1rem}.gh-why button[aria-pressed=true]{background:#ffd200;color:#0a0a0c;border-color:#ffd200}' +
      '.gh-form input,.gh-form textarea{width:100%;min-width:0;background:#0a0a0c;border:1px solid #3a3b45;color:#fff;border-radius:10px;padding:.7rem .8rem;font:inherit;font-size:16px}.gh-form input{height:48px}.gh-form input:focus,.gh-form textarea:focus{outline:2px solid #ffd200;outline-offset:-1px}' +
      '.gh-form{display:grid;gap:.8rem}.gh-form label{display:grid;gap:.3rem;font-weight:700;font-size:.95rem}.gh-form textarea{min-height:96px;resize:vertical}.gh-form small{color:#a3a9b5;font-size:.82rem;font-weight:400}.gh-err{color:#ff8f8f;font-size:.95rem;min-height:0}.gh-err:empty{display:none}' +
      '.gh-meta{margin:0;padding:.6rem .8rem;border-radius:10px;background:#1b1c23;display:grid;gap:.25rem;font-size:.92rem}.gh-meta div{display:flex;gap:.6rem}.gh-meta dt{flex:none;width:4.6rem;color:#a3a9b5}.gh-meta dd{margin:0;font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.gh-join{padding:.15rem 1rem .25rem;border-top:1px solid #2a2b33;font-size:.88rem;color:#a3a9b5}.gh-join a{color:#ffd200;font-weight:700;display:inline-flex;align-items:center;min-height:44px}' +
      '.gh-vids{display:grid;gap:.5rem}.gh-vids button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:.75rem;width:100%;padding:.45rem;border:1px solid #3a3b45;border-radius:12px}.gh-vids button:hover,.gh-vids button:focus-visible{border-color:#ffd200}.gh-vids img{flex:none;width:104px;aspect-ratio:16/9;object-fit:cover;border-radius:8px;background:#000}.gh-vids b{display:block;line-height:1.25}.gh-vids small{display:block;color:#a3a9b5;font-size:.82rem;line-height:1.35;margin-top:.1rem}.gh-v{width:100%;aspect-ratio:16/9;background:#000;border-radius:12px;display:block;margin-bottom:.8rem}';
    document.head.appendChild(s);
  }

  function head(t, sub, back) {
    var h = root.querySelector('.gh-h'); h.innerHTML = (back ? '<button type="button" data-back aria-label="Back">←</button>' : '') + '<div><b>' + t + '</b><small>' + esc(sub || '') + '</small></div><button type="button" data-x aria-label="Close help">✕</button>';
    h.querySelector('[data-x]').onclick = close; if (back) h.querySelector('[data-back]').onclick = function () { home(true); };
  }
  function join(on) { foot.style.display = on && !isRoom() && !/\/contact(\.html)?$/.test(location.pathname) ? '' : 'none'; }
  function rows(L) { return L.map(function (f) { return '<button type="button" data-q="' + f.id + '">' + esc(ques(f)) + '</button>'; }).join(''); }
  function wire(box) { box.querySelectorAll('[data-q]').forEach(function (x) { x.onclick = function () { show(byId(x.dataset.q)); }; }); }

  /* ---------- the first screen ---------- */
  function home(keep) {
    var p = page(), n = window.GFNTips ? GFNTips.count() : 0, kid = kidMode();
    if (keep !== true) typed = '';
    head('Need a hand?', 'You\'re on: ' + p.name); join(true);
    body.innerHTML = '<form class="gh-s" role="search">' + LENS + '<input type="search" enterkeyhint="search" autocomplete="off" placeholder="Type your question" aria-label="Type your question" value="' + esc(typed) + '"></form><div data-res aria-live="polite"></div>' +
      '<div data-home>' + (n ? '<button type="button" class="gh-walk" data-walk><span>Walk me through this page<small>' + n + (n === 1 ? ' step' : ' steps') + '</small></span>→</button>' : '') +
      (p.faq.length ? '<p class="gh-t">People ask here</p><div class="gh-l">' + rows(p.faq) + '</div>' : '') +
      '<div class="gh-two"><button type="button" data-basics>How-to videos<small>Short, with a voice</small></button><button type="button" data-ticket>Open a request<small>' + (kid ? 'A person helps' : 'A person writes back') + '</small></button></div>' +
      (kid ? '' : '<a class="gh-all" href="' + esc(route(STORE + 'help.html')) + '">Every question and answer →</a>') + '</div>';
    var w = body.querySelector('[data-walk]'); if (w) w.onclick = function () { close(); GFNTips.replay(); };
    body.querySelector('[data-basics]').onclick = basics;
    body.querySelector('[data-ticket]').onclick = function () { ticket(); };
    wire(body);
    var f = body.querySelector('.gh-s'), i = f.querySelector('input'), res = body.querySelector('[data-res]'), hm = body.querySelector('[data-home]'), found = [];
    function find() {
      typed = i.value.trim(); found = typed.length > 1 ? search(typed, 6, { role: p.role, here: p.ids }) : [];
      hm.hidden = typed.length > 1;
      if (typed.length < 2) { res.innerHTML = ''; return; }
      res.innerHTML = found.length ? '<div class="gh-l">' + rows(found) + '<button type="button" class="gh-p" data-person>None of these. Ask a person</button></div>'
        : '<p class="gh-none">No answer for that yet. Send it to us and a person writes back' + (kid ? ' to your parent.' : '.') + '</p><button type="button" class="gh-go" data-person>Send it to a person</button>';
      wire(res); res.querySelector('[data-person]').onclick = function () { note('them', typed); ticket(guess(typed), typed); };
    }
    i.oninput = find;
    f.onsubmit = function (e) { e.preventDefault(); find(); if (typed.length < 2) return i.focus(); note('them', typed); if (found.length) show(found[0]); else ticket(guess(typed), typed); };
    if (typed) find();
    body.scrollTop = 0;
  }

  /* ---------- one answer ---------- */
  function show(f) {
    if (!f) return home();
    head('Need a hand?', 'You\'re on: ' + page().name, true); join(false);
    var a = ans(f), asked = typed;
    note('them', ques(f)); note('helper', plain(a));
    body.innerHTML = '<div class="gh-a"><h3>' + esc(ques(f)) + '</h3><p>' + a + '</p><div class="gh-acts">' + goBtn(f, 'gh-go') + watchBtn(f, 'gh-w') + moreLink(f) + '</div></div>' +
      '<div class="gh-c">' + (f.ticket ? '<button type="button" data-tk>Open a request</button><button type="button" data-ok>That helped</button>' : '<button type="button" data-ok>That helped</button><button type="button" data-tk>Ask a person</button>') + '</div>';
    body.querySelector('[data-ok]').onclick = function () { home(); };
    body.querySelector('[data-tk]').onclick = function () { ticket(f.ticket || guess(asked), asked); };
    body.scrollTop = 0;
  }
  /* GFNHelp.ask('…'): open on what they asked. One clear answer → show it. Nothing → the request, filled in */
  function ask(text) {
    typed = String(text || '').trim(); if (!typed) return home();
    var p = page(), L = search(typed, 6, { role: p.role, here: p.ids }); note('them', typed);
    if (!L.length) return ticket(guess(typed), typed);
    var bare = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
    if (bare(ques(L[0])) === bare(typed) || (L[0]._s >= 4 && (L.length < 2 || L[0]._s >= L[1]._s * 1.4))) return show(L[0]);   // the question itself, or one clear winner
    home(true);
  }

  /* ---------- how-to videos: the ones for this person ---------- */
  function basics() {
    var W = window.GFNWalk, kid = kidMode();
    head('How-to videos', 'I\'ll walk you through it, step by step', true); join(true);
    if (!W) { body.innerHTML = kid ? '<p class="gh-none">The videos aren\'t here right now. Try again in a minute.</p>' : '<video class="gh-v" controls playsinline preload="metadata" poster="' + esc(route(STORE + 'assets/walk/basics.jpg')) + '" src="' + esc(route(STORE + 'assets/walk/basics.mp4')) + '"></video>'; }
    else {
      var ids = W.mine().filter(function (id) { return W.all().indexOf(id) >= 0; });
      if (kid) ids = ['player', 'reel'].filter(function (id) { return W.get(id); });   // a player gets the Film Room ones, never the store or the parent ones
      else if (isRoom()) ids = ids.filter(function (id) { return id !== 'basics'; }).concat(['basics']);
      body.innerHTML = '<div class="gh-vids">' + ids.map(function (id) { var v = W.get(id); return '<button type="button" data-walk="' + id + '"><img alt="" loading="lazy" src="' + esc(W.poster(id, true)) + '"><span><b>' + esc(v.t) + '</b><small>' + esc(v.len) + ' · ' + esc(v.d) + '</small></span></button>'; }).join('') + '</div>' +
        (kid ? '' : '<a class="gh-all" href="' + esc(route(STORE + 'academy.html#watch')) + '">See every video →</a>');
    }
    var L = (kid ? 'homefirst tag studyq' : 'gotlink buy where sharegame').split(' ').map(byId).filter(function (f) { return f && finds(f, role()); });
    if (L.length) { body.insertAdjacentHTML('beforeend', '<p class="gh-t">Good to know</p><div class="gh-l">' + rows(L) + '</div>'); wire(body); }
    body.scrollTop = 0;
  }

  /* ---------- open a request ---------- */
  function mask(e) { var p = String(e).split('@'); return p.length < 2 ? '' : p[0].slice(0, 1) + '•••@' + p[1]; }
  function ticket(why, msg, email) {
    var kid = kidMode(), acct = window.GFNAcct && GFNAcct.user ? GFNAcct.user() : null, list = WHY.filter(function (w) { return !kid || KIDWHY.indexOf(w[0]) >= 0; }), p = page();
    if (!list.some(function (x) { return x[0] === why; })) why = 'other';
    var w = list.filter(function (x) { return x[0] === why; })[0], me = typeof FR !== 'undefined' && FR && FR.me || {};
    var nm = kid ? (me.slug && !me.coach ? String(me.name || '').split(' ')[0] : '') : acct ? acct.name : '', em = email || (acct ? acct.email : ''), through = kid && !email && acct && acct.email;
    head('Open a request', 'A person reads every one', true); join(false);
    body.innerHTML = '<div class="gh-why" role="group" aria-label="What\'s it about?">' + list.map(function (x) { return '<button type="button" data-w="' + x[0] + '" aria-pressed="' + (x[0] === why) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div><div data-f></div>';
    var f = document.createElement('form'); f.className = 'gh-form'; f.noValidate = true;
    f.innerHTML = '<label>' + esc(w[2]) + '<textarea name="message">' + esc(msg || '') + '</textarea></label>' +
      '<dl class="gh-meta" aria-label="Sent with your request"><div><dt>Page</dt><dd>' + esc(p.name) + '</dd></div><div><dt>You are</dt><dd>' + esc(WHO[p.role]) + '</dd></div></dl>' +
      '<label>' + (kid ? 'Your first name' : 'Your name') + '<input name="name" autocomplete="' + (kid ? 'off' : 'name') + '" value="' + esc(nm) + '"></label>' +
      (through ? '<input type="hidden" name="email" value="' + esc(em) + '"><small>We write back to your parent at ' + esc(mask(em)) + '. Never to you.</small>'
        : '<label>' + (kid ? 'Your parent\'s email' : 'Email') + '<input name="email" type="email" inputmode="email" autocomplete="' + (kid ? 'off' : 'email') + '" value="' + esc(em) + '">' + (kid ? '<small>We write back to your parent, never to you.</small>' : '') + '</label>') +
      '<input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true"><div class="gh-err" role="alert"></div><button class="gh-go">Send it</button>';
    body.querySelector('[data-f]').appendChild(f);
    body.querySelectorAll('[data-w]').forEach(function (b) { b.onclick = function () { ticket(b.dataset.w, f.message.value || msg, email || (through ? '' : f.email.value)); }; });
    body.scrollTop = 0; if (!msg && !('ontouchstart' in window)) f.message.focus({ preventScroll: true });
    f.onsubmit = function (e) {
      e.preventDefault(); var er = f.querySelector('.gh-err'), btn = f.querySelector('.gh-go'), o = {}; new FormData(f).forEach(function (v, k) { o[k] = String(v).trim(); });
      if (o.message.length < 3) { er.textContent = 'Tell us what happened first.'; f.message.focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(o.email)) { er.textContent = kid ? 'Add your parent\'s email so we can answer.' : 'Add your email so we can answer.'; if (f.email.focus) f.email.focus(); return; }
      o.page = new URLSearchParams(location.search).get('page') || location.href.split('#')[0]; o.kind = w[3]; o.topic = w[1]; o.transcript = log;
      o.who = kid ? 'Player (parent email)' : WHO[p.role];
      er.textContent = ''; btn.disabled = true; btn.textContent = 'Sending…';
      GFNApi.call('/cases', { body: o }).then(function (r) {
        head('Got it', 'Request ' + r.id, true); join(true); typed = '';
        body.innerHTML = '<p class="gh-none">Your request number is <b>' + esc(r.id) + '</b>. We\'ll write back to <b>' + esc(through ? 'your parent' : o.email) + '</b>.</p><button type="button" class="gh-go" data-ok>Back to the page</button>'; body.querySelector('[data-ok]').onclick = close;
      }, function (x) { btn.disabled = false; btn.textContent = 'Send it'; er.textContent = x && x.message || 'That didn\'t send. Try again.'; });
    };
  }

  function open(then) { if (window.GFNTips) GFNTips.close(); root.classList.add('open'); if (typeof then === 'function') then(); else home(); }
  function close() { root.classList.remove('open'); var v = body.querySelector('video'); if (v) v.pause(); var b = document.querySelector('.gh-fab'); if (b) b.focus({ preventScroll: true }); }
  /* a page marked a spot for the quick guide (<div data-quick-guide>) but didn't bring quickguide.js: fetch it from next to this file */
  var SELF = document.currentScript && document.currentScript.src || '';
  function quick() {
    if (window.GFNQuick || !/help\.js/.test(SELF) || !document.querySelector('[data-quick-guide]') || document.querySelector('script[data-kit="quickguide.js"]')) return;
    var s = document.createElement('script'); s.src = SELF.replace(/help\.js/, 'quickguide.js'); s.setAttribute('data-kit', 'quickguide.js'); document.head.appendChild(s);
  }
  function build() {
    if (document.querySelector('.gh-fab') || /\/cutter\//.test(location.pathname)) return;
    if (!window.GFNApi) { setTimeout(build, 200); return; }
    quick(); setTimeout(quick, 1500);
    css();
    var fab = document.createElement('button'); fab.type = 'button'; fab.className = 'gh-fab'; fab.innerHTML = ICON + '<span>Help</span>'; fab.setAttribute('aria-label', 'Help with this page'); fab.title = 'Help (press ?)';
    root = document.createElement('div'); root.className = 'gh-root'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Help');
    root.innerHTML = '<div class="gh-h"></div><div class="gh-b"></div><div class="gh-join">Want your team on GameFilmNow? <a href="' + esc(route(STORE + 'contact.html')) + '">Contact us for more info</a></div>';
    body = root.querySelector('.gh-b'); foot = root.querySelector('.gh-join');
    document.body.appendChild(fab); document.body.appendChild(root);
    fab.onclick = function () { if (root.classList.contains('open')) close(); else open(); };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && root.classList.contains('open')) return close();
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !e.target.isContentEditable) { e.preventDefault(); if (root.classList.contains('open')) close(); else open(); }
    });
    Object.assign(window.GFNHelp, { open: open, close: close, basics: function () { open(basics); }, ticket: function (why, msg, email) { open(function () { ticket(why, msg, email); }); },
      human: function (msg, email) { open(function () { ticket(/password|sign in/i.test(msg || '') ? 'signin' : guess(msg), msg, email); }); }, ask: function (q) { open(function () { ask(q); }); },
      show: function (id) { open(function () { show(byId(id)); }); } });
    if (/[?&]help=1/.test(location.search)) open(); else if (/[?&]welcome=1/.test(location.search)) open(basics);
  }
  window.GFNHelp = { open: function () {}, faq: FAQ, cats: CATS, facts: FACTS, pages: PAGES, search: search, center: center, answer: answer, kb: kb, role: role, who: WHO, here: page, fact: fact,
    guides: {} };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
