/* GENERATED from ../sample-bundle.json — do not edit by hand.
   Inlined so the console still has a demo bundle when index.html is opened
   straight from disk (Chrome blocks fetch() of a sibling .json over file://).
   Regenerate after editing the JSON, from migration/review/:

     { printf %s "window.__GFN_SAMPLE_BUNDLE = "; cat sample-bundle.json; printf ";\n"; } > assets/sample-bundle.js
   (then paste this header back on top)
*/
window.__GFN_SAMPLE_BUNDLE = {
  "//": "SAMPLE review bundle. Hand-authored from migration/fixtures/README.md so the console is clickable before the pipeline has ever run. The console loads ../out/review/review-bundle.json first and only falls back to this file. Every `queue` entry uses the exact shape src/resolve/index.js buildReviewQueue() emits. The `record` / `option.record` / `squads` / `events` / `issues` / `stats` keys are OPTIONAL enrichment: the console renders them when they are there and works without them.",
  "generatedAt": "2026-07-29T09:14:22-04:00",
  "runId": "2026-07-29T131422Z-sample",
  "source": "sample",
  "count": 16,
  "thresholds": { "autoMerge": 0.92, "autoAccept": 0.86, "review": 0.72 },
  "weights": {
    "mascot": 0.16, "city": 0.2, "org": 0.16, "venue": 0.1, "roster": 0.14,
    "opponents": 0.08, "slug": 0.08, "author": 0.04, "color": 0.04
  },
  "stats": {
    "entities": {
      "organizations": { "source": 3, "canonical": 3, "note": "Mid-Florida, Polk County, + the fallback org" },
      "users": { "source": 13, "canonical": 13, "note": "no auto-merges — 2 duplicate pairs go to review" },
      "teams": { "source": 14, "canonical": 10, "note": "3 Eagles duplicates + 1 Storm duplicate collapsed" },
      "squads": { "source": 14, "canonical": 13, "note": "Storm contributes 2" },
      "events": { "source": 2, "canonical": 4, "note": "2 seasons + 2 tournaments (one CPT, one taxonomy term)" },
      "event_rounds": { "source": 1, "canonical": 4, "note": "from post 301's pipe-delimited rounds" },
      "games": { "source": 13, "canonical": 13, "note": "5 legacy post games + 8 gfn_game CPT games" },
      "media_assets": { "source": 9, "canonical": 8, "note": "same video under two URLs = one asset" },
      "products": { "source": 14, "canonical": 14, "note": "11 products + 3 variations" },
      "orders": { "source": 12, "canonical": 12, "note": "every status migrates" },
      "order_items": { "source": 13, "canonical": 12, "note": "1 shipping line excluded" },
      "entitlements": { "source": null, "canonical": 7, "note": "5001, 5002, 5004, 5008, 5009, 5011, 5012" },
      "redirects": { "source": 28, "canonical": 31, "note": "one per old permalink, merged pages included" }
    }
  },

  "queue": [
    {
      "id": "teams|wxr|gfn_team|105~wxr|gfn_team|106",
      "area": "resolve:teams",
      "reason": "blocked",
      "question": "Confirm: \"Lakeland Dreadnaughts\" and \"Lakeland Little League Dreadnaughts 10U\" are NOT the same team.",
      "subject": "Lakeland Dreadnaughts",
      "record": {
        "key": "wxr|gfn_team|105",
        "display": "Lakeland Dreadnaughts",
        "nameVariants": ["Lakeland Dreadnaughts", "Lakeland HS Dreadnaughts"],
        "city": "Lakeland", "state": "FL",
        "league": "Mid-Florida Youth League",
        "division": "Varsity", "level": "high-school",
        "colorPrimary": "#8b0000", "colorSecondary": "#111111",
        "venue": "Bryant Stadium, Lakeland FL",
        "games": 6, "rosterSize": 22, "seasonYears": [2025, 2026],
        "source": { "system": "wxr", "type": "gfn_team", "id": "105", "url": "https://www.mygamefilmnow.com/team/lakeland-dreadnaughts/" }
      },
      "options": [
        {
          "label": "Lakeland Little League Dreadnaughts 10U",
          "key": "wxr|gfn_team|106",
          "score": 0.645,
          "blocked": true,
          "reasons": ["high-school is not little-league"],
          "signals": {
            "name": 0.645, "normEqual": false, "tokenSet": 0.667,
            "mascot": 1, "city": 1, "cities": ["Lakeland", "Lakeland"],
            "levels": ["high-school", "little-league"],
            "levelClasses": ["school", "rec"],
            "org": 0.2, "venue": 0.2, "roster": 0, "slug": 0.71, "color": 0.31,
            "support": 0.487, "supportCeiling": 0.35
          },
          "record": {
            "key": "wxr|gfn_team|106",
            "display": "Lakeland Little League Dreadnaughts 10U",
            "nameVariants": ["Lakeland Little League Dreadnaughts 10U", "Lakeland LL Dreadnaughts"],
            "city": "Lakeland", "state": "FL",
            "league": "Polk County Little League",
            "division": "10U", "level": "little-league",
            "colorPrimary": "#1e3a8a", "colorSecondary": "#ffffff",
            "venue": "Simpson Park, Lakeland FL",
            "games": 4, "rosterSize": 12, "seasonYears": [2025],
            "source": { "system": "wxr", "type": "gfn_team", "id": "106", "url": "https://www.mygamefilmnow.com/team/lakeland-ll-dreadnaughts-10u/" }
          }
        }
      ],
      "signals": {
        "name": 0.645, "mascot": 1, "city": 1, "cities": ["Lakeland", "Lakeland"],
        "levels": ["high-school", "little-league"], "levelClasses": ["school", "rec"],
        "org": 0.2, "venue": 0.2, "roster": 0, "slug": 0.71, "color": 0.31,
        "support": 0.487, "supportCeiling": 0.35
      },
      "recommended": "SEPARATE",
      "confidence": 0.645,
      "context": { "explain": "high-school is not little-league", "blockedBy": ["level-conflict"], "nameScore": 0.645 },
      "status": "pending",
      "decision": null
    },

    {
      "id": "teams|sqldump|wp_posts|108~wxr|gfn_team|107",
      "area": "resolve:teams",
      "reason": "below-auto-threshold",
      "question": "Are \"Winter Haven Storm 10U\" and \"Storm 12U\" the same team?",
      "subject": "Winter Haven Storm 10U",
      "record": {
        "key": "wxr|gfn_team|107",
        "display": "Winter Haven Storm 10U",
        "nameVariants": ["Winter Haven Storm 10U"],
        "city": "Winter Haven", "state": "FL",
        "league": "Mid-Florida Youth League",
        "division": "10U", "level": "unknown",
        "colorPrimary": "#00477f", "colorSecondary": "#c0c0c0",
        "venue": "Denison Complex, Winter Haven FL",
        "games": 5, "rosterSize": 11, "seasonYears": [2025],
        "coach": "Jen Alvarez",
        "source": { "system": "wxr", "type": "gfn_team", "id": "107", "url": "https://www.mygamefilmnow.com/team/winter-haven-storm-10u/" }
      },
      "options": [
        {
          "label": "Storm 12U",
          "key": "sqldump|wp_posts|108",
          "score": 0.861,
          "blocked": false,
          "reasons": [],
          "signals": {
            "name": 0.79, "normEqual": false, "tokenSet": 1,
            "mascot": 1, "org": 1, "venue": 1, "roster": 0.09, "slug": 0.5,
            "author": 1, "color": 0.96,
            "ageCodes": { "a": [10], "b": [12] },
            "support": 0.746, "supportCeiling": 0.35
          },
          "record": {
            "key": "sqldump|wp_posts|108",
            "display": "Storm 12U",
            "nameVariants": ["Storm 12U", "Winter Haven Storm 12U"],
            "city": null, "state": "FL",
            "league": "Mid-Florida Youth League",
            "division": "12U", "level": "unknown",
            "colorPrimary": "#00477f", "colorSecondary": "#b8b8b8",
            "venue": "Denison Complex, Winter Haven FL",
            "games": 6, "rosterSize": 12, "seasonYears": [2025],
            "coach": "Jen Alvarez",
            "source": { "system": "sqldump", "type": "wp_posts", "id": "108", "url": "https://www.mygamefilmnow.com/team/storm-12u/" }
          }
        }
      ],
      "signals": {
        "name": 0.79, "mascot": 1, "org": 1, "venue": 1, "roster": 0.09, "slug": 0.5,
        "author": 1, "color": 0.96, "ageCodes": { "a": [10], "b": [12] },
        "support": 0.746, "supportCeiling": 0.35
      },
      "recommended": "MERGE",
      "confidence": 0.861,
      "context": { "explain": "mascot 100%, org 100%, venue 100%, author 100%, color 96%", "nameScore": 0.79, "ageSplit": true },
      "status": "pending",
      "decision": null
    },

    {
      "id": "teams|wxr|gfn_game|203~wxr|gfn_team|113",
      "area": "resolve:teams",
      "reason": "below-auto-threshold",
      "question": "Are \"Haines City Hornets Senior League\" and \"Haines City Hornets\" the same team?",
      "subject": "Haines City Hornets Senior League",
      "record": {
        "key": "wxr|gfn_team|113",
        "display": "Haines City Hornets Senior League",
        "nameVariants": ["Haines City Hornets Senior League"],
        "city": "Haines City", "state": "FL",
        "league": null, "division": "Senior League", "level": "senior-league",
        "colorPrimary": "#ffd200", "colorSecondary": "#141418",
        "venue": null, "games": 3, "rosterSize": 0, "seasonYears": [2025],
        "source": { "system": "wxr", "type": "gfn_team", "id": "113", "url": "https://www.mygamefilmnow.com/team/haines-city-hornets-senior-league/" }
      },
      "options": [
        {
          "label": "Haines City Hornets",
          "key": "wxr|gfn_game|203",
          "score": 0.783,
          "blocked": false,
          "reasons": [],
          "signals": { "name": 0.783, "tokenSet": 1, "mascot": 1, "city": 1, "cities": ["Haines City", "Haines City"], "slug": 0.72, "support": 0.62, "supportCeiling": 0.35 },
          "record": {
            "key": "wxr|gfn_game|203",
            "display": "Haines City Hornets",
            "nameVariants": ["Haines City Hornets"],
            "city": "Haines City", "state": "FL",
            "league": null, "division": null, "level": "unknown",
            "colorPrimary": null, "colorSecondary": null,
            "venue": null, "games": 1, "rosterSize": 0, "seasonYears": [2025],
            "note": "seen only as a name inside game 203's title",
            "source": { "system": "wxr", "type": "gfn_game", "id": "203", "url": "https://www.mygamefilmnow.com/2025/10/hornets-vs-kathleen-red-devils/" }
          }
        }
      ],
      "signals": { "name": 0.783, "mascot": 1, "city": 1, "slug": 0.72, "support": 0.62, "supportCeiling": 0.35 },
      "recommended": "SEPARATE",
      "confidence": 0.783,
      "context": { "explain": "mascot 100%, city 100%", "nameScore": 0.783 },
      "status": "pending",
      "decision": null
    },

    {
      "id": "teams|wxr|gfn_team|113~wxr|post|217",
      "area": "resolve:teams",
      "reason": "below-auto-threshold",
      "question": "Are \"Haines City Hornets Senior League\" and \"Haines City Hornets 14U\" the same team?",
      "subject": "Haines City Hornets Senior League",
      "record": {
        "key": "wxr|gfn_team|113",
        "display": "Haines City Hornets Senior League",
        "city": "Haines City", "state": "FL",
        "league": null, "division": "Senior League", "level": "senior-league",
        "colorPrimary": "#ffd200", "colorSecondary": "#141418",
        "games": 3, "rosterSize": 0, "seasonYears": [2025],
        "source": { "system": "wxr", "type": "gfn_team", "id": "113" }
      },
      "options": [
        {
          "label": "Haines City Hornets 14U",
          "key": "wxr|post|217",
          "score": 0.742,
          "blocked": false,
          "reasons": [],
          "signals": { "name": 0.742, "tokenSet": 0.8, "mascot": 1, "city": 1, "slug": 0.66, "support": 0.58, "supportCeiling": 0.35 },
          "record": {
            "key": "wxr|post|217",
            "display": "Haines City Hornets 14U",
            "city": "Haines City", "state": "FL",
            "league": "Polk County Little League",
            "division": "14U", "level": "unknown",
            "colorPrimary": "#ffd200", "colorSecondary": "#000000",
            "games": 2, "rosterSize": 9, "seasonYears": [2026],
            "source": { "system": "wxr", "type": "post", "id": "217", "url": "https://www.mygamefilmnow.com/2026/03/haines-city-hornets-14u/" }
          }
        }
      ],
      "signals": { "name": 0.742, "mascot": 1, "city": 1, "slug": 0.66, "support": 0.58, "supportCeiling": 0.35 },
      "recommended": "SEPARATE",
      "confidence": 0.742,
      "context": { "explain": "mascot 100%, city 100%", "nameScore": 0.742 },
      "status": "pending",
      "decision": null
    },

    {
      "id": "squads:division|wxr|gfn_team|114#squad",
      "area": "resolve:squads",
      "reason": "missing-division",
      "question": "Which division does this squad play in? (team mulberry-panthers)",
      "subject": "Mulberry Panthers",
      "record": {
        "key": "wxr|gfn_team|114#squad",
        "team": "Mulberry Panthers",
        "teamId": "b41f2f77-1f0d-5c31-9d70-3d8a5b3ce001",
        "divisionRaw": null,
        "seasonYear": 2025,
        "sport": "baseball",
        "rosterSize": 0,
        "source": { "system": "wxr", "type": "gfn_team", "id": "114", "url": "https://www.mygamefilmnow.com/team/mulberry-panthers/" }
      },
      "options": [],
      "signals": { "minedFromTitle": 0.6 },
      "recommended": "Minors",
      "confidence": 0.6,
      "context": {
        "teamId": "b41f2f77-1f0d-5c31-9d70-3d8a5b3ce001",
        "season": 2025,
        "divisionRaw": null,
        "minedFrom": "game 204 title: \"Auburndale Bloodhounds vs Mulberry Panthers Minors 10/4/25\"",
        "suggestions": ["Minors", "Majors", "10U", "12U"]
      },
      "status": "pending",
      "decision": null
    },

    {
      "id": "squads:continuation|wxr|gfn_team|101#squad~wxr|gfn_team|104#squad",
      "area": "resolve:squads",
      "reason": "carry-forward",
      "question": "Is lakeland-eagles 12U 2026 the same squad carried forward from 2025?",
      "subject": "Lakeland Eagles 12U (2025)",
      "record": {
        "key": "wxr|gfn_team|101#squad",
        "team": "Lakeland Eagles",
        "divisionLabel": "12U",
        "seasonYear": 2025,
        "rosterSize": 13
      },
      "options": [
        {
          "label": "12U 2026",
          "key": "wxr|gfn_team|104#squad",
          "score": 0.71,
          "blocked": false,
          "reasons": [],
          "signals": { "sameDivision": true, "gap": 1, "rosterOverlap": 0.71 },
          "record": { "key": "wxr|gfn_team|104#squad", "team": "Lakeland Eagles", "divisionLabel": "12U", "seasonYear": 2026, "rosterSize": 14 }
        }
      ],
      "signals": { "sameDivision": true, "gap": 1, "rosterOverlap": 0.71 },
      "recommended": "LINK",
      "confidence": 0.71,
      "context": { "teamId": "31277dfa-bac9-5bf2-8cb7-b2e349892542", "from": 2025, "to": 2026, "kind": "carry-forward" },
      "status": "pending",
      "decision": null
    },

    {
      "id": "squads:aged-up|wxr|gfn_team|111#squad~wxr|post|219#squad",
      "area": "resolve:squads",
      "reason": "aged-up",
      "question": "Did chain-o-lakes-chargers Coach Pitch (2025) age up into 8U (2026)?",
      "subject": "Chain O' Lakes Chargers Coach Pitch (2025)",
      "record": { "key": "wxr|gfn_team|111#squad", "team": "Chain O' Lakes Chargers", "divisionLabel": "Coach Pitch", "seasonYear": 2025, "rosterSize": 10 },
      "options": [
        {
          "label": "8U 2026",
          "key": "wxr|post|219#squad",
          "score": 0.52,
          "blocked": false,
          "reasons": [],
          "signals": { "agedUp": true, "gap": 1, "ageGrewBy": 1, "rosterOverlap": 0.52 },
          "record": { "key": "wxr|post|219#squad", "team": "Chain O' Lakes Chargers", "divisionLabel": "8U", "seasonYear": 2026, "rosterSize": 11 }
        }
      ],
      "signals": { "agedUp": true, "gap": 1, "ageGrewBy": 1, "rosterOverlap": 0.52 },
      "recommended": "LINK",
      "confidence": 0.52,
      "context": { "teamId": "7a1c5e2b-3d90-5a44-8f21-9c0e1b7d4a02", "kind": "aged-up", "from": "Coach Pitch", "to": "8U" },
      "status": "pending",
      "decision": null
    },

    {
      "id": "organizations:kind|lakeland-fall-classic-2025",
      "area": "resolve:orgs",
      "reason": "ambiguous-tie",
      "question": "Is \"Lakeland Fall Classic 2025\" a tournament (an event) or a standing league (an organization)?",
      "subject": "Lakeland Fall Classic 2025",
      "record": {
        "key": "wxr|term|22",
        "display": "Lakeland Fall Classic 2025",
        "taxonomy": "gfn_league",
        "description": "Three days of pool play at Simpson Park, Oct 3-5 2025.",
        "teams": 2, "games": 2,
        "source": { "system": "wxr", "type": "term", "id": "22", "url": "https://www.mygamefilmnow.com/league/lakeland-fall-classic-2025/" }
      },
      "options": [
        { "label": "tournament (event)", "key": "tournament", "score": 0.84, "blocked": false, "reasons": [],
          "signals": { "yearInName": true, "tournamentWord": "classic", "daysInDescription": true, "tournamentScore": 0.84 } },
        { "label": "league (organization)", "key": "league", "score": 0.16, "blocked": false, "reasons": [],
          "signals": { "taxonomy": "gfn_league", "tournamentScore": 0.84 } }
      ],
      "signals": { "yearInName": true, "tournamentWord": "classic", "daysInDescription": true, "tournamentScore": 0.84 },
      "recommended": "tournament (event)",
      "confidence": 0.84,
      "context": { "explain": "yearInName, tournamentWord: classic, daysInDescription" },
      "status": "pending",
      "decision": null
    },

    {
      "id": "events:kind|polk-county-fall-2025",
      "area": "resolve:events",
      "reason": "ambiguous-tie",
      "question": "Is \"Polk County Fall 2025\" a tournament or a season?",
      "subject": "Polk County Fall 2025",
      "record": {
        "key": "wxr|term|21",
        "display": "Polk County Fall 2025",
        "games": 4,
        "firstGame": "2025-09-13",
        "lastGame": "2025-11-08",
        "venues": ["Simpson Park, Lakeland FL", "Denison Complex, Winter Haven FL"]
      },
      "options": [
        { "label": "season", "key": "season", "score": 0.63, "blocked": false, "reasons": [],
          "signals": { "spanDays": 56, "distinctVenues": 2, "tournamentScore": 0.37 } },
        { "label": "tournament", "key": "tournament", "score": 0.37, "blocked": false, "reasons": [],
          "signals": { "yearInName": true, "tournamentScore": 0.37 } }
      ],
      "signals": { "spanDays": 56, "distinctVenues": 2, "yearInName": true, "tournamentScore": 0.37 },
      "recommended": "season",
      "confidence": 0.63,
      "context": { "explain": "spanDays 56, distinctVenues 2, yearInName", "slug": "polk-county-fall-2025" },
      "status": "pending",
      "decision": null
    },

    {
      "id": "games:event|wxr|gfn_game|214",
      "area": "resolve:events",
      "reason": "ambiguous-tie",
      "question": "\"Lakeland Eagles 12U vs Auburndale Bloodhounds 6/28/26\" could belong to two events — which one?",
      "subject": "Lakeland Eagles 12U vs Auburndale Bloodhounds 6/28/26",
      "record": {
        "key": "wxr|gfn_game|214",
        "title": "Lakeland Eagles 12U vs Auburndale Bloodhounds 6/28/26",
        "startsAt": "2026-06-28T13:00:00-04:00",
        "venue": "Chain O' Lakes Complex, Winter Haven FL",
        "homeSquad": "Lakeland Eagles 12U",
        "awaySquad": "Auburndale Bloodhounds Majors",
        "source": { "system": "wxr", "type": "gfn_game", "id": "214", "url": "https://www.mygamefilmnow.com/game/eagles-vs-bloodhounds-6-28-26/" }
      },
      "options": [
        { "label": "Winter Haven Classic 2026 (tournament)", "key": "winter-haven-classic-2026", "score": 0.85, "blocked": false, "reasons": [],
          "signals": { "inWindow": true, "squadInEvent": 2 } },
        { "label": "Mid-Florida Youth League 2026 Season (season)", "key": "mid-florida-youth-league-2026", "score": 0.75, "blocked": false, "reasons": [],
          "signals": { "sameSeasonYear": true, "sameOrg": true, "squadInEvent": 1 } }
      ],
      "signals": { "inWindow": true, "squadInEvent": 2 },
      "recommended": "winter-haven-classic-2026",
      "confidence": 0.85,
      "context": { "chosen": "winter-haven-classic-2026", "runnerUp": "mid-florida-youth-league-2026", "dateIso": "2026-06-28T13:00:00-04:00" },
      "status": "pending",
      "decision": null
    },

    {
      "id": "products|woo|product|402",
      "area": "resolve:products",
      "reason": "below-auto-threshold",
      "question": "Which game does \"Eagles vs Storm Recording 7-17-25\" sell?",
      "subject": "Eagles vs Storm Recording 7-17-25",
      "record": {
        "key": "woo|product|402",
        "name": "Eagles vs Storm Recording 7-17-25",
        "kind": "recording",
        "kindConfidence": 0.95,
        "price_cents": 1499,
        "currency": "USD",
        "sku": "REC-071725",
        "categories": ["Film"],
        "status": "publish",
        "source": { "system": "woo", "type": "product", "id": "402", "url": "https://www.mygamefilmnow.com/product/eagles-vs-storm-recording-7-17-25/" }
      },
      "options": [
        { "label": "Lakeland Eagles 12U vs Winter Haven Storm — 7/17/25", "key": "1c9d2a44-77b1-5a0e-9b62-2f1e0b8d3311", "score": 0.78, "blocked": false, "reasons": [],
          "signals": { "dateMatch": true, "homeTeam": 0.94, "awayTeam": 0.81, "titleTokens": 0.72 } },
        { "label": "Lakeland Eagles 12U vs Winter Haven Storm — 8/2/25", "key": "5b0e77c2-1a3d-5f88-9d14-c7a6b2e40de9", "score": 0.61, "blocked": false, "reasons": [],
          "signals": { "dateMatch": false, "homeTeam": 0.94, "awayTeam": 0.81 } },
        { "label": "Bartow Yellow Jackets vs Mulberry Panthers Minors — 10/4/25", "key": "9f3b1d05-6c22-5e77-b0a9-4e5d8c1f7a63", "score": 0.24, "blocked": false, "reasons": [],
          "signals": { "dateMatch": false, "homeTeam": 0.12 } }
      ],
      "signals": { "dateMatch": true, "homeTeam": 0.94, "awayTeam": 0.81, "titleTokens": 0.72, "matchScore": 0.78 },
      "recommended": "1c9d2a44-77b1-5a0e-9b62-2f1e0b8d3311",
      "confidence": 0.78,
      "context": { "explain": "date 7/17/25 agrees; \"Eagles\" -> Lakeland Eagles 12U (94%), \"Storm\" -> Winter Haven Storm (81%)", "ambiguous": false, "score": 0.78 },
      "status": "pending",
      "decision": null
    },

    {
      "id": "products|woo|product|411",
      "area": "resolve:products",
      "reason": "unbound",
      "question": "What kind of product is \"GFN Trucker Hat\"?",
      "subject": "GFN Trucker Hat",
      "record": {
        "key": "woo|product|411",
        "name": "GFN Trucker Hat",
        "kind": "unknown",
        "kindConfidence": 0.2,
        "price_cents": 2500,
        "currency": "USD",
        "sku": "HAT-01",
        "categories": ["Merch"],
        "status": "publish",
        "source": { "system": "woo", "type": "product", "id": "411", "url": "https://www.mygamefilmnow.com/product/gfn-trucker-hat/" }
      },
      "options": [
        { "label": "merch", "key": "merch", "score": 0, "blocked": false, "reasons": [], "signals": {} },
        { "label": "sponsor", "key": "sponsor", "score": 0, "blocked": false, "reasons": [], "signals": {} },
        { "label": "other", "key": "other", "score": 0, "blocked": false, "reasons": [], "signals": {} }
      ],
      "signals": { "categories": ["Merch"] },
      "recommended": "merch",
      "confidence": 0.2,
      "context": { "price_cents": 2500, "categories": ["Merch"], "mustNotBindGame": true },
      "status": "pending",
      "decision": null
    },

    {
      "id": "products|woo|product|413",
      "area": "resolve:products",
      "reason": "unbound",
      "question": "Which game does \"Storm 10U Live Stream 8/2/25\" sell?",
      "subject": "Storm 10U Live Stream 8/2/25",
      "record": {
        "key": "woo|product|413",
        "name": "Storm 10U Live Stream 8/2/25",
        "kind": "live_stream",
        "kindConfidence": 0.95,
        "price_cents": 999,
        "currency": "USD",
        "sku": null,
        "categories": [],
        "status": "deleted",
        "note": "product row is gone from wp_posts; order 5010 line item 9010 still points at it",
        "source": { "system": "woo", "type": "product", "id": "413" }
      },
      "options": [],
      "signals": { "matchScore": 0 },
      "recommended": "",
      "confidence": 0,
      "context": { "explain": "no game matched — the product was deleted before this export", "ambiguous": false, "score": 0, "orders": ["5010"] },
      "status": "pending",
      "decision": null
    },

    {
      "id": "products|woo|product|409",
      "area": "resolve:products",
      "reason": "unbound",
      "question": "Which tournament does \"Winter Haven Classic Tournament Pass — Eagles\" cover?",
      "subject": "Winter Haven Classic Tournament Pass — Eagles",
      "record": {
        "key": "woo|product|409",
        "name": "Winter Haven Classic Tournament Pass — Eagles",
        "kind": "tournament_pass",
        "kindConfidence": 0.9,
        "price_cents": 3999,
        "currency": "USD",
        "sku": "TP-WHC-EAG",
        "categories": ["Passes"],
        "status": "publish",
        "source": { "system": "woo", "type": "product", "id": "409", "url": "https://www.mygamefilmnow.com/product/winter-haven-classic-tournament-pass-eagles/" }
      },
      "options": [
        { "label": "Winter Haven Classic 2026 (tournament)", "key": "winter-haven-classic-2026", "score": 0.69, "blocked": false, "reasons": [],
          "signals": { "eventFragment": "Winter Haven Classic", "eventScore": 0.69, "teamFragment": "Eagles", "teamScore": 0.9 } },
        { "label": "Lakeland Fall Classic 2025 (tournament)", "key": "lakeland-fall-classic-2025", "score": 0.41, "blocked": false, "reasons": [],
          "signals": { "eventFragment": "Winter Haven Classic", "eventScore": 0.41 } }
      ],
      "signals": { "eventFragment": "Winter Haven Classic", "eventScore": 0.69, "teamFragment": "Eagles", "teamScore": 0.9 },
      "recommended": "winter-haven-classic-2026",
      "confidence": 0.69,
      "context": { "eventFragment": "Winter Haven Classic", "scopeNote": "a tournament pass covers ONE squad's games in ONE tournament" },
      "status": "pending",
      "decision": null
    },

    {
      "id": "users|sqldump|wp_users|8~sqldump|wp_users|9",
      "area": "resolve:users",
      "reason": "below-auto-threshold",
      "question": "Are mike+eagles@gmail.com and mike@gmail.com the same person?",
      "subject": "mike+eagles@gmail.com",
      "record": {
        "key": "sqldump|wp_users|8",
        "email": "mike+eagles@gmail.com",
        "displayName": "Mike Q",
        "login": "mikeq2",
        "phone": "863-555-0142",
        "registered": "2024-08-11",
        "roles": ["fan"],
        "passwordScheme": "phpass",
        "orders": 1, "entitlements": 1, "follows": 2, "spend_cents": 7500,
        "source": { "system": "sqldump", "type": "wp_users", "id": "8" }
      },
      "options": [
        {
          "label": "mike@gmail.com",
          "key": "sqldump|wp_users|9",
          "score": 0.6,
          "blocked": false,
          "reasons": [],
          "signals": { "plusAddressBase": "mike@gmail.com", "nameSimilarity": 0.96 },
          "record": {
            "key": "sqldump|wp_users|9",
            "email": "mike@gmail.com",
            "displayName": "Mike Quinn",
            "login": "mikeq3",
            "phone": "863-555-0142",
            "registered": "2025-01-04",
            "roles": ["fan"],
            "passwordScheme": "phpass",
            "orders": 1, "entitlements": 1, "follows": 1, "spend_cents": 4000,
            "source": { "system": "sqldump", "type": "wp_users", "id": "9" }
          }
        }
      ],
      "signals": { "plusAddressBase": "mike@gmail.com", "nameSimilarity": 0.96 },
      "recommended": "SEPARATE",
      "confidence": 0.6,
      "context": {
        "evidence": ["plusAddressBase", "nameSimilarity"],
        "pii": true,
        "moves": { "orders": 1, "order_items": 1, "entitlements": 1, "follows": 1, "spend_cents": 4000,
          "detail": ["Order 5009 — Highlight Mode $40.00 (completed)", "Entitlement: highlight_mode (account-wide)", "Follows: Lakeland Eagles 12U"] }
      },
      "status": "pending",
      "decision": null
    },

    {
      "id": "users|sqldump|wp_users|13~sqldump|wp_users|4",
      "area": "resolve:users",
      "reason": "below-auto-threshold",
      "question": "Are t.carter@yahoo.com and tonya.carter@gmail.com the same person?",
      "subject": "t.carter@yahoo.com",
      "record": {
        "key": "sqldump|wp_users|4",
        "email": "t.carter@yahoo.com",
        "displayName": "T. Carter",
        "login": "tcarter",
        "phone": "(863) 555-0199",
        "phoneE164": "+18635550199",
        "registered": "2023-04-02",
        "roles": ["fan", "parent"],
        "passwordScheme": "phpass",
        "orders": 3, "entitlements": 3, "follows": 1, "spend_cents": 8497,
        "source": { "system": "sqldump", "type": "wp_users", "id": "4" }
      },
      "options": [
        {
          "label": "tonya.carter@gmail.com",
          "key": "sqldump|wp_users|13",
          "score": 0.8,
          "blocked": false,
          "reasons": [],
          "signals": { "samePhone": "+18635550199", "samePasswordHash": true, "nameSimilarity": 0.91 },
          "record": {
            "key": "sqldump|wp_users|13",
            "email": "tonya.carter@gmail.com",
            "displayName": "Tonya Carter",
            "login": "tonyac",
            "phone": "863-555-0199",
            "phoneE164": "+18635550199",
            "registered": "2025-08-19",
            "roles": ["fan"],
            "passwordScheme": "phpass",
            "orders": 1, "entitlements": 1, "follows": 2, "spend_cents": 1999,
            "source": { "system": "sqldump", "type": "wp_users", "id": "13" }
          }
        }
      ],
      "signals": { "samePhone": "+18635550199", "samePasswordHash": true, "nameSimilarity": 0.91 },
      "recommended": "SEPARATE",
      "confidence": 0.8,
      "context": {
        "evidence": ["samePhone", "samePasswordHash", "nameSimilarity"],
        "pii": true,
        "moves": { "orders": 1, "order_items": 1, "entitlements": 1, "follows": 2, "spend_cents": 1999,
          "detail": ["Order 5012 — Eagles vs Storm Recording $19.99 (completed)", "Entitlement: game — Eagles vs Storm 7/17/25", "Follows: Lakeland Eagles 12U, Winter Haven Storm 12U"] }
      },
      "status": "pending",
      "decision": null
    }
  ],

  "squads": [
    { "id": "399d7dc1-3724-583c-a159-33943c6a606f", "team": "Lakeland Eagles", "divisionLabel": "12U", "divisionNorm": { "key": "12u", "age_min": null, "age_max": 12, "level": null, "grade": null }, "seasonYear": 2025, "gender": "unknown", "sport": "baseball", "confidence": 1, "games": 4, "rosterSize": 13, "sources": ["wxr|gfn_team|101", "wxr|gfn_team|102", "wxr|post|103", "wxr|gfn_team|104"], "decisionId": "squads:division|wxr|gfn_team|101#squad" },
    { "id": "8a1c3f20-55b7-5d9e-9a41-2c7e6b0d1f45", "team": "Lakeland Eagles", "divisionLabel": "12U", "divisionNorm": { "key": "12u", "age_min": null, "age_max": 12, "level": null, "grade": null }, "seasonYear": 2026, "gender": "unknown", "sport": "baseball", "confidence": 1, "games": 3, "rosterSize": 14, "sources": ["wxr|gfn_team|104"], "decisionId": "squads:division|wxr|gfn_team|104#squad" },
    { "id": "2b6f9d13-4a02-5e7c-8b19-6d3a1c9f2e77", "team": "Winter Haven Storm", "divisionLabel": "10U", "divisionNorm": { "key": "10u", "age_min": null, "age_max": 10, "level": null, "grade": null }, "seasonYear": 2025, "gender": "unknown", "sport": "baseball", "confidence": 1, "games": 5, "rosterSize": 11, "sources": ["wxr|gfn_team|107"], "decisionId": "squads:division|wxr|gfn_team|107#squad" },
    { "id": "c4e8b0a6-7f31-5c22-9e05-1b8d4a2f6c90", "team": "Winter Haven Storm", "divisionLabel": "12U", "divisionNorm": { "key": "12u", "age_min": null, "age_max": 12, "level": null, "grade": null }, "seasonYear": 2025, "gender": "unknown", "sport": "baseball", "confidence": 1, "games": 6, "rosterSize": 12, "sources": ["sqldump|wp_posts|108"], "decisionId": "squads:division|sqldump|wp_posts|108#squad" },
    { "id": "6d2a4c88-0b53-5f19-8a77-3e9c1d5b7420", "team": "Lakeland Dreadnaughts", "divisionLabel": "Varsity", "divisionNorm": { "key": "varsity", "age_min": null, "age_max": null, "level": "varsity", "grade": null }, "seasonYear": 2025, "gender": "boys", "sport": "football", "confidence": 1, "games": 6, "rosterSize": 22, "sources": ["wxr|gfn_team|105"], "decisionId": "squads:division|wxr|gfn_team|105#squad" },
    { "id": "f0b7c351-2d84-5a66-b913-7c4e2a8d0916", "team": "Lakeland Little League Dreadnaughts", "divisionLabel": "10U", "divisionNorm": { "key": "10u", "age_min": null, "age_max": 10, "level": "little-league", "grade": null }, "seasonYear": 2025, "gender": "unknown", "sport": "baseball", "confidence": 1, "games": 4, "rosterSize": 12, "sources": ["wxr|gfn_team|106"], "decisionId": "squads:division|wxr|gfn_team|106#squad" },
    { "id": "aa53c1e9-9f70-5b28-8c46-0d2b7e3a1f58", "team": "Bartow Yellow Jackets", "divisionLabel": "8th Grade", "divisionNorm": { "key": "g8", "age_min": null, "age_max": null, "level": null, "grade": 8 }, "seasonYear": 2025, "gender": "unknown", "sport": "baseball", "confidence": 0.9, "games": 3, "rosterSize": 10, "sources": ["wxr|gfn_team|109"], "decisionId": "squads:division|wxr|gfn_team|109#squad", "flag": "grade, not an age code — confirm 8th Grade is right" },
    { "id": "13c9d7f4-6a25-5e80-9b31-5f7c2e4a8d06", "team": "Auburndale Bloodhounds", "divisionLabel": "Majors", "divisionNorm": { "key": "majors", "age_min": null, "age_max": null, "level": "majors", "grade": null }, "seasonYear": 2025, "gender": "unknown", "sport": "baseball", "confidence": 1, "games": 2, "rosterSize": 0, "sources": ["wxr|gfn_team|110"], "decisionId": "squads:division|wxr|gfn_team|110#squad" },
    { "id": "70e1a8b2-3c46-5d97-8f20-9a6b1c4e2d73", "team": "Chain O' Lakes Chargers", "divisionLabel": "Coach Pitch", "divisionNorm": { "key": "coach-pitch", "age_min": null, "age_max": 8, "level": "coach-pitch", "grade": null }, "seasonYear": 2025, "gender": "coed", "sport": "baseball", "confidence": 1, "games": 4, "rosterSize": 10, "sources": ["wxr|gfn_team|111"], "decisionId": "squads:division|wxr|gfn_team|111#squad" },
    { "id": "9c04f6d8-1b72-5a35-8e69-4d0c3b7f2a15", "team": "Plant City Raiders", "divisionLabel": "JV", "divisionNorm": { "key": "jv", "age_min": null, "age_max": null, "level": "jv", "grade": null }, "seasonYear": 2026, "gender": "boys", "sport": "football", "confidence": 1, "games": 2, "rosterSize": 18, "sources": ["wxr|gfn_team|112"], "decisionId": "squads:division|wxr|gfn_team|112#squad" },
    { "id": "5e7b2d90-8c14-5f63-9a08-2b6d1e4c7f39", "team": "Haines City Hornets", "divisionLabel": "Senior League", "divisionNorm": { "key": "senior-league", "age_min": 13, "age_max": 16, "level": "senior-league", "grade": null }, "seasonYear": 2025, "gender": "unknown", "sport": "baseball", "confidence": 0.85, "games": 3, "rosterSize": 0, "sources": ["wxr|gfn_team|113"], "decisionId": "squads:division|wxr|gfn_team|113#squad" },
    { "id": "e21d5a76-4f38-5b02-9c47-8a3e0b6d1f92", "team": "Mulberry Panthers", "divisionLabel": null, "divisionNorm": { "key": null, "age_min": null, "age_max": null, "level": null, "grade": null }, "seasonYear": 2025, "gender": "unknown", "sport": "baseball", "confidence": 0.6, "games": 1, "rosterSize": 0, "sources": ["wxr|gfn_team|114"], "decisionId": "squads:division|wxr|gfn_team|114#squad", "flag": "no division anywhere — mined \"Minors\" from game 204's title" }
  ],

  "events": [
    {
      "id": "d8f3b1c5-2a07-5e49-9b86-1c4d7a0e3f52",
      "name": "Winter Haven Classic 2026",
      "slug": "winter-haven-classic-2026",
      "kind": "tournament",
      "org": "Mid-Florida Youth League",
      "startDate": "2026-06-27",
      "endDate": "2026-06-29",
      "confidence": 1,
      "source": { "system": "wxr", "type": "gfn_tournament", "id": "301" },
      "bracketPhotoUrl": "https://www.mygamefilmnow.com/wp-content/uploads/2026/06/whc-bracket.jpg",
      "rounds": [
        { "label": "Round 1 · Sat Jun 27", "dayIndex": 0, "sort": 0, "date": "2026-06-27" },
        { "label": "Round 2 · Sat Jun 27", "dayIndex": 0, "sort": 1, "date": "2026-06-27" },
        { "label": "Semifinal · Sun Jun 28", "dayIndex": 1, "sort": 2, "date": "2026-06-28" },
        { "label": "Final · Mon Jun 29", "dayIndex": 2, "sort": 3, "date": "2026-06-29" }
      ],
      "games": [
        { "key": "wxr|gfn_game|210", "title": "Lakeland Eagles 12U vs Winter Haven Storm 12U", "startsAt": "2026-06-27T18:00:00-04:00", "round": "Round 1 · Sat Jun 27", "confidence": 1 },
        { "key": "wxr|gfn_game|211", "title": "Winter Haven Storm 12U vs TBD", "startsAt": "2026-06-27T00:00:00-04:00", "round": "Round 1 · Sat Jun 27", "confidence": 0.5, "flag": "no time recorded — round is a guess" },
        { "key": "wxr|gfn_game|214", "title": "Lakeland Eagles 12U vs Auburndale Bloodhounds", "startsAt": "2026-06-28T13:00:00-04:00", "round": "Semifinal · Sun Jun 28", "confidence": 0.85 },
        { "key": "wxr|gfn_game|215", "title": "Championship — Eagles vs Storm", "startsAt": "2026-06-29T11:00:00-04:00", "round": "Final · Mon Jun 29", "confidence": 1 },
        { "key": "wxr|gfn_game|218", "title": "Bartow Yellow Jackets vs Plant City Raiders (cancelled)", "startsAt": "2026-06-27T15:00:00-04:00", "round": null, "confidence": 0.4, "flag": "cancelled draft game — no round assigned" }
      ]
    },
    {
      "id": "4b09e7a3-6d51-5c88-9f24-7a1b3e0d6c47",
      "name": "Lakeland Fall Classic 2025",
      "slug": "lakeland-fall-classic-2025",
      "kind": "tournament",
      "org": null,
      "startDate": "2025-10-03",
      "endDate": "2025-10-05",
      "confidence": 0.84,
      "source": { "system": "wxr", "type": "term", "id": "22" },
      "flag": "came in as a gfn_league taxonomy term — confirm it is an event, not an organization",
      "rounds": [
        { "label": "Pool Play · Fri Oct 3", "dayIndex": 0, "sort": 0, "date": "2025-10-03" },
        { "label": "Pool Play · Sat Oct 4", "dayIndex": 1, "sort": 1, "date": "2025-10-04" },
        { "label": "Final · Sun Oct 5", "dayIndex": 2, "sort": 2, "date": "2025-10-05" }
      ],
      "games": [
        { "key": "wxr|post|204", "title": "Auburndale Bloodhounds vs Mulberry Panthers Minors 10/4/25", "startsAt": "2025-10-04T10:00:00-04:00", "round": "Pool Play · Sat Oct 4", "confidence": 0.9 },
        { "key": "wxr|post|216", "title": "Chain O' Lakes Chargers vs Auburndale Bloodhounds", "startsAt": "2025-10-05T09:30:00-04:00", "round": null, "confidence": 0.5, "flag": "no round recorded" }
      ]
    },
    {
      "id": "a7c2f480-9b16-5d34-8e70-2f5a1c8b0d63",
      "name": "Mid-Florida Youth League 2026 Season",
      "slug": "mid-florida-youth-league-2026",
      "kind": "season",
      "org": "Mid-Florida Youth League",
      "startDate": "2026-03-14",
      "endDate": "2026-05-30",
      "confidence": 1,
      "source": { "system": "synthesized", "type": "season", "id": "mid-florida-2026" },
      "rounds": [],
      "games": [
        { "key": "wxr|gfn_game|212", "title": "Lakeland Eagles 12U vs Lake Region Thunder", "startsAt": "2026-04-04T17:00:00-04:00", "round": null, "confidence": 1 },
        { "key": "wxr|gfn_game|213", "title": "Plant City Raiders JV vs Lakeland Dreadnaughts", "startsAt": "2026-04-11T18:00:00-04:00", "round": null, "confidence": 0.8, "flag": "post_date and post_date_gmt disagree by 60 minutes" }
      ]
    },
    {
      "id": "b5d1a069-3e72-5f41-9c08-6b2d4e7a1f35",
      "name": "Polk County Fall 2025",
      "slug": "polk-county-fall-2025",
      "kind": "season",
      "org": "Polk County Little League",
      "startDate": "2025-09-13",
      "endDate": "2025-11-08",
      "confidence": 0.63,
      "source": { "system": "wxr", "type": "term", "id": "21" },
      "flag": "season vs tournament is unresolved — see the review queue",
      "rounds": [],
      "games": [
        { "key": "wxr|post|201", "title": "Lakeland Eagles 12U vs Winter Haven Storm 7/17/25", "startsAt": "2025-07-17T19:00:00-04:00", "round": null, "confidence": 1 },
        { "key": "wxr|post|202", "title": "Eagles vs Storm 8/2/25", "startsAt": "2025-08-02T00:00:00-04:00", "round": null, "confidence": 0.6, "flag": "no time recorded" },
        { "key": "wxr|post|203", "title": "Haines City Hornets vs Kathleen Red Devils", "startsAt": "2025-09-13T13:00:00-04:00", "round": null, "confidence": 1 }
      ]
    }
  ],

  "issues": [
    { "severity": "blocker", "area": "resolve:products", "source_ref": "woo|product|413", "message": "Product \"Storm 10U Live Stream 8/2/25\" sells film but could not be matched to any game. Anyone who bought it has nothing to watch.", "suggested_fix": "Pick the game in the Products screen (or mark it SKIP) and re-run resolve.", "context": { "orders": ["5010"], "kind": "live_stream" } },
    { "severity": "blocker", "area": "transform:users", "source_ref": "sqldump|wp_users|11", "message": "User 11 \"Zach Riddle (age 11)\" is a minor with no email. Notifications are suppressed and the parent (Dana Riddle) receives everything.", "suggested_fix": "No action needed unless you see this account in ghl/contacts.csv — if you do, stop and report it.", "context": { "parent": "dana.riddle@gmail.com", "consent_status": "pending" } },
    { "severity": "blocker", "area": "extract:users", "source_ref": "config.source.sqlDumpPath", "message": "No SQL dump configured — WP REST never exposes password hashes, so every customer would be forced to reset their password.", "suggested_fix": "Set source.sqlDumpPath to a mysqldump of the live database and re-run extract. This is the difference between seamless and \"everybody resets\".", "context": { "affected_users": 13 } },
    { "severity": "warn", "area": "resolve:teams", "source_ref": "wxr|gfn_team|105", "message": "\"Lakeland Dreadnaughts\" and \"Lakeland Little League Dreadnaughts 10U\" look like the same team but differ in level (high-school vs little-league). Kept SEPARATE.", "suggested_fix": "Confirm in the Teams screen. If they really are one team, decide MERGE and re-run resolve.", "context": { "code": "level-conflict", "nameScore": 0.645 } },
    { "severity": "warn", "area": "resolve:users", "source_ref": "sqldump|wp_users|4", "message": "Two accounts look like the same person (samePhone, samePasswordHash, nameSimilarity). Kept separate — user merges are never automatic.", "suggested_fix": "Decide in the Users screen. Merging is reversible before go-live and unrecoverable after.", "context": { "a": "sqldump|wp_users|4", "b": "sqldump|wp_users|13" } },
    { "severity": "warn", "area": "transform:games", "source_ref": "wxr|post|202", "message": "Game \"Eagles vs Storm 8/2/25\" has a date but no time (post_date is 00:00:00) — the live-stream window cannot be computed, so streaming stays off.", "suggested_fix": "Add the real start time in the Events screen, or leave it: the recording still sells.", "context": { "time_is_estimated": true } },
    { "severity": "warn", "area": "transform:games", "source_ref": "wxr|gfn_game|213", "message": "post_date (2026-04-11 18:00) and post_date_gmt (2026-04-11 21:00) disagree by 60 minutes. Used the GMT value.", "suggested_fix": "Spot-check this game's start time against your own schedule before go-live.", "context": { "chosen": "gmt", "disagreementMinutes": 60 } },
    { "severity": "warn", "area": "transform:orders", "source_ref": "woo|shop_order|5010", "message": "Order 5010 line item 9010 points at product 413, which no longer exists. The line is kept with product_id: null and is_orphan: true so support can still answer the phone.", "suggested_fix": "Once product 413 is bound to a game, the buyer's entitlement can be granted.", "context": { "name_text": "Storm 10U Live Stream 8/2/25", "total_cents": 999 } },
    { "severity": "warn", "area": "resolve:squads", "source_ref": "wxr|gfn_team|114", "message": "No division recorded for team mulberry-panthers (2025) — squad created with a null division.", "suggested_fix": "Confirm \"Minors\" in the Squads screen (mined from game 204's title, confidence 0.6).", "context": { "teamId": "b41f2f77-1f0d-5c31-9d70-3d8a5b3ce001" } },
    { "severity": "warn", "area": "resolve:events", "source_ref": "wxr|gfn_game|214", "message": "Game \"Lakeland Eagles 12U vs Auburndale Bloodhounds 6/28/26\" fits both \"Winter Haven Classic 2026\" and \"Mid-Florida Youth League 2026 Season\" — filed under the tournament.", "suggested_fix": "Confirm in the Events screen. A game belongs to exactly one event.", "context": { "scores": [0.85, 0.75] } },
    { "severity": "info", "area": "transform:teams", "source_ref": "wxr|gfn_team|112", "message": "Repaired mojibake in coach_name: \"AndrÃ© Beauchamp\" → \"André Beauchamp\".", "suggested_fix": "No action needed.", "context": { "field": "coach_name" } },
    { "severity": "info", "area": "transform:media", "source_ref": "wxr|gfn_game|213", "message": "Found a YouTube link in the post body that no meta field carried — imported as visibility: unlisted, not public.", "suggested_fix": "No action needed. Change it to public in the film room if you want it listed.", "context": { "url": "https://www.youtube.com/watch?v=UNLISTEDvid1" } },
    { "severity": "info", "area": "transform:media", "source_ref": "wxr|post|204", "message": "Dead media link kept, not deleted: http://old.gamefilmnow.com/video/deadlink.mp4 (host no longer resolves).", "suggested_fix": "Re-upload the file when you find it; the game page shows \"video unavailable\" until then.", "context": { "is_dead_link": true } },
    { "severity": "info", "area": "resolve:games", "source_ref": "wxr|post|201", "message": "4 source rows describe the same Lakeland Eagles team — merged into one. All four old permalinks 301 to the single new page.", "suggested_fix": "No action needed.", "context": { "sources": ["101", "102", "103", "104"] } }
  ]
}
;
