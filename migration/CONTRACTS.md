# GFN Migration — Module Interface Contract

**Status:** normative. If code and this document disagree, this document is the bug report.
**Audience:** every agent/engineer building a stage module. Read it end to end before writing a line.

The foundation (`schema/`, `src/lib/`, `fixtures/`) is complete and frozen in shape.
Everything below `src/extract|resolve|transform|load|report|cli` is built against it.

---

## 0. The five rules that outrank any design preference

| # | Rule | How it shows up in code |
|---|---|---|
| 1 | **Zero dependencies.** Node 20+ built-ins only. | No `package.json` deps, ever. Need CSV/XML/SQL/fuzzy/phpass? It's already in `src/lib/`. |
| 2 | **ESM.** | `.js` under `"type": "module"`. Named exports only — no default exports. |
| 3 | **Extraction is read-only.** | `ctx.http.request()` throws on non-GET/HEAD unless `allowUnsafe:true`. Nothing in `extract/` ever passes it. |
| 4 | **Idempotent.** | Every entity gets its id from `ids.keyFor(entity, row)`. A re-run produces byte-identical ids. Never `randomUUID()`. |
| 5 | **Quiet.** | Every emitted `users` row carries `suppress_notifications: true`. Every emitted record is inert. The announcement is a separate, later, deliberate step. |

Plus: `--dry-run` is the default (`config.run.dryRun === true`), and **all** output goes under `migration/out/` — never into `sites/`.

---

## 1. Directory layout and ownership

```
migration/
├── package.json               [foundation]  no deps, "type":"module", scripts
├── .gitignore                 [foundation]  out/, migration.config.json, source dumps
├── README.md                  [foundation]  what/how, points at docs/MIGRATION-RUNBOOK.md
├── CONTRACTS.md               [foundation]  ← this file
├── config.example.json        [foundation]  copy → migration.config.json
├── schema/
│   ├── canonical.schema.json  [foundation]  JSON Schema 2020-12 for the emitted bundle
│   ├── canonical.sql          [foundation]  PostgreSQL/Supabase DDL — the real Phase 1 DB
│   └── types.js               [foundation]  JSDoc typedefs, ENTITY_ORDER, NATURAL_KEYS, ENUMS
├── fixtures/                  [foundation]  synthetic messy WP + Woo dataset + README catalogue
└── src/
    ├── lib/                   [foundation]  log, config, fsx, http, csv, xml, sqldump,
    │                                        text, ids, hash, money, dates
    ├── extract/               [extract]     live/dump source → out/raw/*.jsonl
    ├── resolve/               [resolve]     entity resolution + merge decisions
    ├── transform/             [transform]   raw → canonical entities
    ├── load/                  [load]        canonical → SQL / CSV / GHL / redirects
    ├── report/                [report]      out/report.html + out/report.json
    └── cli/                   [cli]         argv parsing, stage orchestration, resume
```

**Do not edit files owned by another stage.** Cross-stage needs go through `out/` files and the
signatures below — never through direct imports across stage directories. Importing anything from
`src/lib/` or `schema/` is always fine and always encouraged.

---

## 2. The shared `ctx` object

Built once by `src/cli/`, passed to every stage function. Treat it as read-only except where noted.

```js
/**
 * @typedef {object} Ctx
 * @property {object}  config    frozen config from lib/config.js loadConfig()
 * @property {object}  log       lib/log.js logger, already scoped (ctx.log.child('teams'))
 * @property {object}  http      lib/http.js client — {request,get,getJson,paginate,stats}
 * @property {IdMap}   idmap     source→target ledger (see §6). MUTABLE.
 * @property {Issues}  issues    issue collector (see §5). MUTABLE.
 * @property {object}  cache     process-lifetime Map-of-Maps for stage scratch. MUTABLE.
 * @property {Date}    now       ONE timestamp for the whole run. Never call new Date() in a
 *                               stage — determinism depends on this.
 * @property {boolean} dryRun    mirror of config.run.dryRun, hoisted for convenience
 * @property {object}  out       lib/fsx.js outPaths(config.out.dir) — every path helper
 * @property {string}  runId     ISO-ish id for this run, used in log filenames
 */
```

