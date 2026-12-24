# Launch & move-over checklist

What still has to be connected before GameFilmNow runs fully on the new sites, and what we need from you
to move customers, purchases and games over from the old WordPress site.

**Legend:** 🔴 needed before launch · 🟡 soon after launch · 🟢 can wait
**Never put keys, passwords or customer files in this repo — it's public.** Keys go in Vercel → project → Settings →
Environment Variables. Customer files get sent privately and go straight into the database.

---

## 1. Services to set up

| | What | Why | What we need from you |
|---|---|---|---|
| 🔴 | **Domains** | `start.` / `app.` / `team.mygamefilmnow.com` point at the new sites | In SiteGround → Site Tools → Domain → DNS Zone Editor, add the 3 records Vercel shows (we'll send the exact values), or give us temporary DNS access |
| 🔴 | **Stripe** (payments) | Games, passes, Player Pass, Scout Access, email packs, Fast Start toolkit | A Stripe account with business + bank verified; your refund policy; turn on Stripe Tax if you collect sales tax. Paste the keys into Vercel yourself |
| 🔴 | **Customer database** | Real accounts that work on every device, purchases, devices, Top 20 lists, team looks | ✅ Approved, and accounts are built. **Add it:** Vercel → Storage → Create Database → Neon → connect to `gamefilmnow-app` → redeploy. Steps: [`DATABASE-PLAN.md`](DATABASE-PLAN.md) §9 |
| 🔴 | **Video hosting — Bunny Stream** | Replay and play-by-play hosting, cheaper than storing it yourself; signed links so only buyers can watch | A Bunny account (bunny.net) → create a **Stream library** → send us the Library ID; paste the API key + token-auth key into Vercel |
| 🔴 | **Live streaming** | Game-day live streams | ✅ Decided: **YouTube Live (unlisted) now, switch later.** Built: our own player (YouTube's buttons hidden), the promo loop before kickoff, **Staff Desk → 🔴 Live** (paste link → Go Live → End), one stream per account, no replay after End. Crews stream from **OBS** to YouTube as *Unlisted*. Later move to Cloudflare Stream / Mux / Bunny (.m3u8) — the player already takes those links |
| 🔴 | **Sending email** | Receipts, "your film is ready", game-week reminders, coach blasts | Either GoHighLevel email or a sending service (Postmark / Resend). Either way: add the SPF, DKIM and DMARC records for mygamefilmnow.com, and choose the "from" address (e.g. `film@mygamefilmnow.com`) |
| 🔴 | **Support inbox** | Where help-case replies come from | One shared address, e.g. `help@mygamefilmnow.com` |
| 🟡 | **AI chat check** | When a viewer reports a live-chat message, AI decides at once (removes unkind ones, warns the sender; 4 warnings pauses their chat) | An Anthropic API key (console.anthropic.com) pasted into Vercel → `gamefilmnow-app` as `ANTHROPIC_API_KEY`. Without it every report waits in **Staff Desk → 💬 Live chat** for a person. A few cents a day |
| 🟡 | **Ask Coach (Film Room)** | The 🧢 button answers players' football questions with kid-safe rules (30 a day each) | Same `ANTHROPIC_API_KEY`. Without it, Ask Coach answers from its built-in playbook (tackling, catching, nerves, film study, injuries → tell a parent) |
| 🔴 | **Sending email** | Clip emails (100 per player a season, parent-approved), game-week funnels, mid-season and season-end Top Plays emails | An email service (Postmark or Resend) and its key on `gamefilmnow-app`. Until then the screens work and record requests and approvals, but nothing leaves |
| 🟡 | **GoHighLevel** | Leads + help cases into your CRM, tags, pipelines, follow-ups | Step 1 (5 min): in GHL make a Workflow with an **Inbound Webhook** trigger → copy its URL → paste into Vercel as `GHL_WEBHOOK_URL`. Step 2: a Location API key + Location ID for contact syncing |
| 🟡 | **Texting** (optional) | Game-day texts | A2P 10DLC registration in GHL or Twilio. **This takes 1–3 weeks to approve — start early** if you want texts |
| 🟡 | **Analytics** | See what pages sell | Turn on Vercel Web Analytics (one click). Optional: GA4 / Meta Pixel IDs |
| 🔴 | **Legal pages** | Terms, Privacy, **kids under 13 (COPPA)**, parental consent wording, refund policy, scout rules | Have a lawyer review the drafts we write. Kids' data needs this before launch |
| 🟡 | **Music rights** | The instrumentals your friend makes | A short written OK that GameFilmNow players can use them on their tapes |
| 🟡 | **Scout verification** | Who counts as a verified scout | Your rule (school email? a call?) and who on staff approves them |
| 🟢 | Merch store, mobile apps, AI homework helper on a paid model, native TV apps | Nice extras | Later |

---

## 2. Moving over from the old WordPress site

### What we need from you

1. **A full backup of the old site's database** — this has everything: customers, orders, which games they bought, links.
   SiteGround → Site Tools → **Security → Backups** → create a backup → download, *or* **Site → MySQL → phpMyAdmin** →
   select the database → **Export** → SQL. (A WordPress "Tools → Export" XML file is *not* enough — it leaves out customers and orders.)
2. **A screenshot of the Plugins page** (WordPress admin → Plugins) so we know which plugin stored purchases
   (WooCommerce, MemberPress, Paid Memberships Pro, etc.).
3. **The YouTube side**
   - Access to the YouTube channel (add us as a **Manager** in YouTube Studio → Settings → Permissions), so we can list every video and its game.
   - If you still have the **original camera / edit files**, those are better quality than YouTube downloads — tell us where they live
     (drive, Dropbox, the editors' computers).
4. **Your list of teams, seasons and games** if it isn't all on the old site (a spreadsheet is fine:
   team, date, opponent, YouTube link).
5. **A cut-over weekend.** We stop sales on the old site 24 hours before, take the final backup, import, then switch the domains.
6. **The old site's most-used links** (or we'll pull them from the backup) so we can redirect them — links people saved in texts keep working.

Send the backup and lists privately (a shared Google Drive folder works) — never into GitHub.

### What we do with it

1. Import customers (name, email, phone) into the new customer database.
2. Import purchases and link each one to the right game and season — they appear in each person's **My Games**.
3. Move each game's video from YouTube (or the originals) into Bunny Stream, and cut play-by-play where we have it.
4. **Passwords:** WordPress passwords can be checked by the new site the first time someone signs in, so most people won't need a reset.
   Anyone it can't check gets a **"set your new password"** link by email. Either way, we email everyone the day we switch.
5. Redirect the old links to the new pages.
6. Spot-check 20 real customers with you before we switch the domains.

### The "we've moved" email (draft)

> **Subject:** GameFilmNow has a new home 🎬
>
> Hi {first name} — GameFilmNow just moved to a faster, easier site. Everything you bought is already there.
>
> **1.** Go to **app.mygamefilmnow.com** and sign in with **this email**.
> **2.** If it asks, set a new password (one tap from this email).
> **3.** Your games are in **My Games**. Watch on your phone, laptop or TV.
>
> New this season: every player gets a Film Room, their own highlight tape, and a fundraiser link that sends money back to the team.
> Questions? Tap 💬 Help on any page, or just reply to this email.

---

## 3. Already built and ready to switch on

- Staff Desk, staff accounts and roles, help cases, demo leads, site words, team looks, music library — **live on the server now**.
- Help Center + FAQ (searchable), the Help bubble (page walkthroughs, answers, open a request), the Academy, walkthrough videos.
- Team look (white-label): coaches set colors + logo; staff publish it for everyone (Staff Desk → Team looks).

**Still in the browser only until the customer database + Stripe are connected:** customer accounts, purchases,
device limits, Top 20 lists, coach emails (they don't send yet), and a coach's own team-look preview.
