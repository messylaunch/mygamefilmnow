"""Everything that touches ffmpeg or YouTube: look at a file, pull a link, make thumbnails, cut the clips."""
import os
import re
import shutil
import subprocess
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

NOWIN = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}


class Problem(Exception):
    """An error whose text is written for the person using the app."""


class Cancelled(Exception):
    pass


def ffmpeg():
    if os.environ.get("PLAY_CUTTER_FFMPEG"):
        return os.environ["PLAY_CUTTER_FFMPEG"]
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        found = shutil.which("ffmpeg")
        if not found:
            raise Problem("The video engine (ffmpeg) is missing. Close Play Cutter and start it again to reinstall it.")
        return found


def run(args, **kw):
    return subprocess.run([ffmpeg(), "-hide_banner", "-nostdin", *args], capture_output=True, **NOWIN, **kw)


def probe(path):
    text = run(["-i", str(path)]).stderr.decode("utf-8", "replace")
    dur = re.search(r"Duration: (\d+):(\d+):([\d.]+)", text)
    video = re.search(r"Stream #.*?Video: (\w+)(.*)", text)
    if not video:
        raise Problem("That file doesn't look like a video. Pick the game recording (usually .mp4, .mov or .mkv).")
    size = re.search(r"(\d{2,5})x(\d{2,5})", video[2])
    fps = re.search(r"([\d.]+) fps", video[2]) or re.search(r"([\d.]+) tbr", video[2])
    audio = re.search(r"Stream #.*?Audio: (\w+)", text)
    info = {
        "duration": int(dur[1]) * 3600 + int(dur[2]) * 60 + float(dur[3]) if dur else 0.0,
        "vcodec": video[1], "acodec": audio[1] if audio else None,
        "w": int(size[1]) if size else 1280, "h": int(size[2]) if size else 720,
        "fps": float(fps[1]) if fps else 30.0,
        "plain": bool(re.search(r"yuvj?420p(?!\d)", video[2])),
    }
    if not info["duration"]:   # some recordings that stopped suddenly have no length written in them
        tail = run(["-i", str(path), "-map", "0:v:0", "-c", "copy", "-f", "null", "-"]).stderr.decode("utf-8", "replace")
        t = re.findall(r"time=(\d+):(\d+):([\d.]+)", tail)
        if not t:
            raise Problem("That video looks empty or damaged. Try downloading or exporting it again.")
        info["duration"] = int(t[-1][0]) * 3600 + int(t[-1][1]) * 60 + float(t[-1][2])
    return info


def browser_can_play(path, info):
    return (Path(path).suffix.lower() in (".mp4", ".m4v", ".mov", ".webm") and info["plain"]
            and info["vcodec"] in ("h264", "vp8", "vp9", "av1")
            and info["acodec"] in (None, "aac", "mp3", "opus", "vorbis"))


def follow(args, duration, progress, cancel=None):
    """Run ffmpeg and report 0..1 as it goes."""
    p = subprocess.Popen([ffmpeg(), "-hide_banner", "-nostdin", "-y", "-v", "error", "-progress", "pipe:1", *args],
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, **NOWIN)
    errors = []
    reader = threading.Thread(target=lambda: errors.append(p.stderr.read().decode("utf-8", "replace")), daemon=True)
    reader.start()
    for line in p.stdout:
        if cancel and cancel.is_set():
            p.kill()
            p.wait()
            raise Cancelled()
        m = re.match(rb"out_time_us=(\d+)", line)
        if m and progress and duration:
            progress(min(1.0, int(m[1]) / 1e6 / duration))
    p.wait()
    reader.join(5)
    if p.returncode:
        raise Problem("The video engine stopped: " + (errors[0].strip().splitlines() or ["unknown reason"])[-1][:300])


