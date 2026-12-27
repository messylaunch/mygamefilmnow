# Next Up — working list (from the Dec 13 walkthrough)

What's done, what's next, and the notes to carry into the pitch deck.

## Built, waiting on a real OBS test — game-day intros (Dec 27)

- **In OBS:** a control dock lists the two teams; click a player and their intro card plays over the game. One button runs a whole lineup (offense, defense, the whole team) with the team card first and last, at 1.25×.
- **On the website:** coaches build the roster and lineups and send each parent a private link (`intros.html`). Players make the card: a picture, a 5-second clip, their name in their own voice, three fun facts, three shoutouts. **Only a parent can put it on a broadcast.**
- On `main` since Dec 27: `https://gamefilmnow-app.vercel.app/obs/`. Tested in Chrome's engine against the real server code; **not yet tried inside OBS on Windows or Mac**. Setup, who can do what and what's untested: [OBS-PLAYER-INTROS.md](OBS-PLAYER-INTROS.md).

## Done — voice-over in Play Cutter (Dec 26)

- **Record your own voice** over the film: microphone button on the player (or **R**), a 3-2-1 count, then talk while the game plays. Record over a spot to redo it; Undo brings the old take back. The game sound turns down, stays, or goes off under your voice.
- It's mixed into the exported clips and `all-plays.mp4`. Not into a game that plays from its YouTube link.
- Tested in Chrome's engine only. Safari and Firefox should work but haven't been tried on a real machine. The Play Cutter how-to video shows it (re-recorded Dec 27, now 1 min 45).

## Done — end-to-end pass: every role in, staff dashboard, voiced videos (Dec 26)

- **Play Cutter:** a normal player (scrub, speed, keys), **Mark play** while the game keeps rolling, drag starts and ends, and sound clean-up: noise gate with a sensitivity knob + volume normalizer, heard before export.
- **Staff Desk Overview:** needs-you-now list, each new team's six steps with **Set up this team**, film pipeline, Connections (what's on in Vercel). **Audit** tab: who did what, when.
- **Parent sign-up:** card after sign-up ("What brings you here?"), **Add my player** in three steps, request to staff when payments aren't connected, staff switch the pass on, permission form, watch. Walked end to end.
- **Every role gets in:** fixes from walking eight kinds of person on phone and computer (sign-in, menus, dead ends, links between the store and the player app).
- **How-to videos:** eight, each with a voice and a phone version, recorded from the real pages (`tools/tutorials/`). In the help bubble, the Academy (`#watch`), and next to the page each is about.
- **Demo page:** *The whole path* shows where the demo ends and the real sign-up starts; **Leave the demo** in the banner.
- **Guides:** install checklist rewritten from what's really in Vercel, handbook staff/parent/crew sections, Higgsfield shot list, tutorial how-to.

Open after this pass, in order: connect the customer database, put the newest version on `main`, your web addresses, email, Stripe (all in [LAUNCH-CHECKLIST.md](LAUNCH-CHECKLIST.md)). Then wire the emails and checkout to them. Not built: recording a voice-over onto a game in Play Cutter; refunds from the Staff Desk; the player app's Film Room on real film.

## Done — Customer accounts on the server, Phase 1 (Dec 17)
Real accounts (Postgres on Neon): one login on every device and site, device limits enforced by the server, one-time codes between
sites, change password, Staff Desk → Customers (temporary passwords, make a coach, comp a game, sign out devices).
**Switches on when the Neon database is connected to `gamefilmnow-app`** — steps in `docs/DATABASE-PLAN.md` section 9.
Next: Phase 2 — Stripe checkout + purchases + server-checked video links.

## Done — UX pass, team looks, Help Center (Dec 17, pass 8)

- **Persona review** on phone / tablet / desktop (fan, parent, player, coach, league director). Fixed: pages scrolling sideways
  on phones (fundraiser, Fans & Emails, demo form, services), the Academy's broken certificate badge, piled-up floating buttons
  on phones (Help is a small 💬 circle; the demo bar folds into the 🎬 Demo panel), builder notes showing to customers.
