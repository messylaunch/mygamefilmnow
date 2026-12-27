/* ============================================================
   GameFilmNow — page walkthroughs (same file in app/ and team/; loaded by demo.js)

   A few numbered steps that point at the parts of a page that matter:
   "Step 2 of 4", a bar across the top, one thing per step, Back and Next.
   They NEVER start by themselves. Someone asks for one:
     • Help bubble → "Walk me through this page"
     • the quick guide → its button (the link carries ?walk=1)
   Finishing one is remembered on this phone or computer (localStorage gfn_tips_done).

   Add a page: push { id, path: /regex/, site, steps: [[selector, title, text], …] }.
   A step whose element isn't on the page is skipped. Keep the words short.
   ============================================================ */
(function () {
  if (window.GFNTips) return;
  var TIPS = [
    { id: 'store-home', path: /\/(index\.html)?$/, site: 'app', steps: [
      ['#q', 'Find your team', 'Type a team, a town, a league or a player.'],
      ['#chips', 'Narrow it down', 'Live this week, recordings, teams or tournaments.'],
      ['.game-card', 'Open a game', 'Tap a game to see the date, the price and how to watch.'],
      ['.nav-toggle, .nav-links', 'The menu', 'Your games and your account are here once you sign in.'] ] },
    { id: 'game', path: /\/game\.html$/, steps: [
      ['.stage-bg, #fullGame, #liveBox', 'Watch right here', 'Once you buy, the game plays on this page. It stays in My Games too.'],
      ['.product.featured, .product:not(.disabled)', 'Pick what you want', 'Live, the full recording, or both. A Team Pass covers the whole season.'],
      ['.fg-list-panel', 'Every play', 'Tap a play to jump right to it.'],
      ['#cmForm', 'Say something kind', 'Cheer for every kid, on both teams.'] ] },
    { id: 'account', path: /\/account\.html$/, steps: [
      ['[data-filmstatus] .fs-c', 'Is the film ready?', 'New film shows up here first.'],
      ['#sec-mygames, #sec-players', 'Your things', 'Everything you bought, ready to watch again.'],
      ['[data-quick-guide] .qg', 'Your quick guide', 'Your first steps, in order. Tap one to go there.'],
      ['.side-nav', 'The rest of your account', 'Your players, your feed and your devices. New alerts are under the bell at the top.'] ] },
    { id: 'coach-tools', path: /\/coach\.html$/, site: 'app', steps: [
      ['[data-coachhub]', 'All your coach tools', 'Schedule, team look, fans, the Film Booth and the fundraiser.'],
      ['.page-title ~ * .btn-primary, button.btn-primary', 'Add your games early', 'Add each game as soon as you know the date.'],
      ['.tabs .tab:nth-child(2)', 'Make it yours', 'Your Main and Second color, your logo and your roster.'] ] },
    { id: 'crm', path: /\/crm\.html$/, steps: [
      ['.cr-kpis', 'Your season so far', 'Fans, buyers, pass holders and what the team has earned.'],
      ['.cr-tabs', 'People, games and emails', 'Film-ready emails go out for you. Send your own for the big wins.'] ] },
    { id: 'room-home', path: /\/(index\.html)?$/, site: 'team', steps: [
      ['#unRow, .up-next, #unTitle', 'Start here', 'Coach\'s homework comes first. It\'s always on top.'],
      ['.fr-tabs', 'Everything else', 'Film, your plays and your Top 20 are down here.'],
      ['#studyList', 'Your study list', 'Plays you sent to Coach, and what Coach said back.'] ] },
    { id: 'film', path: /\/film-room\.html$/, steps: [
      ['#vid, #main', 'Watch every play', 'Use Prev and Next, or turn on Auto-play.'],
      ['#studyBtn', 'Got a question?', 'Tap Study. The play goes straight to Coach.'],
      ['#tagBtn', 'Are you in it?', 'Tag yourself and the play lands in My Plays.'] ] },
    { id: 'reel', path: /\/highlights\.html$/, steps: [
      ['#meter', 'Your Top 20', 'This bar fills up as you add plays.'],
      ['#add, #pickArea', 'Pick your plays', 'Tap a play to add it. One at a time.'],
      ['#tapePanel, #tape', 'Put them in order', 'Hold and drag. Your best play goes first.'],
      ['#publishBtn', 'Save it', 'Saving puts your Top 20 on your profile.'] ] },
    { id: 'fund', path: /\/fundraiser\.html$/, steps: [
      ['#copyLink', 'Your own link', 'It counts for you and your team.'],
      ['.t20', 'Your Top 20 list', 'List people who\'d love to watch you play. A parent sends the invites.'],
      ['[data-t="scripts"]', 'Not sure what to say?', 'The words are in here. Copy and send.'] ] },
    { id: 'parent', path: /\/parent\.html$/, steps: [
      ['#todo', 'What needs you', 'Scout messages, homework and the fundraiser. Tap any card.'],
      ['[data-tab="week"]', 'Homework and the calendar', 'See what\'s due and what\'s coming up.'],
      ['[data-tab="privacy"]', 'Privacy and pass', 'Pick who can see your player\'s profile.'],
      ['.fr-mode', 'Switch views', 'See what your player sees, any time.'] ] },
    { id: 'team-page', path: /\/team\.html$/, site: 'app', steps: [
      ['#followBtn, .team-actions', 'Follow the team', 'You hear when a new game is posted.'],
      ['.sched-row', 'The season', 'Buy one game, or the whole season at once.'],
      ['#sponsorUs, .sponsor', 'Local sponsors', 'A business can back the team from here.'] ] },
    { id: 'player-page', path: /\/player\.html$/, site: 'app', steps: [
      ['.pp-hero', 'A player\'s page', 'Their plays. Never a phone number or an address.'],
      ['#reelBox, .gp-playall', 'Their plays', 'Press play to watch them back to back.'],
      ['#followBtn', 'Cheer them on', 'Follow to hear when new plays go up.'] ] },
    { id: 'tourney', path: /\/tournament\.html$/, site: 'app', steps: [
      ['#bracket', 'The bracket', 'Scores move the winners forward on their own.'],
      ['.product, .sched-row', 'Watch any game', 'One game, or every game your team plays.'] ] },
    { id: 'scout-desk', path: /\/scout\.html$/, site: 'app', steps: [
      ['#fq, #fpos', 'Find a player', 'Pick a position or a team, or type a name.'],
      ['#grid', 'Their film', 'Open a player to watch their plays.'],
      ['.to-parent, .rules', 'Parents first', 'Every message goes to a parent. Never to the kid.'] ] },
    { id: 'league-desk', path: /\/league\.html$/, site: 'app', steps: [
      ['.lg-kpis', 'Your league so far', 'Sales, teams and your tier.'],
      ['.lg-tabs', 'Dig in', 'Teams, purchases, team changes and coach activity.'],
      ['#csv', 'Take it with you', 'Download a list for your board meeting.'] ] },
    { id: 'admin', path: /\/admin\.html$/, site: 'app', steps: [
      ['.tabs', 'Every tool in one place', 'Schedule, film, crews, orders, teams and staff.'],
      ['#schedGrid, .stat-cards', 'This week', 'Games, crews and what still needs film.'] ] },
    { id: 'board', path: /\/board\.html$/, site: 'team', steps: [
      ['#newBtn', 'Start a post', 'Ask a question or share a play with your team.'],
      ['.sorts, .topics', 'Find what matters', 'Sort by new or top, or pick a topic.'] ] },
    { id: 'film-board', path: /\/film\.html$/, site: 'app', steps: [
      ['.fd-card.turn', 'Your turn', 'Games that need you are on top. Open one to check the plays.'],
      ['.fd-field', 'Being cut', 'This line fills up while the plays get cut. You don\'t have to wait here.'],
      ['#sch', 'Add your season', 'Paste your whole schedule at once, one game per line.'],
      ['.rv-screen', 'Watch the play', 'It plays only the action. No dead time.'],
      ['.rv-tabs, .rv-rows', 'The plays', 'Start with the ones marked for you. Tap one to play it.'],
      ['.rv-bar', 'Finish up', 'Happy with it? Post it. Something off? Ask for a fix.'] ] },
    { id: 'crew', path: /\/crew\.html$/, site: 'app', steps: [
      ['.fd-send', 'Send in your film', 'Paste the YouTube link and press Send it in.'],
      ['.cr-next', 'Your next game', 'When to be there, which field, and what to bring.'],
      ['.cr-how', 'How-to', 'Short videos on setting up the camera.'] ] },
    { id: 'watch', path: /\/watch\.html$/, site: 'app', steps: [
      ['.fd-list .fd-card', 'Your team\'s film', 'Newest on top. Tap a game to open it.'],
      ['.rv-screen', 'Play after play', 'One play rolls into the next. No dead time.'],
      ['.wt-chips', 'Just your player', 'Tap a number to see only that player\'s plays.'],
      ['.rv-map', 'Every play in order', 'Tap a square to jump to that play.'] ] },
    { id: 'team-setup', path: /\/team-setup\.html$/, site: 'app', steps: [
      ['#tp, .ts-side', 'Pick a team', 'Each team has its own setup.'],
      ['.ts-sum', 'In plain words', 'This sentence says how the team works. It changes as you change the answers.'],
      ['.ts-plans', 'Start with a plan', 'A plan fills in the answers. Change any of them.'],
      ['#ppl', 'People', 'Who can send film, check it, and get updates.'],
      ['.ts-save', 'Save', 'Nothing changes until you save.'] ] },
    { id: 'league-setup', path: /\/league-setup\.html$/, site: 'app', steps: [
      ['.fd-top .btn-primary', 'Build a league', 'Divisions, clubs, then every team at once.'],
      ['.fd-list .fd-card', 'Your leagues', 'Open one to see its teams or add more.'],
      ['.fd-hint', 'Just one team?', 'A team that isn\'t in a league is added on its own.'] ] },
    { id: 'onboard', path: /\/onboard\.html$/, site: 'app', steps: [
      ['.ob form fieldset', 'One step at a time', 'Five short steps. It saves as you go.'],
      ['.ob-end', 'Next', 'You look it all over before anything is sent.'] ] },
    { id: 'plays', path: /\/plays\.html$/, site: 'team', steps: [
      ['#tabs', 'Your plays', 'Every play you\'re in, plus the ones you liked or saved.'],
      ['.gp-playall', 'Watch them all', 'Play all runs them back to back.'],
      ['.gp-card', 'Open a play', 'Tap one to watch it. Your best ones go in your Top 20.'] ] },
    { id: 'room-profile', path: /\/profile\.html$/, site: 'team', steps: [
      ['.profile-hero', 'Your profile', 'What family and coaches see. A parent says OK to changes.'],
      ['#reelBox, #tgAll', 'Your plays', 'Your Top 20, and every play you\'re in.'],
      ['[data-quick-guide] .qg', 'Your quick guide', 'Your first steps, in order.'],
      ['#notify', 'Change what I get', 'Pick which alerts show up under your bell.'] ] },
    { id: 'booth', path: /\/coach\.html$/, site: 'team', steps: [
      ['#hwOpen', 'Assign film homework', 'Pick a few plays and ask one question.'],
      ['#btTabs', 'Questions and progress', 'Players\' questions land here. See who\'s done their homework.'] ] },
    { id: 'playbook', path: /\/playbook\.html$/, site: 'team', steps: [
      ['#pbSearch', 'Find a chapter', 'Type what you\'re looking for.'],
      ['#ch1 .ch-head, #ch1', 'Go in order', 'Start with chapter one and work down.'],
      ['.worksheet', 'Tick the boxes', 'They save on this phone or computer.'] ] },
    { id: 'consent', path: /\/consent\.html$/, site: 'app', steps: [
      ['form fieldset, form .field, .cs-step', 'Your OK comes first', 'Nothing about your player shows until you sign.'],
      ['[name="privacy"], .cs-priv', 'Who can see the profile', 'Public, family only, or approved friends. Change it any time.'],
      ['.cs-done .btn-primary', 'All set', 'Your parent page has homework, the calendar and every message.'] ] },
    { id: 'contact', path: /\/contact\.html$/, site: 'app', steps: [
      ['#f .ct-2, #f', 'Tell us who you are', 'A name, an email and what you coach or run.'],
      ['#f .btn-primary', 'Send it', 'A person writes back, usually within a day.'],
      ['.ct-alt', 'Want to see it first?', 'The demo takes about five minutes.'] ] },
    { id: 'demo', path: /\/demo\.html$/, site: 'app', steps: [
      ['#ask form, #ask', 'Three short questions', 'They shape the demo to your team.'],
      ['.dm-list', 'Your steps', 'Go in order, or tap any step. Skip what isn\'t for you.'],
      ['#videos', 'Rather watch?', 'Short videos of the real pages, with a voice.'] ] },
    { id: 'academy', path: /\/academy\.html$/, site: 'app', steps: [
      ['#watchGrid', 'Watch how it works', 'Short videos of the real pages.'],
      ['.ac-tracks', 'Pick who you are', 'Players, parents, fans, coaches or leagues.'],
      ['.ac-card', 'Open a guide', 'A few numbered steps. Your place is saved.'],
      ['.ac-prog', 'Where you are', 'The bar fills as you go. Back and Next move one step.'] ] },
    { id: 'help', path: /\/help\.html$/, site: 'app', steps: [
      ['#hc [data-q]', 'Ask anything', 'Type a few words. Answers show up as you type.'],
      ['#hc [data-quick-guide] .qg', 'First steps', 'Pick who you are and go one step at a time.'],
      ['#hc [data-cats]', 'By topic', 'Every question and answer, grouped.'],
      ['#human', 'Still stuck?', 'Open a request and a person writes back.'] ] },
    { id: 'staff', path: /\/staff(\.html)?$/, site: 'app', steps: [
      ['.sd-tabs', 'Your desk', 'Requests, film, teams and customers.'],
      ['.ov-c', 'Needs you now', 'The late ones are on top. Start here.'],
      ['.pl', 'Film this week', 'Every game, and how far along it is.'] ] },
    { id: 'play-cutter', path: /\/play-cutter\.html$/, site: 'app', steps: [
      ['#get', 'Get Play Cutter', 'It runs on your computer. Download it once.'],
      ['#f', 'Open a game', 'Paste the YouTube link and press Open in Play Cutter.'],
      ['.btn-ghost', 'Just looking?', 'Try it on a sample game first.'] ] }
  ];

  var KEY = 'gfn_tips_done';
  /* a copy of the sites side by side in one folder on this computer (…/app/, …/team/) */
  var SIDE = /^(localhost|127\.)/.test(location.hostname) && location.pathname.match(/^(.*\/)(app|team|start)\/[^\/]*$/) || null;
  function site() { return SIDE && !/\/sites\/$/.test(SIDE[1]) ? SIDE[2] : window.GFNSite || 'app'; }
  function here() { var p = location.pathname, s = site(); return TIPS.filter(function (t) { return t.path.test(p) && (!t.site || t.site === s); })[0] || null; }
  function el(sel) { var list = sel.split(',').map(function (x) { return x.trim(); }); for (var i = 0; i < list.length; i++) { var e; try { e = document.querySelector(list[i]); } catch (x) { e = null; } if (e) { var r = e.getBoundingClientRect(); if (r.width && r.height) return e; } } return null; }
  function read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function finish(id) { try { var o = read(); o[id] = Date.now(); localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function css() {
    if (document.getElementById('gtCss')) return; var s = document.createElement('style'); s.id = 'gtCss';
    s.textContent = '.gt-ring{position:absolute;z-index:9990;border-radius:12px;box-shadow:0 0 0 3px #ffd200,0 0 0 9999px rgba(0,0,0,.5);pointer-events:none;transition:all .25s}' +
      '.gt-card,.gt-card *{box-sizing:border-box}.gt-card{position:absolute;z-index:9991;width:min(340px,calc(100vw - 24px));background:#141418;color:#fff;border:1px solid #ffd200;border-radius:14px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.6);font:400 16px/1.5 Inter,system-ui,-apple-system,sans-serif;text-align:left}' +
      '.gt-bar{height:6px;background:#33343d}.gt-bar i{display:block;height:100%;background:#ffd200;transition:width .25s}' +
      '.gt-in{padding:.5rem .6rem .8rem 1rem}.gt-top{display:flex;align-items:center;justify-content:space-between;gap:.5rem}.gt-top small{color:#a3a9b5;font-size:.86rem;font-weight:700}' +
      '.gt-x{all:unset;cursor:pointer;width:44px;height:44px;border-radius:10px;display:grid;place-items:center;color:#a3a9b5;font-size:1.05rem}.gt-x:hover,.gt-x:focus-visible{background:#22232b;color:#fff}' +
      '.gt-card b{display:block;font-size:1.08rem;line-height:1.3;margin:0 .4rem .25rem 0}.gt-card p{margin:0 .4rem 0 0;color:#dfe2e8;font-size:1rem}' +
      '.gt-f{display:flex;gap:.5rem;margin:.85rem .4rem 0 0}.gt-f button{all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:.4rem 1.1rem;border-radius:11px;font-weight:800;font-size:1rem;border:1px solid #3a3b45}.gt-f button:hover{border-color:#ffd200}.gt-f button:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
      '.gt-f .gt-next{flex:1;background:#ffd200;color:#0a0a0c;border-color:#ffd200}.gt-f .gt-next:hover{background:#ffdf4d}@media(prefers-reduced-motion:reduce){.gt-ring,.gt-bar i{transition:none}}';
    document.head.appendChild(s);
  }
  var cur = null;
  function close() {
    if (!cur) return; cur.ring.remove(); cur.card.remove(); window.removeEventListener('resize', cur.place); window.removeEventListener('scroll', cur.place, true); document.removeEventListener('keydown', cur.key); cur = null;
  }
  function run(t) {
    close(); css();
    var steps = t.steps.filter(function (s) { return el(s[0]); }); if (!steps.length) return false;
    var i = 0, n = steps.length, ring = document.createElement('div'), card = document.createElement('div');
    ring.className = 'gt-ring'; card.className = 'gt-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Page walkthrough'); card.setAttribute('aria-live', 'polite');
    document.body.appendChild(ring); document.body.appendChild(card);
    function place() {
      var e = el(steps[i][0]); if (!e) return;
      var r = e.getBoundingClientRect(), sx = window.scrollX, sy = window.scrollY, pad = 6, h = Math.min(r.height, innerHeight * .6);
      ring.style.left = Math.max(2, r.left + sx - pad) + 'px'; ring.style.top = (r.top + sy - pad) + 'px'; ring.style.width = Math.min(r.width + pad * 2, document.documentElement.clientWidth - 4) + 'px'; ring.style.height = (h + pad * 2) + 'px';
      var cw = card.offsetWidth, ch = card.offsetHeight, below = r.top + h + 14, top = below + ch < innerHeight - 10 ? below : r.top - ch - 14 > 10 ? r.top - ch - 14 : Math.max(10, innerHeight - ch - 10);
      var left = Math.max(12, Math.min(document.documentElement.clientWidth - cw - 12, r.left + r.width / 2 - cw / 2));
      card.style.left = (left + sx) + 'px'; card.style.top = (top + sy) + 'px';
    }
    function show() {
      var s = steps[i], e = el(s[0]); if (!e) { if (++i < n) return show(); return close(); }
      card.innerHTML = '<div class="gt-bar" role="progressbar" aria-label="Walkthrough" aria-valuemin="1" aria-valuemax="' + n + '" aria-valuenow="' + (i + 1) + '"><i style="width:' + Math.round((i + 1) / n * 100) + '%"></i></div>' +
        '<div class="gt-in"><div class="gt-top"><small>Step ' + (i + 1) + ' of ' + n + '</small><button type="button" class="gt-x" data-x aria-label="Close the walkthrough">✕</button></div>' +
        '<b>' + s[1] + '</b><p>' + s[2] + '</p><div class="gt-f">' + (i ? '<button type="button" class="gt-back" data-b>Back</button>' : '') + '<button type="button" class="gt-next" data-n>' + (i < n - 1 ? 'Next' : 'Done') + '</button></div></div>';
      var r = e.getBoundingClientRect(), off = r.top < 70 || r.bottom > innerHeight - 90; if (off) e.scrollIntoView({ block: 'center', behavior: 'smooth' });
      setTimeout(place, off ? 380 : 0); place();
      card.querySelector('[data-n]').onclick = next; card.querySelector('[data-x]').onclick = close;
      var b = card.querySelector('[data-b]'); if (b) b.onclick = back;
      card.querySelector('[data-n]').focus({ preventScroll: true });
    }
    function next() { if (++i < n) show(); else { finish(t.id); close(); } }
    function back() { if (i > 0) { i--; show(); } }
    function key(e) { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft') back(); }
    cur = { ring: ring, card: card, place: place, key: key };
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true); document.addEventListener('keydown', key);
    show(); return true;
  }
  function stops() { var t = here(); return t ? t.steps.filter(function (s) { return el(s[0]); }).length : 0; }
  window.GFNTips = { has: function () { return stops() > 0; }, count: stops, replay: function () { var t = here(); return t ? run(t) : false; }, close: close,
    finished: function () { var t = here(); return !!(t && read()[t.id]); }, open: function () { return !!cur; } };

  /* they tapped a step in the quick guide: the link carries ?walk=1, so start once the page has drawn */
  if (/[?&]walk=1\b/.test(location.search)) {
    try { var u = new URL(location.href); u.searchParams.delete('walk'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {}
    var tries = 0, wait = function () { if (document.querySelector('.gh-root.open')) return; if (stops() > 0 && document.readyState === 'complete') return void window.GFNTips.replay(); if (++tries < 24) setTimeout(wait, 300); };
    setTimeout(wait, 500);
  }
})();
