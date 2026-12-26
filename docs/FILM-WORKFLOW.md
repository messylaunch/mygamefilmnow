# How film moves

Try it: `app…/demo.html`. Answer the questions as a coach and the lessons follow one game from the camera to the families. **Behind the counter** on the same page opens the film board, team setup, requests and Play Cutter directly.

1. **Send it in.** `crew.html`. The camera crew (or the team, if that's their plan) pastes a YouTube link on the game. Unlisted is fine, Private isn't. The team gets "we have your film".
2. **Cut it.** A staff member starts Play Cutter on their computer (get it at `app…/play-cutter.html`), opens the same link in it, fixes anything flagged (or marks plays by hand while watching), cleans up the commentary sound if it needs it, records a voice-over if the game wants one, and exports. On the game's page in `film.html`, press **Add playlist.json**. There are no clips to upload: the site plays the YouTube video from each play's start to its end. The progress bar follows the promised time, and staff can set the step.
3. **Check it.** `film.html`. Flagged plays come first. Take out bad ones, move a start or end, add player numbers.
4. **Post it.** Depends on the team: GameFilmNow posts, the coach posts, or we check and then the coach posts.
5. **Watch it.** `watch.html`. Families with a player or a pass on that team, until the date set in Team setup.

Where each team is in all this: **Staff Desk → Overview**. *Teams getting started* shows a new team's six steps and what's next, *Film pipeline* shows every game and what's late, and the **Audit** tab shows who did each step and when. Short videos of steps 1 to 4: [TUTORIAL-VIDEOS.md](TUTORIAL-VIDEOS.md).

## Changing how a team works (no code)

`team-setup.html`: plan, who films, who sends it in, who tags, who posts, people and what each one can do, camera crew, fields, messages, turnaround, how long families can watch. **Copy sign-in link** gives a person a private link, so there's no password. Remove the person and their link stops working.

`team-setup.html#crew`: the camera crew and their how-to videos. A crew member also needs a **Film uploader** login (Staff Desk → Accounts) with the same email.

`onboard.html`: the questions for a new team. The answers land in Staff Desk → Requests. **Set up this team** fills in the setup and then reads their schedule into games.

## Where things live

| What | File |
|---|---|
| Every rule (who can do what, whose turn it is, messages) | `sites/app/assets/filmflow.js`, used by both the pages and the server |
| Server | `sites/app/api/film.js`. Data is one document, `db/filmdesk.json` |
| Demo sandbox | `sites/app/assets/filmdesk.js` (film) and `demodesk.js` (Staff Desk). Nothing in the demo touches real data |
| "Is my film ready?" card | `assets/filmstatus.js` (same file in `app/` and `team/`) |
| Play Cutter sample on the site | `sites/app/cutter/`. `cutter/ui/` is a copy of `play-cutter/ui/` |

Emails and texts go out through GoHighLevel (`GHL_WEBHOOK_URL`, message type `film_update`). If it isn't connected, the messages still show on the site, but nobody gets an email or text.

## The demo's real game

The demo team is the Lakeland Lumberjacks (team id is still `eagles12u`). Their 12U game against the TB Cardinals, `youtu.be/lb3QPwp4FGA`, is on the Film page waiting to be cut. Run that link through Play Cutter, export, and press **Add playlist.json** on the game to see its real plays. The players, scores and other games in the demo are made up, and the two crests are stand-ins until the teams send their logos (`assets/logos/lumberjacks.svg` and `cardinals.svg`, in `app/` and `team/`).

## Not built yet

- The player app's Film Room still uses its sample plays. Real posted film plays on `watch.html`, and that's where real families and coaches are sent.
- The cleaned-up sound and any voice-over are in the clips Play Cutter exports. A game that plays from its YouTube link on `watch.html` has YouTube's sound, unless the exported video is uploaded in its place.
- Cutting runs on a staff computer, not on the website.
- "Purchases" in the Staff Desk changes what someone can watch. It doesn't refund a card.
