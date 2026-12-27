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


def read_board(game):
    """The scoreboard story, or skip: reading a scoreboard needs the reader installed (see the top of this file)."""
    if game[4] is None:
        pytest.skip("the scoreboard reader (rapidocr-onnxruntime) isn't installed here")
    return detect.board_story(game[4].rows)


def own(plays, t):
    """The play that was cut for this real one."""
    return next((p for p in plays if p["start"] <= t["snap"] <= p["end"]), None)


@pytest.mark.parametrize("whistles", [True, False])
@pytest.mark.parametrize("scoreboard", [True, False])
def test_no_play_is_missed_or_cut_short(game, whistles, scoreboard):
    """Every real play is there, opens at least a second before the real snap and runs at least a second past the real end.
    With the whistles muted, with the scoreboard covered, with both: the buffer never depends on one cue."""
    truth, duration, still, pan, board, loud, blows = game
    story = read_board(game) if scoreboard else []
    plays = detect.find_plays(still, pan, loud, blows if whistles else blows * 0, story, duration)
    for t in truth:
        p = own(plays, t)
        assert p, f"play at {t['snap']}s was missed"
        assert p["start"] <= t["snap"] - detect.FLOOR, f"play at {t['snap']}s opens {t['snap'] - p['start']:.2f}s before the snap"
        assert p["end"] >= t["stop"] + detect.FLOOR, f"play at {t['snap']}s ends {p['end'] - t['stop']:.2f}s after the players stop"
        assert t["snap"] - p["start"] <= detect.LEAD + detect.SET + 1, f"play at {t['snap']}s opens {t['snap'] - p['start']:.2f}s early: that is dead time, not buffer"
        assert p["end"] - t["stop"] <= detect.TAIL + detect.REACH, f"play at {t['snap']}s runs {p['end'] - t['stop']:.2f}s long"
    assert len(plays) <= len(truth) * 1.5
    for p in plays:   # the rule holds for what it thinks it saw too, not only for what was really there
        assert p["start"] <= max(0, p["snap"] - detect.FLOOR) and p["end"] >= min(duration, p["stop"] + detect.FLOOR), p
    assert all(a["end"] <= b["start"] for a, b in zip(plays, plays[1:])), "two plays overlap"


@pytest.mark.parametrize("whistles", [True, False])
def test_the_ones_that_trip_a_cutter_up(game, whistles):
    truth, duration, still, pan, board, loud, blows = game
    maybe = []
    plays = detect.find_plays(still, pan, loud, blows if whistles else blows * 0, [], duration, maybe=maybe)
    case = lambda name: next(t for t in truth if t["case"] == name)

    swing = case("swing")           # the camera swings over to the line, then they snap it: the swing is not the snap, and the clip opens before it
    p = own(plays, swing)
    assert abs(p["snap"] - swing["snap"]) < 1 and p["start"] <= swing["open_by"], p

    for t in (t for t in truth if t["clip"] == 3):   # far away, camera still moving: we only see this snap when the camera takes off after it, over a second late
        p = own(plays, t)
        assert p["snap"] > t["snap"] + 1 and "Snap was hard to see, so it starts early" in p["why"], p
        assert t["snap"] - p["start"] >= detect.LEAD, p    # ...and the clip still has its full run-up

    far = case("far")               # a whistle from the next field, 3.5 s in: the play goes on to its own
    p = own(plays, far)
    assert p["end"] >= far["stop"] + detect.FLOOR, p
    if whistles:
        assert p["heard"] and abs(p["stop"] - far["stop"]) < .5 and abs(p["end"] - (p["stop"] + detect.TAIL)) < .01, p   # ends on its own whistle, plus the buffer

    close = case("close")           # snapped 6.6 s after the last play ended: two plays, each with its second, sharing the gap
    before = truth[truth.index(close) - 1]
    a, b = own(plays, before), own(plays, close)
    assert a is not b and a["end"] <= b["start"], (a, b)
    assert a["end"] >= before["stop"] + detect.FLOOR and b["start"] <= close["snap"] - detect.FLOOR, (a, b)

    assert len(maybe) <= 3, maybe   # "Missed play?" cards are for the odd one, not a second list to work through


