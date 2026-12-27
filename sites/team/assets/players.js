/* ============================================================
   GameFilmNow — player directory (same file in app/ and team/)

   One list of players for every roster, profile, @mention and
   Player Pass. A player only gets a public profile once a parent
   activates a Player Pass (season or tournament) — everyone else
   shows on the roster as name + number with "No profile yet".

   photo: an action shot cut from game film (back of the jersey —
   no face close-ups unless a parent uploads one). null = placeholder.
   Phase 1: this comes from the database.
   ============================================================ */
window.GFNPlayers = (function () {
  var P = {
    /* ---- Lakeland Lumberjacks 12U ---- */
    'zach-riddle':    { name:'Zach Riddle',    num:17, pos:'RB', team:'eagles12u', photo:'assets/players/zach-riddle.jpg',    pass:'Fall Season 2026',
                        bio:'Two-hole runner. Film junkie. Trying to make varsity by 9th grade. 🪓', stats:[['Rushing yards','486'],['Touchdowns','7'],['Yards / carry','6.8']],
                        tagged:19, views:412, followers:8, seasons:3, reel:'2026 Season Reel · 18 plays · 2:14' },
    'antoine-carter': { name:'Antoine Carter', num:7,  pos:'QB', team:'eagles12u', photo:null,                                 pass:'Fall Season 2026',
                        bio:'', stats:[['Passing yards','702'],['TD passes','9']], tagged:11, views:188, followers:5, seasons:2, reel:null },
    'deshawn-willis': { name:'DeShawn Willis', num:23, pos:'WR', team:'eagles12u', photo:'assets/players/deshawn-willis.jpg', pass:'Fall Season 2026',
                        bio:'Hands like glue. Ask me about the Plant City game.', stats:[['Receptions','24'],['Receiving yards','331'],['Touchdowns','4']],
                        tagged:14, views:265, followers:6, seasons:2, reel:'Fall 2026 Catches · 11 plays · 1:20' },
    'tommy-vega':     { name:'Tommy Vega',     num:54, pos:'LB', team:'eagles12u', photo:'assets/players/tommy-vega.jpg',     pass:'Winter Haven Classic',
                        bio:'', stats:[['Tackles','38'],['Interceptions','1']], tagged:7, views:96, followers:3, seasons:1, reel:null },
    'isaiah-grant':   { name:'Isaiah Grant',   num:25, pos:'RB', team:'eagles12u', photo:'assets/players/isaiah-grant.jpg',   pass:'Fall Season 2026',
                        bio:'Kick returner. Fastest kid on the team (ask anybody).', stats:[['Kick return yards','214'],['Touchdowns','2']],
                        tagged:6, views:120, followers:4, seasons:1, reel:null },
    'marcus-lee':     { name:'Marcus Lee',     num:55, pos:'OL', team:'eagles12u' },
    'mason-hill':     { name:'Mason Hill',     num:3,  pos:'CB', team:'eagles12u' },
    'luis-ramos':     { name:'Luis Ramos',     num:12, pos:'WR', team:'eagles12u' },
    'caleb-owens':    { name:'Caleb Owens',    num:29, pos:'S',  team:'eagles12u' },
    'jamal-pierce':   { name:'Jamal Pierce',   num:72, pos:'DL', team:'eagles12u' },
    'eli-carter':     { name:'Eli Carter',     num:44, pos:'FB', team:'eagles12u' },
    /* ---- Winter Haven Storm 12U ---- */
    'jayden-brooks':  { name:'Jayden Brooks',  num:4,  pos:'QB', team:'storm12u', photo:null, pass:'Fall Season 2026',
                        bio:'', stats:[], tagged:5, views:61, followers:2, seasons:1, reel:null },
    'chris-otero':    { name:'Chris Otero',    num:21, pos:'RB', team:'storm12u' },
    'nate-coleman':   { name:'Nate Coleman',   num:57, pos:'LB', team:'storm12u' },
    /* ---- Lakeland Lumberjacks 10U (same club, younger division) ---- */
    'jace-riddle':    { name:'Jace Riddle',    num:8,  pos:'QB', team:'eagles10u', photo:null, pass:'Fall Season 2026',
                        bio:'Little brother, big arm. Zach taught me the snap count. 🏈', stats:[['Passing yards','388'],['TD passes','5'],['Rushing yards','120']],
                        tagged:9, views:144, followers:5, seasons:1, reel:null },
    'kai-thompson':   { name:'Kai Thompson',   num:12, pos:'WR', team:'eagles10u' },
    'leo-baptiste':   { name:'Leo Baptiste',   num:33, pos:'RB', team:'eagles10u' },
    'owen-pratt':     { name:'Owen Pratt',     num:52, pos:'LB', team:'eagles10u' },
    /* ---- Auburndale Rams 10U ---- */
    'eli-turner':     { name:'Eli Turner',     num:9,  pos:'WR', team:'rams10u' },
    /* ---- Bartow Yellow Jackets 12U: NOT on GameFilmNow (a guest team). Johnny's parent bought the Highlight Builder
            on its own ($40, one time) and the one game his team played against the Lumberjacks ---- */
    'johnny-reed':    { name:'Johnny Reed',    num:5,  pos:'LB', team:'bartow-yellow-jackets-12u', teamName:'Bartow Yellow Jackets 12U', photo:null, builder:true,
                        bio:'Linebacker. I find the ball.', stats:[['Tackles','41'],['Sacks','3']], tagged:5, views:37, followers:3, seasons:1, reel:null }
  };
  /* players a coach added in Coach Tools (demo: saved in this browser) */
  try { var add = JSON.parse(localStorage.getItem('gfn_roster_add') || '{}'); Object.keys(add).forEach(function (k) { if (!P[k]) P[k] = add[k]; }); } catch (e) {}
  /* a real player a parent signed up (a Player Pass on this account) who isn't on a roster here yet:
     we know the name and the team, nothing else. "jordan-lee-p4821" is Jordan Lee (the end only keeps two Jordans apart). */
  function nameOf(slug) { return String(slug || '').replace(/-p\d{4}$/, '').split('-').filter(Boolean).map(function (w) { return w[0].toUpperCase() + w.slice(1); }).join(' '); }
  function ensure(slug, team, name) {
    if (!slug) return null;
    if (!P[slug]) P[slug] = { name: name || nameOf(slug) || 'Your player', num: '', pos: '', team: team, stub: true, slug: slug };
    else if (P[slug].stub && name) P[slug].name = name;
    return P[slug];
  }
  try {
    var me = (JSON.parse(localStorage.getItem('gfn_state') || '{}').user) || {};
    (me.players || []).forEach(function (x) { ensure(x.slug, x.team, x.name); });
    (me.owned || []).forEach(function (k) { var a = String(k).split('_'); if (a[0] === 'playerpass' && a.length >= 3) ensure(a[a.length - 1], a[a.length - 2]); });
  } catch (e) {}
  Object.keys(P).forEach(function (k) { P[k].slug = k; });

  function activated() { // Player Passes activated on this device's account (demo)
    try { var s = JSON.parse(localStorage.getItem('gfn_state') || '{}'); return (s.user && s.user.players || []).filter(function (p) { return /^(active|builder|ended)$/.test(p.status); }).map(function (p) { return p.slug; }); } // a builder or a finished season still has a profile
    catch (e) { return []; }
  }

  return {
    all: P,
    /* coach adds a player: name + number + position. No profile until a parent activates a Player Pass. */
    add: function (name, num, pos, team, parentContact) {
      var slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (P[slug]) slug += '-' + num;
      var add = {}; try { add = JSON.parse(localStorage.getItem('gfn_roster_add') || '{}'); } catch (e) {}
      add[slug] = { name: name, num: +num, pos: pos, team: team, invited: parentContact || null, slug: slug };
      localStorage.setItem('gfn_roster_add', JSON.stringify(add));
      P[slug] = add[slug];
      return P[slug];
    },
    get: function (slug) { return P[slug] || null; },
    ensure: ensure, nameOf: nameOf,
    team: function (teamId) { return Object.keys(P).map(function (k) { return P[k]; }).filter(function (p) { return p.team === teamId; }).sort(function (a, b) { return (+a.num || 0) - (+b.num || 0); }); },
    hasProfile: function (p) { return !!(p && !p.stub && (p.pass || p.builder || activated().indexOf(p.slug) >= 0)); },
    /* what a profile says under the name: the pass it came with, or the Highlight Builder on its own */
    passLabel: function (p) { return p && p.pass ? p.pass + ' Player Pass' : 'Highlight Builder'; },
    initials: function (p) { return String(p.name || '?').split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(); },
    /* round avatar: film photo if there is one, else an initials placeholder */
    avatar: function (p, size, colors) {
      size = size || 40; colors = colors || ['#c08a00', '#141414'];
      if (p.photo) return '<span class="p-ava" style="width:' + size + 'px;height:' + size + 'px"><img src="' + p.photo + '" alt="' + p.name + '" loading="lazy"></span>';
      return '<span class="p-ava p-ava-num" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * .36) + 'px;background:linear-gradient(135deg,' + colors[0] + ',' + colors[1] + ')">' + this.initials(p) + '</span>';
    }
  };
})();