Additional guarantees:

- `ctx.now` is fixed at process start. `granted_at`, `first_seen_at`, `fetchedAt` all derive from it.
- `ctx.log.count(name)` is the progress counter; the report reads `ctx.log.counters()`.
- `ctx.cache` is **not** the HTTP cache. HTTP caching is automatic inside `ctx.http`.

---

## 3. The `RawRecord` envelope (extract → everything else)

Every extractor yields this and nothing else:

```js
/**
 * @typedef {object} RawRecord
 * @property {'wp'|'woo'|'wxr'|'sqldump'|'csv'|'manual'} source
 * @property {string} type       source-side type: 'gfn_team' | 'gfn_game' | 'product' |
 *                               'shop_order' | 'wp_users' | 'term' | …
 * @property {string} id         source primary key, ALWAYS a string ('101', not 101)
 * @property {string} [url]      original permalink — this is what feeds the redirect map
 * @property {string} fetchedAt  ISO 8601, from ctx.now
 * @property {object} data       flattened, convenient view (meta merged, entities decoded)
 * @property {*}      [raw]      untouched original payload, for diagnosing a mis-parse
 *                               without re-hitting the live site
 */
```

Rules:

- `data` is **normalized in shape only**, never in meaning. Decode HTML entities and repair
  mojibake (`text.cleanField`); do not guess divisions, do not parse titles, do not merge anything.
  Interpretation belongs to `transform/`, matching belongs to `resolve/`.
- `raw` may be omitted for very large payloads, but then `url` must be present.
- One source row → exactly one `RawRecord`. Never fan out in `extract/`.

---

## 4. Stage function signatures

All stage functions are **pure with respect to `ctx.config`** and may only mutate
`ctx.idmap`, `ctx.issues`, `ctx.cache`.

### 4.1 `src/extract/*.js`

```js
/** @returns {AsyncIterable<RawRecord>} */
export async function* extractPosts(ctx, opts) {}
export async function* extractTerms(ctx, opts) {}
export async function* extractUsers(ctx, opts) {}
export async function* extractProducts(ctx, opts) {}
export async function* extractOrders(ctx, opts) {}
export async function* extractMedia(ctx, opts) {}

/** Every extract module also exports this descriptor. The CLI uses it to build
 *  the stage plan and to name the out/raw/*.jsonl file. */
export const descriptor = {
  name: 'posts',              // → out/raw/posts.jsonl
  sources: ['wp', 'wxr', 'sqldump'],   // which config sources this can read from
  requires: [],               // other extract descriptors that must run first
};
```

- Extractors **append** to `out/raw/<name>.jsonl` via `fsx.appendJsonl`, flushing in batches.
- **Resume:** before yielding, check `ctx.idmap.seen(source, type, id)`. If `config.run.resume`
  and the record is present with an unchanged `content_hash`, skip it and `ctx.log.count('skip')`.
- Never throw on one bad record. Push an `Issue` and continue. Throw only for
  "the whole source is unreachable".

### 4.2 `src/resolve/*.js`

```js
/**
 * @param {Array<Candidate>} candidates  everything that might be the same entity
 * @param {Ctx} ctx
 * @returns {{resolved: ResolvedGroup[], conflicts: Conflict[]}}
 */
export function resolveTeams(candidates, ctx) {}
export function resolveSquads(candidates, ctx) {}
export function resolveUsers(candidates, ctx) {}
export function resolveEvents(candidates, ctx) {}
export function resolveProductsToGames(products, games, ctx) {}

/**
 * @typedef {object} ResolvedGroup
 * @property {string} key         canonical natural key for the merged entity
 * @property {object} canonical   the merged field set
 * @property {Array<{record: RawRecord, score: number, signals: object,
 *                   decidedBy: 'auto'|'review'|'rule'}>} members
 * @property {number} confidence  min member score, or 1 for a single-member group
 *
 * @typedef {object} Conflict
 * @property {string} reason      'below-auto-threshold' | 'blocked' | 'ambiguous-tie'
 * @property {RawRecord} record
 * @property {Array<{candidate:any, score:number, signals:object, blocked:boolean, reasons:any[]}>} options
 * @property {string} suggested   the option the human is most likely to pick
 */
```

