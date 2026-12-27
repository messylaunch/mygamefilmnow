/* ============================================================
   GameFilmNow store — demo data + shared behavior
   Static template: replace with real API in Phase 1.
   Purchases persist in localStorage so buy→watch feels real.
   ============================================================ */

/* ---------- GFX: auto-generated logos & matchup art ----------
   Every team gets an auto shield logo from its colors + initials.
   Game art is auto-composed from the two team logos (with an
   upload-custom option in the game editor). Swap for real logo
   uploads in Phase 1 — same slots. */
const GFX = {
  shieldGroup(abbr,c1,c2,id){
    return `<defs><linearGradient id="lg${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <path d="M50 3 L92 17 V52 C92 79 73 93 50 98 C27 93 8 79 8 52 V17 Z" fill="url(#lg${id})" stroke="#ffffff" stroke-width="3.5"/>
      <path d="M50 10 L85 22 V52 C85 74 69 86 50 91 C31 86 15 74 15 52 V22 Z" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.5"/>
      <text x="50" y="60" text-anchor="middle" font-family="Anton,Arial Narrow,Impact,sans-serif" font-size="34" fill="#ffffff" letter-spacing="1">${abbr}</text>`;
  },
  /* real team logos (vector, background stripped once on upload — assets/logos/).
     Matched by team name; teams without one fall back to the auto shield. */
  LOGOS:[['Lakeland Lumberjacks','lumberjacks','#c08a00','#141414'],['TB Cardinals','cardinals','#c8102e','#3d0610'],['Winter Haven Storm','storm','#2563eb','#101d4d'],['Auburndale Rams','rams','#dc2626','#5f1111'],
    ['Plant City Raiders','pcraiders','#b91c1c','#111827'],['Bartow Bulldogs','bulldogs','#7f1d1d','#1f2937'],['Ridge Raiders','ridge','#ea580c','#1c1917'],
    ['Polk All-Stars','allstars','#7c3aed','#1e1b4b'],['Mulberry Panthers','panthers','#0d9488','#0f172a'],['Kathleen Chiefs','chiefs','#b45309','#1c1917'],
    ['Lake Wales Hornets','lwhornets','#ca8a04','#111111'],['Lake Alfred Lions','lions','#d97706','#3b0764'],['Haines City Hornets','hchornets','#16a34a','#111111']],
  logoFor(name){ const n=String(name||''); const m=this.LOGOS.find(l=>n.indexOf(l[0])===0||n.indexOf(l[0].split(' ').pop())>=0&&n.indexOf(l[0].split(' ')[0])>=0); return m?{file:'assets/logos/'+m[1]+'.svg',c1:m[2],c2:m[3]}:null; },
  badgeGroup(t,id){
    const L=t.logoFile||(this.logoFor(t.name)||{}).file;
    if(!L) return this.shieldGroup(t.abbr,t.c1,t.c2,id);
    return `<circle cx="50" cy="50" r="47" fill="#f7f8fb" stroke="${t.c1}" stroke-width="4"/><image href="${L}" x="10" y="10" width="80" height="80" preserveAspectRatio="xMidYMid meet"/>`;
  },
  logo(t,cls){
    const id = 'l'+t.abbr+Math.random().toString(36).slice(2,6);
    return `<svg ${cls?`class="${cls}"`:''} viewBox="0 0 100 100" role="img" aria-label="${t.name||t.abbr} logo">${this.badgeGroup(t,id)}</svg>`;
  },
  /* auto-composed matchup graphic: two logos, split field, big VS */
  matchup(a,b,label){
    const id = Math.random().toString(36).slice(2,7);
    return `<svg viewBox="0 0 640 320" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${a.abbr} vs ${b.abbr}">
      <defs>
        <linearGradient id="ma${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a.c1}"/><stop offset="1" stop-color="${a.c2}"/></linearGradient>
        <linearGradient id="mb${id}" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b.c1}"/><stop offset="1" stop-color="${b.c2}"/></linearGradient>
      </defs>
      <rect width="640" height="320" fill="#0a0a0c"/>
      <polygon points="0,0 372,0 268,320 0,320" fill="url(#ma${id})"/>
      <polygon points="372,0 640,0 640,320 268,320" fill="url(#mb${id})"/>
      <g stroke="rgba(255,255,255,.09)" stroke-width="2">
        <line x1="60" y1="0" x2="20" y2="320"/><line x1="140" y1="0" x2="100" y2="320"/>
        <line x1="540" y1="0" x2="580" y2="320"/><line x1="460" y1="0" x2="500" y2="320"/>
      </g>
      <polygon points="384,0 396,0 292,320 280,320" fill="#0a0a0c"/>
      <polygon points="376,0 384,0 280,320 272,320" fill="#ffd200"/>
      <g transform="translate(100,84) scale(1.5)">${this.badgeGroup(a,'sa'+id)}</g>
      <g transform="translate(390,84) scale(1.5)">${this.badgeGroup(b,'sb'+id)}</g>
      <text x="320" y="70" text-anchor="middle" font-family="Anton,Arial Narrow,Impact,sans-serif" font-size="46" fill="#ffd200" stroke="#0a0a0c" stroke-width="1.5" letter-spacing="2">VS</text>
      ${label?`<rect x="205" y="272" width="230" height="32" rx="6" fill="rgba(10,10,12,.82)"/><text x="320" y="294" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="15" fill="#fff" letter-spacing="1">${label}</text>`:''}
    </svg>`;
  },
  /* game photo templates — composed from the two logos by a fixed layout,
     so making a game photo costs no AI credits. kind: 'gameday' | 'final' */
  poster(a,b,o){
    o=o||{}; const id=Math.random().toString(36).slice(2,7), E=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const final=o.kind==='final';
    return `<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${E(a.name)} vs ${E(b.name)}">
      <defs>
        <radialGradient id="pa${id}" cx=".2" cy=".45" r=".7"><stop offset="0" stop-color="${a.c1}" stop-opacity=".95"/><stop offset="1" stop-color="${a.c1}" stop-opacity="0"/></radialGradient>
        <radialGradient id="pb${id}" cx=".8" cy=".45" r=".7"><stop offset="0" stop-color="${b.c1}" stop-opacity=".95"/><stop offset="1" stop-color="${b.c1}" stop-opacity="0"/></radialGradient>
        <linearGradient id="pf${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></linearGradient>
        <pattern id="pl${id}" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="skewX(-14)"><rect width="40" height="40" fill="none"/><line x1="0" y1="0" x2="0" y2="40" stroke="rgba(255,255,255,.05)" stroke-width="2"/></pattern>
      </defs>
      <rect width="640" height="360" fill="#07090d"/>
      <rect width="640" height="360" fill="url(#pa${id})"/><rect width="640" height="360" fill="url(#pb${id})"/>
      <rect width="640" height="360" fill="url(#pl${id})"/>
      <g fill="rgba(255,255,255,.75)"><circle cx="70" cy="22" r="3"/><circle cx="96" cy="18" r="3"/><circle cx="544" cy="18" r="3"/><circle cx="570" cy="22" r="3"/></g>
      <rect width="640" height="360" fill="url(#pf${id})"/>
      <g transform="translate(48,70) scale(1.9)">${this.badgeGroup(a,'qa'+id)}</g>
      <g transform="translate(402,70) scale(1.9)">${this.badgeGroup(b,'qb'+id)}</g>
      <text x="320" y="${final?150:175}" text-anchor="middle" font-family="Anton,Arial Narrow,Impact,sans-serif" font-size="${final?30:54}" fill="#ffd200" letter-spacing="3">${final?'FINAL':'VS'}</text>
      ${final?`<text x="320" y="214" text-anchor="middle" font-family="Anton,Arial Narrow,Impact,sans-serif" font-size="58" fill="#fff" letter-spacing="2">${E(o.score||'0–0')}</text>`:''}
      <text x="320" y="44" text-anchor="middle" font-family="Anton,Arial Narrow,Impact,sans-serif" font-size="22" fill="#fff" letter-spacing="6">${final?'GAME FILM IS UP':'GAME DAY'}</text>
      <text x="320" y="300" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="17" fill="#fff" letter-spacing="1.5">${E((o.date||'')+(o.time?' · '+o.time:''))}</text>
      <text x="320" y="324" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="600" font-size="13" fill="rgba(255,255,255,.75)" letter-spacing="1">${E(o.venue||'')}</text>
      <text x="620" y="348" text-anchor="end" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="11" fill="rgba(255,255,255,.6)">▶ GameFilmNow</text>
    </svg>`;
  },
  /* monogram tile for sponsors/merch */
  mono(letters,c1,c2){
    const id='mn'+Math.random().toString(36).slice(2,6);
    return `<svg viewBox="0 0 100 100" role="img"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <rect width="100" height="100" rx="18" fill="url(#${id})"/>
      <text x="50" y="63" text-anchor="middle" font-family="Anton,Arial Narrow,Impact,sans-serif" font-size="36" fill="#fff">${letters}</text></svg>`;
  }
};

