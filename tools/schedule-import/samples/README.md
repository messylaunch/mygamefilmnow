# samples/

Six schedules shaped like the ones coaches actually send. Every one is synthetic — no real teams, no
real people — but every mess in them is real, and each exists to break a specific part of the parser.

`expectations.json` is the acceptance criteria: hand-written counts and spot checks that
`node tools/schedule-import/test.mjs` asserts against. **If you change the parser and a number moves,
decide which one is wrong before you edit the expectations.**

| File | Shape | What it is testing |
|---|---|---|
| `01-clean-season.csv` | CSV, header on line 1 | The happy path — and one opponent (`Kathleen Red Devils 12U`) that genuinely is not on GFN and must come back as "create it or leave it as text". Also an away team whose division (`8th Grade`) differs from the row's Division column. |
| `02-coach-email.txt` | Email body | Greeting, prose, signature, phone number and email address around the schedule. **Date-row layout**: `Sat 9/12` on its own line, games hanging under it. A `BYE` row, a `(PPD from 9/5)` note, and a `Note:` footnote. Every team is a coach's shorthand (`Eagles 12U`, `Storm 12U`) that has to score its way to `Lakeland Eagles 12U`. |
| `03-pdf-copy-drift.txt` | Fixed-width, header on line 5 | Text copied out of a league PDF: a two-line banner above the header, `Page 1 of 2` / `Page 2 of 2`, the **header repeated** mid-document, a `* All times Eastern` footnote, a `Printed 08/14/2026` stamp — plus **column drift**: one row missing its venue cell and one row missing its date cell (which means "same day as above"). |
| `04-tournament-pool-play.txt` | Fixed-width, no header, organised by round | A tournament that must be detected as a **tournament**, named from its own banner (`WINTER HAVEN CLASSIC 2026`), with rounds built from `Round 1` / `Round 2` / `Semifinal` / `Championship` section headings across three days — and a `TBD vs TBD` championship slot that must not become a game. |
| `05-same-city-collision.csv` | CSV, header on line 1 | **The owner's case.** `Lakeland Dreadnaughts` (high school) and `Lakeland Little League Dreadnaughts` in one file: same city, same mascot, different programs. Includes a bare `Dreadnaughts` with no division (must go red, both shown), `Lakeland Dreadnaughts` + `Majors` (must resolve to the *Little League* team, because Majors rules the high school out), and a bare `Hornets` that fits two different towns. |
| `06-excel-paste.tsv` | TSV, header on line 4 | Cells pasted out of Excel: a two-line banner above the header, blank rows between date blocks, the header repeated mid-sheet, `Rescheduled from 12/12` in a Status column, times with **no AM/PM** (`9:00`, `1:00`), and a season that runs **November → January** and must roll the year to 2027. |

## Adding one

Drop the file in; `test.mjs` picks up anything that is not `*.json` or `*.md`. Add an entry to
`expectations.json` with whatever you can assert — `gameRows`, `playable`, `eventKind`, `eventName`,
and `spot` entries pinning a row's date, time, teams, venue, round, status, match and confidence state.
Assert what a human says is correct, not what the code currently prints.
