# Fixtures — the synthetic messy WordPress site

Everything in this folder is **synthetic**. No real customer data, no real email addresses, no real
password hashes for any real account. It reproduces the shape of `www.mygamefilmnow.com` — a
WordPress 6.8 site with WooCommerce and a Crocoblock/ACF-era pile of custom fields — including every
kind of mess we expect to hit.

**This doubles as the acceptance criteria.** Each numbered mess below says what's wrong, why it's
here, and what *correct handling* looks like. A stage module is done when every mess that touches it
behaves as described.

```bash
# Run the entire pipeline against this dataset. No network. No installs.
cd migration
node src/cli/migrate.js all --source=fixtures --offline
```

---

## What's in here

| Path | What it is | Why you'd read it |
|---|---|---|
| `wxr/sample-export.xml` | A WordPress eXtended RSS export: teams, games, tournament, terms, authors, all postmeta | The richest single content source. Exercises `lib/xml.js`. |
| `sql/sample-dump.sql` | A `mysqldump` of `wp_posts`, `wp_postmeta`, `wp_users`, `wp_usermeta`, `wp_terms`, `wp_term_taxonomy`, `wp_term_relationships`, `wp_woocommerce_order_items`, `wp_woocommerce_order_itemmeta` | **The only source with password hashes and order line items.** Exercises `lib/sqldump.js`. |
| `wp-rest/*.json` + `index.json` | WP REST v2 responses, with pagination headers and an error route | Drop-in for the live REST extractor. Exercises `lib/http.js` fixture mode. |
| `woo-rest/*.json` + `index.json` | WooCommerce REST v3: products, variations, orders (2 pages), refunds, customers | Same, for the store side. |

The three sources describe **the same site**. `wp-rest/` and `woo-rest/` were generated from
`sql/sample-dump.sql`, so IDs, titles and prices agree across all of them. The WXR was written
first and the dump matches it.

### The route table (`index.json`)

`lib/http.js` reads `fixtures/<set>/index.json` when `config.run.useFixtures` is true. A route
matches when the path is equal **and** every key in its `query` matches. `per_page` is deliberately
never part of a match, so extractors can page however they like.

---

## The cast

**Organizations**
- *Mid-Florida Youth League* — a real league, as a `gfn_league` taxonomy term (id 20)
- *Polk County Little League* — a real league, sometimes a term (21), sometimes a meta string, sometimes absent
- *Lakeland Fall Classic 2025* — **a tournament masquerading as a league term** (22)

**Teams** (`gfn_team` posts 101–114, plus one that is a plain `post`)

| Post | Title | The point |
|---|---|---|
| 101 | Lakeland Eagles 12U | canonical; ACF-era meta |
| 102 | Lakeland Eagles - 12U | duplicate; JetEngine-era meta |
| 103 | LAKELAND EAGLES 12u | duplicate; **a plain `post`, not a CPT** |
| 104 | Lakeland Eagles (12U) | duplicate; hand-rolled meta |
| 105 | Lakeland Dreadnaughts | HS varsity football |
| 106 | Lakeland Little League Dreadnaughts 10U | **must NOT merge with 105** |
| 107 | Winter Haven Storm 10U | same team as 108… |
| 108 | Winter Haven Storm 12U | …different squad |
| 109 | Bartow Yellow Jackets 8th Grade | season-only |
| 110 | Auburndale Bloodhounds Majors | tournament-only; no league at all |
| 111 | Chain O’ Lakes Chargers Coach Pitch | in a season **and** a tournament; smart apostrophe |
| 112 | Plant City Raiders JV | mojibake in `coach_name` |
| 113 | Haines City Hornets Senior League | no league recorded |
| 114 | Mulberry Panthers | division exists **only inside a game title** |

