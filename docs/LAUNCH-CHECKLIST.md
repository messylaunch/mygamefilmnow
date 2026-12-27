# Install checklist: what's connected and what isn't

Everything that still has to be switched on before GameFilmNow runs by itself, in the order to do it.
The second half is the move over from the old WordPress site.

**Never put keys, passwords or customer files in this repo. It's public.** Keys go in
Vercel → the project → Settings → Environment Variables. After you add or change one, press **Redeploy**
(Deployments → the newest one → ⋯ → Redeploy), or it won't be picked up.

**How to tell a step worked:** sign in to the Staff Desk as Owner or Admin → **Overview → Connections**.
Each line turns green when its piece is connected. It only ever says yes or no, never a key.

---

## Where things stand (checked in Vercel on Dec 26, 2026)

| | Piece | Today |
|---|---|---|
| ✅ | Three Vercel projects | `mygamefilmnow` (front site), `gamefilmnow-app` (store + staff), `mygamefilmnow-team` (player app). Hobby plan |
| ✅ | Storage (staff accounts, requests, film desk, the audit log) | Connected on `gamefilmnow-app` |
| ✅ | Staff sign-in secret (`AUTH_SECRET`) | Set |
| ⚠️ | One-time setup code (`SETUP_CODE`) | **Still set.** Take it out once your Owner account exists (step 2) |
| ❌ | **Customer database** | **Not connected.** No `DATABASE_URL` on `gamefilmnow-app` |
| ❌ | **Your own web addresses** | None of the three projects has `start.` / `app.` / `team.mygamefilmnow.com` attached. They only answer at their `…vercel.app` addresses |
| ❌ | **The newest version** | The public site is still the Dec 19 version (`main`). The Dec 24 redesign and everything after it are only on preview links |
| ❌ | Payments (Stripe) | Not connected. Buying is "save my spot" or "send my request" |
| ❌ | Sending email | Not connected. Nothing emails by itself |
| ❌ | Follow-up (GoHighLevel) | `GHL_WEBHOOK_URL` not set |
| ❌ | AI (chat check, Ask Coach) | `ANTHROPIC_API_KEY` not set. Both fall back to their built-in answers |
| ❌ | Video hosting (Bunny) | Not connected. Film plays from YouTube links, which works |

---

## Do these, in this order

### 1. Decide which version is the public one (5 minutes)

The work since Dec 24 sits on the branch `claude/tender-pasteur-4apuy5`. To make it the public site, ask
Claude: **"merge claude/tender-pasteur-4apuy5 into main"**. Vercel then puts it live on all three projects.
If you'd rather keep the Dec 19 look, say so first: see [EXPERIMENT-HELP-MENU-DEMO.md](EXPERIMENT-HELP-MENU-DEMO.md).

- [ ] Look at the preview, then say merge or don't.

### 2. Your Owner account, then remove the setup code (5 minutes)

- [ ] Open `gamefilmnow-app.vercel.app/staff.html`. If it asks for a setup code, you haven't made the Owner yet:
      the code is in Vercel → `gamefilmnow-app` → Settings → Environment Variables → `SETUP_CODE` (press the eye).
      Use a password you don't use anywhere else.
- [ ] Once you can sign in: **delete `SETUP_CODE`** in Vercel and redeploy. While it's there, anyone who
      learns it could try to make an owner. Connections shows "Take out the setup code" until it's gone.
- [ ] In the same list, open `AUTH_SECRET` and `BLOB_READ_WRITE_TOKEN` → Edit → tick **Sensitive**. Vercel
      flags both as readable right now. Nothing breaks; it just hides them from anyone else who gets into the project.
- [ ] Staff Desk → **Accounts**: add each staff member with their own login (Admin, Support staff, Film uploader).
      Don't share yours. The **Audit** tab then shows who did what.

### 3. The customer database (10 minutes) — the big one

Without it a customer's account lives only in the browser they signed up in. They can't sign in on a second
device, staff can't find them under **Customers**, and staff can't switch a Player Pass on for a parent.
**The parent sign-up path needs this.**

- [ ] Vercel → **Storage** → Create Database → **Neon** (free tier is fine to start) → connect it to
      `gamefilmnow-app`, all environments → Redeploy. Vercel adds `DATABASE_URL` for you.
