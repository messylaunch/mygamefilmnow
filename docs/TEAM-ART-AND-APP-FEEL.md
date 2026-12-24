# Team art, shorter cards, app feel

Dec 24, 2026. The version from before this round is saved:

> **Go-back point: commit `959cd40`.** To go back, ask Claude: "put the sites back to 959cd40".

## What changed

| Before | Now |
|---|---|
| Tall team cards, logo on a big colored block | Short, wide cards: same logo, the name, the team's art behind |
| Game cards with a drawn color split | Both teams' art, split on a slant, with a dark fade under the names |
| The video box on a game page cut its own text off | The box grows to fit. The title is under it, once, and breaks between the teams, never inside a name |
| Team page header: a color gradient | The team's art runs behind it and fades up toward the name |
| Teams could set a logo and colors | They can also add a picture or a short video (**Team look**) |
| The site was only a website | Put it on a phone's home screen and the menu moves to the bottom |

The front homepage (`sites/start`) was not touched.

## Team art

`assets/teamart.js` (same file in `app` and `team`) picks a team's art in this order: its own picture or video, then the one that goes with its name, then a night field lit in its colors.

Files are in `assets/art/`: a big still, a small still (`-s`) and a 4-second clip per team. Done: Lumberjacks, Cardinals, Storm, Rams, Plant City Raiders, and the plain field. The stills are AI pictures. The clips were made from the stills (fog, sparks, rain, a slow push in), so nothing in them looks warped.

To add one: put `name.webp`, `name-s.webp` and `name.mp4` in both `assets/art/` folders and add a line to `LIB`. Leave the left third of the picture dark, that's where the words go.

Clips play only while they're on screen, a few at a time, once. The big one on a team page keeps going and has a stop button. Phones set to reduce motion or save data see the still.

A coach's own picture or video shows on their device right away. Staff publish it for everyone from **Staff Desk → Team looks**. From a video we keep the first 4 seconds, without sound.

## On a phone's home screen

`assets/appbar.js` draws the bottom menu from the top menu, so each person sees the same places. It shows only when the site was opened from the home screen. To look at it in a browser, add `?app=1` to any store page (`?app=0` stops). The player app always had a bottom menu.

The store and the player app are two addresses, so today they'd be two icons. One app with one icon means one address: that's the thing to decide before calling it a finished app.

## Play Cutter

`app/play-cutter.html` has the download, the steps, and a box that opens a YouTube link in Play Cutter. It's in Staff Desk and on the Film page. After changing Play Cutter, run `python3 play-cutter/tests/make_download.py`.

## The walkthrough (grandma, a kid, two parents, a coach)

Each one did their main job on a phone-size screen. What got fixed:

- **Search** works the way people type: any order, "vs" ignored, "lumber jacks" and "Zack" found. Nothing found shows the closest teams.
- **Buying:** the price and "live only, no replay" show before paying. The account form says what you're buying. "Start watching" starts the video. A game that's days away says when to come back.
- **Player Pass** choices and prices open without an account. A tournament that's over is no longer offered.
- **Share this game** button on every game page.
- **Schedules** go: on now, next up, then finished. Ready games have a Watch button on the team page.
- **My Games** comes first in the account and lists every game a pass covers.
- **Film Room** opens on the plays the player is in, with a switch to all plays. The highlight builder goes watch, add, arrange, music.
- **Coach page on a phone:** each game is a card, and a new team picture slides into view with Save under it.
- **Demo page:** only the current one-minute video. The older `walk-*.mp4` files show the old menu and team name; they're kept but off the page until they're recorded again. "Behind the counter" is folded.

`sites/start` still has the earlier copies of `help.js` and `forms.js`, because the homepage wasn't to be touched. Copy them over from `sites/app/assets` the next time it's opened for changes.