def test_scoreboard_is_read(game):
    story = read_board(game)
    assert [detect.down_text(s["down"], s["dist"]) for s in story if s["down"]][:4] == ["1st & 10", "2nd & 6", "3rd & 2", "1st & 10"]
    assert (story[-1]["s1"], story[-1]["s2"]) == (6, 7)


def test_a_score_read_late_is_not_a_change():
    rows = [({"q": "Q1", "down": (1, 10), "s1": None if i < 40 else 0, "s2": 0},) for i in range(80)]
    assert len(detect.board_story(rows)) == 1


# ---- made-up film, where one thing at a time can be made hard. Quick to run: no video, just the movement the detector would have measured
def field(seconds, seed=1):
    """An empty field: a little shimmer in the picture, a steady crowd."""
    rng = np.random.default_rng(seed)
    n = seconds * HZ
    return {"len": seconds, "still": 1 + rng.random(n) * .4, "pan": np.zeros(n), "loud": np.full(n, -30.0) + rng.random(n), "whistle": np.zeros(n)}


def blow(f, t):
    f["whistle"][int(t * HZ):int(t * HZ) + 3] = 1


def play(f, snap, stop, chase=1.0, whistle=True):
    """Players go at `snap`, the camera follows `chase` seconds later, everything stops at `stop`."""
    a, c, b = int(snap * HZ), int((snap + chase) * HZ), int(stop * HZ)
    f["still"][a:b] = 4.5
    f["still"][c:b], f["pan"][c:b] = 11, 8
    f["still"][b:b + HZ] = 3      # players getting up
    if whistle:
        blow(f, stop)


def cut(f, **more):
    return detect.find_plays(f["still"], f["pan"], f["loud"], f["whistle"], [], f["len"], **more)


def test_a_long_play_stays_long():
    n = 120 * HZ
    still, pan, loud = np.full(n, .5), np.zeros(n), np.full(n, .1)
    still[30 * HZ:75 * HZ] = 9        # a 45-second return, no whistle
    pan[31 * HZ:75 * HZ] = 5
    plays = detect.find_plays(still, pan, loud, np.zeros(n), [], 120)
    assert any(p["start"] <= 30 - detect.FLOOR and p["end"] >= 75 + detect.FLOOR for p in plays), plays


def test_a_snap_seen_late_still_opens_before_it():
    f = field(120)
    play(f, 40, 49, chase=2.5)        # the players go at 40. The camera only takes off at 42.5, and that is the jump the detector sees
    p, = cut(f)
    assert p["snap"] > 41 and p["start"] <= 40 - detect.FLOOR and p["end"] >= 49 + detect.FLOOR, p

    f = field(120)                    # worse: the camera is drifting, so the snap at 40 can't be seen at all. A short lull, then the chase
    f["still"][35 * HZ:41 * HZ] = 5
    f["still"][41 * HZ:42 * HZ] = 2.5
    f["still"][42 * HZ:50 * HZ], f["pan"][42 * HZ:50 * HZ] = 11, 8
    blow(f, 50)
    p, = cut(f)
    assert p["start"] <= 40 - detect.FLOOR and "Snap was hard to see, so it starts early" in p["why"], p


def test_a_camera_swing_before_the_snap_is_not_the_snap():
    for swing in (34.0, 35.5):        # early enough that everyone is set again for two seconds / so late that they aren't
        f = field(120)
        f["pan"][int(swing * HZ):int((swing + 1.2) * HZ)] = 12
        f["still"][int(swing * HZ):int((swing + 1.2) * HZ)] = 8
        play(f, 38, 46, chase=1.5)
        p, = cut(f)
        assert abs(p["snap"] - 38) <= .5 and p["start"] <= swing and p["start"] >= 38 - detect.LEAD - detect.SET - detect.REACH, p


def test_a_whistle_from_the_next_field_does_not_end_the_play():
    f = field(120)
    play(f, 60, 70, whistle=False)
    blow(f, 63.5)                     # players are still running after this one: it isn't ours
    p, = cut(f)
    assert not p["heard"] and p["end"] >= 70 + detect.FLOOR, p
    blow(f, 70)                       # this one they stop for
    p, = cut(f)
    assert p["heard"] and p["stop"] == 70 and p["end"] == 70 + detect.TAIL, p