- [ ] Connections shows **Customer database: connected**. Tables build themselves on first use.
- More detail: [DATABASE-PLAN.md](DATABASE-PLAN.md) §9.

### 4. Your web addresses (15 minutes + waiting for DNS)

- [ ] In Vercel, on each project → Settings → **Domains** → Add:
      `mygamefilmnow` → `start.mygamefilmnow.com` · `gamefilmnow-app` → `app.mygamefilmnow.com` ·
      `mygamefilmnow-team` → `team.mygamefilmnow.com`.
- [ ] Vercel shows one record for each (a CNAME). Add those three in SiteGround → Site Tools → Domain →
      **DNS Zone Editor**. Leave `www` and your email records alone.
- [ ] When each shows **Valid** in Vercel, open all three on your phone.

Do this before sending families any link. Links inside the site already use these addresses.

### 5. Sending email (30 minutes + DNS)

Until this is done, staff send things by hand: the Staff Desk opens your own email with the message written.

- [ ] Pick one: **Resend** or **Postmark**. Make an account, add `mygamefilmnow.com` as a sending domain, and
      add the records it gives you (SPF, DKIM, DMARC) in SiteGround's DNS.
- [ ] Add the key in Vercel on `gamefilmnow-app`: `RESEND_API_KEY` (or `POSTMARK_SERVER_TOKEN`).
- [ ] Choose the from-address (for example `film@mygamefilmnow.com`) and one shared inbox for replies
      (for example `help@mygamefilmnow.com`).
- [ ] **Then tell Claude it's connected.** The key alone only turns the Connections line green. The emails
      themselves (permission-form link, "your pass is on", "your film is ready", password reset) still need
      to be wired to it. That's a build step, not something for you to install.

### 6. Payments (Stripe) (1 hour, most of it Stripe's own checks)

- [ ] Stripe account with the business and bank verified. Decide your refund rule. Turn on Stripe Tax if you
      collect sales tax.
- [ ] Add `STRIPE_SECRET_KEY` (and later the webhook secret) in Vercel on `gamefilmnow-app`.
- [ ] **Then tell Claude.** Same as email: checkout has to be wired to it. Until then every Buy button saves
      a spot or sends a request, and staff finish it in **Customers → Purchases** after taking payment another way.

### 7. Follow-up (GoHighLevel) (10 minutes)

- [ ] In GHL: Automation → new Workflow → trigger **Inbound Webhook** → copy its address.
- [ ] Vercel → `gamefilmnow-app` → add `GHL_WEBHOOK_URL` → Redeploy.
- [ ] Open a test request from the Help bubble. It should show up in GHL. Every new request, demo lead and
      film update is sent there from then on. The rest is in [GHL-INTEGRATION.md](GHL-INTEGRATION.md).
- [ ] Texting needs A2P 10DLC registration in GHL. **It takes 1 to 3 weeks to approve. Start it now** if you want texts.

### 8. AI helpers (5 minutes, optional)

- [ ] console.anthropic.com → make a key → Vercel → `gamefilmnow-app` → `ANTHROPIC_API_KEY` → Redeploy.
      It runs the live-chat check on reported messages and **Ask Coach** in the Film Room. A few cents a day.
      Without it, reports wait for a person and Ask Coach answers from its built-in playbook.

### 9. Before the first real game

- [ ] **Play Cutter** on the computer that cuts film: `app…/play-cutter.html` → download → double-click.
      See [`play-cutter/README.md`](../play-cutter/README.md).
- [ ] **YouTube**: the crew uploads or streams as **Unlisted** (never Private). Decide whose channel.
- [ ] **OBS for live streams**: add a noise gate and a compressor on the commentary mic (OBS → the mic →
      Filters). Play Cutter's sound clean-up fixes recordings after the fact; it can't fix a live stream.
- [ ] One full run with a real team before you invite a second: coach fills in `onboard.html` → you press
      **Set up this team** → send their links → crew sends in a game → cut it → coach posts → a parent adds
      their player and signs the form → they watch. The Overview's **Teams getting started** list shows which
      step each team is on.
