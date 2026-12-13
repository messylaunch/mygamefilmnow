# Next Up — working list (from the Dec 13 walkthrough)

What's done, what's next, and the notes to carry into the pitch deck.

## Done in this pass (demo)

- **Cross-site links stay inside the demo.** "Find Your Team", "Player Portal", etc. used to point at
  `app.mygamefilmnow.com` / `team.mygamefilmnow.com`, which sent people to the current live GameFilmNow
  site. `assets/links.js` (same file in all three sites) now routes them to the Vercel copies, or to the
  sibling folder when opened locally. Once the real subdomains point at these sites, nothing needs changing.
  If a Vercel address is different, edit the `DEMO` block at the top of `links.js` (three copies).
- **"Flag on the play" form feedback** replaces the browser's plain "Please fill out this field" bubble and
  `alert()` boxes: a penalty flag tosses in, missing fields shake and explain themselves, fixed fields get a
  green check. `assets/forms.js` — used on Request Film, Book a Call, Work With Us, and the store's sign-in.
- **Work With Us page** (`start/work-with-us.html`) + homepage teaser: the network vision (Now → Next → Then),
  a live "control room" switcher, 12 roles tagged paid / volunteer, and an application form.
  Vendors are only a mention in the form's placeholder, not featured.
- **Store asks for an account only at checkout.** Browse and search freely; pressing Buy opens
  "Create account / Sign in" first, then checkout. Accounts are 18+ (players come in through a parent's
  Player Pass). The account page is locked when signed out.
- **Passes are recognised.** A Team Pass or Tournament Pass marks covered games "✓ In your Team Pass" with no
  buy button, and checkout refuses to sell something you already own.

> Demo accounts live in the visitor's browser only. Real accounts (shared across devices, usable by the
> owner's team to add games) need the Phase 1 backend — see below.


## Done — one account, player profiles (Dec 13, pass 2)

- **One account for every site** (`assets/account.js`, same file in app/ and team/). Fan → store only.
  Player family (a parent with an ACTIVE Player Pass) → store + Film Room. Coach → + Coach Tools. Admin → everything.
  Purchases, passes, follows and players belong to the account. The store menu only shows what the account can open;
  Coach Tools / Admin / the Film Room lock themselves for everyone else.
- **Player Pass activates a player**: pick the player from the roster + Season ($75) or Tournament ($25 — placeholder
  price, confirm with the owner) → pay → parent consent form → "sign" → the player gets a public profile and the
  Film Room opens on the same login.
- **Player directory** (`assets/players.js`): one roster list for the store, Coach Tools, profiles and @mentions.
  5 Eagles + 1 Storm player have profiles; the rest show "No profile yet". Photos are back-of-jersey action shots cut
  from our own film (kid-safe — no faces); players without a photo get an initials placeholder.
  Zach Riddle is now **#17** (he's the kid in the homepage film). DeShawn #23, Tommy #54 to match their photos.
- **Roster clicks go to the player's profile** (`app/player.html?p=…`), never to the live GameFilmNow site.
- **Coaches can add players** (Coach Tools → Team Page & Roster): name, number, position, parent contact.
- **Demo accounts**: on any sign-in box, or Account → "Demo: switch account" (Fan / Player family / Coach / Admin).

Demo limits until Phase 1: accounts live in the browser and ride along on links between the sites (`?gfn=`);
players a coach adds are saved on that browser only.

## Done — player portal: plays, lists, study, homework, reel builder (Dec 13, pass 3)

- **Real (cheap) video.** 6 low-res AI clips (Higgsfield, 4s each, ~1 MB total) in `assets/clips/` stand in for
  every play. Phase 1: each play is its own cut on Bunny Stream. 3 original instrumentals in `assets/music/`.
- **Play library** (`assets/plays.js`, same file in app/ and team/): every cut play, who's tagged, likes,
  plus each player's likes, lists, study queue, homework answers and reel.
- **Highlight Reel builder** (Film Room → Reel): pick plays from Tagged / Likes / any list, across teams and seasons;
  drag or ↑↓ to reorder; trim both ends; **📍 Spot me** (tap yourself → the reel freezes, arrow on you, then rolls);
  music: 3 instrumentals or upload your own; music + game-sound volume; publish to the profile.
  **Demo bypass:** "🚧 Demo: skip the parent text" on the paywall (or `highlights.html?demo=unlock`), and a skip
  button inside every parent-approval popup.
- **What a Player Pass covers:** the season/tournament it was bought for + every EARLIER season the player was on
  GameFilmNow. A different tournament squad (Polk All-Stars) needs its own Tournament Pass; next season needs next
  season's pass (shown locked). Demo buttons add a Tournament Pass instantly.
- **My Plays tab:** ❤ Likes (my team vs whole league, tagged-me vs not), 🏷️ Tagged by season with pass status,
  📁 unlimited custom lists (name + emoji, rename, delete, play all), 📚 Study queue (Studying / Need help /
  Question for coach / Got it, with coach replies), 📝 Homework.
