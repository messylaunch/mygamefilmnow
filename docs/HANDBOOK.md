# GameFilmNow Handbook — How the Platform Works, Role by Role

This is the "how-to book" for every kind of person on GameFilmNow. Written so you can copy sections straight into support docs and onboarding emails.

**Read this first (updated Dec 26, 2026).** Sections 2 (Parent), 5 (Staff), 6 (Cutting film) and 7 (Camera crew) describe what is built today. Sections 1, 3, 4 and 8 describe how each role works once payments and email are connected; the pages exist, but until then a few steps are finished by staff. What's connected and what isn't: [`LAUNCH-CHECKLIST.md`](LAUNCH-CHECKLIST.md). Each role also has a short video with a voice: [`TUTORIAL-VIDEOS.md`](TUTORIAL-VIDEOS.md).

---

## The three properties

| URL | Name | Job |
|---|---|---|
| start.mygamefilmnow.com | **The Front Door** | Explains GFN, routes fans / coaches / film-requests, captures leads |
| app.mygamefilmnow.com | **The Store** | Find team → buy stream/recording/pass → watch on the same page |
| team.mygamefilmnow.com | **The Film Room** | Play-by-play study, comments, tags, highlights (Player Pass required) |

One account works everywhere. Buy a Player Pass in the Store and the Film Room just opens.

---

## 1. Fan (the buyer — grandma-proof by design)

**Goal: from "found the team" to "watching" in 3 clicks, zero support tickets.**

1. **Find the team** — one search box on app.mygamefilmnow.com: team name, town, league, player name, or tournament. Filter chips narrow it down. Only teams actually on GFN appear.
2. **Pick the ticket** on the game page:
   - **Live Stream** — on sale until the game ends, then automatically gone.
   - **Recording** — on sale when editing is done (within 72h of the final whistle).
   - **Bundle** — stream + recording, discounted.
   - **Team Pass** — every game in the squad's season.
   - **Tournament Pass** — every game the squad plays in one tournament.
3. **Pay in the popup, watch on the same page.** No redirects. The game is saved in **My games**. *(Until payments are connected the button says **Save my spot**: staff take payment and add the game under Customers → Purchases. The receipt text needs GoHighLevel connected.)*

Extras:
- **Follow** any team or player → their games appear in **My Feed** labeled *"because you follow ___"*.
- **Family list** — search a relative, add them; they're notified and see you in their list. No size limit.
- Bought a stream for a game that got cancelled? **Refund arrives automatically** when staff cancels the game — no forms, no phone calls.

## 2. Parent

Everything a fan can do, plus getting their player into the team's film. Video: **Add your player** (1 minute).

1. **Sign up** on the store. A card asks "What brings you here?" → **My kid plays**.
2. **My account → My Players → Add my player.** Three steps: pick the team, pick the player (or type the name if the roster isn't up yet), pick the pass (the season, $75; during a tournament there's also a $25 tournament-only one).
3. **Pay, or send the request.** With payments connected, they pay right there. Until then they press **Send my request**, get a request number, and staff take payment and switch the pass on (Staff Desk → Requests → **Switch on the Player Pass**).
4. **Sign the permission form.** My Players shows **Sign the permission form**. It asks the player's birth year, how much of the profile is public, three yes-boxes, and a typed signature. No signed form, no Film Room.
5. **Watch.** My Players then shows **Watch the film**. The player gets their own Film Room.

Also true:
- **Every message meant for the kid goes to the parent.** The kid only sees notes inside the app.
- The parent can watch everything the player can.
- Kid-started purchases (like the $40 highlight unlock) go to the parent.

## 3. Player (kid)

- Logs into the **Film Room** (team.mygamefilmnow.com). Sees: games on film, plays they're tagged in, view counts, coach questions, calendar.
- **Watches play-by-play** — click through every snap; team film is up within 24 hours.
- **❤ Like** a play or **⊕ add to My List** (two icons, like Instagram).
- **🏷️ Tag me on this play** — different from commenting. Tags build the player's personal reel and season archive that follows them team-to-team, year-to-year.
- **Comments** — ask coach about a play, @mention teammates (they get notified). No open chat anywhere — it's a study tool, not social media.
- **Profile** — photo or a 3-second video avatar, optional bio, optional stats, teams/games history.
- **Highlight Mode ($40 one-time)** — ZIP-download all tagged plays, build a highlight reel from up to 20 clips with provided music (or upload their own), and publish a public montage on their profile.
- **Fundraising Top-20** — each player lists the 20 people who'd actually watch. Those contacts get automatic game reminders and stream links (sent via the parent-approved GHL flow, from GFN — kids never text anyone from the platform).
- Sees **tickets sold** to their games and which family-list members bought. **Never sees dollar amounts.**

## 4. Coach / Team Manager

Two dashboards, one login:

**In the Store (app./coach.html):**
- **My Schedule grid** — same spreadsheet-style editor GFN admin uses, scoped to their squad: dates, times, opponents, stream windows, prices, scores. Edits go live instantly.
- **Team Page editor** — bio, sponsors (team keeps 100% of sponsor money), merch items, roster.
- **Revenue dashboard** — season revenue, tickets per game, pass counts.
- **Comms** — email blasts only (no texts): 10,000 team emails a season, +5,000 for $10. Automatic platform emails (game-week reminders to Top-20s and followers, tournament updates, receipts, Film Room alerts) are free and do not count. GFN runs each team's first Top-20 campaign.
- **AI credits** — 500 a season per team (+500 for $15): 1 per homework/reply/note clean-up, 5 per bracket-photo read, 3 per logo background removal (once), 8 per team-photo poster. Game photos come from a fixed template and are free.
- **Invite players** — enter names + PARENT contacts; GFN sends Player Pass invite + consent form.

