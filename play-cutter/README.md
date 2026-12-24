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
2. Go to **Needs a look** first. Blue plays are ones it isn't sure about. **Looks good** keeps it, **Take it out** drops it.
3. **Missed play?** cards mark places where a play might be hiding, like when the down changed but no play was marked.
4. Want to be certain? **Dead time ×4** fast-forwards through only the parts it left out. If a play goes by, press **N**.
5. Drag the yellow edges to change where a play starts or ends. There's no limit on how long a play can be.
6. **Export plays.**

You get a `clips` folder (one video per play), `playlist.json` (the same fields the player app uses), `plays.csv` (opens in Excel), and, if you want it, `all-plays.mp4`: the whole game with no dead time, plus chapter times to paste into YouTube.

## How it decides

No single sign decides on its own. It looks at players going from still to moving, the camera chasing the ball, the whistle, crowd noise, and the scoreboard on the video. If there was no whistle, or it couldn't hear one, the play still counts. When it isn't sure, it keeps the play and marks it blue. It never throws one away quietly.

Down, distance, quarter, clock, yards and points are read off the GameFilmNow scoreboard when the video has one.

## If YouTube won't download

YouTube blocks downloads now and then. YouTube Studio → **Content** → ⋮ next to the game → **Download**, then drop that file in.

Only pull games you own or have the rights to.

## For developers

After changing anything here, run `python3 play-cutter/tests/make_download.py`. It rebuilds the zip people download from the website (a test checks it's up to date).

`play_cutter.py` is the local web server and jobs, `media.py` is ffmpeg and YouTube, `detect.py` finds the plays, `ui/` is the editor. Nothing listens outside this computer. Games are saved in `GameFilmNow Play Cutter` in your home folder. Tests: see the first line of `tests/test_play_cutter.py`.