def make_preview(src, out, info, progress, cancel=None):
    """A copy the browser can play. Only re-encodes when it has to."""
    part = Path(str(out) + ".part.mp4")
    if info["vcodec"] == "h264" and info["plain"]:
        video = ["-c:v", "copy"]
    else:
        video = ["-vf", "scale=-2:'min(720,ih)'", "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-g", "60", "-pix_fmt", "yuv420p"]
    follow(["-i", str(src), "-map", "0:v:0", "-map", "0:a:0?", *video, "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(part)],
           info["duration"], progress, cancel)
    part.replace(out)


# ---------------------------------------------------------------- YouTube
def youtube_id(link):
    m = re.search(r"(?:youtube\.com/(?:watch\?(?:[^#\s]*&)?v=|live/|embed/|shorts/)|youtu\.be/)([\w-]{11})", link)
    return m[1] if m else None


def explain_youtube(err):
    e = str(err)
    studio = " You can always get the file yourself: YouTube Studio → Content → ⋮ next to the game → Download, then drop it in here."
    if re.search(r"private video", e, re.I):
        return "That video is Private. In YouTube Studio, set it to Unlisted, then try again." + studio
    if re.search(r"live event will begin|premieres in|is live|not yet", e, re.I):
        return "That game is still live or hasn't started. Try again after the stream ends and YouTube finishes saving it."
    if re.search(r"not a bot|sign in|429", e, re.I):
        return "YouTube wouldn't let this computer download right now." + studio
    if re.search(r"unavailable|removed|not exist", e, re.I):
        return "YouTube says that video isn't available. Check the link."
    if re.search(r"getaddrinfo|resolve|timed out|connection|network|tunnel|proxy|unreachable", e, re.I):
        return "Couldn't reach YouTube. Check the internet connection and try again."
    return "YouTube wouldn't hand over that video (" + re.sub(r"\x1b\[[\d;]*m", "", e).replace("ERROR: ", "")[:160] + ")." + studio


def pull_youtube(video_id, folder, progress, cancel=None):
    """Download one of your own videos. Returns (path, title)."""
    import yt_dlp

    def hook(d):
        if cancel and cancel.is_set():
            raise Cancelled()
        if d.get("status") == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate")
            if total:
                sound = (d.get("info_dict") or {}).get("vcodec") == "none"
                part = d["downloaded_bytes"] / total
                progress(min(1.0, .95 + .05 * part if sound else .95 * part))

    opts = {
        "format": "bv*[vcodec^=avc1][height<=1080]+ba[ext=m4a]/b[ext=mp4][height<=1080]/bv*[height<=1080]+ba/b",
        "merge_output_format": "mp4", "outtmpl": str(Path(folder) / "source.%(ext)s"),
        "ffmpeg_location": ffmpeg(), "progress_hooks": [hook], "noplaylist": True,
        "quiet": True, "no_warnings": True, "noprogress": True, "retries": 10, "fragment_retries": 20,
        "concurrent_fragment_downloads": 4,
    }
    try:
        import deno
        opts["js_runtimes"] = {"deno": {"path": deno.find_deno_bin()}}
    except Exception:
        pass   # yt-dlp will look for one itself
    try:
        with yt_dlp.YoutubeDL(opts) as y:
            info = y.extract_info("https://www.youtube.com/watch?v=" + video_id, download=True)
    except Cancelled:
        raise
    except Exception as err:
        if cancel and cancel.is_set():
            raise Cancelled()
        raise Problem(explain_youtube(err))
    files = [f for f in Path(folder).glob("source.*") if f.suffix.lower() in (".mp4", ".mkv", ".webm")]
    if not files:
        raise Problem("The download finished but no video showed up. Try again.")
    return max(files, key=lambda f: f.stat().st_size), info.get("title") or "YouTube game"


# ---------------------------------------------------------------- pictures + clips
def thumbnail(src, t, out, width=320):
    part = Path(f"{out}.{threading.get_ident()}.jpg")
    run(["-y", "-v", "error", "-ss", f"{max(0, t):.3f}", "-i", str(src), "-frames:v", "1", "-vf", f"scale={width}:-2", "-q:v", "4", str(part)])
    if part.exists():
        part.replace(out)
        return True
    return False


def loudness(src):
    """How loud the whole game is, in LUFS (the measure YouTube and TV use). None if there is nothing to hear."""
    text = run(["-i", str(src), "-map", "0:a:0", "-vn", "-af", "ebur128=framelog=verbose", "-f", "null", "-"]).stderr.decode("utf-8", "replace")
    found = re.findall(r"\bI:\s+(-?[\d.]+) LUFS", text)
    return float(found[-1]) if found and float(found[-1]) > -69 else None


def gate_db(sens):
    """The sensitivity knob (0 to 100) as the level, in dB, the gate opens at. The editor's preview uses the same line."""
    return -60 + min(100.0, max(0.0, float(sens))) * .45


VOICE_LEVEL = -16    # every voice take is brought to this level (LUFS) when it's saved, so the volume slider means the same thing on every take
DUCK = .22           # how much of the game sound is left while your voice is on ("turn it down"). The editor's preview uses the same number.
DUCK_FADE = .25      # seconds the game sound takes to step back, and to come back


def sound_length(path):
    text = run(["-i", str(path)]).stderr.decode("utf-8", "replace")
    dur = re.search(r"Duration: (\d+):(\d+):([\d.]+)", text)
    return int(dur[1]) * 3600 + int(dur[2]) * 60 + float(dur[3]) if dur else 0.0


def keep_voice(raw, out):
    """A voice take as the browser recorded it, made ready to play back and mix: rumble off, brought to a normal speaking level,
    and saved as a small file every browser can jump around in. Returns how long it is."""
    loud = loudness(raw)
    if loud is None:
        raise Problem("That recording came out silent. Check that the right microphone is picked and that it isn't muted, then try again.")
    lift = min(30.0, max(-20.0, VOICE_LEVEL - loud))
    part = Path(str(out) + ".part.m4a")
    r = run(["-y", "-v", "error", "-i", str(raw), "-map", "0:a:0", "-vn", "-af", f"highpass=f=80,volume={lift:.2f}dB,alimiter=limit=0.794:attack=5:release=100:level=false",
             "-ac", "2", "-ar", "48000", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(part)])   # two channels, so it sounds the same in the editor as in the clips
    if r.returncode or not part.exists():
        raise Problem("That recording couldn't be saved: " + (r.stderr.decode("utf-8", "replace").strip().splitlines() or ["unknown reason"])[-1][:200])
    part.replace(out)
    return round(sound_length(out), 3)


def voice_for(voice, start, end):
    """The pieces of recorded voice that land inside one play: (the sound file, seconds into that file, how long, seconds into the clip)."""
    said = []
    for t in (voice or {}).get("takes", []):
        a, b = max(start, t["at"]), min(end, t["at"] + t["len"])
        if b - a > .05:
            said.append((t["path"], t["off"] + a - t["at"], b - a, a - start))
    return said


def sound_chain(sound, loud, length, said=(), vol=1.0, under="duck", has_sound=True):
    """ffmpeg arguments for one clip's sound: (extra inputs, the rest). Same steps as the editor's preview (ui/app.js): the gate, the level,
    a limiter, then your own voice on top. The gate listens only to where voices live (150 to 4000 Hz), so wind and bumps don't open it."""
    sound = sound or {}
    level = []
    if sound.get("norm") and loud is not None:
        lift = min(30.0, max(-20.0, float(sound.get("target", -16)) - loud))
        level += [f"volume={lift:.2f}dB", "alimiter=limit=0.794:attack=5:release=100:level=false"]
    fades = f"afade=t=in:d=0.08,afade=t=out:st={max(0, length - .12):.3f}:d=0.12"
    out = ["-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2"]
    gate = ""
    if has_sound and sound.get("gate"):
        opens, floor = 10 ** (gate_db(sound.get("sens", 45)) / 20), 10 ** (-float(sound.get("cut", 24)) / 20)
        gate = ("[0:a:0]asplit[raw][ear];[ear]highpass=f=150,lowpass=f=4000[voice];"
                f"[raw][voice]sidechaingate=threshold={opens:.6f}:range={floor:.6f}:ratio=4:attack=5:release=400:knee=1:detection=peak:link=average[gated];")
    if not said:
        if not has_sound:   # a silent video in a game that has voice-over somewhere: every clip still gets a sound track, so they join up
            return ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"], ["-map", "1:a:0", *out]
        if not gate:
            return [], ["-map", "0:a:0?", "-af", ",".join(level + [fades]), *out]
        return [], ["-filter_complex", f"{gate}[gated]{','.join(level + [fades])}[snd]", "-map", "[snd]", *out]
    # the game sound first, stepping back wherever a voice piece sits
    if has_sound:
        bed = level + ["aresample=48000", "aformat=channel_layouts=stereo"]
        if under != "keep":
            on = "0"
            for _, _, n, at in said:
                on = f"max({on},clip(min((t-{at - DUCK_FADE:.3f})/{DUCK_FADE},({at + n + DUCK_FADE:.3f}-t)/{DUCK_FADE}),0,1))"
            bed.append(f"volume=eval=frame:volume='1-{1 - (0 if under == 'mute' else DUCK):.3f}*{on}'")
        graph = f"{gate}{'[gated]' if gate else '[0:a:0]'}{','.join(bed)}[bed];"
    else:
        graph = "anullsrc=r=48000:cl=stereo[bed];"
    inputs, names = [], ["[bed]"]
    for i, (path, off, n, at) in enumerate(said, 1):
        inputs += ["-ss", f"{off:.3f}", "-t", f"{n:.3f}", "-i", str(path)]
        graph += (f"[{i}:a:0]aresample=48000,aformat=channel_layouts=stereo,volume={vol:.3f},afade=t=in:d=0.03,afade=t=out:st={max(0, n - .06):.3f}:d=0.06,"
                  f"adelay=delays={round(at * 1000)}:all=1[say{i}];")
        names.append(f"[say{i}]")
    graph += f"{''.join(names)}amix=inputs={len(names)}:normalize=0:duration=first:dropout_transition=0,alimiter=limit=0.891:attack=5:release=80:level=false,{fades}[snd]"
    return inputs, ["-filter_complex", graph, "-map", "[snd]", *out]


def cut_all(src, info, plays, folder, height, movie, progress, cancel=None, sound=None, loud=None, voice=None):
    """Cut every play to its own file (exact to the frame, any length). Optionally join them into one video.
    `voice` is the recorded voice-over: {"takes": [{"path", "at", "off", "len"}], "vol", "under"}."""
    talks = bool((voice or {}).get("takes"))
    clips = Path(folder) / "clips"
    clips.mkdir(parents=True, exist_ok=True)
    h = min(height, info["h"]) // 2 * 2
    fps = 60 if info["fps"] > 50 else 25 if 24.5 < info["fps"] < 25.5 else 30
    done, lock, total = [0], threading.Lock(), len(plays)

    def one(job):
        n, p = job
        if cancel and cancel.is_set():
            raise Cancelled()
        length = p["end"] - p["start"]
        out, part = clips / f"play-{n:03d}.mp4", clips / f"play-{n:03d}.part.mp4"
        more, audio = [], ["-an"]
        if info["acodec"] or talks:
            more, audio = sound_chain(sound, loud, length, voice_for(voice, p["start"], p["end"]), float((voice or {}).get("vol", 1)), (voice or {}).get("under", "duck"), bool(info["acodec"]))
        r = run(["-y", "-v", "error", "-ss", f"{p['start']:.3f}", "-i", str(src), *more, "-t", f"{length:.3f}",
                 "-map", "0:v:0", "-vf", f"scale=-2:{h},fps={fps},setsar=1", "-c:v", "libx264", "-preset", "veryfast",
                 "-crf", "21", "-pix_fmt", "yuv420p", "-video_track_timescale", "90000", *audio, "-movflags", "+faststart", str(part)])
        if r.returncode or not part.exists():
            raise Problem(f"Play {n} wouldn't cut: " + (r.stderr.decode("utf-8", "replace").strip().splitlines() or ["unknown reason"])[-1][:200])
        part.replace(out)
        thumbnail(src, p.get("snap") or p["start"], clips / f"play-{n:03d}.jpg", 640)
        with lock:
            done[0] += 1
            progress(done[0] / total * (.95 if movie else 1))

    with ThreadPoolExecutor(max(1, min(3, (os.cpu_count() or 2) // 3))) as pool:
        list(pool.map(one, enumerate(plays, 1)))

    if movie:
        names = Path(folder) / "join.txt"
        names.write_text("".join(f"file 'clips/play-{n:03d}.mp4'\n" for n in range(1, total + 1)), encoding="utf-8")
        out = Path(folder) / "all-plays.mp4"
        r = run(["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(names), "-c", "copy", "-movflags", "+faststart", str(out)])
        names.unlink()
        if r.returncode:
            raise Problem("The clips are done, but joining them into one video failed: " + r.stderr.decode("utf-8", "replace")[-200:])
        progress(1)