- **Film tab:** real video per play, likes/tags/lists/study saved, homework answered right on the play, comments saved.
- **Coach Booth:** assign homework (game → pick plays → question → multiple choice / written / just watch → group →
  due date), tracker shows who answered (and who got it wrong), questions inbox with replies,
  **groups sorted into categories** (Position groups, Units, Special teams, Custom, or make your own).
  Players never see the Booth — they get a "🚧 Demo: see the coach side" link on Home.
- **Fan view** (store player profile): the public reel + every game the player is tagged in with play counts.
  Plays inside a game only play if the fan has that game (bought, Team Pass or Tournament Pass); otherwise
  "Get this game". "🚧 Demo: give me these games" unlocks them.

## Next

1. **Store (app) walkthrough** — your tweaks, then make admin "add a game / team / player" actually save.
2. **Film Room (team) walkthrough.**
3. **Real accounts (Phase 1 backend)** — logins, database, Stripe, video hosting, roles (admin, coach, editor,
   crew, parent, fan). This is what lets the owner's team add real games and sell real Player Passes.
4. **GoHighLevel hookup** — Book a Call calendar, Request Film form, Work With Us form, and the email/SMS
   automations below. Map: `docs/GHL-INTEGRATION.md`.
5. **Hosting decision** — see "Hosting" below.
6. **Pitch deck** — every feature, with safety front and centre (outline below).

## Emails & texts to set up (for GHL + the pitch deck)

Already running (per the owner): purchase → "here's your link to watch".

| # | Trigger | Sends | To |
|---|---------|-------|----|
| 1 | Account created | Welcome + how to find your team | Buyer |
| 2 | Purchase | Receipt + watch link (text + email) | Buyer |
| 3 | **Abandoned checkout** — started buying, didn't pay in 1 hr | "Your game is still waiting" + link; 2nd nudge at 24 h | Buyer |
| 4 | Recording ready (72 h window) | "The full game is ready" | Everyone who pre-ordered / has a pass |
| 5 | **Follows a player** — that player's team has a game coming | Game-day reminder: "Zach plays Friday 7 PM — watch live" | Followers / Top-20 family list |
| 6 | Player tagged in a highlight | "Zach made a play — watch it" | Parent + followers |
| 7 | Team Pass about to run out / new season | Renew the pass | Pass holders |
| 8 | Player Pass bought | Parent consent form (text + email); reminder day 3 and day 6; auto-refund day 7 | Parent |
| 9 | Coach question / comment in the film room | Notification digest | **Parent**, never the child |
| 10 | Stream starting in 30 min | "We're live" | Stream buyers + pass holders |
| 11 | Game cancelled / postponed | Notice + automatic refund or credit | Buyers |
| 12 | Lead from Request Film / Book a Call | Confirmation + reminder before the call | Coach / league |
| 13 | Crew application | Thanks + next training game near you | Applicant |
| 14 | Fundraising milestone | "Your team has raised $X this season" | Coach / team admin |

Players get tied to a jersey number and team, and fans/family "follow" that player — #5 and #6 run off that.

## Pitch deck outline

1. The problem — families miss games; teams sell candy bars.
2. The fix — live streams, recordings, film room, all in one place.
3. How a family buys — 3 clicks, watch on the same page, account only at checkout.
4. **Kid safety** — parent consent before any player account, every message goes to the parent, no open chat,
   film room is private to the team, scouts can't contact kids, we never collect a child's contact info,
   accounts are 18+.
5. The film room — play-by-play in 24 h, coach questions, highlight reels.
6. Fundraising — how the money flows to the team; the Team Playbook.
7. Automations — the email/text list above (what's live vs. coming).
8. The network — Work With Us vision: commentary, remote studio, jobs.
9. Pricing & what it costs to run.
10. Roadmap & ask.

## Hosting (Vercel vs SiteGround)

- **Today** these three sites are just files (HTML/CSS/JS). They run anywhere: Vercel, SiteGround, Netlify.
  Vercel's free plan is fine for a demo; you can also connect the real domain there.
- **Once real accounts exist** you're adding a database, logins, payments and video. SiteGround is built for
  WordPress/PHP sites; it can host the front-end files, but the app part is better on a platform made for
  apps (for example Vercel or similar for the site, plus a hosted database/login service, Stripe for
  payments, and a video host such as Bunny Stream). Video streaming is usually the biggest running cost —
  it grows with how many people watch.
- Practical path: keep the marketing site (start.) on SiteGround if the owner wants it there, put the app and
  film room on an app host, and point the subdomains at each.
- Costs and what to charge the owner: to work out together before the pitch.

### Video: Bunny.net (decided Dec 13)

- **Recordings and play-by-play clips** go in Bunny Stream: upload → it encodes → embed its player on the game page.
  The demo already has the slot for it (`app/game.html`, "Demo player — Phase 1 embeds the real video here").
- **Paid videos must be locked.** Turn on Bunny's *token authentication* so a watch link only works when our
  server signs it for someone who bought the game (or has a pass). Without it, anyone with the link can watch.
  Also set allowed domains so the player only loads on our sites.
- **Live streams:** check what Bunny currently offers for live before relying on it; the fallback is a
  separate live service that hands the finished recording to Bunny afterwards.
- **Cost:** pay-as-you-go, based on storage and how much video is watched; check bunny.net pricing.
  Budget for it growing with viewers.