def test_two_plays_close_together_stay_two_plays():
    f = field(120)
    play(f, 80, 87)
    play(f, 91, 99)                   # four seconds after the whistle. Not room for 2 s after and 3 s before: each still gets its second
    a, b = cut(f)
    assert a["end"] == b["start"] and a["end"] >= 87 + detect.FLOOR and b["start"] <= 91 - detect.FLOOR, (a, b)


def test_at_least_a_second_each_side_whatever_is_asked():
    f = field(120)
    play(f, 40, 49)
    p, = cut(f, lead=0, tail=0)
    assert p["start"] <= 40 - detect.FLOOR and p["end"] >= 49 + detect.FLOOR, p
    p, = cut(f, lead=6, tail=5)       # and more when more is asked
    assert p["start"] <= 40 - 6 and p["end"] >= 49 + 5, p


def test_players_moving_with_no_snap_to_see_gets_a_missed_play_card():
    f = field(300)
    for t in (20, 60, 100, 240):
        play(f, t, t + 8)
    ramp = np.linspace(0, 1, 30 * HZ)     # the camera drifts for half a minute, so when they snap it at 190 nothing jumps: no snap to see, no whistle
    f["pan"][150 * HZ:180 * HZ], f["still"][150 * HZ:180 * HZ] = 3 * ramp, 1.2 + 3.8 * ramp
    f["pan"][180 * HZ:190 * HZ], f["still"][180 * HZ:190 * HZ] = 3, 5
    f["pan"][190 * HZ:198 * HZ], f["still"][190 * HZ:198 * HZ] = 5, 8
    maybe = []
    plays = cut(f, maybe=maybe)
    assert len(plays) == 4 and len(maybe) == 1 and abs(maybe[0]["t"] - 190) < 1.5 and abs(maybe[0]["end"] - 198) < 1.5, (plays, maybe)


# ---- what the scoreboard gives away about a play. Shown as a guess, never written in as the answer
def board(*states):
    return [{"t": float(t), "q": q, "down": down, "dist": dist, "s1": s1, "s2": 0} for t, q, down, dist, s1 in states]


def test_guesses_from_the_scoreboard():
    story = board((0, "Q1", 1, 10, 0), (30, "Q1", 2, 4, 0), (60, "Q1", 1, 10, 0), (90, "Q1", 4, 9, 0), (120, "Q1", 1, 10, 0), (150, "Q1", 2, 7, 0),
                  (185, "Q1", 2, 7, 6), (215, "Q1", 2, 7, 7), (245, "Q1", 1, 10, 7))
    snaps = [10, 40, 70, 100, 130, 160, 195, 225]
    plays = detect.describe([{"start": t - 3.0, "end": t + 8.0, "snap": float(t)} for t in snaps], story)
    assert [p["guess"] for p in plays] == [
        {"kind": "kickoff"},                    # the first play of the game
        {"result": "first"},                    # 2nd & 4, then 1st & 10
        {},                                     # 1st & 10, then 4th & 9: the board skipped a couple, nothing to say
        {"kind": "punt", "result": "turnover"},  # 4th & 9, then a fresh 1st & 10
        {},                                     # 1st & 10, then 2nd & 7: a run or a pass, and the scoreboard can't tell which
        {"result": "td"},                       # six went up
        {"kind": "pat", "result": "good"},      # the try after it, and one more point
        {"kind": "kickoff"}]                    # then they kick off
    assert plays[5]["pts"] == 6 and not any(p.get("kind") or p.get("result") for p in plays), "a guess is never written in as the answer"


