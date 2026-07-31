# The review console

Every decision the resolver could not make on its own, in one place, so the owner can clear
them fast and the pipeline can replay the answers forever.

```bash
# 1. open it — no install, no build, no network
open migration/review/index.html            # or: xdg-open / drag it onto a browser tab

# ...or serve it, which also lets it read out/issues.jsonl automatically
cd migration && python3 -m http.server 8080 # → http://localhost:8080/review/

# 2. work the queues (J/K move, Enter accepts, S skips, U undoes, / searches)
# 3. press "Export decisions.json"
mv ~/Downloads/decisions.json migration/out/review/decisions.json

# 4. replay them
cd migration && node src/cli/migrate.js resolve
```

**What it loads,** in order — the first one that answers wins:

| Source | When |
|---|---|
| `../out/review/review-bundle.json` | after a real run (CONTRACTS.md §7) |
| `sample-bundle.json` | before one — a worked example built from `migration/fixtures/` |
| `assets/sample-bundle.js` | same sample, inlined, for `file://` where browsers block `fetch` |
| whatever you drop on the page | any bundle, `issues.jsonl`, or an existing `decisions.json` |

Served over HTTP it also picks up `out/issues.jsonl` (the Issues screen) and
`out/state/resolve.json` (fills in the source records behind each merge card). Both are optional;
without them the console works from the bundle alone.

**Progress is saved in your browser** (`localStorage`, keyed by the bundle's `runId`), so closing
the tab loses nothing. Nothing here talks to WordPress, GoHighLevel, or any network, and nothing
here can send a customer an email or a text.

**Exported shape** — exactly what `src/resolve/index.js loadDecisions()` reads:

```json
{
  "version": 1,
  "decisions": {
    "teams|wxr|gfn_team|105~wxr|gfn_team|106": { "action": "SEPARATE", "decidedBy": "review-ui", "decidedAt": "…" },
    "products|woo|product|411":                { "action": "", "kind": "merch", "decidedBy": "review-ui", "decidedAt": "…" }
  }
}
```

`action` is `MERGE` / `SEPARATE` / `SKIP` / `LINK`, a target key (a game id, an event slug, a
division label), or empty when only `kind` is being answered. Ids are the resolver's own stable
`decisionKey()`s, so re-extracting the live site never asks you the same question twice.

Editing `sample-bundle.json`? Regenerate the inlined mirror from `migration/review/`:

```bash
{ printf %s "window.__GFN_SAMPLE_BUNDLE = "; cat sample-bundle.json; printf ";\n"; } > assets/sample-bundle.js
# then paste the header comment back on top
```
