# The how-to videos

Ten short videos of the real pages. One host takes you through each of them, step by step, like a friend who
already knows the site. Each video opens with the plan ("Three steps. Find your team, get the game, and watch
it."), numbers every step on screen, ticks the steps off at the end, and leads into the next one.

Every video comes in two shapes: wide for computers and tall for phones. Whoever is watching gets the one that
fits their screen without doing anything.

| Video | For | The steps | Leads into |
|---|---|---|---|
| The basics | Everyone | Find your team → Get the game → Watch it | Add your player |
| Add your player | Parents | Pick the team → Pick your player → Get the pass → Give your OK | Your Film Room |
| My team isn't on here | Parents | Find their team → Add your player → Get the builder ($40) → Make the tape | Make your highlight tape |
| Your Film Room | Players | Do your homework → Ask your coach → Tag your plays | Make your highlight tape |
| Make your highlight tape | Players | Add your plays → Put them in order → Clean them up → Pick your music → Save it | The end of the line |
| Check and post a game | Coaches | Check it → Post it → Give homework | Your Film Room |
| Send in the film | Camera crew | Send in your film → Get ready | The basics |
| Your league dashboard | League directors | Your numbers → Your teams → Your coaches | Check and post a game |
| Set up a new team | Staff only | Open the new team → Check their answers → Save it → Send their links | Cut a game |
| Cut a game | Staff only | Watch the game → Mark the plays → Clean the sound → Add your voice → Export it | Check and post a game |

"Make your highlight tape" stops there on purpose: a kid is never sent on to a video about paying.

## What a viewer can do in the pop-up

- **Jump to a step.** The numbered buttons under the video. Need only the permission form? Tap 4.
- **Follow the words.** Each line shows under the video as it is said, so it works with the sound off.
- **Read it.** The whole thing written out, step by step. Tap any line to hear it.
- **Next.** When a video ends, a big "Up next" card offers the one that follows. It never starts by itself.

## Where people find them

- **Help bubble → How-to videos**, on every page. It lists the ones for whoever is signed in.
- **Help answers.** An answer that has a video shows **▶ Watch it done**, and it opens at the right step. Ask
  "Can I put music on my tape?" and the video starts at Pick your music. The Help Center does the same.
- **Academy → Watch how it works** (`app…/academy.html#watch`). All of them. Staff videos only show to staff.
- The card on the store home ("New here?") plays The basics.
- A **▶ Watch** link on the page each one is about: My Players, the permission form, My Top 20, adding a player
  whose team isn't on here, the new-team form, the crew page, the league dashboard, the Staff Desk overview,
  the Play Cutter page, and the demo page.
- A link straight to one video: `app…/academy.html#watch-parent` (or `-basics`, `-guest`, `-player`, `-reel`,
  `-coach`, `-crew`, `-league`). Add a number to start at a step: `#watch-parent-4`. Good for texts and emails.

## Good to know

- They are recorded in **demo mode**, so they show paying online. On the live site, until Stripe is connected,
  the last step is "Save my spot" or "Send my request" instead. The parent video says so out loud. Record them
  again once payments are on.
- The highlight tape video shows the three demo beats. If those are swapped or licensed differently before
  launch, record `reel` again.
- The voice is a free computer voice (Kokoro), a blend of two men, set a little deeper and a third quicker
  than it is by nature. It costs nothing to redo. A more human voice, or your own, is in
  [HIGGSFIELD-BRIEF.md](HIGGSFIELD-BRIEF.md) §8.
- How to put the film on a TV is an Academy lesson, not a video. It's different on every TV.

## Changing one

Each video is a short script: `tools/tutorials/scripts/<name>.js`. A line looks like this:

```js
{ step: 'Pick the team', h: 'Open', y: 'My Players', sub: 'It\'s in your account.',
  say: 'Step one, pick the team. From your account, tap My Players.',
  click: '.side-nav [href="#players"]' }
```

- `step` starts a new step. It goes in the opening plan, on the STEP card, on the jump buttons and in the
  ticked-off list at the end. Leave it out and the line belongs to the step before it. The first line needs one.
- `h` and `y` are the words on screen (`y` is the yellow part), `sub` is the small line, `say` is what he says.
- `click` is the thing on the page to press. `type` and `fill` type into boxes. `before` and `after` can do
  anything else by hand, such as dragging: see `reel.js`.
- `tap: .3` presses 30% of the way through the line instead of at the end, so he can talk about what just opened.
- `expect` is what should be on the page after the tap (`'#tagBtn.tagged'`, or `['body', 'Posted']`). A button can be
  there and still do the wrong thing, such as removing a tag. This catches it, in `--dry` too.
- At the top of the script, `say` is the hello and the plan, `bye` is the goodbye, and `next` is the video it
  leads into. Change `next` here and in the `LIST` in `assets/walk.js` together, so what he says matches the button.

**How he talks.** To one person, like he's sitting next to them. "Tap that." "Don't worry, I've got a video for
that." Say what the step is, then what to press, then why it helps. Short sentences.

The Play Cutter video presses a real Record button, so its script also has a `mic` line: the words a pretend
microphone "hears" while it records. Nobody hears them in the video. They make the level bar move the way it
does for a person.

## Recording them again

Ask Claude: **"re-record the how-to videos"** (or name one). It takes about half an hour for all twenty files.

What Claude runs, for the record:

```bash
node tools/tutorials/make.js                 # all of them
node tools/tutorials/make.js parent --phone  # one video, one shape
```

- `--dry` checks that every button a script presses still exists, without recording. Run it after changing a page.
- `--say` only makes the voice. `--record` only films. `--cut` puts the last filming back together with new
  words on screen, a new goodbye or a new look, without filming again.
- It needs the site running locally, `ffmpeg`, Playwright, and the voice (see the top of `tools/tutorials/say.py`).
- The voice only knows words on its list. `say.py` works out the ones it can ("that's", "families") and stops
  on any it can't, because it would otherwise skip them without a sound.
- Files land in `sites/app/assets/walk/`: `<name>.mp4`, `<name>-phone.mp4`, and for each a `.jpg` picture, a
  `.vtt` caption file and a `.words.js` with the steps and every spoken line.

## Where the code is

| What | File |
|---|---|
| The list of videos, who sees which, the pop-up player | `assets/walk.js` (same file in `start`, `app`, `team`) |
| Which help answer opens which video and step | `WATCH` in `assets/help.js` (same file in `app`, `team`) |
| Filming the pages | `tools/tutorials/make.js` |
| The camera moves, the STEP cards, the sound | `tools/tutorials/compose.py` |
| The voice | `tools/tutorials/say.py` |
| The scripts | `tools/tutorials/scripts/` |
| The background music | `tools/tutorials/music/` |
