# Live Support Chat — install, config, and GHL wiring

The support bubble that sits in the bottom-right corner of every GFN page. One
file, three sites, zero dependencies — no framework, no build step, no npm.

**Files**

| File | What it is |
|---|---|
| `sites/shared/support/support.js` | the whole widget (DOM, behavior, transports) |
| `sites/shared/support/support.css` | the whole stylesheet — loaded automatically by the JS |

Every `.html` page under `sites/start/`, `sites/app/`, and `sites/team/` already
carries the include line, right before `</body>`.

---

## 1. Install

One line per page. It's already there — this is what it looks like:

```html
<!-- GFN live support chat — one line, all three sites · docs/SUPPORT-CHAT.md -->
<script defer data-gfn-support src="/shared/support/support.js" onerror="var s=document.createElement('script');s.defer=true;s.dataset.gfnSupport='';s.src='../shared/support/support.js';document.head.appendChild(s)"></script>
```

The stylesheet is **not** a separate tag — `support.js` resolves `support.css`
relative to its own URL and injects the `<link>` itself. That's why there is one
copy of the widget in the repo instead of three.

The `onerror` half is a path fallback so the same line works whether the site is
served from the repo root, from `sites/`, or from a per-subdomain docroot.

### Deploying to SiteGround

`docs/SITEGROUND-DEPLOY.md` step 2 uploads `sites/start/`, `sites/app/`, and
`sites/team/` into their subdomains' `public_html`. **Add one more upload:**

> Upload the folder `sites/shared/` into **each** subdomain's `public_html`, so
> the file lands at `public_html/shared/support/support.js`.

That's it — three copies of a 2-file folder at deploy time, one copy in the repo.
When the Phase 1 app replaces `app.` and `team.`, move the same two files into
that project's `public/shared/support/` and nothing else changes.

### Local preview

```bash
# from the repo root — serves all three sites at once
python3 -m http.server 8181 --directory sites
# → http://localhost:8181/app/index.html
```

---

## 2. Configure

Defaults work with no configuration at all (it runs the `demo` transport).
To change anything, call `init()` **after** the include line, or set
`window.GFN_SUPPORT` **before** it.

```html
<script>
  GFNSupport.init({
    transport: 'ghl',
    ghlWebhook: 'https://services.leadconnectorhq.com/hooks/XXXX/webhook-trigger/YYYY',
    ghlLocationId: 'your-location-id',
    smsBack: '(863) 555-0148'
  });
</script>
```

| Option | Default | What it does |
|---|---|---|
| `transport` | `'demo'` | `'demo'` · `'ghl'` · `'webhook'` · `'email'` · or your own `{send, signup}` object |
| `endpoint` | `''` | POST target for `transport:'webhook'` |
| `ghlWebhook` | `''` | GHL inbound-webhook URL for `transport:'ghl'` |
| `ghlLocationId` | `''` | GHL sub-account id, echoed on every payload |
| `email` | `support@mygamefilmnow.com` | recipient for `transport:'email'` |
| `smsBack` | `(863) 555-0148` | the number the offline/failure copy promises to text back from |
| `requireAuth` | `true` | the owner's rule: no account, no message. Set `false` to let anyone send |
| `nudgeAfter` | `18000` | ms of idling before the proactive nudge slides out. `0` disables it |
| `nudgeSnoozeDays` | `7` | how long a dismissal is remembered |
| `nudgeText` | `null` | `{title, body}` to override the per-page default copy |
| `maxAttachBytes` | `1500000` | screenshot size cap |
| `hours` | Mon–Fri 9a–7p · Sat 8a–8p · Sun 10a–4p ET | `{tz, label, week}`; `week[0]` is Sunday, each entry `[openHour, closeHour]` |
| `onEvent` | `null` | `(name, detail) => {}` — same four events as the DOM events below |

**Methods**

```js
GFNSupport.open('refund')   // open the panel, preselect a topic
GFNSupport.close()          // minimize to the bubble (state is preserved)
GFNSupport.send('text')     // send programmatically (respects the auth gate)
GFNSupport.user()           // the signed-in user, or null
GFNSupport.signOut()
GFNSupport.reset()          // clear the conversation
GFNSupport.context()        // the context object described in §5 — useful for debugging
```

**Hours are evaluated in `America/New_York`, not in the visitor's timezone.** A
grandparent watching from Arizona sees "we're open", not "it's 4pm here".

---

## 3. Transport adapters

A transport is any object with:

```js
{
  send(msg, context, cfg)   // → Promise<{ok, replies?: [{text, delay?}], error?}>
  signup(user, context, cfg)// → Promise<{ok}>   (optional)
}
```

`msg` is `{text, attachment}`. `context` is the object in §5. Anything you
return in `replies` is rendered as an incoming message with a typing indicator
in front of it.