Resolution rules — these are the fix for the previous failed attempt:

1. Score with `text.bestMatch(query, candidates, {guards: ctx.config.matching.guards})`.
2. `score >= config.matching.autoMergeThreshold` → auto-merge, `decidedBy: 'auto'`.
3. `score >= config.matching.reviewThreshold` → **Conflict**, written to `out/review/`.
   Never auto-merged. Never silently dropped.
4. Below that → a new entity.
5. `blocked: true` from `text.matchBlockers` is **absolute**. A blocked pair is never merged,
   at any score, by any code path. Blockers fire on:
   - age mismatch: `10U` vs `12U` (Winter Haven Storm → one TEAM, two SQUADS)
   - level conflict: varsity/JV, majors/minors, high-school/little-league
     (Lakeland Dreadnaughts ≠ Lakeland Little League Dreadnaughts)
6. Every merge records `signals` on the canonical entity's `_mergedFrom[]`. If the report cannot
   explain *why* two rows merged, the merge is a bug.

### 4.3 `src/transform/*.js`

```js
/**
 * @param {RawRecord} raw
 * @param {Ctx} ctx
 * @returns {{entities: Partial<Record<EntityName, object[]>>, issues: Issue[]}}
 */
export function normalize(raw, ctx) {}
```

- Returns entities keyed by canonical entity name (`'teams'`, `'squads'`, …) exactly as spelled in
  `ENTITY_ORDER`.
- Each entity object MUST be finished with `ids.withId(entity, row)` — that stamps `id` and
  `natural_key` — and MUST carry `_source` and `_confidence`.
- One raw record may produce several entities (a `gfn_team` post produces a `teams` row **and** a
  `squads` row **and** possibly an `organizations` row). That fan-out is transform's job, not extract's.
- Transform never invents an id for something it hasn't been given the natural key of. If a game
  references a team that resolve hasn't produced, emit a `blocker` Issue — do not fabricate.

### 4.4 `src/load/*.js`

```js
/** @returns {Promise<{written: Record<string, number>, files: string[]}>} */
export async function loadCanonical(ctx) {}      // out/canonical/*.jsonl → validated bundle
export async function emitSql(ctx) {}            // out/sql/*.sql  (idempotent upserts)
export async function emitReviewCsvs(ctx) {}     // out/review/*.csv + review-bundle.json
export async function emitGhl(ctx) {}            // out/ghl/*.csv  (contacts + tags, NOT sent)
export async function emitRedirects(ctx) {}      // out/redirects.csv + .htaccess/_redirects/vercel.json
```

- Load writes in `ENTITY_ORDER`. Always. FK order is not negotiable.
- Generated SQL is `INSERT … ON CONFLICT (natural_key) DO UPDATE SET …`. Never a bare INSERT.
- Load validates against `schema/canonical.schema.json` before writing. A validation failure is a
  `blocker` Issue and the entity is quarantined to `out/canonical/_rejected.jsonl`, not dropped silently.
- `emitGhl` writes **files only**. It never calls GoHighLevel. Rule 5.

### 4.5 `src/report/*.js`

```js
/** @returns {Promise<{html: string, json: object}>} */
export async function buildReport(ctx) {}
```

Must answer, in this order, in language the owner can act on:
1. What came over (counts per entity, with before/after against the source).
2. What merged, and why (every `_mergedFrom` with its signals).
3. What needs a human (every `blocker`, then every `warn`, grouped by area, with the suggested fix).
4. What was skipped and why.
5. Spot-check links: 10 random old URLs → their new URLs.