def test_what_a_person_picked_beats_the_guess():
    story = board((0, "Q1", 1, 10, 0), (30, "Q1", 2, 4, 0), (60, "Q1", 1, 10, 0))
    plays = [{"start": 7.0, "end": 18.0, "snap": 10.0, "kind": "run", "result": "td"}, {"start": 37.0, "end": 48.0, "snap": 40.0}, {"start": 67.0, "end": 78.0, "snap": 70.0, "out": True}]
    detect.describe(plays, story)
    assert (plays[0]["kind"], plays[0]["result"]) == ("run", "td")
    assert plays[1]["guess"] == {"kind": "pat"}                          # the person said the first one was a touchdown, so the next is the try
    assert plays[2]["guess"] == {}                                       # taken out: no guess
    assert [p["guess"] for p in detect.describe([{"start": 7.0, "end": 18.0, "snap": 10.0}, {"start": 37.0, "end": 48.0, "snap": 40.0}], [])] == [{"kind": "kickoff"}, {}]   # no scoreboard: only the opening kickoff


def test_a_kick_is_not_guessed_when_the_scoreboard_says_otherwise():
    two = lambda story: [p["guess"] for p in detect.describe([{"start": 7.0, "end": 18.0, "snap": 10.0}, {"start": 37.0, "end": 48.0, "snap": 40.0}, {"start": 67.0, "end": 78.0, "snap": 70.0}], story)]
    # the film starts in the middle of a drive: the first play is no kickoff
    assert two(board((0, "Q1", 3, 4, 0), (30, "Q1", 4, 1, 0), (60, "Q1", 4, 1, 0)))[0] == {}
    # seven went up in one go, so the try is already counted: what comes next is the kickoff
    assert two(board((0, "Q1", 1, 10, 0), (30, "Q1", 1, 10, 7), (60, "Q1", 1, 10, 7))) == [{"kind": "kickoff", "result": "td"}, {"kind": "kickoff"}, {}]
    # six went up and the board still shows the old down: the try. Six went up and the board has moved on to a new 2nd down: an ordinary play
    assert two(board((0, "Q2", 2, 5, 0), (30, "Q2", 2, 5, 6), (60, "Q2", 2, 5, 6)))[:2] == [{"result": "td"}, {"kind": "pat"}]
    assert two(board((0, "Q2", 1, 10, 0), (30, "Q2", 2, 3, 6), (60, "Q2", 3, 3, 6)))[:2] == [{"result": "td"}, {}]


@pytest.mark.parametrize("link", ["https://youtu.be/lb3QPwp4FGA?is=abc", "https://www.youtube.com/watch?v=lb3QPwp4FGA&t=3", "https://www.youtube.com/watch?app=desktop&v=lb3QPwp4FGA",
                                  "https://youtube.com/live/lb3QPwp4FGA?feature=share", "youtube.com/embed/lb3QPwp4FGA"])
def test_youtube_links(link):
    assert media.youtube_id(link) == "lb3QPwp4FGA"


def test_other_links_are_refused():
    assert media.youtube_id("https://vimeo.com/12345") is None


def test_export_lists(tmp_path):
    g = {"id": "g", "title": "A vs B", "yt": None}
    plays = [{"start": 10.0, "end": 52.5, "q": "Q1", "down": "1st & 10", "gain": -3, "label": "=HYPERLINK(1)", "players": "7, #22"}, {"look": True, "start": 80.0, "end": 90.0},
             {"start": 100.0, "end": 110.0, "kind": "kickoff", "result": "td", "guess": {"kind": "pat"}}, {"start": 120.0, "end": 130.0, "guess": {"kind": "pat", "result": "good"}},
             {"start": 140.0, "end": 150.0, "kind": "pass", "result": "first", "label": "Slant to 12"}]
    play_cutter.write_playlist(g, plays, tmp_path)
    rows = list(csv.reader(open(tmp_path / "plays.csv", encoding="utf-8-sig")))
    assert rows[1] == ["1", "Q1", "", "1st & 10", "", "'=HYPERLINK(1)", "#7 #22", "-3", "", "42.5", "0:10"]   # a cell can't turn into a formula
    assert rows[2] == ["2", "", "", "", "", "", "", "", "", "10.0", "1:20"]
    assert rows[3][4:6] == ["Kickoff", "Touchdown"] and rows[5][4:6] == ["Pass", "First down · Slant to 12"]   # what somebody picked
    assert rows[4][4:6] == ["Extra point?", "Kick good?"]                                                      # a guess nobody confirmed keeps its question mark
    out = json.loads((tmp_path / "playlist.json").read_text(encoding="utf-8"))["plays"]
    assert [p["look"] for p in out] == [False, True, False, False, False]   # "needs a look" carries over to the Film page
    # the Film page knows a short list of kinds, and shows `label` as the play's name. A guess never gets into either
    assert [(p["kind"], p["type"], p["result"], p["label"]) for p in out[2:]] == [("kick", "kickoff", "td", "Kickoff · Touchdown"), ("", "", "", ""), ("pass", "pass", "first", "Slant to 12")]
    assert out[3]["guess"] == {"kind": "pat", "result": "good"}
    words = (tmp_path / "youtube-description.txt").read_text(encoding="utf-8")
    assert "0:42 Play 2" in words and "Play 3 · Kickoff · Touchdown" in words and "Extra point" not in words


