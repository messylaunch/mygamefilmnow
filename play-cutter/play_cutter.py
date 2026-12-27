# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["numpy", "imageio-ffmpeg", "yt-dlp[default]", "deno", "rapidocr-onnxruntime"]
# ///
"""GameFilmNow Play Cutter: turns a full game into a playlist of plays. Runs on your own computer; open it with the Start file."""
import csv
import json
import mimetypes
import os
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import traceback
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

import detect
import media

UI = Path(__file__).resolve().parent / "ui"
HOME = Path(os.environ.get("PLAY_CUTTER_HOME") or Path.home() / "GameFilmNow Play Cutter")
PORT = int(os.environ.get("PLAY_CUTTER_PORT", 4141))
LOCK = threading.RLock()
JOBS = {}     # game id -> {what, words, part, cancel, error}
PLAY_KEYS = {"id", "start", "end", "snap", "stop", "sure", "why", "look", "out", "mine", "q", "down", "clock", "gain", "pts", "kind", "result", "label", "players", "hand"}
SOUND = {"gate": False, "sens": 45.0, "cut": 24, "norm": False, "target": -16}   # sound clean-up, off until someone turns it on
VOICE = {"takes": [], "vol": 1.0, "under": "duck"}   # your own voice, recorded over the film: where each piece sits, how loud, and what the game sound does under it
# what kind of play it was, and how it came out. One tap each in the editor, never required
KINDS = {"run": "Run", "pass": "Pass", "punt": "Punt", "kickoff": "Kickoff", "fg": "Field goal", "pat": "Extra point",
         "def": "Defense", "sweep": "Sweep", "deep": "Deep ball", "kick": "Kick"}
RESULTS = {"td": "Touchdown", "first": "First down", "turnover": "Turnover", "flag": "Flag", "good": "Kick good"}
FILM_KIND = {"punt": "kick", "kickoff": "kick", "fg": "kick", "pat": "kick"}   # the Film Room only knows the short list
mimetypes.add_type("audio/mp4", ".m4a")   # some computers call it something browsers won't play


# ---------------------------------------------------------------- games on disk
def folder(gid):
    if not re.fullmatch(r"[\w-]{1,80}", gid or ""):
        raise media.Problem("That game doesn't exist.")
    return HOME / gid


def write_json(path, data):
    part = path.with_name(f"{path.name}.{secrets.token_hex(4)}.part")
    part.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
    part.replace(path)


def read_game(gid):
    f = folder(gid) / "game.json"
    if not f.exists():
        raise media.Problem("That game doesn't exist.")
    return json.loads(f.read_text(encoding="utf-8"))


def change(gid, **fields):
    with LOCK:
        g = read_game(gid)
        g.update(fields)
        write_json(folder(gid) / "game.json", g)
        return g


def new_game(title, **source):
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:48] or "game"
    gid = f"{time.strftime('%Y-%m-%d')}-{slug}-{secrets.token_hex(2)}"
    folder(gid).mkdir(parents=True)
    g = {"id": gid, "title": title, "made": time.time(), "status": "new", "plays": [], "lead": detect.LEAD, "tail": detect.TAIL, "clear": [], **source}
    write_json(folder(gid) / "game.json", g)
    return g


def source_of(g):
    return Path(g["path"]) if g.get("path") else folder(g["id"]) / g.get("file", "source.mp4")


# ---------------------------------------------------------------- long jobs
def start(gid, what, work):
    with LOCK:
        if gid in JOBS and not JOBS[gid].get("done"):
            raise media.Problem("Still working on the last step for this game. Give it a moment.")
        job = JOBS[gid] = {"what": what, "words": "Starting", "part": 0.0, "cancel": threading.Event(), "error": None, "done": False}

    def go():
        try:
            work(job)
        except media.Cancelled:
            job["error"] = "Stopped."
        except media.Problem as err:
            job["error"] = str(err)
        except Exception as err:
            traceback.print_exc()
            job["error"] = "No room left on this computer. Free up some space and try again." if getattr(err, "errno", 0) == 28 else f"Something broke: {err}"
        job["done"] = True

    threading.Thread(target=go, daemon=True).start()
    return job