- **Simpler on phones:** Film Room tab bar is 4 tabs + **More**; Top 20 shows your names + 3 empty rows ("Add more");
  Fans & Emails shows 15 people at a time and turns the table into cards; account page only shows what you can open.
- **Coach tools tied together:** one row of links on every coach page — schedule, team look, fans & emails, Film Booth,
  fundraiser, coach guide (`<nav data-coachhub>` in `links.js`).
- **Parent home** has a Fundraiser card.
- **Team look (white-label):** colors + logo + where to show them (team & game pages, Film Room). Coaches set it in
  Coach Tools; staff publish it for everyone (Staff Desk → Team looks, `/api/brand`). The GameFilmNow logo never changes.
- **Help Center** (`app/help.html`) + **FAQ page** (`start/faq.html`): search, 5-step quick starts per person, 40+ answers
  by topic. The 💬 chat uses the same answers, offers "Is it one of these?" and hands off to a person.
- **Quick tips:** 2–3 pointers per page (`assets/tips.js`), only when someone taps Help → "Walk me through this page".
- **Launch checklist** (`docs/LAUNCH-CHECKLIST.md`).

## Done — live mode, Staff Desk, Academy, CRM, fundraiser (Dec 17, pass 7)

- **Live by default, demo on request** (see `DEMO.md`). Demo visitors give their info first → Staff Desk leads.
- **Real backend (first piece):** `sites/app/api/` on Vercel with a private Blob store — staff accounts
  (owner / admin / support / film uploader), help cases, demo leads, site words, instrumental music library.
  The start and team sites proxy `/api/*` to the app project.
- **Staff Desk** (`app/staff.html`) — cases, leads (CSV), accounts, site words, music, film uploads.
- **💬 Help bubble on every page** — FAQ bot; "Talk to a person" files a case with the page link.
  `GHL_WEBHOOK_URL` (Vercel env) forwards cases + leads to GoHighLevel.
- **✏️ Edit page** for owner/admin: click text on any page, Save for everyone.
- **Academy** (`app/academy.html`) — courses by track (everyone, players, parents, fans, coaches, leagues),
  quizzes, printable certificates. Football 101 + Coach certification are "coming soon" (send the material).
- **Top 20 fundraiser** (`team/fundraiser.html`) — kids list names; parents send the invites.
- **Fans & Emails** (`app/crm.html`) — who bought what, film-ready automatic emails, custom blasts, email packs.
- **Revenue-share tiers** 10 / 25 / 30 / 40% and **For Leagues** page (`start/leagues.html`) with the
  $250 Fast Start toolkit value stack. (Prices + tiers are proposals — change them freely.)
- **Devices:** parent/player accounts 2 devices, fan accounts 3 (Account → Devices). Client-side for now.
- **TV:** AirPlay / Cast / full-screen buttons on every player; TV guide in the Academy.
- **Music:** staff upload instrumentals; players keep up to 3 own songs (on their device) and 3 tape versions.
- **Admin film key:** every film status icon has a name + a legend.
- **Walkthrough videos** (`app/assets/walk/`) — real screen recordings with captions.

Still not real yet: customer accounts + purchases (browser-only until Stripe + a customer database),
device limits (enforced in the browser), emails actually sending (needs GHL / an email service).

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
  every play. Phase 1: each play is its own cut on Bunny Stream. 3 demo beats in `assets/music/` (swap before launch, see the launch checklist).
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

## Done — seamless playlists, mobile homepage, playbook (Dec 14, pass 4)

- **Play all, without page jumps.** One playlist player is used everywhere: plays run back to back in the same
  window, the next clip loads ahead of time and fades in, so there is no stop-start and no new page. It has a
  segment bar, an "Up next" queue (tap to jump), ⏮ ⏯ ⏭, sound, and keyboard keys (space, ← →, Esc).
  - **Auto-play on/off** (remembered): on means plays roll one into the next; off means each play stops so you
    can study it. Pause any time and it says "Paused on this play".
  - Nothing is stitched together: the "montage" is the clips played in order, so there is no video to render each time.
  - Where: My Plays (Play all on Likes, Tagged, each season, each list, Study), a player's profile ("Play all N"
    tagged plays in seasons you have), the store fan view ("Play all N you can watch": only games the fan owns),
    and each game.
