/* ============================================================
   GFNAI — the ✨ buttons (demo).
   Demo: a small local rewriter so the flow can be clicked through.
   Phase 1: each call goes to our server, which calls the AI model and
   charges the team's AI credits (see COST below). Same function names.
   ============================================================ */
(function () {
  var KEY = 'gfn_ai_credits', SEASON = 500;
  /* credits each action costs — what we budget per team per season */
  var COST = { polish: 1, homework: 1, reply: 1, notes: 1, bracket: 5, logo: 3, teamphoto: 8, photo: 0 };

  function left() { var v = localStorage.getItem(KEY); return v == null ? 412 : +v; }
  function spend(kind) { var n = Math.max(0, left() - (COST[kind] || 1)); localStorage.setItem(KEY, n); return n; }

  var FILLER = /\b(hey|so|um+|uh+|like|you know|i guess|basically|just|kinda|sorta|ok so|alright)\b[,]?\s*/gi;
  function tidy(t) {
    t = String(t || '').replace(/\s+/g, ' ').trim();
    t = t.replace(FILLER, '').replace(/\s+([,.?!])/g, '$1').replace(/([,.?!])(?=\w)/g, '$1 ').replace(/\s{2,}/g, ' ').trim();
    t = t.replace(/\bi\b/g, 'I').replace(/\bu\b/gi, 'you').replace(/\bur\b/gi, 'your').replace(/\bwanna\b/gi, 'want to').replace(/\bgonna\b/gi, 'going to');
    t = t.replace(/(^|[.?!]\s+)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
    return t;
  }
  function type(t) {
    var s = String(t || '').toLowerCase();
    if (!s.trim()) return null;
    if (/\b(just )?(watch|look at|study)\b/.test(s) && !/[?]/.test(s) && !/\b(what|which|who|why|how)\b/.test(s)) return 'watch';
    if (/\b(why|explain|describe|tell me|how would|how do|what would you|in your own words)\b/.test(s)) return 'text';
    return 'choice';
  }
  var BANK = [
    [/\b(hole|gap|hit|run(ning)? lane|cut ?back|bounce)\b/, ['2 hole', '4 hole', 'Bounce it outside', 'Cut it back']],
    [/\b(coverage|cover|zone|man|safety|safeties)\b/, ['Cover 2', 'Cover 3', 'Man coverage', 'Cover 0 blitz']],
    [/\b(blitz|pressure|rush)\b/, ['Mike linebacker', 'Will linebacker', 'Strong safety', 'Nobody — 4-man rush']],
    [/\b(block|pull|guard|tackle|kick ?out|seal)\b/, ['Kick out the end', 'Seal the linebacker', 'Double team, then climb', 'Reach block']],
    [/\b(route|read|throw|open|receiver|qb)\b/, ['The flat', 'The curl', 'The post', 'Check it down']],
    [/\b(edge|contain|set the edge|outside)\b/, ['The defensive end', 'The outside linebacker', 'The corner', 'Nobody — that was the bust']],
    [/\b(count|how many)\b/, ['2', '3', '4', '5']],
    [/\b(who)\b/, ['#17 Zach', '#23 DeShawn', '#54 Tommy', '#7 Antoine']]
  ];
  function choices(t) {
    var s = String(t || '').toLowerCase();
    for (var i = 0; i < BANK.length; i++) if (BANK[i][0].test(s)) return BANK[i][1].slice();
    return ['Yes', 'No', 'Not sure — show me in film'];
  }
  function homework(t) {
    var q = tidy(t), tail = '';
    var m = q.match(/[,.]?\s*(explain( it| why)?|tell me why|why)[.?!]*$/i);
    if (m && m.index > 8) { q = q.slice(0, m.index); tail = ' Explain in a sentence or two.'; }
    var k = tail ? 'text' : type(q);
    if (k !== 'watch' && q && !/[?]$/.test(q)) q = q.replace(/[.!]+$/, '') + '?';
    if (k === 'watch' && q && !/[.!]$/.test(q)) q += '.';
    q += tail;
    if (q.length > 160) q = q.slice(0, 157).replace(/\s+\S*$/, '') + '…';
    return { text: q, type: k, choices: k === 'choice' ? choices(q) : [] };
  }
  function reply(t) {
    var r = tidy(t);
    if (r && !/[.?!]$/.test(r)) r += '.';
    return r;
  }

  window.GFNAI = { COST: COST, SEASON: SEASON, left: left, spend: spend, tidy: tidy, type: type, choices: choices, homework: homework, reply: reply,
    chip: function () { return '✨ ' + left() + ' of ' + SEASON + ' AI credits left this season'; } };
})();
