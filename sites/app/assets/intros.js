/* ============================================================
   GameFilmNow — game-day intros (same file in app/ and team/)

   One place that knows: each team's roster for the broadcast, its
   lineups (offense, defense, special teams, your own), and each
   player's intro card: a picture, a short clip, the player saying
   their name, three fun facts and three shoutouts.

   THE RULE: nothing about a player goes on air until a parent says
   yes. A change by the player, a coach or staff waits ("pending").
   Only the approved card ("live") is ever sent to the broadcast.

   LIVE: everything is kept on the server (/api/intro).
   DEMO (and the sample teams): kept in this browser.
   ============================================================ */
window.GFNIntro = (function () {
  var ROOT = (function () { try { return new URL('..', document.currentScript.src).href; } catch (e) { return ''; } })();
  var K = 'gfn_intro_demo', MAXF = 70, MAXS = 40;
  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function demo() { return localStorage.getItem('gfn_demo_on') === '1'; }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- lineups: who counts as offense, defense, special teams ---------- */
  var OFF = /^(QB|RB|FB|HB|TB|WR|TE|OL|C|G|T|OT|OG)$/i, DEF = /^(DL|DE|DT|NT|LB|MLB|OLB|ILB|CB|DB|S|FS|SS)$/i, SPC = /^(K|P|LS|KR|PR)$/i;
  var GROUPS = [['all', 'Whole team', 'Meet the team'], ['offense', 'Offense', 'Starting offense'], ['defense', 'Defense', 'Starting defense'], ['special', 'Special teams', 'Special teams']];
  function byNum(a, b) { return (+a.num || 0) - (+b.num || 0); }
  function groups(p) {
    var R = p.roster || [], has = function (s) { return R.some(function (r) { return r.slug === s; }); }, pre = p.presets || {};
    var auto = { all: R.slice().sort(byNum).map(function (r) { return r.slug; }), offense: R.filter(function (r) { return OFF.test(r.pos || ''); }).sort(byNum).map(function (r) { return r.slug; }),
      defense: R.filter(function (r) { return DEF.test(r.pos || ''); }).sort(byNum).map(function (r) { return r.slug; }), special: R.filter(function (r) { return SPC.test(r.pos || ''); }).sort(byNum).map(function (r) { return r.slug; }) };
    var out = GROUPS.map(function (g) { var own = Array.isArray(pre[g[0]]) && pre[g[0]].length ? pre[g[0]].filter(has) : null; return { id: g[0], name: g[1], label: g[2], slugs: own || auto[g[0]], auto: !own }; });
    (pre.custom || []).forEach(function (c) { if (c && c.id && c.name) out.push({ id: c.id, name: c.name, label: c.name, slugs: (c.slugs || []).filter(has), custom: true }); });
    return out.filter(function (g) { return g.id === 'all' || g.slugs.length; });
  }

  /* ---------- the sample teams (the demo, and "try it with sample teams" in OBS) ---------- */
  var T = {
    eagles12u: { id: 'eagles12u', name: 'Lakeland Lumberjacks', squad: '12U', city: 'Lakeland, FL', c1: '#c08a00', c2: '#141414', logo: 'assets/logos/lumberjacks.svg', art: { img: 'assets/art/lumberjacks.webp', video: 'assets/art/lumberjacks.mp4' } },
    storm12u: { id: 'storm12u', name: 'Winter Haven Storm', squad: '12U', city: 'Winter Haven, FL', c1: '#2563eb', c2: '#101d4d', logo: 'assets/logos/storm.svg', art: { img: 'assets/art/storm.webp', video: 'assets/art/storm.mp4' } },
    eagles10u: { id: 'eagles10u', name: 'Lakeland Lumberjacks', squad: '10U', city: 'Lakeland, FL', c1: '#c08a00', c2: '#141414', logo: 'assets/logos/lumberjacks.svg', art: { img: 'assets/art/lumberjacks.webp', video: 'assets/art/lumberjacks.mp4' } },
    rams10u: { id: 'rams10u', name: 'Auburndale Rams', squad: '10U', city: 'Auburndale, FL', c1: '#dc2626', c2: '#5f1111', logo: 'assets/logos/rams.svg', art: { img: 'assets/art/rams.webp', video: 'assets/art/rams.mp4' } },
    cardinals12u: { id: 'cardinals12u', name: 'TB Cardinals', squad: '12U', city: 'Tampa Bay, FL', c1: '#c8102e', c2: '#3d0610', logo: 'assets/logos/cardinals.svg', art: { img: 'assets/art/cardinals.webp', video: 'assets/art/cardinals.mp4' } }
  };
  var D = 'assets/intro/', P = 'assets/players/';
  function c(photo, video, audio, facts, shouts) { return { photo: photo ? (photo === 1 ? '' : photo) : '', video: video || '', audio: audio || '', facts: facts || [], shouts: shouts || [] }; }
  /* sample cards. Some players have a clip, some a picture, some only their name: that's how real rosters look */
  var CARDS = {
    'zach-riddle': c(P + 'zach-riddle.jpg', D + 'zach-riddle.mp4', D + 'zach-riddle.mp3', ['Watches game film with a bowl of cereal', 'Favorite play: 24 Power, every time', 'Wants to make varsity by 9th grade'], ['Mom and Dad', 'Grandma Rosa', 'My little brother Jace']),
    'antoine-carter': c('', '', D + 'antoine-carter.mp3', ['Throws lefty, writes righty', 'Knows every snap count by heart', 'Best pregame meal: pancakes'], ['My O-line', 'Coach Mike', 'Auntie Dee']),
    'deshawn-willis': c(P + 'deshawn-willis.jpg', '', D + 'deshawn-willis.mp3', ['Hands like glue', 'Ask me about the Plant City game', 'Can catch a football one-handed'], ['Granddad', 'My sister Nia', 'Lumberjack Nation']),
    'tommy-vega': c(P + 'tommy-vega.jpg', '', D + 'tommy-vega.mp3', ['Loudest voice in the huddle', 'Loves a rainy game', 'Plays the trumpet'], ['Mamá y Papá', 'Abuela', 'Coach Ray']),
    'isaiah-grant': c(P + 'isaiah-grant.jpg', D + 'isaiah-grant.mp4', D + 'isaiah-grant.mp3', ['Fastest kid on the team (ask anybody)', 'Two kick-return touchdowns this year', 'Never ties his left shoe first'], ['Mom', 'Uncle Dre', 'My dog Tank']),
    'marcus-lee': c('', '', D + 'marcus-lee.mp3', ['Pancake blocks are my love language', 'Eats two breakfasts on game day', 'Future engineer'], ['Dad', 'Big sis Kayla', 'The whole O-line']),
    'mason-hill': c('', '', D + 'mason-hill.mp3', ['Island name: Lockdown', 'Never lost a race at recess', 'Favorite subject: math'], ['Mom', 'Pop-Pop', 'Coach T']),
    'luis-ramos': c('', '', D + 'luis-ramos.mp3', ['Can do a backflip', 'Lucky gloves since 3rd grade', 'Loves a good slant route'], ['Mi familia', 'Tío Carlos', 'My best friend Eli']),
    'jamal-pierce': c('', '', D + 'jamal-pierce.mp3', ['First one to practice', 'Sack dance is still a work in progress', 'Makes the best grilled cheese'], ['Mom and Nana', 'My brothers', 'Coach Mike']),
    'caleb-owens': c('', '', D + 'caleb-owens.mp3', ['Reads the quarterback\'s eyes', 'Collects football cards'], ['Mom', 'Dad']),
    'eli-carter': c('', '', '', [], []),
    'jayden-brooks': c(D + 'jayden-brooks.jpg', D + 'jayden-brooks.mp4', D + 'jayden-brooks.mp3', ['Loves a rainy game', 'Calls his own audibles in the backyard', 'Big fan of chocolate milk'], ['Mom', 'Coach Dan', 'Storm Nation']),
    'chris-otero': c('', '', D + 'chris-otero.mp3', ['Stiff arm specialist', 'Has a pet iguana named Turbo', 'Never skips leg day'], ['Papi', 'My cousins', 'Abuelo']),
    'nate-coleman': c(D + 'nate-coleman.jpg', '', D + 'nate-coleman.mp3', ['Middle of the defense, middle child', 'Film room regular', 'Favorite snack: orange slices'], ['Mom and Dad', 'Grandpa Joe', 'My twin sister']),
    'andre-mills': c('', '', D + 'andre-mills.mp3', ['Runs track in the spring', 'Can name every state capital'], ['Mom', 'Coach Dan']),
    'ty-jackson': c('', '', D + 'ty-jackson.mp3', ['Three interceptions this season', 'Wears number 2 for his dad'], ['Dad', 'Granny']),
    'rico-santos': c(D + 'rico-santos.jpg', '', '', ['Fastest feet on the Storm', 'Draws his own plays'], ['Mom', 'My big brother']),
    'ben-alvarez': c('', '', '', ['Nothing gets past me'], ['My mom'])
  };
  /* players the sample teams have for the broadcast that aren't in the player directory (players.js) */
  var EXTRA = { storm12u: [['andre-mills', 'Andre Mills', 11, 'WR'], ['ty-jackson', 'Ty Jackson', 2, 'CB'], ['ben-alvarez', 'Ben Alvarez', 66, 'OL'], ['cole-hayes', 'Cole Hayes', 33, 'S'], ['sam-whitaker', 'Sam Whitaker', 50, 'DL'], ['rico-santos', 'Rico Santos', 27, 'RB']] };
  var PRE = { eagles12u: { offense: ['antoine-carter', 'zach-riddle', 'isaiah-grant', 'eli-carter', 'deshawn-willis', 'luis-ramos', 'marcus-lee'], defense: ['jamal-pierce', 'tommy-vega', 'mason-hill', 'caleb-owens'], special: ['isaiah-grant', 'mason-hill', 'deshawn-willis'] },
    storm12u: { offense: ['jayden-brooks', 'chris-otero', 'rico-santos', 'andre-mills', 'ben-alvarez'], defense: ['nate-coleman', 'sam-whitaker', 'ty-jackson', 'cole-hayes'] } };
  var SHOW = { speed: 1.25, look: 'full', intro: true, outro: true, sfx: true };
  function st() { var s = read(K, {}); s.cards = s.cards || {}; s.presets = s.presets || {}; s.show = s.show || {}; s.roster = s.roster || {}; return s; }
  function isSample(id) { return !!T[id]; }
  function sampleRoster(id) {
    var own = st().roster[id]; if (own) return own;
    var list = (window.GFNPlayers ? GFNPlayers.team(id) : []).map(function (p) { return { slug: p.slug, name: p.name, num: p.num, pos: p.pos }; });
    (EXTRA[id] || []).forEach(function (e) { if (!list.some(function (x) { return x.slug === e[0]; })) list.push({ slug: e[0], name: e[1], num: e[2], pos: e[3] }); });
    return list.sort(byNum);
  }
  function sampleCard(slug) { var own = st().cards[slug], base = CARDS[slug] ? { live: copy(CARDS[slug]) } : {}; if (!own) return base; var o = copy(own); if (!('live' in o) && base.live) o.live = base.live; return o; }
  function samplePkg(id) {
    var t = T[id]; if (!t) return null; var s = st(), p = copy(t);
    p.show = Object.assign({}, SHOW, s.show[id] || {}); p.presets = s.presets[id] || copy(PRE[id] || {}); p.sample = true;
    p.roster = sampleRoster(id).map(function (r) { var cd = sampleCard(r.slug), x = copy(r); x.intro = cd.live && !cd.off ? cd.live : null; return x; });
    return p;
  }

  /* ---------- pictures, clips and voices a demo visitor adds stay in this browser ---------- */
  var urls = {};
  function idb(mode, fn) { return new Promise(function (ok) { try { var r = indexedDB.open('gfn_intro', 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('m'); };
    r.onsuccess = function () { var q = fn(r.result.transaction('m', mode).objectStore('m')); q.onsuccess = function () { ok(q.result); }; q.onerror = function () { ok(null); }; };
    r.onerror = function () { ok(null); }; } catch (e) { ok(null); } }); }
  /* any address a card can hold → one this page can play */
  function resolve(u) {
    if (!u) return Promise.resolve('');
    if (/^idb:/.test(u)) return urls[u] ? Promise.resolve(urls[u]) : idb('readonly', function (s) { return s.get(u.slice(4)); }).then(function (b) { return b ? (urls[u] = URL.createObjectURL(b)) : ''; });
    if (/^(https?:|data:|blob:)/.test(u)) return Promise.resolve(u);
    if (u[0] === '/') return Promise.resolve((/^\/api\//.test(u) && window.GFNApi && /^https?:/.test(GFNApi.base) ? GFNApi.base.replace(/\/api$/, '') : location.origin) + u);
    return Promise.resolve(ROOT + u);
  }
  function resolveIntro(x) { if (!x) return Promise.resolve(x); var o = copy(x); return Promise.all(['photo', 'video', 'audio'].map(function (k) { return resolve(o[k]).then(function (u) { o[k] = u; }); })).then(function () { return o; }); }
  function resolvePkg(p) {
    var o = copy(p), jobs = [resolve(o.logo).then(function (u) { o.logo = u; })]; o.art = o.art || {};
    ['img', 'video'].forEach(function (k) { jobs.push(resolve(o.art[k]).then(function (u) { o.art[k] = u; })); });
    (o.roster || []).forEach(function (r) { if (r.intro) jobs.push(resolveIntro(r.intro).then(function (x) { r.intro = x; })); });
    return Promise.all(jobs).then(function () { return o; });
  }
  function media(p) { var out = [p.logo, (p.art || {}).img, (p.art || {}).video]; (p.roster || []).forEach(function (r) { if (r.intro) out.push(r.intro.photo, r.intro.video, r.intro.audio); }); return out.filter(Boolean); }
  /* what the stage needs for these players, in this order */
  function items(p, slugs) { var t = { id: p.id, name: p.name, squad: p.squad, c1: p.c1, c2: p.c2, logo: p.logo, art: p.art };
    return slugs.map(function (s) { return (p.roster || []).filter(function (r) { return r.slug === s; })[0]; }).filter(Boolean).map(function (r) { return { team: t, player: { slug: r.slug, name: r.name, num: r.num, pos: r.pos }, intro: r.intro || {} }; }); }
  function teamOf(p) { return { id: p.id, name: p.name, squad: p.squad, c1: p.c1, c2: p.c2, logo: p.logo, art: p.art }; }

  /* ---------- words on air: short, kind, and nothing that points at a kid ---------- */
  var BAD = /\b(f+u+c+k+\w*|sh[i1]+t+\w*|b[i1]tch\w*|a+ss+hole|dumb ?ass|damn|hell|crap|retard\w*|stupid|idiot|loser|sucks?|trash|garbage|ugly|kill|hate|sexy|hot girl|drunk|beer|weed|vape)\b/i;
  var LINK = /(https?:\/\/|www\.|\.(com|net|org|gg|tv|io)\b|@[a-z0-9_.]{3,}|\b(snap|snapchat|insta|instagram|tiktok|ig|discord|cashapp|venmo)\b)/i, PHONE = /(\d[\s().-]?){7,}/;
  function check(t, max) { t = String(t || '').replace(/\s+/g, ' ').trim(); if (!t) return { ok: true, text: '' };
    if (t.length > max) return { ok: false, why: 'Keep it under ' + max + ' letters.' };
    if (PHONE.test(t)) return { ok: false, why: 'No phone numbers.' }; if (LINK.test(t)) return { ok: false, why: 'No links or social media names.' };
    if (BAD.test(t)) return { ok: false, why: 'Keep it kind. Pick different words.' }; return { ok: true, text: t }; }
  function tidy(card) { var out = { photo: card.photo || '', video: card.video || '', audio: card.audio || '', facts: [], shouts: [] }, bad = '';
    ['facts', 'shouts'].forEach(function (k) { (card[k] || []).slice(0, 3).forEach(function (v) { var r = check(v, k === 'facts' ? MAXF : MAXS); if (!r.ok) bad = bad || r.why; else if (r.text) out[k].push(r.text); }); });
    return bad ? { error: bad } : { card: out }; }
  function same(a, b) { return JSON.stringify(tidy(a || {}).card) === JSON.stringify(tidy(b || {}).card); }
  function empty(x) { return !x || !(x.photo || x.video || x.audio || (x.facts || []).length || (x.shouts || []).length); }

  /* ---------- talking to the server ---------- */
  /* a private link (a parent's or a player's) wins over anything else this browser is signed in to */
  var linkKey = '';
  function useKey(k) { linkKey = k || ''; try { var p = JSON.parse(atob(String(k).split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))); return p && p.team && p.slug && p.exp > Date.now() ? p : null; } catch (e) { return null; } }
  function token() { var s = read('gfn_staff', null); return linkKey || (s && s.token) || localStorage.getItem('gfn_intro_key') || localStorage.getItem('gfn_film_key') || (demo() ? '' : localStorage.getItem('gfn_sess')) || ''; }
  function base() { return window.GFNApi ? GFNApi.base : '/api'; }
  function api(q, body, raw, type) {
    var h = {}, t = token(); if (t) h.Authorization = 'Bearer ' + t; if (body !== undefined && !raw) h['Content-Type'] = 'application/json'; if (raw) h['Content-Type'] = type;
    return fetch(base() + '/intro' + (q || ''), { method: raw ? 'PUT' : body !== undefined ? 'POST' : 'GET', headers: h, body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || 'That didn\'t work. Try again.'); e.status = r.status; e.info = j; throw e; } return j; }); },
        function () { throw new Error('Could not reach GameFilmNow. Check your connection.'); });
  }
  /* is this team kept in the browser (a sample team) or on the server? */
  function local(team, o) { return (o && o.sample) || demo() || isSample(team); }

  /* a team with no picture of its own gets the one that goes with its name, or a night field (the same rule as assets/teamart.js) */
  var LIB = [[/lumberjacks/i, 'lumberjacks'], [/cardinals/i, 'cardinals'], [/storm/i, 'storm'], [/\brams\b/i, 'rams'], [/^(?!.*ridge).*raiders/i, 'pcraiders']];
  function withArt(p) { p.art = p.art || {}; if (!p.art.img && !p.art.video) { var m = LIB.filter(function (l) { return l[0].test(p.name || ''); })[0], f = m ? m[1] : 'field'; p.art = { img: 'assets/art/' + f + '.webp', video: 'assets/art/' + f + '.mp4' }; } return p; }

  /* ---------- the list of teams to pick from ---------- */
  function teams(o) {
    var S = Object.keys(T).map(function (k) { var t = copy(T[k]); t.sample = true; return t; });
    if ((o && o.sample) || demo()) return Promise.resolve(S);
    return fetch(base() + '/film?status=1').then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) {
      var logos = j.logos || {}; return (j.teams || []).map(function (t) { return { id: t.id, name: t.name, squad: t.squad, city: t.city, c1: t.c1, c2: t.c2, logo: t.logo || (t.logoOf && logos[t.logoOf]) || '' }; }); }, function () { return []; });
  }
  /* the teams this sign-in can set up: '*' (every team, for staff) or a list of ids (a coach's own) */
  function mine(o) { return (o && o.sample) || demo() ? Promise.resolve({ teams: '*', sample: true }) : api('?mine=1'); }
  /* everything the broadcast needs for these teams: roster, lineups, approved cards */
  function load(ids, o) {
    var real = (o && o.sample) || demo() ? [] : ids.filter(function (id) { return !isSample(id); });
    return (real.length ? api('?teams=' + encodeURIComponent(real.join(','))).then(function (j) { return j.teams || []; }) : Promise.resolve([])).then(function (got) {
      return ids.map(function (id) { return got.filter(function (p) { return p.id === id; })[0] || samplePkg(id); }).filter(Boolean).map(withArt); });
  }

  /* ---------- for the coach and staff: roster, lineups, who has a card ---------- */
  function manage(team, o) {
    if (local(team, o)) { var p = samplePkg(team); if (!p) return Promise.reject(new Error('That team isn\'t here.')); var s = st();
      p.status = {}; p.roster.forEach(function (r) { var cd = sampleCard(r.slug); p.status[r.slug] = { live: !empty(cd.live) && !cd.off, pending: !!cd.pending, off: !!cd.off, note: cd.note || '', by: (cd.pending || {}).by || '', link: (s.links || {})[r.slug] || 0 }; });
      p.can = { edit: true }; return Promise.resolve(p); }
    return api('?team=' + encodeURIComponent(team) + '&manage=1').then(withArt);
  }
  function saveRoster(team, roster, o) {
    if (local(team, o)) { var s = st(); s.roster[team] = roster.map(function (r) { return { slug: r.slug || slugOf(r.name, r.num, s.roster[team] || sampleRoster(team)), name: String(r.name || '').trim().slice(0, 60), num: r.num === '' || r.num == null ? '' : +r.num, pos: String(r.pos || '').toUpperCase().slice(0, 4) }; }).filter(function (r) { return r.name; }); write(K, s); return Promise.resolve({ ok: true }); }
    return api('', { act: 'roster_save', team: team, roster: roster });
  }
  function slugOf(name, num, list) { var s = String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'player'; if ((list || []).some(function (r) { return r.slug === s; })) s += '-' + (num || Math.floor(Math.random() * 900 + 100)); return s; }
  function savePresets(team, presets, show, o) {
    if (local(team, o)) { var s = st(); s.presets[team] = presets; if (show) s.show[team] = show; write(K, s); return Promise.resolve({ ok: true }); }
    return api('', { act: 'presets_save', team: team, presets: presets, show: show });
  }
  /* a private link for one player's card: the parent's (can approve) or the player's (waits for the parent) */
  function link(team, slug, as, o) {
    as = as === 'player' ? 'player' : 'parent';
    if (local(team, o)) { var s = st(); s.links = s.links || {}; if (as === 'parent') s.links[slug] = Date.now(); write(K, s); return Promise.resolve({ url: ROOT + 'intro.html?team=' + encodeURIComponent(team) + '&p=' + encodeURIComponent(slug) + '&as=' + as, sample: true }); }
    return api('', { act: 'link', team: team, slug: slug, as: as, fresh: !!(o && o.fresh) });
  }

  /* ---------- one player's card: what's on air, and what's waiting for a parent ---------- */
  function who(team, slug) { var r = sampleRoster(team).filter(function (x) { return x.slug === slug; })[0], p = window.GFNPlayers && GFNPlayers.get(slug); return r || (p ? { slug: slug, name: p.name, num: p.num, pos: p.pos } : null); }
  function card(team, slug, o) {
    if (local(team, o)) { var cd = sampleCard(slug), s = st(), pl = who(team, slug); if (!pl) return Promise.reject(new Error('That player isn\'t on this roster.'));
      return Promise.resolve({ team: T[team] ? copy(T[team]) : { id: team, name: team }, player: pl, live: cd.off ? null : cd.live || null, pending: cd.pending || null, note: cd.note || '', off: !!cd.off, okAt: cd.okAt || 0, pin: (o && o.link) ? 'link' : s.pin ? 'set' : 'none', sample: true }); }
    return api('?team=' + encodeURIComponent(team) + '&card=' + encodeURIComponent(slug)).then(function (c) { if (c.team) withArt(c.team); return c; });
  }
  /* save a change. It waits for a parent unless the person saving proves they are the parent (o.pin, or a parent's private link) */
  function saveCard(team, slug, cd, o) {
    o = o || {}; var t = tidy(cd); if (t.error) return Promise.reject(new Error(t.error));
    if (local(team, o)) { var s = st(), cur = s.cards[slug] || {}, base0 = sampleCard(slug);
      if (o.approve) { if (!o.link && !pinOk(o.pin)) return Promise.reject(pinErr()); cur.live = t.card; delete cur.pending; delete cur.off; cur.note = ''; cur.okAt = Date.now(); }
      else { if (same(t.card, base0.live) && !base0.off) { delete cur.pending; } else cur.pending = Object.assign({}, t.card, { by: o.by || 'player', at: Date.now() }); cur.note = ''; }
      s.cards[slug] = cur; if (!write(K, s)) return Promise.reject(new Error('This browser is out of room. Use a smaller picture.')); return Promise.resolve({ ok: true, live: !!o.approve }); }
    return api('', { act: 'card_save', team: team, slug: slug, card: t.card, approve: !!o.approve, pin: o.pin, by: o.by });
  }
  function approve(team, slug, pin, o) {
    if (local(team, o)) { if (!(o && o.link) && !pinOk(pin)) return Promise.reject(pinErr()); var s = st(), cur = s.cards[slug] || {}; if (!cur.pending) return Promise.resolve({ ok: true });
      var p = copy(cur.pending); delete p.by; delete p.at; cur.live = p; delete cur.pending; delete cur.off; cur.note = ''; cur.okAt = Date.now(); s.cards[slug] = cur; write(K, s); return Promise.resolve({ ok: true }); }
    return api('', { act: 'card_ok', team: team, slug: slug, pin: pin });
  }
  function decline(team, slug, note, pin, o) {
    if (local(team, o)) { if (!(o && o.link) && !pinOk(pin)) return Promise.reject(pinErr()); var s = st(), cur = s.cards[slug] || {}; delete cur.pending; cur.note = String(note || '').slice(0, 200); s.cards[slug] = cur; write(K, s); return Promise.resolve({ ok: true }); }
    return api('', { act: 'card_no', team: team, slug: slug, note: note, pin: pin });
  }
  /* take a player's card off the broadcast (the roster line — name, number, position — stays) */
  function remove(team, slug, pin, o) {
    if (local(team, o)) { if (!(o && (o.coach || o.link)) && !pinOk(pin)) return Promise.reject(pinErr()); var s = st(), cur = s.cards[slug] || {}; cur.off = true; delete cur.pending; cur.live = null; s.cards[slug] = cur; write(K, s); return Promise.resolve({ ok: true }); }
    return api('', { act: 'card_off', team: team, slug: slug, pin: pin });
  }
  /* the parent PIN: four numbers only the parent knows, asked every time something is approved */
  function hash(p) { var h = 5381, s = 'gfn' + p; for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
  function pinOk(p) { var s = st(); return !!s.pin && /^\d{4}$/.test(String(p || '')) && s.pin === hash(p); }
  function pinErr() { var e = new Error(st().pin ? 'That\'s not the parent PIN.' : 'Make a parent PIN first.'); e.pin = true; return e; }
  function setPin(pin, password, o) {
    if (!/^\d{4}$/.test(String(pin || ''))) return Promise.reject(new Error('The PIN is four numbers.'));
    if ((o && o.sample) || demo() || !token()) { var s = st(); s.pin = hash(pin); write(K, s); return Promise.resolve({ ok: true }); }
    return api('', { act: 'pin_set', pin: pin, password: password });
  }
  /* a picture, a clip or a voice recording → where it's kept */
  function upload(team, slug, kind, blob, o) {
    if (local(team, o)) { var id = slug + '.' + kind + '.' + Date.now().toString(36); return idb('readwrite', function (s) { return s.put(blob, id); }).then(function () { return { url: 'idb:' + id }; }); }
    return api('?team=' + encodeURIComponent(team) + '&slug=' + encodeURIComponent(slug) + '&kind=' + kind, blob, true, blob.type || 'application/octet-stream');
  }
  /* where a card stands, in a word */
  function state(c) { return !c ? 'none' : c.pending ? 'waiting' : c.note ? 'note' : c.off ? 'off' : c.live && !empty(c.live) ? 'live' : 'none'; }
  function reset() { localStorage.removeItem(K); try { indexedDB.deleteDatabase('gfn_intro'); } catch (e) {} }

  return { demo: demo, isSample: isSample, teams: teams, mine: mine, load: load, groups: groups, items: items, teamOf: teamOf, media: media, resolve: resolve, resolveIntro: resolveIntro, resolvePkg: resolvePkg,
    manage: manage, saveRoster: saveRoster, savePresets: savePresets, link: link, withArt: withArt, card: card, saveCard: saveCard, approve: approve, decline: decline, remove: remove, setPin: setPin, hasPin: function () { return !!st().pin; },
    upload: upload, useKey: useKey, state: state, check: check, tidy: tidy, same: same, empty: empty, token: token, api: api, reset: reset, root: ROOT, MAXF: MAXF, MAXS: MAXS, SHOW: SHOW, GROUPS: GROUPS };
})();
