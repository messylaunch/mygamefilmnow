# GFN Migration

Moves everything off the live WordPress + WooCommerce site at `www.mygamefilmnow.com` onto the
GameFilmNow canonical model: organizations → teams → squads → events → games, plus users,
purchase history, media, products and a 301 redirect map.

**Zero dependencies.** Node 20+ built-ins only. There is no `npm install`, ever.

```bash
node --version          # v20.6+ (developed and verified on v22)
cd migration
node src/cli/migrate.js all --source=fixtures --offline    # try it right now, no live site
```

---

## The four promises this tool keeps

1. **Read-only against the live site.** Non-GET requests are refused at the HTTP layer. Nothing is
   ever written, deleted or deactivated on WordPress.
2. **Idempotent.** Every row's UUID is a pure function of its natural key, so re-running updates
   rows in place and can never duplicate them. This is the direct fix for the previous attempt that
   "just did not convert / overwrite".
3. **Quiet.** No customer-facing email or SMS, at any point, for any reason. Every emitted user
   carries `suppress_notifications: true`. The launch announcement is a separate, deliberate step.
4. **Seamless for the customer.** Passwords carry over (no forced resets), purchase history becomes
   day-one entitlements, and every old URL 301s to its new home.

---

## Quick start

### 1. Try it on the synthetic site (recommended first run)

`fixtures/` is a complete, deliberately messy WordPress + WooCommerce dataset. It needs no network,
no credentials and no live site.

```bash
node src/cli/migrate.js all --source=fixtures --offline
open out/report.html
```

Read `fixtures/README.md` — it catalogues every deliberate mess and what correct handling looks
like. It doubles as the acceptance criteria for the pipeline.

### 2. Point it at the real site

```bash
cp config.example.json migration.config.json     # migration.config.json is gitignored
```

Credentials are better supplied as environment variables than written to the file:

```bash
export WP_URL="https://www.mygamefilmnow.com"
export WP_USER="your-wp-login"
export WP_APP_PASSWORD="xxxx xxxx xxxx xxxx"   # Users → Profile → Application Passwords
export WOO_KEY="ck_..."                         # WooCommerce → Settings → Advanced → REST API
export WOO_SECRET="cs_..."                      #   create it READ-ONLY
```

Strongly recommended: also take a database export (SiteGround → phpMyAdmin → Export, or
Site Tools → MySQL → Backup) and point `source.sqlDumpPath` at it. **The REST API cannot see
password hashes or `_`-prefixed meta.** Without the dump, every customer would be forced to reset
their password — which breaks promise 4.

### 3. Dry run, review, then write

```bash
node src/cli/migrate.js extract                  # read-only; results cached to out/cache/
node src/cli/migrate.js resolve                  # matching; writes out/review/*.csv
#   → open out/review/*.csv, fill in the DECISION column where you disagree
node src/cli/migrate.js resolve                  # re-run: your decisions now outrank the scores
node src/cli/migrate.js transform load report
open out/report.html

node src/cli/migrate.js all --write              # ONLY when the report looks right
```

`--dry-run` is the default. `--write` is the only way to turn it off.

---

## Command reference

```
node src/cli/migrate.js <stage…> [flags]

Stages   extract · resolve · transform · load · report · all · verify

Flags
  --dry-run              default; makes the default explicit
  --write                the only way to disable dry-run
  --offline              serve from out/cache/ only; error on a cache miss
  --source=fixtures      run the whole pipeline against fixtures/
  --config=<path>        alternate config file
  --only=teams,games     restrict to named modules
  --limit=N              cap records per extractor (smoke runs)
  --no-resume            ignore the idmap and reprocess everything
  --log-level=<level>    silent | error | warn | info | debug
  --out=<dir>            override out.dir
```

---

## What lands where

Everything goes under `out/` (gitignored — it holds real customer PII once run for real).

```
out/
├── raw/          one .jsonl per source type, straight off the site
├── canonical/    one .jsonl per GFN entity, in FK-safe order
├── review/       CSVs for the decisions a human has to make
├── sql/          idempotent upserts, ready for Supabase/Postgres
├── ghl/          GoHighLevel contact/tag CSVs — FILES ONLY, never transmitted
├── logs/         JSONL audit trail of the run
├── idmap.json    the source→target ledger that makes re-runs safe
├── redirects.csv every old permalink → its new URL
└── report.html   the thing to actually read
```

---

## Repo map

| Path | What it is |
|---|---|
| `schema/canonical.sql` | PostgreSQL/Supabase DDL — the real Phase 1 database |
| `schema/canonical.schema.json` | JSON Schema (2020-12) for the emitted bundle |
| `schema/types.js` | JSDoc typedefs, `ENTITY_ORDER`, `NATURAL_KEYS`, enum constants |
| `src/lib/` | Dependency-free utilities: CSV, XML/WXR, mysqldump, fuzzy matching, phpass, money, dates, HTTP |
| `src/extract\|resolve\|transform\|load\|report\|cli` | The pipeline stages |
| `fixtures/` | The synthetic messy site + its mess catalogue |
| `CONTRACTS.md` | **The module interface contract.** Read this before writing pipeline code. |
| `config.example.json` | Copy to `migration.config.json` |

---

## Further reading

- **`CONTRACTS.md`** — module signatures, the `ctx` object, the `RawRecord` envelope, the issue
  severity ladder, the `out/` layout, and a worked example of one record flowing all the way through.
- **`fixtures/README.md`** — every deliberate mess in the test data and what correct handling means.
- **`../docs/MIGRATION-RUNBOOK.md`** — the owner-facing, step-by-step runbook: what to click on
  SiteGround, what to check in the report, what "good" looks like, and how to roll back.
- **`../GAMEPLAN.md` §4** — why the data model is shaped this way.
