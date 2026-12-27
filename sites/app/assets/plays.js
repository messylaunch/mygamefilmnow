/* ============================================================
   GameFilmNow — PLAY LIBRARY + highlight-reel player
   (same file in app/ and team/)

   Every cut play from every game on GameFilmNow, who's tagged in it,
   likes, comments — plus each player's own stuff: likes, custom
   lists, study queue, homework answers and their highlight reel.

   Access rules (the Player Pass):
     · the season or tournament the pass was bought for  → open
     · that player's PREVIOUS seasons on GameFilmNow      → open (already paid in)
     · a different tournament squad                       → needs its own Tournament Pass
     · FUTURE seasons                                     → not included, new pass next year
   Fans: see a player's reel + which games they're tagged in. The tagged
   plays inside a game only play if the fan has that game (bought it,
   Team Pass, Tournament Pass).

   Clips: 6 low-res demo clips (AI-generated stand-ins) re-used across
   plays. Phase 1: every play is its own cut on Bunny Stream.
   Demo storage: localStorage. Phase 1: the database.
   ============================================================ */
window.GFNPlays = (function () {
  const CLIPS = [
    { src:'assets/clips/c0.mp4', poster:'assets/clips/c0.jpg', kind:'run', len:13 },
    { src:'assets/clips/c1.mp4', poster:'assets/clips/c1.jpg', kind:'pass', len:13 },
    { src:'assets/clips/c2.mp4', poster:'assets/clips/c2.jpg', kind:'def', len:13 },
    { src:'assets/clips/c3.mp4', poster:'assets/clips/c3.jpg', kind:'sweep', len:13 },
    { src:'assets/clips/c4.mp4', poster:'assets/clips/c4.jpg', kind:'deep', len:13 },
    { src:'assets/clips/c5.mp4', poster:'assets/clips/c5.jpg', kind:'kick', len:13 }
  ];
  /* No time limit on a play: each clip says how long it is (len, seconds) and the players run to the real end of the video.
     tout = where someone trimmed the end; null = play it all the way out. (12 was the old fixed limit, saved in older reels.) */
  const clipLen = p => (p && CLIPS[p.clip] && CLIPS[p.clip].len) || 13;
  const endOf = c => c.tout==null || c.tout===12 ? clipLen(PLAYS[c.id]) : c.tout;

  /* seasons & tournaments a player can have film from */
  const SEASONS = {
    s25: { id:'s25', label:'Fall 2025',               teamName:'Lakeland Lumberjacks 10U', team:'eagles12u', kind:'season',     year:2025 },
    s26: { id:'s26', label:'Fall Season 2026',        teamName:'Lakeland Lumberjacks 12U', team:'eagles12u', kind:'season',     year:2026 },
    t26: { id:'t26', label:'Polk County Showcase 2026', teamName:'Polk All-Stars 12U', team:'allstars', kind:'tournament', year:2026, price:25 },
    s27: { id:'s27', label:'Fall Season 2027',        teamName:'Lakeland Lumberjacks 13U', team:'eagles12u', kind:'season',     year:2027, future:true }
  };
  /* games with cut film. store = the store's game id (fans buy these) */
  const GAMES = {
    h1: { id:'h1', season:'s25', label:'vs Bartow Bulldogs 10U',     date:'Oct 3, 2025',  score:'W 18–12', team:'eagles12u', price:4.99 },
    h2: { id:'h2', season:'s25', label:'vs Haines City Hornets 10U', date:'Oct 17, 2025', score:'L 6–14',  team:'eagles12u', price:4.99 },
    g7: { id:'g7', season:'s26', label:'vs Kathleen Chiefs 12U',     date:'Jun 27, 2026', score:'W 20–13', team:'eagles12u', event:'WH Classic — Rd 1', store:'g7' },
    g3: { id:'g3', season:'s26', label:'vs Plant City Raiders 12U',  date:'Jun 28, 2026', score:'W 28–7',  team:'eagles12u', event:'WH Classic — Rd 2', store:'g3' },
    g2: { id:'g2', season:'s26', label:'vs Auburndale Rams 12U',     date:'Jul 4, 2026',  score:'W 21–14', team:'eagles12u', event:'Fall Season 2026',  store:'g2' },
    /* the other team has no GameFilmNow account (a "guest team"). Its players can still buy this game and build a tape from it */
    g11:{ id:'g11',season:'s26', label:'vs Bartow Yellow Jackets 12U', date:'Jul 11, 2026', score:'W 27–12', team:'eagles12u', event:'Fall Season 2026',  store:'g11',
          away:'bartow-yellow-jackets-12u', home:'Lakeland Lumberjacks 12U', awayScore:'L 12–27' },
    a1: { id:'a1', season:'t26', label:'vs Ridge Raiders 12U',       date:'Jul 18, 2026', score:'W 13–6',  team:'allstars',  event:'Showcase — Rd 1', price:4.99 },
    L1: { id:'L1', season:'s26', label:'Winter Haven Storm vs Lake Alfred Lions', date:'Jul 3, 2026', score:'Storm W 27–20', team:'storm12u', league:true, event:'Fall Season 2026 · league' }
  };
  /* who was on which roster (for "previous seasons are included") */
  const ROSTERS = {
    s25: ['zach-riddle','antoine-carter','deshawn-willis','isaiah-grant','marcus-lee','mason-hill'],
    s26: null, // = everyone on eagles12u
    t26: ['zach-riddle','tommy-vega','deshawn-willis','jayden-brooks']
  };
  const PASS_SEASON = { 'Fall Season 2026':'s26', 'Winter Haven Classic':'s26' };

  const TYPES = {
    run:   ['Inside run','44 Lead','Counter left','Trap','Draw','Cutback +11'],
    pass:  ['Play action','Screen left','Slant','Bootleg','Quick out'],
    def:   ['4th down stop','Goal line stand','Blitz — sack','Run fit','Tackle for loss'],
    sweep: ['44 Sweep','Toss sweep','Jet sweep','Pitch'],
    deep:  ['Fade TD 🏈','Wheel route TD 🏈','Post +35','Deep shot'],
    kick:  ['Kick return','Kickoff coverage','Punt return']
  };
  const KIND_CLIP = { run:0, pass:1, def:2, sweep:3, deep:4, kick:5 };
  const WHO = { // who usually gets tagged on what
    run:['zach-riddle','isaiah-grant','eli-carter','marcus-lee'], sweep:['zach-riddle','isaiah-grant','luis-ramos'],
    pass:['antoine-carter','deshawn-willis','luis-ramos'], deep:['antoine-carter','deshawn-willis'],
    def:['tommy-vega','mason-hill','caleb-owens','jamal-pierce'], kick:['isaiah-grant','zach-riddle','mason-hill']
  };

  /* ---------- build the play list (deterministic) ---------- */
  function rnd(seed){ let s=seed; return ()=>{ s=(s*16807)%2147483647; return (s-1)/2147483646; }; }
  const PLAYS = {}; const BYGAME = {};
  function add(p){ p.clip=KIND_CLIP[p.kind]; PLAYS[p.id]=p; (BYGAME[p.g]=BYGAME[p.g]||[]).push(p); }

  // the Rams game is the one everybody knows (Play 14 homework, Play 15 TD)
  [ [12,'1st & 10','Q2','run','Inside run',['zach-riddle','marcus-lee'],4,1],
    [13,'2nd & 7','Q2','pass','Screen left',['antoine-carter','zach-riddle'],7,2],
    [14,'2nd & 6','Q2','run','44 Lead',['zach-riddle','eli-carter','marcus-lee'],8,3,true],
    [15,'1st & 10','Q2','sweep','44 Sweep — TD! 🏈',['zach-riddle','luis-ramos'],22,9],
    [16,'Kickoff','Q2','kick','Kickoff coverage',['mason-hill','isaiah-grant'],2,1],
    [17,'1st & 10','Q2','pass','Play action',['antoine-carter','deshawn-willis'],5,0],
    [18,'3rd & 4','Q2','def','Run fit',['tommy-vega','caleb-owens'],6,2],
    [19,'1st & 10','Q3','deep','Wheel route TD 🏈',['deshawn-willis','antoine-carter'],17,6],
    [20,'2nd & 8','Q3','run','Counter left',['zach-riddle','jamal-pierce'],3,1],
    [21,'4th & 2','Q3','def','4th down stop',['tommy-vega','jamal-pierce'],14,4],
    [22,'Kick ret','Q4','kick','Kick return +18',['isaiah-grant','zach-riddle'],9,2],
    [23,'1st & 10','Q4','run','Cutback +11',['zach-riddle'],11,3]
  ].forEach(r=>add({ id:'g2-'+r[0], g:'g2', n:r[0], down:r[1], q:r[2], kind:r[3], label:r[4], tags:r[5], likes:r[6], comments:r[7], coachQ:!!r[8] }));

  /* the rest of the Rams game, so it plays as a full game (the demo "test game") */
  (function(){ const R=rnd(4242), seq=['kick','run','pass','run','def','def','run','sweep','pass','def','run'];
    const others={run:['isaiah-grant','eli-carter','marcus-lee'],sweep:['isaiah-grant','luis-ramos'],pass:['antoine-carter','deshawn-willis','luis-ramos'],deep:['antoine-carter','deshawn-willis'],def:['tommy-vega','mason-hill','caleb-owens','jamal-pierce'],kick:['isaiah-grant','mason-hill']};
    const fill=(n,kind)=>{ const pool=TYPES[kind], w=others[kind]; add({ id:'g2-'+n, g:'g2', n, down:kind==='kick'?(n===1?'Opening kick':'Kickoff'):['1st & 10','2nd & 6','3rd & 3','2nd & 9','3rd & 7','1st & 10'][n%6],
      q:'Q'+(n<12?1:n<24?2:n<36?3:4), kind, label:pool[Math.floor(R()*pool.length)], tags:[w[Math.floor(R()*w.length)]], likes:Math.floor(R()*9)+1, comments:Math.floor(R()*3) }); };
    for(let n=1;n<=11;n++) fill(n, seq[n-1]);
    const late=['def','run','pass','def','run','sweep','kick','def','run','pass','def','deep','run','def','run','sweep','def','pass','run','def','kick'];
    for(let n=24;n<24+late.length;n++) fill(n, late[n-24]);
    BYGAME.g2.sort((a,b)=>a.n-b.n);
  })();

  ['h1','h2','g7','g3','a1','L1','g11'].forEach((gid,gi)=>{
    const R=rnd(97+gi*131), n0=8+Math.floor(R()*10);
    const kinds=Object.keys(TYPES);
    for(let i=0;i<12;i++){
      const kind = (gi%2? ['run','pass','sweep','def','run','deep','kick','run','def','sweep','pass','run'] : ['run','def','sweep','pass','kick','run','deep','def','run','sweep','def','run'])[i] || kinds[i%6];
      const pool=TYPES[kind], label=pool[Math.floor(R()*pool.length)];
      let tags=[];
      if(GAMES[gid].league){ tags = kind==='pass'||kind==='deep' ? ['jayden-brooks'] : kind==='run'||kind==='sweep' ? ['chris-otero'] : ['nate-coleman']; }
      else {
        const w=WHO[kind]; tags=[w[Math.floor(R()*w.length)]]; if(R()>.5) tags.push(w[Math.floor(R()*w.length)]);
        const roster=ROSTERS[GAMES[gid].season]; if(roster) tags=tags.filter(s=>roster.includes(s));
        tags=[...new Set(tags)];
      }
      const n=n0+i*3+Math.floor(R()*3);
      add({ id:gid+'-'+n, g:gid, n, down:['1st & 10','2nd & 6','3rd & 3','2nd & 9','1st & 10','3rd & 7'][i%6], q:'Q'+(1+Math.floor(i/3)),
            kind, label, tags, likes:Math.floor(R()*16)+1, comments:Math.floor(R()*5), coachQ:i===4 });
    }
  });

  /* ---------- per-player state (likes, lists, study, reel, homework) ---------- */
  const DEFAULT_ZACH = {
    likes:['g2-15','g2-19','g2-21','g2-14','g3-'+(BYGAME.g3[3].n),'g7-'+BYGAME.g7[6].n,'L1-'+BYGAME.L1[1].n,'L1-'+BYGAME.L1[5].n,'h1-'+BYGAME.h1[0].n,'g2-22'],
    lists:[
      { id:'l1', name:'Best runs', emoji:'🏃', plays:['g2-15','g2-23','h1-'+BYGAME.h1[0].n] },
      { id:'l2', name:'Blocking to fix', emoji:'🧱', plays:['g2-14','g2-20'] },
      { id:'l3', name:'Show Grandpa', emoji:'👴', plays:['g2-15','g2-19'] },
      { id:'l4', name:'Moves to steal', emoji:'🕵️', plays:['L1-'+BYGAME.L1[1].n] }
    ],
    study:{ 'g2-14':{s:'question', note:'Do I bounce it if the backer fills the 2 hole?'}, 'g2-20':{s:'help', note:'I keep missing the pull block read'}, 'g2-12':{s:'studying'}, ['g3-'+BYGAME.g3[0].n]:{s:'got'} },
    tagOff:{}, tagOn:{}, hw:{},
    reel:null
  };
  /* Johnny plays for the guest team. Nobody tags plays for a team with no account, so a play counts as his
     once he says "I'm in this one" (adding it to his tape does that). */
  const DEFAULT_GUEST = { likes:[], lists:[], study:{}, tagOff:{}, hw:{}, reel:null,
    tagOn:Object.fromEntries([1,3,4,7,10].map(i=>['g11-'+BYGAME.g11[i].n,1])) };
  function key(slug){ return 'fr_pl_'+slug; }
  function st(slug){
    slug=slug||'zach-riddle';
    try{ const s=JSON.parse(localStorage.getItem(key(slug))); if(s) return s; }catch(e){}
    const base = slug==='zach-riddle' ? DEFAULT_ZACH : slug==='johnny-reed' ? DEFAULT_GUEST : { likes:[], lists:[{id:'l1',name:'Study',emoji:'📚',plays:[]}], study:{}, tagOff:{}, tagOn:{}, hw:{}, reel:null };
    return JSON.parse(JSON.stringify(base));
  }
  function save(slug,s){ localStorage.setItem(key(slug), JSON.stringify(s)); }

  /* ---------- homework & groups (team-wide, coach-made) ---------- */
  const DEFAULT_GROUPS = [
    { id:'rb', name:'Running Backs', cat:'Position groups', members:['zach-riddle','isaiah-grant','eli-carter'] },
    { id:'ol', name:'O-Line', cat:'Position groups', members:['marcus-lee','jamal-pierce'] },
    { id:'wr', name:'Receivers', cat:'Position groups', members:['deshawn-willis','luis-ramos'] },
    { id:'db', name:'DBs', cat:'Position groups', members:['mason-hill','caleb-owens'] },
    { id:'off', name:'Offense', cat:'Units', members:['antoine-carter','zach-riddle','isaiah-grant','deshawn-willis','luis-ramos','marcus-lee','eli-carter'] },
    { id:'def', name:'Defense', cat:'Units', members:['tommy-vega','mason-hill','caleb-owens','jamal-pierce'] },
    { id:'st', name:'Kick return team', cat:'Special teams', members:['isaiah-grant','zach-riddle','mason-hill'] },
    { id:'cap', name:'Captains', cat:'Custom', members:['antoine-carter','tommy-vega'] }
  ];
  /* sample due dates are always the coming week */
  const soon=dow=>{ const d=new Date(); d.setDate(d.getDate()+((dow-d.getDay()+7)%7||7)); return d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}).replace(',',''); };
  const DEFAULT_HW = [
    { id:'hw1', plays:['g2-14'], q:'What hole should we hit on this look?', type:'choice', options:['1 hole','2 hole','4 hole','Bounce it outside'], answer:'2 hole',
      group:'rb', due:soon(2)+' · 6:30 PM', by:'Coach Mike', posted:'3h ago',
      answers:{ 'isaiah-grant':{a:'2 hole', ok:true}, 'eli-carter':{a:'4 hole'} } },
    { id:'hw2', plays:['g2-21','g2-18'], q:'Watch both stops. Who set the edge, and what did the linebacker read?', type:'text',
      group:'def', due:soon(4), by:'Coach Mike', posted:'1d ago',
      answers:{ 'tommy-vega':{a:'Caleb set the edge, I read the guard pulling'}, 'caleb-owens':{a:'me! I squeezed it'} } },
    { id:'hw3', plays:['g2-22','g2-16'], q:'Kick return: count the blockers who held their man. Just watch both before Friday.', type:'watch',
      group:'st', due:soon(5), by:'Coach Mike', posted:'1d ago', answers:{ 'isaiah-grant':{a:'watched'} } }
  ];
  function load(k,d){ try{ const v=JSON.parse(localStorage.getItem(k)); if(v) return v; }catch(e){} return JSON.parse(JSON.stringify(d)); }

  /* ---------- a player's own clips ----------
     For seasons their team wasn't on GameFilmNow. 20 for a whole career, 15 seconds or shorter each.
     They are not part of any game, so they get a stand-in game and season of their own. */
  const OWN_GAME = { id:'own', season:'own', label:'My own clip', date:'', score:'', team:'', own:true };
  const OWN_SEASON = { id:'own', label:'My clips', teamName:'', kind:'own', year:0, own:true };
  const gameOf = p => GAMES[p.g] || OWN_GAME;
  /* a game as this player sees it: a kid on the other team reads "vs Lakeland Lumberjacks", not "vs" his own team */
  const seen = (g,slug) => { if(!g||!g.away||!slug) return g; const P=window.GFNPlayers&&GFNPlayers.get(slug);
    return P&&P.team===g.away ? Object.assign({},g,{ label:'vs '+g.home, score:g.awayScore||'' }) : g; };
  const seasonOf = g => SEASONS[g.season] || OWN_SEASON;

  /* ---------- the spotlight: a ring and an arrow on one player ----------
     x and y are 0..1 across the PICTURE, not the box it sits in, so the ring lands on the same
     kid whether the video is cropped, letterboxed or full screen. */
  function pictureBox(v){
    const r=v.getBoundingClientRect(), vw=v.videoWidth||16, vh=v.videoHeight||9, fit=getComputedStyle(v).objectFit;
    const k = fit==='cover' ? Math.max(r.width/vw, r.height/vh) : (fit==='contain'||fit==='scale-down') ? Math.min(r.width/vw, r.height/vh) : 0;
    if(!k) return { left:r.left, top:r.top, width:r.width, height:r.height };
    const w=vw*k, h=vh*k; return { left:r.left+(r.width-w)/2, top:r.top+(r.height-h)/2, width:w, height:h };
  }
  function placeSpot(el, v, spot){
    const b=pictureBox(v), host=(el.offsetParent||el.parentNode).getBoundingClientRect();
    el.style.left=(b.left-host.left+spot.x*b.width)+'px'; el.style.top=(b.top-host.top+spot.y*b.height)+'px';
  }
  function tapSpot(v, e){ const b=pictureBox(v), in01=n=>+Math.min(1,Math.max(0,n)).toFixed(3); return { x:in01((e.clientX-b.left)/b.width), y:in01((e.clientY-b.top)/b.height) }; }
  /* Run fn(seconds) on every picture the video shows. 'timeupdate' only fires about four times a second,
     so the spotlight used to freeze up to a quarter second late, after the player had already moved. */
  function everyFrame(v, fn){
    let on=true;
    if(v.requestVideoFrameCallback){ const tick=(now,m)=>{ if(!on) return; fn(m.mediaTime); v.requestVideoFrameCallback(tick); }; v.requestVideoFrameCallback(tick); }
    else { const tick=()=>{ if(!on) return; if(!v.isConnected){ on=false; return; } if(!v.paused) fn(v.currentTime); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
    return ()=>{ on=false; };
  }
  /* freeze on the exact picture, show the ring for a beat, then carry on */
  function freezeOn(v, el, sp, ms, then){
    v.pause(); if(Math.abs(v.currentTime-sp.t)>.03) v.currentTime=sp.t;
    el.hidden=false; placeSpot(el,v,sp); el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    setTimeout(()=>{ el.hidden=true; then(); }, ms);
  }
  /* sample spotlights for the six sample clips, so "watch every play he's in" shows the ring in the demo */
  const DEMO_SPOT = [ {x:.77,y:.36,t:2}, {x:.66,y:.38,t:2}, {x:.58,y:.52,t:2}, {x:.56,y:.33,t:2}, {x:.117,y:.52,t:2}, {x:.2,y:.5,t:2} ];

  const API = {
    CLIPS, clipLen, endOf, SEASONS, GAMES, PLAYS,
    REEL_MAX:20, OWN_MAX:20, OWN_SECONDS:15,
    pictureBox, placeSpot, tapSpot, everyFrame,
    /* where a play may start: 0, or where a player's own clip begins inside a longer video */
    startOf:p=>(p && CLIPS[p.clip] && CLIPS[p.clip].off) || 0,
    addOwn(o){ // { id, slug, label, note, src, poster, off, len }
      CLIPS.push({ src:o.src, poster:o.poster||'', kind:'own', len:(o.off||0)+o.len, off:o.off||0 });
      return PLAYS[o.id]={ id:o.id, g:'own', n:'★', down:'', q:'', kind:'own', label:o.label, note:o.note||'', tags:[o.slug], likes:0, comments:0, own:true, clip:CLIPS.length-1 };
    },
    dropOwn(id){ delete PLAYS[id]; },
    /* where a player is in a play. Set by the player in the tape builder; a sample one for tagged plays in the demo. */
    spotFor(slug,id){
      const s=st(slug); if(s.spots && id in s.spots) return s.spots[id]||null;
      const c=((s.reel&&s.reel.clips)||[]).find(x=>x.id===id&&x.spot); if(c) return c.spot;
      const p=PLAYS[id]; return p && !p.own && API.isTagged(p,slug,s) ? DEMO_SPOT[p.clip]||null : null;
    },
    setSpot(slug,id,spot){ const s=st(slug); s.spots=s.spots||{}; s.spots[id]=spot||false; save(slug,s); },
    /* A player's own clips live on this device in the demo (like their songs). Live: uploaded, checked, then public.
       own.load(slug) must finish before a tape with own clips is drawn. A clip spot, once used, stays used. */
    own:(function(){
      const db=()=>new Promise((ok,no)=>{ const r=indexedDB.open('gfn_clips',1); r.onupgradeneeded=()=>r.result.createObjectStore('clips',{keyPath:'id'}); r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); });
      const tx=(mode,fn)=>db().then(d=>new Promise((ok,no)=>{ const t=d.transaction('clips',mode), out=fn(t.objectStore('clips')); t.oncomplete=()=>ok(out&&out.result!==undefined?out.result:out); t.onerror=()=>no(t.error); }));
      const live={}; // id → the play made from it
      const reg=x=>{ if(!live[x.id]) live[x.id]=API.addOwn({ id:x.id, slug:x.slug, label:x.label, note:x.note, off:x.off, len:x.len, poster:x.poster, src:URL.createObjectURL(x.blob) }); return live[x.id]; };
      return {
        load(slug){ return tx('readonly',st=>st.getAll()).then(list=>(list||[]).filter(x=>x.slug===slug).sort((a,b)=>a.at-b.at).map(reg)).catch(()=>[]); },
        list(slug){ return Object.values(live).filter(p=>p.tags[0]===slug && PLAYS[p.id]); },
        used(slug){ return Math.max(st(slug).ownUsed||0, Object.values(live).filter(p=>p.tags[0]===slug).length); },
        left(slug){ return Math.max(0, API.OWN_MAX-this.used(slug)); },
        add(slug,o){ const x={ id:'own-'+Date.now().toString(36), slug, label:String(o.label).trim().slice(0,40), note:String(o.note||'').trim().slice(0,40), off:+o.off||0, len:Math.min(API.OWN_SECONDS,+o.len), poster:o.poster||'', blob:o.blob, at:Date.now() };
          return tx('readwrite',st=>st.put(x)).then(()=>{ const s=st(slug); s.ownUsed=this.used(slug)+1; save(slug,s); return reg(x); }); },
        remove(slug,id){ return tx('readwrite',st=>st.delete(id)).then(()=>{ const s=st(slug); s.ownUsed=Math.max(s.ownUsed||0, this.used(slug)); if(s.reel&&s.reel.clips) s.reel.clips=s.reel.clips.filter(c=>c.id!==id); (s.versions||[]).forEach(v=>v.reel.clips=v.reel.clips.filter(c=>c.id!==id)); save(slug,s); API.dropOwn(id); }); }
      };
    })(),
    /* games a player can pull plays from: the seasons on their pass, plus any game the family bought in the store */
    gamesFor(slug){ const A=window.GFNAcct; return Object.values(GAMES).filter(g=>!g.league && (API.seasonAccess(slug,g.season).open || !!(A && A.owned && g.store && (A.owned('rec_'+g.store)||A.owned('bundle_'+g.store)||A.owned('pass_'+g.team))))).map(g=>seen(g,slug)); },
    canUse(slug,p){ return !!p && (!!p.own || API.gamesFor(slug).some(g=>g.id===p.g)); },
    get:id=>PLAYS[id]||null,
    game:(id,slug)=>seen(GAMES[id],slug)||(id==='own'?OWN_GAME:null),
    forGame:gid=>(BYGAME[gid]||[]).slice(),
    clip:p=>CLIPS[p.clip],
    title:p=>p.own?p.label:`Play ${p.n} — ${p.label}`,
    gameLine(p,slug){ if(p.own) return p.note||'My own clip'; const g=seen(GAMES[p.g],slug); return g? `${g.label} · ${SEASONS[g.season].label}` : ''; },

    st, save,
    isTagged(p,slug,s){ s=s||st(slug); if(s.tagOn[p.id]) return true; if(s.tagOff[p.id]) return false; return p.tags.includes(slug); },
    toggleTag(p,slug){ const s=st(slug); const on=!API.isTagged(p,slug,s); delete s.tagOn[p.id]; delete s.tagOff[p.id]; if(on!==p.tags.includes(slug)) (on?s.tagOn:s.tagOff)[p.id]=1; save(slug,s); return on; },
    liked:(id,slug,s)=>(s||st(slug)).likes.includes(id),
    toggleLike(id,slug){ const s=st(slug); const i=s.likes.indexOf(id); if(i>=0) s.likes.splice(i,1); else s.likes.unshift(id); save(slug,s); return i<0; },
    likeCount(p,slug){ return p.likes + (API.liked(p.id,slug)?1:0); },
    /* how many people saved a play to one of their lists — a count only, never who */
    saveCount(p,slug){ const base=p.saves!=null?p.saves:Math.round(p.likes*.45+(p.n%3)); const mine=slug?st(slug).lists.some(l=>l.plays.includes(p.id)):false; return base+(mine?1:0); },
    /* a player's best plays: likes + saves, from seasons they can open — the reel builder recommends these */
    topPlays(slug,n){ return API.tagged(slug,true).slice().sort((a,b)=>(b.likes+API.saveCount(b))-(a.likes+API.saveCount(a))).slice(0,n||6); },

    /* lists */
    lists:slug=>st(slug).lists,
    newList(slug,name,emoji){ const s=st(slug); const l={ id:'l'+Date.now().toString(36), name:name.trim().slice(0,40), emoji:emoji||'📁', plays:[] }; s.lists.push(l); save(slug,s); return l; },
    renameList(slug,id,name,emoji){ const s=st(slug); const l=s.lists.find(x=>x.id===id); if(l){ l.name=name.trim().slice(0,40)||l.name; if(emoji) l.emoji=emoji; save(slug,s);} },
    deleteList(slug,id){ const s=st(slug); s.lists=s.lists.filter(x=>x.id!==id); save(slug,s); },
    toggleInList(slug,listId,playId){ const s=st(slug); const l=s.lists.find(x=>x.id===listId); if(!l) return false; const i=l.plays.indexOf(playId); if(i>=0) l.plays.splice(i,1); else l.plays.unshift(playId); save(slug,s); return i<0; },

    /* study queue: studying · help · question · got */
    STUDY: { studying:{label:'Studying', icon:'📚', c:'#5ee1ff'}, help:{label:'Need help', icon:'🆘', c:'#fb7185'}, question:{label:'Question for coach', icon:'❓', c:'#fbbf24'}, got:{label:'Got it', icon:'✅', c:'#2ee06f'} },
    study:(id,slug)=>st(slug).study[id]||null,
    setStudy(id,slug,status,note){ const s=st(slug); if(!status) delete s.study[id]; else s.study[id]={ s:status, note:note||(s.study[id]&&s.study[id].note)||'' , at:Date.now() }; save(slug,s); },

    /* access: what film this player can use */
    passSeason(slug){ const P=window.GFNPlayers&&GFNPlayers.get(slug); return P&&PASS_SEASON[P.pass] || (window.GFNPlayers&&GFNPlayers.hasProfile(P)?'s26':null); },
    onRoster(slug,sid){ const r=ROSTERS[sid]; if(r) return r.includes(slug); const P=window.GFNPlayers&&GFNPlayers.get(slug); return !!P && P.team===SEASONS[sid].team; },
    seasonAccess(slug,sid){
      const S=SEASONS[sid], ps=API.passSeason(slug), PS=ps&&SEASONS[ps];
      if(S.future) return { open:false, why:'future', note:'Not included — next season needs its own Player Pass' };
      if(!API.onRoster(slug,sid)) return { open:false, why:'not-on-roster' };
      if(localStorage.getItem('fr_tpass_'+slug+'_'+sid)) return { open:true, why:'tournament', note:'Tournament Pass' };
      if(sid===ps) return { open:true, why:'pass', note:'Your Player Pass' };
      if(PS && S.kind==='season' && S.year<PS.year) return { open:true, why:'past', note:'Previous season — included with your pass' };
      if(S.kind==='tournament') return { open:false, why:'tournament', note:'Different squad — add a Tournament Pass ($'+S.price+')' };
      return { open:false, why:'none', note:'Needs a Player Pass' };
    },
    addTournamentPass(slug,sid){ localStorage.setItem('fr_tpass_'+slug+'_'+sid,'1'); },
    /* every play a player is tagged in, grouped by season */
    taggedBySeason(slug){
      const s=st(slug), out={};
      Object.values(PLAYS).forEach(p=>{ const g=GAMES[p.g]; if(!g||g.league) return; if(!API.isTagged(p,slug,s)) return; (out[g.season]=out[g.season]||[]).push(p); });
      return out;
    },
    tagged(slug,onlyOpen){ const by=API.taggedBySeason(slug), all=Object.keys(by).flatMap(sid=>by[sid]); if(!onlyOpen) return all;
      const open=new Set(API.gamesFor(slug).map(g=>g.id)); return all.filter(p=>open.has(p.g)); }, // open = a season on the pass, or a game the family bought
    taggedGames(slug){ const by={}; API.tagged(slug).forEach(p=>{ (by[p.g]=by[p.g]||[]).push(p); }); return by; },

    /* homework & groups */
    groups:()=>load('fr_groups',DEFAULT_GROUPS),
    saveGroups:g=>localStorage.setItem('fr_groups',JSON.stringify(g)),
    homework:()=>load('fr_homework',DEFAULT_HW),
    saveHomework:h=>localStorage.setItem('fr_homework',JSON.stringify(h)),
    hwFor(slug){ const G=API.groups(); return API.homework().filter(h=>h.group==='team' || h.group==='p:'+slug || (G.find(g=>g.id===h.group)||{members:[]}).members.includes(slug)); },
    hwAnswer(h,slug){ const s=st(slug); return s.hw[h.id] || h.answers[slug] || null; },
    answerHw(id,slug,a){ const s=st(slug); s.hw[id]={ a, at:Date.now() }; save(slug,s); },
    groupName(id){ if(id==='team') return 'Whole team'; if(String(id).startsWith('p:')){ const P=window.GFNPlayers&&GFNPlayers.get(id.slice(2)); return P?P.name:'One player'; } const g=API.groups().find(x=>x.id===id); return g?g.name:id; },
    groupMembers(id){ if(id==='team') return (window.GFNPlayers?GFNPlayers.team('eagles12u').map(p=>p.slug):[]); if(String(id).startsWith('p:')) return [id.slice(2)]; const g=API.groups().find(x=>x.id===id); return g?g.members:[]; },

    /* coach replies to study questions */
    coachReply(slug,id){ const r=load('fr_coach_replies',{ 'zach-riddle|g2-14':"If the backer fills the 2, bend it back — don't bounce. We'll rep it Tuesday." }); return r[slug+'|'+id]||null; },
    setCoachReply(slug,id,text){ const r=load('fr_coach_replies',{ 'zach-riddle|g2-14':"If the backer fills the 2, bend it back — don't bounce. We'll rep it Tuesday." }); r[slug+'|'+id]=text; localStorage.setItem('fr_coach_replies',JSON.stringify(r)); },

    /* the reel: default = best tagged plays from open seasons */
    reel(slug){
      const s=st(slug); if(s.reel && s.reel.clips && s.reel.clips.length) return s.reel;
      const pick=API.topPlays(slug,6);
      return { clips:pick.map(p=>({ id:p.id, tin:0.2, tout:null, spot:null })), music:'money-down', musicVol:.6, gameVol:.35, published:false, auto:true };
    },
    /* DEMO BEATS: three producers' type beats the owner picked for the demo. We don't have the rights to use them on the real site: swap them before launch (docs/LAUNCH-CHECKLIST.md).
       `was` = the beat each one replaced, so a tape saved with the old one still has music */
    MUSIC: [ { id:'money-down', name:'Money Down', vibe:'🔥 Hype', by:'DJ CRANK Beats', src:'assets/music/money-down.m4a', was:'game-time' },
             { id:'scatback', name:'Scatback', vibe:'⚡ Fast', by:'Out The Trenches', src:'assets/music/scatback.m4a', was:'friday-lights' },
             { id:'pick-six', name:'Pick Six', vibe:'😎 Bounce', by:'2 eazy', src:'assets/music/pick-six.m4a', was:'stadium-brass' } ],
    beat(id){ const m=id&&API.MUSIC.find(x=>x.id===id||x.was===id); return m||null; },

    esc:v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),

    /* ---------- little toast (instead of alert boxes) ---------- */
    toast(msg, ms){
      let t=document.getElementById('gpToast');
      if(!t){ t=document.createElement('div'); t.id='gpToast'; t.className='gp-toast'; document.body.appendChild(t); }
      t.innerHTML=msg; t.classList.add('on'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('on'), ms||3200);
    },

    /* ---------- PLAYLIST PLAYER: watch one play or a whole list ----------
       Seamless: two stacked <video>s — the next play is already loaded
       and cross-fades in the moment the current one ends. No page
       changes, no stop-start. Pause = you're parked on that play.
       Auto-play (on by default) can be turned off to step play by play. */
    watch(ids, start, opts){
      ids=[].concat(ids).filter(id=>PLAYS[id]); if(!ids.length) return API.toast('Nothing to play yet.');
      opts=opts||{}; let i=Math.max(0,Math.min(ids.length-1,start||0));
      let auto = localStorage.getItem('gp_autoplay')!=='0';
      let back=document.getElementById('gpWatch');
      if(!back){ back=document.createElement('div'); back.id='gpWatch'; back.className='gp-modal-back'; document.body.appendChild(back); }
      back.innerHTML=`<div class="gp-modal gp-pl ${ids.length>1?'has-q':''}" role="dialog" aria-label="Play-by-play player">
        <div class="gp-modal-head"><div><b id="plTitle"></b><small id="plSub"></small></div><button class="gp-x" aria-label="Close">✕</button></div>
        <div class="gp-pl-body">
          <div class="gp-pl-main">
            <div class="gp-pl-stage">
              <video playsinline muted preload="auto"></video><video playsinline muted preload="auto"></video>
              <div class="gp-spot" hidden><span class="gp-arrow">▼</span><span class="gp-ring"></span></div>
              <div class="gp-pl-cap"><span id="plN"></span><span id="plCount"></span></div>
              <button class="gp-pl-paused" hidden aria-label="Resume">▶<small>Paused on this play</small></button>
            </div>
            <div class="gp-pl-bar">${ids.map((_,k)=>`<i data-k="${k}" title="${API.esc(API.title(PLAYS[ids[k]]))}"><b></b></i>`).join('')}</div>
            <div class="gp-pl-ctrl">
              <button class="gp-btn" data-c="prev" aria-label="Previous play">⏮</button>
              <button class="gp-btn pri" data-c="pp" aria-label="Play or pause">❚❚</button>
              <button class="gp-btn" data-c="next" aria-label="Next play">⏭</button>
              <button class="gp-btn" data-c="snd" aria-label="Sound">🔇</button>
              ${ids.length>1?`<button class="gp-btn ${auto?'on':''}" data-c="auto" title="Auto-play the next play">⟳ Auto-play ${auto?'on':'off'}</button>`:''}
              ${opts.spot?`<button class="gp-btn ${localStorage.getItem('gp_spot')!=='0'?'on':''}" data-c="spot" title="Stop for a second and circle the player">📍 Spotlight ${localStorage.getItem('gp_spot')!=='0'?'on':'off'}</button>`:''}
              <span class="gp-tv">${API.tvButtons('gp-btn')}</span>
              <span class="gp-sp"></span>
              <span class="gp-pl-acts"></span>
            </div>
          </div>
          ${ids.length>1?`<div class="gp-pl-q"><div class="gp-pl-qh">Up next · ${ids.length} plays</div>${ids.map((id,k)=>{ const p=PLAYS[id]; return `<button data-k="${k}"><span class="th" style="background-image:url(${CLIPS[p.clip].poster})"></span><span><b>${API.esc(p.label)}</b><small>${p.own?API.esc(p.note||'My own clip'):'Play '+p.n+' · '+API.esc(seen(gameOf(p),opts.spot||opts.as).label)}</small></span></button>`; }).join('')}</div>`:''}
        </div></div>`;
      const vids=[...back.querySelectorAll('video')]; let a=0; // a = index of the visible video
      const bars=[...back.querySelectorAll('.gp-pl-bar b')], qs=[...back.querySelectorAll('.gp-pl-q [data-k]')];
      const ppBtn=back.querySelector('[data-c=pp]'), paused=back.querySelector('.gp-pl-paused');
      let muted=true, closed=false;
      const spotEl=back.querySelector('.gp-spot'); let spotOn=!!opts.spot && localStorage.getItem('gp_spot')!=='0', spotted=false, frozen=false;
      function setSrc(v,k){ const c=CLIPS[PLAYS[ids[k]].clip]; if(v.dataset.k!==String(k)){ v.src=c.src; v.poster=c.poster; v.dataset.k=k; } v.muted=muted; }
      const from=k=>API.startOf(PLAYS[ids[k]]);
      function label(){
        const p=PLAYS[ids[i]];
        back.querySelector('#plTitle').textContent=opts.title||API.title(p);
        back.querySelector('#plSub').textContent=[opts.title?API.title(p):'', API.gameLine(p,opts.spot||opts.as), p.down, p.q].filter(Boolean).join(' · ');
        back.querySelector('#plN').textContent=p.own?p.label:'PLAY '+p.n+' · '+p.label;
        back.querySelector('#plCount').textContent=ids.length>1?(i+1)+' / '+ids.length:'';
        bars.forEach((b,k)=>{ if(k<i) b.style.width='100%'; else if(k>i) b.style.width='0'; });
        qs.forEach((q,k)=>q.classList.toggle('on',k===i));
        const on=qs[i]; if(on) on.scrollIntoView({block:'nearest'});
        const acts=back.querySelector('.gp-pl-acts'); acts.innerHTML=opts.actions?opts.actions(p):''; if(opts.wire) opts.wire(back,p,label);
      }
      function go(k, play){
        if(k<0||k>=ids.length) return;
        spotted=false; frozen=false; spotEl.hidden=true;
        const cur=vids[a], nxt=vids[1-a];
        if(k===i && cur.dataset.k===String(k)){ cur.currentTime=from(k); if(play!==false) cur.play().catch(()=>{}); return; }
        i=k; setSrc(nxt,i); nxt.currentTime=from(i);
        nxt.classList.add('on'); cur.classList.remove('on'); cur.pause(); a=1-a;
        if(play!==false){ nxt.play().catch(()=>{}); setPaused(false); }
        label(); preload();
      }
      function preload(){ if(i+1<ids.length){ setSrc(vids[1-a],i+1); vids[1-a].load&&0; } }
      function setPaused(p){ paused.hidden=!p; ppBtn.textContent=p?'▶':'❚❚'; }
      vids.forEach(v=>{
        v.addEventListener('timeupdate',()=>{ if(v!==vids[a]||!v.duration) return; const b=bars[i]; if(b) b.style.width=Math.min(100,v.currentTime/v.duration*100)+'%'; });
        v.addEventListener('ended',()=>{ if(v!==vids[a]||closed) return;
          if(auto && i<ids.length-1) go(i+1);
          else if(ids.length===1 && !auto){ v.currentTime=from(i); v.play().catch(()=>{}); }
          else { setPaused(true); if(i===ids.length-1) paused.querySelector('small').textContent=ids.length>1?'That’s all '+ids.length+' — tap to watch again':'Tap to watch again'; } });
        v.addEventListener('click',()=>toggle());
        everyFrame(v, t=>{ if(closed||v!==vids[a]||!spotOn||spotted||frozen) return; const sp=API.spotFor(opts.spot, ids[i]); if(!sp) return;
          if(t>sp.t+.35){ spotted=true; return; } // joined after the spot: don't jump back for it
          if(t>=sp.t-.02){ spotted=true; frozen=true; freezeOn(v, spotEl, sp, 1200, ()=>{ if(!frozen) return; frozen=false; if(!closed&&v===vids[a]&&paused.hidden) v.play().catch(()=>{}); }); } });
      });
      function toggle(){ const v=vids[a]; if(v.paused||v.ended){ if(v.ended&&i===ids.length-1&&ids.length>1){ go(0); return; } v.play().catch(()=>{}); setPaused(false); paused.querySelector('small').textContent='Paused on this play'; } else { v.pause(); setPaused(true); } }
      function close(){ closed=true; vids.forEach(v=>{ v.pause(); v.removeAttribute('src'); v.load(); }); back.classList.remove('on'); removeEventListener('keydown',key); if(opts.onClose) opts.onClose(); }
      function key(e){ if(e.target.matches('input,textarea')) return; if(e.key==='Escape') close(); else if(e.key==='ArrowRight') go(i+1); else if(e.key==='ArrowLeft') go(i-1); else if(e.key===' '){ e.preventDefault(); toggle(); } }
      addEventListener('keydown',key);
      back.onclick=e=>{ if(e.target===back) close(); };
      back.querySelector('.gp-x').onclick=close;
      paused.onclick=toggle;
      back.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ const c=b.dataset.c;
        if(c==='prev') go(i-1); if(c==='next') go(i+1); if(c==='pp') toggle();
        if(c==='snd'){ muted=!muted; vids.forEach(v=>v.muted=muted); b.textContent=muted?'🔇':'🔊'; }
        if(c==='spot'){ spotOn=!spotOn; localStorage.setItem('gp_spot',spotOn?'1':'0'); b.classList.toggle('on',spotOn); b.textContent='📍 Spotlight '+(spotOn?'on':'off'); }
        if(c==='auto'){ auto=!auto; localStorage.setItem('gp_autoplay',auto?'1':'0'); b.classList.toggle('on',auto); b.textContent='⟳ Auto-play '+(auto?'on':'off'); API.toast(auto?'⟳ Auto-play on — plays roll one into the next':'Auto-play off — each play stops so you can study it'); }
      });
      back.querySelectorAll('.gp-pl-bar [data-k], .gp-pl-q [data-k]').forEach(b=>b.onclick=()=>go(+b.dataset.k));
      API.wireTV(back.querySelector('.gp-tv'), ()=>vids[a], back.querySelector('.gp-pl-stage'));
      setSrc(vids[0],i); vids[0].classList.add('on'); a=0; label(); preload();
      back.classList.add('on'); vids[0].play().catch(()=>{});
      return { go, close };
    },


    /* ---------- pop menus: add to list / study ---------- */
    menu(anchor, html, wire){
      document.querySelectorAll('.gp-menu').forEach(m=>m.remove());
      const m=document.createElement('div'); m.className='gp-menu'; m.innerHTML=html; document.body.appendChild(m);
      const r=anchor.getBoundingClientRect();
      m.style.top=(window.scrollY+r.bottom+6)+'px';
      m.style.left=Math.max(8,Math.min(window.scrollX+r.left, window.scrollX+document.documentElement.clientWidth-m.offsetWidth-8))+'px';
      const off=e=>{ if(!m.contains(e.target) && e.target!==anchor){ m.remove(); document.removeEventListener('mousedown',off); } };
      setTimeout(()=>document.addEventListener('mousedown',off),0);
      wire(m, ()=>{ m.remove(); document.removeEventListener('mousedown',off); });
      return m;
    },
    listMenu(anchor, playId, slug, after){
      const draw=()=>{
        const L=API.lists(slug);
        return `<div class="gp-menu-h">Save to a list</div>${L.map(l=>`<button data-l="${l.id}" class="${l.plays.includes(playId)?'on':''}"><span>${l.emoji}</span>${API.esc(l.name)}<i>${l.plays.includes(playId)?'✓':''}</i></button>`).join('')}
          <form class="gp-newlist"><input maxlength="40" placeholder="New list name…" aria-label="New list name"><button>＋</button></form>`;
      };
      API.menu(anchor, draw(), function wire(m){
        m.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{ const on=API.toggleInList(slug,b.dataset.l,playId); m.innerHTML=draw(); wire(m); API.toast(on?'Saved to your list ✓':'Removed from list'); after&&after(); });
        m.querySelector('form').onsubmit=e=>{ e.preventDefault(); const v=m.querySelector('input').value.trim(); if(!v) return; const l=API.newList(slug,v,'📁'); API.toggleInList(slug,l.id,playId); m.innerHTML=draw(); wire(m); API.toast(`New list “${API.esc(v)}” — play saved ✓`); after&&after(); };
      });
    },
    studyMenu(anchor, playId, slug, after){
      const cur=API.study(playId,slug);
      API.menu(anchor, `<div class="gp-menu-h">Study this play</div>${Object.entries(API.STUDY).map(([k,v])=>`<button data-s="${k}" class="${cur&&cur.s===k?'on':''}"><span>${v.icon}</span>${v.label}<i>${cur&&cur.s===k?'✓':''}</i></button>`).join('')}
        <div class="gp-study-note" ${cur&&/help|question/.test(cur.s)?'':'hidden'}><textarea rows="2" maxlength="200" placeholder="What's confusing? Coach sees this.">${cur?API.esc(cur.note||''):''}</textarea><button class="gp-btn pri">Send to coach</button></div>
        ${cur?'<button data-s="" class="gp-menu-clear">Remove from study</button>':''}`, (m,close)=>{
        m.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{
          const s=b.dataset.s;
          if(s==='help'||s==='question'){ m.querySelectorAll('[data-s]').forEach(x=>x.classList.toggle('on',x===b)); m.dataset.pick=s; m.querySelector('.gp-study-note').hidden=false; m.querySelector('textarea').focus(); return; }
          API.setStudy(playId,slug,s||null); close(); API.toast(s?`${API.STUDY[s].icon} Marked “${API.STUDY[s].label}”`:'Removed from your study queue'); after&&after();
        });
        m.querySelector('.gp-study-note .gp-btn').onclick=()=>{ const s=m.dataset.pick||(cur&&cur.s)||'question'; API.setStudy(playId,slug,s,m.querySelector('textarea').value.trim()); close(); API.toast(`${API.STUDY[s].icon} Sent — Coach Mike sees it in the Booth. Your parent gets a copy.`); after&&after(); };
      });
    },

    /* ---------- play card (used in lists, likes, study, reel picker) ---------- */
    card(p, slug, opts){
      opts=opts||{}; const s=opts.state||st(slug), c=CLIPS[p.clip], g=seen(gameOf(p),slug);
      const tagged=API.isTagged(p,slug,s), liked=s.likes.includes(p.id), sd=s.study[p.id];
      return `<div class="gp-card ${opts.sel?'sel':''} ${opts.locked?'locked':''}" data-play="${p.id}">
        <button class="gp-thumb" data-act="${opts.pick?'pick':'watch'}" aria-label="${opts.pick?'Add to reel':'Watch'} ${API.esc(API.title(p))}" style="background-image:url(${c.poster})">
          <span class="gp-n">${p.own?'MY CLIP':'PLAY '+p.n}</span>${p.coachQ?'<span class="gp-q">? COACH</span>':''}${opts.locked?'<span class="gp-lock">🔒</span>':`<span class="gp-play">${opts.pick?(opts.sel?'✓':'＋'):'▶'}</span>`}
        </button>
        <div class="gp-info"><b>${API.esc(p.label)}</b><small>${p.own?API.esc(p.note||'My own clip'):API.esc(g.label)+(opts.noSeason?'':' · '+seasonOf(g).label.replace('Fall Season ','Fall '))}</small>
          <div class="gp-chips">${p.own?'<span class="gp-chip gold">🎥 yours</span>':tagged?'<span class="gp-chip gold">🏷️ you</span>':(g.league?'<span class="gp-chip">🏟️ league</span>':'<span class="gp-chip">👥 team</span>')}${sd?`<span class="gp-chip" style="color:${API.STUDY[sd.s].c}">${API.STUDY[sd.s].icon} ${API.STUDY[sd.s].label}</span>`:''}</div></div>
        ${opts.actions===false?'':`<div class="gp-acts"><button data-act="like" class="${liked?'on':''}" aria-label="Like">❤ ${p.likes+(liked?1:0)}</button><button data-act="list" aria-label="Save to list" title="Saved to ${API.saveCount(p,slug)} playlists">⊕ ${API.saveCount(p,slug)}</button><button data-act="study" aria-label="Study" class="${sd?'on':''}">📚</button></div>`}
      </div>`;
    },
    /* one click handler for every card in a container */
    wireCards(root, slug, rerender, extra){
      root.addEventListener('click',e=>{
        const b=e.target.closest('[data-act]'); if(!b) return; const cardEl=b.closest('[data-play]'); if(!cardEl) return;
        const id=cardEl.dataset.play, act=b.dataset.act;
        if(extra && extra(act,id,b)===true) return;
        if(act==='watch'){ const all=[...root.querySelectorAll('[data-play]:not(.locked)')].map(x=>x.dataset.play); if(cardEl.classList.contains('locked')) return API.toast('🔒 This season isn’t on your pass.'); API.watch(all, Math.max(0,all.indexOf(id))); }
        if(act==='like'){ const on=API.toggleLike(id,slug); API.toast(on?'❤ Liked — it’s in your Likes':'Unliked'); rerender&&rerender(); }
        if(act==='list') API.listMenu(b,id,slug,rerender);
        if(act==='study') API.studyMenu(b,id,slug,rerender);
      });
    },

    /* ============================================================
       REEL PLAYER — plays the tape: each clip from trim-in to
       trim-out, in order. "Spot me": at the spot time the video
       freezes, an arrow points at the player for a beat, then it rolls.
       Music bed + game-sound volume.
       ============================================================ */
    /* watch on the big screen: full screen everywhere, AirPlay on Apple devices, Cast in Chrome/Android */
    tvButtons(cls){
      cls=cls?` class="${cls}"`:'';
      const air=!!window.WebKitPlaybackTargetAvailabilityEvent, cast=!air && typeof HTMLMediaElement!=='undefined' && 'remote' in HTMLMediaElement.prototype;
      return `${air?`<button${cls} data-tv="air" aria-label="AirPlay to a TV" title="AirPlay to your TV">📺<span class="tvl"> AirPlay</span></button>`:''}${cast?`<button${cls} data-tv="cast" aria-label="Cast to a TV" title="Cast to your TV">📡<span class="tvl"> Cast</span></button>`:''}<button${cls} data-tv="fs" aria-label="Full screen" title="Full screen">⛶</button>`;
    },
    wireTV(scope, getV, fsEl){
      if(!scope) return;
      scope.querySelectorAll('[data-tv]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); const v=getV(), k=b.dataset.tv;
        if(k==='fs'){
          if(document.fullscreenElement||document.webkitFullscreenElement){ (document.exitFullscreen||document.webkitExitFullscreen).call(document); return; }
          const t=fsEl||v;
          if(t.requestFullscreen) t.requestFullscreen().catch(()=>{ if(v.webkitEnterFullscreen) v.webkitEnterFullscreen(); });
          else if(t.webkitRequestFullscreen) t.webkitRequestFullscreen();
          else if(v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone: the video itself goes full screen (AirPlay button is there too)
        }
        if(k==='air' && v.webkitShowPlaybackTargetPicker) v.webkitShowPlaybackTargetPicker();
        if(k==='cast' && v.remote) v.remote.prompt().catch(err=>API.toast(err && err.name==='NotFoundError'?'No TV found — put your TV and phone on the same Wi-Fi and try again.':'Casting isn\'t available here. Tap 💬 Help → "Watch on my TV" for other ways.'));
      });
    },
    player(el, reel, opts){
      opts=opts||{};
      const items=(reel.clips||[]).filter(c=>PLAYS[c.id]);
      const mus=API.beat(reel.music) || (reel.music && String(reel.music).indexOf('lib:')===0 ? { id:reel.music, src:(window.GFNApi?GFNApi.base:'/api')+'/music?play='+reel.music.slice(4) } : null); // staff library beat
      const dur=c=>Math.max(.5,endOf(c)-(c.tin||0)), total=items.reduce((t,c)=>t+dur(c),0);
      const fmt=x=>{ x=Math.max(0,Math.round(x)); return Math.floor(x/60)+':'+String(x%60).padStart(2,'0'); };
      el.innerHTML=`<div class="gp-reel ${items.length>20?'dense':''}" tabindex="0">
        <video playsinline preload="auto" ${items[0]?`poster="${CLIPS[PLAYS[items[0].id].clip].poster}"`:''}></video>
        <div class="gp-spot" hidden><span class="gp-arrow">▼</span><span class="gp-ring"></span></div>
        <button class="gp-reel-big" aria-label="Play reel">▶</button>
        ${opts.title?`<div class="gp-reel-title">${opts.title}</div>`:''}
        <div class="gp-reel-ctl">
          <div class="gp-reel-cap"></div>
          <div class="gp-reel-bar" role="slider" aria-label="Jump to a play">${items.map((c,j)=>`<i data-k="${j}" style="flex:${dur(c)}" title="${API.esc(API.title(PLAYS[c.id]))}"><b></b></i>`).join('')}</div>
          <div class="gp-reel-row">
            <button data-a="prev" aria-label="Previous play">⏮</button><button data-a="pp" aria-label="Play or pause">▶</button><button data-a="next" aria-label="Next play">⏭</button>
            <span class="gp-reel-n"></span><span class="gp-reel-t"></span>
            <button data-a="mute" aria-label="Sound on or off">🔊</button>${API.tvButtons()}
          </div>
        </div>
      </div>`;
      API.wireTV(el, ()=>el.querySelector('video'), el.querySelector('.gp-reel'));
      const root=el.querySelector('.gp-reel'), v=el.querySelector('video'), big=el.querySelector('.gp-reel-big'), spot=el.querySelector('.gp-spot'), cap=el.querySelector('.gp-reel-cap'), bars=[...el.querySelectorAll('.gp-reel-bar b')];
      const nEl=el.querySelector('.gp-reel-n'), tEl=el.querySelector('.gp-reel-t'), pp=el.querySelector('[data-a=pp]'), mute=el.querySelector('[data-a=mute]');
      const audio=new Audio(); const hasMusic=!!(reel.customMusic||mus); if(reel.customMusic) audio.src=reel.customMusic; else if(mus) audio.src=mus.src; audio.loop=true; audio.volume=reel.musicVol??.6;
      v.volume=reel.gameVol??.35;
      let i=0, playing=false, spotted=false, frozen=false, muted=false;
      function clock(){ const c=items[i]; if(!c) return; const before=items.slice(0,i).reduce((t,x)=>t+dur(x),0);
        nEl.innerHTML=`<span class="tvl">Play </span>${i+1} / ${items.length}`; tEl.textContent=`${fmt(before+Math.max(0,v.currentTime-(c.tin||0)))} / ${fmt(total)}`; }
      function load(k,at){ i=k; const c=items[i]; if(!c) return; spotted=false; v.src=CLIPS[PLAYS[c.id].clip].src; v.currentTime=(c.tin||0)+(at||0)*dur(c); const p=PLAYS[c.id];
        cap.innerHTML=p.own?`<b>${API.esc(p.label)}</b>${p.note?' · '+API.esc(p.note):''}`:`<b>Play ${p.n} · ${API.esc(p.label)}</b> · ${API.esc(GAMES[p.g].label)}`; bars.forEach((b,j)=>b.style.width=j<i?'100%':'0'); clock(); if(opts.onPlay) opts.onPlay(i,p); }
      function stop(done){ playing=false; v.pause(); audio.pause(); big.hidden=false; big.textContent=done?'↺':'▶'; pp.textContent='▶'; root.classList.remove('rolling'); if(done&&opts.onEnd) opts.onEnd(); }
      function go(){ playing=true; big.hidden=true; pp.textContent='❚❚'; root.classList.add('rolling'); v.play().catch(e=>{ if(e&&e.name==='NotAllowedError'&&playing) stop(false); }); if(!muted&&hasMusic) audio.play().catch(()=>{}); }
      function next(){ if(i<items.length-1){ load(i+1); if(playing) v.play().catch(()=>{}); } else { bars.forEach(b=>b.style.width='100%'); stop(true); } }
      function jump(k,at){ if(k<0||k>=items.length) return; frozen=false; spot.hidden=true; load(k,at); if(playing) v.play().catch(()=>{}); }
      v.addEventListener('timeupdate',()=>{
        const c=items[i]; if(!c||frozen) return; const own=PLAYS[c.id].own, trimmed=own||(c.tout!=null && c.tout!==12), tout=trimmed?endOf(c):(v.duration||endOf(c)), tin=c.tin||0; // a player's own clip always stops where its 15 seconds stop
        bars[i] && (bars[i].style.width=Math.min(100,Math.max(0,(v.currentTime-tin)/(tout-tin)*100))+'%'); clock();
        if(playing && trimmed && v.currentTime>=tout-0.05) next(); // untrimmed plays run to the end of the video ('ended' below)
      });
      everyFrame(v, t=>{ const c=items[i], sp=c&&c.spot; if(!sp||spotted||frozen||!playing) return;
        if(t>sp.t+.35){ spotted=true; return; } // jumped in after the spot: don't go back for it
        if(t>=sp.t-.02){ spotted=true; frozen=true; freezeOn(v, spot, sp, 1400, ()=>{ if(!frozen) return; frozen=false; if(playing) v.play().catch(()=>{}); }); } });
      v.addEventListener('ended',()=>{ if(!frozen&&playing) next(); });
      function toggle(){ if(!items.length) return API.toast('Add some plays to your Top 20 first.');
        if(playing) return stop(false);
        if(big.textContent==='↺'){ load(0); audio.currentTime=0; }
        go(); }
      big.onclick=toggle; pp.onclick=toggle;
      el.querySelector('[data-a=prev]').onclick=()=>jump(i-1); el.querySelector('[data-a=next]').onclick=()=>jump(i+1);
      mute.onclick=()=>{ muted=!muted; v.muted=muted; if(muted) audio.pause(); else if(playing&&hasMusic) audio.play().catch(()=>{}); mute.textContent=muted?'🔇':'🔊'; };
      el.querySelectorAll('.gp-reel-bar i').forEach(seg=>seg.onclick=e=>{ const r=seg.getBoundingClientRect(); jump(+seg.dataset.k, Math.min(.95,Math.max(0,(e.clientX-r.left)/r.width))); });
      root.addEventListener('keydown',e=>{ if(e.key==='ArrowRight'){ e.preventDefault(); jump(i+1); } else if(e.key==='ArrowLeft'){ e.preventDefault(); jump(i-1); } else if(e.key===' '){ e.preventDefault(); toggle(); } });
      v.addEventListener('click',()=>{ if(playing && !frozen) stop(false); });
      if(items.length) load(0);
      return { jump:(k)=>{ jump(k); if(!playing) go(); }, index:()=>i, stop:()=>stop(false), setMusicVol:x=>audio.volume=x, setGameVol:x=>v.volume=x, setMusic:src=>{ const was=!audio.paused; audio.src=src; if(was) audio.play().catch(()=>{}); }, audio, video:v };
    }
  };
  return API;
})();
