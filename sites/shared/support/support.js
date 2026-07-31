/* ============================================================
   GameFilmNow — Live Support ("The Lens")            v1 · Phase 0
   ------------------------------------------------------------
   One drop-in line, works on start. / app. / team.:

       <script defer src="/shared/support/support.js"></script>

   The stylesheet is resolved relative to THIS file, so there is
   exactly one copy of the widget in the repo and one include line
   per page. No dependencies, no build step, no framework.

   Wiring seam: GFNSupport.init({ transport: 'demo' | 'webhook' |
   'ghl' | 'email' | {send(){}} }). Default is `demo` so the widget
   is clickable today. Every GoHighLevel touchpoint is marked GHL:.
   Full docs: docs/SUPPORT-CHAT.md
   ============================================================ */
(function () {
  'use strict';
  if (window.GFNSupport) return;                       // idempotent: never mount twice

  /* ---------- resolve our own directory, load the stylesheet ---------- */
  var SELF = (document.currentScript && document.currentScript.src) ||
             (document.querySelector('script[data-gfn-support]') || {}).src || '';
  var HREF = SELF ? new URL('support.css', SELF).href : 'support.css';
  var CSS = document.querySelector('link[data-gfn-support-css]');
  if (!CSS) {
    CSS = document.createElement('link');
    CSS.rel = 'stylesheet'; CSS.href = HREF; CSS.setAttribute('data-gfn-support-css', '');
    document.head.appendChild(CSS);
  }

  /* ============================================================
     CONFIG
     ============================================================ */
  var CFG = {
    transport: 'demo',           // 'demo' | 'webhook' | 'ghl' | 'email' | custom object
    endpoint: '',                // transport:'webhook'  → POST target (Phase 1 backend)
    ghlWebhook: '',              // transport:'ghl'      → GHL: inbound webhook URL
    ghlLocationId: '',           // GHL: sub-account id, echoed on the payload
    email: 'support@mygamefilmnow.com',
    smsBack: '(863) 555-0148',   // number we promise to text back from
    requireAuth: true,           // the owner's ask: no account, no message
    nudgeAfter: 18000,           // ms of idling before the proactive nudge slides out
    nudgeSnoozeDays: 7,
    nudgeText: null,             // {title, body} — overrides the per-page default
    maxAttachBytes: 1500000,
    hours: {
      tz: 'America/New_York',
      label: 'Mon–Fri 9a–7p · Sat 8a–8p · Sun 10a–4p ET',
      week: [[10, 16], [9, 19], [9, 19], [9, 19], [9, 19], [9, 19], [8, 20]] // index 0 = Sunday
    },
    onEvent: null                // (name, detail) => {}
  };
  if (window.GFN_SUPPORT) merge(CFG, window.GFN_SUPPORT);

  var TOPICS = [
    { id: 'team',   label: "I can't find my team" },
    { id: 'video',  label: "My video won't play" },
    { id: 'link',   label: 'I bought a stream, no link' },
    { id: 'refund', label: 'I need a refund' },
    { id: 'coach',  label: "I'm a coach — get my team on here" }
  ];

  var LS = 'gfn_support_v1', LS_USER = 'gfn_user', LS_ACCTS = 'gfn_accounts', LS_NUDGE = 'gfn_support_nudge';
  var REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
  var SESSION = 's_' + Math.random().toString(36).slice(2, 10);
  var T0 = Date.now();

  /* ============================================================
     TINY HELPERS
     ============================================================ */
  function merge(a, b) { for (var k in b) if (Object.prototype.hasOwnProperty.call(b, k)) a[k] = b[k]; return a; }
  function read(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* quota — non-fatal */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function qs(n) { return new URLSearchParams(location.search).get(n); }
  function clock(ts) { return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function initials(s) { return (String(s || 'You').trim().split(/\s+/).map(function (w) { return w[0]; }).join('') || 'Y').slice(0, 2).toUpperCase(); }
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(v).trim()); }

  /* ============================================================
     HOURS — evaluated in GFN's timezone, not the visitor's
     ============================================================ */
  function openNow() {
    try {
      var p = {}, parts = new Intl.DateTimeFormat('en-US', {
        timeZone: CFG.hours.tz, weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false
      }).formatToParts(new Date());
      parts.forEach(function (x) { p[x.type] = x.value; });
      var day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
      var w = CFG.hours.week[day < 0 ? new Date().getDay() : day];
      var h = (+p.hour % 24) + (+p.minute) / 60;
      return h >= w[0] && h < w[1];
    } catch (e) { return true; }
  }

  /* ============================================================
     CONTEXT CAPTURE — what support actually needs to solve it.
     Silently attached to every outbound message. This is the bit
     that kills the "what game? what did you buy?" back-and-forth.
     ============================================================ */
  var lastVideoError = null;
  document.addEventListener('error', function (e) {
    var t = e.target, tag = t && t.tagName;
    if (tag !== 'VIDEO' && tag !== 'AUDIO' && tag !== 'SOURCE') return;
    var m = tag === 'SOURCE' ? t.parentNode : t;
    lastVideoError = {
      src: (t.currentSrc || t.src || '').slice(0, 300),
      code: (m && m.error && m.error.code) || null,
      message: (m && m.error && m.error.message) || 'media element error',
      at: new Date().toISOString()
    };
  }, true);

  function site() {
    if (document.querySelector('.fr-tabs, .fr-top')) return 'team';
    if (document.querySelector('.app-nav')) return 'app';
    var h = location.hostname, p = location.pathname;
    if (/^team\./.test(h) || /\/team\//.test(p)) return 'team';
    if (/^app\./.test(h) || /\/app\//.test(p)) return 'app';
    if (/^start\./.test(h) || /\/start\//.test(p)) return 'start';
    return 'unknown';
  }

  function uaBits() {
    var u = navigator.userAgent, b = 'Unknown', o = 'Unknown';
    if (/Edg\//.test(u)) b = 'Edge'; else if (/OPR\//.test(u)) b = 'Opera';
    else if (/Chrome\//.test(u)) b = 'Chrome'; else if (/Firefox\//.test(u)) b = 'Firefox';
    else if (/Safari\//.test(u)) b = 'Safari';
    var mb = u.match(/(?:Edg|OPR|Chrome|Firefox|Version)\/([\d.]+)/); if (mb) b += ' ' + mb[1].split('.')[0];
    if (/iPhone|iPad|iPod/.test(u)) o = 'iOS ' + ((u.match(/OS (\d+)_/) || [])[1] || '');
    else if (/Android/.test(u)) o = 'Android ' + ((u.match(/Android ([\d.]+)/) || [])[1] || '');
    else if (/Mac OS X/.test(u)) o = 'macOS'; else if (/Windows/.test(u)) o = 'Windows';
    else if (/Linux/.test(u)) o = 'Linux';
    return { browser: b, os: o.trim() };
  }

  function buildContext() {
    var c = navigator.connection || {}, b = uaBits(), s = state;
    return {
      sessionId: SESSION,
      site: site(),
      url: location.href,
      path: location.pathname,
      title: document.title,
      referrer: document.referrer || null,
      topic: s.topic || null,
      /* ids lifted straight off the query string — the game/team the
         person is actually looking at when they hit the button */
      gameId: qs('id') || qs('game') || null,
      teamId: qs('team') || qs('squad') || null,
      playerId: qs('player') || null,
      eventId: qs('event') || qs('tournament') || null,
      filmRoomTeam: (function () { try { return localStorage.getItem('fr_team'); } catch (e) { return null; } })(),
      user: s.user ? { id: s.user.id, email: s.user.email, name: s.user.name } : null,
      /* demo store purchases; Phase 1 replaces with real entitlements */
      purchases: read('gfn_owned', []),
      browser: b.browser,
      os: b.os,
      userAgent: navigator.userAgent,
      language: navigator.language,
      screen: screen.width + 'x' + screen.height + ' @' + (window.devicePixelRatio || 1) + 'x',
      viewport: innerWidth + 'x' + innerHeight,
      connection: c.effectiveType ? (c.effectiveType + (c.downlink ? ' · ' + c.downlink + 'Mbps' : '') + (c.rtt ? ' · rtt ' + c.rtt + 'ms' : '')) : 'unknown',
      saveData: !!c.saveData,
      online: navigator.onLine,
      videoError: lastVideoError,
      timezone: (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone || null,
      localTime: new Date().toISOString(),
      pageDwellMs: Date.now() - T0,
      supportHoursOpen: openNow()
    };
  }

  /* ============================================================
     EVENTS — fire these into GHL automations later.
       support:opened · support:message_sent
       support:signup_started · support:signup_completed
     ============================================================ */
  function emit(name, detail) {
    detail = detail || {};
    try { document.dispatchEvent(new CustomEvent(name, { detail: detail, bubbles: true })); } catch (e) { }
    if (typeof CFG.onEvent === 'function') { try { CFG.onEvent(name, detail); } catch (e) { } }
    // GHL: a tag-manager / GHL tracking script can pick these up verbatim.
    if (window.dataLayer && window.dataLayer.push) window.dataLayer.push(merge({ event: name }, detail));
  }

  /* ============================================================
     TRANSPORTS
     Every adapter implements:  send(msg, context, cfg) -> Promise<
       { ok:boolean, replies?:[{text}], error?:string }>
     and optionally  signup(user, context, cfg) -> Promise<{ok}>
     ============================================================ */
  var Transports = {

    /* ---- (0) DEMO — canned replies so the template is clickable today ---- */
    demo: {
      label: 'Demo',
      signup: function () { return Promise.resolve({ ok: true }); },
      send: function (msg, ctx) {
        var open = ctx.supportHoursOpen;
        var byTopic = {
          team: "Let's find them. What town and age group do they play in? If a coach has already signed the team up they'll show in search — if not, I can send them an invite from here and you'll get an email the moment their first game is posted.",
          video: "Sorry about that. I can see you're on " + ctx.browser + " / " + ctx.os + (ctx.videoError ? " and the player did throw an error — I've got the details." : ".") + " First thing to try: refresh once. If it still won't play, tell me and I'll re-cut the file and reset your access — you won't pay again.",
          link: "You shouldn't have to chase that. I can see your purchases on this account, so I'm re-sending the watch link to your email and texting it to you now. It also lives permanently under My Games.",
          refund: "No problem, and no form. Tell me which game and I'll refund it — if the game was cancelled, the whole thing is refunded automatically and you'll see it back on your card in 3–5 business days.",
          coach: "Love it. Getting a team on GameFilmNow takes about 10 minutes: we set up your squad, add your schedule, and turn on streaming for the games you pick. Most teams use it as their season fundraiser. What's the team name and age group?"
        };
        var first = byTopic[ctx.topic] ||
          "Got it — thanks for the detail. I have your page, your device, and your purchase history right here, so I don't need to ask you for any of it.";
        var second = open
          ? "You're in the queue with a real person. Typical reply is under 5 minutes during game hours."
          : "We're off the field right now (" + CFG.hours.label + "). Your message is saved with your account — we'll text you back at the number on file first thing.";
        return new Promise(function (res) {
          setTimeout(function () { res({ ok: true, replies: [{ text: first }, { text: second, delay: 1400 }] }); }, 850);
        });
      }
    },

    /* ---- (a) GHL — GoHighLevel inbound webhook / conversations ----
       READY TO FILL. In GHL: Automation → Workflows → new workflow →
       trigger "Inbound Webhook" → copy the URL → GFNSupport.init({
         transport:'ghl', ghlWebhook:'<url>', ghlLocationId:'<id>' }).
       The workflow should: upsert the contact by email, apply tags,
       create a Conversation message, and notify you.
       Steps + tag conventions: docs/GHL-INTEGRATION.md §2. */
    ghl: {
      label: 'GoHighLevel',
      signup: function (user, ctx, cfg) {
        // GHL: contact upsert on account creation — tags `lead` + the
        // page's team/player ids so automations A/B/E can reach them.
        return post(cfg.ghlWebhook, {
          type: 'support_signup',
          locationId: cfg.ghlLocationId,
          email: user.email, firstName: (user.name || '').split(' ')[0], name: user.name,
          tags: ghlTags(ctx).concat(['support-chat']),
          source: 'GFN support chat',
          suppressNotifications: true,          // migration/quiet rule — no blast on create
          context: ctx
        });
      },
      send: function (msg, ctx, cfg) {
        // GHL: inbound message → Conversations. Reply comes back through
        // GHL (SMS/email), not through this widget, so no `replies` here.
        return post(cfg.ghlWebhook, {
          type: 'support_message',
          locationId: cfg.ghlLocationId,
          email: ctx.user && ctx.user.email,
          name: ctx.user && ctx.user.name,
          message: msg.text,
          attachment: msg.attachment || null,
          tags: ghlTags(ctx),
          customFields: {
            gfn_page: ctx.url, gfn_game_id: ctx.gameId || '', gfn_team_id: ctx.teamId || '',
            gfn_topic: ctx.topic || '', gfn_device: ctx.browser + ' / ' + ctx.os
          },
          context: ctx
        }).then(function (r) {
          return r.ok ? { ok: true, replies: [{ text: ackCopy(ctx) }] } : r;
        });
      }
    },

    /* ---- (b) WEBHOOK — generic POST for the Phase 1 backend ----
       Expects JSON back: { ok:true, replies:[{text}] } (replies optional). */
    webhook: {
      label: 'Webhook',
      signup: function (user, ctx, cfg) {
        return post(cfg.endpoint, { type: 'signup', user: user, context: ctx });
      },
      send: function (msg, ctx, cfg) {
        return post(cfg.endpoint, { type: 'message', message: msg, context: ctx })
          .then(function (r) {
            if (!r.ok) return r;
            return { ok: true, replies: (r.data && r.data.replies) || [{ text: ackCopy(ctx) }] };
          });
      }
    },

    /* ---- (c) EMAIL FALLBACK — no server at all; opens the mail client
       with the full context pre-filled so nothing is lost. ---- */
    email: {
      label: 'Email',
      signup: function () { return Promise.resolve({ ok: true }); },
      send: function (msg, ctx, cfg) {
        var body = msg.text + '\n\n— — — — —\nSent from the GameFilmNow support chat\n' +
          Object.keys(ctx).filter(function (k) { return k !== 'userAgent'; })
            .map(function (k) { return k + ': ' + JSON.stringify(ctx[k]); }).join('\n');
        var href = 'mailto:' + encodeURIComponent(cfg.email) +
          '?subject=' + encodeURIComponent('Support · ' + (ctx.topic || 'question') + ' · ' + (ctx.user ? ctx.user.email : '')) +
          '&body=' + encodeURIComponent(body.slice(0, 1800));
        try { window.open(href, '_blank'); } catch (e) { location.href = href; }
        return Promise.resolve({ ok: true, replies: [{ text: 'Your email app is open with everything filled in — hit send and we’ll pick it up from there.' }] });
      }
    }
  };

  function ghlTags(ctx) {
    // GHL: tag conventions from docs/GHL-INTEGRATION.md §1
    var t = ['lead', 'support'];
    if (ctx.teamId) t.push('team-' + ctx.teamId);
    if (ctx.playerId) t.push('player-' + ctx.playerId);
    if (ctx.topic) t.push('support-' + ctx.topic);
    return t;
  }
  function ackCopy(ctx) {
    return ctx.supportHoursOpen
      ? "Got it — a real person is on this. Typical reply is under 5 minutes during game hours."
      : "Got it. We're off the field right now (" + CFG.hours.label + ") — your message is saved and we'll text you back at " + CFG.smsBack + " first thing.";
  }
  function post(url, body) {
    if (!url) return Promise.resolve({ ok: false, error: 'no endpoint configured' });
    return fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), keepalive: true
    }).then(function (r) {
      return r.ok ? r.json().catch(function () { return {}; }).then(function (d) { return { ok: true, data: d }; })
                  : { ok: false, error: 'HTTP ' + r.status };
    }).catch(function (e) { return { ok: false, error: String(e && e.message || e) }; });
  }
  function transport() {
    var t = CFG.transport;
    if (t && typeof t === 'object' && typeof t.send === 'function') return t;
    return Transports[t] || Transports.demo;
  }

  /* ============================================================
     STATE
     ============================================================ */
  var saved = read(LS, {});
  var state = {
    open: false,
    pane: 'auth',
    user: read(LS_USER, null),
    thread: saved.thread || [],
    topic: saved.topic || null,
    unread: 0,
    draft: '',
    attachment: null,
    authStep: 'email',   // email → create | signin
    pending: null        // message stashed while the visitor signs up
  };
  function persist() {
    write(LS, {
      thread: state.thread.slice(-60).map(function (m) {
        var c = merge({}, m); if (c.attachment) c.attachment = { name: c.attachment.name, type: c.attachment.type, size: c.attachment.size };
        return c;
      }),
      topic: state.topic
    });
  }

  /* ============================================================
     DOM
     ============================================================ */
  var root, bubble, badge, ring, nudge, panel, shell, inner, deck, paneAuth, paneChat,
      log, ta, sendBtn, fileInput, attachedRow, statusEl, errEl, lastFocus = null;

  function chipRow(id) {
    return '<div class="gfns-chips" role="group" aria-label="Common questions" id="' + id + '">' +
      TOPICS.map(function (t) {
        return '<button type="button" class="gfns-chip" data-topic="' + t.id + '" aria-pressed="false">' + esc(t.label) + '</button>';
      }).join('') + '</div>';
  }

  function build() {
    root = el(
    '<div class="gfns" data-state="closed" data-pane="auth">' +
      /* ---------- proactive nudge ---------- */
      '<div class="gfns-nudge" role="status" aria-live="polite">' +
        '<button type="button" class="gfns-nudge-open"><b></b><span></span></button>' +
        '<button type="button" class="gfns-nudge-x" aria-label="Dismiss">&times;</button>' +
      '</div>' +

      /* ---------- the lens ---------- */
      '<button type="button" class="gfns-bubble" aria-expanded="false" aria-controls="gfns-panel" aria-label="Open support chat">' +
        '<span class="gfns-halo" aria-hidden="true"></span>' +
        '<span class="gfns-lens">' +
          '<svg class="gfns-ico gfns-ico--chat" viewBox="0 0 24 24" aria-hidden="true">' +
            '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.5 9.5 0 0 1-3.2-.5L3 21l1.7-4.6A8.3 8.3 0 0 1 3 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5Z"/>' +
            '<circle cx="12" cy="11.4" r="2.6"/>' +
          '</svg>' +
          '<svg class="gfns-ico gfns-ico--close" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
          '<span class="gfns-rec" aria-hidden="true"></span>' +
        '</span>' +
        '<span class="gfns-ring" aria-hidden="true"></span>' +
        '<span class="gfns-badge" hidden></span>' +
      '</button>' +

      /* ---------- panel ---------- */
      /* data-lenis-prevent: start. runs Lenis smooth-scroll, which would
         otherwise swallow wheel events inside the panel */
      '<div class="gfns-panel" id="gfns-panel" role="dialog" aria-modal="true" aria-labelledby="gfns-title" data-lenis-prevent hidden>' +
        '<div class="gfns-shell" aria-hidden="true"></div>' +
        '<div class="gfns-inner">' +
          '<header class="gfns-head">' +
            '<span class="gfns-head-mark" aria-hidden="true">' +
              '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
              '<rect x="2" y="6" width="13" height="12" rx="2"/><path d="M15 10.5 22 7v10l-7-3.5z"/></svg>' +
            '</span>' +
            '<span class="gfns-head-txt">' +
              '<h2 id="gfns-title">GameFilm Support</h2>' +
              '<span class="gfns-status"><i></i><span class="gfns-status-txt"></span></span>' +
            '</span>' +
            '<button type="button" class="gfns-min" aria-label="Minimize chat">' +
              '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6 6 6-6"/></svg>' +
            '</button>' +
          '</header>' +

          '<div class="gfns-deck">' +

            /* ===== pane 1 — the way in ===== */
            '<section class="gfns-pane gfns-auth gfns-stagger" aria-label="Sign in to start the chat">' +
              '<span class="gfns-eyebrow">● Live support</span>' +
              '<div class="gfns-step gfns-step-email on">' +
                '<h3>Let’s get this sorted.</h3>' +
                '<p class="gfns-why">Pick what’s going on, then tell us where to reach you. We save the chat to your account so you never lose the answer.</p>' +
                '<div>' + chipRow('gfns-chips-auth') + '</div>' +
                '<div class="gfns-field">' +
                  '<label class="gfns-label" for="gfns-email">Your email</label>' +
                  '<input class="gfns-input" id="gfns-email" type="email" name="email" autocomplete="email" inputmode="email" placeholder="you@email.com" enterkeyhint="go">' +
                '</div>' +
                '<button type="button" class="gfns-btn gfns-go-email">Continue</button>' +
                '<p class="gfns-fine">We only use this to answer you and re-send your watch links. No spam, ever.</p>' +
              '</div>' +

              '<div class="gfns-step gfns-step-create">' +
                '<button type="button" class="gfns-back">&larr; Back</button>' +
                '<h3>Nice to meet you.</h3>' +
                '<p class="gfns-why">Two seconds and your chat, your games, and your purchases all live in one place.</p>' +
                '<div class="gfns-field">' +
                  '<label class="gfns-label" for="gfns-name">First and last name</label>' +
                  '<input class="gfns-input" id="gfns-name" type="text" autocomplete="name" placeholder="Michael Quinn">' +
                '</div>' +
                '<div class="gfns-field">' +
                  '<label class="gfns-label" for="gfns-pass">Create a password</label>' +
                  '<input class="gfns-input" id="gfns-pass" type="password" autocomplete="new-password" placeholder="At least 8 characters" enterkeyhint="go">' +
                '</div>' +
                '<button type="button" class="gfns-btn gfns-go-create">Create account &amp; send</button>' +
                '<button type="button" class="gfns-alt gfns-to-signin">Already bought a game here? <u>Sign in instead</u></button>' +
              '</div>' +

              '<div class="gfns-step gfns-step-signin">' +
                '<button type="button" class="gfns-back">&larr; Back</button>' +
                '<h3>Welcome back.</h3>' +
                '<p class="gfns-why">Same account you use to watch games.</p>' +
                '<div class="gfns-field">' +
                  '<label class="gfns-label" for="gfns-email2">Email</label>' +
                  '<input class="gfns-input" id="gfns-email2" type="email" autocomplete="email" inputmode="email" placeholder="you@email.com">' +
                '</div>' +
                '<div class="gfns-field">' +
                  '<label class="gfns-label" for="gfns-pass2">Password</label>' +
                  '<input class="gfns-input" id="gfns-pass2" type="password" autocomplete="current-password" placeholder="Your password" enterkeyhint="go">' +
                '</div>' +
                '<button type="button" class="gfns-btn gfns-go-signin">Sign in &amp; continue</button>' +
                '<button type="button" class="gfns-alt gfns-to-create">New here? <u>Create an account</u></button>' +
              '</div>' +

              '<p class="gfns-err" role="alert"></p>' +
            '</section>' +

            /* ===== pane 2 — the conversation ===== */
            '<section class="gfns-pane gfns-chat" aria-label="Conversation">' +
              '<div class="gfns-log" role="log" aria-live="polite" aria-relevant="additions text" data-lenis-prevent></div>' +
              '<div class="gfns-composer">' +
                '<div class="gfns-attached"><img alt=""><b></b><button type="button" aria-label="Remove attachment">&times;</button></div>' +
                '<div class="gfns-row">' +
                  '<label class="gfns-icon-btn" tabindex="0" role="button" aria-label="Attach a screenshot">' +
                    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5 12.5 20a5 5 0 0 1-7-7l8.5-8.5a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.8 1.8 0 0 1-2.5-2.5l7.8-7.8"/></svg>' +
                    /* the label is the tab stop (it handles Enter/Space); the
                       input itself stays out of the tab order so there is one
                       stop, not two */
                    '<input type="file" accept="image/*" class="gfns-sr" tabindex="-1" aria-hidden="true">' +
                  '</label>' +
                  '<label class="gfns-sr" for="gfns-ta">Your message</label>' +
                  '<textarea class="gfns-ta" id="gfns-ta" rows="1" placeholder="Tell us what’s going on…" enterkeyhint="send"></textarea>' +
                  '<button type="button" class="gfns-icon-btn gfns-send" aria-label="Send message" disabled>' +
                    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h13M12 5l7 7-7 7"/></svg>' +
                  '</button>' +
                '</div>' +
                '<p class="gfns-foot"><span class="gfns-foot-hours"></span><span class="gfns-foot-who"></span></p>' +
              '</div>' +
            '</section>' +

          '</div>' +
        '</div>' +
      '</div>' +
    '</div>');

    document.body.appendChild(root);
    bubble = root.querySelector('.gfns-bubble');
    badge = root.querySelector('.gfns-badge');
    ring = root.querySelector('.gfns-ring');
    nudge = root.querySelector('.gfns-nudge');
    panel = root.querySelector('.gfns-panel');
    shell = root.querySelector('.gfns-shell');
    inner = root.querySelector('.gfns-inner');
    deck = root.querySelector('.gfns-deck');
    paneAuth = root.querySelector('.gfns-auth');
    paneChat = root.querySelector('.gfns-chat');
    log = root.querySelector('.gfns-log');
    ta = root.querySelector('.gfns-ta');
    sendBtn = root.querySelector('.gfns-send');
    fileInput = root.querySelector('input[type=file]');
    attachedRow = root.querySelector('.gfns-attached');
    statusEl = root.querySelector('.gfns-status');
    errEl = root.querySelector('.gfns-err');
  }

  /* ============================================================
     CHROME CLEARANCE — never sit on top of team.'s bottom tab bar
     ============================================================ */
  function fitFloor() {
    var floor = 20, bars = document.querySelectorAll('.fr-tabs, [data-gfn-bottom-bar]');
    for (var i = 0; i < bars.length; i++) {
      var b = bars[i], cs = getComputedStyle(b);
      if (cs.position !== 'fixed' || cs.display === 'none') continue;
      var r = b.getBoundingClientRect();
      // a bottom bar spans the viewport and touches the floor; the ≥940px
      // left rail does neither, so it correctly scores no offset.
      if (r.bottom >= innerHeight - 2 && r.width > innerWidth * 0.6 && r.height > 20) {
        floor = Math.max(floor, Math.round(r.height) + 14);
      }
    }
    root.style.setProperty('--gfns-floor', floor + 'px');
  }

  /* ============================================================
     THE SHUTTER — FLIP morph from the bubble's own corner
     ============================================================ */
  var morphing = null;
  function morph(dir) {
    var br = bubble.getBoundingClientRect(), pr = panel.getBoundingClientRect();
    if (!pr.width) return null;
    var sx = br.width / pr.width, sy = br.height / pr.height;
    var from = 'translate(' + (br.left - pr.left) + 'px,' + (br.top - pr.top) + 'px) scale(' + sx + ',' + sy + ')';
    // at that scale a 50% radius renders exactly as the bubble's circle
    var a = [{ transform: from, borderRadius: '50%' }, { transform: 'none', borderRadius: '20px' }];
    if (dir === 'out') a.reverse();
    shell.style.willChange = 'transform, border-radius';
    var anim = shell.animate(a, {
      duration: REDUCED.matches ? 1 : (dir === 'out' ? 240 : 420),
      easing: dir === 'out' ? 'cubic-bezier(.4,0,1,1)' : 'cubic-bezier(.2,1.1,.3,1)',
      fill: 'both'
    });
    anim.finished.then(function () { shell.style.willChange = ''; }).catch(function () { });
    return anim;
  }

  function open(topic) {
    if (state.open) { if (topic) pickTopic(topic); return; }
    state.open = true;
    lastFocus = document.activeElement;
    if (topic) pickTopic(topic);
    hideNudge(true);

    panel.hidden = false;
    root.dataset.state = 'open';
    bubble.setAttribute('aria-expanded', 'true');
    bubble.setAttribute('aria-label', 'Minimize support chat');
    if (!REDUCED.matches) { ring.classList.remove('go'); void ring.offsetWidth; ring.classList.add('go'); }
    morphing = morph('in');

    setUnread(0);
    // the auth step only exists to gate the send; with requireAuth off it
    // would just be a pointless wall in front of the conversation
    goPane((state.user || !CFG.requireAuth) ? 'chat' : 'auth', true);
    document.addEventListener('keydown', onKey, true);
    emit('support:opened', { topic: state.topic, signedIn: !!state.user, context: buildContext() });
  }

  function close() {
    if (!state.open) return;
    state.open = false;
    root.dataset.state = 'closed';
    bubble.setAttribute('aria-expanded', 'false');
    bubble.setAttribute('aria-label', 'Open support chat');
    document.removeEventListener('keydown', onKey, true);
    var a = morph('out');
    var done = function () { if (!state.open) panel.hidden = true; };
    if (a) a.finished.then(done).catch(done); else done();
    // ESC / minimize always hands focus back to the bubble. Only skip it if
    // the visitor has already tabbed somewhere else on the page.
    var here = document.activeElement;
    if (!here || here === document.body || root.contains(here)) { try { bubble.focus(); } catch (e) { } }
    lastFocus = null;
  }
  function toggle() { state.open ? close() : open(); }

  /* ---------- pane switching ---------- */
  function goPane(name, instant) {
    state.pane = name;
    root.dataset.pane = name;
    paneAuth.toggleAttribute('inert', name !== 'auth');
    paneChat.toggleAttribute('inert', name !== 'chat');
    var focusIn = function () {
      var t = name === 'chat' ? ta : root.querySelector('.gfns-step.on .gfns-input');
      if (t) try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
    };
    if (name === 'chat') renderLog();
    setTimeout(focusIn, instant ? 260 : 540);
  }
  function goStep(step) {
    state.authStep = step;
    root.querySelectorAll('.gfns-step').forEach(function (s) { s.classList.remove('on'); });
    root.querySelector('.gfns-step-' + step).classList.add('on');
    showErr('');
    var t = root.querySelector('.gfns-step.on .gfns-input');
    if (t) setTimeout(function () { try { t.focus({ preventScroll: true }); } catch (e) { } }, 40);
  }
  function showErr(msg) {
    errEl.textContent = msg || '';
    errEl.classList.toggle('on', !!msg);
  }

  /* ============================================================
     FOCUS TRAP + ESC
     ============================================================ */
  var FOCUSABLE = 'a[href],button:not([disabled]),textarea,input:not([type=hidden]):not([tabindex="-1"]),select,[tabindex]:not([tabindex="-1"])';
  /* Tab order follows DOM order, and the bubble precedes the panel — so the
     cycle is [bubble, …panel]. Appending the bubble at the end instead would
     let Tab fall out of the dialog onto the page behind it. */
  function trapScope() {
    return [bubble].concat([].slice.call(panel.querySelectorAll(FOCUSABLE)).filter(function (n) {
      return !n.closest('[inert]') && !n.closest('.gfns-step:not(.on)') &&
             n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';
    }));
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    var scope = trapScope();
    if (scope.length < 2) return;
    var first = scope[0], last = scope[scope.length - 1], a = document.activeElement;
    if (scope.indexOf(a) < 0) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
    if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }

  /* ============================================================
     UNREAD BADGE — counts up with a bounce
     ============================================================ */
  function setUnread(n) {
    state.unread = Math.max(0, n);
    if (!state.unread) { badge.hidden = true; badge.textContent = ''; return; }
    badge.hidden = false;
    badge.textContent = state.unread > 9 ? '9+' : String(state.unread);
    badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump');
  }

  /* ============================================================
     MESSAGES
     ============================================================ */
  function push(msg) {
    msg.at = msg.at || Date.now();
    state.thread.push(msg);
    persist();
    if (state.open && state.pane === 'chat') appendMsg(msg, true);
    if (msg.from === 'them' && (!state.open || state.pane !== 'chat')) setUnread(state.unread + 1);
  }

  function msgHTML(m) {
    if (m.from === 'sys') return '<div class="gfns-sys">' + esc(m.text) + '</div>';
    var me = m.from === 'me';
    var who = me ? initials(state.user && state.user.name) : 'GFN';
    var img = m.attachment && m.attachment.dataUrl
      ? '<img src="' + esc(m.attachment.dataUrl) + '" alt="Screenshot: ' + esc(m.attachment.name) + '">'
      : (m.attachment ? '<p style="opacity:.75;font-size:.78rem">📎 ' + esc(m.attachment.name) + '</p>' : '');
    return '<div class="gfns-msg gfns-msg--' + (me ? 'me' : 'them') + '">' +
      '<span class="gfns-av" aria-hidden="true">' + esc(who) + '</span>' +
      '<div class="gfns-bub"><p>' + esc(m.text).replace(/\n/g, '<br>') + '</p>' + img +
      '<time datetime="' + new Date(m.at).toISOString() + '">' + (me ? 'You' : 'Support') + ' · ' + clock(m.at) + '</time>' +
      '</div></div>';
  }

  function appendMsg(m, scroll) {
    log.insertAdjacentHTML('beforeend', msgHTML(m));
    if (scroll !== false) log.scrollTop = log.scrollHeight;
  }

  function renderLog() {
    // system lines ("Account created") don't count as a conversation — keep
    // the invitation up until somebody has actually said something
    var talked = state.thread.some(function (m) { return m.from !== 'sys'; });
    var intro = talked ? '' :
      '<div class="gfns-intro"><p>Hi' + (state.user ? ' ' + esc((state.user.name || '').split(' ')[0]) : '') +
      ' — what can we help with? Pick one or just type it.</p>' + chipRow('gfns-chips-chat') + '</div>';
    log.innerHTML = intro + state.thread.map(msgHTML).join('');
    wireChips();
    log.scrollTop = log.scrollHeight;
  }

  function typing(on) {
    var t = log.querySelector('.gfns-typing');
    if (!on) { if (t) t.remove(); return; }
    if (t) return;
    log.insertAdjacentHTML('beforeend',
      '<div class="gfns-msg gfns-msg--them gfns-typing"><span class="gfns-av" aria-hidden="true">GFN</span>' +
      '<div class="gfns-bub"><i></i><i></i><i></i></div></div>');
    log.scrollTop = log.scrollHeight;
  }

  /* ---------- send ---------- */
  function canSend() { return !!(ta && (ta.value.trim() || state.attachment)); }
  function syncSend() { if (sendBtn) sendBtn.disabled = !canSend(); }

  function send(text) {
    text = (text != null ? text : ta.value).trim();
    if (!text && !state.attachment) return;

    // Auth gate: stash the message, never make anyone retype it.
    if (CFG.requireAuth && !state.user) {
      state.pending = { text: text, attachment: state.attachment };
      state.draft = text;
      goPane('auth');
      goStep(state.authStep === 'signin' ? 'signin' : 'email');
      showErr('');
      emit('support:signup_started', { reason: 'send_gated', topic: state.topic });
      return;
    }
    deliver({ text: text, attachment: state.attachment });
    ta.value = ''; ta.style.height = 'auto';
    clearAttachment();
    syncSend();
  }

  function deliver(msg) {
    var ctx = buildContext();
    push({ from: 'me', text: msg.text, attachment: msg.attachment });
    emit('support:message_sent', { text: msg.text, topic: state.topic, context: ctx, hasAttachment: !!msg.attachment });

    if (!navigator.onLine) {
      push({ from: 'sys', text: "You're offline — we saved this and it sends the moment you reconnect." });
      window.addEventListener('online', function once() {
        window.removeEventListener('online', once); deliverNow(msg, buildContext());
      });
      return;
    }
    deliverNow(msg, ctx);
  }

  function deliverNow(msg, ctx) {
    typing(true);
    var t = transport();
    Promise.resolve(t.send(msg, ctx, CFG)).then(function (res) {
      typing(false);
      if (!res || !res.ok) {
        push({ from: 'sys', text: 'That did not go through' + (res && res.error ? ' (' + res.error + ')' : '') + '. Your message is saved — we’ll text you back at ' + CFG.smsBack + '.' });
        return;
      }
      (res.replies || []).forEach(function (r, i) {
        setTimeout(function () {
          if (i > 0) { typing(true); setTimeout(function () { typing(false); push({ from: 'them', text: r.text }); }, 900); }
          else push({ from: 'them', text: r.text });
        }, r.delay || (i * 1500));
      });
    }).catch(function (err) {
      typing(false);
      push({ from: 'sys', text: 'Something broke on our end (' + String(err && err.message || err) + '). Your message is saved — we’ll text you back at ' + CFG.smsBack + '.' });
    });
  }

  /* ---------- attachments ---------- */
  function clearAttachment() {
    state.attachment = null;
    attachedRow.classList.remove('on');
    if (fileInput) fileInput.value = '';
    syncSend();
  }
  function onFile(f) {
    if (!f) return;
    if (f.size > CFG.maxAttachBytes) { push({ from: 'sys', text: 'That image is over ' + Math.round(CFG.maxAttachBytes / 1e6) + 'MB — a screenshot works better than a photo of the screen.' }); return; }
    var fr = new FileReader();
    fr.onload = function () {
      state.attachment = { name: f.name, type: f.type, size: f.size, dataUrl: String(fr.result) };
      attachedRow.querySelector('img').src = state.attachment.dataUrl;
      attachedRow.querySelector('b').textContent = f.name;
      attachedRow.classList.add('on');
      syncSend();
    };
    fr.readAsDataURL(f);
  }

  /* ============================================================
     ACCOUNTS (template-grade — Phase 1 swaps in the real auth.
     Same localStorage key the store uses, so one account, many hats.)
     ============================================================ */
  function accounts() { return read(LS_ACCTS, {}); }
  function signIn(user) {
    state.user = user;
    write(LS_USER, user);
    root.querySelector('.gfns-foot-who').textContent = 'Signed in as ' + user.email;
    goPane('chat');
    if (state.pending) {
      var p = state.pending; state.pending = null;
      state.attachment = p.attachment || null;
      setTimeout(function () { deliver({ text: p.text, attachment: p.attachment }); clearAttachment(); }, 620);
    } else if (state.draft) {
      ta.value = state.draft; state.draft = ''; syncSend();
    }
  }

  function submitEmail() {
    var v = root.querySelector('#gfns-email').value.trim();
    if (!validEmail(v)) return showErr('That email doesn’t look right — check it and try again.');
    var acct = accounts()[v.toLowerCase()];
    if (acct) { root.querySelector('#gfns-email2').value = v; goStep('signin'); }
    else {
      goStep('create');
      emit('support:signup_started', { email: v, topic: state.topic });
    }
  }
  function submitCreate() {
    var email = root.querySelector('#gfns-email').value.trim();
    var name = root.querySelector('#gfns-name').value.trim();
    var pass = root.querySelector('#gfns-pass').value;
    if (!name) return showErr('We need a name so we know who we’re talking to.');
    if (pass.length < 8) return showErr('Passwords need at least 8 characters.');
    var accts = accounts();
    var user = { id: 'u_' + Math.random().toString(36).slice(2, 10), email: email, name: name, createdVia: 'support-chat' };
    accts[email.toLowerCase()] = { pass: pass, user: user };   // demo only — Phase 1 hashes server-side
    write(LS_ACCTS, accts);
    var ctx = buildContext(); ctx.user = user;
    var t = transport();
    if (t.signup) { try { t.signup(user, ctx, CFG); } catch (e) { } }
    emit('support:signup_completed', { user: user, topic: state.topic, context: ctx });
    signIn(user);
    push({ from: 'sys', text: 'Account created. Your chat, your games, and your purchases now live in one place.' });
  }
  function submitSignin() {
    var email = root.querySelector('#gfns-email2').value.trim();
    var pass = root.querySelector('#gfns-pass2').value;
    var rec = accounts()[email.toLowerCase()];
    if (!rec || rec.pass !== pass) return showErr('That email and password don’t match. Try again, or create an account.');
    signIn(rec.user);
  }

  /* ============================================================
     TOPIC CHIPS
     ============================================================ */
  function pickTopic(id) {
    state.topic = (state.topic === id) ? null : id;
    persist();
    root.querySelectorAll('.gfns-chip').forEach(function (c) {
      c.setAttribute('aria-pressed', String(c.dataset.topic === state.topic));
    });
    if (state.topic) {
      var t = TOPICS.filter(function (x) { return x.id === state.topic; })[0];
      if (t && ta && !ta.value.trim()) { ta.value = t.label; syncSend(); }
      if (state.user && state.open) { goPane('chat'); }
    }
  }
  function wireChips() {
    root.querySelectorAll('.gfns-chip').forEach(function (c) {
      c.setAttribute('aria-pressed', String(c.dataset.topic === state.topic));
      c.onclick = function () { pickTopic(c.dataset.topic); };
    });
  }

  /* ============================================================
     PROACTIVE NUDGE
     ============================================================ */
  function nudgeCopy() {
    if (CFG.nudgeText) return CFG.nudgeText;
    var s = site(), p = location.pathname;
    if (/game\.html/.test(p)) return { title: 'Stuck on this game?', body: 'Stream link, refund, or "it won’t play" — we answer here.' };
    if (/account\.html/.test(p)) return { title: 'Missing a purchase?', body: 'We can see your order history and re-send any link.' };
    if (s === 'team') return { title: 'Can’t find your film?', body: 'Tell us the game and we’ll point you at it.' };
    if (s === 'start') return { title: 'Want your team on here?', body: 'Ask us anything — a real person answers.' };
    return { title: 'Need a hand finding your team?', body: 'Ask us anything — a real person answers.' };
  }
  function showNudge() {
    if (state.open || state.thread.length) return;
    var snooze = read(LS_NUDGE, 0);
    if (snooze && Date.now() < snooze) return;
    var c = nudgeCopy();
    nudge.querySelector('b').textContent = c.title;
    nudge.querySelector('span').textContent = c.body;
    nudge.classList.add('show');
  }
  function hideNudge(silent) {
    nudge.classList.remove('show');
    if (!silent) write(LS_NUDGE, Date.now() + CFG.nudgeSnoozeDays * 864e5);
  }

  /* ============================================================
     MAGNETIC HOVER — bubble leans toward the cursor
     ============================================================ */
  function magnetics() {
    if (REDUCED.matches || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    var cx = 0, cy = 0, raf = 0, px = 0, py = 0;
    var measure = function () { var r = bubble.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; };
    measure();
    addEventListener('resize', measure, { passive: true });
    addEventListener('pointermove', function (e) {
      px = e.clientX; py = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        if (state.open) { root.style.setProperty('--gfns-mx', '0px'); root.style.setProperty('--gfns-my', '0px'); return; }
        var dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy), R = 130;
        var k = d < R ? (1 - d / R) * 0.34 : 0;
        root.style.setProperty('--gfns-mx', (dx * k).toFixed(2) + 'px');
        root.style.setProperty('--gfns-my', (dy * k).toFixed(2) + 'px');
      });
    }, { passive: true });
  }

  /* ============================================================
     WIRING
     ============================================================ */
  function wire() {
    bubble.addEventListener('click', function () { toggle(); });
    root.querySelector('.gfns-min').addEventListener('click', close);
    nudge.querySelector('.gfns-nudge-open').addEventListener('click', function () { hideNudge(true); open(); });
    nudge.querySelector('.gfns-nudge-x').addEventListener('click', function () { hideNudge(); });

    root.querySelector('.gfns-go-email').addEventListener('click', submitEmail);
    root.querySelector('.gfns-go-create').addEventListener('click', submitCreate);
    root.querySelector('.gfns-go-signin').addEventListener('click', submitSignin);
    root.querySelector('.gfns-to-signin').addEventListener('click', function () { goStep('signin'); });
    root.querySelector('.gfns-to-create').addEventListener('click', function () { goStep('create'); });
    root.querySelectorAll('.gfns-back').forEach(function (b) { b.addEventListener('click', function () { goStep('email'); }); });
    root.querySelectorAll('.gfns-input').forEach(function (i) {
      i.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var btn = i.closest('.gfns-step').querySelector('.gfns-btn');
        if (btn) btn.click();
      });
      i.addEventListener('input', function () { showErr(''); });
    });

    ta.addEventListener('input', function () {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 108) + 'px';
      syncSend();
    });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
    });
    sendBtn.addEventListener('click', function () { send(); });
    fileInput.addEventListener('change', function () { onFile(fileInput.files[0]); });
    fileInput.parentNode.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    attachedRow.querySelector('button').addEventListener('click', clearAttachment);

    addEventListener('online', paintStatus);
    addEventListener('offline', paintStatus);
    addEventListener('resize', function () { clearTimeout(fitFloor._t); fitFloor._t = setTimeout(fitFloor, 120); }, { passive: true });
    wireChips();
  }

  function paintStatus() {
    var live = navigator.onLine && openNow();
    statusEl.classList.toggle('off', !live);
    statusEl.querySelector('.gfns-status-txt').textContent = !navigator.onLine
      ? 'Offline — we’ll capture it and text you back'
      : (live ? 'Online now · replies in ~5 min' : 'Away · ' + CFG.hours.label);
    root.querySelector('.gfns-foot-hours').textContent = CFG.hours.label;
    root.querySelector('.gfns-foot-who').textContent = state.user ? 'Signed in as ' + state.user.email : '';
  }

  function applyConfig() {
    paintStatus();
    if (nudge.classList.contains('show')) showNudge();
  }

  /* ============================================================
     BOOT
     ============================================================ */
  /* Mount only once our stylesheet has resolved — otherwise the bubble
     paints unstyled for a frame at the bottom of the page. If the CSS
     404s (deployed without shared/), we still mount after the timeout so
     the widget degrades to plain-but-working rather than absent. */
  var booted = false;
  function boot() {
    if (booted) return; booted = true;
    mount();
  }

  function mount() {
    if (!document.body) return document.addEventListener('DOMContentLoaded', mount);
    build();
    wire();
    fitFloor();
    paintStatus();
    magnetics();
    renderLog();
    if (state.thread.length) {
      var unseen = state.thread.filter(function (m) { return m.from === 'them' && !m.seen; }).length;
      if (unseen) setUnread(unseen);
    }

    // deep link: ?support=open&topic=refund — a support email can drop
    // someone straight into the right thread.
    var want = qs('support'), topic = qs('topic');
    if (want === 'open' || want === '1') setTimeout(function () { open(topic || null); }, 260);
    else if (topic && TOPICS.some(function (t) { return t.id === topic; })) pickTopic(topic);

    if (CFG.nudgeAfter > 0) setTimeout(showNudge, CFG.nudgeAfter);
  }

  /* ============================================================
     PUBLIC API
     ============================================================ */
  window.GFNSupport = {
    version: '1.0.0',
    topics: TOPICS,
    transports: Transports,
    init: function (opts) { merge(CFG, opts || {}); if (root) applyConfig(); return this; },
    open: function (topic) { if (root) open(topic); return this; },
    close: function () { close(); return this; },
    send: function (text) { if (root) { ta.value = text; syncSend(); send(); } return this; },
    user: function () { return state.user; },
    signOut: function () {
      state.user = null; try { localStorage.removeItem(LS_USER); } catch (e) { }
      goPane('auth'); goStep('email'); paintStatus(); return this;
    },
    reset: function () {
      state.thread = []; state.topic = null; persist();
      if (root) renderLog(); setUnread(0); return this;
    },
    context: buildContext,
    config: CFG
  };

  if (CSS.sheet) boot();
  else { CSS.addEventListener('load', boot); CSS.addEventListener('error', boot); setTimeout(boot, 1500); }
})();