- [ ] Take the sample teams off the public store once your first real team is posted (ask Claude: "hide the
      sample teams on the live store"). They're still there so the site doesn't look empty.

### 10. Paperwork

- [ ] A lawyer reads the Terms, Privacy, kids-under-13 (COPPA) and parent permission wording. Kids' data needs this before launch.
- [ ] Your rule for who counts as a verified scout, and who on staff approves them.
- [ ] **Swap the three demo beats** (Money Down, Scatback, Pick Six). They are other producers' type beats, picked for the demo only: DJ CRANK Beats (youtube.com/watch?v=Qpg3D_weTKg), Out The Trenches (5X5wwFTopPg), 2 eazy (YRT7T1iqA6g). Buy a license from each, or put in music we own. They are listed under `MUSIC` in `assets/plays.js` (both sites). The three we made ourselves are kept in `tools/tutorials/music/`.
- [ ] A short written OK from whoever makes the music that players can use it on their tapes.
- [ ] Vercel → each project → Analytics → Enable (one click), so you can see which pages sell.

### Later

- Bunny Stream (`BUNNY_*`): your own video hosting with links only buyers can open. YouTube Unlisted works until then.
- Live streaming somewhere other than YouTube (Cloudflare Stream, Mux or Bunny). The player already takes those links.
- Merch, phone apps, TV apps.

---

## What staff still do by hand (until email and Stripe are wired)

| When | What staff do | Where |
|---|---|---|
| A parent asks for a Player Pass | Take payment, then switch the pass on | Requests → the request → **Switch on the Player Pass** |
| The pass is on | Email the parent their permission-form link (the button writes it) | Same request |
| Someone saved a spot on a game | Take payment, then add the purchase | Customers → the person → Purchases |
| A coach or helper needs to get in | Copy their private sign-in link and send it | Team setup → People |
| A scout asks for access | Check who they are, then approve | Requests |
| Someone forgot their password | Set a new one and tell them | Customers (customers) or Accounts (staff) |

## The audit log

Staff Desk → **Audit**. Every staff sign-in (and failed try), every account change, request, purchase fix,
team setup, film step and site-words edit, with who and when. Owner and Admin see everyone; Support staff
see their own. It keeps the newest 3,000 lines and never stores a password or key. Use the filters, or
**Download CSV** for a spreadsheet.

---

## Moving over from the old WordPress site

### What we need from you

1. **A full backup of the old site's database.** It has everything: customers, orders, which games they bought.
   SiteGround → Site Tools → **Security → Backups** → create → download, *or* **Site → MySQL → phpMyAdmin** →
   pick the database → **Export** → SQL. (WordPress's own Tools → Export file is *not* enough. It leaves out customers and orders.)
2. **A screenshot of the Plugins page** so we know which plugin stored purchases (WooCommerce, MemberPress, and so on).
3. **The YouTube side:** add us as a **Manager** (YouTube Studio → Settings → Permissions) so we can list every
   video and its game. If you still have the original camera files, tell us where they are. They're better than YouTube copies.
4. **Your teams, seasons and games** if they aren't all on the old site. A spreadsheet is fine: team, date, opponent, YouTube link.
5. **A cut-over weekend.** Sales stop on the old site 24 hours before. Final backup, import, then switch the addresses.
6. **The old site's most-used links,** so links people saved in texts keep working.

Send the backup and lists privately (a shared Google Drive folder works). Never into GitHub.

### What we do with it

1. Import customers (name, email, phone) into the customer database (step 3 above has to be done first).
2. Import purchases and tie each to the right game. They show up in each person's **My games**.
3. Point each game at its YouTube video, or move it to Bunny, and cut play-by-play where we have it.
4. **Passwords:** the new site can check an old WordPress password the first time someone signs in, so most
   people won't need a reset. Anyone it can't check gets a "set your new password" link. That email needs step 5.
5. Redirect the old links.
6. Spot-check 20 real customers with you before switching the addresses.

### The "we've moved" email (draft)

> **Subject:** GameFilmNow has a new home
>
> Hi {first name}, GameFilmNow moved to a faster, easier site. Everything you bought is already there.
>
> **1.** Go to **app.mygamefilmnow.com** and sign in with **this email**.
> **2.** If it asks, set a new password (one tap from this email).
> **3.** Your games are in **My games**. Watch on your phone, laptop or TV.
>
> New this season: every player gets a Film Room and their own highlight tape.
> Questions? Tap Help on any page, or reply to this email.