def prepare(gid):
    """Get the video, find the plays."""
    def work(job):
        def say(words, a, b):
            def f(part, w=None):
                job["words"], job["part"] = w or words, a + (b - a) * part
            return f
        g = read_game(gid)
        fresh = bool(g.get("yt")) and not g.get("file")
        if fresh:
            step = say("Getting the game from YouTube", 0, .4)
            step(0)
            path, title = media.pull_youtube(g["yt"], folder(gid), step, job["cancel"])
            g = change(gid, file=path.name, title=title if g["title"] == "YouTube game" else g["title"])
        src = source_of(g)
        if not src.exists():
            raise media.Problem(f"The video isn't where it was: {src}")
        info = media.probe(src)
        base = .4 if fresh else 0.0
        play_file = None
        if not media.browser_can_play(src, info):
            step = say("Making a copy your browser can play", base, base + .2)
            step(0)
            media.make_preview(src, folder(gid) / "preview.mp4", info, step, job["cancel"])
            play_file, base = "preview.mp4", base + .2
        change(gid, info=info, preview=play_file)
        found = detect.analyze(src, info, folder(gid), say("", base, 1), job["cancel"])
        plays = found.pop("plays")
        for p in plays:
            p.update(id=secrets.token_hex(4), look=not p.pop("sure"), out=False, mine=False, kind="", result="", label="", players="", hand=[])
            p.pop("heard")
        write_json(folder(gid) / "found.json", found)
        teams = found["teams"]
        title = " vs ".join(t.title() for t in teams) if len(teams) == 2 and not g.get("yt") else g["title"]
        change(gid, plays=plays, status="ready", title=title, clear=[])
    start(gid, "prepare", work)


def export(gid, height, movie):
    def work(job):
        g = read_game(gid)
        plays = sorted((p for p in g["plays"] if not p["out"]), key=lambda p: p["start"])
        if not plays:
            raise media.Problem("There are no plays to cut yet.")
        out = folder(gid) / "export"
        if out.exists():
            shutil.rmtree(out)   # only ever our own last export of this same game
        out.mkdir()

        def step(part):
            job["words"], job["part"] = f"Cutting {len(plays)} plays", part
        step(0)
        sound, loud = tidy_sound(g.get("audio")), g.get("loud")
        if sound["norm"] and "loud" not in g and g["info"].get("acodec"):
            job["words"] = "Listening to how loud the game is"
            loud = change(gid, loud=media.loudness(source_of(g)))["loud"]
        voice = tidy_voice(g.get("voice"), folder(gid), g["info"]["duration"])
        for t in voice["takes"]:
            t["path"] = folder(gid) / "voice" / t["file"]
        media.cut_all(source_of(g), g["info"], plays, out, height, movie, step, job["cancel"], sound, loud, voice)
        write_playlist(g, plays, out)
        change(gid, exported={"at": time.time(), "plays": len(plays), "movie": movie})
    start(gid, "export", work)


def stamp(t):
    t = int(t)
    return f"{t // 3600}:{t // 60 % 60:02d}:{t % 60:02d}" if t >= 3600 else f"{t // 60}:{t % 60:02d}"


def named(p):
    """(type, what happened) the way a person would read them. Only what somebody picked or typed goes in as fact; a guess gets a question mark."""
    guess = p.get("guess") or {}
    kind = KINDS.get(p.get("kind")) or (KINDS[guess["kind"]] + "?" if guess.get("kind") in KINDS else "")
    result = RESULTS.get(p.get("result")) or (RESULTS[guess["result"]] + "?" if guess.get("result") in RESULTS else "")
    return kind, " · ".join(x for x in (result, p.get("label") or "") if x)


