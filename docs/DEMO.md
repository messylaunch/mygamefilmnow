# How to give a demo

The sites are **live by default** — no demo buttons, banners or skips. Demo mode (a sandbox in the visitor's
own browser) turns on by:

- **The demo login:** `demo@gamefilmnow.com` / `demomode` in any Sign in box → opens the demo hub.
- **The "Try the demo" page** (`app/demo.html`): visitors give name, email, mobile, organization and role
  first (lands in Staff Desk → Demo leads), then get a 6-stop guided tour, short walkthrough videos and a
  "Talk to us" form. No forced call booking.
- **A link:** `?demo=coach|player|parent|scout|admin` on any page. `?demo=exit` leaves and wipes the sandbox.

Once demo mode is on, every page has a yellow **🎬 Demo** button (bottom right):

1. **Be someone** — tap a person and you're signed in as them and taken to their page:
   New visitor (signed out) · Fan (John) · Player (Zach) · Parent (Maria) · Coach Mike · Scout (T. Alvarez) · Admin.
2. **Jump to** — any page: full test game, team page, player profile, tournament, Coach Tools, Scout Desk,
   Admin, Film Room home, film + comments, Team Board, highlight builder, Coach Booth, Parent page, homepage.
3. **🔓 Unlock every game** — skips all store paywalls. Turn it off to show buying.
4. **↺ Reset the demo** — puts purchases, messages and posts back to the start (per site).

Locked screens also have their own skip buttons: the Film Room sign-in screen (Player / Parent / Coach),
Coach Tools and Admin ("Open as…"), the Scout Desk ("Skip sign-up"), and the test game ("skip the paywall").

**Buying:** checkout has a demo card filled in — tap Pay. Nothing is charged.

**Suggested 5-minute path:** New visitor → buy a game → Player (Film Room, Board, highlight reel) →
Parent (messages, remind Zach) → Coach (Booth: homework with ✨ AI) → Scout (Messages) → Admin (tournament scores).

Demo-only buttons carry the class `demo-only` (hidden when live); live-only text carries `live-only`.

Test footage: `app/assets/clips/` and `team/assets/clips/` (c0–c5) are trimmed from real GameFilmNow replays
(540p, 13 s each). Every demo play uses one of these six clips.