### 4.6 `src/cli/*.js`

```js
export function parseArgs(argv) {}               // → {stages, overrides, flags}
export async function buildContext(flags) {}     // → Ctx
export async function run(ctx, stages) {}        // orchestration + resume + timing
```

Flags the CLI must support:

| Flag | Effect |
|---|---|
| `--dry-run` | default; explicit form of the default |
| `--write` | the ONLY way to turn dry-run off |
| `--offline` | serve from `out/cache/` only; error on a cache miss |
| `--source=fixtures` | sets `run.useFixtures`; runs the whole pipeline on `fixtures/` |
| `--config=<path>` | alternate config file |
| `--only=teams,games` | restrict to named modules |
| `--limit=N` | cap records per extractor (smoke runs) |
| `--resume` / `--no-resume` | idmap-based skipping (default on) |
| `--log-level=<lvl>` | silent/error/warn/info/debug |
| `--out=<dir>` | override `out.dir` |

---

## 5. Issues

```js
/**
 * @typedef {object} Issue
 * @property {'blocker'|'warn'|'info'} severity
 * @property {string} area           'stage:module' — 'extract:orders', 'resolve:teams'
 * @property {SourceRef|string} source_ref
 * @property {string} message        what happened, in the owner's language
 * @property {string} [suggested_fix] what a human should do about it
 * @property {object} [context]      structured detail for the report
 */
```

The severity ladder — apply it literally:

| Severity | Means | Examples |
|---|---|---|
| **blocker** | Go-live is unsafe until a human decides. The report leads with these. | Two teams scored above auto-merge but are `blocked`; an order references a product that cannot be resolved to any game AND grants a `game` entitlement; a user has no usable password hash and no email. |
| **warn** | Migrated, but verify. | `post_date` and `post_date_gmt` disagree; a game has a date but no time; a product title matched a game at 0.78; a display name looks like a minor. |
| **info** | A note, no action needed. | Mojibake repaired; a division label normalized; a dead media link recorded. |

Collector API (provided by the CLI on `ctx.issues`):

```js
ctx.issues.add({severity, area, source_ref, message, suggested_fix, context});
ctx.issues.count('blocker');       // → number
ctx.issues.all();                  // → Issue[]
```
Issues stream to `out/issues.jsonl` as they are added, so a crashed run still leaves its punch list.

---

## 6. The idmap — how idempotency actually works

```js
ctx.idmap.get(source, type, id);              // → {target_type, target_id, content_hash} | null
ctx.idmap.set(source, type, id, {target_type, target_id, content_hash});
ctx.idmap.seen(source, type, id);             // → boolean
ctx.idmap.unchanged(source, type, id, hash);  // → boolean  (resume check)
ctx.idmap.targetsFor(target_type, target_id); // → source refs that merged into this target
ctx.idmap.save();                             // atomic write to out/idmap.json
```

The chain, for every single row:

```
natural key   ← schema/types.js NATURAL_KEYS + ids.buildNaturalKey(entity, row)
      ↓
target UUID   ← ids.stableId(entity, naturalKey)     deterministic UUIDv5
      ↓
idmap row     ← (source_system, source_type, source_id) → (entity, uuid)
      ↓
SQL upsert    ← ON CONFLICT (natural_key) DO UPDATE
```

Because the UUID is a pure function of the natural key, a second run computes the *same* UUID and
the upsert updates the existing row. That, and nothing else, is what fixes
"it just did not convert / overwrite". **Never** call `ids.randomId()` for a canonical entity.

A merge is `N` idmap rows sharing one `target_id`. Nothing is deleted to represent a merge.

---

## 7. `migration/out/` — the on-disk layout

