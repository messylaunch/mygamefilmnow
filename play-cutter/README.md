# 🎬 Play Cutter

Give it a full game. It finds every play, drops the dead time, and opens an editor so you can fix anything it got wrong. It runs on your own computer, not on the website: YouTube blocks website servers from pulling videos, and full games are too big to upload twice.

## Start it

1. Get it from the website: **app.mygamefilmnow.com/play-cutter.html** → **Download Play Cutter** → open the zip → open the `Play Cutter` folder.
2. **Mac:** double-click `Start on Mac.command`. If the Mac says it can't check the file: **System Settings → Privacy & Security → Open Anyway**.
   **Windows:** double-click `Start on Windows.bat`. If you see a blue "Windows protected your PC" box: **More info → Run anyway**.
3. The first start takes a few minutes while it sets itself up. Your browser opens by itself.
4. Leave the black window open while you work.

## Cut a game

1. Paste the YouTube link (Public or Unlisted) or drop in the game file. **Find the plays.**
2. Go to **Needs a look** first. Blue plays are ones it isn't sure about. **Looks good** keeps it, **Take it out** drops it. Taking a play out does not jump you ahead: the video carries on from where it is, so you see whatever comes right after. **Next play** is its own button.
3. **Missed play?** cards mark places where a play might be hiding, like when the down changed but no play was marked.
4. Want to be certain? **Dead time ×4** fast-forwards through only the parts it left out. If a play goes by, press **T** where it starts and **T** again where it ends.
5. Drag the yellow edges to change where a play starts or ends. There's no limit on how long a play can be.
6. **Export plays.**

You get a `clips` folder (one video per play), `playlist.json` (the same fields the player app uses), `plays.csv` (opens in Excel), and, if you want it, `all-plays.mp4`: the whole game with no dead time, plus chapter times to paste into YouTube.

## Watch it and cut as you go

The video works like any player: a bar across the bottom to drag, 10 seconds back and forward, speed, volume, full screen. Pick **Whole game** and it plays straight through.

- **Mark play** (or **T**): press when a play starts, press again when it ends. The game keeps rolling. The start is backed up by the "seconds before the snap" number, because nobody presses the instant the ball moves. Press **S** in the middle to end one play and start the next on the same spot.
- **Start here** and **End here** (**I** and **O**) change the play you're on. The game keeps rolling from where you are. It no longer jumps to the next play.
- The small arrows beside them move the start or the end half a second, without stopping.
- **Keys** lists every shortcut.

## Clean up the sound

The slider button on the player opens **Sound clean-up**. What you hear in the editor is what the exported clips sound like.

- **Noise gate** turns the sound down whenever nobody is on the mic, so side talk behind the announcer stays out. The **Sensitivity** knob sets how loud a voice has to be to come through. Turn it up until the side talk is gone; back it off if it starts cutting the announcer. The meter shows the level and the yellow line it has to cross. **Set it for me** listens for a few seconds and places the line.
- **Even out the volume** measures the whole game once and brings it to a normal level. A limiter keeps the loud moments from crackling.

This cleans the clips and `all-plays.mp4` that Play Cutter exports. A game that is already on YouTube keeps the sound it was streamed with. For live streams, put the same two filters on the mic in OBS (see `docs/LAUNCH-CHECKLIST.md`).

## Record your own voice

The microphone button on the player opens **Voice-over**. Use it to talk over the film: call the play, name the kid who made the block, tell the team what to fix.

1. Go to where you want to start talking and press **Record my voice** (or **R**). The first time, the browser asks to use the microphone. Say yes.
2. It counts 3, 2, 1, then the game plays and you talk. Press the button again, or pause, to stop.
3. Play it back. Your voice is the purple strip under the film.

- **Didn't like a line?** Go back to that spot and record again. The new take replaces the old one just there. **Undo** brings the old one back.
- **Watching "Plays only"?** Keep talking. When the game skips to the next play, your voice is split to match, one piece per play.
- **Game sound while I talk** turns the game down under your voice, leaves it, or turns it off. **My voice** sets how loud you are. Every take is evened out to the same speaking level when it's saved.
- Each stretch of voice is listed in the panel. Click one to hear it, or the × to delete it.
- Wear headphones if you can. Without them the microphone hears the game from your speakers.

Your voice goes into the clips and `all-plays.mp4` that Play Cutter exports. Only plays are exported, so anything you said between plays stays out (the panel tells you when that's the case). A game that plays from its YouTube link on the website keeps YouTube's sound.

## Where a play starts and ends

A play starts **3 seconds before the snap** and ends **2 seconds after the whistle**. Those are the two numbers under the timeline. Change them and every play follows, except an edge you dragged yourself.

- No whistle? The play ends when the players stop.
- A whistle from the next field doesn't end it. The players have to slow down after it.
- Snap hard to see, or the camera still moving? The play starts 2 seconds earlier, to be safe.
- Two plays close together share the gap. They never overlap.
- A play never has less than 1 second before the snap or less than 1 second after the end. That goes for plays you mark yourself too.

**How it cuts**, in the editor, shows the same rules.

## Speed

Anything from half speed to four times: a slider in the speed box on the video, and **1× 2× 3× 4×** buttons under it. Keys **1 2 3 4** pick those, **0** is half speed, **<** and **>** go a quarter step. **Dead time** has its own speed, so you can skim the parts between plays and still watch the plays themselves at normal speed.

## Labels, without filling in a form

Down and distance come off the scoreboard. Kind of play and what happened are one tap each, right on the play:

- A dashed label is a guess from the scoreboard (the down reset, so it was a first down; the score went up by 6, so it was a touchdown). Tap it, or press **Y**, if it's right.
- **A** gives a play the same labels as the play before.
- One key each: **U** run, **P** pass, **B** punt, **C** kickoff, **G** field goal, **E** extra point, and **D W V Q H** for what happened. The letters are printed on the buttons.
- Leave any of it empty. Nothing needs a label to export. Tagging players is done later by the team, in the player app.

What the people on the microphone can say to make all of this easier: [`docs/BROADCAST-SCRIPT.md`](../docs/BROADCAST-SCRIPT.md).

## How it decides

No single sign decides on its own. It looks at players going from still to moving, the camera chasing the ball, the whistle, crowd noise, and the scoreboard on the video. If there was no whistle, or it couldn't hear one, the play still counts. When it isn't sure, it keeps the play and marks it blue. It never throws one away quietly.

Down, distance, quarter, clock, yards and points are read off the GameFilmNow scoreboard when the video has one.

## If YouTube won't download

YouTube blocks downloads now and then. YouTube Studio → **Content** → ⋮ next to the game → **Download**, then drop that file in.

Only pull games you own or have the rights to.

## For developers

After changing anything here, run `python3 play-cutter/tests/make_download.py`. It rebuilds the zip people download from the website (a test checks it's up to date).

`play_cutter.py` is the local web server and jobs, `media.py` is ffmpeg and YouTube, `detect.py` finds the plays, `ui/` is the editor. Nothing listens outside this computer. Games are saved in `GameFilmNow Play Cutter` in your home folder; a game's voice takes are in its `voice` folder. Tests: see the first line of `tests/test_play_cutter.py`.