const GFN = {
  teams: {
    "eagles12u": { id:"eagles12u", name:"Lakeland Lumberjacks", abbr:"LL", c1:"#c08a00", c2:"#141414", squad:"12U", league:"Mid-Florida Youth League", city:"Lakeland, FL", record:"6–1",
      sponsors:[{n:"Papa's Pizza Co.",m:"PP",c1:"#c2410c",c2:"#7c2d12"},{n:"Lakeland Auto Group",m:"LA",c1:"#334155",c2:"#0f172a"},{n:"Sunshine Dental",m:"SD",c1:"#0284c7",c2:"#075985"}],
      roster:[{num:22,name:"Zach Riddle",pos:"RB"},{num:7,name:"Antoine Carter",pos:"QB"},{num:55,name:"Marcus Lee",pos:"OL"},{num:11,name:"DeShawn Willis",pos:"WR"},{num:30,name:"Tommy Vega",pos:"LB"}],
      merch:[{n:"Lumberjacks Hoodie",p:38,m:"HD"},{n:"Game Day Tee",p:22,m:"TE"},{n:"Lumberjacks Cap",p:25,m:"CP"}],
      teamPass:49.99 },
    "cardinals12u": { id:"cardinals12u", name:"TB Cardinals", abbr:"TC", c1:"#c8102e", c2:"#3d0610", squad:"12U", league:"Mid-Florida Youth League", city:"Tampa Bay, FL", record:"",
      sponsors:[], roster:[], merch:[], teamPass:49.99 },
    "storm12u": { id:"storm12u", name:"Winter Haven Storm", abbr:"WS", c1:"#2563eb", c2:"#101d4d", squad:"12U", league:"Mid-Florida Youth League", city:"Winter Haven, FL", record:"5–2",
      sponsors:[{n:"Haven Hardware",m:"HH",c1:"#b45309",c2:"#713f12"}], roster:[{num:4,name:"Jayden Brooks",pos:"QB"},{num:21,name:"Chris Otero",pos:"RB"}],
      merch:[{n:"Storm Tee",p:20,m:"TE"}], teamPass:49.99 },
    "eagles10u": { id:"eagles10u", name:"Lakeland Lumberjacks", abbr:"LL", c1:"#c08a00", c2:"#141414", squad:"10U", league:"Mid-Florida Youth League", city:"Lakeland, FL", record:"4–2",
      sponsors:[{n:"Papa's Pizza Co.",m:"PP",c1:"#c2410c",c2:"#7c2d12"}],
      roster:[{num:8,name:"Jace Riddle",pos:"QB"},{num:12,name:"Kai Thompson",pos:"WR"},{num:33,name:"Leo Baptiste",pos:"RB"},{num:52,name:"Owen Pratt",pos:"LB"}],
      merch:[{n:"Lumberjacks Hoodie",p:38,m:"HD"}], teamPass:44.99 },
    "rams10u": { id:"rams10u", name:"Auburndale Rams", abbr:"AR", c1:"#dc2626", c2:"#5f1111", squad:"10U", league:"Mid-Florida Youth League", city:"Auburndale, FL", record:"3–4",
      sponsors:[], roster:[{num:9,name:"Eli Turner",pos:"WR"}], merch:[], teamPass:44.99 }
  },

  /* opponents without a GFN account get an auto gray badge */
  oppTeam(name){
    const abbr = name.split(' ').filter(w=>/^[A-Z]/.test(w)).map(w=>w[0]).slice(0,2).join('') || name.slice(0,2).toUpperCase();
    const L=GFX.logoFor(name);
    return L ? { name, abbr, c1:L.c1, c2:L.c2, logoFile:L.file } : { name, abbr, c1:"#4b5563", c2:"#1f2937" };
  },
  matchupFor(g){ const [home,away]=this.sides(g); return GFX.matchup(home,away,g.customImg?null:undefined); },

  /* ---- the other team isn't on GameFilmNow yet ("guest team") ----
     A game against a team with no account still gives that team a simple page of its own: its name, its auto badge
     and every game it played here, so its families can find and buy the game. The page's address is the team's name
     and division ("bartow-yellow-jackets-12u"). When GameFilmNow sets that team up for real (same name, same division),
     link() finds it by that name, hands it the games, and the same address opens the real team page. */
  guests: {},
  key(s){ return String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''); },
  label(t){ return t?[t.name,t.squad].filter(Boolean).join(' '):''; },
  /* "Bartow Yellow Jackets 12U" → the club and its division (the same rule as assets/filmflow.js) */
  oppParts(opp, squad){
    opp=String(opp||'').trim(); squad=String(squad||'').trim(); const m=opp.match(/^(.*\S)\s+(\d{1,2}U|JV|Varsity)(\s+\S.*)?$/i);
    if(squad && opp.toLowerCase().endsWith(' '+squad.toLowerCase())) return { name:opp.slice(0,-squad.length).trim(), squad };
    return m ? { name:m[1], squad:(m[2]+(m[3]||'')).trim() } : { name:opp, squad:squad.split(' ')[0] };
  },
  byLabel(k){ return Object.values(this.teams).find(t=>this.key(this.label(t))===k)||null; },
  /* whatever a team page was opened with → the team with an account, or the guest */
  team(id){ return this.teams[id] || this.byLabel(id) || this.guests[id] || null; },
  link(){
    const G={}, blank=(k,o)=>G[k]=G[k]||Object.assign(this.oppTeam(o.name),{ id:k, squad:o.squad, guest:true, city:'', league:'', record:'', sponsors:[], merch:[], roster:[], games:[], film:[] });
    Object.values(this.games).forEach(g=>{
      if(g.awayId && !g.linked) return;                                // named in the sample data
      const home=this.teams[g.home], o=this.oppParts(g.awayName, home&&home.squad), k=this.key(o.name+' '+o.squad), real=this.byLabel(k);
      if(real && real.id!==g.home){ g.awayId=real.id; g.linked=true; delete g.guest; return; }   // they have an account now: the game is theirs too
      g.awayId=null; delete g.linked; g.guest=k; blank(k,o).games.push(g.id); });
    /* live: real games against a team with no account come from the film desk (api/film → guests) */
    (this._guestFilm||[]).forEach(q=>{ const k=String(q.id||'').replace(/[^\w-]/g,''), s=(v,n)=>String(v||'').replace(/[<>"&`\\]/g,'').slice(0,n||60); if(!k||this.byLabel(k)||this.teams[k]) return;
      blank(k,{ name:s(q.name), squad:s(q.squad,24) }).film=(Array.isArray(q.games)?q.games:[]).slice(0,60).map(x=>({ id:String(x.id||'').replace(/[^\w-]/g,''), name:s(x.name,90), date:/^\d{4}-\d\d-\d\d$/.test(x.date||'')?x.date:'', posted:!!x.posted })).filter(x=>x.id&&x.date); });
    this.guests=G;
  },
  joinLink(t){ return 'onboard.html?team='+encodeURIComponent(t.name)+(t.squad?'&squad='+encodeURIComponent(t.squad):''); },
  /* one short card on a guest's page and on its game pages. Into the same new-team questions everyone answers */
  joinCard(t, own){ const E=this.esc;
    return own ? `<div class="join-card"><span><b>Is this your team?</b>Get your own GameFilmNow package: your own team page, your games cut play by play, and film your players can study.</span><a class="btn btn-primary" href="${E(this.joinLink(t))}">Get our team set up</a></div>`
      : `<div class="join-card slim"><span><b>Is ${E(t.name)} your team?</b>Get your own GameFilmNow package.</span><a class="btn btn-ghost" href="${E(this.joinLink(t))}">Get our team set up</a></div>`; },

  /* ---- every game on a guest team's page, in one go. The price lives here and nowhere else.
     A family never pays more than buying the games one by one: fewer games than that and they pay what the games cost.
     Paying marks each game's recording as theirs with the same key a single recording gets (rec_<game>). ---- */
  guestAllGames:40,
  guestAll(t){ const gs=((t&&t.games)||[]).map(k=>this.games[k]).filter(g=>g&&g.status==='recording'&&g.recording>0), need=gs.filter(g=>!this.covers(g).rec),
      sum=Math.round(need.reduce((s,g)=>s+g.recording,0)*100)/100, price=Math.min(this.guestAllGames,sum);
    return { games:gs, need, sum, price, save:Math.round((sum-price)*100)/100, show:need.length>=2 }; },
  buyGuestAll(t, done){ const a=this.guestAll(t), n=a.need.length; if(!a.show) return;
    this.openCheckout(`Every ${this.esc(t.name)} game on this page`, `${n} games · yours to keep`, a.price, 'guestall_'+t.id+'_'+a.need.map(g=>g.id).join('-'), ()=>{
      a.need.forEach(g=>this.buy('rec_'+g.id));
      const back=this.modal(), body=back.querySelector('.modal-body'); if(!body){ if(done) done(); return; }
      body.innerHTML=`<div style="text-align:center;padding:1rem 0"><div class="success-check">✓</div><h3>You're in!</h3>
        <p style="color:var(--muted);font-size:.92rem;margin:.5rem 0 1.2rem">All ${n} games are open now, and they stay in <b>My Games</b>.</p>
        <button class="btn btn-primary btn-block" id="gfnDone">OK</button></div>`;
      back.querySelector('#gfnDone').onclick=()=>{ back.classList.remove('open'); if(done) done(); };
    }, {noSuccess:true}); },

  /* ---- who a game's sales go to. Same rule as the film desk (assets/filmflow.js → payee):
     only one team has an account → that team. Both do → they split it evenly. Staff can set any game by hand.
     A team with no account is never paid. Only staff and the two teams' coaches ever see it (paySee). ---- */
  payOver(){ try{ return JSON.parse(localStorage.getItem('gfn_pay'))||{}; }catch(e){ return {}; } },
  payee(g){
    const [h,a]=this.sides(g), real=!!g.awayId, league=h.league||'', H=this.label(h), A=this.label(a), demo=window.GFNDemo&&GFNDemo.on();
    let to=(demo&&this.payOver()[g.id])||g.pay||'', why='set';
    if(!['home','away','both','league'].includes(to) || !real&&(to==='away'||to==='both') || to==='league'&&!league) to='';
    if(!to){ if(!real){ to='home'; why='guest'; } else if(a.since && a.since>Date.parse(g.date+'T23:59:59')+864e5){ to='home'; why='later'; } else { to='both'; why='both'; } }
    return { to, why, home:H, away:A, homeName:h.name, awayName:a.name, league, guest:!real, set:why==='set', names:to==='home'?[H]:to==='away'?[A]:to==='both'?[H,A]:[league] };
  },
  /* how much of a game's sales each team gets: { teamId: share }. The league's share isn't any team's */
  payShare(g){ const p=this.payee(g); return p.to==='home'?{[g.home]:1}:p.to==='away'?{[g.awayId]:1}:p.to==='both'?{[g.home]:.5,[g.awayId]:.5}:{}; },
  paySee(g){
    const u=this.user(), A=GFNAcct.access(u), co=(u&&u.coachOf)||[], demo=window.GFNDemo&&GFNDemo.on(); let st=null;
    try{ st=(window.GFNStaff&&GFNStaff.user())||(JSON.parse(localStorage.getItem('gfn_staff')||'null')||{}).user||null; }catch(e){}
    return A.admin||(!demo&&st&&st.role!=='uploader') ? 'staff' : (A.coach||A.league)&&(co.includes(g.home)||!!g.awayId&&co.includes(g.awayId)) ? 'team' : '';
  },
  /* "Sales from this game go to …", for the people paySee lets in. Needs assets/filmflow.js for the words */
  payNote(g, cls){
    const who=this.paySee(g); if(!who||!window.GFNFlow) return ''; const p=this.payee(g), E=this.esc, demo=window.GFNDemo&&GFNDemo.on();
    return `<div class="pay-note ${cls||''}" data-pay="${E(g.id)}"><span><b>${E(GFNFlow.payLine(p))}</b> ${E(GFNFlow.payWhy(p))}<small>Only GameFilmNow staff and these teams' coaches see this.</small></span>${who==='staff'&&demo?'<button type="button" class="btn btn-ghost" data-paychange>Change</button>':''}</div>`;
  },
  /* demo: staff set a sample game's payee here (kept in this browser). Real games are set on the game's page in Film */
  payChange(g, done){
    const p=this.payee(g), cur=p.set?p.to:'', E=this.esc, back=this.modal(), not=/s$/i.test(p.awayName)?'aren\'t':'isn\'t';
    const row=(v,name,sub,off)=>`<label class="pay-opt${off?' off':''}"><input type="radio" name="payTo" value="${v}" ${cur===v?'checked':''} ${off?'disabled':''}><span><b>${E(name)}</b><small>${E(sub)}</small></span></label>`;
    back.innerHTML=`<div class="modal"><div class="modal-head"><div><h3>Who gets the sales from this game?</h3></div><button class="modal-x" aria-label="Close" onclick="document.getElementById('gfnModal').classList.remove('open')">✕</button></div>
      <form class="modal-body" id="payForm">${row('','The usual rule',p.guest?'Only one team has an account, so that team gets it':'Both teams have an account, so they split it evenly')}${row('home',p.home,'The home team')}
        ${row('away',p.away,p.guest?`${p.awayName} ${not} on GameFilmNow yet, so they can't be paid`:'The away team',p.guest)}${row('both','Both teams',p.guest?'Only when both teams are on GameFilmNow':'Split evenly',p.guest)}${row('league','The league',p.league||'This team isn\'t in a league',!p.league)}
        <button class="btn btn-primary btn-block btn-lg" style="margin-top:1rem">Save</button><p class="stripe-note">Demo: saved in this browser only.</p></form></div>`;
    back.classList.add('open');
    back.querySelector('#payForm').onsubmit=e=>{ e.preventDefault(); const o=this.payOver(), v=(back.querySelector('[name=payTo]:checked')||{}).value||''; if(v) o[g.id]=v; else delete o[g.id]; delete g.pay;
      try{ localStorage.setItem('gfn_pay',JSON.stringify(o)); }catch(x){} back.classList.remove('open'); if(done) done(); };
  },

  // status: upcoming | live | processing (game over, recording being edited) | recording (on sale)
  games: {
    "g1": { id:"g1", home:"eagles12u", awayName:"Winter Haven Storm 12U", awayId:"storm12u", event:"Fall Season 2026",
            date:"2026-07-17", time:"7:00 PM", status:"upcoming", stream:9.99, recording:7.99, bundle:14.99,
            streamStart:"2026-07-17T19:00", streamEnd:"2026-07-17T21:30", venue:"Bryant Stadium Field 2" },
    "g2": { id:"g2", home:"eagles12u", awayName:"Auburndale Rams 12U", awayId:null, event:"Fall Season 2026",
            date:"2026-07-04", time:"6:00 PM", status:"recording", stream:null, recording:7.99, bundle:null,
            score:"W 21–14", venue:"Bryant Stadium Field 1" },
    "g3": { id:"g3", home:"eagles12u", awayName:"Plant City Raiders 12U", awayId:null, event:"Winter Haven Classic — Round 2",
            date:"2026-06-28", time:"1:00 PM", status:"recording", stream:null, recording:7.99, bundle:null,
            score:"W 28–7", venue:"Chain O' Lakes Complex" },
    "g4": { id:"g4", home:"storm12u", awayName:"Bartow Bulldogs 12U", awayId:null, event:"Fall Season 2026",
            date:"2026-07-18", time:"11:00 AM", status:"upcoming", stream:9.99, recording:7.99, bundle:14.99,
            streamStart:"2026-07-18T11:00", streamEnd:"2026-07-18T13:30", venue:"Denison Stadium" },
    "g5": { id:"g5", home:"eagles12u", awayName:"Mulberry Panthers 12U", awayId:null, event:"Fall Season 2026",
            date:"2026-07-05", time:"9:00 AM", status:"processing", stream:null, recording:7.99, bundle:null,
            score:"W 14–6", venue:"Bryant Stadium Field 2" },
    "g6": { id:"g6", home:"rams10u", awayName:"Lake Wales Hornets 10U", awayId:null, event:"Fall Season 2026",
            date:"2026-07-19", time:"2:00 PM", status:"upcoming", stream:9.99, recording:7.99, bundle:14.99,
            streamStart:"2026-07-19T14:00", streamEnd:"2026-07-19T16:30", venue:"Auburndale City Park" },
    "g7": { id:"g7", home:"eagles12u", awayName:"Kathleen Chiefs 12U", awayId:null, event:"Winter Haven Classic — Round 1",
            date:"2026-06-27", time:"9:00 AM", status:"recording", stream:null, recording:7.99, bundle:null,
            score:"W 20–13", venue:"Chain O' Lakes Complex" },
    "g9": { id:"g9", home:"eagles10u", awayName:"Auburndale Rams 10U", awayId:"rams10u", event:"Fall Season 2026",
            date:"2026-07-11", time:"10:00 AM", status:"recording", stream:null, recording:7.99, bundle:null,
            score:"W 18–12", venue:"Bryant Stadium Field 2" },
    /* the other team has no GameFilmNow account: it gets a guest page (team.html?id=bartow-yellow-jackets-12u) and the sales go to the Lumberjacks */
    "g11": { id:"g11", home:"eagles12u", awayName:"Bartow Yellow Jackets 12U", awayId:null, event:"Fall Season 2026",
            date:"2026-07-11", time:"6:00 PM", status:"recording", stream:null, recording:7.99, bundle:null,
            score:"W 27–12", venue:"Bryant Stadium Field 1" },
    /* a real one: youtu.be/lb3QPwp4FGA. Date is when the video went up */
    "g10": { id:"g10", home:"eagles12u", awayName:"TB Cardinals 12U", awayId:"cardinals12u", event:"MFYC Rivals Clash",
            date:"2025-08-25", time:"", status:"processing", stream:null, recording:7.99, bundle:null, venue:"" },
    /* tonight's game. Demo: it's live now (the clips play as the feed). Live site: live once staff press Go Live. */
    "g8": { id:"g8", home:"eagles12u", awayName:"Winter Haven Storm 12U", awayId:"storm12u", event:"Fall Season 2026 — Rivalry Night",
            date:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10), time:"7:00 PM", status:"upcoming", demoLive:true,
            stream:9.99, recording:7.99, bundle:14.99, venue:"Bryant Stadium Field 1",
            streamStart:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10)+"T19:00", streamEnd:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10)+"T21:30" }
  },

  tournament: {
    id:"whc2026", name:"Winter Haven Classic 2026", dates:"Jun 27–29, 2026", ends:"2026-06-29", venue:"Chain O' Lakes Complex",
    rounds:[ {label:"Round 1 · Sat Jun 27", games:["g7"]}, {label:"Round 2 · Sun Jun 28", games:["g3"]}, {label:"Championship · Mon Jun 29", games:[]} ],
    passes:[ {team:"eagles12u", price:19.99}, {team:"storm12u", price:19.99} ]
  },

  /* ---- purchases (demo persistence) ---- */
  /* purchases belong to the ONE account (assets/account.js) — same on every site */
  owned(key){ return GFNAcct.owned(key); },
  buy(key){ GFNAcct.buy(key); },
  ownedList(){ return GFNAcct.ownedList(); },

  /* ---- accounts (demo: kept in this browser · Phase 1 = real logins) ----
     Browsing is free and open. An account is only asked for at the moment
     someone buys — so purchases are saved, receipts and watch links go to the
     right person, and passes they already own are recognised. */
  user(){ return GFNAcct.user(); },
  initials(u){ return (u&&u.name||'?').trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase(); },
  signOut(){ GFNAcct.signOut(); location.href='index.html'; },
  esc(v){ return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },

  /* what this person already has for a game, and why */
  covers(g){
    const T=this.tournament, inT=T.rounds.some(r=>r.games.includes(g.id));
    if(window.GFNDemo && GFNDemo.unlocked()) return { via:'Demo unlock', stream:true, rec:true };
    if(GFNAcct.access().scoutPaid) return { via:'Scout Access', stream:false, rec:true }; // scouts paid once: every game's film
    const via = this.owned('pass_'+g.home) ? 'Team Pass'
              : (inT && this.owned('tpass_'+T.id+'_'+g.home)) ? 'Tournament Pass' : null;
    return { via,
      stream: !!via || this.owned('stream_'+g.id) || this.owned('bundle_'+g.id),
      rec:    !!via || this.owned('rec_'+g.id)    || this.owned('bundle_'+g.id) };
  },

  modal(){
    let back=document.getElementById('gfnModal');
    if(!back){ back=document.createElement('div'); back.id='gfnModal'; back.className='modal-back';
      back.addEventListener('click',e=>{ if(e.target===back) back.classList.remove('open'); });
      document.body.appendChild(back); }
    return back;
  },

  openAuth(reason, then, mode, what){ // what = {t, s, p}: the thing being bought, kept in view while they sign up
    /* a few pages (watch, film, crew, onboard…) don't load the form checker themselves: get it, then open */
    if(!window.GFNForm){ if(this._formsAsked) return; this._formsAsked=true; const sc=document.createElement('script'); sc.src='assets/forms.js';
      sc.onload=()=>{ this._formsAsked=false; if(window.GFNForm) this.openAuth(reason,then,mode,what); }; sc.onerror=()=>{ this._formsAsked=false; location.href='account.html?signin=1'; }; document.head.appendChild(sc); return; }
    mode = mode || 'signup';
    const back=this.modal(), E=this.esc;
    back.innerHTML=`<div class="modal auth-modal">
      <div class="modal-head"><div><h3>${mode==='signup'?'Create your free account':'Welcome back'}</h3><small>${E(reason||'Sign in to keep every game you buy in one place.')}</small></div>
        <button class="modal-x" aria-label="Close" onclick="document.getElementById('gfnModal').classList.remove('open')">✕</button></div>
      <div class="auth-tabs"><button class="${mode==='signup'?'on':''}" data-m="signup">Create account</button><button class="${mode==='signin'?'on':''}" data-m="signin">Sign in</button></div>
      <form class="modal-body" id="authForm" novalidate>
        ${what?`<div class="auth-what"><span><b>${what.t}</b><small>${what.s}</small></span><b>$${what.p.toFixed(2)}</b></div>`:''}
        ${mode==='signup'?`<div class="field"><label for="auName">Full name</label><input id="auName" autocomplete="name" required data-msg="Your name — it goes on your receipts"></div>`:''}
        <div class="field"><label for="auEmail">Email</label><input id="auEmail" type="email" autocomplete="email" required></div>
        ${mode==='signup'?`<div class="field"><label for="auPhone">Mobile</label><input id="auPhone" type="tel" autocomplete="tel" required data-msg="Mobile — we text your watch links here"><div class="hint">We text your watch links and game-day reminders. Never shared.</div></div>`:''}
        <div class="field"><label for="auPass">Password</label><input id="auPass" type="password" autocomplete="${mode==='signup'?'new-password':'current-password'}" required ${mode==='signup'?'minlength="8" data-msg="Password — at least 8 characters"':'data-msg="Your password"'}>${mode==='signin'?'<div class="hint"><a href="#" id="auForgot" style="color:var(--yellow);font-weight:700">Forgot password?</a></div>':''}</div>
        <div class="auth-err" id="auErr" role="alert" style="display:none;background:rgba(255,77,77,.1);border:1px solid var(--red,#ff4d4d);border-radius:10px;padding:.65rem .8rem;font-size:.88rem;margin-bottom:.8rem"></div>
        ${mode==='signup'?`<div class="field check"><label><input type="checkbox" id="auAdult" required data-msg="Accounts are for adults — players join through a parent"> I'm 18 or older. Players under 18 get film-room access through a parent's Player Pass.</label></div>`:''}
        <button class="btn btn-primary btn-block btn-lg" type="submit">${mode==='signup'?'Create Account &amp; Continue':'Sign In &amp; Continue'} →</button>
        <div class="demo-logins"><span>Demo: sign in as</span>
          <button type="button" data-demo="fan">🎟️ Fan</button><button type="button" data-demo="player">🏈 Player family</button><button type="button" data-demo="coach">📋 Coach</button><button type="button" data-demo="scout">🔭 Scout</button><button type="button" data-demo="admin">🛠️ Admin</button></div>
        <p class="stripe-note">🔒 One account for the store and the Film Room.</p>
        <div class="live-only" style="margin-top:.9rem;padding-top:.9rem;border-top:1px solid var(--line,#2a2d38);text-align:center"><small style="display:block;color:var(--muted,#9aa0ad);margin-bottom:.45rem">Just looking? No account needed.</small><a class="btn btn-ghost btn-block" href="demo.html">🎬 Just take the demo</a></div>
      </form></div>`;
    back.classList.add('open');
    back.querySelectorAll('.auth-tabs button').forEach(b=>b.onclick=()=>this.openAuth(reason,then,b.dataset.m,what));
    const form=back.querySelector('#authForm');
    const done=()=>{ this.refreshHeader(); if(then) then(); else { back.classList.remove('open'); location.reload(); } };
    back.querySelectorAll('[data-demo]').forEach(b=>b.onclick=()=>{ GFNAcct.signInDemo(b.dataset.demo); done(); });
    GFNForm.live(form);
    const err=form.querySelector('#auErr'), btn=form.querySelector('[type=submit]'), btnTxt=btn.innerHTML;
    const showErr=h=>{ err.innerHTML=h; err.style.display=h?'':'none'; };
    const fg=form.querySelector('#auForgot');
    if(fg) fg.onclick=ev=>{ ev.preventDefault(); back.classList.remove('open');
      if(window.GFNHelp&&GFNHelp.human) GFNHelp.human('I forgot my password and need to sign in.', form.querySelector('#auEmail').value.trim());
      else location.href='help.html?new=1'; };
    /* the real account (live site) — falls back to this browser if the database isn't connected yet */
    const server=(email,pw,replace)=>{
      btn.disabled=true; btn.innerHTML='One moment…'; showErr('');
      const p = mode==='signup'
        ? GFNAcct.server.signUp({ name:form.querySelector('#auName').value.trim(), email, phone:form.querySelector('#auPhone').value.trim(), password:pw, adult:form.querySelector('#auAdult').checked })
        : GFNAcct.server.signIn(email, pw, replace);
      return p.then(r=>{
        btn.disabled=false; btn.innerHTML=btnTxt;
        if(r.user) return 'ok';
        if(r.notReady) return 'local';
        if(r.exists){ this.openAuth(reason,then,'signin',what); const m=document.getElementById('gfnModal'); m.querySelector('#auEmail').value=email; m.querySelector('#auErr').style.display=''; m.querySelector('#auErr').textContent=r.error; m.querySelector('#auPass').focus(); return 'shown'; }
        if(r.full){ // device limit: pick one to sign out
          const ago=t=>{ const m=Math.round((Date.now()-t)/6e4); return m<2?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago'; };
          showErr(`<b>${E(r.error)}</b><div style="margin-top:.6rem;display:grid;gap:.4rem">${r.devices.map(d=>`<button type="button" class="auth-dev" data-rep="${E(d.id)}"><span>${d.icon||'💻'}</span><span><b>${E(d.name)}</b><small>Last used ${ago(d.at)} · tap to sign it out &amp; use this one</small></span></button>`).join('')}</div>`);
          err.querySelectorAll('[data-rep]').forEach(b=>b.onclick=()=>server(email,pw,b.dataset.rep).then(x=>{ if(x==='ok') done(); }));
          return 'shown';
        }
        showErr(E(r.error||'Something went wrong — try again.')); if(r.moved&&fg) fg.textContent='Forgot password? Tap here — we\'ll help';
        return 'shown';
      });
    };
    form.onsubmit=e=>{
      e.preventDefault();
      const pw=form.querySelector('#auPass');
      if(!GFNForm.check(form, form.querySelector('[type=submit]'))) return;
      if(mode==='signup' && pw.value.length<8){ pw.dataset.msg='Password needs at least 8 characters'; pw.value=''; GFNForm.check(form); return; }
      const email=form.querySelector('#auEmail').value.trim().toLowerCase();
      if(window.GFNDemo && GFNDemo.isDemoLogin(email, pw.value)){ // the demo login (README) → sandbox, as Coach Mike
        GFNDemo.enter('coach', 'demo.html#start'); return;
      }
      if(localStorage.getItem('gfn_demo_on')!=='1' && GFNAcct.server){
        server(email, pw.value).then(x=>{ if(x==='ok'){ fresh(); done(); } else if(x==='local') local(); });
        return;
      }
      local();
    };
    /* brand-new account and not in the middle of buying something → the next screen asks what they came for */
    const fresh=()=>{ if(mode==='signup' && !what) try{ sessionStorage.setItem('gfn_welcome','1'); }catch(e){} };
    const local=()=>{ // demo mode (or no database yet): the account lives in this browser
      const pw=form.querySelector('#auPass'), email=form.querySelector('#auEmail').value.trim().toLowerCase();
      let u;
      if(mode==='signup'){
        u={ name:form.querySelector('#auName').value.trim(), email, phone:form.querySelector('#auPhone').value.trim(), role:'fan', since:new Date().toISOString() };
      } else {
        u=GFNAcct.lookup(email) || { name:email.split('@')[0].replace(/[._-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase()), email, phone:'', role:'fan' };
      }
      GFNAcct.signIn(u);
      fresh(); done();
    };
    setTimeout(()=>{ const f=form.querySelector('input'); if(f) f.focus(); },50);
  },

  refreshHeader(){
    const h=document.getElementById('hdr'); if(h) h.innerHTML=this.header(this._active||'');
  },

  statusTag(g){
    const map={ live:['st-live','● LIVE'], upcoming:['st-up','Upcoming'], processing:['st-proc','Editing — recording in ~72h'], recording:['st-rec','Recording available'] };
    const m=map[g.status]; return `<span class="status-tag ${m[0]}">${m[1]}</span>`;
  },

  /* both teams of a game, home first */
  sides(g){ return [this.teams[g.home], g.awayId?this.teams[g.awayId]:this.guests[g.guest]||this.oppTeam(g.awayName)]; },
  /* "Auburndale Rams 10U vs Lake Wales Hornets": wraps between the teams, never inside a name */
  vsTitle(g){ const [a]=this.sides(g), E=this.esc, away=String(g.awayName).replace(new RegExp('\\s+'+a.squad+'$'),'');
    return `<span class="vs-n">${E(a.name)}</span> <span class="vs-n"><i>vs</i> ${E(away)}</span> <em>${E(a.squad)}</em>`; },
  when(g, long){ const d=new Date(g.date+'T12:00:00'), old=Math.abs(Date.now()-d)>200*864e5;
    return d.toLocaleDateString('en-US',old?{month:long?'long':'short',day:'numeric',year:'numeric'}:{weekday:long?'long':'short',month:long?'long':'short',day:'numeric'}); },
  /* what's on now, then the next game up, then finished games newest first */
  order(a,b){ const r=g=>g.status==='live'?0:g.status==='upcoming'?1:2; return r(a)-r(b) || (r(a)===1?a.date.localeCompare(b.date):b.date.localeCompare(a.date)); },
  /* the phone's own share sheet; on a computer it copies the link */
  share(btn, title, path){
    const url=location.origin+location.pathname.replace(/[^/]*$/,'')+path;
    if(navigator.share && matchMedia('(pointer:coarse)').matches) return navigator.share({title, url}).catch(()=>{});
    const was=btn.textContent, say=t=>{ btn.textContent=t; setTimeout(()=>{ btn.textContent=was; },2200); };
    (navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(()=>say('Link copied'), ()=>prompt('Copy this link:', url));
  },
  score(g){ return g.score?String(g.score).replace(/^[WLT]\s*/,''):''; },
  gameCard(g, reason){
    const [t,o]=this.sides(g), E=this.esc, own=this.covers(g), mine=g.status==='recording'?own.rec:own.stream;
    const badge={live:'live',upcoming:'upcoming',processing:'processing',recording:'recording'}[g.status];
    const badgeTxt={live:'● Live now',upcoming:'Coming up',processing:'Being edited',recording:'Ready to watch'}[g.status];
    const price=mine?'Yours':g.status==='recording'?`$${g.recording}`:g.stream?`$${g.stream}`:'';
    const go=mine||g.status==='recording'||g.status==='live'?'Watch':'View';
    return `<a class="game-card" href="game.html?id=${g.id}" aria-label="${E(`${t.name} ${t.squad} vs ${g.awayName}, ${badgeTxt}`)}">
      <div class="gc-media">${GFNArt.match(t,o)}<span class="gc-badge ${badge}">${badgeTxt}</span><b class="gc-lvl">${E(t.squad)}</b>
        <span class="gc-mid">${g.score?`<small>Final</small>${E(this.score(g))}`:'vs'}</span>
        <div class="gc-teams">${GFNArt.side(t,GFX.logo(t))}${GFNArt.side(o,GFX.logo(o),1)}</div></div>
      <div class="gc-body">${reason?`<span class="gc-reason">Because you follow ${reason}</span>`:''}
        <span class="gc-when"><b>${this.when(g)}${g.time?`, ${E(g.time)}`:''}</b><small>${E(g.event)}</small></span>
        <span class="gc-price">${price}</span><span class="btn btn-primary">${go}</span>
      </div></a>`;
  },
  /* a team: logo, name, and its art behind. A team with no account yet says so */
  teamCard(t){ const n=GFNArt.name(t), E=this.esc, k=t.guest?t.games.length+t.film.length:Object.values(this.games).filter(g=>g.home===t.id||g.awayId===t.id).length, games=k?`${k} game${k===1?'':'s'}`:'';
    return `<a class="team-card${t.guest?' guest':''}" href="team.html?id=${E(t.id)}">${GFNArt.layer(t,'card')}<span class="tc-logo">${GFX.logo(t)}</span>
      <span class="tc-name">${n.town?`<small>${E(n.town)}</small>`:''}<b>${E(n.nick)} <em>${E(t.squad)}</em></b>${t.guest?`<small><i class="tc-guest">Not on GameFilmNow yet</i>${games?` <span style="white-space:nowrap">${games}</span>`:''}</small>`:`<small>${games||E(t.city||t.league||'')}</small>`}</span></a>`; },

  /* ---- checkout modal ---- */
  /* live, until online payment is switched on: the spots this person saved (kept in this browser; the request itself is in Staff Desk) */
  waitlist(){ const u=this.user(); let l=[]; try{ l=JSON.parse(localStorage.getItem('gfn_waitlist'))||[]; }catch(e){} return u?l.filter(w=>w.email===u.email&&!this.owned(w.key)):[]; },
  waitNext(u,title){ return `<ol class="ap-next" style="margin-top:1rem"><li>We have your name down for <b>${title}</b>.</li><li>We email <b>${this.esc(u.email)}</b> your secure link to pay. A person sends it, so give us a day.</li><li>Once you've paid, it's in <b>My Games</b> on any device you sign in on.</li></ol>`; },
  openCheckout(title, sub, price, key, onDone, opts){
    opts=opts||{};
    if(!this.user()) return this.openAuth('One quick step, then you pay and watch. Your games stay saved on your account.', ()=>this.openCheckout(title,sub,price,key,onDone,opts), 'signup', {t:title, s:sub, p:price});
    const back=this.modal();
    if(this.owned(key)){
      back.innerHTML=`<div class="modal"><div class="modal-body" style="text-align:center;padding:2rem 1.4rem">
        <div class="success-check">✓</div><h3>You already have this</h3>
        <p style="color:var(--muted);font-size:.92rem;margin:.5rem 0 1.2rem">${this.esc(title)} is already on your account — no need to buy it twice.</p>
        <a class="btn btn-primary btn-block" href="account.html">Go to My Games</a></div></div>`;
      back.classList.add('open'); return;
    }
    const u=this.user(), demo=window.GFNDemo && GFNDemo.on(), saved=!demo&&this.waitlist().some(w=>w.key===key);
    back.innerHTML=`<div class="modal">
      <div class="modal-head"><div><h3>${title}</h3><small>${sub}</small></div><button class="modal-x" onclick="document.getElementById('gfnModal').classList.remove('open')">✕</button></div>
      <div class="modal-body">
        <div class="summary-line"><span>${title}</span><span>$${price.toFixed(2)}</span></div>
        <div class="summary-line total"><span>Total</span><span>$${price.toFixed(2)}</span></div>
        <div class="signed-as">Signed in as <b>${this.esc(u.name)}</b> · receipt to ${this.esc(u.email)} <button type="button" onclick="GFN.signOut()">Not you?</button></div>
        ${demo?`<div class="field" style="margin-top:1rem"><label>Card number</label><input value="4242 4242 4242 4242" inputmode="numeric"></div>
        <div class="field-row"><div class="field"><label>Expiry</label><input value="12 / 29"></div><div class="field"><label>CVC</label><input value="123"></div></div>
        <p class="stripe-note" style="margin:-.3rem 0 .8rem;color:#ffd200">🎬 Demo: card already filled in — just tap Pay. Nothing is charged.</p>
        <button class="btn btn-primary btn-block btn-lg" id="gfnPay">Pay $${price.toFixed(2)}${opts.now?' and watch now':''}</button>
        <p class="stripe-note">🔒 Demo checkout — a sandbox, nothing is charged.</p>`
        :(saved?`<p style="margin:1rem 0 .6rem;font-size:.95rem"><b>✓ Your spot is saved.</b> Nothing was charged.</p>${this.waitNext(u,title)}
        <a class="btn btn-primary btn-block" href="account.html">See it in My Games</a>
        <p class="stripe-note">Changed your mind, or a question? <a href="help.html?new=1" style="color:var(--yellow)">Message us</a>.</p>`
        :`<p style="margin:1rem 0 .8rem;font-size:.92rem;color:var(--muted)">Paying online isn't switched on yet. Save your spot and we'll email <b>${this.esc(u.email)}</b> your secure pay-and-watch link as soon as it is. <b style="color:var(--ink)">Nothing is charged today.</b></p>
        <button class="btn btn-primary btn-block btn-lg" id="gfnWait">Save my spot — email me the link</button>
        <p class="stripe-note">🔒 Payments will be handled by Stripe. We never see or store your card.</p>`)}
      </div></div>`;
    back.classList.add('open');
    const wait=back.querySelector('#gfnWait');
    if(!demo&&!wait) return;
    if(wait){ wait.onclick=()=>{ wait.disabled=true; wait.textContent='Saving…';
      const done=ok=>{ if(ok){ const l=this.waitlist().filter(w=>w.key!==key); l.push({key, title:String(title).replace(/<[^>]*>/g,''), price, email:u.email, at:Date.now()}); try{ localStorage.setItem('gfn_waitlist', JSON.stringify(l.slice(-30))); }catch(e){} }
        back.querySelector('.modal-body').innerHTML=ok?`<div style="text-align:center;padding:.6rem 0 0"><div class="success-check">✓</div><h3>Your spot is saved</h3>
          <p style="color:var(--muted);font-size:.92rem;margin:.4rem 0 0">Nothing was charged.</p></div>${this.waitNext(u,title)}
          <a class="btn btn-primary btn-block" href="account.html">See it in My Games</a>
          <button class="btn btn-ghost btn-block" style="margin-top:.5rem" onclick="document.getElementById('gfnModal').classList.remove('open')">Keep looking</button>`
        :`<div style="text-align:center;padding:1rem 0"><div class="success-check">!</div><h3>That didn't save</h3>
          <p style="color:var(--muted);font-size:.92rem;margin:.5rem 0 1.2rem">Check your connection and try once more. Still stuck? <a href="help.html?new=1" style="color:var(--yellow)">Message us</a> and we'll save it for you.</p>
          <button class="btn btn-primary btn-block" id="gfnAgain">Try again</button></div>`;
        const ag=back.querySelector('#gfnAgain'); if(ag) ag.onclick=()=>this.openCheckout(title,sub,price,key,onDone,opts); };
      (window.GFNApi?GFNApi.call('/leads',{body:{name:u.name,email:u.email,phone:u.phone||'',source:'checkout-waitlist',note:String(title).replace(/<[^>]*>/g,'')+' · $'+price.toFixed(2)+' · '+key,page:location.href}}):Promise.reject()).then(()=>done(true),()=>done(false)); };
      return; }
    back.querySelector('#gfnPay').onclick=()=>{
      GFN.buy(key);
      if(opts.noSuccess){ if(onDone) onDone(); return; }
      back.querySelector('.modal-body').innerHTML=`<div style="text-align:center;padding:1rem 0">
        <div class="success-check">✓</div><h3>You're in!</h3>
        <p style="color:var(--muted);font-size:.92rem;margin:.5rem 0 1.2rem">${opts.done||'It\'s open on this page now, and it stays in <b>My Games</b>.'}</p>
        <button class="btn btn-primary btn-block" id="gfnDone">${opts.now?'Start watching ▶':'OK'}</button></div>`;
      back.querySelector('#gfnDone').onclick=()=>{ back.classList.remove('open'); if(onDone) onDone(); };
    };
  },

  /* ---- combobox: search-as-you-type with division filter + create ----
     attach to any input. getOptions() → [{id,label,sub,division,logoTeam}] */
  combo(input, getOptions, {divisions=['ALL','12U','10U','8U'], allowCreate=true, onPick=null, onCreate=null}={}){
    const wrap=document.createElement('div'); wrap.className='combo';
    input.parentNode.insertBefore(wrap,input); wrap.appendChild(input);
    const list=document.createElement('div'); list.className='combo-list'; list.style.display='none'; wrap.appendChild(list);
    let div='ALL';
    const render=()=>{
      const q=input.value.trim().toLowerCase();
      let opts=getOptions().filter(o=>div==='ALL'||o.division===div);
      if(q) opts=opts.filter(o=>(o.label+' '+(o.sub||'')).toLowerCase().includes(q));
      list.innerHTML =
        `<div class="combo-filters">${divisions.map(d=>`<button type="button" data-d="${d}" class="${d===div?'on':''}">${d==='ALL'?'All divisions':d}</button>`).join('')}</div>`
        + (opts.length? opts.map((o,i)=>`<div class="combo-item" data-i="${i}">
            ${o.logoTeam?`<span class="ci-logo">${GFX.logo(o.logoTeam)}</span>`:''}
            <span><b>${o.label}</b>${o.sub?`<small>${o.sub}</small>`:''}</span>
            ${o.division?`<span class="ci-div">${o.division}</span>`:''}</div>`).join('')
          : `<div class="combo-empty">No matches${q?` for “${input.value}”`:''}</div>`)
        + (allowCreate && q ? `<div class="combo-item create"><span class="ci-plus">＋</span><span><b>Create “${input.value}”</b><small>new team — opens quick setup</small></span></div>` : '');
      list.querySelectorAll('.combo-filters button').forEach(b=>b.onclick=e=>{e.stopPropagation();div=b.dataset.d;render();});
      list.querySelectorAll('.combo-item:not(.create)').forEach(el=>el.onmousedown=e=>{
        e.preventDefault(); const o=opts[+el.dataset.i];
        input.value=o.label; list.style.display='none';
        if(onPick) onPick(o);
      });
      const cr=list.querySelector('.combo-item.create');
      if(cr) cr.onmousedown=e=>{ e.preventDefault(); list.style.display='none';
        if(onCreate) onCreate(input.value);
        else alert(`Demo: quick-create opens — "${input.value}" gets a squad (division), league, city, and an auto-generated logo, then it's immediately pickable everywhere.`); };
    };
    input.addEventListener('focus',()=>{list.style.display='';render();});
    input.addEventListener('input',render);
    input.addEventListener('blur',()=>setTimeout(()=>list.style.display='none',150));
  },
  squadOptions(){
    return Object.values(this.teams).map(t=>({id:t.id,label:`${t.name} ${t.squad}`,sub:`${t.league} · ${t.city}`,division:t.squad,logoTeam:t}));
  },

  /* The store menu. Signed out: three things. Signed in: only what this person uses every week.
     Everything else is one tap further, on the page it belongs to (coach tools have their own row of links),
     and "how do I…" is the help bubble. The player app is a separate app, so it's a link out, never mixed in. */
  header(active){
    this._active=active;
    const u=this.user(), A=GFNAcct.access(u), owned=this.ownedList().length, E=this.esc;
    const staff=(window.GFNStaff&&GFNStaff.user())||localStorage.getItem('gfn_staff')||A.admin;
    let staffRole=''; try{ staffRole=(staff&&staff.role)||((JSON.parse(localStorage.getItem('gfn_staff')||'{}')||{}).user||{}).role||''; }catch(e){}
    active={crm:'coach',teams:staff?'staff':'coach',watch:'account',tournaments:'browse',admin:'staff'}[active]||active;
    const link=(k,href,label)=>`<a href="${href}"${active===k?' class="active" aria-current="page"':''}>${label}</a>`;
    const main=[link('browse','index.html',u||staff?'Games':'Find a game'),
      u&&(u.role==='fan'||u.role==='player')?link('account','account.html',`My games${owned?` (${owned})`:''}`):'',
      A.crew||staffRole==='uploader'?link('crew','crew.html','My film jobs'):'',
      A.film||staff?link('film','film.html','Film'):localStorage.getItem('gfn_film_key')?link('film','film.html','My team\'s film'):'',
      A.coach&&!A.admin?link('coach','coach.html','My team'):'',
      A.league&&!A.admin?link('league','league.html','My league'):'',
      A.scout&&!A.admin?link('scout','scout.html','Scout desk'):'',
      staff?link('staff','staff.html','Staff desk'):'',
      u||staff?'':link('demo','demo.html','For teams and leagues')].filter(Boolean);
    const mine=[u&&!(u.role==='fan'||u.role==='player')?link('account','account.html','My account'):'',
      A.admin?link('admin','admin.html','Schedule grid'):'',
      A.filmRoom&&!A.admin?`<a href="https://team.mygamefilmnow.com/index.html">Open the player app ↗</a>`:'',
      u?`<button type="button" onclick="GFN.signOut()">Sign out</button>`:''].filter(Boolean);
    const say="GFN.openAuth('Browse free. An account keeps your games, passes and receipts in one place.',null,'signin')";
    return `<div class="demo-banner">Demo. Sample games, and nothing gets charged.${u?` You're ${E(u.name.split(' ')[0])} (${E(GFNAcct.roleLabel(u))}).`:''} <button type="button" onclick="if(window.GFNDemo)GFNDemo.exit('index.html')">Leave the demo</button></div>
    <header class="site-header app-nav"><div class="container nav">
      <a class="logo" href="index.html"><span class="logo-mark">▶</span>GameFilm<small>Now</small></a>
      ${u||staff?'':`<button class="btn btn-primary nav-signin" type="button" onclick="${say}">Sign in</button>`}
      <button class="nav-toggle" type="button" aria-label="Menu" aria-expanded="false" onclick="const o=document.querySelector('.nav-links').classList.toggle('open');this.setAttribute('aria-expanded',o)"><i></i></button>
      <nav class="nav-links" aria-label="Main">
        ${main.join('')}
        ${u?`<div class="nav-me"><button class="nav-avatar" type="button" aria-expanded="false" aria-label="Your account" onclick="const p=this.parentNode,o=p.classList.toggle('open');this.setAttribute('aria-expanded',o);event.stopPropagation();if(o)document.addEventListener('click',()=>{p.classList.remove('open');this.setAttribute('aria-expanded',false)},{once:true})">${E(this.initials(u))}</button>
          <div class="nav-drop"><p><b>${E(u.name)}</b><small>${E(GFNAcct.roleLabel(u))}</small></p>${mine.join('')}</div></div>`:''}
      </nav>
    </div></header>`;
  },

  /* ---- Player Pass: pick the player + season or tournament → pay → parent consent → activated ----
     Activation gives the player a public profile and opens the Film Room on the SAME account. */
  BUILDER:40, // the Highlight Builder on its own: one time, per player, for good
  playerPassOptions(teamId){
    const t=this.team(teamId)||{};
    /* a team that isn't on GameFilmNow yet has no film room to open: its players get the Highlight Builder on its own. Games are bought one by one */
    if(t.guest) return [{kind:'builder', label:'Highlight Builder', sub:'Their top 20 plays in one tape. Pay once and it\'s theirs for good.', price:this.BUILDER}];
    if(t.added) return [{kind:'season', label:'Season', sub:'Every game this season, cut play by play', price:75}]; // a team we set up for real: no sample season name
    const opts=[{kind:'season', label:'Fall Season 2026', sub:'Every game this season, play-by-play in 24h', price:75}];
    const T=this.tournament;
    if(T.passes.some(p=>p.team===teamId) && new Date(T.ends+'T23:59:59')>Date.now()) opts.push({kind:'tournament', label:T.name, sub:T.dates+' · every '+t.name+' game in the tournament', price:25});
    return opts;
  },
  openPlayerPass(teamId, preSlug){ this.addPlayer(teamId, preSlug); },

  /* requests a parent sent that we haven't switched on yet (this browser remembers them, the request itself is in Staff Desk) */
  playerRequests(){ const u=this.user(); let L=[]; try{ L=JSON.parse(localStorage.getItem('gfn_player_reqs'))||[]; }catch(e){}
    return u?L.filter(r=>r.email===u.email && !(u.owned||[]).includes(r.key)):[]; },

  /* Add my player: team → player (or "not on the list") → pass → pay (demo) or send the request (live, until checkout opens)
     → the parent's OK → film opens. One path from the account, a team page or a player page. */
  addPlayer(teamId, preSlug){
    const back=this.modal(), E=this.esc, demo=!!(window.GFNDemo&&GFNDemo.on());
    const close=`<button class="modal-x" aria-label="Close" onclick="document.getElementById('gfnModal').classList.remove('open')">✕</button>`;
    const S={ team:(this.team(teamId)||{}).id||'', slug:preSlug||'', name:'', num:'' };
    const head=(n,h,sub)=>`<div class="modal-head"><div><small class="ap-step">Step ${n} of 3</small><h3>${h}</h3>${sub?`<small>${sub}</small>`:''}</div>${close}</div>`;
    const mine=()=>GFNAcct.myPlayers(this.user()).map(p=>p.slug).concat(this.playerRequests().map(r=>r.slug));
    const tname=t=>`${t.name} ${t.squad}`.trim();
    const tape=()=>!!(this.team(S.team)||{}).guest; // a team that isn't on GameFilmNow yet: the Highlight Builder on its own

    const pickTeam=()=>{
      /* live: once a real team is set up, the sample teams stay out of this list, so nobody asks for a pass on a made-up team */
      const every=Object.values(this.teams), real=demo?[]:every.filter(t=>t.added);
      const all=(real.length?real:every).sort((a,b)=>(b.added?1:0)-(a.added?1:0)||tname(a).localeCompare(tname(b)));
      const away=Object.values(this.guests).filter(t=>!real.length||t.film.length).sort((a,b)=>tname(a).localeCompare(tname(b))); // live: only the ones real games were played against
      back.innerHTML=`<div class="modal">${head(1,'Which team?','Pick the team your player is on.')}
        <div class="modal-body">
          ${all.length+away.length>6?`<div class="field"><input id="apQ" type="search" placeholder="Search teams" aria-label="Search teams"></div>`:''}
          <div class="ap-list" id="apTeams">${all.map(t=>`<button type="button" class="ap-row" data-t="${E(t.id)}" data-n="${E((tname(t)+' '+(t.city||'')+' '+(t.league||'')).toLowerCase())}"><span class="ap-logo">${GFX.logo(t)}</span><span><b>${E(tname(t))}</b><small>${E([t.city,t.league].filter(Boolean).join(' · '))}</small></span><i>›</i></button>`).join('')}${
            away.map(t=>`<button type="button" class="ap-row" data-t="${E(t.id)}" data-n="${E(tname(t).toLowerCase())}"><span class="ap-logo">${GFX.logo(t)}</span><span><b>${E(tname(t))}</b><small>Not on GameFilmNow yet · Highlight Builder, $${this.BUILDER} once</small></span><i>›</i></button>`).join('')}</div>
          <p class="ap-none" id="apNo" hidden>No team by that name.</p>
          <details class="ap-more"><summary>My team isn't here</summary>
            <p>Then your team hasn't joined GameFilmNow yet. Two ways to fix that:</p>
            <div class="ap-two"><button type="button" class="btn btn-ghost" id="apShare">Send my coach the sign-up link</button><button type="button" class="btn btn-ghost" id="apTell">Tell GameFilmNow about my team</button></div>
          </details>
        </div></div>`;
      back.classList.add('open');
      const q=back.querySelector('#apQ'); if(q) q.oninput=()=>{ const v=q.value.trim().toLowerCase(); let n=0; back.querySelectorAll('.ap-row').forEach(r=>{ const on=!v||r.dataset.n.includes(v); r.hidden=!on; n+=on; }); back.querySelector('#apNo').hidden=!!n; };
      back.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{ S.team=b.dataset.t; S.slug=''; pickPlayer(); });
      back.querySelector('#apShare').onclick=e=>this.share(e.target,'Set up our team on GameFilmNow','onboard.html');
      back.querySelector('#apTell').onclick=()=>{ back.classList.remove('open'); if(window.GFNHelp&&GFNHelp.human) GFNHelp.human('My player\'s team isn\'t on GameFilmNow yet. Team name and coach: ', (this.user()||{}).email); else location.href='help.html?new=1'; };
    };

    const pickPlayer=()=>{
      const t=this.team(S.team), roster=tape()?[]:GFNPlayers.team(S.team).filter(p=>!p.stub), have=mine();
      back.innerHTML=`<div class="modal">${head(2,'Who\'s your player?',E(tname(t)))}
        <form class="modal-body" id="apForm" novalidate>
          ${roster.length?`<div class="ap-list ap-roster">${roster.map(p=>`<label class="ap-row"><input type="radio" name="apP" value="${E(p.slug)}" ${p.slug===S.slug?'checked':''} ${have.includes(p.slug)?'disabled':''}><span><b>${p.num!==''?'#'+E(p.num)+' ':''}${E(p.name)}</b><small>${have.includes(p.slug)?'Already on your account':E(p.pos||'')}</small></span></label>`).join('')}
            <label class="ap-row"><input type="radio" name="apP" value="" ${S.slug?'':S.name?'checked':''}><span><b>My player isn't on this list</b><small>Type the name and we'll check it with the coach</small></span></label></div>`:tape()?`<p class="ap-note">${E(t.name)} ${/s$/i.test(t.name)?'aren\'t':'isn\'t'} on GameFilmNow yet, so there's no team film to open. Your player can still build a highlight tape from the games you buy. Type their name. <a href="academy.html#watch-guest" data-walk="guest" style="color:var(--yellow);font-weight:700;white-space:nowrap">▶ Watch how</a></p>`:`<p class="ap-note">We don't have this team's roster yet, so type your player's name. We check it with the coach before the pass turns on.</p>`}
          <div id="apNew" ${roster.length&&!(!S.slug&&S.name)?'hidden':''}>
            <div class="field"><label for="apName">Player's first and last name</label><input id="apName" autocomplete="off" value="${E(S.name)}"></div>
            <div class="field"><label for="apNum">Jersey number <span style="font-weight:400;color:var(--muted)">(if you know it)</span></label><input id="apNum" inputmode="numeric" maxlength="2" style="max-width:110px" value="${E(S.num)}"></div>
          </div>
          <div class="auth-err" id="apErr" role="alert" hidden></div>
          <div class="ap-end"><button type="button" class="btn btn-ghost" id="apBack">Back</button><button class="btn btn-primary" type="submit">Next</button></div>
        </form></div>`;
      back.classList.add('open');
      const f=back.querySelector('#apForm'), nw=back.querySelector('#apNew'), er=back.querySelector('#apErr');
      f.querySelectorAll('[name=apP]').forEach(r=>r.onchange=()=>{ nw.hidden=r.value!==''; if(!nw.hidden) back.querySelector('#apName').focus(); });
      back.querySelector('#apBack').onclick=pickTeam;
      f.onsubmit=e=>{ e.preventDefault(); er.hidden=true; const r=f.querySelector('[name=apP]:checked');
        if(roster.length && !r){ er.textContent='Pick your player, or choose "My player isn\'t on this list".'; er.hidden=false; return; }
        if(r && r.value){ S.slug=r.value; S.name=''; return pickPass(); }
        const name=back.querySelector('#apName').value.replace(/\s+/g,' ').trim(), num=back.querySelector('#apNum').value.replace(/\D/g,'').slice(0,2);
        if(name.split(' ').length<2 || name.length<4){ er.textContent='Type your player\'s first and last name.'; er.hidden=false; back.querySelector('#apName').focus(); return; }
        if(tape()){ const same=GFNAcct.myPlayers(this.user()).find(x=>x.team===S.team && (GFNPlayers.get(x.slug)||{}).name && GFNPlayers.get(x.slug).name.toLowerCase()===name.toLowerCase());
          if(same){ er.textContent=GFNPlayers.get(same.slug).name+' is already on your account.'; er.hidden=false; return; } }
        S.slug=''; S.name=name; S.num=num; pickPass(); };
    };

    const pickPass=()=>{
      const t=this.team(S.team), opts=this.playerPassOptions(S.team), p=S.slug?GFNPlayers.get(S.slug):null, who=p?p.name:S.name, first=E(who.split(' ')[0]);
      back.innerHTML=`<div class="modal">${head(3,tape()?'Highlight Builder':'Pick the pass',E(who)+' · '+E(tname(t)))}
        <form class="modal-body" id="apForm" novalidate>
          <div class="pp-opts">${opts.map((o,i)=>`<label class="pp-opt"><input type="radio" name="ppKind" value="${o.kind}" ${i===0?'checked':''}><span><b>${E(o.label)}</b><small>${E(o.sub)}</small></span><em>$${o.price}</em></label>`).join('')}</div>
          <ul class="ap-gets">${tape()?`<li>${first} picks a top 20 and puts it in one tape, with the spotlight on ${first}</li><li>Pay once. No paying again next season</li><li>Games aren't included: buy the ones you want plays from</li>`:`<li>Every play ${first} is in, cut out and easy to find</li><li>The team's film on your phone, laptop and TV</li>`}<li>You stay in charge: nothing turns on until you sign the permission form</li></ul>
          <div class="auth-err" id="apErr" role="alert" hidden></div>
          <div class="ap-end"><button type="button" class="btn btn-ghost" id="apBack">Back</button><button class="btn btn-primary" type="submit">${demo?'Continue to checkout':'Continue'}</button></div>
        </form></div>`;
      back.classList.add('open');
      back.querySelector('#apBack').onclick=pickPlayer;
      back.querySelector('#apForm').onsubmit=e=>{ e.preventDefault();
        const o=opts.find(x=>x.kind===back.querySelector('input[name=ppKind]:checked').value);
        if(!this.user()) return this.openAuth('One quick step: a free account, so the pass and the permission form are in your name.', ()=>finish(o), 'signup', {t:(tape()?'Highlight Builder — ':'Player Pass — ')+who, s:tname(t)+' · '+(tape()?'One time':o.label), p:o.price});
        finish(o); };
    };

    const finish=o=>{
      const t=this.team(S.team), u=this.user(), B=o.kind==='builder';
      let p=S.slug?GFNPlayers.get(S.slug):null;
      if(!p && demo && !B) p=GFNPlayers.add(S.name, S.num||0, '', S.team);   // the demo adds them to the sample roster on the spot
      const slug=p?p.slug:(S.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,28)+'-p'+String(Math.floor(1000+Math.random()*9000)));
      const who=p?p.name:S.name, num=p?p.num:S.num;
      const key=B?`builder_${slug}`:`playerpass_${o.kind==='season'?S.team:this.tournament.id+'_'+S.team}_${slug}`, via=B?'Highlight Builder':`${o.label} Player Pass`, title=`${B?'Highlight Builder':'Player Pass'} — ${who}${num!==''&&num!=null?' #'+num:''}`;
      /* the Highlight Builder on its own: the player goes on the account by name (their team has no roster here), then the parent signs, the same as a pass */
      if(B && demo) return this.openCheckout(title, `${tname(t)} · One time`, o.price, key, ()=>{ GFNAcct.addBuilder(slug, S.team, who); this.consentStep(GFNPlayers.ensure(slug, S.team, who), via); }, {noSuccess:true});
      if(demo) return this.openCheckout(title, `${tname(t)} · ${o.label}`, o.price, key, ()=>{ GFNAcct.addPlayerPass(slug, S.team, via, key); this.consentStep(p, via); }, {noSuccess:true});
      if((u.owned||[]).includes(key)){ back.classList.remove('open'); location.href='consent.html?p='+encodeURIComponent(slug); return; }
      /* live, before online checkout: the request goes to Staff Desk → Requests. Staff take payment, switch the pass on, and the parent signs. */
      back.innerHTML=`<div class="modal"><div class="modal-head"><div><h3>${E(title)}</h3><small>${E(tname(t))} · ${E(o.label)}</small></div>${close}</div>
        <div class="modal-body">
          <div class="summary-line total"><span>${E(via)}${B?', one time':''}</span><span>$${o.price.toFixed(2)}</span></div>
          <p class="ap-note" style="margin-top:.9rem">Paying online opens soon. For now, send your request and GameFilmNow will reach you at <b>${E(u.email)}</b>${u.phone?' or <b>'+E(u.phone)+'</b>':''} to finish, usually within a day. <b>Nothing is charged today.</b></p>
          <div class="auth-err" id="apErr" role="alert" hidden></div>
          <button class="btn btn-primary btn-block btn-lg" id="apSend">Send my request</button>
          <div class="signed-as" style="margin-top:.8rem">Signed in as <b>${E(u.name)}</b> <button type="button" onclick="GFN.signOut()">Not you?</button></div>
        </div></div>`;
      back.classList.add('open');
      const send=back.querySelector('#apSend'), er=back.querySelector('#apErr');
      send.onclick=()=>{ send.disabled=true; send.textContent='Sending…'; er.hidden=true;
        (window.GFNApi?GFNApi.call('/cases',{body:{ kind:'player', name:u.name, email:u.email, phone:u.phone||'', who:'parent', topic:B?'Highlight Builder':'Player Pass', page:location.href,
            message:B?`Highlight Builder for ${who}${num!==''&&num!=null?' (#'+num+')':''} on ${tname(t)}. That team isn't on GameFilmNow yet. $${o.price}, one time.`
              :`Player Pass for ${who}${num!==''&&num!=null?' (#'+num+')':''} on ${tname(t)}. ${o.label}, $${o.price}.${p?'':' This player isn\'t on the roster yet: check with the coach.'}`,
            form:{ team:S.team, teamName:tname(t), player:who, num:String(num==null?'':num), slug, pass:o.label, price:String(o.price), key, listed:p?'yes':'no' } }}):Promise.reject(new Error('offline')))
        .then(r=>{ let L=[]; try{ L=JSON.parse(localStorage.getItem('gfn_player_reqs'))||[]; }catch(e){}
            L.push({ id:r.id, email:u.email, team:S.team, slug, name:who, num, pass:o.label, price:o.price, key, at:Date.now() }); try{ localStorage.setItem('gfn_player_reqs', JSON.stringify(L.slice(-20))); }catch(e){}
            back.innerHTML=`<div class="modal"><div class="modal-body" style="padding:1.6rem 1.4rem">
              <div style="text-align:center"><div class="success-check">✓</div><h3>Request sent</h3><p style="color:var(--muted);font-size:.9rem;margin:.3rem 0 1rem">Your number is <b style="color:var(--ink)">${E(r.id||'')}</b>. Here's what happens next:</p></div>
              <ol class="ap-next"><li><b>We reach out</b> at ${E(u.email)} to take payment${p||B?'':' and check '+E(who.split(' ')[0])+' with the coach'}. Usually within a day.</li><li><b>We switch ${B?'it':'the pass'} on.</b> It shows up in My Players on this account.</li><li><b>You sign the permission form.</b> Two minutes, on your phone.</li><li><b>${B?E(who.split(' ')[0])+' starts on the top 20.':E(who.split(' ')[0])+'\'s film opens.'}</b></li></ol>
              <a class="btn btn-primary btn-block" href="account.html#players" id="apDone">See it in My Players</a>
              <button type="button" class="btn btn-ghost btn-block" style="margin-top:.5rem" id="apAgain">Add another player</button></div></div>`;
            back.querySelector('#apAgain').onclick=()=>this.addPlayer(S.team);
            back.querySelector('#apDone').onclick=e=>{ if(/account\.html$/.test(location.pathname)){ e.preventDefault(); location.hash='#players'; location.reload(); } };
          }, ()=>{ send.disabled=false; send.textContent='Send my request'; er.textContent='We couldn\'t send that just now. Check your connection and try once more.'; er.hidden=false; }); };
    };

    const start=()=>{ if(!S.team && teamId && this.teams[teamId]) S.team=teamId;
      if(S.team && S.slug && GFNPlayers.get(S.slug)) pickPass(); else if(S.team) pickPlayer(); else pickTeam(); };
    if(demo || S.team) return start();
    /* live: get the teams we've set up for real before showing the list (the saved copy can be a page behind) */
    back.innerHTML=`<div class="modal"><div class="modal-body" style="padding:2.4rem 1.4rem;text-align:center;color:var(--muted)">Getting the teams…</div></div>`; back.classList.add('open');
    this.loadTeams().then(start);
  },
  loadTeams(){ if((window.GFNDemo&&GFNDemo.on())||!window.fetch) return Promise.resolve();
    return this._teamsP || (this._teamsP = fetch((window.GFNApi?GFNApi.base:'/api')+'/film?status=1').then(r=>r.ok?r.json():null).then(j=>{ if(j&&j.teams){ this.keepTeams(j); this.addTeams(j.teams, j); } },()=>{})); },
  /* remembered in this browser so the next page has the teams (and the teams they played) right away */
  keepTeams(j){ try{ localStorage.setItem('gfn_teams_more', JSON.stringify(j.teams)); }catch(e){} try{ localStorage.setItem('gfn_guests_more', JSON.stringify({ guests:j.guests||[], logos:j.logos||{} })); }catch(e){ try{ localStorage.removeItem('gfn_guests_more'); }catch(x){} } },

  /* right after sign-up: one question, so nobody is left looking at a page wondering what to do */
  welcome(){
    const u=this.user(); if(!u) return;
    const back=this.modal(), E=this.esc;
    const rows=[['kid','👪','My kid plays on a team','Add your player and see their film'],['fan','🎟️','I\'m here to watch games','Find a team and pick a game'],['coach','📋','I coach or help run a team','Get your team set up, or get into your team'],['scout','🔭','I\'m a scout or recruiter','See the scout desk']];
    const first=()=>{ back.innerHTML=`<div class="modal"><div class="modal-head"><div><h3>You're in, ${E(u.name.split(' ')[0])} 👋</h3><small>What brings you here? We'll take you to the right spot.</small></div>
        <button class="modal-x" aria-label="Close" onclick="document.getElementById('gfnModal').classList.remove('open')">✕</button></div>
      <div class="modal-body"><div class="ap-list">${rows.map(r=>`<button type="button" class="ap-row" data-w="${r[0]}"><span class="ap-ic">${r[1]}</span><span><b>${r[2]}</b><small>${r[3]}</small></span><i>›</i></button>`).join('')}</div>
        <p class="ap-foot"><a href="academy.html#watch-basics" data-walk="basics">▶ Watch the 1-minute tour</a><button type="button" class="ap-skip" onclick="document.getElementById('gfnModal').classList.remove('open')">Skip for now</button></p></div></div>`;
      back.classList.add('open');
      back.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{ const w=b.dataset.w;
        if(w==='kid') return this.addPlayer();
        if(w==='fan'){ back.classList.remove('open'); if(!/index\.html$|\/$/.test(location.pathname)) location.href='index.html'; else { const s=document.querySelector('#teamSearch,input[type=search]'); if(s) s.focus(); } return; }
        if(w==='scout'){ location.href='scout.html'; return; }
        coach(); }); };
    const coach=()=>{ back.innerHTML=`<div class="modal"><div class="modal-head"><div><h3>Coaches and team staff</h3><small>Pick the one that fits.</small></div>
        <button class="modal-x" aria-label="Close" onclick="document.getElementById('gfnModal').classList.remove('open')">✕</button></div>
      <div class="modal-body"><div class="ap-list">
        <a class="ap-row" href="onboard.html"><span class="ap-ic">🆕</span><span><b>My team is new to GameFilmNow</b><small>Answer a few questions, about five minutes. We set everything up.</small></span><i>›</i></a>
        <button type="button" class="ap-row" id="wlLink"><span class="ap-ic">🔑</span><span><b>My team is already here</b><small>Ask us for your private film link and coach tools</small></span><i>›</i></button>
        <a class="ap-row" href="demo.html"><span class="ap-ic">🎬</span><span><b>I'm still deciding</b><small>Take the demo: see what coaches, players and parents get</small></span><i>›</i></a></div>
        <p class="ap-foot"><button type="button" class="ap-skip" id="wlBack">← Back</button></p></div></div>`;
      back.querySelector('#wlBack').onclick=first;
      back.querySelector('#wlLink').onclick=()=>{ back.classList.remove('open'); if(window.GFNHelp&&GFNHelp.human) GFNHelp.human('I coach (or help run) a team that already uses GameFilmNow and I need my private film link and coach tools. My team: ', u.email); else location.href='help.html?new=1'; }; };
    first();
  },

  consentStep(p, via){
    const back=this.modal(), E=this.esc;
    back.innerHTML=`<div class="modal"><div class="modal-body" style="text-align:center;padding:2rem 1.4rem">
      <div class="success-check">✍️</div><h3>Paid — one step left</h3>
      <p style="color:var(--muted);font-size:.92rem;margin:.5rem 0 1rem">Set up <b style="color:var(--ink)">${E(p.name)}</b>'s profile and give your OK as the parent (about 2 minutes). ${via==='Highlight Builder'?`Then ${E(p.name.split(' ')[0])} can start on the top 20.`:'Then the Film Room opens on this same account.'}</p>
      <a class="btn btn-primary btn-block btn-lg" href="consent.html?p=${p.slug}">Set up ${E(p.name.split(' ')[0])} now</a>
      <a class="btn btn-ghost btn-block" style="margin-top:.5rem" href="account.html#players">I'll do it later</a></div></div>`;
    back.classList.add('open');
  },

  /* page-level lock for role pages (coach tools, admin) */
  requireRole(kind, what){
    const A=GFNAcct.access();
    const page=document.getElementById('page')||document.querySelector('main .container')||document.querySelector('main');
    if(A[kind]){
      /* live: a coach of a team we set up for real. The dashboard pages still carry the sample team's numbers,
         so show them their own team's tools instead of somebody else's season. */
      const u=this.user()||{}, co=(u.coachOf||[]).filter(Boolean), E=this.esc;
      if(kind!=='coach' || (window.GFNDemo&&GFNDemo.on()) || A.admin || !co.length || co.some(id=>this.teams[id]&&!this.teams[id].added)) return true;
      const name=id=>{ const t=this.teams[id]; return t?(t.name+' '+t.squad).trim():''; };
      const draw=()=>{ page.innerHTML=`<h1 class="page-title" style="font-size:1.6rem">${E(co.map(name).filter(Boolean).join(' · ')||'Your team')}</h1>
        <p class="page-sub">Signed in as ${E(u.name)}. Here's what you can do for your team today.</p>
        <div class="ap-list" style="max-width:640px;margin-top:1.2rem">
          <a class="ap-row" href="film.html"><span class="ap-ic">🎞️</span><span><b>Film: send it in, check it, post it</b><small>Your games, and what each one is waiting on</small></span><i>›</i></a>
          <a class="ap-row" href="watch.html"><span class="ap-ic">▶️</span><span><b>Watch posted film</b><small>What your players and families see</small></span><i>›</i></a>
          <a class="ap-row" href="team-setup.html#t=${E(co[0])}"><span class="ap-ic">👥</span><span><b>Your people and fields</b><small>Who sends film, who checks it, who gets the updates</small></span><i>›</i></a>
          <a class="ap-row" href="academy.html#watch"><span class="ap-ic">📚</span><span><b>Coach guide and videos</b><small>Short how-tos, start to finish</small></span><i>›</i></a>
        </div>
        <p style="max-width:640px;margin-top:1.2rem;color:var(--muted);font-size:.9rem">The store page, team look and fundraising tools aren't switched on for your team yet. Want them? <a href="help.html?new=1" style="color:var(--yellow);font-weight:700">Message us</a>.</p>`; };
      draw(); if(co.some(id=>!this.teams[id])) this.loadTeams().then(draw);
      return false;
    }
    page.innerHTML=`<div class="card" style="max-width:540px;margin:3rem auto;text-align:center;padding:2.4rem 1.6rem">
      <div class="success-check">🔒</div><h2 style="font-size:1.5rem">${what} is for ${kind==='admin'?'GameFilmNow staff':kind==='league'?'league directors':'coaches'}</h2>
      <p style="margin:.6rem 0 1.4rem">${A.signedIn?(kind==='admin'?'Your account doesn\'t have access to this page.':'Your account isn\'t set up as a '+(kind==='league'?'league director':'coach')+' yet. GameFilmNow switches that on for you. Ask us and we\'ll do it, usually within a day.'):'Sign in with a '+(kind==='admin'?'staff':kind==='league'?'league':'coach')+' account to open it.'}</p>
      ${A.signedIn?(kind==='admin'?'':`<button class="btn btn-primary btn-lg" id="rrAsk">Ask for ${kind==='league'?'league':'coach'} access</button> `)+'<a class="btn btn-ghost btn-lg" href="index.html">Back to Games</a>':`<button class="btn btn-primary btn-lg" onclick="GFN.openAuth('Sign in to continue.',()=>location.reload(),'signin')">Sign In</button>`}
      ${kind==='admin'?'':`<p style="margin-top:1.1rem;font-size:.88rem">${A.signedIn?'':(kind==='league'?'New league? ':'New team? ')+'<a href="'+(kind==='league'?'contact.html':'onboard.html')+'" style="color:var(--yellow);font-weight:700">Start here</a> · '}<a href="academy.html#watch" style="color:var(--yellow);font-weight:700">▶ Watch how it works</a></p>`}
      ${window.GFNDemo&&GFNDemo.on()?`<div class="gd-skip"><span>🚧 Demo — skip sign-in</span><button onclick="GFNDemo.here('${kind==='admin'?'admin':kind==='league'?'league':'coach'}')">Open as ${kind==='admin'?'🛠️ Admin':kind==='league'?'🏟️ League Pat':'📋 Coach Mike'}</button></div>`:''}</div>`;
    const ask=page.querySelector('#rrAsk'); if(ask) ask.onclick=()=>{ const u=this.user()||{}, m='I\'m a '+(kind==='league'?'league director':'coach')+' and need '+(kind==='league'?'league':'coach')+' access on my account. My '+(kind==='league'?'league':'team')+': ';
      if(window.GFNHelp&&GFNHelp.human) GFNHelp.human(m, u.email); else location.href='help.html?new=1'; };
    return false;
  }
};