def test_saved_plays_are_kept_sane():
    p, = play_cutter.tidy([{"id": "x" * 50, "start": -5, "end": 999, "evil": 1, "kind": "evil", "result": "td", "hand": "evil"}], 100)
    assert (p["start"], p["end"], len(p["id"]), "evil" in p, p["kind"], p["result"], p["hand"]) == (0, 100, 20, False, "", "td", [])


def test_a_saved_play_keeps_its_second_each_side():
    """Whatever the editor sends, a clip opens a second before its snap and runs a second past its end. Only an edge a person dragged there is left alone."""
    tight, dragged, edge, old = play_cutter.tidy([
        {"id": "a", "start": 19.8, "end": 30.2, "snap": 20.0, "stop": 30.0},
        {"id": "b", "start": 39.8, "end": 50.2, "snap": 40.0, "stop": 50.0, "hand": ["start", "end"]},
        {"id": "c", "start": 60.0, "end": 99.5, "snap": 60.4, "stop": 99.6},       # at the very end of the film there is no more film to give
        {"id": "d", "start": 70.0, "end": 80.0, "snap": "?"}], 100)                # a game saved before plays kept their end: nothing to go on, nothing changed
    assert (tight["start"], tight["end"]) == (19.0, 31.0)
    assert (dragged["start"], dragged["end"]) == (39.8, 50.2)
    assert (edge["start"], edge["end"]) == (59.4, 100)
    assert (old["start"], old["end"], "snap" in old) == (70.0, 80.0, False)


def test_a_clip_starts_where_it_was_marked_not_at_the_nearest_keyframe(tmp_path):
    """Black until 5.5 s, white after, and only one keyframe in the whole file (the kind of video where a quick cut lands seconds off).
    A play marked from 4.5 s must open on black and turn white a second in: not late, and not early either."""
    src = tmp_path / "flash.mp4"
    media.run(["-y", "-v", "error", "-f", "lavfi", "-i", "color=black:s=320x180:r=30:d=5.5", "-f", "lavfi", "-i", "color=white:s=320x180:r=30:d=4.5", "-filter_complex", "[0][1]concat=n=2",
               "-c:v", "libx264", "-preset", "ultrafast", "-g", "600", "-keyint_min", "600", "-sc_threshold", "0", "-pix_fmt", "yuv420p", str(src)])
    media.cut_all(src, media.probe(src), [{"start": 4.5, "end": 7.5}], tmp_path / "out", 180, False, lambda part: None)
    clip = tmp_path / "out" / "clips" / "play-001.mp4"
    raw = subprocess.run([media.ffmpeg(), "-v", "error", "-i", str(clip), "-vf", "scale=1:1,format=gray", "-f", "rawvideo", "-"], capture_output=True).stdout
    white = np.frombuffer(raw, np.uint8) > 128
    assert not white[0] and white[-1] and abs(len(white) / 30 - 3.0) < .1, len(white)
    assert abs(int(np.argmax(white)) / 30 - 1.0) <= 1 / 30, f"the picture turns white {np.argmax(white) / 30:.2f}s in; it was marked 1.00s before that"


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


