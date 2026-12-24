"""Builds a practice game out of the real sample clips, where we know exactly when every snap happens.
Some plays have no whistle and some have no scoreboard change, on purpose.   python make_test_game.py OUT.mp4"""
import json
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import media  # noqa: E402

CLIPS = HERE.parent.parent / "sites" / "team" / "assets" / "clips"
SNAP = {1: 5.0, 2: 3.7, 4: 4.0, 3: 1.7}   # seconds into each clip, checked by eye. 3 is the hard one: far away, no calm before it
# clip, dead seconds before it, whistle?, board BEFORE the play (q, down, s1, s2)
PLAYS = [(1, 20, 1, "1st", "1st & 10", 0, 0), (2, 24, 1, "1st", "2nd & 6", 0, 0), (4, 18, 0, "1st", "3rd & 2", 0, 0), (1, 30, 1, "1st", "1st & 10", 0, 0),
         (2, 22, 0, "1st", "1st & 10", 0, 0), (3, 20, 1, "1st", "2nd & 9", 0, 0), (4, 40, 0, "2nd", "3rd & 9", 6, 0), (1, 21, 0, "2nd", "4th & 1", 6, 0),
         (2, 26, 1, "2nd", "1st & 10", 6, 0), (4, 19, 1, "2nd", "2nd & 4", 6, 0), (1, 23, 0, "2nd", "3rd & 4", 6, 0), (3, 75, 0, "2nd", "1st & goal", 6, 0),
         (2, 25, 1, "2nd", "2nd & 3", 6, 7), (4, 20, 1, "2nd", "3rd & 3", 6, 7)]
LAG = 7  # the scoreboard operator is this many seconds late


def paint(q, down, s1, s2):
    font = "font=Arial" if sys.platform != "linux" else "font=DejaVu Sans"
    out = []
    for x, w, bg, fg, text in ((420, 18, "0x101010", "white", s1), (577, 18, "0x101010", "white", s2), (600, 30, "0x101010", "0xe0b020", q), (632, 86, "0xc8c8c8", "black", down)):
        out.append(f"drawbox=x={x}:y=491:w={w}:h=20:color={bg}:t=fill,drawtext={font}:text='{text}':x={x}+({w}-tw)/2:y=501-th/2:fontsize={13 if text != q else 11}:fontcolor={fg}")
    return ",".join(out)


def build(out):
    tmp = Path(tempfile.mkdtemp(prefix="testgame"))
    jobs, truth, at = [], [], 0.0
    enc = ["-r", "30", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-ac", "1", "-b:a", "96k"]

    def seg(clip, src_len, length, board, whistle_at=None, noise=.004):
        """One stretch of video, slowed to fit `length`, with the scoreboard repainted."""
        nonlocal at
        f = tmp / f"{len(jobs):03d}.mp4"
        k = length / src_len
        a = f"[0:a]atempo={max(.5, 1 / k):.4f},apad=whole_dur={length}[v0]" if k <= 2 else f"[0:a]atempo=.5,apad=whole_dur={length}[v0]"
        mix = f"anoisesrc=a={noise}:c=pink:d={length}[n];[v0][n]amix=2:normalize=0[a1]"
        if whistle_at is not None:   # pea whistle: a 3.3 kHz note with a fast flutter
            mix += f";aevalsrc='.16*sin(2*PI*3300*t+2.2*sin(2*PI*38*t))*between(t,{whistle_at},{whistle_at + .55})':d={length}:s=48000[w];[a1][w]amix=2:normalize=0[a2]"
        jobs.append((f, ["-y", "-v", "error", "-t", str(src_len), "-i", str(CLIPS / f"c{clip}.mp4"), "-filter_complex",
                         f"[0:v]setpts={k:.4f}*PTS,{paint(*board)}[v];{a};{mix}", "-map", "[v]", "-map", "[a2]" if whistle_at is not None else "[a1]", "-t", str(length), *enc, str(f)]))
        at += length

    prev = None
    for clip, dead, whistle, *board in PLAYS:
        if prev:
            seg(0, 13 * LAG / dead, LAG, prev)
        while dead - (LAG if prev else 0) > 26:
            seg(0, 13, 26, board)
            dead -= 26
        seg(0, 12, dead - (LAG if prev else 0), board)
        truth.append({"snap": round(at + SNAP[clip], 2), "stop": round(at + 12.4, 2), "whistle": bool(whistle), "clip": clip, "q": "Q" + board[0][0], "down": board[1]})
        seg(clip, 13, 13, board, 12.2 if whistle else None)
        prev = board
    seg(0, 13, 24, prev)
    with ThreadPoolExecutor(4) as pool:
        for r in pool.map(lambda j: media.run(j[1]), jobs):
            assert r.returncode == 0, r.stderr.decode()[-500:]
    (tmp / "l.txt").write_text("".join(f"file '{j[0]}'\n" for j in jobs))
    r = media.run(["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(tmp / "l.txt"), "-c", "copy", str(out)])
    assert r.returncode == 0, r.stderr.decode()[-500:]
    Path(str(out) + ".json").write_text(json.dumps(truth, indent=1))
    return truth


if __name__ == "__main__":
    build(sys.argv[1])