### `demo` (default)
Canned, topic-aware replies. Ships on so the templates are clickable today.
No network calls. Replace before launch.

### `ghl` — GoHighLevel
Posts to a GHL inbound webhook. Replies come back to the customer through GHL
(SMS/email), so the widget only shows an acknowledgement.

Two payload shapes:

```jsonc
// on account creation
{ "type":"support_signup", "locationId":"…", "email":"…", "firstName":"…",
  "name":"…", "tags":["lead","support","team-eagles12u","support-video","support-chat"],
  "source":"GFN support chat", "suppressNotifications":true, "context":{…} }

// on every message
{ "type":"support_message", "locationId":"…", "email":"…", "name":"…",
  "message":"…", "attachment":{name,type,size,dataUrl}|null,
  "tags":[…], "customFields":{ gfn_page, gfn_game_id, gfn_team_id, gfn_topic, gfn_device },
  "context":{…} }
```

### `webhook` — generic POST (Phase 1 backend)
Posts `{type:'message'|'signup', message|user, context}` to `cfg.endpoint`.
Return `{ok:true, replies:[{text}]}` to drive the conversation from your server.

### `email` — no server at all
Opens the visitor's mail client with the message **and the full context**
pre-filled. A genuine fallback, not a placeholder: nothing is lost.

---

## 4. GHL wiring steps

Everything below is marked `GHL:` in `support.js`. Tag conventions and
automation names come from `docs/GHL-INTEGRATION.md`.

1. **GHL → Automation → Workflows → Create → trigger "Inbound Webhook".**
   Copy the webhook URL.
2. `GFNSupport.init({ transport:'ghl', ghlWebhook:'<url>', ghlLocationId:'<id>' })`.
3. In the workflow, branch on `{{inboundWebhookRequest.type}}`:
   - `support_signup` → **Create/Update Contact** (match on email) → **Add Tags**
     from `tags` → **Add to Workflow: Lead Nurture (F)**.
   - `support_message` → **Create/Update Contact** → **Add Tags** → **Internal
     Notification** (text + email to you) → optionally **Add Note** with
     `context.url`, `context.gameId`, `context.browser`, `context.videoError`.
4. Create the custom fields the payload sends: `gfn_page`, `gfn_game_id`,
   `gfn_team_id`, `gfn_topic`, `gfn_device`. (Section 5 of the integration doc
   already lists the game/team fields.)
5. Reply from the **Conversations** inbox. The customer gets it by SMS/email —
   which is the point, because they've already closed the tab.
6. **Quiet rule:** `suppressNotifications: true` rides on the signup payload.
   Honor it — creating a support account must never fire a welcome blast.
   Migration and support share this rule.

### Events you can trigger automations from

Fired on `document` as `CustomEvent`s, passed to `cfg.onEvent(name, detail)`,
and pushed to `window.dataLayer` if one exists.

| Event | `detail` | Use it for |
|---|---|---|
| `support:opened` | `{topic, signedIn, context}` | "opened support but never sent" retargeting |
| `support:message_sent` | `{text, topic, context, hasAttachment}` | ticket volume by topic; the Purchase-Receipt automation gap |
| `support:signup_started` | `{email?, topic, reason?}` | abandoned-signup follow-up |
| `support:signup_completed` | `{user, topic, context}` | tag the new contact, start Lead Nurture |

```js
document.addEventListener('support:signup_completed', e => {
  // GHL: e.detail.user.email is a brand-new contact
});
```

---

## 5. What every message silently carries

The `context` object rides along with every send. This is what kills the
"what game? what did you buy?" back-and-forth.

```jsonc
{
  "sessionId": "s_a1b2c3d4",
  "site": "app",                       // start | app | team
  "url": "https://app.mygamefilmnow.com/game.html?id=g1",
  "path": "/game.html", "title": "Game — GameFilmNow", "referrer": "…",
  "topic": "video",                    // which quick-pick chip they hit
  "gameId": "g1",                      // ← lifted off the query string
  "teamId": null, "playerId": null, "eventId": null,
  "filmRoomTeam": "eagles12u",         // team. squad switcher
  "user": { "id": "u_…", "email": "…", "name": "…" },
  "purchases": ["g1-stream", "g2-recording"],   // demo store; Phase 1 → real entitlements
  "browser": "Safari 18", "os": "iOS 18",
  "userAgent": "…", "language": "en-US",
  "screen": "390x844 @3x", "viewport": "390x761",
  "connection": "4g · 8.2Mbps · rtt 60ms", "saveData": false,
  "online": true,
  "videoError": { "src":"…", "code":4, "message":"…", "at":"…" },  // null if the player was fine
  "timezone": "America/New_York", "localTime": "2026-07-29T18:04:11.000Z",
  "pageDwellMs": 41200,
  "supportHoursOpen": true
}
```

