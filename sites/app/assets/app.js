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
  matchupFor(g){
    const home=this.teams[g.home];
    const away=g.awayId?this.teams[g.awayId]:this.oppTeam(g.awayName);
    return GFX.matchup(home,away,g.customImg?null:undefined);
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
        server(email, pw.value).then(x=>{ if(x==='ok') done(); else if(x==='local') local(); });
        return;
      }
      local();
    };
    const local=()=>{ // demo mode (or no database yet): the account lives in this browser
      const pw=form.querySelector('#auPass'), email=form.querySelector('#auEmail').value.trim().toLowerCase();
      let u;
      if(mode==='signup'){
        u={ name:form.querySelector('#auName').value.trim(), email, phone:form.querySelector('#auPhone').value.trim(), role:'fan', since:new Date().toISOString() };
      } else {
        u=GFNAcct.lookup(email) || { name:email.split('@')[0].replace(/[._-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase()), email, phone:'', role:'fan' };
      }
      GFNAcct.signIn(u);
      done();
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
  sides(g){ return [this.teams[g.home], g.awayId?this.teams[g.awayId]:this.oppTeam(g.awayName)]; },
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
  /* a team: logo, name, and its art behind */
  teamCard(t){ const n=GFNArt.name(t), E=this.esc, k=Object.values(this.games).filter(g=>g.home===t.id||g.awayId===t.id).length;
    return `<a class="team-card" href="team.html?id=${E(t.id)}">${GFNArt.layer(t,'card')}<span class="tc-logo">${GFX.logo(t)}</span>
      <span class="tc-name">${n.town?`<small>${E(n.town)}</small>`:''}<b>${E(n.nick)} <em>${E(t.squad)}</em></b><small>${k?`${k} game${k===1?'':'s'}`:E(t.city||t.league||'')}</small></span></a>`; },

  /* ---- checkout modal ---- */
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
    const u=this.user(), demo=window.GFNDemo && GFNDemo.on();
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
        :`<p style="margin:1rem 0 .8rem;font-size:.92rem;color:var(--muted)">Online checkout is opening for this team very soon. Tap below and we'll email <b>${this.esc(u.email)}</b> your secure pay-and-watch link the moment it's ready — you'll be first in.</p>
        <button class="btn btn-primary btn-block btn-lg" id="gfnWait">Save my spot — email me the link</button>
        <p class="stripe-note">🔒 Payments are handled by Stripe. We never see or store your card.</p>`}
      </div></div>`;
    back.classList.add('open');
    const wait=back.querySelector('#gfnWait');
    if(wait){ wait.onclick=()=>{ wait.disabled=true; wait.textContent='Saving…';
      const done=ok=>{ back.querySelector('.modal-body').innerHTML=`<div style="text-align:center;padding:1rem 0"><div class="success-check">✓</div><h3>${ok?'You\'re on the list':'Almost — try again'}</h3>
        <p style="color:var(--muted);font-size:.92rem;margin:.5rem 0 1.2rem">${ok?`We'll email <b>${this.esc(u.email)}</b> your link for <b>${this.esc(title)}</b> as soon as checkout opens.`:'We couldn\'t save that just now. Check your connection and try once more.'}</p>
        <button class="btn btn-primary btn-block" onclick="document.getElementById('gfnModal').classList.remove('open')">OK</button></div>`; };
      (window.GFNApi?GFNApi.call('/leads',{body:{name:u.name,email:u.email,phone:u.phone||'',source:'checkout-waitlist',note:title+' · $'+price.toFixed(2),page:location.href}}):Promise.reject()).then(()=>done(true),()=>done(false)); };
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
    active={crm:'coach',teams:staff?'staff':'coach',watch:'account',tournaments:'browse',admin:'staff'}[active]||active;
    const link=(k,href,label)=>`<a href="${href}"${active===k?' class="active" aria-current="page"':''}>${label}</a>`;
    const main=[link('browse','index.html',u||staff?'Games':'Find a game'),
      u&&(u.role==='fan'||u.role==='player')?link('account','account.html',`My games${owned?` (${owned})`:''}`):'',
      A.crew?link('crew','crew.html','My film jobs'):'',
      A.film||staff?link('film','film.html','Film'):'',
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
    return `<div class="demo-banner">Demo. Sample games, and nothing gets charged.${u?` You're ${E(u.name.split(' ')[0])} (${E(GFNAcct.roleLabel(u))}).`:''}</div>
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
  playerPassOptions(teamId){
    const opts=[{kind:'season', label:'Fall Season 2026', sub:'Every game this season, play-by-play in 24h', price:75}];
    const T=this.tournament;
    if(T.passes.some(p=>p.team===teamId) && new Date(T.ends+'T23:59:59')>Date.now()) opts.push({kind:'tournament', label:T.name, sub:T.dates+' · every '+this.teams[teamId].name+' game in the tournament', price:25});
    return opts;
  },
  openPlayerPass(teamId, preSlug){
    const t=this.teams[teamId], back=this.modal(), E=this.esc, u=this.user()||{}; // anyone can see what it costs; the account comes at checkout
    const mine=(u.players||[]).map(p=>p.slug);
    const roster=GFNPlayers.team(teamId);
    const opts=this.playerPassOptions(teamId);
    back.innerHTML=`<div class="modal"><div class="modal-head"><div><h3>🎓 Player Pass — ${E(t.name)} ${t.squad}</h3><small>Film room + public profile for one player · parent consent required</small></div>
      <button class="modal-x" aria-label="Close" onclick="document.getElementById('gfnModal').classList.remove('open')">✕</button></div>
      <form class="modal-body" id="ppForm" novalidate>
        <div class="field"><label for="ppPlayer">Which player?</label>
          <select id="ppPlayer" required data-msg="Pick your player from the roster">
            <option value="">Choose from the roster</option>
            ${roster.map(p=>`<option value="${p.slug}" ${p.slug===preSlug?'selected':''} ${mine.includes(p.slug)?'disabled':''}>#${p.num} ${E(p.name)} · ${p.pos}${mine.includes(p.slug)?' — already on your account':''}</option>`).join('')}
          </select><div class="hint">Not listed? Ask your coach to add your player to the roster first.</div></div>
        <div class="field" data-require-one data-msg="Pick the season or a tournament"><label>Which pass?</label>
          <div class="pp-opts">${opts.map((o,i)=>`<label class="pp-opt"><input type="radio" name="ppKind" value="${o.kind}" ${i===0?'checked':''}><span><b>${E(o.label)}</b><small>${E(o.sub)}</small></span><em>$${o.price}</em></label>`).join('')}</div></div>
        <button class="btn btn-primary btn-block btn-lg" type="submit">Continue to Checkout →</button>
        <p class="stripe-note">🛡️ Right after checkout we text + email you the parent consent form. The pass turns on only when it's signed — unsigned after 7 days = automatic full refund.</p>
      </form></div>`;
    back.classList.add('open');
    const form=back.querySelector('#ppForm'); GFNForm.live(form);
    form.onsubmit=e=>{
      e.preventDefault();
      if(!GFNForm.check(form, form.querySelector('[type=submit]'))) return;
      const p=GFNPlayers.get(form.querySelector('#ppPlayer').value);
      const o=opts.find(x=>x.kind===form.querySelector('input[name=ppKind]:checked').value);
      const key=`playerpass_${o.kind==='season'?teamId:this.tournament.id+'_'+teamId}_${p.slug}`;
      const via=`${o.label} Player Pass`;
      this.openCheckout(`Player Pass — ${p.name} #${p.num}`, `${t.name} ${t.squad} · ${o.label}`, o.price, key, ()=>{
        GFNAcct.addPlayerPass(p.slug, teamId, via, key);
        this.consentStep(p, via);
      }, {noSuccess:true});
    };
  },
  consentStep(p, via){
    const back=this.modal(), E=this.esc;
    back.innerHTML=`<div class="modal"><div class="modal-body" style="text-align:center;padding:2rem 1.4rem">
      <div class="success-check">✍️</div><h3>Paid — one step left</h3>
      <p style="color:var(--muted);font-size:.92rem;margin:.5rem 0 1rem">Set up <b style="color:var(--ink)">${E(p.name)}</b>'s profile and give your OK as the parent (about 2 minutes). Then the Film Room opens on this same account.</p>
      <a class="btn btn-primary btn-block btn-lg" href="consent.html?p=${p.slug}">Set up ${E(p.name.split(' ')[0])} now</a>
      <a class="btn btn-ghost btn-block" style="margin-top:.5rem" href="account.html#players">I'll do it later</a></div></div>`;
    back.classList.add('open');
  },

  /* page-level lock for role pages (coach tools, admin) */
  requireRole(kind, what){
    const A=GFNAcct.access();
    if(A[kind]) return true;
    const page=document.getElementById('page')||document.querySelector('main .container')||document.querySelector('main');
    page.innerHTML=`<div class="card" style="max-width:540px;margin:3rem auto;text-align:center;padding:2.4rem 1.6rem">
      <div class="success-check">🔒</div><h2 style="font-size:1.5rem">${what} is for ${kind==='admin'?'GameFilmNow staff':kind==='league'?'league directors':'coaches'}</h2>
      <p style="margin:.6rem 0 1.4rem">${A.signedIn?'Your account doesn\'t have access to this page.':'Sign in with a '+(kind==='admin'?'staff':kind==='league'?'league':'coach')+' account to open it.'}</p>
      ${A.signedIn?'<a class="btn btn-primary btn-lg" href="index.html">Back to Games</a>':`<button class="btn btn-primary btn-lg" onclick="GFN.openAuth('Sign in to continue.',()=>location.reload(),'signin')">Sign In</button>`}
      ${window.GFNDemo&&GFNDemo.on()?`<div class="gd-skip"><span>🚧 Demo — skip sign-in</span><button onclick="GFNDemo.here('${kind==='admin'?'admin':kind==='league'?'league':'coach'}')">Open as ${kind==='admin'?'🛠️ Admin':kind==='league'?'🏟️ League Pat':'📋 Coach Mike'}</button></div>`:''}</div>`;
    return false;
  }
};

