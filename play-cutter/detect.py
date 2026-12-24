"""Find the plays in a football game.

Four clues, so one missing clue never loses a play:
  movement    everybody is still, then everybody moves  = the snap
  whistle     a steady, narrow, high note               = the end
  loudness    the crowd / announcer picks up after the snap
  scoreboard  "1st & 10" becoming "2nd & 6" means a play happened in between, whistle or not
"""
import re
import subprocess
import threading
from pathlib import Path

import numpy as np

import media

HZ = 6            # movement + sound are measured this many times a second
MW, MH = 160, 90  # tiny grey picture used to measure movement
STRIP_EVERY = 4   # seconds between filmstrip pictures


# ---------------------------------------------------------------- sound
def listen(src, duration, progress=None, cancel=None):
    """Loudness (dB) and whistle strength (0..1), HZ times a second."""
    n = int(duration * HZ) + 1
    loud, whistle = np.full(n, np.nan), np.zeros(n)
    rate, size, hop = 16000, 1024, 400   # 25 ms steps
    p = subprocess.Popen([media.ffmpeg(), "-hide_banner", "-nostdin", "-v", "error", "-i", str(src), "-map", "0:a:0", "-ac", "1", "-ar", str(rate),
                          "-f", "s16le", "-"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, **media.NOWIN)
    freq = np.fft.rfftfreq(size, 1 / rate)
    band = np.where((freq > 2300) & (freq < 4700))[0]
    low = (freq > 250) & (freq < 1900)
    win = np.hanning(size)
    keep, frame = np.zeros(0, np.float32), 0
    peaks, tone, level = [], [], []
    while True:
        if cancel and cancel.is_set():
            p.kill()
            raise media.Cancelled()
        raw = p.stdout.read(rate * 2 * 20)
        if not raw:
            break
        x = np.concatenate([keep, np.frombuffer(raw[:len(raw) // 2 * 2], np.int16).astype(np.float32) / 32768])
        k = (len(x) - size) // hop + 1
        if k < 1:
            keep = x
            continue
        S = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x, size)[::hop][:k] * win)) ** 2 + 1e-10
        B = S[:, band]
        c = np.cumsum(np.pad(B, ((0, 0), (1, 0))), 1)
        near = c[:, 17:] - c[:, :-17]                         # a pea whistle flutters, so its note is about 250 Hz wide
        top = near.argmax(1)
        near = near[np.arange(k), top]
        top += 8
        narrow = near / B.sum(1)                              # how much of the high band is that one note
        over = 10 * np.log10(near / S[:, low].sum(1))         # is it louder than the voices under it
        tone.append(np.clip((narrow - .4) / .3, 0, 1) * np.clip((over + 12) / 12, 0, 1))
        peaks.append(freq[band[top]])
        level.append(10 * np.log10(S.sum(1)))
        keep = x[k * hop:]
        frame += k
        if progress:
            progress(min(1, frame * hop / rate / duration))
    p.wait()
    if not level:
        return np.zeros(n), whistle
    tone, peaks, level = map(np.concatenate, (tone, peaks, level))
    step = hop / rate
    # a whistle holds its note: look for 0.2 s where the pitch barely moves (a voice slides around)
    w = 8
    if len(tone) > w:
        view = np.lib.stride_tricks.sliding_window_view
        held = np.median(view(tone, w), 1) * (np.percentile(view(peaks, w), 80, axis=1) - np.percentile(view(peaks, w), 20, axis=1) < 160)
        at = np.minimum((np.arange(len(held)) * step * HZ).astype(int), n - 1)
        np.maximum.at(whistle, at, held)
    at = np.minimum((np.arange(len(level)) * step * HZ).astype(int), n - 1)
    total, count = np.bincount(at, 10 ** (level / 10), n), np.bincount(at, minlength=n)
    loud = 10 * np.log10(np.where(count > 0, total / np.maximum(count, 1), 1e-10) + 1e-10)
    return np.maximum(loud, np.percentile(loud[count > 0], 5)), whistle


# ---------------------------------------------------------------- scoreboard
DOWN = re.compile(r"^([1-4])(?:st|nd|rd|th)(?:down|(?:&|and)(\d{1,2}|goal|g|inches|in)?)$", re.I)
CLOCK = re.compile(r"^\d{1,2}:\d{2}$")
PERIOD = re.compile(r"^(?:([1-4])(?:st|nd|rd|th)(?:qtr|q)?|q([1-4])|(ot))$", re.I)
_reader = None


def reader():
    """The text reader, or None when it isn't installed (everything else still works)."""
    global _reader
    if _reader is None:
        try:
            from rapidocr_onnxruntime import RapidOCR
            _reader = RapidOCR()
        except Exception:
            _reader = False
    return _reader or None


def clean(text):
    return re.sub(r"^[lI|i](?=st)", "1", re.sub(r"[\s.,]", "", text))   # "lst" is a common misread of "1st"


def parse_down(text):
    m = DOWN.match(clean(text))
    if not m:
        return None
    d = (m[2] or "").lower()
    dist = 10 if not d and m[1] == "1" else None if not d else 0 if d[0] == "g" else 1 if d[0] == "i" else int(d)
    return int(m[1]), dist


def down_text(down, dist):
    name = ["", "1st", "2nd", "3rd", "4th"][down]
    return f"{name} down" if dist is None else f"{name} & goal" if dist == 0 else f"{name} & {dist}"


def grab(src, t, w, h):
    raw = media.run(["-v", "error", "-ss", f"{t:.2f}", "-i", str(src), "-frames:v", "1", "-vf", f"scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"]).stdout
    return np.frombuffer(raw, np.uint8).reshape(h, w, 3) if len(raw) == w * h * 3 else None


def find_board(src, info, progress=None, cancel=None, looks=16):
    """Where on the picture the down, quarter, clock and scores are (as fractions of the frame)."""
    ocr = reader()
    if not ocr:
        return None
    w, h = 1280, int(1280 * info["h"] / info["w"]) // 2 * 2
    hits, names = {"down": [], "clock": [], "q": []}, []
    both = [(int(h * .74), h), (0, int(h * .2))]
    places = both
    order = [int(i * looks * .382 + i // 3) % looks for i in range(looks)]
    order = list(dict.fromkeys(order + list(range(looks))))   # jump around the game instead of going front to back
    for step, i in enumerate(order):
        if len(hits["down"]) >= 7 and len(hits["clock"]) >= 5:
            break
        if cancel and cancel.is_set():
            raise media.Cancelled()
        img = grab(src, info["duration"] * (i + .5) / looks, w, h)
        if progress:
            progress((step + 1) / looks)
        if img is None:
            continue
        found = []
        for y0, y1 in places:
            for box, text, _ in ocr(img[y0:y1])[0] or []:
                xs, ys = [b[0] for b in box], [b[1] + y0 for b in box]
                found.append((min(xs), min(ys), max(xs), max(ys), text))
        line = next((b for b in found if parse_down(b[4])), None) or next((b for b in found if CLOCK.match(clean(b[4]))), None)
        if not line:
            continue
        places = [p for p in both if p[0] <= line[1] < p[1]]      # found it: no need to check the other edge any more
        mid, tall = (line[1] + line[3]) / 2, line[3] - line[1]
        row = sorted(b for b in found if abs((b[1] + b[3]) / 2 - mid) < tall * .7)
        for b in row:
            t = clean(b[4])
            kind = "down" if parse_down(t) else "clock" if CLOCK.match(t) else "q" if PERIOD.match(t) else None
            if kind:
                hits[kind].append(b[:4])
        first = min((b[0] for b in row if parse_down(b[4]) or PERIOD.match(clean(b[4]))), default=w)
        if first < w:
            names.append([b for b in row if b[2] <= first + 2])
    boxes = {}
    for kind, seen in hits.items():
        if len(seen) >= max(2, looks // 6):
            a = np.array(seen, float)
            mid = np.median((a[:, 1] + a[:, 3]) / 2)
            a = a[np.abs((a[:, 1] + a[:, 3]) / 2 - mid) < 12]
            pad = 8
            boxes[kind] = [a[:, 0].min() - pad, np.median(a[:, 1]) - 3, a[:, 2].max() + pad, np.median(a[:, 3]) + 3]
    if "down" not in boxes and "clock" not in boxes:
        return None
    # team names: words that sit left of the quarter in most looks; each score is the number right after a name
    words = {}
    for row in names:
        for b in row:
            if re.search(r"[A-Za-z]{2}", b[4]) and not re.search(r"film|live", b[4], re.I):
                words.setdefault(round(b[0] / 30), []).append(b)
    teams = sorted((v for v in words.values() if len(v) >= max(2, looks // 5)), key=lambda v: np.median([b[0] for b in v]))[-2:]
    out = {"boxes": {k: [float(v[0] / w), float(v[1] / h), float(v[2] / w), float(v[3] / h)] for k, v in boxes.items()}, "teams": []}
    for v in teams:
        texts = [b[4].strip() for b in v]
        out["teams"].append(max(set(texts), key=texts.count))
    if len(teams) == 2:
        edge = [np.median([b[2] for b in teams[0]]), np.median([b[0] for b in teams[1]]), np.median([b[2] for b in teams[1]]),
                min((boxes[k][0] for k in ("q", "down", "clock") if k in boxes))]
        y0, y1 = np.median([b[1] for v in teams for b in v]) - 3, np.median([b[3] for v in teams for b in v]) + 3
        for name, a, b in (("s1", edge[0], edge[1]), ("s2", edge[2], edge[3])):
            if b - a > 12:
                b0 = b - min(b - a, (y1 - y0) * 2.0)     # the number sits against the right edge of its slot
                out["boxes"][name] = [float(b0 / w), float(y0 / h), float(b / w), float(y1 / h)]
    return out


def read_one(img):
    """Read a crop that holds one short piece of text."""
    ocr = reader()
    got = ocr(np.repeat(img[:, :, None], 3, 2), use_det=False, use_cls=False)[0]
    return (got[0][0], float(got[0][1])) if got else ("", 0.0)


class Board:
    """Reads the scoreboard once a second, but only re-reads a box when its pixels change."""

    def __init__(self, found, info):
        b = found["boxes"]
        x0, y0 = min(v[0] for v in b.values()), min(v[1] for v in b.values())
        x1, y1 = max(v[2] for v in b.values()), max(v[3] for v in b.values())
        W, H = info["w"], info["h"]
        self.crop = (int(max(0, x0) * W) // 2 * 2, int(max(0, y0) * H) // 2 * 2)
        cw, ch = int(min(1, x1) * W) // 2 * 2 - self.crop[0], int(min(1, y1) * H) // 2 * 2 - self.crop[1]
        self.scale = 48 / ch
        self.w, self.h = int(cw * self.scale) // 2 * 2, 48
        self.vf = f"crop={cw}:{ch}:{self.crop[0]}:{self.crop[1]},scale={self.w}:{self.h}:flags=bicubic,format=gray"
        self.box = {}
        for k, v in b.items():
            q = [(v[0] * W - self.crop[0]) * self.scale, (v[1] * H - self.crop[1]) * self.scale, (v[2] * W - self.crop[0]) * self.scale, (v[3] * H - self.crop[1]) * self.scale]
            self.box[k] = [max(0, int(q[0])), max(0, int(q[1])), min(self.w, int(q[2]) + 1), min(self.h, int(q[3]) + 1)]
        self.last, self.now, self.rows = {}, {}, []

    def cut(self, frame, k):
        x0, y0, x1, y1 = self.box[k]
        return frame[y0:y1, x0:x1]

    def see(self, frame):
        for k in self.box:
            if k == "clock":
                continue
            c = self.cut(frame, k).astype(np.int16)
            old = self.last.get(k)
            if old is not None and np.abs(c - old).mean() < 5:
                continue
            self.last[k] = c
            crop = c.astype(np.uint8)
            text, sure = read_one(np.hstack([crop] * 3) if k in ("s1", "s2") else crop)   # a lone digit reads better in a row of three
            t = clean(text)
            if k == "down":
                self.now[k] = parse_down(t) if sure > .6 else None
            elif k == "q":
                m = PERIOD.match(t)
                self.now[k] = (("OT" if m[3] else "Q" + (m[1] or m[2])) if m and sure > .6 else None)
            else:
                n = re.findall(r"\d+", re.sub("[Oo。]", "0", text))
                best = max(set(n), key=n.count) if n else ""
                self.now[k] = int(best) if len(best) in (1, 2) and n.count(best) >= 2 and sure > .5 else None
        clock = self.cut(frame, "clock").copy() if "clock" in self.box else None
        self.rows.append((dict(self.now), clock))

    def clock_at(self, t):
        i = int(t)
        if not 0 <= i < len(self.rows) or self.rows[i][1] is None:
            return None
        text = clean(read_one(self.rows[i][1])[0])
        return text if CLOCK.match(text) else None


def steady(values, hold=3):
    """Drop readings that don't last (a fade, a graphic flying past). Returns [(second, value)] each time it really changes."""
    out, i = [], 0
    while i < len(values):
        j = i
        while j < len(values) and values[j] == values[i]:
            j += 1
        if values[i] is not None and j - i >= hold and (not out or out[-1][1] != values[i]):
            out.append((i, values[i]))
        i = j
    return out


def board_story(rows):
    """Scoreboard states over time: [{t, q, down, dist, s1, s2}] — one entry per change."""
    track, seqs = {}, {k: steady([r[0].get(k) for r in rows]) for k in ("q", "down", "s1", "s2")}
    begins = min((seq[0][0] for seq in seqs.values() if seq), default=0)
    for k, seq in seqs.items():
        if k in ("s1", "s2"):   # a score only ever goes up, by 1-8
            good = []
            for t, v in seq:
                if not good or 0 < v - good[-1][1] <= 8:
                    good.append((t, v))
            seq = [(begins, good[0][1])] + good[1:] if good else []   # a score we could only read later on isn't a change
        for t, v in seq:
            track.setdefault(t, {})[k] = v
    out, now = [], {"q": None, "down": None, "s1": None, "s2": None}
    for t in sorted(track):
        now = {**now, **track[t]}
        d = now["down"] or (None, None)
        state = {"t": float(t), "q": now["q"], "down": d[0], "dist": d[1], "s1": now["s1"], "s2": now["s2"]}
        # the operator often changes the down, then the distance a moment later: that is one change
        if out and t - out[-1]["t"] <= 8 and (len(out) == 1 or advanced(out[-2], out[-1])) and state["q"] == out[-1]["q"]:
            state["t"] = out[-1]["t"]
            out[-1] = state
        else:
            out.append(state)
    return out


def advanced(a, b):
    """Did a play have to happen for the board to go from a to b?"""
    return (a["down"], a["dist"]) != (b["down"], b["dist"]) and a["down"] is not None or \
        any(a[k] is not None and b[k] is not None and b[k] > a[k] for k in ("s1", "s2"))


# ---------------------------------------------------------------- movement
def watch(src, info, found, folder, progress=None, cancel=None):
    """One pass over the video: movement, filmstrip pictures, scoreboard. Returns (still, pan, board)."""
    folder = Path(folder)
    for old in folder.glob("strip-*.jpg"):
        old.unlink()
    board = Board(found, info) if found else None
    n = int(info["duration"] * HZ) + 1
    height = MH + (0 if not board else 0)
    chain = f"[0:v:0]fps={HZ},split={3 if board else 2}[a][b]{'[c]' if board else ''};" \
            f"[a]scale={MW}:{height}:flags=area,format=gray[m];" \
            f"[b]fps=1/{STRIP_EVERY}:round=down,scale=160:90,tile=10x10[s]"
    outs = ["-map", "[m]", "-f", "rawvideo", "pipe:1", "-map", "[s]", "-q:v", "6", str(folder / "strip-%03d.jpg")]
    strip = folder / "board.mkv"
    if board:
        chain += f";[c]fps=1:round=down,{board.vf}[o]"
        outs += ["-map", "[o]", "-c:v", "ffv1", str(strip)]
    top_board = bool(found) and next(iter(found["boxes"].values()))[1] < .4
    rows = slice(int(MH * .16), MH) if top_board else slice(0, int(MH * .82))   # keep the ticker + scoreboard out of it
    size = MW * MH
    last_error = ""
    for speed in (["-hwaccel", "auto"], []):
        cmd = [media.ffmpeg(), "-hide_banner", "-nostdin", "-y", "-v", "error", *speed, "-skip_frame", "noref", "-i", str(src), "-filter_complex", chain, *outs]
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **media.NOWIN)
        err = []
        t = threading.Thread(target=lambda p=p, err=err: err.append(p.stderr.read()), daemon=True)
        t.start()
        still, pan, prev = [], [], None
        while True:
            if cancel and cancel.is_set():
                p.kill()
                p.wait()
                raise media.Cancelled()
            raw = p.stdout.read(size * 128)
            v = np.frombuffer(raw[:len(raw) // size * size], np.uint8).reshape(-1, MH, MW)[:, rows].astype(np.float32)
            if not len(v):
                break
            a, b = moved(np.concatenate([prev, v]) if prev is not None else np.concatenate([v[:1], v]))
            still.append(a)
            pan.append(b)
            prev = v[-1:]
            if progress:
                progress(min(1, sum(map(len, still)) / n))
        p.wait()
        t.join(5)
        if still and p.returncode == 0:
            break
        last_error = (err[0] if err else b"").decode("utf-8", "replace").strip()[-300:]
    else:
        raise media.Problem("Couldn't read the video all the way through. " + last_error)
    if board:
        fit = board.w * board.h
        p = subprocess.Popen([media.ffmpeg(), "-hide_banner", "-nostdin", "-v", "error", "-i", str(strip), "-f", "rawvideo", "-pix_fmt", "gray", "-"],
                             stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, **media.NOWIN)
        while len(raw := p.stdout.read(fit)) == fit:
            if cancel and cancel.is_set():
                p.kill()
                raise media.Cancelled()
            board.see(np.frombuffer(raw, np.uint8).reshape(board.h, board.w))
        p.wait()
        strip.unlink(missing_ok=True)
    fix = lambda parts: np.pad(np.concatenate(parts)[:n], (0, max(0, n - sum(map(len, parts)))), mode="edge")
    return fix(still), fix(pan), board


def moved(v):
    """For each pair of frames: how far the camera moved, and how much the players moved once that's taken out."""
    h, w = v.shape[1:]
    win = np.outer(np.hanning(h), np.hanning(w)).astype(np.float32)
    F = np.fft.rfft2((v - v.mean((1, 2), keepdims=True)) * win)
    R = F[:-1] * np.conj(F[1:])
    R /= np.abs(R) + 1e-6
    peak = np.fft.irfft2(R, s=(h, w)).reshape(len(v) - 1, -1).argmax(1)
    dy, dx = peak // w, peak % w
    dy, dx = np.where(dy > h // 2, dy - h, dy), np.where(dx > w // 2, dx - w, dx)
    left = np.empty(len(peak))
    for i, (y, x) in enumerate(zip(dy, dx)):
        left[i] = np.abs(v[i] - np.roll(v[i + 1], (y, x), (0, 1)))[8:-8, 8:-8].mean()
    return left, np.hypot(dx, dy)


# ---------------------------------------------------------------- putting the clues together
def smooth(x, seconds):
    k = max(1, int(round(seconds * HZ)))
    c = np.cumsum(np.concatenate([[0], np.pad(x, (k // 2, k - 1 - k // 2), mode="edge")]))
    return (c[k:] - c[:-k]) / k


def despike(x):
    """One odd frame (a camera flash, a graphic, a cut) is not movement."""
    p = np.pad(x, 1, mode="edge")
    return np.median([p[:-2], p[1:-1], p[2:]], axis=0)


def ahead(x, seconds):
    """Mean of x over the next `seconds`, at every moment."""
    k = int(seconds * HZ)
    c = np.cumsum(np.concatenate([[0], np.pad(x, (0, k), mode="edge")]))
    return ((c[k:] - c[:-k]) / k)[:len(x)]


def behind(x, seconds):
    return ahead(x[::-1], seconds)[::-1]


def whistle_times(w):
    out = []
    for i in np.where(w > .25)[0]:
        if out and i - out[-1][1] <= 1.5 * HZ:
            out[-1][1] = i
            out[-1][2] = max(out[-1][2], w[i])
        else:
            out.append([i, i, w[i]])
    return [(a / HZ, float(s)) for a, _, s in out]


def snap_strength(still, pan, loud):
    """How much each moment looks like a snap: calm just before, busy just after."""
    move = despike(still) + 1.2 * np.minimum(despike(pan), 12)
    unit = np.percentile(move, 65) * .25 + .5
    before, after = behind(move, 1.5), ahead(move, 2.5)
    s = np.log((after + unit) / (np.roll(before, 1) + unit))
    if np.ptp(loud) > 3:
        s = s + .012 * np.clip(ahead(loud, 3) - behind(loud, 2), -4, 14)
    s[:HZ] = 0
    return s, move


def find_plays(still, pan, loud, whistle, story, duration, lead=3.0, tail=2.0):
    """Returns [{snap, stop, start, end, sure, why[]}] in order."""
    strength, move = snap_strength(still, pan, loud)
    calm = smooth(move, 1.5)
    blows = whistle_times(whistle)
    n = len(strength)
    changes = [(a["t"], b["t"], a, b) for a, b in zip(story, story[1:]) if advanced(a, b)]

    def back_to_snap(i):
        """The biggest jump in movement is often the camera chasing the ball. Step back to the last calm moment before it."""
        i0 = max(0, i - 5 * HZ)
        quick = smooth(move, .7)
        base = quick[i0:i + 1].min()
        limit = base + .22 * (move[i:i + 2 * HZ + 1].mean() - base)
        still_until = np.where(quick[i0:i + 1] <= limit)[0]
        return i0 + int(still_until[-1]) if len(still_until) else i

    def ending(snap, limit):
        """Where the action dies down. There is no maximum length: a 40-second return stays 40 seconds."""
        i0, i1 = int((snap + 3.5) * HZ), min(n, int(limit * HZ))
        for t, s in blows:
            if snap + 2.5 <= t < limit:
                j = int(t * HZ)
                # whistles also come from the next field over: only believe one if the players slow down after it
                if j + HZ >= n or move[j + HZ // 2:j + 4 * HZ].mean() < move[max(0, j - 2 * HZ):j + 1].mean() * .9:
                    return float(t), True
        top = quiet = parked = 0
        for j in range(int((snap + .5) * HZ), i1):
            top = max(top * .998, calm[j])
            quiet = quiet + 1 if calm[j] < top * .5 else 0          # players stopped
            parked = parked + 1 if chase[j] < 1 else 0              # camera stopped following the ball
            if j >= i0 and (quiet >= 1.5 * HZ or (parked >= 3 * HZ and j >= i0 + 3 * HZ)):
                return j / HZ, False
        return limit, False

    chase = smooth(pan, 1)
    peaks = [i for i in range(1, n - 1) if strength[i] >= .12 and strength[i] == strength[max(0, i - HZ):i + HZ + 1].max()]
    picked = []

    def add(i, reason=None):
        t = back_to_snap(i) / HZ
        if any(-9 < t - p["snap"] < 9 for p in picked):   # two snaps can't be this close
            return
        picked.append({"snap": t, "s": float(strength[i]), "extra": reason})
        picked.sort(key=lambda p: p["snap"])
        finish()

    def finish():
        for k, p in enumerate(picked):
            limit = picked[k + 1]["snap"] - 2 if k + 1 < len(picked) else duration
            p["stop"], p["heard"] = ending(p["snap"], limit)

    # 1. clear snaps, strongest first
    for i in sorted((i for i in peaks if strength[i] >= .5), key=lambda i: -strength[i]):
        add(i)
    # 2. a whistle nobody claimed: is there a softer snap in the 20 s before it?
    for t, s in blows:
        if s >= .4 and not any(p["snap"] - 1 < t < p["stop"] + 25 for p in picked):
            near = [i for i in peaks if t - 20 <= i / HZ <= t - 2.5 and strength[i] >= .3]
            if near:
                add(max(near, key=lambda i: strength[i]), "Heard a whistle, but the snap was hard to see")
    # 3. the scoreboard moved and no play is there to explain it
    for t0, t1, a, b in changes:
        if not any(p["snap"] < t1 and p["stop"] > t0 - 5 for p in picked):
            near = [i for i in peaks if t0 - 5 <= i / HZ <= t1 - 2]
            if near:
                add(max(near, key=lambda i: strength[i]), "The scoreboard moved, so a play happened around here")

    # each scoreboard change belongs to the last play that finished before it
    explained = set()
    for t0, t1, a, b in changes:
        before = [k for k, p in enumerate(picked) if p["stop"] - 3 <= t1 <= p["stop"] + 90] or [k for k, p in enumerate(picked) if p["snap"] + 2 < t1 < p["stop"]]
        if before:
            explained.add(before[-1])
    out = []
    for k, p in enumerate(picked):
        why, score = [], min(.65, p["s"] * .62)
        if p["s"] >= .5:
            why.append("Saw the snap")
        if p["heard"]:
            why.append("Heard the whistle")
            score += .22
        if k in explained:
            why.append("Scoreboard moved after it")
            score += .28
        elif changes:
            score -= .15
        if p["extra"]:
            why.insert(0, p["extra"])
            score = min(score, .5)
        out.append({"snap": round(p["snap"], 2), "stop": round(p["stop"], 2), "heard": p["heard"],
                    "start": round(max(0, p["snap"] - lead), 2), "end": round(min(duration, p["stop"] + tail), 2),
                    "sure": bool(score >= .5), "why": why})
    return out


def state_at(story, t):
    now = None
    for s in story:
        if s["t"] <= t:
            now = s
    return now


def describe(plays, story, board=None):
    """Fill in quarter, down, clock and yards from the scoreboard. Leaves alone anything a person typed."""
    live = sorted((p for p in plays if not p.get("out")), key=lambda p: p["start"])
    for i, p in enumerate(live):
        hand = p.get("hand", [])
        snap = p.get("snap") or p["start"] + 3
        s = state_at(story, snap + .5)
        auto = {"q": "", "down": "", "gain": None, "pts": None}
        if s:
            auto["q"] = s["q"] or ""
            auto["down"] = down_text(s["down"], s["dist"]) if s["down"] else ""
            limit = (live[i + 1].get("snap") or live[i + 1]["start"] + 3) if i + 1 < len(live) else p["end"] + 60
            e = state_at(story, limit + .4)
            if e and e is not s:
                if e["q"] == s["q"] and s["down"] and e["down"] == s["down"] + 1 and s["dist"] and e["dist"]:
                    auto["gain"] = s["dist"] - e["dist"]
                for k in ("s1", "s2"):
                    if s[k] is not None and e[k] is not None and e[k] > s[k]:
                        auto["pts"] = e[k] - s[k]
        for k, v in auto.items():
            if k not in hand:
                p[k] = v
        if board and "clock" not in hand and not p.get("clock"):
            p["clock"] = board.clock_at(snap) or ""
    return plays


def analyze(src, info, folder, progress, cancel=None):
    """The whole thing. progress(part 0..1, words)."""
    sound = {}

    def hear():
        try:
            sound["got"] = listen(src, info["duration"], None, cancel)
        except BaseException as err:
            sound["err"] = err

    ears = threading.Thread(target=hear, daemon=True)
    n = int(info["duration"] * HZ) + 1
    if info["acodec"]:
        ears.start()
    progress(0, "Looking for the scoreboard")
    found = find_board(src, info, lambda f: progress(f * .08, "Looking for the scoreboard"), cancel)
    still, pan, board = watch(src, info, found, folder, lambda f: progress(.08 + f * .82, "Watching the game for snaps"), cancel)
    if info["acodec"]:
        progress(.9, "Listening for whistles")
        ears.join()
        if "err" in sound:
            raise sound["err"]
    loud, whistle = sound.get("got", (np.zeros(n), np.zeros(n)))
    progress(.95, "Lining up the plays")
    story = board_story(board.rows) if board else []
    plays = describe(find_plays(still, pan, loud, whistle, story, info["duration"]), story, board)
    move = snap_strength(still, pan, loud)[1]
    k = HZ // 2   # two readings a second is plenty to draw
    m = move[:len(move) // k * k].reshape(-1, k).max(1)
    m = np.clip(m / (np.percentile(m, 97) + 1e-6), 0, 1)
    return {"plays": plays, "whistles": [[round(t, 2), round(s, 2)] for t, s in whistle_times(whistle)], "board": story,
            "teams": found["teams"] if found else [], "sawBoard": bool(found), "move": [int(x * 99) for x in m], "moveHz": 2, "stripEvery": STRIP_EVERY}
