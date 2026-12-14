/* ============================================================
   GFNNotify — who hears about what.
   Players: a push notification in the app (no texts, no email — we never
   collect a child's contact info). Parents: an email (and the same push if
   they have the app). Some things only ever go to the parent.
   Demo: settings live in this browser. Phase 1: per family, on the server,
   sent through the push service + email (GoHighLevel).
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
  window.GFNNotify = { TYPES: TYPES, get: get, set: set, line: line, panel: panel, wire: wire, allow: allow };
})();
