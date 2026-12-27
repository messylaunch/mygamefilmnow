# The how-to videos

Eight short videos of the real pages. A voice walks through each one and the same words are on the screen.
Every video comes in two shapes: wide for computers and tall for phones. Whoever is watching gets the one
that fits their screen without doing anything. They run from 35 seconds to about 1 minute 45.

| Video | For | What it shows |
|---|---|---|
| The basics | Everyone | Find your team, get a game, watch it, where your games are kept, where help is |
| Add your player | Parents | Team → player → pass → your OK as the parent |
| Your Film Room | Players | Homework, your plays, tagging yourself, the highlight reel |
| Check and post a game | Coaches | Open the game that's waiting, fix a play, post it |
| Send in the film | Camera crew | Paste the link, send it in |
| Your league dashboard | League directors | Teams, purchases, changes, coach activity |
| Set up a new team | Staff only | From a coach's answers to their private links, and the audit |
| Play Cutter: cut as you watch | Staff only | Mark plays on the fly, trim, clean up the sound, record your voice, export |

## Where people find them

- **Help bubble → How-to videos**, on every page. It lists the ones for whoever is signed in.
- **Academy → Watch how it works** (`app…/academy.html#watch`). All of them. Staff videos only show to staff.
- The card on the store home ("New here?") plays The basics.
- A **▶ Watch** link on the page each one is about: My Players, the permission form, the new-team form, the
  crew page, the league dashboard, the Staff Desk overview, the Play Cutter page, and the demo page.
- A link straight to one video: `app…/academy.html#watch-parent` (or `-basics`, `-player`, `-coach`, `-crew`,
  `-league`). Good for texts and emails.

## Good to know

- They are recorded in **demo mode**, so they show paying online. On the live site, until Stripe is connected,
  the last step is "Save my spot" or "Send my request" instead. The parent video says so out loud. Record them
  again once payments are on.
- The voice is a free computer voice (Kokoro). It costs nothing to redo. A warmer voice, or your own, is in
  [HIGGSFIELD-BRIEF.md](HIGGSFIELD-BRIEF.md) §8.
- The main words are always on the screen. The full spoken words also ride along as a `.vtt` caption file, which
  watchers on the store can switch on with the CC button.
- How to put the film on a TV is an Academy lesson, not a video. It's different on every TV.

## Changing one

Each video is a short script: `tools/tutorials/scripts/<name>.js`. A step looks like this:

```js
{ h: 'Step 1.', y: 'Pick the team', sub: 'Not listed? Tap "My team isn\'t here".',
  say: 'Step one. Pick the team your player is on.',
  click: '#gfnModal .ap-row[data-t="eagles12u"]' }
```

`h` and `y` are the words on screen (`y` is the yellow part), `sub` is the small line, `say` is what the voice
reads, and `click` is the thing on the page to press. Change the words and record it again.

The Play Cutter video presses a real Record button, so its script also has a `mic` line: the words a pretend
microphone "hears" while it records. Nobody hears them in the video. They make the level bar move the way it
does for a person.

## Recording them again

Ask Claude: **"re-record the how-to videos"** (or name one). It takes about half an hour for all sixteen files.

What Claude runs, for the record:

```bash
node tools/tutorials/make.js basics parent player coach crew league staff cutter
```

- `--dry` checks that every button a script presses still exists, without recording. Run it after changing a page.
- `--phone` or `--desk` records one shape only.
- It needs the site running locally, `ffmpeg`, Playwright, and the voice (see the top of `tools/tutorials/say.py`).
- Files land in `sites/app/assets/walk/`: `<name>.mp4`, `<name>-phone.mp4`, a `.jpg` picture and a `.vtt` for each.

## Where the code is

| What | File |
|---|---|
| The list of videos, who sees which, the pop-up player | `assets/walk.js` (same file in `start`, `app`, `team`) |
| The recorder | `tools/tutorials/make.js` |
| The voice | `tools/tutorials/say.py` |
| The scripts | `tools/tutorials/scripts/` |
