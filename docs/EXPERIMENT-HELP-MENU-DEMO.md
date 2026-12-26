# Experiment: quiet help, short menu, demo as a course

Started Dec 24, 2026. **This is a trial.** The version from before it is saved:

> **Go-back point: commit `8c1c656`** (Dec 24, 2026, the last version before this trial).

To go back, ask Claude: "put the sites back to 8c1c656". Nothing after that point is lost; it stays in the history and can come back the same way. Only the look and the flow changed here. There are no database changes to undo.

A later round (team art, shorter cards, app feel) is in [TEAM-ART-AND-APP-FEEL.md](TEAM-ART-AND-APP-FEEL.md).

## What changed

| Before | Now |
|---|---|
| Tips popped up on every page | Nothing pops up. A walkthrough runs only when someone taps the help bubble → **Walk me through this page** |
| Chat bubble with a long script | Four things: a walkthrough of this page, **How-to videos**, answers, and **Open a request** (refund, wrong game, not working, can't sign in). At the bottom: "Want your team on GameFilmNow? Contact us" → a form |
| Pop-up questionnaire for new visitors | One card on the store home with the one-minute basics video. It can be hidden for good. After sign-up, one card asks what brings them here and sends them to the right place |
| Up to 12 menu items | Signed out: Find a game, For teams and leagues, Sign in. Signed in: only that person's pages |
| Player app linked back to the store all over | The player app has its own "You" menu. Kids never see a store link |
| Demo = pick a tour | Three questions → a course under their own team name → **Book the call** |
| "How film moves" page on its own | It's the lessons in the demo now. The rest is **Behind the counter** on the same page. The old address still works |
| Front website forms only looked like they sent | They land in Staff Desk → Requests |

## Good to know

- The answers in the bubble come from our own list (`assets/help.js`), not a live AI.
- The booking form asks for a day and time. A person confirms it. No calendar is connected yet.
- The how-to videos have a voice now, and each has a phone version (Dec 26). There are eight: [TUTORIAL-VIDEOS.md](TUTORIAL-VIDEOS.md).
- The older short videos (old menu, old team name) are gone. They're in the history if ever needed.
- The demo page shows where the demo ends and the real site starts (**The whole path**), and the yellow banner has **Leave the demo**.

## Where things are

- `assets/help.js`: the bubble, the answers, and which questions show on which page (`PAGES`)
- `assets/tips.js`: the page walkthroughs
- `assets/guide.js`: the demo lessons (`LESSONS`) and who gets which (`PLAN`)
- `app/demo.html`: the questions, the course, the call, Behind the counter
- `app/assets/welcome.js`: the card on the store home
- `assets/walk.js`: the how-to videos (the list, who sees which, the pop-up player)
- `GFN.header()` in `app/assets/app.js`: the store menu
