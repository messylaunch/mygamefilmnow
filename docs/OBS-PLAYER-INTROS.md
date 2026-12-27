# Game-day intros in OBS

Player and team intros that run inside OBS Studio and pull everything from the website: the two teams, their rosters, lineups, and each player's intro card.

Built Dec 27. On `main` since Dec 27. Start at `https://gamefilmnow-app.vercel.app/obs/`.

## What it does

- **In OBS:** a small control panel (a dock) lists the two teams playing. Click a team and its roster drops down. Click a player and their card plays over the game: picture or 5-second clip, the team's logo and motion graphic behind it, their own voice saying their name, three fun facts and three shoutouts.
- **Lineups:** one button plays a whole group in order (Whole team, Offense, Defense, Special teams, or a lineup the coach made, like Captains). It opens and closes with the team card (logo and motion graphic). Runs at 1.25× by default; 1× and 1.5× are one click away.
- **Three looks:** full screen, a side card, or a bottom bar that leaves the game visible.
- **The website holds it all:** roster, lineups, show settings, pictures, clips and voices. OBS loads them before the game, so nothing is fetched while a card is on screen.
- **Parents approve:** a player (or a coach) can make or change a card. It does not reach a broadcast until that player's parent approves it.

## The pages

| Page | Who it's for | What it does |
|---|---|---|
| `app…/obs/` | Whoever runs OBS | Setup steps for Windows and Mac, the two addresses to paste into OBS, and a "try it right here" version that needs no OBS |
| `app…/obs/dock.html` | OBS (Custom Browser Dock) | The control panel |
| `app…/obs/overlay.html` | OBS (Browser source, 1920×1080) | What viewers see. Transparent until something plays |
| `app…/intros.html` | Coaches and staff | Roster, each player's private links, lineups, show settings, and a preview of the roster reel |
| `app…/intro.html#k=…` | A parent or a player | The intro card, opened from their private link |
| `team…/intro.html` | Families in the player app | The same card editor, from the profile or the parent to-do list |

## Set it up in OBS (Windows and Mac are the same)

1. **Add the control panel.** OBS menu **Docks → Custom Browser Docks…** Name it `Intros`, paste the dock address from `app…/obs/`, click Apply. Drag the panel where you want it.
2. **Add the overlay.** In your game scene: **Sources → + → Browser**. Paste the overlay address. Width `1920`, height `1080`. Tick **Control audio via OBS**. Untick "Shutdown source when not visible" and "Refresh browser when scene becomes active". Put it above the game video.
3. **Hear it in the stream.** **Edit → Advanced Audio Properties** → the overlay's row → Audio Monitoring → **Monitor and Output**.
4. **Sign in** in the dock with a staff or camera-crew login, type the two team names, click **Pull the rosters**. The dot turns green when the overlay has everything loaded.
5. **Run it.** Click a team to open it. Click a player to play their card. Click **Play** on a lineup to run it. **Clear** (or Esc) takes everything off. The small arrow folds the dock to one line.

The dock and the overlay must use the same address root (both `gamefilmnow-app.vercel.app`, or both the same preview address). Close and reopen OBS after pasting a new address if the dot stays gray.

**If the dot never turns green:** open **Tools → WebSocket Server Settings** in OBS, turn the server on, then open "OBS connection" at the bottom of the dock and type the port and password. The dock then sends everything to the overlay through OBS itself. The dot turns amber, not green: this way the overlay can't answer back, so the dock shows what it sent, not what is on screen. Everything else works the same.

**Real teams come from Team setup.** The dock lists the teams that staff set up on the website (Staff Desk → Teams). Until a team is there, use **Try the sample teams** in the dock.

**The address.** `app…` above means the app site. Today that is `gamefilmnow-app.vercel.app`; `app.mygamefilmnow.com` isn't connected yet. Private links are made with whichever address the coach was on.

## Before game day (coach or staff)

On `app…/intros.html`:

1. **Roster.** Type it in or paste a list (number, name, position).
2. **Links.** Each player has two private links. The **parent link** can change the card and approve it. The **player link** can change the card, and the change waits for the parent. "Copy every parent link" makes one line per player for a text or email. If a link went to the wrong person, open **Links** for that player and click **Make new links**: the old ones stop opening.
3. **Lineups.** Offense, Defense and Special teams start sorted by position. Reorder them, add or remove players, or make new lineups.
4. **The show.** Speed, look, team card first and last, sound effects. OBS starts from the home team's settings and the person running OBS can still change them for one game.
5. **Preview.** The roster reel plays right on the page.