```
out/
├── raw/                     one .jsonl per extractor, RawRecord per line
│   ├── posts.jsonl  terms.jsonl  users.jsonl  products.jsonl  orders.jsonl  media.jsonl
├── canonical/               one .jsonl per entity, named exactly as ENTITY_ORDER
│   ├── organizations.jsonl  users.jsonl  teams.jsonl  squads.jsonl  …
│   ├── bundle.json          the whole thing, matching canonical.schema.json (small runs only)
│   └── _rejected.jsonl      schema-invalid entities, quarantined not dropped
├── review/                  what a human must decide
│   ├── teams-to-merge.csv        one row per Conflict, with score + signals + a DECISION column
│   ├── teams-blocked.csv         pairs the guards refused to merge (verify the refusal)
│   ├── products-to-games.csv     fuzzy title → game matches below auto threshold
│   ├── users-duplicates.csv      same human, two emails
│   ├── games-missing-time.csv
│   └── review-bundle.json        machine form of all the above, for the review UI
├── sql/                     000-schema.sql, then 010-organizations.sql … in ENTITY_ORDER
├── ghl/                     contacts.csv, tags.csv  — FILES ONLY, never transmitted
├── logs/                    run-<runId>.jsonl  (the JSONL audit trail from lib/log.js)
├── cache/                   HTTP disk cache, keyed by sha256(method + normalized URL)
├── state/                   per-stage resume checkpoints
├── idmap.json               the source→target ledger
├── issues.jsonl             every Issue, appended live
├── redirects.csv            old_path,new_path,status_code,note
├── report.json              machine-readable run summary
└── report.html              the thing the owner actually reads
```

`out/` is gitignored. Nothing outside `out/` is written by any stage. `fsx.assertInsideOut()` is
available if you want the guard to be explicit.

---

## 8. Stage order and handoff

```
  extract ──► out/raw/*.jsonl
     │
     ▼
  resolve ──► ctx.cache resolution maps + out/review/*.csv (+ Conflicts as Issues)
     │
     ▼
transform ──► out/canonical/*.jsonl        (reads raw + the resolution maps)
     │
     ▼
     load ──► out/sql/, out/ghl/, out/redirects.csv, out/canonical/bundle.json
     │
     ▼
   report ──► out/report.html + out/report.json
```

Handoff rules:

- Each stage reads only from `out/` files written by an **earlier** stage, plus `ctx`.
- A stage may be re-run alone (`--only`) provided its inputs exist. The CLI checks and refuses
  with a clear message rather than producing half-built output.
- `resolve` publishes its decisions into `ctx.cache` under well-known keys, and the CLI persists
  them to `out/state/resolve.json` so `transform` can run in a separate process:

  ```js
  ctx.cache.set('resolve:teams',   Map<sourceKey, targetId>);
  ctx.cache.set('resolve:squads',  Map<sourceKey, targetId>);
  ctx.cache.set('resolve:users',   Map<sourceKey, targetId>);
  ctx.cache.set('resolve:events',  Map<sourceKey, targetId>);
  ctx.cache.set('resolve:products',Map<sourceProductId, {game_id, kind, score}>);
  ```
  where `sourceKey = ids.sourceKey(system, type, id)`.

- **Human review loop:** the owner edits the `DECISION` column in `out/review/*.csv` and re-runs
  `resolve`. Decisions are read back with `csv.parse(text, {headers:true})` and outrank scores.
  Accepted values: `MERGE`, `SEPARATE`, `SKIP`, or a target natural key. Blank = "use the score".

---

## 9. Conventions every entity must follow

```js
{
  id: '…uuid v5…',                 // ids.withId() — never randomUUID
  natural_key: 'org-uuid|lakeland-eagles',
  _source: { system:'wp', type:'gfn_team', id:'101',
             url:'https://www.mygamefilmnow.com/team/lakeland-eagles-12u/' },
  _confidence: 0.94,               // 1 = read straight from the source; < 1 = inferred
  content_hash: '…sha256…',        // hash.contentHash(entity)
  // …entity fields per schema/types.js…
}
```

- `_source` may be an **array** when records merged. Order is oldest-first.
- `_confidence` is the *minimum* of every inference that went into the row. If a squad's division
  was guessed from a game title, the squad's confidence reflects that guess.