def write_playlist(g, plays, out):
    """playlist.json has the same fields the player app's play list uses, so a game can be dropped straight in."""
    rows, at = [], 0.0
    for n, p in enumerate(plays, 1):
        length = round(p["end"] - p["start"], 2)
        kind, result = p.get("kind") or "", p.get("result") or ""
        # the Film Room shows `label` as the play's name. Nothing typed? Then what was picked: "Kickoff", "Touchdown". Never a guess
        label = p.get("label") or " · ".join(x for x in (KINDS[kind] if kind in FILM_KIND else "", RESULTS.get(result, "")) if x)
        rows.append({"id": f"{g['id']}-{n}", "n": n, "q": p.get("q") or "", "down": p.get("down") or "", "kind": FILM_KIND.get(kind, kind),
                     "type": kind, "result": result, "guess": p.get("guess") or {},
                     "label": label, "players": [x for x in re.split(r"[\s,#]+", p.get("players") or "") if x],
                     "clock": p.get("clock") or "", "gain": p.get("gain"), "points": p.get("pts"), "look": bool(p.get("look")),
                     "clip": f"clips/play-{n:03d}.mp4", "poster": f"clips/play-{n:03d}.jpg", "len": length,
                     "start": p["start"], "end": p["end"], "movieStart": round(at, 2), "named": named(p)})
        at += length
    with open(out / "plays.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["Play", "Quarter", "Clock", "Down", "Type", "What happened", "Players", "Yards", "Points", "Length (sec)", "Starts at in full game"])
        for r in rows:
            cells = [r["n"], r["q"], r["clock"], r["down"], *r["named"], " ".join("#" + x for x in r["players"]),
                     "" if r["gain"] is None else r["gain"], r["points"] or "", r["len"], stamp(r["start"])]
            w.writerow(["'" + c if isinstance(c, str) and c and c[0] in "=+-@" else c for c in cells])
    lines = [f"{stamp(r['movieStart'])} Play {r['n']}" + "".join(f" · {x}" for x in (r["q"], r["down"], r["label"]) if x) for r in rows]
    (out / "youtube-description.txt").write_text(f"{g['title']}: every play, no dead time\n\n" + "\n".join(lines) + "\n", encoding="utf-8")
    for r in rows:
        del r["named"]
    write_json(out / "playlist.json", {"game": {"id": g["id"], "title": g["title"], "youtube": g.get("yt")}, "plays": rows})


def tidy_sound(d):
    """The sound clean-up settings, with only the values the editor offers."""
    d = d if isinstance(d, dict) else {}

    def number(key, low, high):
        try:
            return min(high, max(low, float(d.get(key, SOUND[key]))))
        except (TypeError, ValueError):
            return float(SOUND[key])
    return {"gate": bool(d.get("gate")), "sens": round(number("sens", 0, 100), 1), "cut": min((12, 24, 60), key=lambda c: abs(c - number("cut", 0, 99))),
            "norm": bool(d.get("norm")), "target": min((-20, -16, -14), key=lambda c: abs(c - number("target", -40, 0)))}


def tidy_voice(d, where, duration):
    """The voice-over, with only what the editor offers: pieces whose sound file really is in this game's folder, inside the game, never on top of each other."""
    d = d if isinstance(d, dict) else {}
    takes = []
    for t in (d.get("takes") if isinstance(d.get("takes"), list) else [])[:1000]:
        try:
            name = str(t["file"])
            if not re.fullmatch(r"[0-9a-f]{8}\.m4a", name) or not (where / "voice" / name).is_file():
                continue
            at = min(max(0.0, float(t["at"])), duration)
            takes.append({"id": str(t.get("id") or name[:8])[:20], "file": name, "at": round(at, 3), "off": round(max(0.0, float(t["off"])), 3), "len": round(min(float(t["len"]), duration - at), 3)})
        except (KeyError, TypeError, ValueError):
            continue
    takes.sort(key=lambda t: t["at"])
    for a, b in zip(takes, takes[1:]):     # the editor never saves two on the same spot. If something else did, the later one wins.
        a["len"] = round(min(a["len"], b["at"] - a["at"]), 3)
    try:
        vol = min(1.0, max(0.0, float(d.get("vol", VOICE["vol"]))))
    except (TypeError, ValueError):
        vol = VOICE["vol"]
    return {"takes": [t for t in takes if t["len"] >= .2], "vol": round(vol, 2), "under": d["under"] if d.get("under") in ("duck", "keep", "mute") else VOICE["under"]}


def tidy(plays, duration):
    """Only keep fields we know, with sane values. And the one rule nothing gets around: a clip opens at least a second before its snap
    and runs at least a second past its end, unless a person dragged that edge there themselves."""
    good = []
    for p in plays[:2000]:
        p = {k: v for k, v in p.items() if k in PLAY_KEYS}
        p["start"] = round(min(max(0.0, float(p["start"])), duration), 3)
        p["end"] = round(min(max(p["start"] + .5, float(p["end"])), duration), 3)
        hand = p["hand"] = [str(x)[:12] for x in p["hand"]][:12] if isinstance(p.get("hand"), list) else []
        for key in ("snap", "stop"):
            try:
                p[key] = round(min(max(0.0, float(p[key])), duration), 3)
            except (KeyError, TypeError, ValueError):
                p.pop(key, None)
        if "snap" in p and "start" not in hand:
            p["start"] = min(p["start"], round(max(0.0, p["snap"] - detect.FLOOR), 3))
        if "stop" in p and "end" not in hand:
            p["end"] = max(p["end"], round(min(duration, p["stop"] + detect.FLOOR), 3))
        p["id"] = str(p["id"])[:20]
        p["out"], p["look"] = bool(p.get("out")), bool(p.get("look"))
        p["kind"] = p.get("kind") if p.get("kind") in KINDS else ""
        p["result"] = p.get("result") if p.get("result") in RESULTS else ""
        good.append(p)
    return sorted(good, key=lambda p: p["start"])


# ---------------------------------------------------------------- web server (this computer only)
class Web(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def reply(self, data, code=200):
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 20_000_000:
            raise media.Problem("Too much at once.")
        return json.loads(self.rfile.read(n) or b"{}")

    def send_path(self, path, cache="no-cache"):
        path = Path(path)
        if not path.is_file():
            return self.reply({"error": "Not found"}, 404)
        size, a, code = path.stat().st_size, 0, 200
        b = size - 1
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range") or "")
        if m and (m[1] or m[2]) and size:
            a = int(m[1]) if m[1] else max(0, size - int(m[2]))
            b = min(b, int(m[2])) if m[1] and m[2] else b
            if a > b:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                return self.end_headers()
            code = 206
        self.send_response(code)
        self.send_header("Content-Type", mimetypes.guess_type(path.name)[0] or "application/octet-stream")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(b - a + 1))
        self.send_header("Cache-Control", cache)
        if code == 206:
            self.send_header("Content-Range", f"bytes {a}-{b}/{size}")
        self.end_headers()
        with open(path, "rb") as f:
            f.seek(a)
            left = b - a + 1
            while left > 0:
                chunk = f.read(min(1 << 18, left))
                if not chunk:
                    break
                self.wfile.write(chunk)
                left -= len(chunk)

    def handle_one(self, method):
        # Only pages served by this app may talk to it (stops other websites from reaching in).
        if (self.headers.get("Host") or "").split(":")[0] not in ("127.0.0.1", "localhost") or (method != "GET" and self.headers.get("X-Play-Cutter") != "1"):
            self.close_connection = True
            return self.reply({"error": "Open Play Cutter from its own window."}, 403)
        url = urlparse(self.path)
        parts = [unquote(p) for p in url.path.split("/") if p]
        ask = parse_qs(url.query)
        try:
            self.route(method, parts, ask)
        except media.Problem as err:
            self.reply({"error": str(err)}, 400)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            self.close_connection = True
        except (KeyError, ValueError, TypeError) as err:
            self.reply({"error": f"That request didn't make sense ({err})."}, 400)

    def do_GET(self):
        self.handle_one("GET")

    def do_POST(self):
        self.handle_one("POST")

    def do_PUT(self):
        self.handle_one("PUT")

    def route(self, method, parts, ask):
        if method == "GET" and (not parts or parts[0] == "ui"):
            name = parts[1] if len(parts) == 2 else "index.html"
            if name not in {f.name for f in UI.iterdir()}:
                return self.reply({"error": "Not found"}, 404)
            return self.send_path(UI / name)
        if parts[:1] != ["games"]:
            return self.reply({"error": "Not found"}, 404)
        if len(parts) == 1:
            return self.games(method, ask)
        gid, what = parts[1], parts[2] if len(parts) > 2 else None
        g = read_game(gid)
        if method == "GET":
            if what is None:
                found = folder(gid) / "found.json"
                if g.get("voice") and g.get("info"):     # a take whose sound file has been deleted from the folder is not offered
                    g["voice"] = tidy_voice(g["voice"], folder(gid), g["info"]["duration"])
                return self.reply({**g, "found": json.loads(found.read_text(encoding="utf-8")) if found.exists() else None, "job": self.job(gid), "folder": str(folder(gid))})
            if what == "job":
                return self.reply(self.job(gid) or {"done": True, "error": None})
            if what == "video":
                return self.send_path(folder(gid) / g["preview"] if g.get("preview") else source_of(g))
            if what == "loudness":   # measured the first time it's asked for, then kept with the game
                if "loud" not in g:
                    g = change(gid, loud=media.loudness(source_of(g)) if g["info"].get("acodec") else None)
                return self.reply({"loud": g["loud"]})
            if what == "voice":      # one recorded take, to play back in the editor
                name = parts[3] if len(parts) > 3 else ""
                if not re.fullmatch(r"[0-9a-f]{8}\.m4a", name):
                    return self.reply({"error": "Not found"}, 404)
                return self.send_path(folder(gid) / "voice" / name, "max-age=86400")
            if what == "strip":
                return self.send_path(folder(gid) / f"strip-{int(parts[3]):03d}.jpg", "max-age=600")
            if what == "thumb":
                t = max(0.0, float(ask["t"][0]))
                f = folder(gid) / "thumbs" / f"{t:.1f}.jpg"
                f.parent.mkdir(exist_ok=True)
                if not f.exists():
                    media.thumbnail(source_of(g), t, f)
                return self.send_path(f, "max-age=86400")
        if method == "PUT" and what == "voice":     # a take straight from the microphone, exactly as the browser recorded it
            size, ext = int(self.headers.get("Content-Length") or 0), (ask.get("ext") or ["webm"])[0]
            if ext not in ("webm", "ogg", "mp4", "m4a", "wav") or not 0 < size <= 800_000_000:
                self.close_connection = True
                raise media.Problem("That recording didn't come through. Try again.")
            where, name = folder(gid) / "voice", secrets.token_hex(4)
            where.mkdir(exist_ok=True)
            raw = where / f"{name}.take.{ext}"
            try:
                with open(raw, "wb") as f:
                    left = size
                    while left:
                        chunk = self.rfile.read(min(1 << 20, left))
                        if not chunk:
                            raise ConnectionResetError
                        f.write(chunk)
                        left -= len(chunk)
                length = media.keep_voice(raw, where / f"{name}.m4a")
            finally:
                raw.unlink(missing_ok=True)
            return self.reply({"file": f"{name}.m4a", "len": length})
        if method == "PUT" and what is None:
            d = self.body()
            with LOCK:
                g = read_game(gid)
                if "plays" in d:
                    found = folder(gid) / "found.json"
                    story = json.loads(found.read_text(encoding="utf-8"))["board"] if found.exists() else []
                    g["plays"] = detect.describe(tidy(d["plays"], g["info"]["duration"]), story)
                if "title" in d:
                    g["title"] = str(d["title"]).strip()[:120] or g["title"]
                for k in ("lead", "tail"):
                    if k in d:
                        g[k] = min(15.0, max(detect.FLOOR, float(d[k])))
                if "clear" in d:
                    g["clear"] = [float(x) for x in d["clear"]][:2000]
                if "audio" in d:
                    g["audio"] = tidy_sound(d["audio"])
                if "voice" in d:
                    g["voice"] = tidy_voice(d["voice"], folder(gid), g["info"]["duration"])
                write_json(folder(gid) / "game.json", g)
            return self.reply({"plays": g["plays"], "title": g["title"]})
        if method == "POST":
            if what == "prepare":
                prepare(gid)
            elif what == "export":
                d = self.body()
                export(gid, int(d.get("height", 720)), bool(d.get("movie")))
            elif what == "stop":
                if gid in JOBS:
                    JOBS[gid]["cancel"].set()
            elif what == "open":
                open_folder(folder(gid) / "export" if (folder(gid) / "export").exists() else folder(gid))
            else:
                return self.reply({"error": "Not found"}, 404)
            return self.reply({"ok": True})
        self.reply({"error": "Not found"}, 404)

    def job(self, gid):
        j = JOBS.get(gid)
        return j and {k: j[k] for k in ("what", "words", "part", "error", "done")}

    def games(self, method, ask):
        if method == "GET":
            rows = []
            for f in HOME.glob("*/game.json"):
                try:
                    g = json.loads(f.read_text(encoding="utf-8"))
                    live = [p for p in g["plays"] if not p["out"]]
                    rows.append({"id": g["id"], "title": g["title"], "made": g["made"], "status": g["status"], "count": len(live), "look": sum(p["look"] for p in live),
                                 "exported": bool(g.get("exported")), "thumb": live[len(live) // 3]["snap"] if live else None, "job": self.job(g["id"])})
                except (ValueError, KeyError):
                    continue
            return self.reply({"games": sorted(rows, key=lambda g: -g["made"])})
        if method == "PUT":     # a dropped-in file, streamed straight to disk
            name, size = ask["name"][0], int(self.headers["Content-Length"])
            ext = Path(name).suffix.lower()
            if ext not in (".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".ts", ".mts", ".m2ts", ".flv", ".mpg", ".mpeg", ".wmv"):
                self.close_connection = True
                raise media.Problem("That isn't a video file. Pick the game recording (.mp4, .mov, .mkv and similar).")
            HOME.mkdir(parents=True, exist_ok=True)
            if shutil.disk_usage(HOME).free < size * 1.3:
                self.close_connection = True
                raise media.Problem(f"Not enough room on this computer. This game needs about {size * 1.3 / 1e9:.1f} GB free.")
            g = new_game(Path(name).stem[:100], file="source" + ext)
            try:
                with open(folder(g["id"]) / g["file"], "wb") as f:
                    left = size
                    while left:
                        chunk = self.rfile.read(min(1 << 20, left))
                        if not chunk:
                            raise ConnectionResetError
                        f.write(chunk)
                        left -= len(chunk)
            except OSError:
                shutil.rmtree(folder(g["id"]), ignore_errors=True)   # half a file is no use
                raise
        else:
            link = str(self.body().get("link", "")).strip().strip('"')
            yt = media.youtube_id(link)
            if yt:
                g = new_game("YouTube game", yt=yt)
            elif re.match(r"https?://", link):
                raise media.Problem("That isn't a YouTube video link. It should look like youtube.com/watch?v=… or youtu.be/…")
            elif link and Path(link).expanduser().is_file():
                path = Path(link).expanduser().resolve()
                g = new_game(path.stem[:100], path=str(path))
            else:
                raise media.Problem("Paste a YouTube link, or drop the game file on this page.")
        prepare(g["id"])
        self.reply({"id": g["id"]})


def open_folder(path):
    if sys.platform == "darwin":
        subprocess.Popen(["open", str(path)])
    elif os.name == "nt":
        os.startfile(str(path))
    else:
        subprocess.Popen(["xdg-open", str(path)], stderr=subprocess.DEVNULL)


def main():
    HOME.mkdir(parents=True, exist_ok=True)
    mimetypes.add_type("text/javascript", ".js")   # some Windows setups get this wrong
    ThreadingHTTPServer.allow_reuse_address = os.name != "nt"   # on Windows this would let two copies share one port
    for port in range(PORT, PORT + 20):
        try:
            server = ThreadingHTTPServer(("127.0.0.1", port), Web)
            break
        except OSError:
            continue
    else:
        sys.exit("Couldn't start. Close other copies of Play Cutter and try again.")
    server.daemon_threads = True
    url = f"http://localhost:{port}/"
    print(f"\n  Play Cutter is running at {url}\n  Your games are saved in {HOME}\n\n  Leave this window open while you work. Close it when you're done.\n", flush=True)
    if not os.environ.get("PLAY_CUTTER_QUIET"):
        threading.Timer(.6, webbrowser.open, [url]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
