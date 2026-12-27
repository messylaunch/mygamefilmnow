# Top 20, guest teams, leagues, help center, phone pass

Dec 27, 2026. The version from before this round is saved:

> **Go-back point: commit `072d0d2`.** To go back, ask Claude: "put the sites back to 072d0d2".

The front homepage (`sites/start`) keeps its design. Two bugs were fixed on it, see below.

## Homepage fixes

- **The film froze after you scrolled back up to the top.** The floating dust tried to restart with a function that didn't exist there, and that stopped the whole picture loop. Fixed in `film-scrub.js`, and one bad frame can no longer stop the loop.
- **The page opened part way down.** Browsers return you to your last spot. Now every visit and refresh opens at the top. The Back button still returns you to where you were, and links to a section like Pricing still go there.

## Music on the tapes

Three new demo beats replace the AI ones: **Money Down** (DJ CRANK Beats), **Scatback** (Out The Trenches) and **Pick Six** (2 eazy). They are cut to loop on the beat, with the producers' voice tags left out, at the same volume as before. Tapes saved with an old beat move to its replacement. **They are for the demo only: swap or license them before launch** (`LAUNCH-CHECKLIST.md`). The old AI beats are kept in `tools/tutorials/music/`, where the how-to videos still use them.

## What changed

| Area | Before | Now |
|---|---|---|
| Play Cutter | Plays could start on the snap or mid-play | Every play starts 3 seconds before the snap and ends 2 seconds after the whistle. Both numbers can be changed |
| Play Cutter | "Take it out" jumped to the next play | The video stays where it is, so nothing in between gets skipped. **Next play** is its own button |
| Play Cutter | One speed button | Half speed to four times: a slider, 1× 2× 3× 4× buttons, number keys |
| Play Cutter | Labels typed play by play | Downs come off the scoreboard. Kind of play and result are one tap or one key. Guesses are filled in when the scoreboard gives them away |
| Highlights | A reel of any length | **My Top 20**: 20 slots, a bar that fills up, drag to put them in order |
| Highlights | Fixed clips | **Fix this play**: move the start and end, and put the spotlight on the exact moment |
| Profiles | A list of tagged plays | "Every play I'm in", **Watch all**, with the spotlight on that player |
| Teams | A team had to be a customer | A team that isn't on GameFilmNow still gets a page, its games for sale, and a "set up our team" button |
| Money | Not shown | Every game shows who gets its sales (staff and that team's coach only) |
| Leagues | Teams added one at a time | League → divisions → clubs → tick boxes → every team made at once |
| Help | A few answers per page | One searchable set of 184 answers, with ready-made questions for the page you're on |
| Guides | Long tutorials | Numbered steps with a progress bar, Back, Next and Skip. The same guide is in each person's settings |
| Phones | Desktop sizes on a small screen | Bigger text, bigger buttons, rounder shapes, nothing under a finger smaller than 44 px |
| Teams | Logo and one color | Two colors and the team's own logo and name at the top of their app |
| Alerts | The player's list shown to everyone | One list per kind of user: player, parent, coach, scout, fan. A bell in the store too |

## Prices and what each one opens, as built

| Thing | Price | Opens |
|---|---|---|
| Player Pass, season | $75 (not changed this round) | The Film Room, every game the team posts, and the Top 20 builder |
| Highlight Builder on its own | **$40, one time, per player, for good** | The Top 20 builder and the player's profile. **No games.** Games are bought one at a time or with the bundle below |
| All of a guest team's games | The games added up, never more than **$40** | Every recorded game on that team's page |
| One recorded game | $7.99 (not changed) | That game |

Rules that go with them:

- The Highlight Builder is never charged twice. Next season it is still on the account.
- The Film Room locks when a season ends. The player's **Top 20, profile and own clips stay**. In a family with two kids, a kid whose season ended still shows in the switcher and opens straight to their Top 20.
- **Own clips:** 20 for a whole career, 15 seconds or shorter each. A removed clip still counts as one of the 20.
- A player on a guest team picks plays from the games their family bought.

To change a price: `BUILDER` and `guestAllGames` in `sites/app/assets/app.js`. The limits are `REEL_MAX`, `OWN_MAX`, `OWN_SECONDS` in `assets/plays.js`.

## Play Cutter

Rules are in `play-cutter/detect.py` and written out in `play-cutter/README.md` ("Where a play starts and ends"). The editor shows them under **How it cuts**.

What the announcers, camera and scoreboard can do to make the cuts cleaner: [`BROADCAST-SCRIPT.md`](BROADCAST-SCRIPT.md).

Play Cutter does not understand speech. Picking a play's label by listening to the announcer is not built. The script is written so that it can be added later and old games will still work.

## My Top 20 (`sites/team/highlights.html`)

- The bar at the top stays on screen and fills as plays go in.
- Add plays from: Best, I'm in, By game, Liked, My lists, My clips.
- Hold the handle and drag, or use the arrows, to change the order. The first three matter most.
- **Fix this play** opens one play: two handles for start and end, and **Spot me** to tap the player at the moment that matters. The tape freezes on that exact frame.
- Saved versions and the share list are unchanged.
- The same builder opens for a Highlight Builder player, with only three tabs at the bottom: Top 20, Profile, Help.

The fundraiser's list of 20 people is now always called the **Top 20 list**, so it isn't mixed up with the Top 20 plays.

## Teams that aren't on GameFilmNow, and who gets paid

A team we played but who has no account is a **guest team** (`guest: true`, no league). Its page says so, sells the games it was in, offers the Highlight Builder to its players, and has an "Is this your team?" button that opens team setup with the name filled in.

Who gets a game's sales (`payee` in `sites/app/assets/filmflow.js`, used by the store, the film desk and `api/film.js`):

1. Only one team has an account: that team.
2. Both do: split evenly.
3. Staff can set any game by hand, to one team, both, or the league.

It shows on Staff Desk, the film desk's game view, the coach's schedule and the league page. Fans never see it.

## Leagues (`sites/app/league-setup.html`)

Four steps: the league and what every team starts with, divisions (tick from a list or add your own, with groups like 12U Red and 12U Blue), clubs (paste the names), teams (every box starts ticked, untick what a club doesn't have). One button makes them all. Any team can be changed on its own afterwards. A team outside a league picks **Not in a league** in team setup.

## Help center and guides

- `assets/help.js`: every answer in one place. The help bubble shows the questions for the page you're on, already written out. Typing searches all of them. The request form fills in what it already knows.
- `assets/quickguide.js`: the short numbered guide for each kind of user. It is on the account page and the player's profile (`<div data-quick-guide>`).
- `assets/tips.js` and `assets/guide.js`: walkthroughs are one step at a time, "Step 2 of 6", a bar, Back, Next, Skip.

## Phone pass

Rules, in `sites/team/assets/shell.css` and `sites/app/assets/base.css` (the block at the end of each):

- Body text 17 px on phones. Nothing under 12 px.
- Buttons, chips and menu items at least 44 px tall. Small links get an invisible 44 px tap area.
- Form fields 16 px so iPhones don't zoom in.
- System font first on Apple devices.
- Round buttons, 20 px card corners, a small press-in when tapped.
- Colors were not changed.

Checked at 320, 340, 360, 390 and 430 px wide.

## Team look: two colors and their own app

**Team look** (coach tools) has a main color, a second color for the trim, a logo, and a switch, **Our app**. With it on, the team's logo and name replace "Film Room" at the top and a two-tone stripe runs under the bar. A second color that is black shows as grey so it can be seen. Teams that don't switch it on look the way they did.

## Alerts (`assets/notify.js`)

One list per kind of user, opened from the bell. The store has the same bell for fans, scouts and coaches. A kind of alert that is switched off in settings leaves the list. Follower alerts are off for kids unless a parent turns them on.

## Demo only, or needs the back end

- **Paying for the Highlight Builder.** In the demo it goes through. Live, the request lands on Staff Desk with "take payment"; there is no switch yet that turns the builder on for a live account.
- **Own clips** are kept on the device. Uploading them for others to see needs storage.
- **Alerts** come from sample data. Real ones need the back end to write them.
- **A team's own home-screen icon** needs a separate app manifest per team. The logo inside the app works now.
- **One video file of the Top 20** to post or text is not built. Today it plays as a playlist.
- **The how-to videos** were recorded before this round. The Play Cutter and highlights ones show the old screens.

## Files that must stay the same in both sites

In `sites/app/assets` and `sites/team/assets`: `account.js`, `plays.js`, `plays.css`, `players.js`, `filmstatus.js`, `teamart.js`, `teamlook.js`, `academy.js`, `scoutmsg.js`, `motion.js`, `demo.js`, `staff.js`, `links.js`, `help.js`, `guide.js`, `tips.js`, `walk.js`, and new this round `notify.js` and `quickguide.js`.

`play-cutter/ui/app.js` and `style.css` are copied to `sites/app/cutter/ui/`. After any Play Cutter change run `python3 play-cutter/tests/make_download.py`.

## Checked

- Play Cutter: 35 of its own tests pass, scoreboard reading included. In a browser: the practice game opens, speed buttons and keys, take-out leaves the video where it is, How it cuts opens.
- Top 20 editor: 48 checks. Guest player: 24. Season ended: all pass. Buying the Highlight Builder from a guest team page through the signed permission form: all pass.
- League setup, all four steps, phone and desktop: all pass.
- Alerts: 89 checks.
- Every page as every kind of user, phone and desktop: 313 page loads, no errors.
- Phone sizes: 0 texts too small, 0 buttons too small, every page fits.