- Money is integer cents, always (`money.parseMoneyToCents`). A float in a `*_cents` field is a bug.
- Dates are ISO 8601 **with an offset** (`dates.toIso(d, config.site.timezone)`). A naive local
  string in canonical output is a bug.
- Text off the wire goes through `text.cleanField()` (mojibake repair + punctuation + squish)
  before it lands in a canonical field.

---

## 10. Password carry-over — the honest boundary

Nobody resets a password. `src/lib/hash.js` does what can be done correctly, and refuses to fake
the rest:

| Stored hash | `detectScheme` | Verified in Node? | What the destination app does |
|---|---|---|---|
| `$P$…` / `$H$…` | `phpass` | **Yes** — full 8192-round md5 loop | `verifyWpPassword()` → true/false, then re-hash to bcrypt |
| 32 hex chars | `md5` | **Yes** | verify once, force re-hash, flag the account |
| `$wp$2y$…` | `wp_bcrypt` | **No** | `preHashForWpBcrypt(pw)` here → `bcrypt.compare(preHash, bcryptHash)` there |
| `$2y$…` bare | `bcrypt` | **No** | `bcrypt.compare(pw, hash)` there |
| empty / other | `none` | n/a | reset link required |

`verifyWpPassword()` returns `ok: null` for the bcrypt cases — **`null` means UNKNOWN, never false.**
Any caller that treats `null` as a failed login has introduced a lockout bug.

Why no bcrypt here: bcrypt is Eksblowfish. A hand-rolled dependency-free implementation would be a
security liability, and rule 1 forbids the npm package. The pre-hash step (WP 6.8's
`base64(hmac_sha384(trim(password), 'wp-sha384'))`) **is** implemented, so the destination app —
which already has bcrypt, or Postgres `pgcrypto` — does one `compare()` and is done.

> **Validate the pre-hash mode against one real known-good credential before go-live.**
> `preHashForWpBcrypt(pw, {mode:'plain'})` exists for forks that use un-keyed sha384.

---

## 11. Worked example — one record, end to end

**Source.** WordPress post 102 (`gfn_team`), from `fixtures/wxr/sample-export.xml`:
title `Lakeland Eagles - 12U`, JetEngine meta `jet_team_city=Lakeland`, `jet_division=12-U`,
`jet_league=Mid-Florida Youth League`.

### 1 · extract → `out/raw/posts.jsonl`

```json
{
  "source": "wxr", "type": "gfn_team", "id": "102",
  "url": "https://www.mygamefilmnow.com/team/lakeland-eagles-12u-2/",
  "fetchedAt": "2026-07-29T09:00:00-04:00",
  "data": {
    "title": "Lakeland Eagles - 12U",
    "slug": "lakeland-eagles-12u-2",
    "postType": "gfn_team",
    "status": "publish",
    "dateLocal": "2025-09-03 11:40:00",
    "dateGmt": "2025-09-03 15:40:00",
    "meta": { "jet_team_city": "Lakeland", "jet_team_state": "FL",
              "jet_division": "12-U", "jet_league": "Mid-Florida Youth League" },
    "terms": []
  },
  "raw": { "…": "verbatim WXR item…" }
}
```
Extract did **not** decide it is a duplicate. That is not its job.

### 2 · resolve → merge decision

```js
bestMatch('Lakeland Eagles - 12U', existingTeamNames, { guards: true })
// [
//   { name:'Lakeland Eagles 12U', score:1.0,   blocked:false,
//     signals:{ normEqual:1, ageCodes:{a:[12],b:[12]}, levels:{a:[],b:[]} } },
//   { name:'Lakeland Dreadnaughts', score:0.576, blocked:false, … }
// ]
```
`1.0 ≥ autoMergeThreshold (0.92)` → auto-merge. Posts 101, 102, 103 and 104 all normalize to
`lakeland eagles 12u` and collapse into ONE team + ONE squad.