/* teams added in Team setup get a team page without anyone touching this file.
   Demo: from the sandbox. Live: from /api/film, remembered in this browser so the next page has them right away. */
/* more = what came with them: { logos } (a league keeps each club's logo once) and { guests } (teams they played that have no account) */
GFN.addTeams = (list, more) => {
  const logos = (more && more.logos) || {}, pic = v => /^data:image\/(png|webp|jpeg);base64,[a-z0-9+/=]+$/i.test(v || '') || /^assets\/logos\/[\w.-]+$/.test(v || '');
  (list || []).forEach(t => {
    const s = (v, n) => String(v || '').replace(/['’]/g, '’').replace(/[<>"&`\\]/g, '').slice(0, n || 60), hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v || '') ? v : d, id = String(t.id || '').replace(/[^\w-]/g, '');
    if (!id || GFN.teams[id]) return;
    const x = GFN.teams[id] = { id, name: s(t.name), abbr: s(t.name).split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(), c1: hex(t.c1, '#4b5563'), c2: hex(t.c2, '#1f2937'), squad: s(t.squad, 24), league: s(t.league, 80), city: s(t.city), record: '0–0', sponsors: [], merch: [], teamPass: 49.99, added: true, since: +t.since || 0 };
    const logo = pic(t.logo) ? t.logo : t.logoOf && pic(logos[t.logoOf]) ? logos[t.logoOf] : ''; if (logo) x.logoFile = logo;
    if (!Object.getOwnPropertyDescriptor(x, 'roster') && window.GFNPlayers) Object.defineProperty(x, 'roster', { configurable: true, get() { return GFNPlayers.team(x.id); } });
  });
  if (more && more.guests) GFN._guestFilm = more.guests;
  GFN.link();
};
(function () {
  const demo = window.GFNDemo && GFNDemo.on();
  try {
    if (demo) { const st = JSON.parse(localStorage.getItem('gfn_film')) || {}, logos = {}; // the sandbox: a league team wears its club's logo
      GFN.addTeams(Object.values(st.teams || {}).filter(t => t.on).map(t => { const lg = t.lg && !t.logo && (st.leagues || {})[t.lg], c = lg && (lg.clubs || []).find(c => GFN.key(c.name) === GFN.key(t.name)); if (c && c.logo) { logos[t.id] = c.logo; return Object.assign({}, t, { logoOf: t.id }); } return t; }), { logos });
    } else GFN.addTeams(JSON.parse(localStorage.getItem('gfn_teams_more')), JSON.parse(localStorage.getItem('gfn_guests_more')) || {});
  } catch (e) { GFN.link(); }
  if (!demo && window.fetch) addEventListener('load', () => fetch((window.GFNApi ? GFNApi.base : '/api') + '/film?status=1').then(r => r.ok ? r.json() : null).then(j => { if (j && j.teams) GFN.keepTeams(j); }, () => {}));
})();

/* every roster comes from the one player directory (assets/players.js) */
Object.values(GFN.teams).forEach(t=>Object.defineProperty(t,'roster',{get(){ return GFNPlayers.team(t.id); }}));

/* teams' own colors + logo (Team look) */
if (window.GFNBrand) Object.keys(GFN.teams).forEach(k => { GFN.teams[k] = GFNBrand.team(GFN.teams[k]); });

/* demo mode: the demo live game (g8) shows as live right now */
if (window.GFNDemo && GFNDemo.on()) Object.values(GFN.games).forEach(g => { if (g.demoLive) g.status = 'live'; });
/* the sample games. Demo and previews: one that hasn't been played yet is always this coming week, so its countdown really counts.
   Public site: once its day has passed it stops selling a live stream. */
(function () {
  const demo = window.GFNDemo && GFNDemo.on(), show = demo || !/(^|\.)mygamefilmnow\.com$/.test(location.hostname), WK = 6048e5;
  const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`;
  Object.values(GFN.games).forEach(g => {
    if (g.status !== 'upcoming' || g.demoLive || !g.streamStart) return;
    const start = new Date(g.streamStart), weeks = Math.ceil((Date.now() - start) / WK); if (weeks < 1) return;
    if (!show) { g.status = 'processing'; return; }
    const by = s => { const d = new Date(s); d.setDate(d.getDate() + weeks * 7); return day(d); };
    g.date = by(g.streamStart); ['streamStart', 'streamEnd'].forEach(k => { if (g[k]) g[k] = by(g[k]) + g[k].slice(10); });
  });
})();

/* first page after sign-up: ask what they came for (skipped on pages where they're already doing one specific thing) */
addEventListener('load', () => { let w = null; try { w = sessionStorage.getItem('gfn_welcome'); sessionStorage.removeItem('gfn_welcome'); } catch (e) {}
  if (!w || !GFN.user() || /\/(scout|consent|watch|staff|film|crew|onboard|team-setup|game|league|coach|crm|admin|help|contact)\.html$/.test(location.pathname) || /[?&]return=/.test(location.search)) return;
  const m = document.getElementById('gfnModal'); if (m && m.classList.contains('open')) return; // a checkout or another step is already up
  setTimeout(() => GFN.welcome(), 350); });

/* a page change that can't be animated just happens */
['pageswap', 'pagereveal'].forEach(k => addEventListener(k, e => { const v = e.viewTransition; if (v) [v.ready, v.finished, v.updateCallbackDone].forEach(p => p && p.catch(() => {})); }));
/* the logo that was tapped is the one that flies (see "page changes" in app.css) */
document.addEventListener('click', e => { const c = e.target.closest && e.target.closest('a.team-card'); if (!c) return; document.querySelectorAll('.tc-logo').forEach(x => { x.style.viewTransitionName = c.contains(x) ? 'crest' : ''; }); });
