# Customer Database — the plan

**Goal:** one real account that works on every phone, tablet, TV and computer, on all three sites.
Purchases, Player Passes, devices, Top 20 lists, fans and team looks are kept safely on our server instead of in one browser.

**Status (Dec 17, 2026):** **Phase 1 is built** and switches on by itself once the database is connected (section 9).
Until then the live site keeps the old browser-only accounts, so nothing breaks.

---

## 1. The choice

| | Pick | Why |
|---|---|---|
| Database | **Postgres on Neon, added from Vercel → Storage** | Lives inside the Vercel account we already use. No separate login. A free plan covers launch, and paid plans grow with use (check current Neon pricing when we pass the free limits). Automatic backups and point-in-time restore. |
| Server code | **Keep the static pages + the `/api` functions we already have** | All 60+ pages already call one small set of functions (`GFNAcct.user()`, `.buy()`, `.owned()`, `.devices()`…). We swap what's *inside* those functions from "browser" to "server", and the pages don't change. |
| Sign-in | **Our own** (email + password, plus "email me a link") | The staff sign-in already works this way (scrypt hashes, signed tokens, `api/auth.js`). One system for customers and staff. Old WordPress passwords keep working (section 5). |
| Files (logos, music, uploads) | **Vercel Blob** (already set up) | The database only keeps the link. |

**Not doing (on purpose):** the older idea in `docs/TODO-AFTER-BUILD.md` of rebuilding everything in Next.js + Supabase. It would mean rewriting every page we just polished. Supabase is still a fine fallback if we ever want its built-in login screens, and the tables below work there too.

---

## 2. What moves off the browser

| In the browser today | Becomes | Phase |
|---|---|---|
| `gfn_state`, `gfn_accounts` (the account, role, kids, follows, purchases) | `accounts`, `players`, `follows`, `purchases` | 1–2 |
| `gfn_device_id` + the account's device list | `devices` (the server enforces 2 per family, 3 per fan or coach) | 2 |
| Player Pass → consent signed | `players.status` + `consents` | 2 |
| `gfn_brand` (team look preview), `db/brands.json` | columns on `teams` | 3 |
| `gfn_top20_<player>` | `top20` | 3 |
| `gfn_crm_*`, `gfn_em_used`, `gfn_em_extra` (Fans & Emails) | `contacts`, `email_sends` | 3 |
| `gfn_scout_threads`, `gfn_parent_msgs`, `gfn_scout_board` | `messages` (always parent ↔ scout, never the kid) | 3 |
| `gfn_board`, `gfn_board_votes`, `gfn_events`, `gfn_gc_<game>` | `posts`, `votes`, `team_events`, `comments` | 3 |
| `gfn_fan_likes`, plays liked/listed/tagged | `play_marks` | 3 |
| `gfn_privacy` (parent's privacy switches) | columns on `players` | 3 |
| `gfn_notify`, `gfn_academy`, `gfn_ai_credits`, `gfn_roster_add` | `settings`, `academy_progress`, `team_credits`, `players` | 3 |
| `db/users.json` (staff accounts in Blob) | `accounts.staff_role` | 1 |

**Stays in the browser (fine there):** demo mode (`gfn_demo_*`), tips seen/off, the hidden demo bar, Film Room view mode, and the kids' own songs (IndexedDB, until we store uploads).

**Goes away:** the `?gfn=…` link hand-off between sites. It carries the whole account in the URL today. It's replaced by a server sign-in that every site checks.

---

## 3. Tables (first draft)

Money is stored in cents. Every table has `created_at`. IDs are short random strings like today's (`U…`, `P…`).

```sql
-- people
accounts      (id, email UNIQUE, name, phone, role  -- fan | parent | coach | scout
               , staff_role                          -- null | owner | admin | staff | uploader
               , pw_hash, pw_kind                    -- 'scrypt' | 'wp' (old site, upgraded on first sign-in)
               , wp_user_id, email_verified_at, last_login_at, disabled_at)
sessions      (id, account_id, device_id, expires_at, revoked_at)
devices       (id, account_id, name, icon, last_seen_at, removed_at)
follows       (account_id, kind, target_id)          -- kind: team | player
family_links  (account_id, relative_account_id, label)

-- teams + film
orgs          (id, name, kind)                       -- league | program
teams         (id, org_id, name, squad, sport, logo_url, c1, c2, look_on, look_by)
events        (id, org_id, kind, name, starts_on, ends_on)   -- season | tournament
games         (id, event_id, home_team_id, away_team_id, away_name, starts_at,
               stream_start, stream_end, status, price_stream, price_rec, price_bundle,
               bunny_live_id, bunny_video_id, youtube_url_legacy, score_home, score_away)
products      (key PRIMARY KEY, kind, game_id, team_id, event_id, price, active)
               -- keys match today's: rec_g2, pass_eagles12u, playerpass_eagles12u_zach-riddle

-- money (written ONLY by the Stripe webhook, a staff grant, or the old-site import)
purchases     (id, account_id, product_key, amount, source  -- stripe | wp_import | staff_grant | promo
               , stripe_session_id UNIQUE, wp_order_id, refunded_at, refunded_by)

-- kids (no phone, no email, no address on a player — ever)
players       (id, slug UNIQUE, team_id, first_name, last_initial, number, position,
               parent_account_id NOT NULL, status  -- consent_pending | active | paused
               , pass_purchase_id, public_profile, show_stats, scouts_ok, allow_download)
consents      (id, player_id, parent_account_id, signed_name, signed_at, ip, form_version)

-- fundraising + fans (adults only)
top20         (id, player_id, slot 1-20, name, relation, email, phone, opted_in_at, bought_at)
contacts      (id, team_id, name, email, phone, source, tags, unsubscribed_at)
email_sends   (id, team_id, subject, sent_count, sent_at, sent_by)

-- film room
play_marks    (account_id, play_id, kind)            -- like | list | tag
comments      (id, game_id, play_id, account_id, body, hidden_at)
posts, votes, team_events, messages, settings, academy_progress, team_credits

-- support (move from Blob when convenient)
leads, cases, audit_log (who changed what, for refunds, role changes and consent)
```

---

## 4. How sign-in works across the three sites

- **Now (on `*.vercel.app`):** the three sites are different web addresses, so a login cookie can't be shared between them. Every site already sends `/api/*` to the store project, so each site talks to the same server. After you sign in, the browser keeps a sign-in token. Following a link to another site passes a **one-time, 60-second code** (not the account) that the next site trades for its own token.
- **After the domain moves (`mygamefilmnow.com`, `app.`, `team.`):** one secure cookie on `.mygamefilmnow.com` works on all three. No codes needed.
- **Devices:** each sign-in is tied to a device. When a family's 2 (or a fan's 3) are used, the next sign-in asks which one to remove. The **video link is only handed out by the server** after it checks the purchase and the device. That's what makes the paywall real (today it's checked in the browser).
- **Forgot password / email-me-a-link:** needs the email-sending service from the launch checklist.