`videoError` is captured by a capture-phase `error` listener on `<video>` /
`<audio>` / `<source>`. When a parent says "it won't play", the actual media
error code is already in the ticket.

---

## 6. Behavior worth knowing

**The auth gate.** Pressing the bubble opens the panel; a signed-out visitor's
first state is *sign in / create account* — but framed as the start of the
conversation, with the quick-pick chips above the email field, not a wall.
One field first (email), then name + password. An email we already know routes
to sign-in instead. Nothing is ever retyped: if someone types a message or picks
a chip before signing in, it's stashed and sent automatically the moment the
account exists.

Set `requireAuth: false` and the panel opens straight into the conversation.

**Accounts are template-grade.** They live in `localStorage` under `gfn_user`
and `gfn_accounts` — the same `gfn_user` key the Phase 1 store should adopt, so
one account really does cover app. and team. Passwords are stored in the clear
in the demo; Phase 1 replaces `signIn` / `submitCreate` / `submitSignin` with
real server auth. Do not ship the demo account code to production.

**Deep links.** `?support=open` opens the panel on load. `?topic=refund` (alone
or with it) preselects the topic and pre-fills the composer. Topic ids:
`team`, `video`, `link`, `refund`, `coach`. Put
`https://app.mygamefilmnow.com/account.html?support=open&topic=link` in a
support email and the customer lands in the right thread.

**Minimize preserves everything.** ESC or the chevron collapses to the bubble;
the conversation, the topic, and the draft survive. History persists in
`localStorage` (`gfn_support_v1`, last 60 messages; image data is stripped
before saving so it can't blow the quota).

**Offline and failure both capture.** No network → the message is stored and
sent on the `online` event. Transport error → the customer is told plainly and
promised a text back at `cfg.smsBack`. A message is never silently dropped.

**The proactive nudge** slides out after `nudgeAfter` ms with page-aware copy
("Stuck on this game?" on a game page, "Can't find your film?" in the film
room). It never appears if a conversation already exists, and a dismissal is
remembered for `nudgeSnoozeDays`.

---

## 7. Brand and motion

**Theming is one variable, not three stylesheets.** The widget reads the host
page's own tokens:

```css
--gfns-acc: var(--acc, var(--yellow, #ffd200));
```

`--acc` only exists on `team.`'s `shell.css` (phosphor cyan), so app. and start.
paint stadium yellow and the film room paints cyan from the same file. Surfaces,
lines, ink, and both typefaces are inherited the same way — the panel always
looks like the page it's on. `team/scout.html` doesn't load `shell.css`, so it
correctly renders yellow.

**Motion.** Idle: a slow ambient breathe plus a REC light blinking on the same
1.3s square wave as the film-room brand mark, and a magnetic lean toward the
cursor (pointer-fine devices only). Open: a shutter — the panel's background
layer FLIPs from the bubble's exact footprint (measured, then animated with the
Web Animations API) while a release ripple expands off the bubble, then the
header and the step's contents rise in on a 70→340ms stagger. Messages pop in
with a slight overshoot; the unread badge bounces.

Everything animates `transform` / `opacity` / `border-radius` only — no layout
thrash, all on the compositor. `prefers-reduced-motion: reduce` collapses the
lot to plain opacity.

**Accessibility.** `role="dialog"` + `aria-modal`, a real focus trap (the tab
cycle is `[bubble, …panel]` because the bubble precedes the panel in DOM order),
ESC closes and returns focus to the bubble, `aria-live="polite"` on the message
log, the off-pane is `inert`, 44px+ touch targets, and visible focus rings on
everything. It is fully operable with the keyboard alone.

**It never covers team.'s bottom tab bar.** On load and on resize the widget
measures any fixed, full-width, floor-touching bar (`.fr-tabs`, or anything you
mark `data-gfn-bottom-bar`) and raises `--gfns-floor` above it. The ≥940px left
rail is correctly ignored, because it neither spans the viewport nor touches the
bottom.

---

## 8. Before launch

- [ ] Swap `transport:'demo'` for `'ghl'` or `'webhook'` — the demo replies are
      convincing enough to mislead a real customer.
- [ ] Replace the template auth (`gfn_accounts` in localStorage) with Phase 1 auth.
- [ ] Confirm the hours in `cfg.hours` are the hours you'll actually answer.
- [ ] Set `smsBack` to the real GHL number.
- [ ] Upload `sites/shared/` to each subdomain's `public_html` (§1).
- [ ] Decide whether `requireAuth` stays `true` on `start.` — a cold lead who
      can't get an answer without an account may just leave.