/* teams added in Team setup get a team page without anyone touching this file.
   Demo: from the sandbox. Live: from /api/film, remembered in this browser so the next page has them right away. */
GFN.addTeams = list => (list || []).forEach(t => {
  const s = (v, n) => String(v || '').replace(/['’]/g, '’').replace(/[<>"&`\\]/g, '').slice(0, n || 60), hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v || '') ? v : d, id = String(t.id || '').replace(/[^\w-]/g, '');
  if (!id || GFN.teams[id]) return;
  const x = GFN.teams[id] = { id, name: s(t.name), abbr: s(t.name).split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(), c1: hex(t.c1, '#4b5563'), c2: hex(t.c2, '#1f2937'), squad: s(t.squad, 20), league: s(t.league, 80), city: s(t.city), record: '0–0', sponsors: [], merch: [], teamPass: 49.99, added: true };
  if (/^data:image\/(png|webp|jpeg);base64,[a-z0-9+/=]+$/i.test(t.logo || '') || /^assets\/logos\/[\w.-]+$/.test(t.logo || '')) x.logoFile = t.logo;
});
(function () {
  const demo = window.GFNDemo && GFNDemo.on(); try { GFN.addTeams(demo ? Object.values((JSON.parse(localStorage.getItem('gfn_film')) || {}).teams || {}).filter(t => t.on) : JSON.parse(localStorage.getItem('gfn_teams_more'))); } catch (e) {}
  if (!demo && window.fetch) addEventListener('load', () => fetch((window.GFNApi ? GFNApi.base : '/api') + '/film?status=1').then(r => r.ok ? r.json() : null).then(j => { if (j && j.teams) localStorage.setItem('gfn_teams_more', JSON.stringify(j.teams)); }, () => {}));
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

/* a page change that can't be animated just happens */
['pageswap', 'pagereveal'].forEach(k => addEventListener(k, e => { const v = e.viewTransition; if (v) [v.ready, v.finished, v.updateCallbackDone].forEach(p => p && p.catch(() => {})); }));
/* the logo that was tapped is the one that flies (see "page changes" in app.css) */
document.addEventListener('click', e => { const c = e.target.closest && e.target.closest('a.team-card'); if (!c) return; document.querySelectorAll('.tc-logo').forEach(x => { x.style.viewTransitionName = c.contains(x) ? 'crest' : ''; }); });
