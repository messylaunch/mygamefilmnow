"""Puts one tutorial video together: the recorded page, a camera that glides to whatever is being tapped, the words, the
"Step 1" wipes, the opening plan, the ending, the voice meter, and the sound. make.js writes the plan and calls this.

  python3 compose.py plan.json

Needs:  pip install numpy opencv-python-headless soundfile, and ffmpeg.
"""
import json
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
import soundfile as sf

FPS, SR, INK, GOLD, LINE = 30, 48000, (12, 10, 10), (0, 210, 255), (44, 38, 36)
cv2.setNumThreads(1)
P = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
W, H, U, BAR = P["w"], P["h"], P["ui"], P["bar"]
clamp = lambda x, a=0.0, b=1.0: max(a, min(b, x))
out3 = lambda x: 1 - (1 - clamp(x)) ** 3
in3 = lambda x: clamp(x) ** 3


def pop(x):
    """0 to 1 with a little bounce past the end"""
    x = clamp(x) - 1
    return 1 + 2.4 * x ** 3 + 1.4 * x ** 2


# ------------------------------------------------------------------ pictures of words
class Layer:
    def __init__(self, d):
        im = cv2.imread(d["file"], cv2.IMREAD_UNCHANGED).astype(np.float32)
        a = im[:, :, 3:] / 255 if im.shape[2] == 4 else np.ones(im.shape[:2] + (1,), np.float32)      # a picture with nothing see-through in it comes without the fourth channel
        self.rgb, self.a, self.x, self.y = im[:, :, :3] * a, a, d["x"], d["y"]
        self.h, self.w = im.shape[:2]

    def draw(self, f, dx=0, dy=0, alpha=1.0, scale=1.0):
        if alpha <= .01 or scale <= .02:
            return
        rgb, a, x, y = self.rgb, self.a, self.x + dx, self.y + dy
        if abs(scale - 1) > .004:
            w, h = max(1, round(self.w * scale)), max(1, round(self.h * scale))
            rgb, a = cv2.resize(rgb, (w, h)), cv2.resize(a, (w, h))[:, :, None]
            x, y = x + (self.w - w) / 2, y + (self.h - h) / 2
        x, y = int(round(x)), int(round(y))
        x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + rgb.shape[1]), min(H, y + rgb.shape[0])
        if x1 <= x0 or y1 <= y0:
            return
        r, m = rgb[y0 - y:y1 - y, x0 - x:x1 - x], a[y0 - y:y1 - y, x0 - x:x1 - x]
        s = f[y0:y1, x0:x1]
        s[:] = np.clip(s * (1 - m * alpha) + r * alpha, 0, 255).astype(np.uint8)


L = {k: Layer(v) for k, v in P["layers"].items()}

# ------------------------------------------------------------------ sound: the voice, soft taps and whooshes
N = int(P["total"] * SR) + SR
voice, fx = np.zeros(N, np.float32), np.zeros(N, np.float32)
for s in P["says"]:
    x, r = sf.read(s["file"], dtype="float32")
    if r != SR:
        x = np.interp(np.arange(int(len(x) * SR / r)) * r / SR, np.arange(len(x)), x).astype(np.float32)
    a = int(s["at"] * SR)
    voice[a:a + len(x)] += x[:max(0, N - a)]
rng = np.random.default_rng(7)


def add(sig, t, g):
    a = int(max(0, t) * SR)
    fx[a:a + len(sig)] += sig[:max(0, N - a)] * g


def tap():
    t = np.arange(int(.09 * SR)) / SR
    return (np.sin(2 * np.pi * 190 * t) * np.exp(-t * 60) + .35 * np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 160)).astype(np.float32)


def whoosh(d=.5):
    n = int(d * SR)
    t, x, y, z = np.arange(n) / n, rng.standard_normal(n), 0.0, np.zeros(n)
    k = .02 + .16 * np.sin(np.pi * t) ** 2
    for i in range(n):
        y += k[i] * (x[i] - y)
        z[i] = y
    return (z * np.sin(np.pi * t) ** 1.5).astype(np.float32)


def tick(f):
    t = np.arange(int(.14 * SR)) / SR
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 34)).astype(np.float32)


W1 = whoosh()
for t in P["taps"]:
    add(tap(), t, .16)
for c in P["wipes"]:
    add(W1, c["at"] - .04, .30)
for k, t in enumerate(P["pops"]):
    add(tick(520 + 90 * k), t, .05)
for k, t in enumerate(P["checks"]):
    add(tick(700 + 110 * k), t, .05)
tmp = Path(P["tmp"])
sf.write(tmp / "voice.wav", voice, SR)
sf.write(tmp / "fx.wav", fx, SR)
hop = SR // FPS
env = np.sqrt(np.convolve(voice ** 2, np.ones(hop) / hop, "same"))[::hop]
env = env / (np.percentile(env[env > .01], 90) if (env > .01).any() else 1)

