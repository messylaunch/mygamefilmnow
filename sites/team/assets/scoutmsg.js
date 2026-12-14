/* ============================================================
   GameFilmNow — scout ↔ parent messages (same file in app/ and team/)

   A scout never messages a player. Every request is a thread between the
   scout and the player's PARENT. The parent can reply, decline, block, or
   "share with" their player — which sends the player a short, kid-safe
   note in their app (no scout contact info, no way to reply).
   Demo: saved in this browser. Phase 1 = server, with email relay so
   neither side sees the other's email address unless the parent shares it.
   ============================================================ */
window.GFNScoutMsg = (function () {
  var KEY = 'gfn_scout_threads';
  var SEED = [{
    id: 's1', slug: 'zach-riddle', player: 'Zach Riddle', parent: 'Maria R.',
    scout: { name: 'T. Alvarez', title: 'Assistant coach · Kathleen HS' },
    why: 'Invite to a camp or clinic', state: 'open', unread: { parent: 1, scout: 0 }, shared: false,
    msgs: [
      { by: 'scout', t: "Hi — I watched Zach's highlight reel and the Auburndale game. We'd love to invite Zach to our summer youth camp (free). Happy to answer any questions.", at: 'Jul 6 · 2:10 PM' },
      { by: 'parent', t: 'Thanks for reaching out! What are the dates, and is there any cost?', at: 'Jul 6 · 6:45 PM' },
      { by: 'scout', t: "June 15–18, 9 AM to noon at Kathleen HS. It's free — players just bring cleats and water. I can send the flyer here.", at: 'Jul 7 · 8:05 AM' }
    ]
  }];
  function read() { try { var v = JSON.parse(localStorage.getItem(KEY)); if (v && v.length) return v; } catch (e) {} return JSON.parse(JSON.stringify(SEED)); }
  function write(v) { localStorage.setItem(KEY, JSON.stringify(v)); }
  function now() { return new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(',', ' ·'); }
  var api = {
    all: read,
    get: function (id) { return read().filter(function (t) { return t.id === id; })[0] || null; },
    forPlayer: function (slug) { return read().filter(function (t) { return t.slug === slug; }); },
    start: function (o) {
      var v = read(), id = 'sr' + Date.now().toString(36);
      v.unshift({ id: id, slug: o.slug, player: o.player, parent: o.parent || 'Parent', scout: o.scout, why: o.why, state: 'open',
        unread: { parent: 1, scout: 0 }, shared: false, msgs: [{ by: 'scout', t: o.text, at: now() }] });
      write(v); return id;
    },
    reply: function (id, by, text) {
      var v = read(); v.forEach(function (t) { if (t.id === id) { t.msgs.push({ by: by, t: text, at: now() }); t.unread[by === 'scout' ? 'parent' : 'scout'] = 1; if (by === 'parent') t.state = 'open'; } });
      write(v);
    },
    set: function (id, state) { var v = read(); v.forEach(function (t) { if (t.id === id) { t.state = state; t.unread.scout = 1; } }); write(v); },
    share: function (id) { var v = read(); v.forEach(function (t) { if (t.id === id) t.shared = true; }); write(v); },
    seen: function (id, who) { var v = read(); v.forEach(function (t) { if (t.id === id) t.unread[who] = 0; }); write(v); },
    /* what the player gets if the parent shares it — no names, no contact, no reply */
    kidNote: function (t) { var org = (t.scout.title || '').split(' · ').pop() || 'A coach';
      var what = /^Invite to /.test(t.why) ? 'invited you to ' + t.why.replace(/^Invite to /, '') : /tryout/i.test(t.why) ? 'wants to see you at a tryout' : 'liked your film';
      return '🎉 ' + org + ' watched your plays and ' + what + '! Ask your parent for the details.'; }
  };
  return api;
})();
