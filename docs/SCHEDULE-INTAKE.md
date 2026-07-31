# Smart Schedule Intake

**What it replaces:** *"We had to go and put all the teams in manually, all the games in manually, then
we had to create products and stuff manually."*

A coach sends a schedule. Today that costs an hour of typing per team and produces typos, duplicated
teams, and games with no products on them. This tool turns the same email into a reviewed, priced,
ready-to-publish schedule in about two minutes — **and refuses to guess** on anything that could put a
game on the wrong team.

- Tool: `tools/schedule-import/index.html`
- Self-test: `node tools/schedule-import/test.mjs`
- Local server: `node tools/schedule-import/serve.mjs` → <http://localhost:8752/>

---

## 1. The 90-second version

1. **Paste.** Anything: a CSV, cells copied out of Excel, the body of the coach's email, text copied
   out of a PDF, a markdown table, or plain lines like `Sat 9/13 10:00am Eagles vs Storm @ Bryant Field 2`.
2. **Confirm the columns.** The tool has already worked them out; you are checking, not typing.
3. **Review the grid.** One row per game. Green = matched, yellow = confirm this, red = we will not
   guess. Fix a name once and it fixes every row that says the same thing.
4. **Set the pricing rules.** Stream, recording, bundle, stream window, team/tournament passes, and
   per-division overrides. One panel for the whole schedule.
5. **See exactly what will be created**, then create it. Nothing is written until this step.

You get back: the games, every product, an `.ics` calendar per squad for parents, and the crew sheet
that tells a recorder where to be and when.

---

## 2. What a coach does

> Coaches never see the review grid. In Phase 1 they will not see this screen at all — they will email
> `schedule@mygamefilmnow.com` (§7). Right now, a staffer pastes on their behalf.

**Send it however you already keep it.** Do not retype it into a template. The formats that work today,
all tested (`tools/schedule-import/samples/`):

| What you send | Example |
|---|---|
| A CSV or spreadsheet export | `samples/01-clean-season.csv` |
| Cells copied out of Excel / Google Sheets | `samples/06-excel-paste.tsv` |
| The body of an email, dates as headings | `samples/02-coach-email.txt` |
| Text copied out of a league PDF | `samples/03-pdf-copy-drift.txt` |
| A tournament sheet organised by round | `samples/04-tournament-pool-play.txt` |

**Four things that save everybody time**

1. **Write the division somewhere.** `12U`, `Majors`, `Varsity`, `8th Grade` — in a column, in the team
   name, or as a heading above a block of games. It is the single most useful thing on the sheet:
   without it a bare mascot in a town with two programs cannot be resolved, and the row goes red.
2. **Write the town** when the mascot is common. "Hornets" exists in Haines City *and* Lake Wales.
3. **Say who is home.** A `Home` / `Away` (or `Visitor`) column, or write `Eagles at Bartow` — the `@`
   and the word `at` both mean "the left team travelled", and are read that way.
4. **Leave the noise in.** Page headers, footnotes, "Printed 08/14/2026", your signature — all of it is
   recognised and skipped. Cleaning it up first is wasted effort.

**Things you can leave alone:** BYE rows, `TBD` opponents, `PPD`/postponed/rescheduled notes, blank
lines, repeated page headers, and a season that runs November → January (the year rolls over on its own,
and says so).

---

## 3. What staff does

### The review grid

Same shape and the same CSS as the admin Schedule Grid in `sites/app/admin.html` — deliberately, so
this is not a second thing to learn. One row per game, and each team cell carries a **confidence pill**:

| Pill | Means | What to do |
|---|---|---|
| 🟢 **Confident** | An unambiguous match to an existing GFN squad. | Nothing. |
| 🟡 **Check this** | Matched, but something was inferred — a shorthand name, a squad that does not exist yet, the team's only squad. | Glance at it. The reason is written on the cell. |
| 🔴 **Needs a decision** | Two real teams fit, or the score is too low. | Pick one. **The tool will not choose for you.** |
| 🔴 **Not on GFN** | No team came close. | Create the team inline, or leave it as a free-text opponent. |
| ⚪ **Free text** | `TBD`, `BYE`, blank. | Nothing — nothing is sold against it. |

**The row is the colour of its worst cell.** A green home and a red away is a red row.

