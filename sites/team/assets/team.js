/* ============================================================
   GameFilmNow film room — demo data + shared behavior
   Logged-in demo user: Zach Riddle (#17 RB, Lumberjacks 12U)
   ============================================================ */
const FR = {
  /* who's using the Film Room — from the ONE account (assets/account.js).
     Player family → their activated player · Coach → the coach. */
  me: (function(){
    const TN={ eagles12u:"Lakeland Lumberjacks 12U", eagles10u:"Lakeland Lumberjacks 10U", storm12u:"Winter Haven Storm 12U", rams10u:"Auburndale Rams 10U", allstars:"Polk All-Stars 12U", "bartow-yellow-jackets-12u":"Bartow Yellow Jackets 12U" };
    const u = window.GFNAcct && GFNAcct.user();
    /* a family with more than one player: the parent picks which kid (team pill → Your players).
       Each kid is on their own: one can have this season's Film Room while another has only a tape
       (the Highlight Builder on its own, or a season that has ended). A tape kid keeps the Top 20 and the profile. */
    const TAPE = p => p.status==='builder' || p.status==='ended';
    const kids = u ? (u.players||[]).filter(p=>p.status==='active').concat((u.players||[]).filter(TAPE)) : [];
    const act = kids.find(p=>p.slug===localStorage.getItem('gfn_kid')) || kids[0];
    const tapeOnly = !!act && TAPE(act);
    const p = act && window.GFNPlayers && GFNPlayers.get(act.slug);
    if (p) return { name:p.name, num:p.num, pos:p.pos, team:TN[p.team]||p.teamName||p.team, teamId:p.team, initials:GFNPlayers.initials(p), slug:p.slug, photo:p.photo, parent:u.name, tapeOnly, ended:tapeOnly&&act.status==='ended',
      kids: kids.map(k=>{ const q=GFNPlayers.get(k.slug); return q && { slug:q.slug, name:q.name, num:q.num, pos:q.pos, teamId:q.team, team:TN[q.team]||q.teamName||q.team, tape:TAPE(k), ended:k.status==='ended' }; }).filter(Boolean) };
    if (u && (u.role==='coach'||u.role==='admin')) return { name:u.name, num:0, pos:'COACH', team:"Lakeland Lumberjacks 12U", initials:u.name.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase(), coach:true, slug:'zach-riddle' };
    return { name:"Zach Riddle", num:17, pos:"RB", team:"Lakeland Lumberjacks 12U", teamId:'eagles12u', initials:"ZR", slug:'zach-riddle', photo:'assets/players/zach-riddle.jpg' };
  })(),

  /* roster powers @mention search — every pick links to a profile */
  roster: (window.GFNPlayers ? GFNPlayers.team((window.GFNAcct && GFNAcct.user() && (GFNAcct.user().players||[]).length ? (((GFNAcct.user().players||[]).find(p=>p.slug===localStorage.getItem('gfn_kid'))||(GFNAcct.user().players||[]).filter(p=>p.status==='active')[0]||{}).team) : 0) || 'eagles12u').map(p=>({ name:p.name, num:p.num, pos:p.pos, slug:p.slug })) : [])
    .concat([{ name:"Coach Mike", num:0, pos:"COACH" }]),
  profileHref(p){ return p && p.slug && window.GFNPlayers && GFNPlayers.hasProfile(GFNPlayers.get(p.slug)) ? 'profile.html?p='+p.slug : null; },
  handle(p){ return '@'+p.name.replace(/\s+/g,''); },

  /* turn @Handles into clickable profile links */
  linkMentions(text){
    return text.replace(/@([A-Za-z][\w]*)/g, (m,h)=>{
      const p=this.roster.find(r=>r.name.replace(/\s+/g,'').toLowerCase()===h.toLowerCase());
      const href=this.profileHref(p);
      return p && href? `<a class="mention" href="${href}" title="${p.name}${p.num?' #'+p.num:''} · ${p.pos}">@${h}</a>` : `<span class="mention">@${h}</span>`;
    });
  },

  /* @mention popover: type @ in an input → live player search with
     position filter chips; click to insert, linked to their profile */
  attachMentions(input){
    const box=input.closest('.comment-box')||input.parentNode;
    let pop=null, posFilter='ALL';
    const positions=['ALL','QB','RB','WR','OL','LB','CB','COACH'];
    const close=()=>{ if(pop){pop.remove();pop=null;} };
    const token=()=>{ const m=input.value.slice(0,input.selectionStart??input.value.length).match(/@([\w]*)$/); return m?m[1]:null; };
    const render=()=>{
      const q=token();
      if(q===null){ close(); return; }
      const opts=FR.roster.filter(p=>(posFilter==='ALL'||p.pos===posFilter) && p.name.toLowerCase().includes(q.toLowerCase()));
      if(!pop){ pop=document.createElement('div'); pop.className='mention-pop'; box.appendChild(pop); }
      pop.innerHTML=
        `<div class="combo-filters">${positions.map(x=>`<button type="button" data-p="${x}" class="${x===posFilter?'on':''}">${x}</button>`).join('')}</div>`
        + (opts.length? opts.map((p,i)=>`<div class="mention-item" data-i="${i}">
            <span class="mi-num">${p.num||'C'}</span><span><b>${p.name}</b></span><small>${p.pos}</small></div>`).join('')
          : `<div class="combo-empty" style="padding:.8rem;color:var(--muted);font-size:.82rem;text-align:center">No players match</div>`);
      pop.querySelectorAll('.combo-filters button').forEach(b=>b.onmousedown=e=>{e.preventDefault();posFilter=b.dataset.p;render();});
      pop.querySelectorAll('.mention-item').forEach(el=>el.onmousedown=e=>{
        e.preventDefault(); const p=opts[+el.dataset.i];
        input.value=input.value.replace(/@[\w]*$/, FR.handle(p)+' ');
        close(); input.focus();
      });
    };
    input.addEventListener('input',render);
    input.addEventListener('keyup',e=>{ if(e.key==='Escape') close(); });
    input.addEventListener('blur',()=>setTimeout(close,180));
  },

  games: [
    { id:"g2", label:"vs Auburndale Rams 12U", date:"Jul 4", event:"Fall Season 2026", score:"W 21–14", plays:64, status:"ready", myTags:6 },
    { id:"g3", label:"vs Plant City Raiders 12U", date:"Jun 28", event:"WH Classic — Rd 2", score:"W 28–7", plays:71, status:"ready", myTags:9 },
    { id:"g7", label:"vs Kathleen Chiefs 12U", date:"Jun 27", event:"WH Classic — Rd 1", score:"W 20–13", plays:58, status:"ready", myTags:4 },
    { id:"g5", label:"vs Mulberry Panthers 12U", date:"Jul 5", event:"Fall Season 2026", score:"W 14–6", plays:0, status:"editing", myTags:0 }
  ],

  plays: [
    { n:12, label:"1st & 10 — Inside run", likes:4, comments:1, coachQ:false, taggedMe:false },
    { n:13, label:"2nd & 7 — Screen left", likes:7, comments:2, coachQ:false, taggedMe:true },
    { n:14, label:"2nd & 6 — 44 Lead", likes:8, comments:3, coachQ:true, taggedMe:false },
    { n:15, label:"44 Sweep — TD! 🏈", likes:22, comments:9, coachQ:false, taggedMe:true },
    { n:16, label:"Kickoff coverage", likes:2, comments:1, coachQ:false, taggedMe:false },
    { n:17, label:"1st & 10 — Play action", likes:5, comments:0, coachQ:false, taggedMe:false }
  ],

  /* per-game plays come from the play library (assets/plays.js) */
  playsFor(gid){
    if(!window.GFNPlays) return this.plays;
    const list=GFNPlays.forGame(gid||'g2'); if(!list.length) return this.plays;
    const me=this.me.slug||'zach-riddle', st=GFNPlays.st(me);
    return list.map(p=>Object.assign({}, p, { taggedMe:GFNPlays.isTagged(p,me,st) }));
  },

  parentName(){ const n=this.me.parent; return n ? n.split(' ')[0] : 'Mom'; },
  parentLabel(){ return this.me.parent ? this.me.parent+' (parent)' : 'Maria Riddle (mom)'; },

  state(k,d){ try{ return JSON.parse(localStorage.getItem('fr_'+k)) ?? d; }catch(e){ return d; } },
  save(k,v){ localStorage.setItem('fr_'+k, JSON.stringify(v)); },

  header(active, who){
    who = who || { initials:this.me.initials, name:this.me.name, bell:4 };
    return `<div class="demo-banner">🚧 DEMO — GFN Scout is a separate product with its own verified access. Players &amp; coaches use the Film Room app.</div>
    <header class="site-header"><div class="container nav">
      <a class="logo" href="index.html"><span class="logo-mark">▶</span>GameFilm<small style="color:var(--gold)">Now</small>&nbsp;<span class="logo-suffix" style="font-weight:600;color:var(--muted);font-size:.8rem">SCOUT</span></a>
      <button class="nav-toggle" aria-label="Menu" style="color:var(--ink)" onclick="document.querySelector('.nav-links').classList.toggle('open')">☰</button>
      <nav class="nav-links">
        <a href="scout.html" class="active">Scout Desk</a>
        <a href="https://app.mygamefilmnow.com/index.html">Player Profiles</a>
      </nav>
      <div class="nav-account">
        <a class="nav-bell" href="index.html#notifications" title="Notifications">🔔<span class="dot">${who.bell}</span></a>
        <a class="nav-avatar" href="https://app.mygamefilmnow.com/account.html" title="${who.name}">${who.initials}</a>
      </div>
    </div></header>`;
  },

  /* Kid-safe paywall: kids never enter a card. The purchase request goes to
     the PARENT, who approves on their own account/phone — then it unlocks. */
  paywallCheckout(title, sub, price, key, onDone){
    let back=document.getElementById('frModal');
    if(!back){ back=document.createElement('div'); back.id='frModal'; back.className='modal-back'; document.body.appendChild(back); }
    back.innerHTML=`<div class="modal">
      <div class="modal-head"><div><h3>${title}</h3><small>${sub}</small></div><button class="modal-x" onclick="document.getElementById('frModal').classList.remove('open')">✕</button></div>
      <div class="modal-body">
        <div class="summary-line"><span>${title}</span><span>$${price.toFixed(2)}</span></div>
        <div class="summary-line total"><span>Total</span><span>$${price.toFixed(2)}</span></div>
        <p style="font-size:.9rem;color:var(--muted);margin:1rem 0">You're signed in as a player, so this goes to your parent first — <b style="color:var(--ink)">${FR.parentLabel()}</b> gets a text + email to approve it. The moment she says yes, it unlocks right here.</p>
        <button class="btn btn-primary btn-block btn-lg" id="frAsk">Send request to ${FR.parentName()} 📲</button>
        <button class="btn btn-ghost btn-block demo-only" id="frSkip" style="margin-top:.5rem;border-style:dashed">🚧 Demo: skip the text — approve &amp; unlock now</button>
        <p class="stripe-note">🛡️ Kids never enter card details on GameFilmNow. Parents approve and pay from their own account.</p>
      </div></div>`;
    back.classList.add('open');
    const done=()=>{ FR.save(key,true); back.classList.remove('open'); if(onDone) onDone(); };
    back.querySelector('#frSkip').onclick=done;
    back.querySelector('#frAsk').onclick=()=>{
      back.querySelector('.modal-body').innerHTML=`<div style="text-align:center;padding:1rem 0">
        <div class="success-check">📲</div><h3>Request sent!</h3>
        <p style="color:var(--muted);font-size:.92rem;margin:.5rem 0 1.2rem">${FR.parentName()} just got the approval link. You'll get a notification the second they approve.</p>
        <button class="btn btn-primary btn-block" id="frApprove">Demo: simulate parent approving ✓</button></div>`;
      back.querySelector('#frApprove').onclick=done;
    };
  }
};
