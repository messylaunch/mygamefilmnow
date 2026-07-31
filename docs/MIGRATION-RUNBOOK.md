# The Migration Runbook

**For:** Michael Quinn · **About:** moving everything off `www.mygamefilmnow.com` (WordPress +
WooCommerce, on SiteGround) onto the new GameFilmNow platform.

This is the list of instructions you asked for. It is written to be followed literally, in order,
by someone who runs a business — not by an engineer. Every step is numbered. Anything technical is
explained the first time it appears.

**You can read this and do the SiteGround/WordPress parts on your phone.** The parts where you type
commands need a laptop (yours, or mine — see §1.9). That is the only place a phone won't do.

---

## Contents

| § | What's in it |
|---|---|
| [0](#0--the-sixty-second-version) | The sixty-second version |
| [1](#1--what-i-need-from-you-and-how-to-get-it) | What I need from you, and how to get it (click by click) |
| [2](#2--the-promises-what-cannot-happen) | The promises — what cannot happen |
| [3](#3--the-run-step-by-step) | The run, step by step (copy-paste commands) |
| [4](#4--the-review-console-clearing-the-decision-queue) | The review console: clearing the decision queue |
| [5](#5--reading-the-report) | Reading the report |
| [6](#6--the-cutover-plan) | The cutover plan (dated, with rollback at every stage) |
| [7](#7--verification-checklist-proving-nothing-was-lost) | Verification checklist — proving nothing was lost |
| [8](#8--faq--troubleshooting) | FAQ / troubleshooting — the 20 things most likely to go wrong |
| [9](#9--cheat-sheet) | Cheat sheet |
| [10](#10--glossary) | Glossary |

Two companion documents:

- **`docs/SOURCE-SYSTEM.md`** — what we're copying FROM and TO. Read it if you're ever confused
  about which system is which.
- **`docs/DATA-MODEL.md`** — how leagues, teams, divisions, tournaments and games fit together on
  the new platform, and exactly why the old structure broke.

---

## 0 · The sixty-second version

1. You give me **one or more ways to read** the old site (§1). The database export is the best one.
2. I run a program that **reads** the old site and writes clean data files onto a laptop. It never
   writes anything back. Your live site keeps running and taking money the entire time (§2).
3. The program tells me what it couldn't decide by itself — "are these two teams the same team?" —
   and **you answer those questions in a simple checklist screen** (§4).
4. It produces a **report** that proves nothing was lost: revenue to the cent, order counts, every
   old link mapped to a new one (§5, §7).
5. We run it again for real, on cutover day, in a short freeze window, and flip the switch (§6).
6. **Only after everything is verified** do any customers get told anything. Nobody gets an email
   or a text as a side effect of the migration. Ever. That announcement is a separate button you
   press when you're ready.

**What you get out of it:** every customer keeps their password (no "reset your password" email),
every past purchase still plays on day one, and every old bookmark and Google result still works.

---

## 1 · What I need from you, and how to get it

There are five things I can be given. **You do not need all five.** Here is the honest ranking, and
what each one actually unlocks.

| # | What | Time to get | What it unlocks | Without it |
|---|---|---|---|---|
| 1.1 | **Database export (SQL dump)** | 10–20 min | Everything. **The only path that carries passwords over.** Hidden fields, deleted drafts, order line items, HPOS orders. | Every customer is forced to reset their password. |
| 1.2 | **WordPress Application Password** | 3 min | Live read of posts, pages, teams, games, users list, categories. Lets me probe the site's structure. | Must rely on a dump or an export file. |
| 1.3 | **WooCommerce API keys (read-only)** | 3 min | Orders, refunds, products, variations, customers — with Woo's own totals, which is what makes the revenue check exact. | Order data comes from the dump instead (fine, but the refund math is reconstructed rather than read). |
| 1.4 | **WXR export file** (Tools → Export) | 5 min | Posts, pages, teams, games, custom fields — no credentials needed. A good fallback. | Nothing, if you have 1.1. |
| 1.5 | **GitHub access to the WP project repo** | 2 min | The *names* of your custom fields and post types, so the mapping is exact instead of guessed. **Contains zero customer data.** | I infer field names from the data itself (works, but produces more questions for you in §4). |

**The shortest good path: 1.1 + 1.5.** The database export plus a look at the theme/plugin code is
enough to do the whole job correctly.
**The shortest path that needs no file transfer at all: 1.2 + 1.3** — but read the password warning
in 1.1 before choosing it.

---

### 1.1 The database export — *the important one*

This is a single file containing everything WordPress knows: every customer, every order, every
team, every game, every price, and **every password hash**.

> **Why it matters more than anything else on this list.** WordPress does not store passwords —
> it stores a scrambled fingerprint of each one (a "hash"). The REST API in 1.2 will *never* show
> you those, at any permission level, by design. If I don't have the database export, then on
> launch day every single one of your customers gets a "reset your password" email before they can
> log in. That is exactly the kind of friction that loses a parent who just wanted to watch her
> kid's game. **With the export, nobody resets anything — they log in with the password they
> already use.**

**Route A — phpMyAdmin (works for most sites, all on your phone or laptop browser)**

1. Go to **my.siteground.com** and log in.
2. Click **Websites** → your `mygamefilmnow.com` site → **Site Tools**.
3. In the left menu click **Site** → **MySQL**.
4. Click the **PHPMYADMIN** tab.
5. Find your WordPress database in the list and click **ACCESS PHPMYADMIN**. A new tab opens.
6. In the left column of phpMyAdmin, click your database name (usually something like
   `dbxxxxxxx_wp` — if there are several, the right one has tables starting with `wp_`).
7. Click the **Export** tab across the top.
8. Export method: choose **Custom**.
9. Under **Tables**, leave **all** tables selected. (Do not deselect anything. The tables you think
   are junk are where the order line items live.)
10. Under **Output**, tick **Save output to a file**, and set **Compression** to **gzipped**.
11. Under **Format-specific options**, leave the defaults, but confirm **Add DROP TABLE** is
    **unticked** (we are only reading — a dump with DROP statements in it is a loaded gun).
12. Scroll to the bottom, click **Export**. A file downloads, named something like
    `dbxxxxxxx_wp.sql.gz`. That's it.

**Route B — SSH (use this if Route A times out; needs GrowBig plan or above)**

1. Site Tools → **Devs** → **SSH Keys Manager** → create a key, and note the SSH host/port shown on
   that page.
2. Site Tools → **Site** → **MySQL** → **Database** tab: note the database **name**, and under
   **Users**, the database **username**. If you don't know the password, create a new database user
   with **All privileges** on that database and use it (delete it afterwards — see 1.8).
3. From a laptop terminal, connect over SSH, then run:

   ```bash
   mysqldump -u DBUSER -p --single-transaction --quick --default-character-set=utf8mb4 DBNAME \
     | gzip > ~/gfn-dump.sql.gz
   ```

   `--single-transaction` is what makes this safe on a live site: it takes a consistent snapshot
   **without locking your store**. Customers can keep checking out while it runs.
4. Download `~/gfn-dump.sql.gz` (Site Tools → **Site** → **File Manager**, or `scp`).

**What "good" looks like:** the file is at least a few megabytes, and its name ends `.sql` or
`.sql.gz`. If it's under ~200 KB something went wrong — see §8.5.

**If the export is too big to download,** see §8.5. There is a way to export the essential tables
only, and it still carries the passwords.

---

### 1.2 A WordPress Application Password

This is **not** your login password. It's a separate, revocable key that lets a program read the
site over the internet. You can delete it at any moment and nothing else breaks.

1. Log in to `www.mygamefilmnow.com/wp-admin` as an administrator.
2. In the left menu click **Users** → **Profile**. (Or **Users → All Users →** click your own name.)
3. Scroll near the bottom to **Application Passwords**.
4. In **New Application Password Name** type: `GFN migration (read only)`
5. Click **Add New Application Password**.
6. WordPress shows a 24-character code with spaces, like `abcd EFGH 1234 ijkl MNOP 5678`.
   **It is shown once.** Copy it now. (The spaces are part of it — keep them.)
7. Hand it over using §1.7. Revoke it later with the **Revoke** button on the same screen.

**What this unlocks:** posts, pages, your custom team/game types, categories, the user list, and —
importantly — a *structural probe* that tells me exactly what plugins and field names your site
uses, so I stop guessing.

**What this does NOT unlock:** password hashes (never), and any custom field whose name starts with
an underscore (`_gfn_game_id`, `_youtube_url`, `_price`). WordPress hides those from the API on
purpose. That's roughly 3 out of every 4 fields on a Crocoblock/ACF-era site. This is why 1.1 exists.

*If the screen has no "Application Passwords" section:* your site is not on HTTPS (it is, so
unlikely), or a security plugin disabled the feature — see §8.2.

---

### 1.3 WooCommerce REST API keys (read-only)

1. In `wp-admin`, go to **WooCommerce** → **Settings**.
2. Click the **Advanced** tab.
3. Click the **REST API** link (it's a sub-tab under Advanced).
4. Click **Add key** (or **Create an API key**).
5. Fill in:
   - **Description:** `GFN migration (read only)`
   - **User:** yourself (an administrator)
   - **Permissions:** **Read** — ⚠️ *not* "Read/Write". Read is all I need and all you should give.
6. Click **Generate API key**.
7. You get a **Consumer key** starting `ck_...` and a **Consumer secret** starting `cs_...`.
   **They are shown once.** Copy both. (There's a QR code too — ignore it.)
8. Hand them over using §1.7. Revoke later with **Revoke** on the same screen.

**What this unlocks:** every order with its real status and refund totals, every product including
variations and grouped bundles, and the customer records. Woo's own numbers are what make the
"revenue to the cent" check in §7 a genuine proof rather than my arithmetic agreeing with itself.

---

### 1.4 A WXR export (the no-credentials fallback)

1. In `wp-admin`, go to **Tools** → **Export**.
2. Choose **All content**.
3. Click **Download Export File**. You get an `.xml` file.

**What this unlocks:** posts, pages, custom post types (teams, games, tournaments), their custom
fields, categories and tags. No credentials, no API, nothing to revoke.

**What it does not contain:** passwords, and — on any modern WooCommerce — **your orders**. Recent
WooCommerce stores orders in its own tables, not as WordPress posts, and the exporter doesn't reach
them. So a WXR alone will look like your store has never sold anything. Don't be alarmed by that;
it's a known limitation, not lost data (§8.6).

---

### 1.5 GitHub access to the WordPress project repo — *be precise about this one*

You offered: *"I don't care if I have to connect GitHub to my current project and give you access."*
Here is exactly what that does and doesn't do, so you don't spend an hour on something that turns
out to be the wrong hour.

**What the repo gives me — genuinely useful:**

- The **theme and plugin code**, which is where your custom post types are declared
  (`register_post_type('gfn_team', …)`). That tells me the real internal names.
- **Field definitions** — an `acf-json/` folder, or JetEngine/Crocoblock configuration, or a
  `functions.php` full of `register_meta` calls. This is the difference between me *knowing*
  that `jet_division` is the age group and me *inferring* it from the fact that it usually says
  "12U".
- **Meta key names**, including the hidden underscore ones (`_gfn_game_id`, `_youtube_url`).
- The **permalink structure** and rewrite bases, which is what the 301 redirect map is built from.

Net effect: fewer guesses, fewer questions for you in §4, a more exact mapping.

**What the repo does NOT give me — and this is the important half:**

- **No customers. No orders. No revenue. No teams. No games. No videos. Not one row.**
- All of that lives in the **MySQL database** on SiteGround, which is not in any Git repository and
  never will be. Code and data are different things.

**So:** the repo alone is not enough to migrate anything. Give it to me *in addition to* §1.1, not
*instead of*. If the WordPress site was never pushed to GitHub at all (very common for a site built
in the admin panel with Crocoblock), that's fine — skip this item entirely and nothing is lost
except a bit of my guessing.

**How to grant it:** on github.com open the repository → **Settings** → **Collaborators and teams**
→ **Add people** → **Read** access. Read is enough. Remove access when the migration is done.

---

### 1.6 Which combination should you actually give me?

| Your situation | Give me |
|---|---|
| You want this done properly, once | **1.1 (dump) + 1.3 (Woo keys) + 1.5 (repo if it exists)** |
| You want it done without moving any file off SiteGround | 1.2 + 1.3, and accept that customers must reset passwords — or use §1.9 |
| You want to start today with zero risk and zero credentials | 1.4 (WXR). We'll do the structure pass now and get the dump on cutover day |
| You can't get any of them right now | Say so. The pipeline runs against a built-in synthetic test site (§3.3) so we can prove it works while you sort access out |

---

### 1.7 How to hand these over safely

Rules, in order of importance:

1. **Never paste a password, API key or database credential into a chat window** — any chat window,
   including this one. Chat logs get retained, indexed, and forwarded.
2. **Never email them.** Email is stored forever, on at least four servers you don't control.
3. **Never commit them to a repository**, even a private one, even briefly. Git remembers deleted
   files forever; deleting the file does not delete the secret from the history.

**Do this instead, best first:**

- **Best — don't hand anything over at all.** Run the migration yourself on your own laptop
  (§1.9). The credentials and the dump never leave your machine. This is genuinely the option I'd
  pick if it were my business.
- **Good — a password manager's secure share.** 1Password ("Share Item"), Bitwarden Send, or
  Dashlane: create a link that **expires in 24 hours** and can be **viewed once**. Send the link
  one way (text) and, if the tool supports it, the access code another way (voice).
- **Good — for the database file:** put the `.sql.gz` in a private cloud folder (Google Drive,
  Dropbox) shared **with one named person only**, never "anyone with the link". Delete it the day
  the migration is verified.
- **Acceptable, only if nothing else is possible** — a private repo file, deleted and every
  credential rotated **the same day**. If you do this, understand that you are rotating because the
  secret is now permanently in the Git history, not as a precaution.

**Rotate everything when the migration is done** (put this on the §6 checklist — it's step D+1.6):

1. `wp-admin` → **Users → Profile → Application Passwords** → **Revoke** the migration one.
2. **WooCommerce → Settings → Advanced → REST API** → **Revoke** the migration key.
3. Site Tools → **Site → MySQL → Users** → delete any database user you created for Route B, or
   change its password.
4. Delete the `.sql.gz` from every cloud folder, laptop, and Downloads folder it landed in. It
   contains every customer's email and every order. Treat it like a filing cabinet full of
   receipts, because that's what it is.
5. github.com → repo **Settings → Collaborators** → remove access.

---

### 1.8 What I will never ask you for

Because if anyone ever does, it's a scam:

- Your SiteGround account password, or your WordPress admin login password.
- Your Stripe or PayPal live secret keys.
- Access to your bank or merchant account.
- Write permission on anything. Every credential above is **read-only**, and the extraction code
  physically refuses to send a non-read request.

---

### 1.9 The option where you hand over nothing

Everything in §3 runs on a laptop with nothing installed but Node (which is free and takes two
minutes). If you'd rather:

1. You install Node on your Mac/PC.
2. You put your own dump next to the tool.
3. You run six copy-paste commands.
4. You send me only `migration/out/report.html` and `migration/out/issues.jsonl` — which contain
   counts, structure and problems, and **no customer PII**.

That gets you every benefit of the review with zero credential handling. §3 is written so this is
genuinely doable by a non-engineer. If you get stuck at any step, stop and send me the exact text
of the error — don't improvise.

---

## 2 · The promises — what cannot happen

These are not policies I intend to follow. They are enforced in the code, and there are tests that
fail if any of them stops being true.

| # | Promise | How it's enforced |
|---|---|---|
| 1 | **Nothing is ever written to your live WordPress site.** No edit, no delete, no plugin toggled, no setting changed. | The network layer refuses any request that isn't a read. There is no code path in the extraction stage that can even ask for a write. |
| 2 | **Your live site keeps running and keeps taking orders** through the entire process. | We only read. The SSH dump uses a snapshot mode that doesn't lock the store. |
| 3 | **No customer receives an email or a text as a result of the migration.** Not a welcome, not a password reset, not a receipt, not a "we've moved". | Every migrated account is written with a `suppress_notifications` flag set. The GoHighLevel export writes **files to your disk only** — it never calls GoHighLevel. The announcement is a separate, deliberate step you take in §6, D+2. |
| 4 | **No child is ever contacted.** | Accounts detected as minors are excluded from the contact export by policy, and a minor with a contactable address and no linked parent is reported as a **blocker** that stops go-live. |
| 5 | **Nothing goes live until you say so.** | The whole thing writes to a folder called `out/` on a laptop. Loading it into a real database is a separate command you run on purpose. |
| 6 | **Every step has a dry run, and dry run is the default.** | You have to type `--write` to turn it off. Forgetting a flag can only ever make it *safer*, never riskier. |
| 7 | **Re-running is safe and can never duplicate anything.** | Every row's identity is calculated from its own content, so the second run recognises the first run's rows and updates them in place. This is the specific thing that failed last time (§8.14). |
| 8 | **Nothing is deleted quietly.** If a re-run would remove more than 5% of what exists, it stops and asks. | A safety gate compares each run against the previous one and aborts on a destructive surprise unless you explicitly override it. |

---

## 3 · The run, step by step

### 3.1 The only prerequisite

There is nothing to install. No `npm install`, no build step, no dependencies, ever. The one thing
you need is Node — a free program that runs JavaScript.

1. Open a terminal.
   - **Mac:** press `⌘ + Space`, type `Terminal`, press Enter.
   - **Windows:** press the Start key, type `PowerShell`, press Enter.
2. Type this and press Enter:

   ```bash
   node --version
   ```

3. **If it prints `v20.6.0` or higher** (e.g. `v22.14.0`) — you're done, go to 3.2.
4. **If it says "command not found"** — go to <https://nodejs.org>, download the **LTS** version,
   run the installer, accept every default, then **close and reopen the terminal** and try step 2
   again.
5. **If it prints something lower than v20.6.0** — install the LTS version over it, same as step 4.

Then get into the right folder (adjust the path if you put the repo somewhere else):

```bash
cd ~/mygamefilmnow/migration
```

Everything from here on assumes you're in that folder. If a command says "no such file or
directory", you're in the wrong place — run the `cd` line again.

---

### 3.2 Prove the tool works before pointing it at anything real

Do this first. It takes about ten seconds, needs no internet, no credentials and no live site.

```bash
node src/cli/migrate.js all --source=fixtures --offline
```

This runs the entire pipeline against a **synthetic test site** that ships with the tool — a fake
WordPress site deliberately built with every mess we expect on yours: duplicate teams, three
different names for the same age group, a tournament stored two different ways, a deleted product
still attached to a live order, mojibake in a coach's name, and so on. It's in
`migration/fixtures/README.md` if you ever want to read the catalogue.

When it finishes, open the report:

```bash
open out/report.html            # Mac
start out\report.html           # Windows
xdg-open out/report.html        # Linux
```

You should see a page that starts with a verdict, then "Did anything get lost?", then a list of
decisions it wants from a human. **That page is the deliverable.** If you can read that page and
follow it, you can run this migration.

> If you prefer, `npm run fixtures` does the same thing. There is still nothing to install — the
> project has zero dependencies; `npm run` is just a shortcut for the same `node` command.

---

### 3.3 Configure it for your real site

1. Make your own config file (it's automatically excluded from Git, because it can hold
   credentials):

   ```bash
   cp config.example.json migration.config.json
   ```

2. Open `migration.config.json` in any text editor. The lines starting with `"//"` are comments
   explaining the line below them — read them. The ones that matter:

   | Setting | Set it to |
   |---|---|
   | `source.wpUrl` | `"https://www.mygamefilmnow.com"` |
   | `source.sqlDumpPath` | the path to your dump from §1.1, e.g. `"../source/gfn-dump.sql"` |
   | `source.wxrPath` | the path to your WXR from §1.4, if you have one |
   | `source.tablePrefix` | `"wp_"` unless your host used something else (§8.19) |
   | `site.timezone` | `"America/New_York"` |
   | `redirects.newBase` | `"https://app.mygamefilmnow.com"` |
   | `products.playerPassCents` | `7500` (that's $75.00 — see §8.7 on why prices are in cents) |
   | `products.highlightModeCents` | `4000` ($40.00) |

   Leave `matching.autoMergeThreshold` and `matching.reviewThreshold` **alone**. Lowering
   `autoMergeThreshold` is precisely how teams got merged wrongly on the first attempt.

3. **Put credentials in the environment, not in the file.** Paste these into the same terminal,
   with your real values:

   ```bash
   export WP_URL="https://www.mygamefilmnow.com"
   export WP_USER="your-wordpress-login"
   export WP_APP_PASSWORD="abcd EFGH 1234 ijkl MNOP 5678"    # from §1.2, spaces included
   export WOO_KEY="ck_xxxxxxxxxxxxxxxxxxxxxxxxxxxx"          # from §1.3
   export WOO_SECRET="cs_xxxxxxxxxxxxxxxxxxxxxxxxxxxx"       # from §1.3
   ```

   (On Windows PowerShell use `$env:WP_URL="…"` instead of `export WP_URL="…"`.)

   Environment variables always beat the file, and they vanish when you close the terminal — which
   is exactly what you want. If you *must* put them in the file, that file is already gitignored;
   just never move it anywhere.

4. If your dump is gzipped, unzip it first:

   ```bash
   gunzip ~/Downloads/dbxxxxxxx_wp.sql.gz
   ```

---

### 3.4 Step 1 — Probe: "what is actually on this site?"

```bash
node src/cli/migrate.js probe
```

*(If your copy of the tool doesn't recognise `probe` as its own command, run
`node src/cli/migrate.js extract --limit=1` instead — the probe always runs automatically as the
first thing `extract` does, and writes the same files.)*

**What it does:** connects once, read-only, and works out — with no prior knowledge of your site —
the WordPress version, every post type you have (including custom ones I've never heard of), every
taxonomy, whether WooCommerce is present, **which custom-field plugin you're on** (ACF vs
JetEngine/Crocoblock vs Pods vs Toolset vs Meta Box), your permalink structure, whether your orders
are in the modern tables or the old ones, and a census of **every custom field name with example
values and a guess at what it means**.

**What you get:**

- `out/raw/site-fingerprint.md` — **read this one.** It's in English, it leads with "Read this
  first", and it tells you things like *"77 fields are invisible to the REST API — prefer the SQL
  dump"* and *"Two different custom-field systems left data behind"*.
- `out/raw/site-fingerprint.json` — the same thing for the machine.

**Why this step exists:** nothing downstream hard-codes anything about your site. It adapts to what
the probe finds. If you added a post type last year that I've never been told about, the probe finds
it and it gets migrated. This is how "we didn't know that field existed" stops being a failure mode.

**Read the top of the `.md` file before continuing.** If it says a source is unreachable or a whole
post type couldn't be read, fix that now — §8 covers the usual causes — rather than discovering it
three stages later.

---

### 3.5 Step 2 — Extract: copy everything down, read-only

```bash
node src/cli/migrate.js extract
```

**What it does:** reads every post, page, team, game, tournament, taxonomy term, user, product,
order, refund, comment and media item, from whichever sources you configured, and writes them
verbatim to disk. It interprets nothing at this stage — that's deliberate, so that a
misunderstanding later can be diagnosed without touching your site again.

When more than one source is available it uses a documented precedence and **merges field by field**
— so a field the API can see and a field only the dump can see end up on the same record. Posts and
users prefer the dump; products and orders prefer WooCommerce.

- It is **polite**: 2 requests at a time, 60 per minute, so SiteGround's firewall never sees a
  reason to block you.
- It **caches**. Interrupt it with `Ctrl+C` and run it again — it picks up where it left off and
  doesn't re-download what it already has.
- It **never fails the run over one bad record.** A record it can't parse becomes a logged issue and
  it keeps going.

**What you get:** `out/raw/*.jsonl` — one file per kind of thing (`posts`, `users`, `orders`,
`products`, `terms`, `media`), plus `out/raw/_extract-summary.json` telling you how many of each and
which source each came from.

**Sanity check:** open `out/raw/_extract-summary.json` and look at `counts`. If `orders` is 0 and
you know you've sold things, stop — that's §8.6.

**Smoke-test variant:** add `--limit=25` to grab only 25 of each kind. Good for a first look.

---

### 3.6 Step 3 — Resolve: work out what's the same thing as what

```bash
node src/cli/migrate.js resolve
```

**What it does:** this is the stage that failed last time, so it's the one with all the safeguards.
It decides which records refer to the same real-world thing.

- `Lakeland Eagles 12U`, `Lakeland Eagles - 12U`, `LAKELAND EAGLES 12u` and `Lakeland Eagles (12U)`
  are **one team**. It merges them automatically, because they score a perfect match.
- `Lakeland Dreadnaughts` (the high school) and `Lakeland Little League Dreadnaughts 10U` are
  **two different teams**, and it will not merge them at any score — "little league" is a hard
  blocker against "high school varsity". It puts the pair in front of you to confirm the refusal.
- `Winter Haven Storm 10U` and `Winter Haven Storm 12U` are **one team with two squads**. Never
  one squad. Never two teams.
- **Two customer accounts are never merged automatically**, no matter how obvious it looks.
  Un-merging two people who turned out to be different is unrecoverable.

Anything it isn't sure about becomes a question for you rather than a guess.

**What you get:** `out/review/*.csv` — one row per question, each with the recommended answer, the
score, and the evidence. Plus `out/review/review-bundle.json`, which is what the review screen reads.

Now go to §4, answer the questions, and **run this exact command again**. Your answers outrank the
scores from then on, permanently.

---

### 3.7 Step 4 — Transform: turn WordPress into GameFilmNow

```bash
node src/cli/migrate.js transform
```

**What it does:** converts the raw records into the new model — organizations, teams, squads,
events, games, products, orders, entitlements, users, roles, media, redirects. This is where
`12-U` and `12 and Under` both become the squad `12u`, where a tournament stored as a taxonomy term
and a tournament stored as a post both become an `event`, where a price string `"1,299.00"` becomes
exactly `129900` cents, and where a YouTube link in five different URL shapes becomes one video.

**What you get:** `out/canonical/*.jsonl` — one file per kind of thing on the new platform, in the
order they'd have to be inserted into a database. Plus `out/canonical/_rejected.jsonl` for anything
that failed validation — **quarantined, never silently dropped.**

---

### 3.8 Step 5 — Load (a.k.a. "emit"): produce the importable files

```bash
node src/cli/migrate.js load
```

**What it does:** turns the canonical data into the actual artifacts. Still a dry run — nothing is
sent anywhere.

**What you get:**

| File / folder | What it is |
|---|---|
| `out/sql/apply.sql` + `out/sql/0NN-*.sql` | The database import for the new platform, in dependency order. Every statement is an "insert-or-update", so applying it twice is harmless. |
| `out/csv/*.csv` | The same data as spreadsheets, one per entity — open them in Excel to eyeball anything. |
| `out/redirects.csv` and `out/redirects/` | The 301 map: every old URL → its new home, emitted as `.htaccess` (what SiteGround uses today), Nginx, Netlify `_redirects` and Vercel `vercel.json` so it works wherever `www` ends up. |
| `out/ghl/contacts.csv`, `tags.csv`, `excluded.csv`, `custom-fields.csv` | GoHighLevel import files. **Files on your disk. Nothing is transmitted.** `out/ghl/README.md` tells you how to import them without triggering a single automation. |
| `out/gfn-migration-bundle.json` | The whole migration as one file. |
| `out/idmap.json` | The ledger of "this old thing became that new thing". This file is what makes re-running safe — don't delete it. |

Before it writes anything it runs a **safety gate**: if this run would remove more than 5% of what
the previous run produced, it stops and explains, rather than quietly wiping rows. Overriding it
takes an explicit `--force`, and you should not use `--force` until you've read §8.14.

---

### 3.9 Step 6 — Report: the thing you actually read

```bash
node src/cli/migrate.js report
open out/report.html
```

**What it does:** compares the source against the result and produces a verdict page. See §5 for how
to read it.

---

### 3.10 The whole thing in one command

Once you've done it step by step at least once:

```bash
node src/cli/migrate.js all
```

That runs extract → resolve → transform → load → report in order, still as a dry run.

**When the report is clean and you have decided to go**, and only then:

```bash
node src/cli/migrate.js all --write
```

`--write` is the only way to turn off dry-run mode. There is no config setting that quietly does it
for you, and no way to do it by accident.

> **Even `--write` sends nothing to a customer.** It writes the real output files and marks the run
> as authoritative. Actually loading them into the new database is you running `psql … -f apply.sql`
> (§6, D0.6), and telling customers is you pressing send in GoHighLevel (§6, D+2).

---

### 3.11 Every flag, and when you'd use it

```
node src/cli/migrate.js <stage…> [flags]

Stages   probe · extract · resolve · transform · load · report · verify · all
```

| Flag | What it does | When you'd use it |
|---|---|---|
| `--dry-run` | The default. Writes to `out/` only. | Never needed — it's already on. Type it if you want to be sure. |
| `--write` | The only way to turn dry-run off. | Cutover day, after the report is clean. |
| `--source=fixtures` | Run against the built-in synthetic test site. | Proving the tool works (§3.2). |
| `--offline` | Use only what's already downloaded; error rather than touch the network. | Working on a plane, or proving a result didn't come from a fresh fetch. |
| `--only=teams,games` | Restrict to named parts. | Re-running one piece after a fix. |
| `--limit=N` | Take only N records of each kind. | A fast smoke test on a big site. |
| `--no-resume` | Ignore the ledger and reprocess everything from scratch. | Rare. After changing config that affects how things are interpreted. |
| `--config=<path>` | Use a different config file. | Keeping a "staging" and a "real" config side by side. |
| `--out=<dir>` | Write output somewhere else. | Keeping the parallel-run output separate from the cutover output (§6). |
| `--log-level=debug` | Show everything it's doing. | When something's wrong and you're about to ask me why. |
| `--force` | Override the destructive-change safety gate. | Almost never. Read §8.14 first. |

---

## 4 · The review console: clearing the decision queue

The resolver refuses to guess on anything consequential. Those refusals become a queue of questions,
and this is where you answer them. Budget 15–30 minutes for a real site. You only ever answer a
given question **once** — the answer is remembered forever, even if you re-extract the site from
scratch next month.

### 4.1 Open it

1. In your file browser, go to `mygamefilmnow/migration/review/`.
2. Double-click `index.html`. It opens in your browser. No install, no server, no internet.
3. Drag `migration/out/review/review-bundle.json` from your file browser **onto the page**. It loads.

   *Alternative, if you'd rather it loaded automatically and also showed the Issues screen:*

   ```bash
   cd ~/mygamefilmnow/migration && python3 -m http.server 8080
   ```

   then open <http://localhost:8080/review/> in your browser.

4. **If you haven't run anything yet**, the page loads a worked sample built from the synthetic test
   site, so you can practise on it with zero risk.

### 4.2 Work the queue

Each card shows one question, in plain English, with the recommendation already selected:

> *Confirm: "Lakeland Dreadnaughts" and "Lakeland Little League Dreadnaughts 10U" are NOT the same
> team.* — Recommended: **SEPARATE**. Reason: high-school level vs little-league level.

The four answers:

| Answer | Means |
|---|---|
| **MERGE** | These are the same thing. Combine them into one. All the old URLs will point at the survivor. |
| **SEPARATE** | Different things. Keep both. |
| **SKIP** | Don't migrate this at all. (Use for genuine junk — a test post, an abandoned draft.) |
| **LINK** | Attach this to that specific thing — used mainly for "which game does this product belong to?" |

Keyboard: `J`/`K` move, `Enter` accepts the recommendation, `S` skips, `U` undoes, `/` searches.
Accepting the recommendation is usually right; the recommendation is what the evidence says.

Your progress is saved in the browser as you go, so closing the tab loses nothing.

### 4.3 Save your answers and replay them

1. Press **Export decisions.json**. Your browser downloads `decisions.json`.
2. Move it into place:

   ```bash
   mv ~/Downloads/decisions.json ~/mygamefilmnow/migration/out/review/decisions.json
   ```

3. Re-run resolve:

   ```bash
   cd ~/mygamefilmnow/migration && node src/cli/migrate.js resolve
   ```

Your answers now outrank every score. Re-run `transform`, `load` and `report` and the questions are
gone.

### 4.4 The spreadsheet route (if you prefer Excel)

Every question also exists as a row in `out/review/*.csv`, with a blank **`DECISION`** column.

1. Open `out/review/teams-to-merge.csv` (or `users-duplicates.csv`, `products-to-games.csv`,
   `squads-to-review.csv`) in Excel or Numbers.
2. Type `MERGE`, `SEPARATE`, `SKIP` or `LINK` in the `DECISION` column. Use the `NOTE` column for
   anything you want to remember later.
3. Save as CSV, in place.
4. Re-run `resolve`. The CSV answers are read, folded into `decisions.json` automatically, and
   never asked again — even after the CSVs get regenerated.

Blank `DECISION` means "use the recommendation".

### 4.5 Why re-running is completely safe

This is the heart of why last time went wrong and this time doesn't.

Every row on the new platform gets its identity **calculated from its own content**, not handed out
in the order things happen to be processed. "Lakeland Eagles in the Mid-Florida league" always
produces the same identity, on every machine, on every run, forever.

That means:

- Run 1 creates the team. Run 2 calculates the *same* identity, finds it already there, and
  **updates** it. It cannot create a second one.
- Two files record this: **`out/idmap.json`** (which old record became which new one — a merge shows
  up as four old records pointing at one new one, and nothing is deleted to represent it) and
  **`out/review/decisions.json`** (every answer you've ever given).
- Delete `out/` entirely and re-run from scratch — as long as you keep those two files, you get
  byte-for-byte the same result.

So: **run it as many times as you like.** There is no penalty, no drift, and no duplicate-row
factory. That is exactly what "it just did not convert / overwrite" was, and it is structurally
impossible here.

---

## 5 · Reading the report

Open `out/report.html`. It's built to be read top to bottom, and it answers your questions in the
order you'd ask them.

### 5.1 The verdict (top of the page)

Either **"Ready to go live"** or **"Not ready to go live yet"** with the count of what's blocking.
Don't argue with it — go fix what it names.

### 5.2 "Did anything get lost?" — the reconciliation

This is the trust section, and the most important part of the page. Each row compares **what your
old site says** against **what the migration produced**, and shows a pass/fail:

| Check | What it's proving |
|---|---|
| Customer accounts | Every WordPress user became a user. Nothing merged them, so the counts must match exactly. |
| **Accounts that keep their password** | How many people will *not* be asked to reset. If this is low, you didn't give it the database dump (§1.1). |
| Orders | Every order migrated, **in every status** — failed, cancelled and on-hold ones too. The financial record is not optional. |
| **Gross revenue** | Your WooCommerce total vs the migrated total, **to the cent**. |
| **Refunds** | Same, for money refunded. |
| **Net revenue after refunds** | Same, for the number your accountant cares about. |
| Products | Every product, including variations and grouped bundles. |
| Order lines | Every line item on every order. |
| Order lines whose product was deleted | Kept, marked as orphans, with what the customer actually bought preserved so support can still answer the phone. |
| Games | Every game, from both eras of the site. |
| Games with film attached | How many games kept their video link. |
| **Purchases that unlock film on day one** | The proof that a 2025 buyer can still press play. |
| Fully refunded orders that still grant access | Must be zero. |
| **Old URLs that still work** | Redirect coverage. |
| **Migrated accounts that could be emailed** | The quiet-migration check. |
| **Minors with a contactable address and no parent** | Must be zero. Non-negotiable. |

**"Reconciled" means: the source number and the migrated number are identical, and where they're
not, every single differing record is named.** Not "close enough". Not "within rounding". Money is
compared in whole cents; one cent of drift is a failed check, not a rounding opinion.

The overall status is `pass` (everything reconciles), `warn` (something needs a look but isn't
dangerous), or `fail` (**stop — do not go live**).

### 5.3 What happens if I run this for real

A preview of the write run: how many rows would be created, how many updated, how many removed. If
the "removed" number surprises you, that's the safety gate doing its job — investigate before you
proceed.

### 5.4 League → team → squad → event → game

Your whole organisation, as a tree, the way it'll look on the new site. **This is the section where
you'll spot a wrong merge in five seconds**, because a team in the wrong league or a squad under the
wrong team is visually obvious here in a way it never is in a spreadsheet. Read it out loud to
yourself once.

### 5.5 Needs you — the decision queue

The same questions as §4, listed here so nothing hides. If this section isn't empty, you're not
done.

### 5.6 Issues — and what to do about each severity

| Severity | What it means | What you do |
|---|---|---|
| 🔴 **blocker** | Go-live is unsafe until a human decides. | **Fix or answer every one before cutover. No exceptions.** Typically: two teams that look identical but the guards refused to merge; an order that grants access to a game nobody can identify; a customer with neither a usable password nor an email; an old URL that would point at two different pages. |
| 🟡 **warn** | It migrated, but you should look. | Read them all once. Fix the ones that matter to a customer's experience. A game with a date but no time, a price that matched a game at 78% confidence, a timestamp that disagrees with itself by an hour, a display name that looks like a child's. |
| ⚪ **info** | A note. No action. | Skim. "Repaired garbled characters in a coach's name." "Normalized `12-U` to `12u`." "Recorded a dead video link so you can decide what to re-upload." |

Every issue carries a **suggested fix** in the owner's language, not an error code.

### 5.7 What merged, and why

Every merge, with the evidence that caused it — the score, and the specific signals (same city, same
mascot, same normalised name, same author). **If the report can't explain why two rows merged, that
merge is a bug and I want to hear about it.** This section is your audit trail; it's how you'd prove,
six months from now, why the Eagles have one page instead of four.

### 5.8 Old links keep working

Ten real old URLs and where each now goes. Click a few in §7.

### 5.9 Source fields — did each one survive?

Every custom field found on your old site, and whether it ended up somewhere. **This is the "you
forgot my field" detector.** If something you care about shows as unmapped, tell me the field name
and I'll map it — that's a five-minute change, not a redesign.

---

## 6 · The cutover plan

Pick your go-live date first and write it in the box. Everything else is measured from it.

> **GO-LIVE DATE (D0): ____________**
> Pick a **Tuesday or Wednesday morning**. Never a Friday (you don't want a problem sitting over a
> weekend) and never a game day (D0 must be a day with no live streams scheduled — check your own
> calendar before you commit).

*Worked example, if D0 = Tuesday 15 September 2026: D-30 is Aug 16, D-14 is Sep 1, D-7 is Sep 8,
D-1 is Sep 14, D+1 is Sep 16, D+2 is Sep 17, D+7 is Sep 22, D+30 is Oct 15.*

---

### D-30 · Get access and prove the tool

| # | Do | Rollback |
|---|---|---|
| 1 | Work through §1. Get at minimum the database export (§1.1). | Nothing to roll back — read-only. |
| 2 | Run §3.2, the synthetic test. Confirm you can open and read `out/report.html`. | n/a |
| 3 | Run `probe` (§3.4). Read `out/raw/site-fingerprint.md` top to bottom. | n/a |
| 4 | Send me anything the fingerprint flags as unreadable. | n/a |

**Rollback for the whole of D-30: delete the `migration/out/` folder.** Nothing on your live site has
changed, because nothing on your live site *can* change.

---

### D-14 · The structure pass (the one that broke last time)

| # | Do | Rollback |
|---|---|---|
| 1 | `node src/cli/migrate.js all` (dry run). | Delete `out/`. |
| 2 | Open `out/report.html`. Read §5.4 — the league→team→squad tree — and check it against what you know. | — |
| 3 | Clear the decision queue in the review console (§4). Take your time; these answers are permanent (in a good way). | Edit `decisions.json`, re-run `resolve`. |
| 4 | Re-run `all`. Confirm the queue is empty and the blocker count is 0. | — |
| 5 | Spot-check 5 teams, 5 games and 5 products in `out/csv/*.csv` against the live site in another browser tab. | — |
| 6 | Fix anything wrong, re-run, repeat until the report is clean. | — |

**This is where you spend your effort.** Teams, leagues, divisions, tournaments and games barely
change between now and cutover, so getting them right here means cutover day is only about orders
and customers.

**Rollback: delete `out/` and start over.** Keep `out/review/decisions.json` — it's your answers and
they're still valid.

---

### D-7 · Parallel run

| # | Do | Rollback |
|---|---|---|
| 1 | Stand up the new database (empty) and apply the schema: `psql "$DATABASE_URL" -f schema/canonical.sql`. | `DROP DATABASE` — it's empty and nobody has the address. |
| 2 | `node src/cli/migrate.js all --write --out=./out-parallel` then `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f out-parallel/sql/apply.sql`. | Same. |
| 3 | Point `app.mygamefilmnow.com` at the new app. **`www` is not touched. Customers are still on WordPress. Nobody has been told the new address.** | Point the subdomain back; it was only ever a test address. |
| 4 | Use it yourself, on your phone, every day this week. Buy something with a test card. Watch a game. Log in as yourself. | — |
| 5 | Re-run `all --write --out=./out-parallel` daily. Confirm the report shows **updates, never duplicates**. | — |
| 6 | Recruit 2–3 friendly parents to try it. Tell them personally — **do not send a broadcast**. | — |

**Rollback: the parallel environment is invisible to customers.** Deleting it affects nobody,
because `www` still serves WordPress and every existing link still resolves there.

---

### D-1 · Dress rehearsal

| # | Do | Rollback |
|---|---|---|
| 1 | Take a full SiteGround backup: Site Tools → **Security** → **Backups** → **Create Backup**. Note the timestamp. **This is your master undo button.** | — |
| 2 | Take a fresh database export (§1.1) and do a complete timed rehearsal of tomorrow's D0 steps, into a scratch database. | Drop the scratch database. |
| 3 | Write down how long steps D0.2–D0.7 actually took. That's your freeze window, plus 50%. | — |
| 4 | Draft the customer announcement. **Do not schedule it. Do not load it into GoHighLevel yet.** | — |
| 5 | Confirm nobody has a game scheduled tomorrow morning. | Move D0. |

---

### D0 · Cutover day

Aim for **early morning**, before anyone is buying. Realistic total: **60–90 minutes.**

| # | Time | Do | Rollback |
|---|---|---|---|
| 1 | T-15m | Post a notice on the site: *"Store briefly unavailable for scheduled maintenance, back by 9:30am."* | Remove the notice. |
| 2 | **T+0** | **FREEZE.** Put WooCommerce in catalog-only mode (WooCommerce → Settings → Products → uncheck "Enable AJAX add to cart"/disable purchases), or drop a maintenance page. **From this moment no new orders can arrive** — that's what makes the next step exact. | Undo the setting. Sales resume instantly. |
| 3 | T+5m | Take the **final** database export (§1.1). | — |
| 4 | T+15m | `node src/cli/migrate.js all --write` against that final export. This is the **delta run**: everything since D-7, mostly new orders and customers. Because of the ledger, existing rows are updated, not duplicated. | Delete `out/`, re-run. Live site untouched. |
| 5 | T+25m | Read `out/report.html`. **Reconciliation must say `pass`. Blockers must be 0.** If either isn't true — **stop, unfreeze (undo step 2), and reschedule.** An aborted cutover costs you an hour. A bad one costs you a season. | Unfreeze. Nothing has been applied. |
| 6 | T+35m | Apply to the real database: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f out/sql/apply.sql`. | Restore the database snapshot you took immediately before this command. |
| 7 | T+45m | Run the verification checklist (§7) **in full**. Do not skip the customer logins. | Restore, unfreeze, reschedule. |
| 8 | T+60m | Install the redirects. Copy `out/redirects/.htaccess` into the WordPress root via Site Tools → **Site** → **File Manager** (**back up the existing `.htaccess` first** — download a copy). Then point `www` where you've decided it goes. | Restore the old `.htaccess`; revert the DNS record. DNS can take up to an hour to settle, which is why this step is last and why D0 is not a Friday. |
| 9 | T+70m | Click 10 old URLs from `out/redirects.csv` (§7.4). Every one must land on a real page. | As step 8. |
| 10 | T+75m | **UNFREEZE.** Sales are live on the new platform. | — |
| 11 | T+80m | Buy something yourself, with a real card, and watch it. Refund yourself. | — |
| 12 | T+90m | Remove the maintenance notice. **Tell nobody yet.** | — |

**The master rollback for D0:** restore the SiteGround backup from D-1.1, revert the DNS change,
restore the old `.htaccess`. You are back on WordPress with every order intact. The new database can
sit there indefinitely doing no harm — you can try again next week.

---

### D+1 · Quiet day

| # | Do |
|---|---|
| 1 | **Say nothing to customers.** Let the people who find it naturally use it. |
| 2 | Watch for support messages. Anyone who can't log in is a signal — get me the details immediately. |
| 3 | Re-run §7 in full. Compare against yesterday's numbers. |
| 4 | Check that a customer who bought in 2025 can still press play. Actually check it — don't assume. |
| 5 | Check server logs (or SiteGround's 404 report) for old URLs that 404'd. Add any you find to the redirect map and redeploy it. |
| 6 | **Rotate every credential** (§1.7). |

---

### D+2 · The announcement — a separate, deliberate step

Only when D+1 was quiet. You were explicit that no one gets emailed until go-live, and the tooling
enforces it: every migrated contact carries a `do_not_contact_until_golive` flag, and the migration
never contacts GoHighLevel at all.

| # | Do |
|---|---|
| 1 | Read `out/ghl/README.md` end to end. It is written for exactly this moment. |
| 2 | In GoHighLevel: **Settings → Custom Fields** → create every field listed in `out/ghl/custom-fields.csv`. The one that matters is `do_not_contact_until_golive`. |
| 3 | **Automation → Workflows** → turn OFF the Publish toggle on every workflow triggered by *Contact Created*, *Contact Tag Added* or *Contact Updated*. **This is the single step that prevents a blast.** |
| 4 | Add `If do_not_contact_until_golive is TRUE → End` to the top of every workflow you intend to keep running. Belt and braces. |
| 5 | **Contacts → Import Contacts** → upload `out/ghl/contacts.csv`. Map `tags` to Tags. |
| 6 | Open `out/ghl/excluded.csv` and read the reasons. **If any child appears in `contacts.csv`, stop — that's a bug, tell me.** |
| 7 | Send yourself a test. Then send to five friendly customers. Then, and only then, the rest. |
| 8 | Flip `do_not_contact_until_golive` to FALSE **only for the segment you've just announced to**, and re-publish workflows one at a time. |

---

### D+7 and D+30

| When | Do |
|---|---|
| D+7 | Full §7 again. Compare revenue against your Stripe/Woo dashboard for the week. Review 404 logs. Decide whether WordPress stays up for the blog/SEO or gets retired. |
| D+30 | Delete the database export from every laptop and cloud folder. Confirm all credentials are rotated. Archive `out/idmap.json`, `out/review/decisions.json` and `out/report.html` somewhere safe — that's your permanent record of what became what. |

**Keep the old WordPress site running, untouched, for at least 30 days after cutover.** It costs
almost nothing and it is the cheapest insurance you will ever buy.

---

## 7 · Verification checklist — proving nothing was lost

Run all of this at D-7, at D0 step 7, at D+1, and at D+7. Print it. Tick the boxes with a pen.

### 7.1 The money — to the cent

- [ ] `node src/cli/migrate.js verify` (or `report`) → open `out/report.html` → reconciliation.
- [ ] **Gross revenue** matches WooCommerce exactly. Not close. Exactly.
- [ ] **Refunds total** matches exactly.
- [ ] **Net revenue after refunds** matches exactly.
- [ ] Cross-check independently: `wp-admin` → **WooCommerce → Reports → Orders → All time** →
      compare the gross sales figure with the report's. Two systems, same number.
- [ ] If they differ by even one cent, **stop.** A cent of drift means a category of transaction is
      being handled wrongly, and the size of the gap is not the size of the problem.

### 7.2 Order counts

- [ ] Total order count matches.
- [ ] Count matches **per status** — `completed`, `processing`, `on-hold`, `cancelled`, `refunded`,
      `failed`. Failed and cancelled orders migrate too; if they didn't, something is filtering.
- [ ] Order line-item count matches.
- [ ] Every orphaned line (product since deleted) appears in the report, with the product name the
      customer actually saw preserved.
- [ ] Guest orders are present, with the billing email kept, and **no account was auto-created** for
      them (auto-creating one would need a welcome email — see promise 3).

### 7.3 Ten real customers — actually log in as them

Passwords carrying over is the single most visible promise to a customer, so test it like a
customer. Build the list from `out/csv/users.csv`, deliberately picking a spread:

| # | Pick someone who… | Name / email | Logged in ✓ | Sees past purchase ✓ | Can press play ✓ |
|---|---|---|---|---|---|
| 1 | is you (admin) | | ☐ | ☐ | ☐ |
| 2 | bought **once, in 2025** | | ☐ | ☐ | ☐ |
| 3 | bought **many times** | | ☐ | ☐ | ☐ |
| 4 | is a **coach** | | ☐ | ☐ | ☐ |
| 5 | is a **parent with a linked child** | | ☐ | ☐ | ☐ |
| 6 | bought a **Player Pass** | | ☐ | ☐ | ☐ |
| 7 | bought a **Team Pass or Tournament Pass** | | ☐ | ☐ | ☐ |
| 8 | was **fully refunded** | | ☐ | ☐ (should NOT play) | ☐ |
| 9 | was **partially refunded** | | ☐ | ☐ (SHOULD play) | ☐ |
| 10 | checked out as a **guest** | | ☐ | ☐ | ☐ |

How to do it without knowing anyone's password: ask three of them directly ("I'm testing the new
site, would you log in and tell me if it worked?") and use an admin impersonation feature for the
rest. **Never reset a customer's password to test this** — that sends an email, which breaks
promise 3, and it also destroys the very thing you're trying to verify.

- [ ] Report's **"Accounts that keep their password"** count equals your total user count, minus a
      small number of genuinely broken/empty accounts.
- [ ] **Nobody was sent a password reset email.** Check your own inbox and your sending logs.

### 7.4 Old URLs — ten spot checks

Take ten rows from `out/redirects.csv`, deliberately including the awkward ones:

- [ ] A team page: `/team/lakeland-eagles-12u/` → the new team page.
- [ ] **A merged team's old URL** — one of the four duplicate Eagles pages. **All four must land on
      the same new page.** This is the visible proof the merge worked.
- [ ] A game page.
- [ ] A product page.
- [ ] A tournament page.
- [ ] A blog post.
- [ ] A category or league archive page.
- [ ] A URL with the **full** `https://www.mygamefilmnow.com/...` prefix (that's what's in people's
      text messages).
- [ ] The **most-visited old page**, from your analytics.
- [ ] A URL you personally posted on Facebook at some point.

Each must return **301** and land on a real page — not the homepage, not a 404. Check the status:

```bash
curl -sI "https://www.mygamefilmnow.com/team/lakeland-eagles-12u/" | head -5
```

- [ ] Report's redirect coverage shows **no old URL mapped to two different destinations** (that's a
      blocker; a coin-flip redirect is worse than none).

### 7.5 Video playback

- [ ] Open five games with film on the new site. Press play on each. Video actually plays.
- [ ] A **live-stream recording** plays.
- [ ] An **unlisted** video plays for an entitled buyer.
- [ ] The same video that existed under two different YouTube URLs is **one** entry, not two.
- [ ] A video with a start timestamp (`&t=45s`) starts at the right moment.
- [ ] Every **dead link** the report flagged is still recorded (never deleted) and appears on your
      re-upload list.
- [ ] A user with **no** entitlement **cannot** play a paid game. Test this in a private/incognito
      window. Access control failing open is the one bug that costs you money every day.

### 7.6 Structure — the thing that broke last time

- [ ] Open a team that plays **both** a season and a tournament. **Both sets of games appear on one
      page, grouped by event.** That's the "where are my tournament games?" fix, and it is the
      single most important thing to see with your own eyes.
- [ ] A team with two age groups (Winter Haven Storm) shows as **one team with two squads** — not
      two teams, not one merged squad.
- [ ] Two similarly-named but genuinely different teams (Lakeland Dreadnaughts vs Lakeland Little
      League Dreadnaughts) are **still two teams**.
- [ ] A tournament shows **rounds/days**, and the bracket photo if one was uploaded. No bracket tree.
- [ ] A non-GFN opponent shows as **plain text** and is not clickable or purchasable.
- [ ] A game with an unknown opponent shows **TBD**, not a fabricated team.

### 7.7 The quiet check

- [ ] Report's **"Migrated accounts that could be emailed"** is **0**.
- [ ] Report's **"Minors with a contactable address and no parent"** is **0**.
- [ ] `out/ghl/contacts.csv` contains **no children**. Open it and look.
- [ ] Your email sending log shows **zero** outbound messages attributable to the migration.
- [ ] Every GoHighLevel workflow with a Contact-Created/Tag-Added trigger is **unpublished**.

---

## 8 · FAQ / troubleshooting

The twenty things most likely to go wrong, what each one looks like, and the fix.

---

**8.1 · `node: command not found` — or the version is too old**

You haven't installed Node, or you installed it and didn't reopen the terminal. Go to
<https://nodejs.org>, download **LTS**, install, **close the terminal, open a new one**, retry
`node --version`. On a Mac where you installed it with Homebrew and it's still not found, run
`brew link node`. Nothing else in this repo needs installing — there are no dependencies, no build
step, and `npm install` should never be run.

---

**8.2 · "REST API returns 401" / `rest_cannot_view` / "Sorry, you are not allowed to do that"**

401 means the credentials weren't accepted. In order of likelihood:

1. The Application Password was **typed instead of pasted**, or the spaces were removed. Keep the
   spaces: `abcd EFGH 1234 ijkl MNOP 5678`.
2. `WP_USER` is your **login username**, not your email address, and not your display name.
   Check it at Users → Profile.
3. The password was **revoked** (someone clicked Revoke) or you regenerated it and copied the old one.
   Delete it and make a new one (§1.2).
4. A security plugin is stripping the Authorization header. **Wordfence** ("Disable Application
   Passwords" in Login Security), **iThemes/SolidWP Security**, and some SiteGround security rules
   all do this. Temporarily disable that one setting, run the extract, turn it back on.
5. Your host requires Basic auth to be passed differently. Test it directly:
   ```bash
   curl -u "USER:abcd EFGH 1234 ijkl MNOP 5678" \
     "https://www.mygamefilmnow.com/wp-json/wp/v2/users/me"
   ```
   If that returns your user record, the credentials are fine and the problem is config; if it
   returns 401, the credentials or the plugin are the problem.

**If you can't fix it: use the SQL dump (§1.1).** It needs no API at all, and it's better data.

---

**8.3 · "REST API returns 403" / `rest_forbidden` on some routes but not others**

Different from 401 — you're authenticated but not allowed. Usually a plugin or a host firewall
blocking specific routes (`/wp-json/wp/v2/users` is the classic). This is **not fatal**: the
extractor degrades gracefully, records exactly which routes were refused, and carries on. Check
`out/raw/site-fingerprint.md` — it names every route it couldn't read. If a whole post type is
listed there, that data won't migrate over REST, so supply the dump.

---

**8.4 · 429 "Too many requests", or SiteGround starts blocking your IP**

The tool already backs off automatically and respects `Retry-After`. If it's still happening, your
host is stricter than default. Edit `migration.config.json`:

```json
"http": { "concurrency": 1, "requestsPerMinute": 20, "retryMaxMs": 60000 }
```

If your IP got blocked outright, Site Tools → **Security** → **Blocked IPs** → remove yours, then
turn the numbers down before retrying. **Or just use the dump and stop hitting the site entirely.**

---

**8.5 · The dump is too big — phpMyAdmin times out, or the download fails**

Common on a site with years of order history and a bloated `wp_options`. Three fixes, in order:

1. **Compress it.** In phpMyAdmin's export screen, set **Compression: gzipped**. Usually a 5–10×
   reduction and often enough on its own.
2. **Export only the tables that matter.** In phpMyAdmin → Export → Custom → **Tables**, click
   *Unselect all*, then tick:
   ```
   wp_users  wp_usermeta  wp_posts  wp_postmeta  wp_terms  wp_term_taxonomy
   wp_term_relationships  wp_termmeta  wp_comments  wp_commentmeta  wp_options
   wp_woocommerce_order_items  wp_woocommerce_order_itemmeta
   wp_wc_orders  wp_wc_orders_meta  wp_wc_order_addresses  wp_wc_order_operational_data
   ```
   (Use your real prefix if it isn't `wp_` — §8.19. Missing `wc_` tables just means you're on the
   older order storage; that's fine.) **`wp_users` is the one that carries the passwords — never
   deselect it.** This typically cuts the file by 80%, because what's actually huge is usually a
   logging or analytics plugin's table.
3. **Use SSH** (§1.1 Route B). No browser timeout, and `--single-transaction` doesn't lock the store.

---

**8.6 · "Orders are in HPOS tables" — the migration found zero orders**

WooCommerce moved order storage a couple of years ago. Modern stores keep orders in `wp_wc_orders`
and friends; older ones keep them in `wp_posts` as `shop_order` posts. Many sites are running both
in sync mode.

You'll notice this when the order count is 0 (or suspiciously low) despite a healthy sales history.

- **The tool handles both automatically.** The probe detects which you're on and reports it as
  `hpos`, `posts`, or `hpos+posts (sync mode)`. Check
  `out/raw/site-fingerprint.md` → the WooCommerce section.
- **If you get 0 orders,** you almost certainly exported a partial dump that omitted the `wc_`
  tables. Re-export including everything (§8.5 step 2).
- **If you used a WXR export (§1.4),** this is expected and not a bug: the WordPress exporter cannot
  see HPOS orders at all. Use the dump or the Woo API for orders.
- To check which one your store uses: `wp-admin` → **WooCommerce → Settings → Advanced → Features**
  → look at "High-performance order storage".

---

**8.7 · Prices came in as 999 instead of 9.99 (or 1 instead of 1,299.00)**

**999 is correct.** All money is stored as **whole cents**, everywhere, on purpose: `999` = $9.99,
`7500` = $75.00, `129900` = $1,299.00. Floating-point dollars are how a migration ends up 3 cents
short across 4,000 orders, and then you can't reconcile and you don't know why.

- Every field ending `_cents` is an integer number of cents. A decimal point in one of those fields
  is a bug — report it.
- The report and the CSVs display formatted dollars; the raw JSONL shows cents.
- **`1` instead of `129900` is a real bug** — that's a price like `"1,299.00"` being read up to the
  comma. The money parser handles thousands separators, currency symbols, and European decimal
  commas, and there's a test for exactly this. If you see it, send me the product ID.
- **Config prices are also in cents:** `"playerPassCents": 7500` means $75. Writing `75` there would
  price your Player Pass at 75 cents.

---

**8.8 · Two teams merged that shouldn't have**

The failure you're most worried about, and the one with the most protection. Do this:

1. Open `out/report.html` → **"What merged, and why"**. Find the pair. It will name the score and
   the exact signals (same city, same mascot, same normalised name).
2. Open the review console (§4), find that decision card, answer **SEPARATE**.
3. Export `decisions.json`, put it in `out/review/`, re-run `resolve` then `transform load report`.
4. They are now, and will remain forever, two teams. Your answer outranks the score on every future
   run.

**Do not fix this by lowering `matching.autoMergeThreshold`.** Thresholds are global; nudging one to
fix one pair silently changes hundreds of others. Answer the specific question instead.

Built-in protections you should know about: an age mismatch (10U vs 12U) is a **hard block** — those
two can never merge at any score, by any code path. Same for a level conflict (varsity vs JV,
majors vs minors, high-school vs little-league).

---

**8.9 · Two teams did NOT merge that should have**

Same route, opposite answer. Find the pair in `out/review/teams-to-merge.csv`, put **MERGE** in the
`DECISION` column, save, re-run `resolve`.

If the pair isn't even *listed* as a question, they scored below the review threshold — they look
genuinely unrelated to the matcher. Tell me both exact names; either they need an alias or the
matcher needs a signal it doesn't have. Don't lower the threshold to force it.

---

**8.10 · Everyone shows "password_scheme: none" — customers will have to reset**

You didn't give it the database dump, or the dump you gave it didn't include `wp_users`.

- The REST API **never** exposes password hashes, at any permission level. This is WordPress
  security working correctly, not a misconfiguration.
- Fix: get the dump (§1.1), set `source.sqlDumpPath` in `migration.config.json`, re-run.
- Confirm with the report's **"Accounts that keep their password"** check.
- If you genuinely cannot get a dump, this is the one promise that breaks. Everyone gets a reset
  email at go-live. Plan the announcement around it, warn people first, and expect to lose some.

**A related note:** WordPress 6.8+ stores some hashes in a newer format that needs one small piece
of code in the new app to verify (it's a standard library call, five lines). That's already
accounted for. What you should never accept is an app that treats "I can't verify this yet" as
"wrong password" — that would lock people out. **Before go-live, verify one real known-good login
of each type.** It's on the D-1 rehearsal for exactly this reason.

---

**8.11 · Game times are an hour off**

Real, common, and detected rather than guessed at. WordPress stores each post's time twice — local
and UTC — and if someone changed the site's timezone in Settings at any point, historical rows are
inconsistent with each other.

The tool notices the disagreement, prefers the UTC value, and raises a **warn** naming both values,
so you can see the ones that were ambiguous rather than discovering a game time was wrong when a
parent misses the stream.

1. Filter the report's issues for "disagree".
2. Spot-check three against what you remember.
3. If the UTC value is consistently wrong for your site, tell me and I'll flip the preference; it's
   one config line, not a rewrite.

Also confirm `site.timezone` in the config is `"America/New_York"`.

---

**8.12 · Games have no time / streams are switched off**

A game whose stored time is `00:00:00` means "nobody wrote down a time", not "the game started at
midnight". Those games:

- keep the date, get flagged as an estimated time, and land in
  `out/review/games-missing-time.csv`;
- have live-streaming left **off**, because a stream window can't be computed from a time nobody
  recorded. The database physically refuses a stream-enabled game without a window.

Fix: fill the real times in the review CSV (or in the new admin's Schedule Grid after cutover) and
re-run. For historical games this usually doesn't matter — you're not streaming 2025 again.

---

**8.13 · Products didn't link to their games**

Expected, and the reason `out/review/products-to-games.csv` exists. On the old site most products
are joined to their game **only by a title string** — `"Eagles vs Storm Recording 7-17-25"`. There's
no actual link in the database for most of them.

The tool: trusts a real stored game ID when one exists (some products have one); otherwise reads the
date out of the title **and** matches the team names, and requires **both** to agree before linking
automatically. Anything less certain becomes a question for you.

**Watch for the dangerous direction:** a merch item or a sponsorship must resolve to **no game**.
"GFN Trucker Hat" attached to a game would grant whoever bought a hat free access to that game's
film. If you see anything like that in the review queue, answer **SEPARATE**/**SKIP**.

---

**8.14 · I re-ran it and now there are duplicates / it says it will delete things**

**Duplicates should be impossible.** If you genuinely have them, something deleted `out/idmap.json` —
that's the ledger of "this old thing became this new thing", and without it the tool can't recognise
its own previous work. Restore it from a backup, or re-run the full pipeline from scratch with
`decisions.json` in place and reload; the identities recompute identically and the upserts land on
the same rows.

**"It says it will delete things"** is the safety gate, and it's doing its job. If a run would remove
more than 5% of what the previous run produced, it stops and tells you what would go. Usually the
cause is:

- a **partial extract** — you ran with `--limit=25` and then loaded it, so 95% of the site looks
  "gone";
- a **source that failed silently** — the dump path is wrong, or the API stopped answering halfway;
- a **config change** that altered how things are identified.

Diagnose first. **`--force` is only correct when you've read the list and you agree every removal
should happen.** Reaching for `--force` to make a message go away is how you delete real rows.

---

**8.15 · An old URL maps to two different destinations (a blocker)**

Two old pages both claim the same new home, or one old path resolves two ways. A coin-flip redirect
is worse than none, so it's a blocker rather than a warning. The report names the exact path and both
destinations. Decide which page it should land on and answer the corresponding merge question — this
is almost always a downstream symptom of an unresolved merge, not a redirect problem in itself.

---

**8.16 · An order references a product that no longer exists**

Handled, and worth understanding. The line item is kept, marked as an orphan, with **the product
name the customer actually saw** preserved — so when they call in six months, support can see what
they bought. A warning is raised.

Dropping the line would lose money from your totals. Failing the whole order would lose the customer
record. Neither is acceptable, so the line survives with a flag.

---

**8.17 · Reconciliation says revenue is off by a few cents**

Do not wave this away. A few cents means a whole category of transaction is being handled wrongly,
and the size of the gap tells you nothing about the size of the problem. Usual causes:

- **Shipping or fee lines** being counted as product lines (or vice versa). A shipping row must never
  become a product row — it inflates revenue and can grant access to a game.
- **Partial refunds** counted as full, or refunds counted twice.
- **Tax** included in one total and not the other.
- A **$0.00 comp order** being skipped. Comp orders still grant access and still belong in the count.

The report names the specific orders that don't line up. Open two or three in `wp-admin` side by
side with the CSV and the pattern will be obvious in about five minutes. Send me the order numbers.

---

**8.18 · `--offline` says "cache miss"**

`--offline` means "use only what's already downloaded, and error rather than touch the network".
You've asked for something that was never fetched. Either drop `--offline` and let it fetch, or run
`extract` once without it first. During a rehearsal, `--offline` is a good way to prove a result came
from data you already had rather than a fresh call to the live site.

---

**8.19 · "No tables found" / the table prefix isn't `wp_`**

Some installers (and anyone following a security guide) use a random prefix like `wpxk_`. Open the
dump in a text editor, look at the first few `CREATE TABLE` lines, and set the prefix in the config:

```json
"source": { "tablePrefix": "wpxk_" }
```

The dump reader also detects the prefix on its own, so this usually only matters if a site has
**two** WordPress installs sharing one database.

---

**8.20 · Names look garbled — `AndrÃ© Beauchamp` instead of `André Beauchamp`**

A very old encoding bug in WordPress imports. The tool detects and repairs it, and logs an **info**
noting the repair. Text that's already correct (`Luis Muñoz`, `Chain O' Lakes`) is left alone —
"repairing" correct text is how you get a *new* garbling.

If you find a name still wrong after migration, send me the exact string as it appears in
`wp-admin` and I'll add the case.

---

## 9 · Cheat sheet

```bash
# ── setup, once ──────────────────────────────────────────────────────────
node --version                                    # must be v20.6.0 or higher
cd ~/mygamefilmnow/migration
cp config.example.json migration.config.json      # then edit it

# ── credentials: paste into the terminal, never into a file you'll move ──
export WP_URL="https://www.mygamefilmnow.com"
export WP_USER="your-wp-login"
export WP_APP_PASSWORD="xxxx xxxx xxxx xxxx xxxx xxxx"
export WOO_KEY="ck_..."
export WOO_SECRET="cs_..."

# ── prove it works, no site needed ───────────────────────────────────────
node src/cli/migrate.js all --source=fixtures --offline
open out/report.html

# ── the real run, one stage at a time ────────────────────────────────────
node src/cli/migrate.js probe        # → out/raw/site-fingerprint.md   READ THIS
node src/cli/migrate.js extract      # → out/raw/*.jsonl               read-only
node src/cli/migrate.js resolve      # → out/review/*.csv              your questions
#    …answer them in migration/review/index.html, export decisions.json…
node src/cli/migrate.js resolve      # answers now outrank the scores
node src/cli/migrate.js transform    # → out/canonical/*.jsonl
node src/cli/migrate.js load         # → out/sql/, out/csv/, out/ghl/, out/redirects/
node src/cli/migrate.js report       # → out/report.html
open out/report.html

# ── shortcuts ────────────────────────────────────────────────────────────
node src/cli/migrate.js all                  # all five stages, dry run
node src/cli/migrate.js verify               # reconciliation checks only
node src/cli/migrate.js all --limit=25       # fast smoke test
node src/cli/migrate.js all --log-level=debug

# ── the real thing (cutover day only) ────────────────────────────────────
node src/cli/migrate.js all --write
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f out/sql/apply.sql

# ── review console ───────────────────────────────────────────────────────
open migration/review/index.html             # then drag out/review/review-bundle.json onto it
cd ~/mygamefilmnow/migration && python3 -m http.server 8080   # → localhost:8080/review/
```

**The five files worth knowing by name:**

| File | Why |
|---|---|
| `out/report.html` | The thing you read. |
| `out/raw/site-fingerprint.md` | What your old site actually contains. |
| `out/review/decisions.json` | Every answer you've ever given. **Back this up.** |
| `out/idmap.json` | What became what. **Back this up.** Deleting it is how you'd get duplicates. |
| `out/redirects.csv` | Every old link → its new home. |

---

## 10 · Glossary

| Term | In plain English |
|---|---|
| **Dry run** | It does all the work and writes files to a folder, but changes nothing anywhere real. The default. |
| **Extract** | Copy everything down from the old site, read-only, without interpreting it. |
| **Resolve** | Work out which records are the same real-world thing. The stage that failed last time. |
| **Transform** | Convert WordPress shapes into GameFilmNow shapes. |
| **Load / emit** | Produce the importable files (SQL, CSVs, redirects). |
| **Reconcile** | Compare source against result and prove nothing was lost. |
| **Canonical** | The clean, final form of the data on the new platform. |
| **Entity** | One kind of thing — a team, a game, an order. |
| **Natural key** | The unique fingerprint of a row, calculated from its own content. Why re-running is safe. |
| **idmap** | The ledger of "this old record became this new row". Why re-running can't duplicate. |
| **Entitlement** | "This person is allowed to watch this." What a past purchase turns into. |
| **Squad** | A team's age group for a season — "Lakeland Eagles **12U**". Players attach here. See `DATA-MODEL.md`. |
| **Event** | A season or a tournament. One table for both — that's the fix for the old silos. |
| **301 redirect** | A permanent "moved here" instruction. Old bookmarks and Google results keep working. |
| **WXR** | WordPress's own export file format. An `.xml` from Tools → Export. |
| **HPOS** | Modern WooCommerce order storage — orders live in their own tables, not as posts. |
| **phpass / bcrypt** | The scrambling formats WordPress uses to store passwords. Carrying them over is what avoids forced resets. |
| **Hash** | A one-way scramble of a password. Even WordPress can't read the original — it can only check a guess. |
| **Blocker / warn / info** | Stop and decide / migrated but check / just a note. |
| **PII** | Personally identifiable information — names, emails, phone numbers. `out/` contains it once you run for real; never commit it, never share the folder. |

---

*Questions this document doesn't answer are bugs in this document. Tell me which step you got stuck
on and I'll rewrite that step.*
