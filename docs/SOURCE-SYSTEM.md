# What We're Copying FROM, and What We're Copying TO

Read this before anything else in the migration docs. It exists to prevent one specific
misunderstanding that will waste days if it takes hold.

---

## There are two completely separate systems

| | **The OLD site (the source)** | **The NEW platform (the destination)** |
|---|---|---|
| What it is | WordPress + WooCommerce + plugins | GameFilmNow — this repository |
| Where it lives | SiteGround hosting, `www.mygamefilmnow.com` | This Git repo → later, a real app on new subdomains |
| Who owns it | Michael Quinn (already live, already taking money) | Same, but not launched yet |
| What's on it | Real customers, real teams, real leagues, real games, YouTube links, real prices, real purchase history | Templates and the migration tooling |
| Is it in this repo? | **NO. Not one byte of it.** | Yes — it *is* this repo |

**The old WordPress site is not in this repository and will never be in this repository.**
Not the theme, not the plugins, not the database, not the customers, not the orders,
not the videos. It is a live website on someone else's server. We reach it over the
internet, the same way a browser does.

## What's actually in this repo

```
mygamefilmnow/                 ← THIS REPO = the new platform + the moving truck
├── sites/start/               ← new marketing site   (template)
├── sites/app/                 ← new store            (template)
├── sites/team/                ← new film room        (template)
├── tools/schedule-import/     ← schedule intake tool
├── migration/                 ← THE MOVING TRUCK — reads the old site from outside
└── docs/                      ← the instructions
```

Nothing here modifies WordPress. Nothing here lives on SiteGround. The `migration/`
folder is a set of scripts that **connect out** to the old site, read from it, and
write clean data files into `migration/out/` on whatever computer ran them.

## How the data actually gets from one to the other

```
   ┌──────────────────────────────┐
   │  SiteGround                  │
   │  www.mygamefilmnow.com       │        ← lives here, stays here, untouched
   │  WordPress + WooCommerce     │
   │  MySQL database              │
   └──────────────┬───────────────┘
                  │  read-only. one of four ways:
                  │    1. WordPress REST API  (Application Password)
                  │    2. WooCommerce REST API (read-only keys)
                  │    3. WXR export file      (Tools → Export)
                  │    4. MySQL dump           (phpMyAdmin export)
                  ▼
   ┌──────────────────────────────┐
   │  migration/  (this repo)     │        ← the moving truck
   │  extract → resolve →         │
   │  transform → review → load   │
   └──────────────┬───────────────┘
                  │  writes clean, checked data files
                  ▼
   ┌──────────────────────────────┐
   │  GameFilmNow (new platform)  │        ← the destination
   │  new database, new site      │
   └──────────────────────────────┘
```

The arrow only ever points one direction. **We never write back to WordPress.**

## What this means in practice

**Giving me access to a GitHub repo does not give me your data.** If the WordPress
theme and plugins were ever pushed to GitHub, that code would tell us how your custom
fields are *named* — useful, but it contains zero customers, zero orders, zero games.
All of that lives in the MySQL database on SiteGround. Code and data are different
things, and only the data needs moving.

**Nothing about the old site changes during migration.** It keeps running. It keeps
taking orders. Customers notice nothing. Extraction is read-only and rate-limited.
There is no "convert" or "overwrite" step against WordPress — the previous attempt's
failure mode is structurally impossible here, because we never write to it.

**You do not need a staging site.** Staging exists to protect a site you're about to
change. We aren't changing yours.

**WooCommerce keeps running until you say otherwise.** Migrating the data does not
turn anything off. Switching where new sales happen is a separate, later, deliberate
decision — see `COMMERCE-DECISION.md`.

## The one thing that has to happen twice

Customer and order data goes stale the moment you copy it — people keep buying.
So the migration runs in two passes:

1. **Now — the structure pass.** Teams, leagues, divisions, tournaments, games, videos,
   prices. This is the part that broke last time, so it gets all the review attention.
   Run it as many times as you like; it's read-only and re-runnable.
2. **Cutover day — the delta pass.** A final catch-up of everything that changed since
   pass 1, especially new orders and customers, run inside a short freeze window.

That's why the database export is a cutover-day task, not a today task.

## Where each piece of your old site ends up

| On WordPress today | Becomes, on GameFilmNow |
|---|---|
| Team posts / team pages | `organizations` → `teams` → `squads` |
| League taxonomy or league meta field | `organizations` |
| Division / age group (wherever it's hiding) | `squads.division_norm` |
| Tournament posts *or* tournament taxonomy | `events` (kind = tournament) + `event_rounds` |
| Season | `events` (kind = season) |
| Game posts | `games`, each attached to exactly one event |
| YouTube / Vimeo links in any field or body text | `media_assets` |
| WooCommerce products | `products` (live_stream, recording, bundle, passes…) |
| WooCommerce orders | `orders` + `order_items` |
| What each order bought access to | `entitlements` ← this is what keeps past purchases working |
| WordPress users | `users` + `user_roles`, passwords carried over |
| Old page URLs | `redirects` (301s, so bookmarks and Google keep working) |

Full field-level detail: `DATA-MODEL.md`. Step-by-step operator instructions:
`MIGRATION-RUNBOOK.md`.