### Answer once, fix every row

Above the grid is the bulk-fix list: every distinct unresolved name, most frequent first, with its
candidates and their scores. *"All 14 rows that say 'Eagles' mean Lakeland Eagles 12U"* is one click.
A decision made here or in the grid is marked as human-made and survives a re-parse.

### Warnings the grid raises on its own

- **Duplicate in this paste** — the same date + both squads appears twice.
- **Already on the schedule** — the game exists on GFN. Importing updates it; it does not duplicate it.
- **Venue double-booked** — two games on the same field inside 90 minutes. One crew cannot film both.
- **Squad double-booked** — the same squad in two games at once. Usually a parse error.
- **Impossible time** — before 6 AM or after 11 PM. Usually a missing AM/PM.
- **No start time** — the row imports, but with `time_is_estimated` and **no live stream**, because a
  stream window cannot be built without a real start.
- **Both sides matched the same squad** — always wrong, always shown.

### Creating a team inline

When a team genuinely is not on GFN: name, city, league, program type, division, colours, and an
auto-generated shield (the same `GFX.shieldGroup` the store uses). Two guards:

- If a team with that name already exists, you are told, with its city and league, **before** you create
  a second one. Splitting a team splits its games, its film and its money.
- **Program type is the important field.** `High School` vs `Little League` is what keeps the Lakeland
  Dreadnaughts and the Lakeland Little League Dreadnaughts apart forever.

---

## 4. The matching rules, in plain English

The tool does not have its own idea of what makes two team names the same. It imports
`migration/src/resolve/team.js`, `age-group.js` and `event.js` **live** — the exact modules the
WordPress migration runs. The number a coach sees in the review grid is the number the migration wrote
into `out/review/teams-to-merge.csv`. There is no second implementation to drift.

*(The one thing a browser cannot do is the synchronous SHA-1 those modules need for UUIDs, so
`assets/node-crypto.js` supplies it — 90 lines, verified byte-for-byte against `node:crypto`.)*

### How a name becomes a squad

1. **Split the name from the division.** `Lakeland Eagles 12U` → team `Lakeland Eagles`, squad `12U`.
   The age code **never** belongs to the team. `12U`, `12-U`, `12 and Under` and `U12` are one division.
2. **Score the name** against every GFN team on nine signals — token overlap, edit distance, how it
   sounds, the mascot, the city, the league, the venue, the slug, the colours.
3. **Apply the hard blockers.** These are absolute; no score overrides them:
   - **Different city.** Lakeland Panthers is not Mulberry Panthers.
   - **Different program.** High school ≠ Little League ≠ middle school ≠ travel.
   - **Different competitive class.** Varsity ≠ JV. Majors ≠ Minors. Seniors ≠ Juniors.
   - **Non-overlapping ages.** 10U ≠ 12U — *for the squad*. The team is still one team.
4. **Read the thresholds.**

| Score | Result | Colour |
|---|---|---|
| ≥ 0.92 | matched | 🟢 |
| 0.72 – 0.92 | matched, confirm it | 🟡 |
| < 0.72 | not a match — new, or ask | 🔴 |

### The division is read from the right place

The division inside a name beats the row's Division column, because on
`12U | Eagles 12U | Bartow Yellow Jackets 8th Grade` the column describes the *home* squad and the
visitor carries its own. And a division read out of one team's name is **never** applied to the other
team — `Eagles 12U at Bartow Yellow Jackets` says nothing about Bartow's division.

`LL`, `High School`, `Travel` and `Academy` are **program markers, not divisions.** "Lakeland LL
Dreadnaughts" is a team whose division is still unknown.

### One team, two squads — and one team that isn't

- `Winter Haven Storm 10U` + `Winter Haven Storm 12U` → **one team, two squads.**
- `Lakeland Dreadnaughts` (high school) + `Lakeland Little League Dreadnaughts` → **two teams.** Same
  city, same mascot, different programs. They score 0.645 against each other, which is below the review
  threshold on purpose.

---

## 5. The disambiguation policy

> **When two real teams could both be meant, the tool surfaces both and stops.** It never picks the
> higher score and moves on. A wrong pick sells a family the wrong game and hides the right one.

Three rules force a decision, in this order:

### 1. The level rule — the owner's case, by name

