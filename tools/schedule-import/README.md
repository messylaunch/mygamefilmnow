# tools/schedule-import

Paste a schedule → matched teams → games + products. Zero dependencies, Node 20+ built-ins only.

Full write-up (how a coach uses it, the matching and disambiguation rules, the pricing defaults, and
the Phase 1 API + `schedule@mygamefilmnow.com` design): **[`docs/SCHEDULE-INTAKE.md`](../../docs/SCHEDULE-INTAKE.md)**.

## Run it

```bash
node tools/schedule-import/serve.mjs      # → http://localhost:8752/
node tools/schedule-import/test.mjs       # the __test mode: every sample, with a pass/fail report
node tools/schedule-import/test.mjs -v    # …plus every parsed row
node tools/schedule-import/test.mjs 05    # one sample
```

A server is required rather than opening `index.html` off disk: the matching logic is **imported live**
from `migration/src/resolve/**`, and browsers refuse cross-directory ES module imports over `file://`.
`serve.mjs` is a read-only, GET-only, localhost-bound static server over the repo root — a dev
convenience, not a deployment.

## Layout

```
index.html            five panes: paste → columns → review → pricing → create
serve.mjs             static server (dev only)
test.mjs              the __test mode
assets/
  gfn.js              THE SHIM. Every symbol borrowed from migration/ is re-exported here and
                      nowhere else, so the matching rules cannot fork. Also makeCtx().
  node-crypto.js      90-line SHA-1/SHA-256 + Buffer so migration/src/lib/ids.js runs in a browser.
                      Mapped in by index.html's <script type="importmap">. Verified byte-for-byte
                      against node:crypto.
  parse.js            format detection, header finding, column roles, dates, times, drift, noise
  catalog.js          "what teams does GFN already have" + quick-create + provisional squads
  match.js            team/squad matching, the level & city rules, event detection, the audit
  products.js         pricing rules → games, products, passes, event_squads, rounds
  export.js           canonical JSON · games CSV · products CSV · crew sheet · .ics per squad
  intake.js           the DOM. The only file that cannot run in Node.
  intake.css          additions to sites/app/assets/{base,app}.css — same tokens, same grid
samples/              six real-world-shaped schedules + expectations.json (the acceptance criteria)
```

## The rules it inherits

Nothing in `assets/` re-implements name matching, division parsing, date parsing, CSV, money or ids.
All of it comes from `migration/src/lib/**` and `migration/src/resolve/**` through `gfn.js`, so a team
matched here and the same team migrated out of WordPress get the **same uuid** and the same confidence
score. Ids are UUIDv5 of the natural key, which is why importing the same schedule twice updates
instead of duplicating.

Design system: `index.html` links `sites/app/assets/base.css` and `app.css` directly and uses
`GFN.combo` and `GFX.shieldGroup` out of `sites/app/assets/app.js`. Nothing under `sites/` is modified.