---

## 5. Bringing the old WordPress customers over

1. You send the full database backup privately (see `LAUNCH-CHECKLIST.md`). It never goes in the repo.
2. An import script reads it on a private machine and writes straight into the new database:
   - `wp_users` → `accounts` (`pw_kind='wp'`, the old password hash kept as-is)
   - WooCommerce (or the store plugin's) orders → `purchases` (`source='wp_import'`, `wp_order_id`)
   - products and posts → `games` / `products`, with the YouTube link in `youtube_url_legacy` until each video moves to Bunny
3. **Old passwords:** the first time someone signs in, we check their password against the old WordPress hash. If it matches, we save a new scrypt hash and they never notice. People who don't remember it use "email me a link".
4. A dry run on a copy first, then the real import on the cut-over weekend, then the "we've updated" email.
5. The import is safe to run twice: it skips anyone already there (matched on email / `wp_order_id`).

---

## 6. Build order

| Phase | What ships | What people notice |
|---|---|---|
| **1 · Accounts** | Database added; `accounts`, `sessions`, `devices`; `/api/account` (sign up, sign in, sign out, me, forgot password); staff accounts moved in; `GFNAcct` reads and writes the server on the live site, stays in the browser in demo mode | One login works on every device. Demo mode unchanged. |
| **2 · Purchases + passes** | `products`, `purchases`, `players`, `consents`; Stripe Checkout + webhook (the Stripe plan); server checks before a video link is handed out; device limit enforced | Buy once, watch anywhere. Player Pass → consent → Film Room is real. |
| **3 · Team data** | Team looks, Top 20, Fans & Emails, board, comments, likes/lists/tags, scout ↔ parent messages, privacy switches | Coaches and parents see the same thing on every device. |
| **4 · Old site import** | Import script, dry run, cut-over weekend, "we've updated" email | Old customers sign in with their old email and see what they bought. |

Phases 1 and 2 are the launch blockers. Phase 3 can follow a page at a time.

---

## 7. Kid-safety rules the database enforces (not just the pages)

- A `players` row has **no contact fields**. Every message, notification and scout request goes to `parent_account_id`.
- A player is not `active` (no Film Room, no public profile) until a `consents` row exists.
- Scouts can read only players with `scouts_ok = true`, and can write only to the parent.
- `top20` and `contacts` hold **adults** the parent or coach added, with opt-out honored (`unsubscribed_at`).
- Refunds, role changes, consent and staff edits are written to `audit_log`.

---

## 8. What I need from you

1. **Say yes to Neon Postgres.** Then in Vercel: **Storage → Create Database → Neon → connect it to `gamefilmnow-app`** (about 2 minutes; it adds the connection setting itself). Or tell me to try adding it from here.
2. **Pick the email sender** for password links and receipts (Resend or Postmark are the simple ones; GoHighLevel can send marketing email but is slow for "your login link").
3. **When the domain moves:** confirm we'll use `app.mygamefilmnow.com` and `team.mygamefilmnow.com`, so the shared login cookie can be turned on.
4. **The old-site backup** (already on the launch checklist), sent privately.

Once #1 is done, Phase 1 is about one working session: tables, the account API, swapping `GFNAcct`, and testing on phone, tablet and desktop.

---

## 9. Phase 1 — what's built, and how to switch it on

**Switch it on (2 minutes, in Vercel):** Storage → **Create Database** → **Neon** (the free plan is already on the team) →
connect it to **`gamefilmnow-app`** (Production + Preview) → then redeploy `gamefilmnow-app` (Deployments → ⋯ → Redeploy).
The integration adds `DATABASE_URL` itself. The tables are created on the first visit. Nothing else to set.

Check it worked: `https://<store address>/api/account` shows `{"ready":true}`.

**What's in it**

| Piece | Where |
|---|---|
| Tables (accounts, sessions, devices, follows, purchases, players, handoffs, audit log), created on first use | `sites/app/api/_db.js` |
| Sign up, sign in (with "pick a device to sign out" at the limit), me, update name/mobile/follows, change password, remove a device, sign out, one-time cross-site code | `sites/app/api/account.js` |
| Staff Desk → **🙋 Customers**: find by name/email/mobile; set a temporary password; make someone a Coach (with their teams) or Scout; give or take back a game or pass; sign out all devices; switch an account off | `sites/app/staff.html` + the `staff_*` actions in `account.js` |
| The pages: `GFNAcct` keeps a copy of the server account, refreshes it on every page, sends name/mobile/follows changes; demo mode untouched | `sites/app/assets/account.js` (same file in `team/`) |
| Sign-in box: real errors, "Forgot password?" → a person on the team, device picker when full | `sites/app/assets/app.js` |
| Links to another of our sites carry a one-time 60-second code (`?gfnc=`) instead of the account | `sites/*/assets/links.js` |
| My Account → Devices: change password | `sites/app/account.html` |

**Rules the server keeps:** a customer can change only their name, mobile and follows. Role, coached teams, purchases and passes are
set by staff (and later by Stripe and the old-site import). Passwords: scrypt, at least 8 characters. 8 wrong tries in 15 minutes
locks that email for 15 minutes. Every staff change is written to `audit_log`.

**Not in Phase 1 (on purpose):** buying (Stripe — Phase 2), so checkout on the live site still says "coming soon" and takes a
waitlist lead. Self-serve "email me a reset link" waits for the email sender; until then "Forgot password?" goes to a person and staff
set a temporary password. Old-site passwords are checked in Phase 4; until then those customers are told to tap "Forgot password?".
Staff accounts stay where they are (`/api/auth`) — moving them in is a later tidy-up, not needed for launch.

**Tested locally on a real Postgres 16** (sign up → reload → follow → devices → change password → wrong password → phone sign-in →
4th device picker → the removed device is signed out → one-time code to another site (works once, same device) → demo mode and back →
Staff Desk finds the customer, makes them a coach and gives a game → the customer sees Coach Tools and the game → sign out),
plus "no database yet" falls back to the browser account, and the page-error sweep across all three sites.