*"Sometimes there's a high school team and a little league team inside the same city — you don't want
things to get confused."*

If two candidates within **0.20** of each other belong to different **programs** (high school, Little
League, middle school, travel, adult), the cell goes red and both are shown with their program labelled.

```
"Dreadnaughts"  →  🔴 could be Lakeland Dreadnaughts (high school)
                              or Lakeland Little League Dreadnaughts (Little League).
                      0.85  Lakeland Dreadnaughts               · Polk County High School Athletics
                      0.73  Lakeland Little League Dreadnaughts · Polk County Little League
```

### 2. The city rule

A bare mascot that fits two teams in two towns is not an answer either. If the query does not name the
town and two candidates within **0.20** are in different cities, both are shown.

```
"Hornets"  →  🔴 could be Haines City Hornets (Haines City) or Lake Wales Hornets (Lake Wales).
```

Write `Lake Wales Hornets` and there is nothing to decide.

### 3. The tie rule

Any two candidates within **0.06** of each other force a choice, whatever they are.

### What resolves ambiguity automatically

Anything that makes one candidate *impossible*, not merely less likely:

| Signal | Effect |
|---|---|
| **Division**, when it conflicts with a program | Hard rule-out. `Lakeland Dreadnaughts` + `Majors` → the high school is eliminated (Majors is Little League), leaving one answer. |
| **Venue** matching a team's home field | +0.06 |
| **League / organization** stated on the sheet | +0.06 same, −0.04 different |
| **City** stated on the sheet | +0.05 same, −0.10 different |
| **Only one squad on the team** | Used, and marked yellow — "Chain O' Lakes Chargers only field Coach Pitch, so that is what this must be." |

### What happens to a squad that does not exist yet

If the **team** is settled and the division on the sheet is new to it, the **squad is created** —
Bartow Yellow Jackets exist, GFN just did not know about their Coach Pitch team. The cell stays yellow,
the reason says so, and the new squad appears in the export as a `squads` row. The team is never
created this way; a new team always needs a human.

### Nothing gets duplicated

Every id is a UUIDv5 of the entity's natural key (`migration/src/lib/ids.js`), the same mechanism the
migration uses. Importing the same schedule twice produces the same uuids, so the second import
**updates** instead of inserting — the same fix that ends the old "it just did not convert / overwrite"
problem, applied here.

---

## 6. Pricing rules and the defaults

One panel governs the whole schedule. Everything is shown before anything is created.

| Rule | Default | Why |
|---|---|---|
| **Live stream price** | `$9.99` | Matches the store templates. |
| **Recording price** | `$7.99` | " |
| **Bundle** | 25 % off both, snapped to `.99` → `$12.99` | A bundle at `$13.49` reads as an accident. |
| **Stream window opens** | game time **− 10 min** | Same as the admin grid: a 7:00 PM game opens 6:50 PM. |
| **Stream window closes** | game time **+ 150 min** | 9:30 PM for that game. If the sheet gave a real end time, that is used instead, plus 15 min for extra innings. |
| **Team Pass** (season) | `$49.99` per squad | GAMEPLAN §4. |
| **Tournament Pass** | `$19.99` per squad | Per-squad, priced when the tournament is set up. |
| **Crew call time** | 45 min before start | On the crew sheet only. |
| **Cameras** | 2 | " |

**Per-division overrides.** Every division on the sheet gets a row: stream, recording, bundle. Blank
means "use the defaults". 12U at `$9.99` and 8U at `$5.99` is two numbers, not two imports.

**Three behaviours that are not configurable, on purpose:**

- **The recording is created inactive.** It goes on sale when an editor marks the film delivered
  (the 72-hour SLA), not when the schedule is imported.
- **A game with no confirmed start time gets no live stream.** No window, no stream product. The
  recording still applies. This mirrors the `games_stream_needs_window_ck` constraint in
  `migration/schema/canonical.sql`.
- **BYE, cancelled and forfeited rows produce nothing.** They are listed as skipped, not hidden.

**Player Pass ($75) and Highlight Mode ($40)** are platform-level products, not per-game, so this tool
does not create them. They are sold from the player's profile.

### What comes out