- **List view** next to grid on My Plays (remembered).
- **Film Room:** "▶ Watch the whole game" plays every cut of the game in order; auto-play on/off button.
- **Store game page:** if you own the recording, "▶ Watch play-by-play" plays the game as clips. Pause stays on
  that play, like a slideshow of the game.
- **Mobile homepage:** a fading montage of game stills sits behind the hero text (no more dead space). The text
  is anchored at the bottom over a dark fade, and the timecode is hidden on phones. Reduced motion shows still
  pictures.
- **Team Playbook:** on desktop it uses the full width, with a chapter sidebar (search, chapters that follow your
  scroll, print). Tutorial steps, checklists and use cases sit two-up. Phones keep the same text and fonts, with
  simpler numbered chapter chips. Nothing was removed.

## Done — scout messaging, parent/player modes, Team Board (Dec 14, pass 6)

- **Scout demo bypass**: Scout Desk landing → "Skip sign-up → open the Scout Desk" or "See a scout ↔ parent
  message thread" (signs in as the verified demo scout).
- **Scout ↔ parent threads** (assets/scoutmsg.js, same file in app/ and team/): the scout's Messages tab and the
  parent's inbox show the same conversation. Parents can reply, say "not right now", block, or **share with
  their player** — the player then gets a short, kid-safe note in their app (no names, no contact info, no reply).
  Phone numbers and social handles are blocked in scout messages. "How messages work" shows the parent's email.
  Demo note: the store and the team app are separate Vercel sites, so their browser storage isn't shared —
  use the "play the parent's side" box on the Scout Desk to see both sides there. Phase 1 = one server.
- **Who's using the app** (family accounts): a Player / Parent switch in the team app.
  - Player mode: Home, Film, Board, My Plays, Reel, Profile. Every alert says "👪 Maria gets it too".
  - Parent mode: Home (parent page) and Profile only. Film review, plays, reel builder and the Team Board show
    a friendly "this is Zach's space" screen. Parents get their own version of every alert ("Zach hasn't done
    1 homework — please remind them"), plus calendar, scout messages, and a "📲 Remind Zach" button.
  - Phase 1: the player signs in on their own phone; the parent's login opens parent mode.
- **Team Board** (team./board.html): topics (Coach's Corner, Film Talk, Workouts, Game Day, Locker Room),
  threads with upvotes and replies, hot/new/top sorting. Attach a play from team film or a video link.
  Coaches can pin, lock and remove; anyone can report. Players and coaches only — no parents, fans or scouts,
  no private messages, no phone numbers or socials, bad-word filter. Coaches can tick "also tell parents" on
  announcements (parents get the text only, never the board).

## Done — coach AI, parents, scouts, tournaments, credits (Dec 14, pass 5)

- **Coach Booth simplified** (team./coach.html): to-do strip, four tabs, a 3-step "Assign homework" sheet.
- **✨ AI helpers** (team/assets/ai.js — demo heuristic; Phase 1 = real model on the server, charged to team credits):
  clean up a homework question, auto-pick the question type if the coach hasn't, suggest answer choices,
  draft a reply, tidy calendar notes.
- **Calendar notes** with a tiny editor: bold, italic, bullets, emoji. Pasted text is cleaned.
- **Notifications** (team/assets/notify.js): players with the app get a push, parents get the email, for
  homework, reminders, replies, tags, new film and calendar. Scout and account messages go to parents only.
- **Parent view** (team./parent.html): messages (scout requests with Reply / Decline / Block), this week,
  notification settings, privacy toggles.
- **Scout Desk** (app./scout.html): **one-time $199 Scout Access** (no subscription) that unlocks every public player's full film, staff verification, player
  search with filters, top plays, saved board, contact requests. Requests go to the parent's inbox — never
  the player — and the scout sees only the status.
- **Tournaments** (app/assets/bracket.js): live bracket on the tournament page, winners move on by themselves.
  "📷 Update scores" (Admin, or the tournament page for admins/coaches) is two steps: 1) confirm scores read
  from a bracket photo (5 AI credits) or typed in, with unsure numbers flagged; 2) next games with time and
  field, plus a 3rd-place game or any extra/"if necessary"/losers-bracket game. Regular season is unchanged.