def test_voice_over_settings_are_kept_sane(tmp_path):
    (tmp_path / "voice").mkdir()
    (tmp_path / "voice" / "0123abcd.m4a").write_bytes(b"x")
    takes = [{"id": "b", "file": "0123abcd.m4a", "at": 90, "off": -3, "len": 50}, {"id": "a", "file": "0123abcd.m4a", "at": 10, "off": 1, "len": 100, "evil": 1},
             {"id": "c", "file": "../../game.json", "at": 0, "off": 0, "len": 5}, {"id": "d", "file": "ffffffff.m4a", "at": 0, "off": 0, "len": 5}, "nonsense"]
    assert play_cutter.tidy_voice({"takes": takes, "vol": 9, "under": "explode"}, tmp_path, 100) == {     # only real files in this game's folder, inside the game, never overlapping
        "takes": [{"id": "a", "file": "0123abcd.m4a", "at": 10.0, "off": 1.0, "len": 80.0}, {"id": "b", "file": "0123abcd.m4a", "at": 90.0, "off": 0.0, "len": 10.0}], "vol": 1.0, "under": "duck"}
    assert play_cutter.tidy_voice("nonsense", tmp_path, 100) == play_cutter.tidy_voice(None, tmp_path, 100) == {"takes": [], "vol": 1.0, "under": "duck"}


