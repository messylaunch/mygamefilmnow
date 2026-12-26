"""Narration for the tutorial videos, made on this computer (no account, no cost): Kokoro through sherpa-onnx.

  python3 say.py jobs.json        jobs.json is [{"out": "a.wav", "text": "..."}, ...]; prints each clip's length in seconds

Needs:  pip install sherpa-onnx soundfile numpy
        the voice pack unpacked next to this file or at $TUT_VOICE:
        https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2
Voice:  $TUT_SID (default 3, a warm American woman). 16 is a man. Speed: $TUT_SPEED (default 1.0).
"""
import json
import os
import sys
from pathlib import Path

import sherpa_onnx
import soundfile as sf

M = Path(os.environ.get("TUT_VOICE") or Path(__file__).resolve().parent / "kokoro-multi-lang-v1_0")


def main():
    if not (M / "model.onnx").exists():
        sys.exit(f"The voice pack isn't at {M}. See the top of say.py.")
    kokoro = sherpa_onnx.OfflineTtsKokoroModelConfig(model=str(M / "model.onnx"), voices=str(M / "voices.bin"), tokens=str(M / "tokens.txt"), data_dir=str(M / "espeak-ng-data"),
                                                     dict_dir=str(M / "dict"), lexicon=f"{M / 'lexicon-us-en.txt'},{M / 'lexicon-zh.txt'}")
    tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=kokoro, num_threads=4, provider="cpu"), max_num_sentences=1))
    sid, speed = int(os.environ.get("TUT_SID", 3)), float(os.environ.get("TUT_SPEED", 1.0))
    for job in json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")):
        a = tts.generate(job["text"], sid=sid, speed=speed)
        sf.write(job["out"], a.samples, a.sample_rate, subtype="PCM_16")
        print(json.dumps({"out": job["out"], "secs": round(len(a.samples) / a.sample_rate, 3)}), flush=True)


if __name__ == "__main__":
    main()
