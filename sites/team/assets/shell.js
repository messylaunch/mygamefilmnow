function GFN_esc(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
/* ============================================================
   FILM ROOM app shell — top bar (team switcher + bell),
   bottom tab bar / left rail, notification sheet, shutter
   page transitions. Mount with FRShell.mount('home'|'film'|
   'reel'|'profile'|'coach').
   ============================================================ */
const FRShell = {
  teams: [
    { id:"eagles12u", name:"Lakeland Lumberjacks", squad:"12U", c1:"#c08a00", c2:"#141414", abbr:"LL", logo:"assets/logos/lumberjacks.svg", note:"3 games on film" },
    { id:"eagles10u", name:"Lakeland Lumberjacks", squad:"10U", c1:"#c08a00", c2:"#141414", abbr:"LL", logo:"assets/logos/lumberjacks.svg", note:"10U division · 1 game on film" },
    { id:"allstars",  name:"Polk All-Stars",  squad:"12U", c1:"#7c3aed", c2:"#2e1065", abbr:"PA", logo:"assets/logos/allstars.svg", note:"tournament squad · 1 game in editing" }
  ],
  team(){ const id=(FR.me.parent&&FR.me.teamId)||localStorage.getItem('fr_team')||FR.me.teamId||'eagles12u'; const t=this.teams.find(t=>t.id===id)||this.teams[0]; return window.GFNBrand?GFNBrand.team(t):t; },
  setTeam(id){ localStorage.setItem('fr_team',id); location.reload(); },
  setKid(slug){ localStorage.setItem('gfn_kid',slug); location.reload(); },

  crest(t,size){ if(t.logo) return `<svg viewBox="0 0 100 100" style="width:${size}px;height:${size}px"><circle cx="50" cy="50" r="46" fill="#f7f8fb" stroke="${t.c1}" stroke-width="5"/><image href="${t.logo}" x="10" y="10" width="80" height="80"/></svg>`;
    return `<svg viewBox="0 0 100 100" style="width:${size}px;height:${size}px"><defs><linearGradient id="sw${t.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.c1}"/><stop offset="1" stop-color="${t.c2}"/></linearGradient></defs><path d="M50 3 L92 17 V52 C92 79 73 93 50 98 C27 93 8 79 8 52 V17 Z" fill="url(#sw${t.id})" stroke="#fff" stroke-width="4"/><text x="50" y="62" text-anchor="middle" font-family="Anton,Arial Narrow,Impact,sans-serif" font-size="32" fill="#fff">${t.abbr}</text></svg>`; },

  icons: {
    home:'<svg viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/></svg>',
    film:'<svg viewBox="0 0 24 24"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M7 4.5v15M17 4.5v15M2.5 9.5H7M2.5 14.5H7M17 9.5h4.5M17 14.5h4.5"/><path d="M10.5 9.8l4 2.2-4 2.2z"/></svg>',
    reel:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="7" r="1.4"/><circle cx="12" cy="17" r="1.4"/><circle cx="7" cy="12" r="1.4"/><circle cx="17" cy="12" r="1.4"/><path d="M20 20l2.5 2.5"/></svg>',
    profile:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.5-3.8 4.2-5.5 7.5-5.5s6 1.7 7.5 5.5"/></svg>',
    plays:'<svg viewBox="0 0 24 24"><path d="M4 6h11M4 11h11M4 16h7"/><path d="M17 14.5l4 2.5-4 2.5z"/><path d="M19 4.5c-1.2-1.3-3.2-.6-3.2 1.1 0 1.6 3.2 3.4 3.2 3.4s3.2-1.8 3.2-3.4c0-1.7-2-2.4-3.2-1.1z" transform="translate(-1 0) scale(.95)"/></svg>',
    parent:'<svg viewBox="0 0 24 24"><circle cx="8.5" cy="7.5" r="3"/><circle cx="16.5" cy="9.5" r="2.3"/><path d="M3 20c.8-3.6 3-5.5 5.5-5.5S13.2 16.4 14 20"/><path d="M14.5 15.2c.6-.5 1.3-.7 2-.7 2 0 3.5 1.6 4 4.5"/></svg>',
    board:'<svg viewBox="0 0 24 24"><path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>',
    fund:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M15 9.2c-.6-.9-1.7-1.4-3-1.4-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.4 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.6-3.1-1.6M12 6v1.8M12 16.4V18"/></svg>',
    coach:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8M12 18v3"/><path d="M7 13.5l3-3 2.5 2 4-4.5"/><circle cx="16.5" cy="8" r="0.5"/></svg>'
  },

  notifs: [
    { i:"📝", unread:1, t:"<b>New homework from Coach Mike:</b> Kick return — count the blockers who held their man.", s:"due Fri · 1h ago · <a href='plays.html#homework'>open →</a>" },
    { i:"🏷️", unread:0, t:"<b>You were tagged</b> in Play 22 — Kick return +18.", s:"vs Rams · 1d ago · it can go on your reel" },
    { i:"❓", unread:1, t:"<b>Coach Mike asked on Play 14:</b> \"What hole should we hit here?\"", s:"vs Rams · 3h ago · <a href='film-room.html'>answer in the film room →</a>" },
    { i:"💬", unread:1, t:"<b>@DeShawn tagged you</b> on Play 15: \"that cut was nasty 🔥\"", s:"vs Rams · 5h ago" },
    { i:"🎞️", unread:1, t:"<b>Fresh film:</b> vs Auburndale Rams — 64 cuts ready.", s:"1d ago · parents notified too" },
    { i:"⭐", unread:1, t:"<b>John Smith</b> (your uncle) started following you.", s:"2d ago" },
    { i:"📌", unread:0, t:"<b>Coach note:</b> \"@RunningBacks watch your landmarks on 14 before Tuesday.\"", s:"2d ago" }
  ],

  /* the parent's copy of the same alerts — in their own words (they get these in the app + email) */
  parentNotifs: [
    { i:"📝", unread:1, t:"<b>Zach has new homework</b> from Coach Mike — due Friday.", s:"1h ago · <a href='parent.html#week'>see it →</a>" },
    { i:"⏰", unread:1, t:"<b>Zach hasn't done 1 homework yet</b> — “Kick return: count the blockers…” is due Fri. Please remind them.", s:"today · <a href='parent.html#week'>📲 remind Zach →</a>" },
    { i:"🔭", unread:1, t:"<b>A verified scout replied</b> about Zach — Kathleen HS summer camp.", s:"8:05 AM · <a href='parent.html#inbox'>open →</a> · Zach hasn't been told" },
    { i:"🗓️", unread:1, t:"<b>Film session Tuesday 6:30 PM</b> — added to the team calendar.", s:"3h ago · <a href='parent.html#week'>calendar →</a>" },
    { i:"🏷️", unread:0, t:"<b>Zach was tagged</b> in Play 22 — Kick return +18.", s:"1d ago · on Zach's public profile" },
    { i:"🎞️", unread:0, t:"<b>New game film is up</b> — vs Auburndale Rams.", s:"1d ago · Zach can review it in the Film Room" }
  ],

  /* who is holding the phone: a family account is used by the player AND the parent.
     Demo: a switch. Phase 1: the player signs in on their own phone; the parent's login opens parent mode. */
  mode(){ const me=FR.me; if(me.coach) return 'coach'; if(!me.parent) return 'kid';
    if(/[?&]as=parent\b/.test(location.search)) localStorage.setItem('gfn_fr_mode','parent'); // came in from "Parent page" on the account
    return localStorage.getItem('gfn_fr_mode')||'kid'; },
  /* the sample teams this app has film for. A team we set up for real has its film on the store site (watch.html) for now. */
  sample(id){ return /^(eagles12u|eagles10u|storm12u|rams10u|allstars|cardinals12u)$/.test(id||''); },
  realTeam(){ const u=window.GFNAcct&&GFNAcct.user(); if(!u || (window.GFNDemo&&GFNDemo.on())) return null;
    if(FR.me.parent) return this.sample(FR.me.teamId) ? null : { id:FR.me.teamId, kid:FR.me.name, family:true };
    const co=(u.coachOf||[]).filter(Boolean); return u.role==='coach' && co.length && !co.some(id=>this.sample(id)) ? { id:co[0], coach:true } : null; },
  /* live, real team: send them to their real film instead of showing another team's sample film */
  handoff(R){
    const app='https://app.mygamefilmnow.com/', first=GFN_esc(String(R.kid||'').split(' ')[0]||'Your player');
    document.title='Your team\'s film — GameFilmNow';
    document.body.innerHTML=`<main class="fr-gate"><div class="fr-gate-card">
      <a class="fr-brand" href="${app}index.html" style="justify-content:center"><span class="rec-dot"></span>Film<small>Room</small></a>
      ${R.coach ? `<h1>Your team's film is one tap away</h1>
        <p>Send in film, check it and post it for <b id="hoTeam">your team</b> from your film page.</p>
        <a class="btn btn-primary btn-lg btn-block" href="${app}film.html">Open my team's film</a>
        <a class="btn btn-ghost btn-block" style="margin-top:.5rem" href="${app}coach.html">Coach tools</a>`
      : `<h1>${first}'s film is on your account</h1>
        <p>Every game <b id="hoTeam">your team</b> posts shows up there, cut play by play. Watch on your phone, laptop or TV.</p>
        <a class="btn btn-primary btn-lg btn-block" href="${app}watch.html">Watch the team's film</a>
        <a class="btn btn-ghost btn-block" style="margin-top:.5rem" href="${app}account.html#players">My Players</a>`}
      <p style="margin-top:1rem;font-size:.86rem"><a href="${app}academy.html#watch-parent" data-walk="parent">▶ Watch how it works</a> · <a href="${app}help.html">Get help</a></p>
      <p class="fr-gate-safe">This player app (homework, reels and the team board) isn't switched on for your team yet. Your film doesn't need it.</p>
    </div></main>`;
    if(window.GFNLinks) GFNLinks.rewrite(document.body);
    /* the team's real name, if we can get it */
    try{ fetch((window.GFNApi?GFNApi.base:'/api')+'/film?status=1').then(r=>r.ok?r.json():null).then(j=>{ const t=j&&(j.teams||[]).find(x=>x.id===R.id), el=document.getElementById('hoTeam'); if(t&&el) el.textContent=(t.name+' '+(t.squad||'')).trim(); },()=>{}); }catch(e){}
  },
  setMode(m){ localStorage.setItem('gfn_fr_mode',m); location.href = m==='parent' ? 'parent.html' : 'index.html'; },

  /* The Film Room opens only for accounts with access: an ACTIVE Player Pass
     (season or tournament), a coach, or staff. Everyone else gets this screen. */
  gate(A){
    const here=(location.pathname.split('/').pop()||'index.html')+location.search;
    const wait=A.signedIn && GFNAcct.myPlayers ? GFNAcct.myPlayers().find(p=>p.status!=='active') : null; // pass is on, form not signed yet
    document.title='Film Room — GameFilmNow';
    document.body.innerHTML=`<div class="demo-banner">Demo. This is the player app.</div>
    <main class="fr-gate"><div class="fr-gate-card">
      <a class="fr-brand" href="https://start.mygamefilmnow.com/index.html" style="justify-content:center"><span class="rec-dot"></span>Film<small>Room</small></a>
      ${A.signedIn ? `
${wait ? `
        <h1>One thing left: your OK</h1>
        <p>The Player Pass is on. Sign the permission form (two minutes) and the film opens.</p>
        <a class="btn btn-primary btn-lg btn-block" href="https://app.mygamefilmnow.com/consent.html?p=${encodeURIComponent(wait.slug)}">Sign the permission form</a>` : `
        <h1>This app is for players and coaches</h1>
        <p>Your account is all you need to watch games. If your kid is on a team, add them and a <b>Player Pass</b> opens their film.</p>
        <a class="btn btn-primary btn-lg btn-block" href="https://app.mygamefilmnow.com/account.html#addplayer">Add my player</a>
        <a class="btn btn-ghost btn-block" style="margin-top:.5rem" href="https://app.mygamefilmnow.com/index.html">Watch games in the store</a>`}
        <p style="margin-top:1rem;font-size:.86rem"><a href="https://app.mygamefilmnow.com/academy.html#watch-parent" data-walk="parent">▶ Watch how it works</a></p>`
      : `
        <h1>The player app</h1>
        <p>For players and coaches on a GameFilmNow team. A parent turns it on for their player.</p>
        <a class="btn btn-primary btn-lg btn-block" href="https://app.mygamefilmnow.com/account.html?signin=1&return=${encodeURIComponent(here)}">Sign in</a>`}
      ${window.GFNDemo&&GFNDemo.on()?`<div class="gd-skip"><span>🚧 Demo — skip sign-in</span><button onclick="GFNDemo.here('player')">🏈 Player (Zach)</button><button onclick="GFNDemo.here('parent')">👪 Parent (Maria)</button><button onclick="GFNDemo.here('coach')">📋 Coach Mike</button></div>`:''}
      <p class="fr-gate-safe">🛡️ Kid-safe by design: parent consent before any player access, every message goes to the parent, no open chat.</p>
    </div></main>`;
  },

  mount(active, opts){
    const A = window.GFNAcct ? GFNAcct.access() : { filmRoom:true };
    if(!A.filmRoom && !(opts && opts.public)){
      this.gate(A);
      window.onerror = () => true; // the page's own scripts no longer have their elements — keep the console quiet
      return false;
    }
    const R=this.realTeam();
    if(R && !(opts && opts.public)){ this.handoff(R); window.onerror = () => true; return false; }
    document.documentElement.classList.add('fr-shell');
    if(window.GFNBrand) GFNBrand.paint(this.team().id,'room');
    if(FR.me.parent) document.documentElement.classList.add('has-mode');
    const t=this.team();
    const me=FR.me;
    const mode=this.mode(), kidFirst=(me.name||'Zach').split(' ')[0], parFirst=(me.parent||'Parent').split(' ')[0];
    const prof=['profile','Profile','profile.html?p='+(me.slug||'zach-riddle')];
    const fund=['fund','Fund','fundraiser.html'];
    const tabs = mode==='parent' ? [['parent','Home','parent.html'],fund,prof]
      : mode==='coach' ? [['home','Home','index.html'],['film','Film','film-room.html'],['board','Board','board.html'],['plays','Plays','plays.html'],fund,['coach','Coach','coach.html']]
      : [['home','Home','index.html'],['film','Film','film-room.html'],['board','Board','board.html'],['plays','My Plays','plays.html'],['reel','Reel','highlights.html'],fund,prof];
    if(mode!=='coach' && A.coach) tabs.push(['coach','Coach','coach.html']);
    /* phones: 4 main tabs + More (the sidebar on bigger screens shows them all) */
    const MORE = mode==='coach' ? ['board','plays'] : ['board','plays','profile','coach'];
    /* parents don't get film review or the team board; players don't get the parent page */
    const parentBlocked = mode==='parent' && ['home','film','plays','reel','board'].includes(active);
    if(mode==='parent' && active==='home'){ location.replace('parent.html'); return false; }
    const kidBlocked = mode==='kid' && active==='parent';
    try{ const sh=JSON.parse(localStorage.getItem('gfn_scout_threads')||'[]').filter(x=>x.shared&&x.slug===me.slug);
      if(mode==='kid') sh.forEach(x=>{ if(!this.notifs.some(n=>n.sid===x.id)) this.notifs.unshift({ sid:x.id, i:'🎉', unread:1, t:'<b>'+GFN_esc(parFirst)+' shared some good news:</b> '+GFN_esc(window.GFNScoutMsg?GFNScoutMsg.kidNote(x).replace(/^🎉 /,''):'a coach watched your plays and reached out! Ask your parent for the details.'), s:'from your parent · just now' }); }); }catch(e){}
    const notifs = mode==='parent' ? this.parentNotifs : this.notifs.map(n=>Object.assign({},n,{ s:n.s+(me.parent&&!n.sid?' · 👪 '+GFN_esc(parFirst)+' gets it too':'') }));
    this.notifs = notifs;
    const unread=notifs.filter(n=>n.unread).length;
    const el=document.createElement('div');
    el.innerHTML=`
    <div class="demo-banner">Demo. This is the player app${GFNAcct.user()?', and you\'re '+GFN_esc(mode==='parent'?parFirst:GFNAcct.user().role==='coach'?GFNAcct.user().name:kidFirst):''}.</div>
    <header class="fr-top">
      <button class="team-pill" id="teamPill" aria-label="Switch team">
        <span class="tp-crest">${this.crest(t,30)}</span>
        <span><b>${me.kids&&me.kids.length>1?GFN_esc(me.name.split(' ')[0])+' · '+t.name:t.name}</b><small>${t.squad} · tap to switch${me.kids&&me.kids.length>1?' player':''}</small></span>
        <span class="tp-chev">▼</span>
      </button>
      <span class="fr-spacer"></span>
      <a class="fr-brand" href="index.html"><span class="rec-dot"></span>Film<small>Room</small></a>
      <span class="fr-spacer"></span>
      ${mode==='kid'?'<button class="fr-bell fr-ask" id="frAsk" aria-label="Ask Coach" title="Ask Coach">🧢</button>':''}
      <button class="fr-bell" id="frBell" aria-label="Notifications">🔔${unread?`<span class="dot">${unread}</span>`:''}</button>
      <button class="fr-me" id="frMe" type="button" aria-label="You">${me.photo?`<img src="${me.photo}" alt="">`:me.initials}</button>
    </header>

    ${me.parent?`<div class="fr-mode" role="group" aria-label="Who is using the app"><span>Using the app as</span><button data-mode="kid" class="${mode==='kid'?'on':''}">👤 ${GFN_esc(kidFirst)} <small>player</small></button><button data-mode="parent" class="${mode==='parent'?'on':''}">👪 ${GFN_esc(parFirst)} <small>parent</small></button></div>`:''}
    <nav class="fr-tabs" aria-label="App">
      ${tabs.map(([k,label,href])=>`<a class="fr-tab ${k===active?'on':''} ${MORE.includes(k)&&tabs.length>5?'fr-x':''}" href="${href}" ${k===active?'aria-current="page"':''}>${this.icons[k]}${label}</a>`).join('')}
      ${tabs.length>5?`<button class="fr-tab fr-more ${MORE.includes(active)?'on':''}" type="button" id="frMore" aria-label="More" aria-expanded="false"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>More</button>
      <div class="fr-morebox" id="frMoreBox" hidden>${tabs.filter(t=>MORE.includes(t[0])).map(([k,label,href])=>`<a href="${href}" class="${k===active?'on':''}">${this.icons[k]}${label}</a>`).join('')}</div>`:''}
    </nav>

    <div class="fr-sheet-back" id="sheetBack"></div>
    <div class="fr-sheet" id="notifSheet" role="dialog" aria-label="Notifications">
      <div class="grab"></div>
      <div class="fr-sheet-head"><h3>Notifications</h3><button data-close aria-label="Close">✕</button></div>
      <div class="fr-sheet-body">
        ${notifs.map(n=>`<div class="notif ${n.unread?'unread':''}"><div class="notif-icon">${n.i}</div><div>${n.t}<small>${n.s}</small></div></div>`).join('')}
        <p style="padding:.9rem 1.2rem;font-size:.75rem;color:var(--muted)">${mode==='parent'?`🛡️ You get everything ${GFN_esc(kidFirst)} gets — in the app and by email — plus scout and account messages. Film review and the team board stay with the players.`:`🛡️ You get a push in the app${me.parent?'; '+GFN_esc(parFirst)+' gets the same alert in their app and email':'; emails go to your parent'} — never texts.`} <a href="${me.parent?'parent.html#notify':'profile.html?p='+(me.slug||'zach-riddle')+'#notify'}">⚙ Notification settings</a></p>
      </div>
    </div>
    <div class="fr-sheet" id="teamSheet" role="dialog" aria-label="Switch team">
      <div class="grab"></div>
      <div class="fr-sheet-head"><h3>Your Teams</h3><button data-close aria-label="Close">✕</button></div>
      <div class="fr-sheet-body">
        ${me.kids&&me.kids.length>1?`<p style="padding:.6rem 1.2rem 0;font-size:.75rem;color:var(--muted);font-weight:700;letter-spacing:.06em">YOUR PLAYERS</p>`+me.kids.map(k=>{ const kt=this.teams.find(x=>x.id===k.teamId)||t; return `<div class="sw-row" data-kid="${k.slug}"><span class="sw-crest">${this.crest(kt,40)}</span><span><b>${GFN_esc(k.name)} · #${k.num} ${k.pos}</b><small>${GFN_esc(k.team)}</small></span>${k.slug===me.slug?'<span class="on-badge">CURRENT</span>':''}</div>`; }).join('')+`<p style="padding:.6rem 1.2rem 0;font-size:.75rem;color:var(--muted)">Each player has their own Film Room, homework and Top 20 — you see both.</p>`:''}
        ${me.kids&&me.kids.length>1?'':this.teams.map(x=>`<div class="sw-row" data-team="${x.id}"><span class="sw-crest">${this.crest(x,40)}</span><span><b>${x.name} ${x.squad}</b><small>${x.note}</small></span>${x.id===t.id?'<span class="on-badge">CURRENT</span>':''}</div>`).join('')}
        <p style="padding:.9rem 1.2rem;font-size:.75rem;color:var(--muted)">Added to a new team? It shows up here as soon as your coach adds you to the roster.</p>
      </div>
    </div>
    <div class="fr-sheet" id="meSheet" role="dialog" aria-label="You">
      <div class="grab"></div>
      <div class="fr-sheet-head"><h3>${GFN_esc(mode==='parent'?(me.parent||'You'):me.name||'You')}</h3><button data-close aria-label="Close">✕</button></div>
      <div class="fr-sheet-body fr-mine">
        ${mode==='kid'?`<a href="profile.html?p=${me.slug||'zach-riddle'}">My profile</a><a href="plays.html">My plays</a>`:mode==='parent'?`<a href="parent.html#privacy">Privacy and pass</a><a href="https://app.mygamefilmnow.com/account.html">Account, devices and receipts <small>opens the store</small></a>`:`<a href="coach.html">Film Booth</a><a href="https://app.mygamefilmnow.com/coach.html">Schedule, film and fans <small>opens coach tools</small></a>`}
        ${me.parent?`<button type="button" data-mode="${mode==='kid'?'parent':'kid'}">${mode==='kid'?'Hand it to '+GFN_esc(parFirst)+' (parent view)':'See what '+GFN_esc(kidFirst)+' sees'}</button>`:''}
        <button type="button" id="frOut">Sign out</button>
      </div>
    </div>
    <div class="fr-shutter"><span class="fl"></span></div>`;
    document.body.prepend(el);
    el.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{ if(b.dataset.mode!==mode) FRShell.setMode(b.dataset.mode); });
    if(parentBlocked || kidBlocked){
      const main=document.querySelector('main'); if(main) main.innerHTML=`<div class="fr-page"><div class="container"><div class="fr-block">
        ${parentBlocked?`<div class="fb-ic">🎬</div><h1>Film review is ${GFN_esc(kidFirst)}'s space</h1>
          <p>Parents don't see the team's play-by-play film, homework answers or the team board — that's for players and coaches. You still get every heads-up: homework that isn't done, coach notes, the calendar and scout messages.</p>
          <div class="fb-acts"><a class="btn btn-primary" href="parent.html">Go to your parent home</a><button class="btn btn-ghost" data-mode2="kid">Switch to ${GFN_esc(kidFirst)}'s view</button></div>`
        :`<div class="fb-ic">👪</div><h1>This page is for ${GFN_esc(parFirst)}</h1><p>The parent page has scout messages, privacy and pass settings. Ask your parent to open it on their phone.</p>
          <div class="fb-acts"><a class="btn btn-primary" href="index.html">Back to Home</a><button class="btn btn-ghost" data-mode2="parent">${window.GFNDemo&&GFNDemo.on()?'Demo: switch to '+GFN_esc(parFirst):'I\'m '+GFN_esc(parFirst)+': open my page'}</button></div>`}
      </div></div></div>`;
      document.querySelectorAll('[data-mode2]').forEach(b=>b.onclick=()=>FRShell.setMode(b.dataset.mode2));
      window.onerror=()=>true;
    }

    /* sheets */
    const back=document.getElementById('sheetBack');
    const open=id=>{ back.classList.add('open'); document.getElementById(id).classList.add('open'); };
    const closeAll=()=>{ back.classList.remove('open'); document.querySelectorAll('.fr-sheet').forEach(s=>s.classList.remove('open')); };
    document.getElementById('frBell').onclick=()=>open('notifSheet');
    document.getElementById('frMe').onclick=()=>open('meSheet');
    document.getElementById('frOut').onclick=()=>{ GFNAcct.signOut(); location.href='index.html'; };
    const ak=document.getElementById('frAsk'); if(ak) ak.onclick=()=>{ if(window.GFNAskCoach) return GFNAskCoach.open(); const sc=document.createElement('script'); sc.src='assets/askcoach.js'; sc.onload=()=>GFNAskCoach.open(); document.head.appendChild(sc); };
    const mb=document.getElementById('frMore'); if(mb){ const box=document.getElementById('frMoreBox'); mb.onclick=e=>{ e.stopPropagation(); box.hidden=!box.hidden; mb.setAttribute('aria-expanded',String(!box.hidden)); document.documentElement.classList.toggle('fr-more-open',!box.hidden); }; document.addEventListener('click',e=>{ if(!box.hidden&&!box.contains(e.target)){ box.hidden=true; document.documentElement.classList.remove('fr-more-open'); } }); }
    document.getElementById('teamPill').onclick=()=>open('teamSheet');
    back.onclick=closeAll;
    document.querySelectorAll('[data-close]').forEach(b=>b.onclick=closeAll);
    document.querySelectorAll('.sw-row').forEach(r=>r.onclick=()=>{ if(r.dataset.kid){ if(r.dataset.kid!==me.slug) FRShell.setKid(r.dataset.kid); else closeAll(); return; } const id=r.dataset.team; if(id!==t.id) FRShell.setTeam(id); else closeAll(); });
    addEventListener('keydown',e=>{ if(e.key==='Escape') closeAll(); });

    /* shutter transitions between app pages */
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(!reduced){
      if(sessionStorage.getItem('fr_nav')){
        sessionStorage.removeItem('fr_nav');
        document.documentElement.classList.add('entering');
        setTimeout(()=>document.documentElement.classList.remove('entering'),650);
      }
      document.addEventListener('click',e=>{
        const a=e.target.closest('a[href]');
        if(!a) return;
        const h=a.getAttribute('href');
        if(!h||!h.endsWith('.html')&&!h.includes('.html?')) return;
        if(h.startsWith('http')) return;
        e.preventDefault();
        sessionStorage.setItem('fr_nav','1');
        document.documentElement.classList.add('leaving');
        setTimeout(()=>{ location.href=h; },300);
      });
    }
    if(parentBlocked || kidBlocked) return false;
  }
};
