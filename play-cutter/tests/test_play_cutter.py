"""uv run --with pytest --with numpy --with imageio-ffmpeg --with rapidocr-onnxruntime pytest tests   (about a minute)
The practice game is stitched from the sample clips, so we know when every snap happens and where every play ends."""
import csv
import json
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

import numpy as np
import pytest

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE)]
import detect  # noqa: E402
import make_test_game  # noqa: E402
import media  # noqa: E402
import play_cutter  # noqa: E402

HZ = detect.HZ


@pytest.fixture(scope="module")
def game(tmp_path_factory):
    src = tmp_path_factory.mktemp("game") / "game.mp4"
    truth = make_test_game.build(src)
    info = media.probe(src)
    sound = {}
    t = threading.Thread(target=lambda: sound.update(a=detect.listen(src, info["duration"])))
    t.start()
    found = detect.find_board(src, info)
    still, pan, board = detect.watch(src, info, found, tempfile.mkdtemp())
    t.join()
    return truth, info["duration"], still, pan, board, *sound["a"]


@pytest.mark.parametrize("whistles", [True, False])
@pytest.mark.parametrize("scoreboard", [True, False])
def test_no_play_is_missed_or_cut_short(game, whistles, scoreboard):
    truth, duration, still, pan, board, loud, blows = game
    story = detect.board_story(board.rows) if scoreboard else []
    plays = detect.find_plays(still, pan, loud, blows if whistles else blows * 0, story, duration)
    for t in truth:
        kept = [p for p in plays if p["start"] <= t["snap"] and p["end"] >= t["stop"] - 1]
        assert kept, f"play at {t['snap']}s was missed or cut short"
    assert len(plays) <= len(truth) * 1.5


def test_scoreboard_is_read(game):
    story = detect.board_story(game[4].rows)
    assert [detect.down_text(s["down"], s["dist"]) for s in story if s["down"]][:4] == ["1st & 10", "2nd & 6", "3rd & 2", "1st & 10"]
    assert (story[-1]["s1"], story[-1]["s2"]) == (6, 7)


def test_a_score_read_late_is_not_a_change():
    rows = [({"q": "Q1", "down": (1, 10), "s1": None if i < 40 else 0, "s2": 0},) for i in range(80)]
    assert len(detect.board_story(rows)) == 1


def test_a_long_play_stays_long():
    n = 120 * HZ
    still, pan, loud = np.full(n, .5), np.zeros(n), np.full(n, .1)
    still[30 * HZ:75 * HZ] = 9        # a 45-second return, no whistle
    pan[31 * HZ:75 * HZ] = 5
    plays = detect.find_plays(still, pan, loud, np.zeros(n), [], 120)
    assert any(p["start"] <= 30 and p["end"] >= 75 for p in plays), plays


@pytest.mark.parametrize("link", ["https://youtu.be/lb3QPwp4FGA?is=abc", "https://www.youtube.com/watch?v=lb3QPwp4FGA&t=3", "https://www.youtube.com/watch?app=desktop&v=lb3QPwp4FGA",
                                  "https://youtube.com/live/lb3QPwp4FGA?feature=share", "youtube.com/embed/lb3QPwp4FGA"])
def test_youtube_links(link):
    assert media.youtube_id(link) == "lb3QPwp4FGA"


def test_other_links_are_refused():
    assert media.youtube_id("https://vimeo.com/12345") is None


def test_export_lists(tmp_path):
    g = {"id": "g", "title": "A vs B", "yt": None}
    plays = [{"start": 10.0, "end": 52.5, "q": "Q1", "down": "1st & 10", "gain": -3, "label": "=HYPERLINK(1)", "players": "7, #22"}, {"look": True, "start": 80.0, "end": 90.0}]
    play_cutter.write_playlist(g, plays, tmp_path)
    rows = list(csv.reader(open(tmp_path / "plays.csv", encoding="utf-8-sig")))
    assert rows[1] == ["1", "Q1", "", "1st & 10", "", "'=HYPERLINK(1)", "#7 #22", "-3", "", "42.5", "0:10"]   # a cell can't turn into a formula
    assert rows[2] == ["2", "", "", "", "", "", "", "", "", "10.0", "1:20"]
    assert [p["look"] for p in json.loads((tmp_path / "playlist.json").read_text(encoding="utf-8"))["plays"]] == [False, True]   # "needs a look" carries over to the Film page
    assert "0:42 Play 2" in (tmp_path / "youtube-description.txt").read_text(encoding="utf-8")