- **Real team logos** (12, background removed once) and **game photos from two logos** — a fixed template,
  no AI per game, free.
- **Full test game** (store home → "watch a full test game"): Eagles vs Rams, 44 plays, demo paywall skip,
  seek bar by play, sound toggle, play list with likes, game comments pinned to the current play.
- **Highlight reel player** is seekable by play (segment bar, Play i / N, elapsed / total).
- **Likes and "added to a playlist" counts** (anonymous) on player pages; **top plays** auto-suggested
  first in the highlight builder.
- **Email blasts and AI credits** (app./coach.html → Fundraising & Comms): 10,000 team emails a season,
  automatic platform emails free, first Top-20 campaign run by GFN; AI credit cost table.

**Recommendation — "Zach has a game Friday" emails:** include them free. They're automatic, low volume
(one per player per game week to their own Top-20 and followers), and they're what sells streams and passes,
so charging for them would cut our own revenue. Cap it at one per player per game week, and let families turn it off.
Team-written blasts (sponsor asks, renewals, fundraisers) count against the 10,000.

**Rough cost to us per team per season (estimates):** email ~$0.10–$1 per 1,000 sent, so 10,000 blasts is
about $1–$10. AI: a text clean-up is well under 1¢, a photo read a few cents, an image touch-up ~5–10¢,
so 500 credits is roughly $3–$8 of model cost.

## Later — live chat & timestamped comments (plan only, not built)

**Goal:** fans chat during a live game, and on the recording the comments replay at the moment they were made
(like a Facebook Live replay).

1. **Live, streamed through YouTube.** YouTube's own live chat can be embedded next to our player:
   `https://www.youtube.com/live_chat?v=VIDEO_ID&embed_domain=OUR_DOMAIN` (in an iframe, on our real domain).
   - It only works while the stream is live; YouTube doesn't let you embed the chat replay afterwards.
   - Fans need a YouTube login to post, and moderation happens in YouTube Studio. That's fine for a quick start,
     but the chat isn't ours to keep.
2. **Live, from a direct link (Bunny / Mux / our own player).** Use our own chat: one room per game, and only
   people who bought the stream (or have a pass) can post. Every message is saved with a **stream time**, not
   just the clock time.
3. **Fixing timestamps that are "off".** Clock time ≠ video time, because of stream delay (10–30 s) and late
   starts. Save the provider's real start time and work out `video_time = message_time − stream_start − delay`.
   - YouTube Data API: `liveStreamingDetails.actualStartTime`.
   - Bunny / Mux: the live-start webhook.
   - Coaches/editors can nudge a game's offset ± seconds if it still looks off.
4. **Recordings.** When the game is cut, saved messages replay alongside the video at their video time, and fans
   can keep commenting on the recording (pinned to the moment they paused on). The edited recording can be shorter
   than the stream, so we map stream time → recording time with the editor's cut list (or simply hide comments
   that fall in a removed section).
5. **Kid safety and moderation.**
   - Players never get DMs, and every message is public to the room.
   - A word filter, plus "hide / remove" for coach, admin and parent moderators.
   - Slow mode, and a report button. Names show as "Maria (Zach's mom)".
6. **Etiquette playbook + 30-second how-to video** (add as a Team Playbook chapter when we build this):
   - Cheer effort, not just results. This is youth development, and it should be fun.
   - No harsh or negative comments about any player, from either team. Nothing that could stunt a kid's growth or
     confidence.
   - Coaching stays with the coaches, and refs are off limits.
   - Keep it about the game: no personal info, no arguments.
   - The video: show how to join, how to post, what's welcome, and how to report something. It plays the first
     time someone opens chat, and stays linked in the chat header.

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
