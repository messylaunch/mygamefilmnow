"""Narration for the tutorial videos, made on this computer (no account, no cost): Kokoro through sherpa-onnx.

  python3 say.py jobs.json     jobs.json is [{"out": "a.wav", "text": "...", "show": "..."}, ...]
                               text is what the voice reads, show is the same words spelled the way people read them.
                               Writes each a.wav plus a.json with when every sentence starts (the captions use it).

Needs:  pip install sherpa-onnx soundfile numpy scipy
        the voice pack unpacked next to this file or at $TUT_VOICE:
        https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2
Voice:  $TUT_MIX, a blend of the pack's voices by number. Default "16:.75,17:.25": a clear, friendly man (Michael) with a little of a deeper
        one (Onyx). Onyx alone is deeper but blurs its "ee" sounds ("league" comes out "leg"). "3:1" is the woman from the first videos.
Deeper: $TUT_DEEP, how many half-steps lower than the voice really is (default 1.5). Past 2 it starts to blur.
Speed:  $TUT_SPEED (default 1.32: a third quicker than the voice is by nature, about 1.2 times the first videos).
"""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import sherpa_onnx
import soundfile as sf
from scipy.signal import resample_poly

M = Path(os.environ.get("TUT_VOICE") or Path(__file__).resolve().parent / "kokoro-multi-lang-v1_0")
MIX, SPEED, DEEP, PAUSE = os.environ.get("TUT_MIX", "16:.75,17:.25"), float(os.environ.get("TUT_SPEED", 1.32)), float(os.environ.get("TUT_DEEP", 1.5)), .15
READ = float(os.environ.get("TUT_READ", 1.0))      # how quickly the voice itself reads, before it is tightened up
LOW = 2 ** (-DEEP / 12)     # how much slower the "tape" runs


def sentences(s):
    """Split where a sentence ends. A very short one ("Step one.") stays with the next, or it sounds clipped."""
    out = []
    for p in re.split(r"(?<=[.!?])\s+", s.strip()):
        if out and len(out[-1]) < 16:
            out[-1] += " " + p
        else:
            out.append(p)
    return out


def trim(x, sr):
    loud = np.flatnonzero(np.abs(x) > .012)
    return x[max(0, loud[0] - int(.03 * sr)):loud[-1] + int(.09 * sr)] if len(loud) else x


def faster(x, sr):
    """Tighten it up without changing the pitch. Asking the voice itself to hurry makes it drop letters; this keeps every one."""
    if SPEED == 1:
        return x
    raw = ["-f", "f32le", "-ar", str(sr), "-ac", "1"]
    out = subprocess.run(["ffmpeg", "-v", "error", *raw, "-i", "-", "-af", f"atempo={SPEED}", *raw, "-"], input=x.tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype="float32")


def missing_words(texts):
    """The voice has a list of words it knows, and it silently skips any that aren't on it ("that's", "gets"). Work those out from the
    word they are built on, and stop if one can't be: a missing word is worse than no video."""
    know = {}
    for line in (M / "lexicon-us-en.txt").read_text(encoding="utf-8").splitlines():
        w, _, ph = line.partition(" ")
        know.setdefault(w.lower(), ph.strip())
    add, lost = {}, set()
    for w in {w.strip("'").lower() for t in texts for w in re.findall(r"[A-Za-z][A-Za-z']*", t)}:
        if w in know:
            continue
        for end, base in (("s", w[:-2] if w.endswith("'s") else w[:-1]), ("s", w[:-3] + "y"), ("s", w[:-2]), ("ed", w[:-2]), ("ed", w[:-1]), ("ing", w[:-3]), ("ing", w[:-3] + "e"), ("ll", w[:-3]), ("re", w[:-3]), ("ve", w[:-3]), ("d", w[:-2])):
            if w.endswith(end) and base in know:
                ph = know[base]
                z = ph.split()[-1][-1]
                tail = {"s": "ɪ z" if z in "szʃʒʧʤ" else "s" if z in "ptkfθ" else "z", "ed": "ɪ d" if z in "td" else "t" if z in "pkfθsʃʧ" else "d", "ing": "ɪ ŋ", "ll": "ᵊ l", "re": "ɹ", "ve": "v", "d": "d"}[end]
                add[w] = f"{ph} {tail}"
                break
        else:
            lost.add(w)
    if lost:
        sys.exit(f"The voice doesn't know how to say: {', '.join(sorted(lost))}. Say it another way, or spell it how it sounds in SAYAS (make.js).")
    return add


def main():
    if not (M / "model.onnx").exists():
        sys.exit(f"The voice pack isn't at {M}. See the top of say.py.")
    voices = np.fromfile(M / "voices.bin", dtype="float32").reshape(-1, 510, 256)
    blend = sum(voices[int(i)] * float(w) for i, w in (p.split(":") for p in MIX.split(",")))
    jobs = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    with tempfile.NamedTemporaryFile(suffix=".bin") as f, tempfile.NamedTemporaryFile("w", suffix=".txt", encoding="utf-8") as extra:
        voices[-1] = blend      # the blend takes the last slot
        voices.tofile(f.name)
        new = missing_words([j["text"] for j in jobs])
        extra.write("".join(f"{w} {ph}\n" for w, ph in new.items()) or "gamefilmnow ɡ ˈA m\n")
        extra.flush()
        print("worked out:", ", ".join(f"{w} [{ph}]" for w, ph in sorted(new.items())))
        kokoro = sherpa_onnx.OfflineTtsKokoroModelConfig(model=str(M / "model.onnx"), voices=f.name, tokens=str(M / "tokens.txt"), data_dir=str(M / "espeak-ng-data"),
                                                         dict_dir=str(M / "dict"), lexicon=f"{M / 'lexicon-us-en.txt'},{M / 'lexicon-zh.txt'},{extra.name}")
        tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=kokoro, num_threads=4, provider="cpu"), max_num_sentences=1))
    for job in jobs:
        said, shown = sentences(job["text"]), sentences(job.get("show") or job["text"])
        if len(shown) != len(said):
            shown = said
        parts, marks, t, sr = [], [], 0.0, 24000
        for k, (a, b) in enumerate(zip(said, shown)):
            r = tts.generate(a, sid=len(voices) - 1, speed=READ / LOW)      # read a touch quick, then slowed down like a tape: a bigger, deeper voice
            sr, x = r.sample_rate, np.asarray(r.samples, dtype="float32")
            if DEEP:
                x = resample_poly(x, 1000, round(1000 * LOW)).astype("float32")
            x = faster(trim(x, sr), sr)
            marks.append({"at": round(t, 3), "to": round(t + len(x) / sr, 3), "text": b})
            gap = np.zeros(int(PAUSE * sr) if k + 1 < len(said) else 0, dtype="float32")
            parts += [x, gap]
            t += (len(x) + len(gap)) / sr
        x = np.concatenate(parts)
        sf.write(job["out"], x / max(1, np.abs(x).max() / .95), sr, subtype="PCM_16")
        Path(job["out"]).with_suffix(".json").write_text(json.dumps(marks), encoding="utf-8")


if __name__ == "__main__":
    main()