Contrast, same run: `Lakeland LL Dreadnaughts 10U` vs `Lakeland Dreadnaughts` scores **0.645**
(little-league vs nothing = org-level asymmetry) → below `reviewThreshold`, stays a separate team.
And `Winter Haven Storm 10U` vs `Winter Haven Storm 12U` is **`blocked: age-mismatch`** → one team,
two squads. Those three outcomes are the whole point of the resolve stage.

### 3 · transform → `out/canonical/`

`teams.jsonl`:
```json
{
  "id": "31277dfa-bac9-5bf2-8cb7-b2e349892542",
  "natural_key": "95806c0b-96e3-539c-970d-a49f28108ef8|lakeland-eagles",
  "org_id": "95806c0b-96e3-539c-970d-a49f28108ef8",
  "name": "Lakeland Eagles", "slug": "lakeland-eagles",
  "city": "Lakeland", "state": "FL",
  "color_primary": "#1e8a3c", "color_secondary": "#0b3d1a",
  "abbr": "LE", "home_venue": "Simpson Park, Lakeland FL",
  "_source": [
    { "system":"wxr","type":"gfn_team","id":"101","url":"…/team/lakeland-eagles-12u/" },
    { "system":"wxr","type":"gfn_team","id":"102","url":"…/team/lakeland-eagles-12u-2/" },
    { "system":"wxr","type":"post","id":"103","url":"…/2024/09/lakeland-eagles-12u-roster/" },
    { "system":"wxr","type":"gfn_team","id":"104","url":"…/team/lakeland-eagles-12u-3/" }
  ],
  "_confidence": 1,
  "_mergedFrom": [
    { "name":"Lakeland Eagles - 12U", "score":1.0, "decidedBy":"auto",
      "signals":{ "normEqual":1, "tokenSet":1, "ageCodes":{"a":[12],"b":[12]} } }
  ],
  "content_hash": "…"
}
```

`squads.jsonl` — note the team name lost `12U`, and the squad gained it:
```json
{
  "id": "399d7dc1-3724-583c-a159-33943c6a606f",
  "natural_key": "31277dfa-bac9-5bf2-8cb7-b2e349892542|12u|2025",
  "team_id": "31277dfa-bac9-5bf2-8cb7-b2e349892542",
  "division_label": "12-U",
  "division_norm": { "key":"12u", "age_min":null, "age_max":12, "level":null, "grade":null },
  "season_year": 2025, "gender": "unknown", "sport": "baseball",
  "slug": "lakeland-eagles-12u-2025",
  "_source": [ { "system":"wxr","type":"gfn_team","id":"102" } ],
  "_confidence": 0.9
}
```

### 4 · idmap + load

```json
{"source_system":"wxr","source_type":"gfn_team","source_id":"101","target_type":"teams","target_id":"31277dfa-…","content_hash":"…","first_seen_at":"…","last_seen_at":"…"}
{"source_system":"wxr","source_type":"gfn_team","source_id":"102","target_type":"teams","target_id":"31277dfa-…","content_hash":"…","first_seen_at":"…","last_seen_at":"…"}
{"source_system":"wxr","source_type":"post",    "source_id":"103","target_type":"teams","target_id":"31277dfa-…","content_hash":"…","first_seen_at":"…","last_seen_at":"…"}
{"source_system":"wxr","source_type":"gfn_team","source_id":"104","target_type":"teams","target_id":"31277dfa-…","content_hash":"…","first_seen_at":"…","last_seen_at":"…"}
```
Four source rows, one target. `out/sql/030-teams.sql`:
```sql
INSERT INTO teams (id, natural_key, org_id, name, slug, city, state, …)
VALUES ('31277dfa-…','95806c0b-…|lakeland-eagles','95806c0b-…','Lakeland Eagles','lakeland-eagles','Lakeland','FL', …)
ON CONFLICT (natural_key) DO UPDATE SET
  org_id = EXCLUDED.org_id, name = EXCLUDED.name, city = EXCLUDED.city, …,
  updated_at = now();
```
`out/redirects.csv` gains four rows, all pointing at the one new page:
```
/team/lakeland-eagles-12u/,https://app.mygamefilmnow.com/team/lakeland-eagles/12u,301,merged team
/team/lakeland-eagles-12u-2/,https://app.mygamefilmnow.com/team/lakeland-eagles/12u,301,merged team
/2024/09/lakeland-eagles-12u-roster/,https://app.mygamefilmnow.com/team/lakeland-eagles/12u,301,merged team
/team/lakeland-eagles-12u-3/,https://app.mygamefilmnow.com/team/lakeland-eagles/12u,301,merged team
```

