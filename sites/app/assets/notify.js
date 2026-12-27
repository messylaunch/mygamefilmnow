/* ============================================================
   GFNNotify — who hears about what.
   Players: a push notification in the app (no texts, no email — we never
   collect a child's contact info). Parents: an email (and the same push if
   they have the app). Some things only ever go to the parent.
   Demo: settings live in this browser. Phase 1: per family, on the server,
   sent through the push service + email (GoHighLevel).
   Also here: the list itself (what's waiting for you), the same for every
   kind of user in both the store and the Film Room. See THE LIST below.
   ============================================================ */
(function () {
  var KEY = 'gfn_notify';
  var TYPES = [
    { k: 'homework', icon: '📝', label: 'Coach assigns homework',          kid: true,  parent: true },
    { k: 'reminder', icon: '🔔', label: 'Homework reminders (when late)',  kid: true,  parent: true },
    { k: 'reply',    icon: '💬', label: 'Coach answers a question',        kid: true,  parent: true },
    { k: 'tag',      icon: '🏷️', label: 'Tagged in a play or @mentioned',  kid: true,  parent: true },
    { k: 'film',     icon: '🎞️', label: 'New game film is ready',          kid: true,  parent: true },
    { k: 'calendar', icon: '🗓️', label: 'Practices, film sessions, Zoom calls', kid: true, parent: true },
    { k: 'likes',    icon: '❤', label: 'Plays liked or saved (counts only)', kid: true, parent: false },
    { k: 'follower', icon: '⭐', label: 'New follower',                    kid: false, parent: true },
    { k: 'scout',    icon: '🔭', label: 'Scout / recruiter contact requests', kid: null, parent: 'locked' },
    { k: 'account',  icon: '🛡️', label: 'Consent, passes & receipts',      kid: null, parent: 'locked' }
  ];
  function get() { var s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
    TYPES.forEach(function (t) { if (!s[t.k]) s[t.k] = { kid: t.kid !== false && t.kid !== null, parent: t.parent !== false }; if (t.parent === 'locked') s[t.k].parent = true; if (t.kid === null) s[t.k].kid = false; });
    return s; }
  function set(k, who, on) { var s = get(); var t = TYPES.filter(function (x) { return x.k === k; })[0]; if (!t) return;
    if (who === 'parent' && t.parent === 'locked') return; if (who === 'kid' && t.kid === null) return;
    s[k][who] = !!on; localStorage.setItem(KEY, JSON.stringify(s)); }
  /* the one line every "sent" toast uses */
  function line(k, n) {
    var s = get()[k] || { kid: true, parent: true }, bits = [];
    var who = n == null ? 'the player' : (n === 1 ? '1 player' : n + ' players');
    if (s.kid) bits.push('📲 ' + who + ' get' + (n === 1 || n == null ? 's' : '') + ' a push in the app');
    if (s.parent) bits.push('👪 ' + (n === 1 || n == null ? 'their parent gets' : 'parents get') + ' it too (app + email)');
    return bits.join(' · ') || 'Notifications are off for this — it still shows in the app';
  }
  /* settings panel — `mode` = 'parent' (both columns) or 'kid' (player's own push) */
  function panel(mode) {
    var s = get();
    return '<div class="nt-grid ' + (mode === 'kid' ? 'kid' : '') + '"><div class="nt-h"><span></span><span>📲 Player app</span>' + (mode === 'kid' ? '' : '<span>📧 Parent email</span>') + '</div>' +
      TYPES.filter(function (t) { return mode !== 'kid' || t.kid !== null; }).map(function (t) {
        var kidCell = t.kid === null ? '<span class="nt-na" title="Never sent to the player">—</span>' : '<label class="sw"><input type="checkbox" data-nt="' + t.k + '" data-who="kid" ' + (s[t.k].kid ? 'checked' : '') + '><i></i></label>';
        var parCell = t.parent === 'locked' ? '<span class="nt-lock" title="Always on — parents always get these">🔒 always</span>' : '<label class="sw"><input type="checkbox" data-nt="' + t.k + '" data-who="parent" ' + (s[t.k].parent ? 'checked' : '') + '><i></i></label>';
        return '<div class="nt-row"><span>' + t.icon + ' ' + t.label + '</span><span>' + kidCell + '</span>' + (mode === 'kid' ? '' : '<span>' + parCell + '</span>') + '</div>';
      }).join('') + '</div>';
  }
  function wire(root, onChange) {
    root.querySelectorAll('[data-nt]').forEach(function (i) { i.onchange = function () { set(i.dataset.nt, i.dataset.who, i.checked); if (onChange) onChange(i); }; });
  }
  /* real browser permission, so the demo can show an actual notification on this device */
  function allow(cb) {
    if (!('Notification' in window)) { cb && cb('unsupported'); return; }
    Notification.requestPermission().then(function (p) {
      if (p === 'granted') { try { new Notification('GameFilmNow', { body: '🏈 Notifications are on. You\'ll hear about homework, tags and new film.' }); } catch (e) {} }
      cb && cb(p);
    });
  }
  /* ============================================================
     THE LIST: what's waiting for you.
     One list and one look for every kind of user. The same event reads differently for each of them:
     "new film is up" is a thing to watch for the player, a thing to know for the parent, a job done for the coach.
       player  the kid's own app          parent  the same events in a parent's words, plus scout and account
       coach   questions, homework, film   scout   replies from parents (parents always hear first)
       fan     games they follow, receipts tape / ended   a kid with only the Highlight Builder
     Each item: { id, k (the setting it belongs to), i, t (what happened), d (one line more), w (when), go:[button, link] }.
     Demo: a sample list, and "read" is remembered in this browser. Live: the same shape comes from the server.
     ============================================================ */
  var READ = 'gfn_notif_read';
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function readSet(role) { try { return (JSON.parse(localStorage.getItem(READ) || '{}')[role]) || []; } catch (e) { return []; } }
  function markRead(role, ids) { var all = {}; try { all = JSON.parse(localStorage.getItem(READ) || '{}'); } catch (e) {}
    var cur = all[role] || []; ids.forEach(function (id) { if (cur.indexOf(id) < 0) cur.push(id); }); all[role] = cur; try { localStorage.setItem(READ, JSON.stringify(all)); } catch (e) {} }
  function sample(role, c) {
    var kid = c.kid || 'Zach', par = c.parent || 'your parent', prof = 'profile.html?p=' + encodeURIComponent(c.slug || 'zach-riddle');
    if (role === 'player') return [
      { id: 'p-hw',   k: 'homework', i: '📝', n: 1, t: 'New homework from Coach Mike.', d: 'Kick return: count the blockers who held their man.', w: '1h ago · due Fri', go: ['Do it', 'plays.html#homework'] },
      { id: 'p-q',    k: 'reply',    i: '❓', n: 1, t: 'Coach Mike asked you about Play 14.', d: '“What hole should we hit here?”', w: '3h ago · vs Rams', go: ['Answer', 'film-room.html'] },
      { id: 'p-at',   k: 'tag',      i: '💬', n: 1, t: 'DeShawn tagged you on Play 15.', d: '“that cut was nasty 🔥”', w: '5h ago · vs Rams', go: ['See it', 'film-room.html'] },
      { id: 'p-film', k: 'film',     i: '🎞️', n: 1, t: 'New film is up.', d: 'vs Auburndale Rams, 64 plays.', w: '1d ago', go: ['Watch', 'film-room.html'] },
      { id: 'p-tag',  k: 'tag',      i: '🏷️', n: 0, t: 'You’re in Play 22.', d: 'Kick return +18. It can go in your Top 20.', w: '1d ago · vs Rams', go: ['Add it', 'highlights.html'] },
      { id: 'p-fol',  k: 'follower', i: '⭐', n: 1, t: 'John Smith follows you now.', d: 'He’s your uncle.', w: '2d ago', go: ['My profile', prof] },
      { id: 'p-note', k: 'tag',      i: '📌', n: 0, t: 'Coach note for the running backs.', d: '“Watch your landmarks on 14 before Tuesday.”', w: '2d ago', go: ['Board', 'board.html'] }];
    if (role === 'parent') return [
      { id: 'm-hw',   k: 'homework', i: '📝', n: 1, t: kid + ' has new homework from Coach Mike.', d: 'Due Friday.', w: '1h ago', go: ['See it', 'parent.html#week'] },
      { id: 'm-late', k: 'reminder', i: '⏰', n: 1, t: kid + ' still owes 1 homework.', d: '“Kick return: count the blockers…” is due Friday.', w: 'today', go: ['Remind ' + kid, 'parent.html#week'] },
      { id: 'm-scout', k: 'scout',   i: '🔭', n: 1, t: 'A verified scout wrote back about ' + kid + '.', d: 'Kathleen HS summer camp. ' + kid + ' hasn’t been told.', w: '8:05 AM', go: ['Read it', 'parent.html#inbox'] },
      { id: 'm-cal',  k: 'calendar', i: '🗓️', n: 1, t: 'Film session Tuesday, 6:30 PM.', d: 'Added to the team calendar.', w: '3h ago', go: ['Calendar', 'parent.html#week'] },
      { id: 'm-tag',  k: 'tag',      i: '🏷️', n: 0, t: kid + ' is in Play 22.', d: 'Kick return +18. It shows on ' + kid + '’s profile.', w: '1d ago', go: ['Profile', prof] },
      { id: 'm-film', k: 'film',     i: '🎞️', n: 0, t: 'New film is up.', d: 'vs Auburndale Rams. ' + kid + ' can watch it in the Film Room.', w: '1d ago' },
      { id: 'm-fol',  k: 'follower', i: '⭐', n: 0, t: 'John Smith follows ' + kid + ' now.', d: 'He asked as family: uncle.', w: '2d ago', go: ['Profile', prof] }];
    if (role === 'coach') return [
      { id: 'c-q',    k: 'reply',    i: '❓', n: 1, t: '3 players asked you a question.', d: 'On Plays 14, 9 and 31 from the Rams game.', w: '20m ago', go: ['Answer', 'coach.html'] },
      { id: 'c-hw',   k: 'homework', i: '📝', n: 1, t: 'Homework is coming in.', d: '“Kick return” is due Friday. See who still owes it.', w: '1h ago', go: ['See who', 'coach.html'] },
      { id: 'c-film', k: 'film',     i: '🎞️', n: 1, t: 'Your film is ready.', d: 'vs Auburndale Rams, 64 plays. Players and parents were told.', w: '1d ago', go: ['Open it', 'film-room.html'] },
      { id: 'c-cal',  k: 'calendar', i: '🗓️', n: 0, t: 'Film session Tuesday, 6:30 PM.', d: 'It’s on every player’s and parent’s calendar.', w: '1d ago', go: ['Open', 'coach.html'] },
      { id: 'c-fund', k: 'account',  i: '💵', n: 0, t: 'New fundraiser sales came in.', d: 'See which families sold passes this week.', w: '2d ago', go: ['See it', 'fundraiser.html'] }];
    if (role === 'tape') return [
      { id: 't-on',   k: 'builder',  i: '🎬', n: 1, t: 'Your Highlight Builder is on.', d: 'Pick your best plays and build your Top 20.', w: 'today', go: ['Open', 'highlights.html'] },
      { id: 't-game', k: 'film',     i: '🎞️', n: 1, t: 'New game you can pull plays from.', d: 'vs Lakeland Lumberjacks 12U. Your parent bought it in the store.', w: 'Jul 11', go: ['Add plays', 'highlights.html'] },
      { id: 't-prof', k: 'builder',  i: '👀', n: 0, t: 'Your profile is on.', d: 'Family and scouts can watch your tape once you save it.', w: 'today', go: ['My profile', prof] }];
    if (role === 'ended') return [
      { id: 'e-keep', k: 'builder',  i: '🎬', n: 1, t: 'Your season ended. Your tape didn’t.', d: 'Your Top 20 and your profile stay right here.', w: 'today', go: ['My Top 20', 'highlights.html'] }];
    if (role === 'scout') return [
      { id: 's-top',  k: 'film',     i: '🎬', n: 1, t: 'Zach Riddle has a new Top 20.', d: 'He’s on your board. Lakeland Lumberjacks 12U, RB.', w: '2h ago', go: ['Watch', 'player.html?p=zach-riddle'] },
      { id: 's-ok',   k: 'account',  i: '✅', n: 0, t: 'You’re verified.', d: 'Parents see the ✓ Verified scout badge on every request you send.', w: '3d ago' }];
    /* fan: a parent, grandparent or follower in the store */
    return [
      { id: 'f-live', k: 'calendar', i: '🎟️', n: 1, t: 'Game on Friday, 7:00 PM.', d: 'Lumberjacks 12U vs Winter Haven Storm. You follow Zach Riddle.', w: '2h ago', go: ['Game page', 'game.html?id=g1'] },
      { id: 'f-rec',  k: 'film',     i: '🎬', n: 1, t: 'A recording is ready.', d: 'Lumberjacks vs Auburndale Rams, W 21–14. You follow the team.', w: '1d ago', go: ['Watch', 'game.html?id=g2'] },
      { id: 'f-fam',  k: 'account',  i: '👨‍👩‍👧', n: 1, t: 'Maria Riddle added you to her family list.', d: 'You’ll hear about Zach’s games.', w: '2d ago' },
      { id: 'f-rcpt', k: 'account',  i: '🧾', n: 0, t: 'Your receipt.', d: 'Live stream, Lumberjacks vs Mulberry. We texted the link to the phone you gave.', w: '5d ago', go: ['My games', 'account.html#mygames'] }];
  }
  /* the list for one person. c.extra = live items to put first (a parent's shared good news, a scout's real replies).
     The settings decide what a player or parent sees: switch a kind off and it leaves the list. */
  function feed(role, c) {
    c = c || {}; var st = get(), who = role === 'parent' ? 'parent' : (role === 'player' || role === 'tape' || role === 'ended') ? 'kid' : '';
    var seen = readSet(role), list = (c.extra || []).concat(sample(role, c));
    if (who) list = list.filter(function (n) { return n.live || !st[n.k] || st[n.k][who] !== false; });
    return list.map(function (n) { var o = {}; for (var k in n) o[k] = n[k]; o.unread = !!n.n && seen.indexOf(n.id) < 0; return o; });
  }
  function unread(role, c) { return feed(role, c).filter(function (n) { return n.unread; }).length; }
  function foot(role, c) {
    c = c || {}; var kid = esc(c.kid || 'your player'), par = esc(c.parent || '');
    return role === 'parent' ? 'You get everything ' + kid + ' gets, plus scout and account messages. In the app and by email.'
      : role === 'coach' ? 'You get these in the app and by email. Players and parents hear about new film and homework on their own.'
      : role === 'scout' ? 'Every message about a player goes to the parent first. Players never see scout messages.'
      : role === 'fan' ? 'You get these here and by email. We only text the link to a game you bought.'
      : 'You get these in the app. ' + (par ? par + ' gets the same ones, in the app and by email. ' : 'Your parent gets the same ones by email. ') + 'We never text or email kids.';
  }
  function row(n) {
    var tag = n.go ? 'a' : 'div';
    return '<' + tag + ' class="notif' + (n.unread ? ' unread' : '') + '" data-nf="' + esc(n.id) + '"' + (n.go ? ' href="' + esc(n.go[1]) + '"' : '') + '>' +
      '<span class="notif-icon" aria-hidden="true">' + n.i + '</span><span class="notif-b"><b>' + esc(n.t) + '</b> ' + esc(n.d || '') + '<small>' + esc(n.w || '') + '</small></span>' +
      (n.go ? '<span class="notif-go">' + esc(n.go[0]) + '</span>' : '') + '</' + tag + '>';
  }
  /* the whole list: New, Earlier, the one-line rule, and where to change what you get */
  function html(role, c, settings) {
    css(); var L = feed(role, c), a = L.filter(function (n) { return n.unread; }), b = L.filter(function (n) { return !n.unread; });
    return '<div class="nf" data-nf-role="' + esc(role) + '">' +
      (L.length ? '' : '<p class="nf-empty">Nothing needs you right now.</p>') +
      (a.length ? '<div class="nf-group"><span>New</span><button type="button" data-nf-all>Mark all read</button></div>' + a.map(row).join('') : '') +
      (b.length ? '<div class="nf-group"><span>' + (a.length ? 'Earlier' : 'You’re all caught up') + '</span></div>' + b.map(row).join('') : '') +
      '<p class="nf-foot">' + foot(role, c) + (settings ? ' <a href="' + esc(settings) + '">Change what I get</a>' : '') + '</p></div>';
  }
  /* tapping one marks it read; "Mark all read" clears the lot. onChange(n) gets the new count for the bell. */
  function wireFeed(root, role, c, onChange, settings) {
    var box = root.querySelector('.nf'); if (!box) return;
    box.addEventListener('click', function (e) {
      if (e.target.closest('[data-nf-all]')) { markRead(role, feed(role, c).map(function (n) { return n.id; })); redraw(); return; }
      var r = e.target.closest('[data-nf]'); if (r) { markRead(role, [r.getAttribute('data-nf')]); if (r.tagName !== 'A') redraw(); else if (onChange) onChange(unread(role, c)); }
    });
    function redraw() { var t = document.createElement('div'); t.innerHTML = html(role, c, settings); box.innerHTML = t.firstChild.innerHTML; if (onChange) onChange(unread(role, c)); }
  }
  function css() {
    if (document.getElementById('gfnNotifCss')) return; var st = document.createElement('style'); st.id = 'gfnNotifCss';
    st.textContent = '.nf .notif{display:flex;align-items:center;gap:.8rem;padding:.8rem 1.1rem;color:inherit;text-decoration:none;font-size:.92rem;line-height:1.4;border-bottom:1px solid var(--line,rgba(255,255,255,.08));background:none}' +
      '.nf a.notif:hover{background:rgba(255,255,255,.04)}.nf .notif-b{flex:1;min-width:0}.nf .notif-b b{display:block}.nf .notif small{display:block;color:var(--muted,#8b96a8);font-size:.8rem;margin-top:.15rem}' +
      '.nf .notif-icon{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-size:1.05rem;background:var(--surface-2,rgba(255,255,255,.06));border:1px solid var(--line,rgba(255,255,255,.08))}' +
      '.nf .notif.unread{background:none}.nf .notif.unread .notif-icon{border-color:var(--acc,var(--yellow,#ffd200));box-shadow:0 0 0 3px color-mix(in srgb,var(--acc,var(--yellow,#ffd200)) 22%,transparent)}.nf .notif:not(.unread) .notif-b b{font-weight:600}' +
      '.nf .notif-go{flex:none;min-height:36px;display:inline-flex;align-items:center;padding:0 .8rem;border-radius:999px;font-size:.8rem;font-weight:800;white-space:nowrap;border:1px solid var(--line,rgba(255,255,255,.14));color:var(--acc,var(--yellow,#ffd200))}' +
      '.nf .notif.unread .notif-go{background:var(--acc,var(--yellow,#ffd200));border-color:transparent;color:#06121a}' +
      '.nf-group{display:flex;align-items:center;justify-content:space-between;padding:.8rem 1.1rem .35rem;font-size:.76rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#8b96a8)}' +
      '.nf-group button{background:none;border:none;color:var(--acc,var(--yellow,#ffd200));font:inherit;letter-spacing:0;text-transform:none;font-size:.84rem;cursor:pointer;min-height:36px;padding:0 .2rem}' +
      '.nf-foot{padding:.9rem 1.1rem 1.1rem;font-size:.84rem;line-height:1.5;color:var(--muted,#8b96a8)}.nf-foot a{color:var(--acc,var(--yellow,#ffd200));white-space:nowrap}.nf-empty{padding:1.6rem 1.1rem .4rem;text-align:center;color:var(--muted,#8b96a8)}';
    document.head.appendChild(st);
  }
  window.GFNNotify = { TYPES: TYPES, get: get, set: set, line: line, panel: panel, wire: wire, allow: allow,
    feed: feed, unread: unread, html: html, wireFeed: wireFeed, foot: foot, markRead: markRead };
})();