**In the Film Room (team./coach.html):**
- **Post film questions** pinned to specific plays ("What hole should we hit?") to the whole team, a position group, or one player.
- **Homework tracker** — see who watched, who answered, one-tap reminders (sent to parents).
- **Pin notes**, add calendar events (film sessions, practices, Zoom calls) — reminders go to parents.
- The **30-Minute Film Session** system: `COACHES-PLAYBOOK.md`.

## 5. GameFilmNow staff (you and your team)

Everything is in the **Staff Desk** (`app…/staff.html`). Each person signs in with their own login; the Owner or an Admin makes them under **Accounts**. Video: **Set up a new team** (1 minute).

| Role | Sees |
|---|---|
| Owner | Everything. The only one who can make Admins |
| Admin | Everything except making Admins |
| Support staff | Requests, Teams, Customers, Demo leads, and their own lines in the Audit |
| Film uploader | Their own film jobs (**My film jobs**) |

**Overview** (the first screen):
- **Needs you now** — late requests, new teams waiting, Player Pass sign-ups, film that's stuck. Most urgent on top.
- **Teams getting started** — each new team's six steps (questions in → team set up → links sent → schedule in → first film in → first film posted) and what's next. **Set up this team** does the setup from the coach's answers.
- **Film pipeline** — every game from scheduled to posted, and what's running late.
- **Connections** — what's switched on in Vercel. Yes or no only.

**The tabs:**
- **Requests** — help, wrong purchases, new teams, team changes, Player Pass sign-ups, scout requests. Late ones first.
- **Film** — the film board: every game, whose turn it is, check and post.
- **Play Cutter** — where to get it and how to run it.
- **Teams** — team setup: plan, who films, who checks, who posts, people and their private sign-in links, how long families can watch.
- **Customers** — find a person; fix email, phone, player name; add or remove a purchase or a pass.
- **Demo leads** — everyone who tried the demo or asked for a call. CSV export.
- **Live** and **Live chat** — start and end a live stream; reported messages.
- **Audit** — who did what and when: sign-ins, account changes, requests, purchases, team setup, film steps, word edits. Filter by person, area, date or words. Download CSV.
- **Accounts**, **Site words**, **Team looks**, **Music library**, **My account**.

**Onboarding a team, start to finish:**
1. Send the coach the new-team link (Overview → **the new team link**). They answer about five minutes of questions.
2. Their answers show under **Needs you now**. Press **Set up this team**: check the name, pick how film gets cut and posted, save. Their schedule becomes games.
3. **Send their links** — each coach and helper gets a private sign-in link. No passwords.
4. The crew sends in the first game, staff cut it, the coach checks and posts it.
5. Parents add their players. Each sign-up lands in Requests until payments are connected.

Still to come (planned, not built): refunding a card from the Staff Desk, tournaments with bracket photos, CSV import of a whole season.

## 6. Cutting film (staff)

- **Play Cutter** runs on a staff computer (get it at `app…/play-cutter.html`). Paste the game's YouTube link or open the file. It finds the plays and drops the dead time.
- **Watch and cut as you go:** press **Mark play** when a play starts and again when it ends; the game keeps rolling. Drag any start or end to fix it.
- **Clean up the sound:** a noise gate with a sensitivity knob keeps side talk out when nobody is on the mic, and one switch evens out the volume. You hear it before you export.
- **Voice-over:** the microphone button records your own voice while the game plays (press **R**). Record over a spot to redo it. The game sound turns down under you. It goes into the exported clips and `all-plays.mp4`; a game played from its YouTube link keeps YouTube's sound.
- **Export**, then on the game in the film board press **Add playlist.json**. There's nothing to upload: the site plays the YouTube video from each play's start to its end.
- Target: team film up within 24 hours, the public recording within 72.
- Video: **Play Cutter: cut as you watch** (under 2 minutes; it shows voice-over too). More: [`FILM-WORKFLOW.md`](FILM-WORKFLOW.md), [`play-cutter/README.md`](../play-cutter/README.md).

## 7. Camera crew (Film uploader)

- Signs in and lands on **My film jobs** (`crew.html`): the games they're filming, with the field and time.
- After the game: upload to YouTube as **Unlisted**, paste the link on the game, **Send it in**. The team gets "we have your film" and the clock starts for cutting.
- How-to videos for the camera are on the same page.
- Video: **Send in the film** (40 seconds).

## 8. Scout

- Verified by GFN staff before activation.
- Follows teams/players; new film and public reels collect on the Scout Desk.
- Sees profiles, stats (if the player shows them), and public montages.
- **Contact goes through the parent, always.** Scouts never see player contact info — GFN never even collects kids' contact info.

---

## Money map (who pays what, who gets what)

| Product | Buyer | Set by |
|---|---|---|
| Stream / Recording / Bundle | Fans | Coach (per game, in the grid) |
| Team Pass / Tournament Pass | Fans | Coach / set per-squad at event setup |
| Player Pass ($75) | Parents | **GFN admin** (platform-wide) |
| Highlight Mode ($40) | Parents | GFN admin |
| Sponsors & merch on team page | Local businesses / fans | Team keeps sponsor money; merch priced by team |
| Camera School + season fee | Partner teams | GFN, scales with camera count |

Revenue split between GFN and teams is configured per-team by admin (your current deal structure carries over — flag if you want this displayed differently).

## Safety model (the one-paragraph version for parents)

Kids' accounts exist only behind a signed parent consent. All outbound communication (texts/emails) goes to parents, never children. There is no open chat — only play-attached comments inside a private team space, visible to the team and coach. Scouts are staff-verified and can only reach a player through the parent. Player view counts are the only "social metric" shown, to keep kids focused on film, not fame.