| File | Who it is for |
|---|---|
| `<event>.canonical.json` | The platform. Matches `migration/schema/canonical.schema.json` exactly — `events`, `event_rounds`, `event_squads`, `games`, `products`, plus any new `organizations` / `teams` / `squads`. |
| `<event>-games.csv` | The coach, in Excel, checking it against their email. |
| `<event>-products.csv` | Whoever signs off on prices. |
| `<event>-crew-sheet.csv` | The recorder: date, call time, venue, matchup, cameras, and `— UNASSIGNED —` in red where nobody is booked. |
| `<event>-<squad>.ics` | Parents. One calendar per squad, not per league. |

The crew sheet matters more than it looks. A game with no camera assigned is not a product; it is a
refund.

---

## 7. Phase 1: the same thing, as an endpoint

Everything in `tools/schedule-import/assets/` except `intake.js` (the DOM) is already
runtime-independent: it runs unchanged in Node — that is what `test.mjs` does. Lifting it to the server
is wiring, not a rewrite.

### 7.1 The API

```
POST /api/schedule/parse
  body: { text | file, timezone?, seasonStartYear?, roles? }
  →    { sheet, roles, rows[], notes[], stats }             // parse.js, unchanged

POST /api/schedule/match
  body: { rows[], orgId?, seasonYear? }
  →    { matches[], event, warnings[], summary }            // match.js + the live squad catalog

POST /api/schedule/plan
  body: { rows[], matches[], event, rules }
  →    { entities, perGame, summary, blocked[] }            // products.js, unchanged

POST /api/schedule/commit          ← the only write
  body: { planId, idempotencyKey }
  →    { created: {...}, updated: {...}, skipped: [...] }
```

Two things the endpoints change versus the browser build:

1. **`catalog.js` reads the database.** `buildCatalog()` takes the same record shape; swap the sample
   roster for `SELECT` over `teams` + `squads`. `catalogFromBundle()` already reads
   `migration/out/canonical/bundle.json` and shows the shape.
2. **`/commit` upserts by `natural_key`**, exactly like `migration/src/load/emit-sql.js`:
   `INSERT … ON CONFLICT (natural_key) DO UPDATE`. Because the ids are deterministic, re-posting the
   same plan is a no-op. `idempotencyKey` is belt and braces.

**Commit is the only write, and it is explicit.** Parse, match and plan are pure. That is the same
`--dry-run`-by-default posture the migration takes, for the same reason.

### 7.2 `schedule@mygamefilmnow.com` — where this should end up

The coach should never open a tool. They should reply to the email they already got.

```
coach emails schedule@mygamefilmnow.com
        │
        ▼
inbound mail webhook  (Postmark / SendGrid inbound, or GHL's inbound email)
        │  body text + every attachment (.csv .xlsx .pdf .txt)
        ▼
POST /api/schedule/parse        ← parse.js on the body AND on each attachment
        │
        ▼
POST /api/schedule/match        ← match.js against the live catalog
        │
        ├─ everything green ──► the review queue, marked "ready", staff clicks Commit
        │
        └─ anything red ──────► the review queue, marked "needs a decision",
                                 and ONE reply to the coach:
                                 "Got it — 14 games. Two questions: is 'Dreadnaughts'
                                  the high school or the Little League team? Is
                                  'Hornets' Haines City or Lake Wales?"
```

**The review queue** is this same screen, at `app.mygamefilmnow.com/admin/schedule-intake`, listing
inbound schedules with their tallies (`10 rows · 9 ready · 1 needs a decision`). Staff opens one, the
grid is already populated, they answer the reds and hit Commit.

Rules for the email path, so it never becomes a liability:

- **Sender allow-list.** Only addresses attached to a coach or team-manager account are auto-processed.
  Everything else lands in the queue as unverified, and nothing is auto-replied.
- **The auto-reply is a question, never a confirmation.** It never says "your schedule is live". A
  human commits.
- **No customer-facing messages fire on import.** Games and products are created inert; the "tickets
  are on sale" announcement is a separate, deliberate send. Same rule as the migration.
- **Attachments are parsed, never executed.** `.xlsx` needs a reader (the only place a dependency is
  justified — or ask coaches to "File → Save as CSV"); `.pdf` text extraction feeds the same
  fixed-width parser this tool already uses on PDF copy-paste.
- **Every inbound email is kept** with its parse result, so "the schedule was wrong" is answerable.

