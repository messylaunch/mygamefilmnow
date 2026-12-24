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
| Admin | create staff + uploaders, edit site words, cases, leads, music, film |
| Support staff | help cases + demo leads |
| Film uploader | film uploads only |

**Staff Desk** (`app…/staff.html`): requests (help, wrong purchases, new teams, team changes; late ones on top), customer fixes (email, phone, player name, purchases), demo leads (CSV export), accounts, site words, instrumental music library, film uploads.

**Edit the site's words:** sign in to the Staff Desk as owner/admin, then on any page click **✏️ Edit page** (or Alt+Shift+E), click text, change it, **Save for everyone**. Everyone else only ever gets a sandbox.

**What's left to connect + moving from the old site:** see [`docs/LAUNCH-CHECKLIST.md`](docs/LAUNCH-CHECKLIST.md).

**GoHighLevel:** set `GHL_WEBHOOK_URL` in Vercel and every new help case and demo lead is forwarded there too.

**Start here → [`GAMEPLAN.md`](GAMEPLAN.md)** — the master plan for the whole rebuild.

## What's in this repo

| Path | What it is |
|---|---|
| [`GAMEPLAN.md`](GAMEPLAN.md) | Master game plan: data model, phases, tech decisions |
| [`sites/start/`](sites/start/) | Landing funnel template → **start.mygamefilmnow.com** |
| [`sites/app/`](sites/app/) | Store template (buy & watch, admin grid, coach tools) → **app.mygamefilmnow.com** |
| [`sites/team/`](sites/team/) | Film room template (play-by-play, highlights, coach/scout) → **team.mygamefilmnow.com** |
| [`docs/EXPERIMENT-HELP-MENU-DEMO.md`](docs/EXPERIMENT-HELP-MENU-DEMO.md) | **On trial:** quiet help, short menu, demo as a course, and how to go back |
| [`docs/FILM-WORKFLOW.md`](docs/FILM-WORKFLOW.md) | **How film moves** — crew sends a link → plays get cut → checked → posted → families watch. Who does what, per team |
| [`play-cutter/`](play-cutter/) | **Play Cutter** — runs on your own computer: full game in (YouTube link or file), every play out. Double-click to start, see its README |
| [`docs/LAUNCH-CHECKLIST.md`](docs/LAUNCH-CHECKLIST.md) | **What to install + moving over from the old WordPress site** |
| [`docs/DATABASE-PLAN.md`](docs/DATABASE-PLAN.md) | **Customer database** — plan, tables, sign-in across sites, old-site import; **section 9: how to switch on Phase 1 (customer accounts)** |
| [`docs/HANDBOOK.md`](docs/HANDBOOK.md) | How the platform works, role by role |
| [`docs/TODO-AFTER-BUILD.md`](docs/TODO-AFTER-BUILD.md) | **Your execution checklist** with copy-paste prompts |
| [`docs/SITEGROUND-DEPLOY.md`](docs/SITEGROUND-DEPLOY.md) | Put the templates on your subdomains (test mode) |
| [`docs/GHL-INTEGRATION.md`](docs/GHL-INTEGRATION.md) | Every GoHighLevel connection point + message templates |
| [`docs/MARKETING-PLAN.md`](docs/MARKETING-PLAN.md) | Positioning, the ladder, offers, channels, calendar |
| [`docs/FUNDRAISING-LADDER.md`](docs/FUNDRAISING-LADDER.md) | Team handout deliverable (print it) |
| [`docs/COACHES-PLAYBOOK.md`](docs/COACHES-PLAYBOOK.md) | The 30-Minute Film Session deliverable (print it) |
| [`sites/app/api/`](sites/app/api/) | Serverless API (staff accounts, help cases, leads, site words, music) on Vercel Blob |
| [`docs/VIDEO-WALKTHROUGH-SCRIPTS.md`](docs/VIDEO-WALKTHROUGH-SCRIPTS.md) | 9 walkthrough videos: screens + word-for-word scripts |

## Trying the templates locally

They're plain HTML/CSS/JS — open any `sites/*/index.html` in a browser, or:

```bash
cd sites/app && python3 -m http.server 8000
```

Demo checkout works everywhere (fake card, purchases persist in your browser's localStorage so buy → watch feels real). Yellow banners mark everything as a template; no real payments, no real data.