**Run it again.** `ids.stableId` recomputes `31277dfa-…`, the idmap says the content hash is
unchanged, the upsert is a no-op, and no duplicate row is created. That is idempotency, and it is
the specific failure this rebuild exists to fix.

---

## 12. Library quick reference (`src/lib/`)

| Module | Use it for | Do NOT |
|---|---|---|
| `log.js` | `createLogger`, `log.child`, `log.count`, `log.progress`, `log.time`, JSONL audit | write to stdout directly |
| `config.js` | `loadConfig`, `redactSecrets`, `safeConfig`, `describeConfig`, `validateConfig` | log any config sub-tree without `safeConfig()` |
| `fsx.js` | `readJsonl`, `writeJsonl`, `appendJsonl`, `writeJson` (atomic), `outPaths`, `chunksOf` | use `fs.writeFileSync` for outputs |
| `http.js` | `createHttp` → `get/getJson/paginate`; cache, retry, rate-limit, fixtures, offline | call global `fetch` |
| `csv.js` | `parse(text,{headers:true})`, `stringify(rows,{bom:true})`, `parseStream` | split on commas |
| `xml.js` | `streamElements(file,'item')`, `postmetaToMap`, `first/all/textOf/attrsOf`, `decodeEntities` | read a WXR into a string |
| `sqldump.js` | `streamRows`, `loadTables`, `readSchemas`, `unserializePhp`, `detectTablePrefix` | regex a dump |
| `text.js` | `slugify`, `normalizeName`, `cleanField`, `repairMojibake`, `bestMatch`, `matchBlockers`, `explainMatch`, `levenshtein`, `jaroWinkler`, `tokenSetRatio`, `doubleMetaphone`, `ngrams` | compare raw strings |
| `ids.js` | `stableId`, `keyFor`, `withId`, `buildNaturalKey`, `sourceKey`, `uuidv5` | `randomId()` in canonical output |
| `hash.js` | `contentHash`, `stableStringify`, `detectScheme`, `verifyWpPassword`, `preHashForWpBcrypt`, `passwordCarryOver`, `hashPhpass` (fixtures/tests only) | implement bcrypt |
| `money.js` | `parseMoneyToCents`, `formatCents`, `multiplyCents`, `refundState`, `netCents` | `parseFloat(price) * 100` |
| `dates.js` | `parseWpDate`, `reconcileGmtAndLocal`, `parseLoose`, `parseDateRange`, `dateFromTitle`, `toIso`, `tzOffsetMinutes`, `parseDurationSeconds` | `new Date(string)` |

Everything above is real, tested, and dependency-free. If you find yourself about to write a
CSV parser, a fuzzy matcher, a phpass verifier or a timezone conversion — it already exists.

---

## 13. Definition of done for a stage module

- [ ] Runs green against `fixtures/` with `--source=fixtures --offline` — no network, no installs.
- [ ] Every mess in `fixtures/README.md` that touches your stage is handled as documented there.
- [ ] Running twice produces byte-identical `out/canonical/*.jsonl` (modulo `last_seen_at`).
- [ ] Every emitted entity validates against `schema/canonical.schema.json`.
- [ ] Zero `blocker` issues that are actually your bug (real blockers about the DATA are fine — that's the point).
- [ ] No new dependency. No file written outside `out/`. No non-GET request. No customer-facing side effect.
