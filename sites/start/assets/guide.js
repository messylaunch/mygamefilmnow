/* ============================================================
   GameFilmNow — the demo guide (same file in start/, app/, team/)

   A small floating card that walks a demo visitor through the product
   one page at a time, as the right person (league, coach, parent,
   player, fan). It steps aside while a page's tips or a pop-up are open.

   • State lives in localStorage gfn_tour; links.js carries it (and the
     visitor's answers, gfn_demo_lead) to the other two sites.
   • After a few clicks it asks, once, who they are + an email.
   • The last stop sells: pricing + "have someone reach out".
   Loaded by demo.js only while demo mode is on.
   ============================================================ */
(function () {
  if (window.GFNTour) return;
  var KEY = 'gfn_tour', LEAD = 'gfn_demo_lead', ASK_AFTER = 4;
  var A = 'https://app.mygamefilmnow.com/', T = 'https://team.mygamefilmnow.com/', S = 'https://start.mygamefilmnow.com/';

  /* each stop: [who to be, page, title, what it is, try this] */
  var TRACKS = {
    league: { icon: '🏟️', label: 'League director', sub: 'Your dashboard, money and families', price: S + 'leagues.html#pricing', steps: [
      ['league', A + 'league.html', 'Your league dashboard', 'Every team, every sale and every change — in one place.', 'Open <b>Purchases</b>, then <b>Team changes</b>.'],
      ['fan', A + 'game.html?id=g2', 'What families see', 'A grandparent three states away finds the game and watches on any screen.', 'Tap <b>Buy</b> — the card is fake — then jump to any play.'],
      ['player', T + 'fundraiser.html', 'The fundraiser that pays you back', 'Each player lists their Top 20 supporters. Sales roll up to the team and the league.', 'Add a name to the <b>Top 20</b> and watch the tier bar move.'],
      ['coach', A + 'crm.html', 'Coaches email their fans', 'Big-win emails and game-day reminders in two taps.', 'Pick the <b>Big win</b> template and see who it reaches.'],
      ['scout', A + 'scout.html', 'Scouts — the safe way', 'Verified scouts watch film. Every message goes to a parent, never the kid.', 'Search for a running back and open a player.'] ] },
    coach: { icon: '📋', label: 'Coach', sub: 'Games, film study and your fans', price: S + 'leagues.html#pricing', steps: [
      ['coach', A + 'coach.html', 'Your coach tools', 'Schedule, team colors, fans and the Film Booth — one tap apart.', 'Look at <b>Schedule</b> and try adding a game.'],
      ['coach', T + 'coach.html', 'The Film Booth', 'Assign film homework on the exact plays. 30 minutes a week is plenty.', 'Tap <b>Assign film homework</b> and pick a play.'],
      ['player', T + 'film-room.html', 'What your players see', 'Every play, tagged to the kid who made it, with your notes.', 'Watch a play, then tap <b>📚 Study</b> to ask Coach about it.'],
      ['coach', A + 'crm.html', 'Your fans and emails', 'See who watches and send a thank-you or big-win email.', 'Pick the <b>Big win</b> template.'] ] },
    parent: { icon: '👪', label: 'Parent', sub: 'Watch, keep up, help your player', price: S + 'index.html#pricing', steps: [
      ['parent', A + 'game.html?id=g2', 'Watch your kid\'s game', 'Live or the full recording, on your phone or TV.', 'Tap <b>Buy</b> — the card is fake — then jump to any play.'],
      ['parent', T + 'parent.html', 'Your parent page', 'Homework, the calendar and every message — without reading over their shoulder.', 'Tap <b>Remind</b> on a missed homework.'],
      ['parent', T + 'fundraiser.html?tab=mail', 'Share their best plays', 'Send a clip to family. You approve every email your player asks to send.', 'Pick a play and a template, then send it.'],
      ['parent', A + 'account.html', 'Everything you bought', 'My Games, your 3 devices, and your player\'s privacy settings.', 'Scroll to <b>Your devices</b>.'] ] },
    player: { icon: '🏈', label: 'Player', sub: 'Your film, your reel, your fans', price: S + 'index.html#pricing', steps: [
      ['player', T + 'index.html', 'Your Film Room', 'Coach\'s homework comes first. Everything else is a tap away.', 'Look at <b>Up next</b>, then open a play.'],
      ['player', T + 'film-room.html', 'Study the tape', 'Every play from every game. Tag yourself so it lands in your tape.', 'Tap <b>Prev / Next</b>, then <b>🏷️ Tag me</b>.'],
      ['player', T + 'highlights.html', 'Build your highlight reel', 'Pick plays, spotlight yourself, add music.', 'Add 3 plays and press play.'],
      ['player', A + 'player.html?p=zach-riddle', 'Your public page', 'Your best plays for family and scouts — never your phone or address.', 'Hit <b>Play all</b>.'] ] },
    fan: { icon: '🎟️', label: 'Fan or family', sub: 'Find a game and watch', price: S + 'index.html#pricing', steps: [
      ['visitor', A + 'index.html', 'Find your team', 'Search a team, town, league or player.', 'Type <b>Lumberjacks</b> in the search box.'],
      ['fan', A + 'game.html?id=g2', 'Watch a game', 'One game, the whole season, live or recorded.', 'Tap <b>Buy</b> — the card is fake — then jump to any play.'],
      ['fan', A + 'team.html?id=eagles12u', 'The team page', 'Schedule, roster and the team\'s local sponsors.', 'Tap <b>Follow</b> to hear when new games post.'],
      ['fan', A + 'tournament.html', 'Tournaments', 'A live bracket and every game in one place.', 'Open the bracket.'] ] }
  };
  var ORDER = ['league', 'coach', 'parent', 'player', 'fan'];

  function get() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } }
  function put(s) { try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) {} }
  function lead() { try { return JSON.parse(localStorage.getItem(LEAD)) || null; } catch (e) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* which of our 3 sites + page is this, and is it a stop's page? */
  function siteNow() { var p = location.pathname, h = location.hostname;
    return /\/start\//.test(p) ? 'start' : /\/app\//.test(p) ? 'app' : /\/team\//.test(p) ? 'team' : /^team\.|-team\./.test(h) ? 'team' : /^app\.|gamefilmnow-app/.test(h) ? 'app' : 'start'; }
  function pageNow() { return location.pathname.split('/').pop() || 'index.html'; }
  function siteOf(url) { var m = url.match(/^https:\/\/(start|app|team)\./); return m ? m[1] : 'start'; }
  function pageOf(url) { return (url.split('?')[0].split('#')[0].split('/').pop()) || 'index.html'; }
  function onStop(st) { return siteOf(st[1]) === siteNow() && pageOf(st[1]) === pageNow(); }

  function go(url, who) { if (window.GFNDemo) GFNDemo.as(who || '', url); else location.href = url; }

  /* ---------- styles ---------- */
  function css() {
    if (document.getElementById('gtrCss')) return;
    var s = document.createElement('style'); s.id = 'gtrCss';
    s.textContent =
      '.gtr{position:fixed;right:16px;bottom:72px;z-index:302;width:min(330px,calc(100vw - 24px));background:#101218;color:#eef0f4;border:1px solid #ffd200;border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.55);font:14px/1.4 system-ui,sans-serif;padding:.85rem .95rem .9rem;transition:opacity .2s,transform .2s}' +
      '.gtr.hide{opacity:0;transform:translateY(10px);pointer-events:none}' +
      '.gtr-h{display:flex;align-items:center;gap:.5rem;font-size:.7rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#ffd200}.gtr-h span{flex:1}.gtr-h button{all:unset;cursor:pointer;color:#9aa0ad;font-size:1rem;padding:0 .2rem}' +
      '.gtr-bar{height:4px;border-radius:4px;background:#22252f;margin:.45rem 0 .6rem;overflow:hidden}.gtr-bar i{display:block;height:100%;background:#ffd200;border-radius:4px}' +
      '.gtr b.t{display:block;font-size:1.02rem;margin-bottom:.15rem}.gtr p{margin:0;color:#c9ccd4;font-size:.86rem}.gtr .try{margin-top:.55rem;padding:.5rem .6rem;border-radius:10px;background:rgba(255,210,0,.08);border:1px dashed rgba(255,210,0,.45);font-size:.84rem}' +
      '.gtr-f{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.7rem}.gtr-f button{all:unset;cursor:pointer;font-weight:800;font-size:.8rem;padding:.5rem .75rem;border-radius:10px;border:1px solid #2a2d38;text-align:center}.gtr-f button:hover{border-color:#ffd200}.gtr-f .pri{background:#ffd200;color:#0a0a0c;border-color:#ffd200;flex:1}' +
      '.gtr-pill{position:fixed;right:16px;bottom:72px;z-index:302;all:unset;position:fixed;right:16px;bottom:72px;z-index:302;cursor:pointer;padding:.55rem .85rem;border-radius:999px;background:#101218;color:#ffd200;border:1px solid #ffd200;font:800 .8rem/1 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.45)}' +
      'html.fr-shell .gtr,html.fr-shell .gtr-pill{bottom:calc(146px + env(safe-area-inset-bottom))}@media(min-width:940px){html.fr-shell .gtr,html.fr-shell .gtr-pill{bottom:72px}}' +
      '@media(max-width:600px){.gtr{right:8px;left:8px;width:auto}}' +
      '.gtr-pick{display:grid;gap:.4rem;margin-top:.6rem}.gtr-pick button{all:unset;cursor:pointer;display:flex;gap:.55rem;align-items:center;padding:.5rem .6rem;border:1px solid #2a2d38;border-radius:11px}.gtr-pick button:hover{border-color:#ffd200}.gtr-pick i{font-style:normal;font-size:1.2rem}.gtr-pick small{display:block;color:#9aa0ad;font-size:.72rem}' +
      /* the questions */
      '.gq-back{position:fixed;inset:0;z-index:9995;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:12px}' +
      '.gq{width:min(440px,100%);max-height:calc(100vh - 24px);overflow-y:auto;background:#101218;color:#eef0f4;border:1px solid #2a2d38;border-radius:18px;padding:1.2rem 1.2rem 1rem;font:14px/1.45 system-ui,sans-serif;box-shadow:0 24px 70px rgba(0,0,0,.6)}' +
      '.gq h3{margin:0 0 .2rem;font-size:1.2rem}.gq>p{margin:0 0 .8rem;color:#9aa0ad;font-size:.88rem}.gq label.l{display:block;font-size:.74rem;font-weight:800;color:#9aa0ad;text-transform:uppercase;letter-spacing:.06em;margin:.7rem 0 .3rem}' +
      '.gq input[type=email],.gq input[type=text],.gq select{width:100%;box-sizing:border-box;padding:.65rem .7rem;border-radius:10px;border:1px solid #2a2d38;background:#0a0b0f;color:#eef0f4;font:inherit}' +
      '.gq-ch{display:flex;flex-wrap:wrap;gap:.35rem}.gq-ch label{cursor:pointer}.gq-ch input{position:absolute;opacity:0}.gq-ch span{display:inline-block;padding:.4rem .65rem;border-radius:999px;border:1px solid #2a2d38;font-size:.8rem;font-weight:700}.gq-ch input:checked+span{border-color:#ffd200;background:rgba(255,210,0,.12);color:#ffd200}.gq-ch input:focus-visible+span{outline:2px solid #ffd200}' +
      '.gq-f{display:flex;gap:.5rem;margin-top:1rem}.gq-f button{all:unset;cursor:pointer;font-weight:800;padding:.7rem .9rem;border-radius:11px;border:1px solid #2a2d38;text-align:center}.gq-f .pri{flex:1;background:#ffd200;color:#0a0a0c}' +
      '.gq .err{color:#ff6b6b;font-size:.82rem;margin-top:.4rem;min-height:1em}.gq small.n{display:block;color:#7d838f;font-size:.72rem;margin-top:.6rem}';
    document.head.appendChild(s);
  }

  /* ---------- the questions (email + who they are) ---------- */
  var WHO = ['League director', 'Athletic director', 'Coach', 'Parent', 'Player', 'Fan or family', 'Other'];
  var WHO_OF = { league: 'League director', coach: 'Coach', parent: 'Parent', player: 'Player', fan: 'Fan or family' };
  function ask(why, then) {
    if (document.querySelector('.gq-back')) return;
    css();
    var st = get() || {}, L = lead() || {}, pre = L.who || WHO_OF[st.track] || 'League director';
    var head = why === 'price' ? ['💰 Get pricing for your team', 'Tell us a little and we\'ll send pricing and a recap of what you saw.']
      : ['👋 Quick — who are you?', 'Two taps, so we show you the right things and send a recap. No spam, no call unless you ask.'];
    var b = document.createElement('div'); b.className = 'gq-back';
    b.innerHTML = '<form class="gq" novalidate role="dialog" aria-modal="true" aria-label="' + esc(head[0]) + '"><h3>' + head[0] + '</h3><p>' + head[1] + '</p>' +
      '<label class="l">I\'m a…</label><div class="gq-ch">' + WHO.map(function (w) { return '<label><input type="radio" name="who" value="' + esc(w) + '"' + (w === pre ? ' checked' : '') + '><span>' + esc(w) + '</span></label>'; }).join('') + '</div>' +
      '<label class="l" for="gqEmail">Email</label><input type="email" id="gqEmail" autocomplete="email" placeholder="you@example.com" value="' + esc(L.email || '') + '">' +
      '<label class="l" for="gqOrg">League, team or school <span style="text-transform:none;font-weight:600">(optional)</span></label><input type="text" id="gqOrg" autocomplete="organization" value="' + esc(L.org || '') + '">' +
      '<label class="l" for="gqTeams">How many teams?</label><select id="gqTeams"><option value="">Pick one</option><option>1 team</option><option>2–5 teams</option><option>6–15 teams</option><option>16+ teams</option><option>Just me / my family</option></select>' +
      '<label class="l" for="gqWhen">When would you start?</label><select id="gqWhen"><option value="">Pick one</option><option>This season</option><option>Next season</option><option>Just looking</option></select>' +
      '<input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">' +
      '<div class="err" id="gqErr" role="alert"></div>' +
      '<div class="gq-f"><button type="button" data-no>' + (why === 'price' ? 'Back' : 'Not now') + '</button><button type="submit" class="pri">' + (why === 'price' ? 'Show me pricing →' : 'Keep going →') + '</button></div>' +
      '<small class="n">We\'ll email you a recap and pricing. Unsubscribe in one tap.</small></form>';
    document.body.appendChild(b);
    var f = b.querySelector('form'); f.gqEmail.focus();
    function close() { b.remove(); render(); }
    b.querySelector('[data-no]').onclick = close;
    b.addEventListener('click', function (e) { if (e.target === b) close(); });
    document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { document.removeEventListener('keydown', k); if (document.body.contains(b)) close(); } });
    f.onsubmit = function (e) {
      e.preventDefault();
      var email = f.gqEmail.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { b.querySelector('#gqErr').textContent = 'Add an email so we can send it to you.'; f.gqEmail.focus(); return; }
      var who = (f.querySelector('[name=who]:checked') || {}).value || '', teams = f.gqTeams.value, when = f.gqWhen.value;
      var o = { name: L.name || '', email: email, org: f.gqOrg.value.trim(), who: who, source: 'demo', website: f.website.value, page: location.href,
        note: ['Demo questions', teams && 'Teams: ' + teams, when && 'Start: ' + when, st.track && 'Tour: ' + TRACKS[st.track].label, why === 'price' && 'Asked for pricing'].filter(Boolean).join(' · ') };
      try { localStorage.setItem(LEAD, JSON.stringify({ name: o.name, email: email, org: o.org, who: who, teams: teams, when: when, at: Date.now() })); } catch (x) {}
      if (window.GFNApi) GFNApi.call('/leads', { body: o }).catch(function () {}); // never hold up the demo on our network
      b.remove();
      if (then) then(); else render();
    };
  }

  /* ---------- the floating card ---------- */
  var card = null;
  function kill() { if (card) { card.remove(); card = null; } }
  function render() {
    var st = get(); kill();
    if (!st || !TRACKS[st.track]) return;
    css();
    var tr = TRACKS[st.track], n = tr.steps.length, i = Math.min(st.i, n);
    var bar = document.querySelector('.gd-bar'); if (bar) bar.remove(); // the tour replaces the slim demo bar
    if (st.min) {
      card = document.createElement('button'); card.type = 'button'; card.className = 'gtr-pill';
      card.innerHTML = '🧭 ' + (i < n ? 'Step ' + (i + 1) + ' of ' + n : 'Tour done') + ' · ' + esc(tr.label);
      card.onclick = function () { st.min = false; put(st); render(); };
      document.body.appendChild(card); return;
    }
    card = document.createElement('div'); card.className = 'gtr'; card.setAttribute('role', 'complementary'); card.setAttribute('aria-label', 'Demo tour');
    var head = '<div class="gtr-h"><span>' + tr.icon + ' ' + esc(tr.label) + ' tour · ' + (i < n ? (i + 1) + ' of ' + n : 'done') + '</span><button data-min aria-label="Make smaller">–</button><button data-end aria-label="End the tour">✕</button></div>' +
      '<div class="gtr-bar"><i style="width:' + Math.round(Math.min(i + (i < n && onStop(tr.steps[i]) ? .5 : 0), n) / n * 100) + '%"></i></div>';
    var body, foot;
    if (i >= n) { // the finish line sells
      var others = ORDER.filter(function (k) { return k !== st.track && !(st.done || []).includes(k); });
      body = '<b class="t">🎉 That\'s the ' + esc(tr.label.toLowerCase()) + ' side.</b><p>Like what you see? Get pricing for your team — or have someone walk you through it.</p>';
      foot = '<button class="pri" data-price>💰 Get pricing</button><button data-talk>📞 Talk to us</button>' +
        (others.length ? '</div><div class="gtr-pick">' + others.slice(0, 2).map(function (k) { var t = TRACKS[k]; return '<button data-track="' + k + '"><i>' + t.icon + '</i><span><b>See it as a ' + esc(t.label.toLowerCase()) + '</b><small>' + esc(t.sub) + '</small></span></button>'; }).join('') : '');
    } else {
      var s = tr.steps[i];
      if (onStop(s)) {
        body = '<b class="t">' + esc(s[2]) + '</b><p>' + esc(s[3]) + '</p><div class="try">👉 Try this: ' + s[4] + '</div>';
        foot = (window.GFNTips && GFNTips.has() ? '<button data-show>💡 Show me</button>' : '') +
          '<button class="pri" data-next>' + (i + 1 < n ? 'Next: ' + esc(tr.steps[i + 1][2]) + ' →' : 'Finish →') + '</button>';
      } else {
        body = '<b class="t">Exploring? Go for it.</b><p>Your tour is waiting at step ' + (i + 1) + ': <b>' + esc(s[2]) + '</b>.</p>';
        foot = '<button class="pri" data-back>Back to step ' + (i + 1) + ' →</button><button data-skip>Skip it</button>';
      }
    }
    card.innerHTML = head + body + '<div class="gtr-f">' + foot + '</div>';
    document.body.appendChild(card);
    function on(sel, fn) { var e = card.querySelector(sel); if (e) e.onclick = fn; }
    on('[data-min]', function () { st.min = true; put(st); render(); });
    on('[data-end]', function () { if (!confirm('End the tour? You can start it again from the 🎬 Demo button.')) return; put(null); kill(); });
    on('[data-show]', function () { GFNTips.replay(); });
    on('[data-next]', function () { st.i = i + 1; put(st); if (st.i < n) { var x = tr.steps[st.i]; go(x[1], x[0]); } else render(); });
    on('[data-back]', function () { go(tr.steps[i][1], tr.steps[i][0]); });
    on('[data-skip]', function () { st.i = i + 1; put(st); if (st.i < n) { var x = tr.steps[st.i]; go(x[1], x[0]); } else render(); });
    on('[data-price]', function () { var p = function () { go(tr.price); }; if ((lead() || {}).email) { note('Asked for pricing'); p(); } else ask('price', p); });
    on('[data-talk]', function () { go(A + 'demo.html#talk'); });
    card.querySelectorAll('[data-track]').forEach(function (b) { b.onclick = function () { start(b.dataset.track); }; });
  }
  function note(text) { var L = lead(); if (L && L.email && window.GFNApi) GFNApi.call('/leads', { body: { email: L.email, name: L.name || '', org: L.org || '', who: L.who || '', source: 'demo', note: text, page: location.href } }).catch(function () {}); }

  /* step aside while a page's tips, a pop-up, the help chat or the demo panel is open */
  function busy() { return !!document.querySelector('.gt-card, .gq-back, #gfnModal.open, .gh-root.open, .gd-panel.open, .modal-back.open, .fr-sheet.open, .ac-sheet.open'); }
  setInterval(function () { if (card) card.classList.toggle('hide', busy()); }, 400);

  /* after a few clicks, ask who they are (once) */
  document.addEventListener('click', function (e) {
    var st = get(); if (!st) return;
    var t = e.target.closest && e.target.closest('a,button,[role=button],summary'); if (!t || t.closest('.gtr,.gtr-pill,.gq-back,.gd-panel,.gd-fab')) return;
    st.clicks = (st.clicks || 0) + 1; put(st);
    if (st.clicks >= ASK_AFTER && !st.asked && !(lead() || {}).email) { st.asked = 1; put(st); setTimeout(function () { if (!busy()) ask('who'); else { var s2 = get(); if (s2) { s2.asked = 0; s2.clicks = ASK_AFTER - 1; put(s2); } } }, 700); }
  }, true);

  function start(track) {
    var st = get() || {}, done = st.done || [];
    if (st.track && st.i >= TRACKS[st.track].steps.length && !done.includes(st.track)) done.push(st.track);
    st = { track: track, i: 0, done: done, clicks: st.clicks || 0, asked: st.asked || 0, min: false };
    put(st);
    var s = TRACKS[track].steps[0]; go(s[1], s[0]);
  }
  /* "who are you?" chooser — used by the 🎬 Demo panel and the demo page */
  function chooser() {
    css(); kill();
    card = document.createElement('div'); card.className = 'gtr';
    card.innerHTML = '<div class="gtr-h"><span>🧭 Take the tour</span><button data-end aria-label="Close">✕</button></div><p style="margin-top:.4rem">Who are you? We\'ll show you your side, one page at a time.</p>' +
      '<div class="gtr-pick">' + ORDER.map(function (k) { var t = TRACKS[k]; return '<button data-track="' + k + '"><i>' + t.icon + '</i><span><b>' + esc(t.label) + '</b><small>' + esc(t.sub) + '</small></span></button>'; }).join('') + '</div>';
    document.body.appendChild(card);
    card.querySelector('[data-end]').onclick = function () { kill(); render(); };
    card.querySelectorAll('[data-track]').forEach(function (b) { b.onclick = function () { start(b.dataset.track); }; });
  }

  window.GFNTour = { tracks: TRACKS, order: ORDER, start: start, pick: chooser, ask: ask, state: get, lead: lead,
    end: function () { put(null); kill(); }, render: render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(render, 300); }); else setTimeout(render, 300);
})();