def test_your_voice_reaches_the_clips(tmp_path):
    """An 8-second game with a steady hum (300 Hz). A voice take (a 1000 Hz note, recorded quietly) sits from 2s to 5s.
    The clip should carry the voice there and nowhere else, at a speaking level, with the game stepped back under it."""
    video = ["-f", "lavfi", "-i", "testsrc=s=320x180:r=30:d=8", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p"]
    src, quiet, take = tmp_path / "game.mp4", tmp_path / "quiet.mp4", tmp_path / "0123abcd.m4a"
    media.run(["-y", "-v", "error", *video[:4], "-f", "lavfi", "-i", "aevalsrc='0.05*sin(2*PI*300*t)':s=48000:d=8", *video[4:], "-c:a", "aac", "-b:a", "128k", "-shortest", str(src)])
    media.run(["-y", "-v", "error", *video, str(quiet)])     # a camera with no microphone
    media.run(["-y", "-v", "error", "-f", "lavfi", "-i", "aevalsrc='0.02*sin(2*PI*1000*t)':s=44100:d=4", str(tmp_path / "mic.wav")])
    assert abs(media.keep_voice(tmp_path / "mic.wav", take) - 4) < .2 and abs(media.loudness(take) + 16) < 2.5     # brought up to a speaking level
    media.run(["-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:d=3", str(tmp_path / "nothing.wav")])
    with pytest.raises(media.Problem):
        media.keep_voice(tmp_path / "nothing.wav", tmp_path / "ffffffff.m4a")     # a muted microphone says so instead of saving silence

    def heard(name, under, vol=1.0, source=src, plays=({"start": 0.0, "end": 8.0},), movie=False):
        voice = {"takes": [{"path": take, "at": 2.0, "off": .5, "len": 3.0}], "vol": vol, "under": under}
        media.cut_all(source, media.probe(source), list(plays), tmp_path / name, 180, movie, lambda part: None, None, None, None, voice)
        out = tmp_path / name / ("all-plays.mp4" if movie else "clips/play-001.mp4")
        raw = subprocess.run([media.ffmpeg(), "-v", "error", "-i", str(out), "-map", "0:a:0", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True).stdout
        x = np.frombuffer(raw, np.int16).astype(np.float64) / 32768

        def note(a, b, hz):     # how strong one note is between two times, in dB
            part = x[int(a * 8000):int(b * 8000)]
            return 20 * np.log10(2 * abs((part * np.exp(-2j * np.pi * hz * np.arange(len(part)) / 8000)).mean()) + 1e-9)
        return note(.5, 1.5, 300), note(3, 4, 300), note(3, 4, 1000), note(6, 7.5, 1000), len(x) / 8000     # the game before, the game under the voice, the voice, after it, how long

    before, under, voice, after, _ = heard("duck", "duck")
    assert -19 < voice < -13 and after < -50, (voice, after)                      # there, and only there
    assert under - before == pytest.approx(20 * np.log10(media.DUCK), abs=1.5)    # the game steps back under it
    before, under, voice2, _, _ = heard("keep", "keep", .5)
    assert under == pytest.approx(before, abs=.7) and voice - voice2 == pytest.approx(6, abs=1)     # left alone; and the voice slider halves the voice
    assert heard("mute", "mute")[1] < -55                                           # game off while you talk
    before, _, voice3, after, _ = heard("quiet", "duck", source=quiet)
    assert before < -55 and after < -55 and voice3 == pytest.approx(voice, abs=1.5)     # a silent video gets your voice as its sound
    two = ({"start": 0.0, "end": 4.0}, {"start": 5.0, "end": 8.0})                  # the second play has no voice on it
    assert heard("joined", "duck", source=quiet, plays=two, movie=True)[4] == pytest.approx(7, abs=.3)     # and the clips still join into one video with sound all the way


def test_a_voice_take_goes_in_and_comes_back(tmp_path, monkeypatch):
    """The editor's side of it, through the local server: send a take as the browser records it, get a playable file back, keep it with the game."""
    import urllib.error
    import urllib.request
    from http.server import ThreadingHTTPServer
    monkeypatch.setattr(play_cutter, "HOME", tmp_path)
    gid = "2026-01-01-test-abcd"
    (tmp_path / gid).mkdir()
    play_cutter.write_json(tmp_path / gid / "game.json", {"id": gid, "title": "Test", "made": 0, "status": "ready", "plays": [], "lead": 3.0, "tail": 2.0, "clear": [], "info": {"duration": 60.0, "acodec": "aac", "fps": 30.0}})
    media.run(["-y", "-v", "error", "-f", "lavfi", "-i", "aevalsrc='0.05*sin(2*PI*440*t)':s=48000:d=3", "-c:a", "libopus", str(tmp_path / "mic.webm")])
    server = ThreadingHTTPServer(("127.0.0.1", 0), play_cutter.Web)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}/games/{gid}"

    def call(method, path, body=None, key=True):
        req = urllib.request.Request(base + path, data=body, method=method, headers={"X-Play-Cutter": "1"} if key else {})
        try:
            with urllib.request.urlopen(req) as r:
                return r.status, r.read(), r.headers.get("Content-Type", "")
        except urllib.error.HTTPError as e:
            return e.code, e.read(), ""
    try:
        assert call("PUT", "/voice?ext=webm", (tmp_path / "mic.webm").read_bytes(), key=False)[0] >= 400     # only the editor's own page can send one
        assert call("PUT", "/voice?ext=exe", b"x")[0] >= 400
        status, body, _ = call("PUT", "/voice?ext=webm", (tmp_path / "mic.webm").read_bytes())
        take = json.loads(body)
        assert status == 200 and abs(take["len"] - 3) < .2 and (tmp_path / gid / "voice" / take["file"]).is_file(), take
        assert [f.name for f in (tmp_path / gid / "voice").iterdir()] == [take["file"]]                        # the raw recording isn't left behind
        status, sound, kind = call("GET", "/voice/" + take["file"])
        assert status == 200 and len(sound) > 5000 and kind.startswith("audio/")
        assert call("GET", "/voice/..%2Fgame.json")[0] == 404 and call("GET", "/voice/00000000.m4a")[0] == 404
        say = {"voice": {"takes": [{"id": "a", "file": take["file"], "at": 10, "off": 0, "len": take["len"]}, {"id": "b", "file": "00000000.m4a", "at": 20, "off": 0, "len": 2}], "vol": .7, "under": "mute"}}
        assert call("PUT", "", json.dumps(say).encode())[0] == 200
        kept = json.loads(call("GET", "")[1])["voice"]
        assert kept == {"takes": [{"id": "a", "file": take["file"], "at": 10.0, "off": 0.0, "len": take["len"]}], "vol": .7, "under": "mute"}     # the take with no sound file behind it is dropped
        (tmp_path / gid / "voice" / take["file"]).unlink()
        assert json.loads(call("GET", "")[1])["voice"]["takes"] == []                                           # delete the file from the folder and the editor stops offering it
    finally:
        server.shutdown()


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