def test_saved_plays_are_kept_sane():
    p, = play_cutter.tidy([{"id": "x" * 50, "start": -5, "end": 999, "evil": 1}], 100)
    assert (p["start"], p["end"], len(p["id"]), "evil" in p) == (0, 100, 20, False)


def test_sound_settings_are_kept_sane():
    assert play_cutter.tidy_sound({"gate": 1, "sens": 250, "cut": 30, "target": "-15", "evil": 1}) == {"gate": True, "sens": 100.0, "cut": 24, "norm": False, "target": -16}
    assert play_cutter.tidy_sound("nonsense") == play_cutter.tidy_sound(None) == {"gate": False, "sens": 45.0, "cut": 24, "norm": False, "target": -16}
    assert media.gate_db(0) == -60 and media.gate_db(100) == -15     # the knob's two ends; ui/app.js draws the same line


def test_the_gate_and_the_level_reach_the_clips(tmp_path):
    """Four seconds of someone on the mic, then four of quiet side talk. The gate should bury the side talk and the clip should come out at the level asked for."""
    src = tmp_path / "talk.mp4"
    media.run(["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x180:r=30:d=8", "-f", "lavfi", "-i", "aevalsrc='if(lt(t,4),0.1*sin(2*PI*440*t),0.004*sin(2*PI*300*t))':s=48000:d=8",
               "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", str(src)])
    info, loud = media.probe(src), media.loudness(src)
    assert -27 < loud < -20, loud

    def heard(name, sound):
        media.cut_all(src, info, [{"start": 0.0, "end": 8.0}], tmp_path / name, 180, False, lambda part: None, None, sound, loud)
        clip = tmp_path / name / "clips" / "play-001.mp4"
        raw = subprocess.run([media.ffmpeg(), "-v", "error", "-i", str(clip), "-map", "0:a:0", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True).stdout
        x = np.frombuffer(raw, np.int16).astype(np.float64) / 32768
        db = lambda part: 20 * np.log10(np.sqrt((part ** 2).mean()) + 1e-9)
        return db(x[8000:3 * 8000]), db(x[5 * 8000:7 * 8000]), media.loudness(clip)     # the mic, the side talk, the whole clip

    mic, side, _ = heard("plain", None)
    mic2, side2, level = heard("clean", play_cutter.tidy_sound({"gate": True, "sens": 55, "cut": 24, "norm": True, "target": -16}))
    assert (mic2 - side2) - (mic - side) > 18, "the gate didn't turn the side talk down"
    assert mic2 - mic > 4 and abs(level + 16) < 3, (mic, mic2, level)
    assert heard("off", play_cutter.tidy_sound({}))[:2] == pytest.approx((mic, side), abs=.5)     # nothing switched on: nothing changes


def test_the_sample_on_the_website_matches():
    """sites/app/cutter/ui is a copy of ui/. After changing the editor, copy app.js, style.css and anton.ttf over."""
    ui = Path(play_cutter.__file__).parent / "ui"
    for name in ("app.js", "style.css", "anton.ttf"):
        assert (ui / name).read_bytes() == (ui.parent.parent / "sites/app/cutter/ui" / name).read_bytes(), name


def test_the_download_on_the_website_matches():
    """The zip on the site is built from this folder. After any change: python3 play-cutter/tests/make_download.py"""
    sys.path.insert(0, str(Path(__file__).parent))
    import make_download
    assert make_download.same(make_download.OUT.read_bytes(), make_download.build())
