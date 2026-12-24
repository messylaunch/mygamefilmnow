/* ============================================================
   GameFilmNow — page walkthroughs (same file in start/, app/, team/; loaded by demo.js)

   A few little cards that point at the parts of a page that matter.
   They NEVER start by themselves. Someone asks for one:
     • Help bubble → "Walk me through this page"
     • the demo course → "Show me"

   Add a page: push { id, path: /regex/, site, steps: [[selector, title, text], …] }.
   A step whose element isn't on the page is skipped.
   ============================================================ */
(function () {
  if (window.GFNTips) return;
  var TIPS = [
    { id: 'store-home', path: /\/(index\.html)?$/, site: 'app', steps: [
      ['#q', 'Find your team', 'Type a team, town, league or player.'],
      ['#chips', 'Narrow it down', 'Live this week, recordings, teams or tournaments.'],
      ['.game-card', 'Open a game', 'Tap any game to see the date, the price and how to watch.'],
      ['.nav-toggle, .nav-links', 'The menu', 'Your games and your account live here once you sign in.'] ] },
    { id: 'game', path: /\/game\.html$/, steps: [
      ['.stage-bg, #fullGame, #liveBox', 'Watch right here', 'Once you buy, the game plays on this page. It stays in My games too.'],
      ['.product.featured, .product:not(.disabled)', 'Pick what you want', 'Live, the full recording, or both. A Team Pass covers every game of the season.'],
      ['.fg-list-panel', 'Every play', 'Tap a play to jump right to it.'],
      ['#cmForm', 'Say something kind', 'Cheer for every kid, on both teams. Unkind comments come down.'] ] },
    { id: 'account', path: /\/account\.html$/, steps: [
      ['[data-filmstatus] .fs-c', 'Is the film ready?', 'New film shows up here first, with how long is left.'],
      ['#sec-mygames, #sec-players', 'Your things', 'Everything you bought, ready to watch again.'],
      ['.side-nav', 'The rest of your account', 'Players you follow, family, notifications and devices.'],
      ['a[href="#devices"]', 'Your devices', 'Phone, laptop, TV. Swap them any time.'] ] },
    { id: 'coach-tools', path: /\/coach\.html$/, site: 'app', steps: [
      ['[data-coachhub]', 'All your coach tools', 'Schedule, team look, fans, the Film Booth and the fundraiser — one tap apart.'],
      ['.page-title ~ * .btn-primary, button.btn-primary', 'Add your games early', 'Add each game as soon as the schedule is set — 2+ weeks out lets pre-orders start.'],
      ['.tabs .tab:nth-child(2)', 'Make it yours', 'Team Look: your colors and logo on your team page and Film Room.'] ] },
    { id: 'crm', path: /\/crm\.html$/, steps: [
      ['.cr-kpis', 'Your season at a glance', 'Fans, buyers, Season Pass holders and what the team has earned.'],
      ['.cr-tabs', 'People, games and emails', '"Automatic emails" sends film-ready notes for you; "Send an email" is for thank-yous and big wins.'] ] },
    { id: 'room-home', path: /\/(index\.html)?$/, site: 'team', steps: [
      ['#unRow, .up-next, #unTitle', 'Start here every week', 'Coach\'s homework comes first — it\'s always on top.'],
      ['.fr-tabs', 'Everything in a tap', 'Film, your highlight Reel and the Fundraiser live down here.'],
      ['#studyList', 'Your study queue', 'Plays you saved with 📚 Study — and Coach\'s replies.'] ] },
    { id: 'film', path: /\/film-room\.html$/, steps: [
      ['#vid, #main', 'Watch every play', 'Use Prev / Next, or turn on Auto-play to run the whole game.'],
      ['#studyBtn', 'Got a question?', 'Tap 📚 Study — the play goes straight to Coach.'],
      ['#tagBtn', 'Are you in it?', 'Tag yourself so the play lands in My Plays and your tape.'] ] },
    { id: 'reel', path: /\/highlights\.html$/, steps: [
      ['#builderView .panel, #unlockBtn', 'Build your tape', 'Pick plays, put them in order, spotlight yourself and add music.'],
      ['#verSave', 'Keep 3 versions', 'Save "Offense", "Defense", "Full season" — publish the one you like best.'] ] },
    { id: 'fund', path: /\/fundraiser\.html$/, steps: [
      ['#copyLink', 'Your own link', 'Every pass bought through it counts for you and your team.'],
      ['.t20', 'Your Top 20', 'List people who\'d love to watch you play. A parent sends the invites.'],
      ['[data-t="scripts"]', 'Not sure what to say?', 'Copy-and-send scripts that work.'] ] },
    { id: 'parent', path: /\/parent\.html$/, steps: [
      ['#todo', 'What needs you', 'Scout messages, homework and the fundraiser — tap any card.'],
      ['.fr-mode', 'Switch views', 'See what your player sees, any time.'] ] },
    { id: 'team-page', path: /\/team\.html$/, site: 'app', steps: [
      ['#followBtn, .team-actions', 'Follow the team', 'Get a note when a new game is posted.'],
      ['.sched-row', 'The season', 'Buy one game, or the whole season at once.'],
      ['#sponsorUs, .sponsor', 'Local sponsors', 'Businesses can back the team right from here.'] ] },
    { id: 'player-page', path: /\/player\.html$/, site: 'app', steps: [
      ['.pp-hero', 'A player\'s page', 'Their best plays. Never a phone number or address.'],
      ['#reelBox, .gp-playall', 'Their highlights', 'Press play to watch the top plays back to back.'],
      ['#followBtn', 'Cheer them on', 'Follow to hear when new plays are tagged.'] ] },
    { id: 'tourney', path: /\/tournament\.html$/, site: 'app', steps: [
      ['#bracket', 'The bracket', 'Scores move winners forward on their own.'],
      ['.product, .sched-row', 'Watch any game', 'One game, or the whole tournament.'] ] },
    { id: 'scout-desk', path: /\/scout\.html$/, site: 'app', steps: [
      ['#fq, #fpos', 'Search players', 'Filter by position, team or grade.'],
      ['#grid', 'Player film', 'Open a player to see their tagged plays.'],
      ['.to-parent, .rules', 'Parents first', 'Every message goes to a parent. Never to the kid.'] ] },
    { id: 'league-desk', path: /\/league\.html$/, site: 'app', steps: [
      ['.lg-kpis', 'Your league at a glance', 'Sales, teams and your tier, kept up to date.'],
      ['.lg-tabs', 'Dig in', 'Teams, purchases, team changes and coach activity.'],
      ['#csv', 'Take it with you', 'Download any list for your board meeting.'] ] },
    { id: 'admin', path: /\/admin\.html$/, site: 'app', steps: [
      ['.tabs', 'Every tool in one place', 'Schedule, film queue, crews, orders, teams and staff.'],
      ['#schedGrid, .stat-cards', 'This week', 'Games, crews and what still needs film.'] ] },
    { id: 'board', path: /\/board\.html$/, site: 'team', steps: [
      ['#newBtn', 'Start a post', 'Ask a question or share a play with the team.'],
      ['.sorts, .topics', 'Find what matters', 'Sort by new or top, or pick a topic.'] ] },
    { id: 'start-home', path: /\/(index\.html)?$/, site: 'start', steps: [
      ['#how', 'How it works', 'We film the game, tag every play, and your league gets paid.'],
      ['#filmroom', 'The Film Room', 'Where players study film and build their reel.'],
      ['#pricing', 'Pricing', 'What families pay, and $0 up front for leagues.'] ] },
    { id: 'film-board', path: /\/film\.html$/, site: 'app', steps: [
      ['.fd-card.turn', 'Your turn', 'Games that need you are on top. Open one to check the plays.'],
      ['.fd-field', 'Being cut', 'This line fills up while the plays get cut. You don\'t have to wait here.'],
      ['#sch', 'Add your season', 'Paste your whole schedule at once, one game per line.'],
      ['.rv-screen', 'Watch the play', 'It plays only the action. No dead time.'],
      ['.rv-tabs, .rv-rows', 'The plays', 'Start with the ones marked to look at. Tap one to play it.'],
      ['.rv-bar', 'Finish up', 'Happy with it? Post it. Something off? Ask for a fix and say what.'] ] },
    { id: 'crew', path: /\/crew\.html$/, site: 'app', steps: [
      ['.fd-send', 'Send in your film', 'Paste the YouTube link and press Send it in. That\'s the whole job.'],
      ['.cr-next', 'Your next game', 'When to be there, which field, and what to bring.'],
      ['.cr-how', 'How-to', 'Short videos on setting up the camera.'] ] },
    { id: 'watch', path: /\/watch\.html$/, site: 'app', steps: [
      ['.fd-list .fd-card', 'Your team\'s film', 'Newest on top. Tap a game to open it.'],
      ['.rv-screen', 'Play after play', 'One play rolls into the next, with the dead time gone.'],
      ['.wt-chips', 'Just your player', 'Tap a number to see only the plays that kid was in.'],
      ['.rv-map', 'Every play in order', 'Tap a square to jump to that play.'] ] },
    { id: 'team-setup', path: /\/team-setup\.html$/, site: 'app', steps: [
      ['#tp, .ts-side', 'Pick a team', 'Each team has its own setup.'],
      ['.ts-sum', 'In plain words', 'This sentence says how this team works. It changes as you change the answers.'],
      ['.ts-plans', 'Start with a plan', 'A plan fills in the answers. Change any of them for this team.'],
      ['#ppl', 'People', 'Who can send film, check it, and get updates.'],
      ['.ts-save', 'Save', 'Nothing changes until you save.'] ] },
    { id: 'onboard', path: /\/onboard\.html$/, site: 'app', steps: [
      ['.ob form fieldset', 'One step at a time', 'Five short steps. It saves as you go, so you can stop and come back.'],
      ['.ob-end', 'Next', 'You look it all over before anything is sent.'] ] },
    { id: 'plays', path: /\/plays\.html$/, site: 'team', steps: [
      ['main .tabs, main [role="tablist"], main h1', 'Your plays', 'Every play you\'re tagged in, from every game.'],
      ['.fr-tabs', 'Next stop: Reel', 'Send your best ones to Reel and make your tape.'] ] },
    { id: 'room-profile', path: /\/profile\.html$/, site: 'team', steps: [
      ['.profile-hero', 'Your profile', 'What family and coaches see. A parent approves changes.'],
      ['.stat-chips', 'Your numbers', 'Tagged plays, views and followers.'] ] },
    { id: 'booth', path: /\/coach\.html$/, site: 'team', steps: [
      ['#hwOpen', 'Assign film homework', 'Pick a few plays and ask one question. 30 minutes a week is plenty.'],
      ['#btTabs', 'Questions & progress', 'Players\' questions land here; see who\'s done their homework.'] ] }
  ];
  function site() { return window.GFNSite || 'app'; }
  function here() { var p = location.pathname, s = site(); return TIPS.filter(function (t) { return t.path.test(p) && (!t.site || t.site === s); })[0] || null; }
  function el(sel) { var list = sel.split(',').map(function (x) { return x.trim(); }); for (var i = 0; i < list.length; i++) { var e = document.querySelector(list[i]); if (e) { var r = e.getBoundingClientRect(); if (r.width && r.height) return e; } } return null; }
  function css() {
    if (document.getElementById('gtCss')) return; var s = document.createElement('style'); s.id = 'gtCss';
    s.textContent = '.gt-ring{position:absolute;z-index:9990;border-radius:12px;box-shadow:0 0 0 3px #ffd200,0 0 0 9999px rgba(0,0,0,.45);pointer-events:none;transition:all .25s}' +
      '.gt-card{position:absolute;z-index:9991;width:min(300px,calc(100vw - 24px));background:#101218;color:#eef0f4;border:1px solid #ffd200;border-radius:14px;padding:.85rem .95rem;box-shadow:0 18px 50px rgba(0,0,0,.6);font:14px/1.45 system-ui,sans-serif}' +
      '.gt-card b{display:block;font-size:.98rem;margin-bottom:.2rem}.gt-card p{margin:0;color:#c9ccd4;font-size:.86rem}' +
      '.gt-f{display:flex;align-items:center;gap:.5rem;margin-top:.7rem}.gt-f small{color:#7d838f;font-size:.72rem;flex:1}.gt-f button{all:unset;cursor:pointer;font-weight:800;font-size:.8rem;padding:.5rem .85rem;border-radius:9px}.gt-f button:last-child{background:#ffd200;color:#0a0a0c}.gt-f button:focus-visible{outline:2px solid #fff}' +
      '.gt-next{background:#ffd200;color:#0a0a0c}.gt-skip{color:#9aa0ad}';
    document.head.appendChild(s);
  }
  var cur = null;
  function close() { if (!cur) return; cur.ring.remove(); cur.card.remove(); window.removeEventListener('resize', cur.place); window.removeEventListener('scroll', cur.place, true); cur = null; }
  function run(t) {
    close(); css();
    var steps = t.steps.filter(function (s) { return el(s[0]); }); if (!steps.length) return false;
    var i = 0, ring = document.createElement('div'), card = document.createElement('div');
    ring.className = 'gt-ring'; card.className = 'gt-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-live', 'polite');
    document.body.appendChild(ring); document.body.appendChild(card);
    function place() {
      var e = el(steps[i][0]); if (!e) return;
      var r = e.getBoundingClientRect(), sx = window.scrollX, sy = window.scrollY, pad = 6;
      ring.style.left = (r.left + sx - pad) + 'px'; ring.style.top = (r.top + sy - pad) + 'px'; ring.style.width = (r.width + pad * 2) + 'px'; ring.style.height = (Math.min(r.height, innerHeight * .7) + pad * 2) + 'px';
      var cw = card.offsetWidth, ch = card.offsetHeight, below = r.top + Math.min(r.height, innerHeight * .7) + 14, top = below + ch < innerHeight - 10 ? below : Math.max(10, r.top - ch - 14);
      var left = Math.max(12, Math.min(innerWidth - cw - 12, r.left + r.width / 2 - cw / 2));
      card.style.left = (left + sx) + 'px'; card.style.top = (top + sy) + 'px';
    }
    function show() {
      var s = steps[i], e = el(s[0]);
      card.innerHTML = '<b>' + s[1] + '</b><p>' + s[2] + '</p><div class="gt-f"><small>' + (i + 1) + ' of ' + steps.length + '</small>' +
        '<button class="gt-skip" data-s>' + 'Close' + '</button><button class="gt-next" data-n>' + (i < steps.length - 1 ? 'Next' : 'Done') + '</button></div>';
      var r = e.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 90) e.scrollIntoView({ block: 'center', behavior: 'smooth' });
      setTimeout(place, r.top < 70 || r.bottom > innerHeight - 90 ? 380 : 0); place();
      card.querySelector('[data-n]').onclick = function () { if (++i < steps.length) show(); else close(); };
      card.querySelector('[data-s]').onclick = close;
      card.querySelector('[data-n]').focus({ preventScroll: true });
    }
    cur = { ring: ring, card: card, place: place };
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    show(); return true;
  }
  function stops() { var t = here(); return t ? t.steps.filter(function (s) { return el(s[0]); }).length : 0; }
  window.GFNTips = { has: function () { return stops() > 0; }, count: stops, replay: function () { var t = here(); if (t) run(t); }, close: close };
})();