**Events** — season play in Mid-Florida (2025 and 2026), plus two tournaments modeled two
different ways (see mess #6).

**Users** 1–13, **Products** 401–414, **Orders** 5001–5012.

---

# The deliberate messes

## Schema drift

### 1. Games and teams exist as two different post types across eras
`gfn_game` (2026 season) **and** plain `post` with category *Games* (2025 season). Teams likewise:
101/102/104 are `gfn_team`, 103 is a plain `post` with category *Teams*.

**Why:** the site was rebuilt mid-life. Every real WordPress site of this age has this.
**Correct handling:** extract both post types. Classify by content, not by `post_type` alone —
a `post` in category *Games* with `home_team`/`away_team` meta is a game. Dropping the 2025 season
is a silent, total data-loss bug.

### 2. Three different meta-key conventions, three eras
| Era | Convention | Example |
|---|---|---|
| ACF | `field` plus a hidden `_field` companion holding the field key | `team_city` = `Lakeland`, `_team_city` = `field_5f3a1b2c3d4e5` |
| JetEngine | flat `jet_*` keys plus one serialized `_jet_engine_meta` blob | `jet_division` = `12-U` |
| hand-rolled | whatever the person typed that week | `city`, `age_group`, `division` |

**Correct handling:** a key-alias table, applied in `transform/`. The `_`-prefixed ACF companions
carry no data — read them to *confirm* a field is ACF-managed, then ignore the value.
Never treat `_team_city` as the city.

### 3. Three different YouTube meta keys, plus one in the body text
`game_youtube` (post 201), `_youtube_url` (202), `yt_link` (203), `video_url` (204, 213), and
post 213's **body text** contains an unlisted link the meta doesn't have.

**Correct handling:** alias all four keys to one media extractor, and additionally scan
`content` for video URLs. A link found only in body text is `visibility: 'unlisted'` and gets an
`info` issue — it must not be published publicly on the new site.

### 4. WP REST hides `_`-prefixed meta; the SQL dump doesn't
Compare `wp-rest/gfn_game-p1.json` (no `_youtube_url`, no `_price`) with
`sql/sample-dump.sql` (has everything).

**Why:** WordPress REST only exposes meta registered with `show_in_rest`, and never keys starting
with `_`. This is not a fixture quirk — it is real, and it is the single strongest argument for
insisting on the SQL dump.
**Correct handling:** prefer the dump when both are configured. When only REST is available, emit a
`warn` naming the fields that cannot be seen.

### 5. WP REST never exposes password hashes, at any capability level
`wp-rest/users-p1.json` has no `user_pass` field. `sql/sample-dump.sql` does.

**Correct handling:** password carry-over **requires** the SQL dump. If `source.sqlDumpPath` is
empty, every user is `password_scheme: 'none'` and the report must say, loudly, that customers will
be forced to reset — which violates the "seamless for the customer" requirement.

---

## The league / team / division / tournament tangle

*(GAMEPLAN.md §4. This is the specific thing the previous migration got wrong.)*

### 6. Tournaments are modeled two ways in two seasons
- *Winter Haven Classic 2026* → a `gfn_tournament` CPT (post 301), with `rounds` as a
  pipe-delimited meta string and a `bracket_photo` URL.
- *Lakeland Fall Classic 2025* → a **`gfn_league` taxonomy term** (id 22), attached to games 204
  and 216 and to team 111.

**Correct handling:** both become `events` rows with `kind: 'tournament'`. The taxonomy term
becomes an event, **not** an organization — the giveaway is the year in the name plus a term
description mentioning days/dates. When it's genuinely ambiguous, emit a `warn` and let the human
decide in `out/review/`. Two silos → one `events` table is the entire fix.

### 7. Leagues are a taxonomy, a meta string, and absent — sometimes on the same concept
- Term: post 101 has `gfn_league` → *Mid-Florida Youth League*
- Meta string: post 201 has `league_name` = `Mid-Florida Youth League`; post 102 has `jet_league`
- Absent: posts 110, 113, 114, 217 have nothing

**Correct handling:** all three paths resolve to the SAME `organizations` row (the string must
match the term). Teams with no league land under `config.site.organizationFallbackName`, never
orphaned and never dropped.

### 8. Near-duplicate teams that MUST merge
`Lakeland Eagles 12U` / `Lakeland Eagles - 12U` / `LAKELAND EAGLES 12u` / `Lakeland Eagles (12U)`

**Correct handling:** all four `normalizeName()` to `lakeland eagles 12u` → score **1.0** →
auto-merge into **one team** (`Lakeland Eagles`) **plus one squad** (`12U`). Note the split: the
age code moves off the team and onto the squad. All four old permalinks 301 to the one new page.

### 9. Similar names that MUST NOT merge — the owner called this out by name
`Lakeland Dreadnaughts` (HS varsity) vs `Lakeland Little League Dreadnaughts 10U`

Same city, same mascot, high string similarity. They are different organizations.

**Correct handling:** `text.bestMatch` scores this **0.645** — below `reviewThreshold` (0.72) —
because `little-league` is an ORG-level marker present on one side only, which carries a heavier
penalty than a competitive-level word. Two separate teams. The pair appears in
`out/review/teams-blocked.csv` so the human can confirm the refusal.

### 10. Same team, different squads — must become ONE team with TWO squads
`Winter Haven Storm 10U` vs `Winter Haven Storm 12U`

**Correct handling:** `text.matchBlockers` returns `age-mismatch`, so the *squads* can never merge.
But the *team names minus the age code* are identical, so the teams DO merge. Result:
one `teams` row (`Winter Haven Storm`), two `squads` rows (`10u`, `12u`).
Getting this wrong in either direction is the classic failure — two teams, or one squad.

### 11. Division/age group written eleven different ways
`12U` · `12-U` · `12 and Under` · `12u` · `Varsity` · `JV` · `8th Grade` · `Majors` · `Minors` ·
`Coach Pitch` · `Senior League` · `10-U`

**Correct handling:** `division_label` keeps the source text verbatim; `division_norm.key`
canonicalizes. `12U`/`12-U`/`12 and Under`/`12u` → `12u` (one squad). `Majors` and `Minors` are
NOT interchangeable — `text.matchBlockers` treats them as a level conflict.

### 12. A division that exists only inside a game title
Team 114 *Mulberry Panthers* has no division field anywhere. The word `Minors` appears once, in
game 204's title: `… vs Mulberry Panthers Minors 10/4/25`.

**Correct handling:** mine the game title for the opponent's division, create the squad with
`_confidence` ≈ 0.6, and emit a `warn` with `suggested_fix: "confirm Mulberry Panthers plays Minors"`.
Creating a squad with a null division is acceptable; **inventing** one silently at confidence 1.0 is not.

### 13. Season-only, tournament-only, and both
- 109 *Bartow Yellow Jackets* — season only
- 110 *Auburndale Bloodhounds* — tournament only
- 111 *Chain O’ Lakes Chargers* — **both** (Polk County season AND Lakeland Fall Classic)
- 101 *Lakeland Eagles 12U* — season (game 201) AND tournament (game 214)

**Correct handling:** all four hang off `event_squads`. Team 111's page shows both events, grouped.
That is the "where are my tournament games?" fix, and it is directly checkable in the
`v_squad_schedule` view in `schema/canonical.sql`.

---

## Products and the store

### 14. A product's only link to a game is a title string
```
"Lakeland Eagles 12U vs Winter Haven Storm — LIVE STREAM 7/17/25"   → game 201, live_stream
"Eagles vs Storm Recording 7-17-25"                                  → game 201, recording
"Eagles 12U Team Pass Fall 2025"                                     → squad, team_pass
"Winter Haven Classic Tournament Pass — Eagles"                      → event 301, tournament_pass
"Player Pass"                                                        → player_pass, no scope
"Highlight Mode 🎬 Add-On"                                            → highlight_mode
"GFN Trucker Hat"                                                    → merch, NO game
"Season Sponsor — Gold"                                              → sponsor, NO game
```
Product 401 *does* have `_gfn_game_id` = `201` — sometimes the link is real. Most of the time it isn't.

**Correct handling:** trust `_gfn_game_id` first (confidence 1.0). Otherwise
`dates.dateFromTitle` + `text.bestMatch` on the team names, and require BOTH the date and a team to
agree before auto-linking. Matches between the thresholds go to `out/review/products-to-games.csv`.
`GFN Trucker Hat` and `Season Sponsor — Gold` must resolve to **no game** — a merch item wrongly
attached to a game grants a bogus entitlement.

### 15. Variable product with variations, and a grouped bundle
- 407 `variable` → variations 4071 (Stream $9.99), 4072 (Recording $14.99), 4073 (Bundle $19.99)
- 410 `grouped` → children `[401, 402]`, priced $19.99

**Correct handling:** each variation becomes its own `products` row with `parent_product_id` set
and its own `kind` derived from the variation attribute. The grouped product becomes
`kind: 'bundle'`. Order 5004 buys variation 4073 — the entitlement must cover *both* stream and
recording for that game.

### 16. `"1,299.00"` — a price with a thousands separator
Product 412 `Season Sponsor — Gold`.

**Correct handling:** `money.parseMoneyToCents("1,299.00")` → `129900`. Not `1`. Not `129.9`.
Never `parseFloat`.

### 17. A deleted product referenced by a live order
Product **413** (`Storm 10U Live Stream 8/2/25`) is gone from `wp_posts`. Order 5010's line item
9010 still points at `_product_id = 413`.

**Correct handling:** the `order_items` row is emitted with `product_id: null`,
`is_orphan: true`, and `name_text` preserving what the customer actually bought, so support can
still answer the phone. A `warn` is raised. Dropping the line is a data-loss bug; failing the whole
order is worse.

---

## Orders, refunds and money

### 18. Every WooCommerce status appears
| Order | Status | The point |
|---|---|---|
| 5001 | `completed` | the happy path |
| 5002 | `processing` | **guest** — `customer_id` 0, only `granny.pearl@aol.com` identifies the buyer |
| 5003 | `refunded` | **fully** refunded ($79.00 of $79.00) |
| 5004 | `completed` | **partially** refunded ($5.00 of $19.99) |
| 5005 | `failed` | grants nothing |
| 5006 | `cancelled` | guest, plus a `shipping` line item that is not a product |
| 5007 | `on-hold` | grants nothing yet |
| 5008 | `completed` | Player Pass, bought by `mike+eagles@gmail.com` |
| 5009 | `completed` | Highlight Mode, bought by `mike@gmail.com` — *probably the same human* |
| 5010 | `completed` | the orphan line item (mess #17) |
| 5011 | `completed` | **comp order**: $0.00 total, `Manual / Comp` — still grants access |
| 5012 | `completed` | guest whose billing email matches an existing account (user 5) |

**Correct handling:** entitlements are granted only for `config.entitlements.grantOnStatuses`
(`completed`, `processing`). A **full** refund revokes; a **partial** refund does not. The $0.00
comp order still grants. `failed`/`cancelled`/`on-hold` grant nothing but the orders are still
migrated — the financial record is not optional.

### 19. Guest orders with no account
5002 (`granny.pearl@aol.com`), 5006 (`walkin@example.com`), 5012 (`john.smith@outlook.com`).

**Correct handling:** 5012's email matches user 5 → attach to that user. 5002 and 5006 have no
match → the `orders` row is emitted with `user_id: null`, `is_guest: true`, and the billing email
preserved. **Do not auto-create an account** — that would need a welcome email, which violates
rule 5. They get an invite later, as a deliberate step.

### 20. Two accounts, one human, plus-addressing
User 8 `mike+eagles@gmail.com` and user 9 `mike@gmail.com`.
Also user 4 `t.carter@yahoo.com` (*T. Carter*) and user 13 `tonya.carter@gmail.com` (*Tonya Carter*)
— **same phone number, `863-555-0199`, and the same password hash.**

**Correct handling:** these go to `out/review/users-duplicates.csv` with the evidence
(plus-address base, matching phone, matching hash). **Never auto-merge users.** Merging two people
who happen to share a surname is unrecoverable, and unmerging is worse than merging late.

### 21. A shipping line that is not a product
Item 9013 on order 5006 has `order_item_type = 'shipping'`.

**Correct handling:** filter on `order_item_type = 'line_item'`. A shipping row becoming an
`order_items` product row inflates revenue and can grant a bogus entitlement.

---

## Users, roles and safety

### 22. Mixed password hash schemes
| User | Login | Scheme | Password (for testing) |
|---|---|---|---|
| 1 | `mquinn` | `phpass` `$P$B…` | `GoEagles2025!` |
| 3 | `dana.riddle` | `phpass` | `ZachsMom22` |
| 4 | `tcarter` | `phpass` | `carter1234` |
| 6 | `luis.m` | `phpass` | `Muñoz!Pass9` (non-ASCII password) |
| 7 | `coachbrian` | `phpass` | `CoachB!2024` |
| 8 / 9 | `mikeq2` / `mikeq3` | `phpass` | `plusAddr99` (same password, different salts) |
| 11 | `zriddle` | `phpass` | `kidpass123` |
| 2, 5, 10 | `staffeditor`, `jsmith`, `coachjen` | `wp_bcrypt` `$wp$2y$…` | *(placeholder hashes — see below)* |
| 12 | `oldtimer` | bare `md5` | `legacyPass` |

The phpass and md5 hashes are **real and verifiable right now**:
```bash
node -e "import('./src/lib/hash.js').then(H=>console.log(
  H.verifyWpPassword('ZachsMom22','\$P\$BQw8ErT2yTsrrB/7CJryl8/Nj.eiiL.')))"
# → { ok: true, scheme: 'phpass', needsExternalBcrypt: false }
```
The `$wp$2y$…` values are structurally correct but not derived from a real bcrypt run — nothing in
this repo can compute bcrypt (see CONTRACTS.md §10). `verifyWpPassword` correctly returns
`ok: null, needsExternalBcrypt: true` for them, which is the honest answer.

**Correct handling:** carry the hash over verbatim, record `password_scheme`, force **nobody** to
reset. `ok: null` means UNKNOWN — a caller that treats it as a failed login has created a lockout.

### 23. A custom `gfn_coach` role, and one account holding two roles
User 7: `a:2:{s:9:"gfn_coach";b:1;s:8:"customer";b:1;}`
User 10: `gfn_coach` + `subscriber`, and `gfn_team_ids` = `a:2:{i:0;i:107;i:1;i:108;}`

**Correct handling:** `unserializePhp` the capabilities blob. Map
`administrator→gfn_admin`, `shop_manager→editor`, `gfn_coach→coach`, `customer|subscriber→fan`.
One account, several `user_roles` rows — that is the "one account, many hats" model.
User 10's coach role is **scoped** (`scope_type:'squad'`) to the two Storm squads, not global.

### 24. A display name that is a child's
User 11: `Zach Riddle (age 11)`, no email, `gfn_parent_email` = `dana.riddle@gmail.com`,
`gfn_jersey` = `22`.

**Correct handling:** `is_minor: true`, `parent_user_id` → user 3 (Dana Riddle), a
`player_profiles` row with jersey 22 and `consent_status: 'pending'`, and — critically —
`suppress_notifications: true` with a **`blocker`** issue if anything would ever email this account.
GFN never messages minors. The parent gets everything.

### 25. Phone numbers in four formats
`863-555-0142` · `(863) 555-0199` · `+1 863 555 0177` · `863-555-0199`

**Correct handling:** normalize to E.164 for comparison, keep the original for display. The
normalized form is what reveals that users 4 and 13 are the same human (mess #20).

---

## Encoding, dates and media

### 26. Windows-1252 mojibake
Post 112, `coach_name` = `AndrÃ© Beauchamp`. The correct value is `André Beauchamp`.

**Correct handling:** `text.repairMojibake()` round-trips the characters through cp1252 bytes and
re-decodes as UTF-8, accepting the result only when it decodes cleanly and gets *shorter*. Emit an
`info`. Text that is already correct (`Luis Muñoz`, `Chain O’ Lakes`) must be left untouched.

### 27. Smart quotes, em/en dashes and an emoji
`Chain O’ Lakes` (U+2019) · `— LIVE STREAM` (em dash) · `Jun 27–29, 2026` (en dash) ·
`Highlight Mode 🎬 Add-On`

**Correct handling:** `text.cleanField()` for display values, `text.slugify()` for slugs
(`chain-o-lakes-chargers`, emoji dropped). The emoji stays in `products.name` — it is the owner's
copy — but never in a slug or a natural key. In `wp-rest/*.json` these arrive HTML-encoded
(`&#8217;`, `&#8212;`) because WP REST renders titles; decode them.

### 28. `post_date` and `post_date_gmt` disagree
Post 210: local `2026-04-11 18:00:00`, GMT `2026-04-11 21:00:00`. April in Florida is EDT (UTC−4),
so the GMT value should be `22:00:00`. They are an hour apart — the site timezone was changed in
Settings after the row was written.

**Correct handling:** `dates.reconcileGmtAndLocal()` returns
`{chosen:'gmt', disagreementMinutes:60, gmtIso, localIso}`. Prefer GMT, and raise a **`warn`**
naming both values. Silently picking one is how game times drift by an hour.

### 29. A game with no time
Post 202 and post 211: `post_date` is `00:00:00`. That means "nobody wrote down the time", not
"the game started at midnight".

**Correct handling:** `starts_at` keeps the date, `time_is_estimated: true`, and the game lands in
`out/review/games-missing-time.csv`. A live-stream window cannot be computed without a real start
time, so `is_stream_enabled` stays false — the DB `games_stream_needs_window_ck` constraint enforces it.

### 30. A TBD opponent
Post 211: `away_team_text` = `TBD`.

**Correct handling:** `away_squad_id: null`, `away_name_text: 'TBD'`. The
`games_opponent_ck` constraint requires one or the other, so the row is valid and the UI shows
plain text. Fabricating an opponent squad is the failure mode to avoid.

### 31. A non-GFN opponent
Post 203 (`Kathleen Red Devils`) and post 212 (`Lake Region Thunder`) are teams with no GFN presence.

**Correct handling:** `away_name_text`, not a new team. GAMEPLAN.md §4: "only squads with a GFN
account are clickable/purchasable". Creating shell teams for every opponent pollutes search and
breaks the "which teams are actually on GFN?" answer.

### 32. YouTube URLs in every shape, one Vimeo, one dead link
```
https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=45s          watch + timestamp
https://youtu.be/kJQP7kiw5Fk?list=PLabc123&index=2         short + playlist
https://www.youtube.com/embed/9bZkp7q19f0                  embed
https://www.youtube.com/live/abcDEF12345                   live
https://youtube.com/watch?v=M7lc1UVf-VE&list=…&t=1h2m3s    no www, playlist, h/m/s offset
https://vimeo.com/76979871                                 Vimeo
http://old.gamefilmnow.com/video/deadlink.mp4              DEAD — host no longer exists
https://www.youtube.com/watch?v=UNLISTEDvid1               unlisted, only in post 213's BODY
```
**Correct handling:** extract `provider_id` from all five YouTube shapes so the same video under two
URLs is ONE `media_assets` row. `&t=` → `start_offset_s` (`1h2m3s` → 3723). `&list=` is dropped.
The dead link is **kept** with `is_dead_link: true` — never deleted; the owner decides what to
re-upload. The body-text link is `visibility: 'unlisted'`.

### 33. A tournament date range in prose
Post 301: `tournament_dates` = `Jun 27–29, 2026` (en dash), and `rounds` is a pipe-delimited string:
`Round 1 · Sat Jun 27|Round 2 · Sat Jun 27|Semifinal · Sun Jun 28|Final · Mon Jun 29`

**Correct handling:** `dates.parseDateRange()` → start `2026-06-27`, end `2026-06-29`. Split
`rounds` on `|` into four `event_rounds` rows with `sort` 0–3 and `day_index` 0,0,1,2 — two rounds
share Saturday. **No bracket tree.** Rounds and days, plus the `bracket_photo` URL. That is the
whole feature.

### 34. A cancelled, draft-status game
Post 218: `post_status` = `draft`, `game_status` meta = `cancelled`.

**Correct handling:** migrate it with `status: 'cancelled'`. Order 5003's full refund relates to
it. Skipping draft posts loses the refund's context and the answer to "why did I get money back?".

---

## Parser stress tests (not data messes — parser messes)

Left in deliberately so `src/lib/` stays honest:

- **Comments inside a `VALUES` list.** `sql/sample-dump.sql` annotates rows with `--` lines *in the
  middle of* multi-row INSERTs. mysqldump never does this; hand-edited and phpMyAdmin-processed
  dumps do. `sqldump.stripSqlComments()` handles it quote-aware. Without it, one comment silently
  swallows every row after it.
- **A `;` inside a string.** `post_content` = `Body; with semicolon` must not split the statement.
- **Escaped quotes.** `'Lakeland\'s 12U travel squad'` and `Chain O\'Lakes`.
- **`]]>` inside CDATA.** WXR escapes it as `]]]]><![CDATA[>`; the parser must reassemble it.
- **A nested element with the captured name.** `<item><item/></item>` must yield ONE item, not two —
  `xml.streamElements` tracks depth, not tag names.
- **Chunk boundaries.** Both parsers are fed one character at a time in the smoke tests and must
  produce identical output.
- **Pagination.** `gfn_team` spans 2 fixture pages, `orders` spans 2. A single-page assumption
  silently loses 3 teams and 4 orders.
- **A 403 and a 429.** `/wp-json/wp/v2/gfn_game/218` returns 403 (`rest_forbidden`);
  `/wp-json/wc/v3/reports/sales` returns 429 with `Retry-After: 2`. Extractors must degrade on the
  403 and back off on the 429 — neither may crash the run.

---

## Expected totals (a quick regression check)

| Source | Count |
|---|---|
| WXR `<item>` elements | 28 — 13 `gfn_team`, 6 `post`, 8 `gfn_game`, 1 `gfn_tournament` |
| SQL `wp_users` | 13 |
| SQL `wp_usermeta` | 49 |
| SQL `wp_posts` | 54 — 13 `gfn_team`, 6 `post`, 8 `gfn_game`, 1 `gfn_tournament`, 11 `product`, 3 `product_variation`, 12 `shop_order` |
| SQL `wp_postmeta` | 216 |
| SQL `wp_terms` / `wp_term_taxonomy` / `wp_term_relationships` | 12 / 12 / 33 |
| SQL `wp_woocommerce_order_items` | 13 — 12 `line_item` + 1 `shipping` |
| SQL `wp_woocommerce_order_itemmeta` | 41 |
| REST teams | 13 across 2 pages |
| Woo products | 11 (+ 3 variations) |
| Woo orders | 12 across 2 pages |

And after a correct migration:

| Canonical entity | Expected | Because |
|---|---|---|
| `organizations` | 3 | Mid-Florida, Polk County, + the fallback for teams with no league |
| `teams` | **10** | 14 source teams − 3 Eagles duplicates − 1 Storm duplicate |
| `squads` | ≥ 12 | Storm contributes 2; Eagles contributes 1 per season year |
| `events` | 4 | 2 seasons + 2 tournaments (one CPT, one taxonomy term) |
| `event_rounds` | 4 | from post 301's pipe-delimited `rounds` |
| `games` | 13 | 5 legacy `post` games (201, 202, 203, 204, 216) + 8 `gfn_game` CPT games (210–218). Post 103 is a *team*, not a game — classifying it as one is a common bug. |
| `users` | 13 | **no auto-merges** — the 2 duplicate pairs go to review |
| `orders` | 12 | every status migrates |
| `entitlements` | 7 | 5001, 5002, 5004, 5008, 5009, 5011, 5012 — not 5003 (refunded), 5005 (failed), 5006 (cancelled), 5007 (on-hold), and 5010 is orphaned |
| `redirects` | ≥ 28 | one per source permalink, including all four merged Eagles pages |

Treat these as the target, not as gospel — if your pipeline produces a different number, the report
must be able to explain why in one sentence. If it can't, that's the bug.