Changes reach OBS the next time someone clicks **Pull the rosters** or **Get the newest rosters** in the dock. Nothing changes in the middle of a game unless someone pulls.

## Who can do what

| | Change a card | Put it on the broadcast | Take it off |
|---|---|---|---|
| Player (player link, or the player app) | Yes, it waits | No | No |
| Parent (parent link, or the player app with the parent PIN) | Yes | **Yes** | Yes |
| Coach, staff, camera crew | Yes, it waits | No | Yes |

- There is no staff override for approving. If a parent hasn't approved, the broadcast shows the player's name, number, position and the team logo.
- An approved card stays on the broadcast while a newer change waits. The parent sees both.
- A parent can send a change back with a note ("pick a picture in your uniform").
- In the player app the parent sets a four-number **parent PIN** and types it each time they approve. Five wrong tries locks it for 15 minutes.
- Fun facts and shoutouts are checked for phone numbers, links, social media names and unkind words before they save, in the browser and again on the server.
- Taking a player off the roster deletes their card and files and shuts off their links.
- Pictures are shrunk to 1080 px in the browser. Clips are cut to 5 seconds with no sound. The name recording is cut to 4 seconds. Each file is 4 MB or less.

## Where it lives

- `sites/app/api/intro.js` — the server: rosters, lineups, cards, uploads, approvals, private links. Each team's data is one private file, `db/intro-<team>.json`. Media files sit next to it under `intro/` with long random names.
- `sites/app/assets/introstage.js` — draws the cards (used by the overlay, the previews and the editors).
- `sites/app/assets/intros.js` — talks to the server; also holds the sample teams.
- `sites/app/assets/introcard.js` — the card editor.
- `sites/app/obs/` — the dock, the overlay, the setup page, and `bus.js` (how the dock and overlay talk).
- `sites/app/assets/intro/` — sample pictures, clips and name recordings.
- The four `intro*` files and `assets/intro/` are copied into `sites/team/assets/`. Change one, copy it to the other.
- Parent PIN: four new columns on `accounts` (schema version 4 in `api/_db.js`). They are added by themselves the first time the customer database is used.

## What was tested, and what wasn't

Tested here, in Chrome's engine:

- The server: 79 checks with storage held in memory. Among them: a player or a coach cannot approve; an old card stays on air while a change waits; declined files are deleted; wrong file types and oversized files are refused; the PIN locks after five wrong tries; replaced links stop working; a removed player's files are deleted; three saves sent at the same moment all stick.
- The whole path in a browser against that server: staff add a roster, a player uploads a picture, a clip and a name recording from a phone-sized screen, the parent approves from their link, the dock pulls the roster and the overlay plays the card.
- The dock and overlay as two separate pages, all three looks, lineups, pause, next, clear, the folded dock.
- The coach page and both card editors on computer and phone widths.

Not tested:

- **Inside real OBS, on Windows or Mac.** The dock and overlay talk through the browser's own channel between two pages on the same site. That is how other OBS dock tools work, but it has not been seen working inside OBS for this build. The OBS WebSocket path is the fallback if it doesn't. That path was tested against a stand-in for OBS's WebSocket server (sign-in with a password, sending a card, clearing, adding the overlay to a scene), with the dock and overlay kept in separate browsers. It has not talked to a real OBS.
- **Safari and iPhone recording.** The camera and microphone recording uses standard browser features. It has not been tried on a real iPhone.
- **The family account with the parent PIN on the live site.** It needs the customer database, which isn't connected yet. Until then, the private parent link is the way parents approve.
- **Sample media.** The sample clips and pictures are cut from game film already in this repo, and the sample name recordings are computer voices. Higgsfield hit its daily limit the day this was built, so no new clips were made there.

## Not built yet

- A public "meet the team" page for fans. The roster reel plays in OBS and on the coach's page only.
- Email or text to the parent when a card is waiting. Today the coach sends the link.
- Moderation by staff before a parent sees a card. Parents are the check.