# ------------------------------------------------------------------ the camera
vw, vh = P["view"]["w"], P["view"]["h"]
cam, vel = np.array([.5, .5, 1.0]), np.zeros(3)
aims = P["camera"]


def goal(t):
    """where the camera wants to be: on the thing being shown, or back out to the whole page"""
    g = None
    for i, e in enumerate(aims):
        if e["at"] > t:
            break
        if e.get("box"):
            g = e
        elif i + 1 < len(aims) and aims[i + 1].get("box") and aims[i + 1]["at"] - e["at"] < 1.3 and aims[i + 1].get("same") == e.get("same"):
            pass            # the next thing is right behind: glide straight to it
        else:
            g = None
    if not g:
        return .5, .5, 1.0
    x, y, w, h = g["box"]
    z = clamp(min(P["fill"] / max(w, .01), .62 / max(h, .01)), 1.05, P["zoom"])
    return x + w / 2, y + h / 2, z


frames, cur, img = P["frames"], -1, None


def page(t):
    """the page as it looked t seconds into the recording, through the camera"""
    global cur, img, cam, vel
    i = cur
    while i + 1 < len(frames) and frames[i + 1][0] <= t:
        i += 1
    i = max(i, 0)
    if i != cur:
        cur, img = i, cv2.imread(frames[i][1])
    gx, gy, gz = goal(t)
    for _ in range(2):      # a soft spring, two small steps a frame
        k, dt = 5.2, 1 / FPS / 2
        acc = k * k * (np.array([gx, gy, gz]) - cam) - 2 * k * vel
        vel += acc * dt
        cam += vel * dt
    z, h, w = max(1.0, cam[2]), img.shape[0], img.shape[1]
    half = .5 / z
    cx, cy = clamp(cam[0], half, 1 - half), clamp(cam[1], half, 1 - half)
    s = U["w"] / w * z
    M = np.float32([[s, 0, U["w"] / 2 - cx * w * s], [0, s, U["h"] / 2 - cy * h * s]])
    return cv2.warpAffine(img, M, (U["w"], U["h"]), flags=cv2.INTER_AREA if s < .7 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def meter(f, x, y, h, w, t):
    """five bars that move with the voice"""
    for b in range(5):
        k = int(t * FPS) - abs(b - 2)
        v = clamp(float(env[k]) if 0 <= k < len(env) else 0) * (1, .8, .62)[abs(b - 2)]
        v = max(.14, v * (.8 + .2 * np.sin(t * 17 + b * 1.7)))
        bh, bx = int(h * v / 2), int(x + b * w * 1.8)
        cv2.rectangle(f, (bx, y - bh), (bx + w, y + bh), GOLD, -1)


# ------------------------------------------------------------------ the whole picture, frame by frame
beats, wipes, T0, T1, TOT = P["beats"], P["wipes"], P["intro"], P["pageEnd"], P["total"]
nst = len(wipes)


def band(f, t):
    L["band"].draw(f)
    i = max(0, max([k for k, b in enumerate(beats) if b["at"] <= t], default=0))
    b, dt = beats[i], t - beats[i]["at"]
    new = i == 0 or beats[i - 1]["step"] != b["step"]
    L[f"n{b['step']}"].draw(f, scale=pop((dt - .75) / .35) if new and dt < 1.2 and nst else 1)
    d0 = .72 if new and nst else .02      # a new step's words come in as the wipe leaves
    L[f"h{i}"].draw(f, dx=-46 * (1 - out3((dt - d0) / .4)), alpha=out3((dt - d0) / .3))
    if f"s{i}" in L:
        L[f"s{i}"].draw(f, dx=-26 * (1 - out3((dt - d0 - .12) / .4)), alpha=out3((dt - d0 - .12) / .35))
    q = P["meter"]
    meter(f, q["x"], q["y"], q["h"], q["w"], t)
    # the yard line that fills, one piece for each step
    y, n, gap = H - BAR, max(1, nst), 6
    for k in range(n):
        a, z = (wipes[k]["at"], wipes[k + 1]["at"] if k + 1 < nst else T1) if nst else (T0, T1)
        x0, x1 = int(k * W / n) + (gap // 2 if k else 0), int((k + 1) * W / n) - (gap // 2 if k + 1 < n else 0)
        cv2.rectangle(f, (x0, y), (x1, H), LINE, -1)
        g = clamp((t - a) / max(.1, z - a))
        if g > 0:
            cv2.rectangle(f, (x0, y), (int(x0 + (x1 - x0) * g), H), GOLD, -1)


def intro(f, t):
    L["bg"].draw(f)
    L["logo"].draw(f, dy=-30 * (1 - out3(t / .5)), alpha=out3(t / .4))
    L["title"].draw(f, dx=-90 * (1 - out3((t - .12) / .55)), alpha=out3((t - .12) / .4))
    if "sub" in L:
        L["sub"].draw(f, dx=-50 * (1 - out3((t - .35) / .5)), alpha=out3((t - .35) / .4))
    for k, a in enumerate(P["pops"]):
        d = t - a
        L[f"p{k}"].draw(f, dx=60 * (1 - out3(d / .4)), alpha=out3(d / .25), scale=.82 + .18 * pop(d / .4) if d < .4 else 1)
    q = P["cardMeter"]
    meter(f, q["x"], q["y"], q["h"], q["w"], t)


def outro(f, t):
    d = t - T1
    L["bg"].draw(f)
    L["logo"].draw(f)
    L["etitle"].draw(f, dx=-90 * (1 - out3((d - .1) / .55)), alpha=out3((d - .1) / .4))
    for k, a in enumerate(P["checks"]):
        e = t - a
        L[f"c{k}"].draw(f, alpha=.25 + .75 * out3(e / .2))
        if e > 0:
            L[f"t{k}"].draw(f, scale=pop(e / .35))
    if "next" in L:
        e = t - P["nextAt"]
        L["next"].draw(f, dy=70 * (1 - out3(e / .5)), alpha=out3(e / .35), scale=1 + .012 * np.sin(max(0, e - .5) * 4.2) if e > .5 else 1)
    q = P["cardMeter"]
    meter(f, q["x"], q["y"], q["h"], q["w"], t)


def wipe(f, t):
    """the big STEP card: slides across, stops for a moment, slides off"""
    for k, c in enumerate(wipes):
        d = t - c["at"]
        if not 0 <= d < 1.12:
            continue
        lay = L[f"w{k}"]
        x = -lay.w * (1 - out3(d / .3)) if d < .3 else (lay.w * in3((d - .82) / .3) if d > .82 else 0)
        lay.draw(f, dx=x + (d - .3) * 26 if .3 <= d <= .82 else x + (13.5 if d > .82 else 0))


enc = subprocess.Popen(["ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "pipe:0",
                        "-an", "-c:v", "libx264", "-threads", "2", "-preset", "medium", "-crf", "26", "-maxrate", "950k", "-bufsize", "3800k", "-g", "150", "-pix_fmt", "yuv420p", str(tmp / "v.mp4")], stdin=subprocess.PIPE)
poster = P["poster"]
for n in range(int(TOT * FPS)):
    t = n / FPS
    f = np.empty((H, W, 3), np.uint8)
    f[:] = INK
    if t >= T0 and t < T1 + .4:
        f[U["y"]:U["y"] + U["h"], U["x"]:U["x"] + U["w"]] = page(t - T0)
        band(f, t)
    if t < T0:
        intro(f, t)
    elif t >= T1:
        g = f.copy()
        outro(g, t)
        a = out3((t - T1) / .35)
        f = g if a >= 1 else cv2.addWeighted(g, a, f, 1 - a, 0)
    wipe(f, t)
    if n == int(poster * FPS):
        cv2.imwrite(P["jpg"], f, [cv2.IMWRITE_JPEG_QUALITY, 84])
    enc.stdin.write(f.tobytes())
enc.stdin.close()
if enc.wait():
    sys.exit("ffmpeg couldn't write the picture")

g = ("[1:a]highpass=f=65,equalizer=f=135:t=q:w=1:g=3,equalizer=f=320:t=q:w=1:g=-1.5,equalizer=f=3600:t=q:w=1:g=2,acompressor=threshold=-20dB:ratio=2.6:attack=8:release=140,loudnorm=I=-16:TP=-2:LRA=9,aresample=48000,asplit[vo][key];"
     f"[3:a]aresample=48000,volume=0.13,afade=t=in:d=0.8,afade=t=out:st={TOT - 1.6:.2f}:d=1.6[bed];[bed][key]sidechaincompress=threshold=0.02:ratio=5:attack=30:release=450[duck];"
     "[vo][duck][2:a]amix=inputs=3:normalize=0:duration=first,alimiter=limit=0.7:level=disabled,apad[a]")
subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-y", "-i", str(tmp / "v.mp4"), "-i", str(tmp / "voice.wav"), "-i", str(tmp / "fx.wav"), "-stream_loop", "-1", "-i", P["music"],
                "-filter_complex", g, "-map", "0:v", "-map", "[a]", "-t", f"{TOT:.2f}", "-c:v", "copy", "-c:a", "aac", "-b:a", "80k", "-ac", "1", "-movflags", "+faststart", P["mp4"]], check=True)
