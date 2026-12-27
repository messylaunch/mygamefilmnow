# MyGameFilmNow

Live streams, game recordings, and play-by-play film study for youth sports — plus the fundraiser that actually works.

## 🔑 Logins (read this first)

> ⚠️ **This repo is public.** Never put real passwords, the setup code or API keys in it. Real secrets live in Vercel → project **gamefilmnow-app** → Settings → Environment Variables.

| What | Where | Login |
|---|---|---|
| **Demo mode** (sandbox — sample data, nothing is saved for real) | Any site → Sign in, or [app…/demo.html](https://app.mygamefilmnow.com/demo.html) | `demo@gamefilmnow.com` / `demomode` |
| **Master (owner) account** | [app…/staff.html](https://app.mygamefilmnow.com/staff.html) (or [gamefilmnow-app.vercel.app/staff.html](https://gamefilmnow-app.vercel.app/staff.html)) | Created once by you with the **setup code** (in Vercel env `SETUP_CODE` — not in this repo) |
| **Staff accounts** | same Staff Desk | The owner/admins create these in Staff Desk → Accounts |

The sites are **live by default** (no demo banners, no skip buttons, checkout is a "save my spot" waitlist until Stripe is connected). Demo mode is turned on by the demo login, by the "Try the demo" form (which asks for name + email + mobile first — those land in Staff Desk → Demo leads), or by `?demo=coach|player|parent|scout|admin`. `?demo=exit` leaves it.

**Roles** (Staff Desk → Accounts):

| Role | Can |
|---|---|
| Owner (master) | everything, and is the only one who can make admins |
| Admin | create staff + uploaders, edit site words, requests, customers, leads, music, film, team setup, the whole audit log |
| Support staff | requests + demo leads + customers, and their own lines in the audit log |
| Film uploader | their film jobs only (**My film jobs**, `crew.html`) |

**Staff Desk** (`app…/staff.html`) opens on the **Overview**: what needs you now, each new team's six steps to getting started (with **Set up this team**), the film pipeline, and **Connections** (what's switched on in Vercel, yes or no). Then: requests (help, wrong purchases, new teams, team changes, **Player Pass sign-ups**; late ones on top), customer fixes (email, phone, player name, purchases), demo leads (CSV export), accounts, site words, music library, film, and the **Audit** log (who did what, and when).

**How-to videos:** eight short ones with a voice, each in a computer and a phone shape. Help bubble → **How-to videos**, or `app…/academy.html#watch`. See [`docs/TUTORIAL-VIDEOS.md`](docs/TUTORIAL-VIDEOS.md).

**Edit the site's words:** sign in to the Staff Desk as owner/admin, then on any page click **✏️ Edit page** (or Alt+Shift+E), click text, change it, **Save for everyone**. Everyone else only ever gets a sandbox.

**What's connected, what isn't, and what to do next, in order:** [`docs/LAUNCH-CHECKLIST.md`](docs/LAUNCH-CHECKLIST.md). As of Dec 26, 2026 the customer database, your own web addresses, payments and email are not connected yet, and the public site is still the Dec 19 version.

**GoHighLevel:** set `GHL_WEBHOOK_URL` in Vercel and every new help case and demo lead is forwarded there too.

**Start here → [`GAMEPLAN.md`](GAMEPLAN.md)** — the master plan for the whole rebuild.

## What's in this repo

| Path | What it is |
|---|---|
| [`GAMEPLAN.md`](GAMEPLAN.md) | Master game plan: data model, phases, tech decisions |
| [`sites/start/`](sites/start/) | Landing funnel template → **start.mygamefilmnow.com** |
| [`sites/app/`](sites/app/) | Store template (buy & watch, admin grid, coach tools) → **app.mygamefilmnow.com** |
| [`sites/team/`](sites/team/) | Film room template (play-by-play, highlights, coach/scout) → **team.mygamefilmnow.com** |
| [`docs/TOP-20-LEAGUES-AND-PHONE-PASS.md`](docs/TOP-20-LEAGUES-AND-PHONE-PASS.md) | **Latest round:** Top 20 highlight builder, $40 Highlight Builder, teams that aren't customers yet, who gets paid, leagues in one go, help center, phone sizes, team colors. Prices as built, and how to go back |
| [`docs/OBS-PLAYER-INTROS.md`](docs/OBS-PLAYER-INTROS.md) | **Game-day intros in OBS:** player and team intro cards pulled from the website, parent approval, lineups, setup on Windows and Mac (on a branch, not on `main` yet) |
| [`docs/BROADCAST-SCRIPT.md`](docs/BROADCAST-SCRIPT.md) | **For the booth:** what announcers, camera and scoreboard should do on each play so Play Cutter cuts clean |
| [`docs/EXPERIMENT-HELP-MENU-DEMO.md`](docs/EXPERIMENT-HELP-MENU-DEMO.md) | **On trial:** quiet help, short menu, demo as a course, and how to go back |
| [`docs/FILM-WORKFLOW.md`](docs/FILM-WORKFLOW.md) | **How film moves** — crew sends a link → plays get cut → checked → posted → families watch. Who does what, per team |
| [`play-cutter/`](play-cutter/) | **Play Cutter** — runs on your own computer: full game in (YouTube link or file), every play out. Double-click to start, see its README |
| [`docs/LAUNCH-CHECKLIST.md`](docs/LAUNCH-CHECKLIST.md) | **Install checklist:** what's connected, what isn't, the order to do it in, and moving over from the old WordPress site |
| [`docs/TUTORIAL-VIDEOS.md`](docs/TUTORIAL-VIDEOS.md) | **The how-to videos:** what each shows, where people find them, how to change or re-record one |
| [`tools/tutorials/`](tools/tutorials/) | The recorder that makes those videos from the real pages |
| [`docs/HIGGSFIELD-BRIEF.md`](docs/HIGGSFIELD-BRIEF.md) | **Shot list for Higgsfield:** the pictures and clips the site still needs, with sizes, file names and prompts |
| [`docs/DATABASE-PLAN.md`](docs/DATABASE-PLAN.md) | **Customer database** — plan, tables, sign-in across sites, old-site import; **section 9: how to switch on Phase 1 (customer accounts)** |
| [`docs/HANDBOOK.md`](docs/HANDBOOK.md) | How the platform works, role by role |
| [`docs/TODO-AFTER-BUILD.md`](docs/TODO-AFTER-BUILD.md) | The first plan's to-do list. Kept for the marketing steps; the build steps are done or replaced by the launch checklist |
| [`docs/SITEGROUND-DEPLOY.md`](docs/SITEGROUND-DEPLOY.md) | Old: hosting the pages on SiteGround. The sites run on Vercel now; SiteGround only holds the DNS records |
| [`docs/GHL-INTEGRATION.md`](docs/GHL-INTEGRATION.md) | Every GoHighLevel connection point + message templates |
| [`docs/MARKETING-PLAN.md`](docs/MARKETING-PLAN.md) | Positioning, the ladder, offers, channels, calendar |
| [`docs/FUNDRAISING-LADDER.md`](docs/FUNDRAISING-LADDER.md) | Team handout deliverable (print it) |
| [`docs/COACHES-PLAYBOOK.md`](docs/COACHES-PLAYBOOK.md) | The 30-Minute Film Session deliverable (print it) |
| [`sites/app/api/`](sites/app/api/) | Serverless API (staff accounts, requests, leads, site words, music, film desk, audit log on Vercel Blob; customer accounts on Postgres) |
| [`docs/VIDEO-WALKTHROUGH-SCRIPTS.md`](docs/VIDEO-WALKTHROUGH-SCRIPTS.md) | Scripts for 9 marketing walkthroughs you'd record yourself (the how-to videos above are separate and already made) |

## Trying the templates locally

They're plain HTML/CSS/JS — open any `sites/*/index.html` in a browser, or:

```bash
cd sites/app && python3 -m http.server 8000
```

In demo mode, checkout works everywhere (fake card, purchases kept in your browser so buy → watch feels real). A yellow banner marks the demo and has **Leave the demo** on it. No real payments, no real data.