### 7.3 Later, if it earns it

- **Read-only league feeds.** SportsEngine, TeamSnap, LeagueApps and GameChanger all publish an
  `.ics` or a CSV. A saved URL polled nightly, through the same match → review path, means the coach
  sends nothing at all. Changes arrive as diffs against existing games — same uuids, upsert, no
  duplicates.
- **Learned corrections.** Every human decision is `(source text → squad id)`. Store them; a coach who
  writes "Eagles 12U" every week should only be asked once, ever.
- **Coach self-service.** Once the correction memory is good, let the coach see the review grid scoped
  to their own squad and answer their own reds.

---

## 8. Honest limits

- **The browser build must be served over HTTP** (`node tools/schedule-import/serve.mjs`), because it
  imports the migration modules live and browsers refuse cross-directory ES module imports over
  `file://`. That is the price of not forking the matching logic, and it is the right trade.
- **`.xlsx` and `.pdf` files are not read directly.** Copy the cells or the text and paste them —
  which is what the PDF and Excel samples are. Native readers belong on the server.
- **Numeric dates are read US-style** (`9/11` is September 11). ISO (`2026-09-11`) is detected
  separately and handled correctly. A day-first league sheet would need a toggle.
- **One event per import.** A paste containing both a season and a tournament produces one event; split
  the paste, or fix the event on the review screen and import twice.
- **The sample catalog is not your data.** Until §7.1 is wired, the tool matches against the twelve
  demo teams in `assets/catalog.js`. Point `catalogFromBundle()` at
  `migration/out/canonical/bundle.json` to match against the real post-migration roster.

---

## 9. Self-test — what it actually gets right

```bash
node tools/schedule-import/test.mjs            # all samples
node tools/schedule-import/test.mjs --verbose  # every parsed row, with flags
node tools/schedule-import/test.mjs 04         # one sample
```

It runs the real pipeline over all six samples, checks the result against
`samples/expectations.json` (written by hand, as acceptance criteria), and prints failures. Current
result: **54 game rows parsed, 91 assertions, 0 failing.**

| Sample | Format detected | Rows | Matched clean | Asked | Notes |
|---|---|---|---|---|---|
| `01-clean-season.csv` | csv, header line 1 | 10 | 9 | 1 | The 1 is `Kathleen Red Devils 12U` — genuinely not on GFN. Correct. |
| `02-coach-email.txt` | fixed-width, no header | 9 (1 BYE) | 0 | 9 | Every row is a coach's shorthand (`Eagles 12U`, `Storm 12U`) scoring 0.72–0.84. Deliberately yellow, cleared by two bulk-fix clicks. |
| `03-pdf-copy-drift.txt` | fixed-width, header line 5 | 9 | 9 | 0 | Page headers, a repeated header, a footnote, a row missing its venue and a row missing its date — all handled. |
| `04-tournament-pool-play.txt` | fixed-width, no header | 10 | 9 | 1 | Detected as a **tournament** with **4 rounds** from the sheet's own banner. The 1 is the `TBD vs TBD` championship slot. |
| `05-same-city-collision.csv` | csv, header line 1 | 8 | 3 | 5 | The point of the sample: `Dreadnaughts` and `Hornets` (×2) go red with both options shown; `Lakeland Dreadnaughts` + `Majors` correctly resolves to the *Little League* team. |
| `06-excel-paste.tsv` | tsv, header line 4 | 8 | 2 | 6 | Header under a two-line banner, blank rows, a repeated header mid-sheet, and Nov → Jan rolling to 2027. |

**Across all six: 32 rows matched with no questions, 18 to confirm, 4 that we refuse to guess.**
Three of the four reds are the deliberate collisions in sample 05; the fourth is `Kathleen Red Devils
12U` in sample 01, which really is not on GFN. All four are correct refusals — there is no red in the
set that a smarter matcher should have answered.

Every emitted row validates against `migration/schema/canonical.schema.json` (319 entity rows, 0
invalid), and running the same paste twice produces byte-identical output.

**What still costs a click:** a coach's shorthand ("Eagles 12U" for "Lakeland Eagles") scores 0.84 —
above the review threshold, below auto-merge. That is the correct answer the first time and an
irritation the tenth, which is exactly what the learned-corrections idea in §7.3 fixes.
