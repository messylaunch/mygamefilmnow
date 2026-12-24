"""Builds the zip people download from the website: sites/app/assets/play-cutter.zip. Run it after changing Play Cutter."""
import io, sys, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
OUT = HERE.parent / "sites" / "app" / "assets" / "play-cutter.zip"


def build():
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(p for p in HERE.rglob("*") if p.is_file() and not any(x in ("tests", "__pycache__") or x.startswith(".") for x in p.relative_to(HERE).parts)):
            info = zipfile.ZipInfo("Play Cutter/" + f.relative_to(HERE).as_posix(), (2026, 1, 1, 0, 0, 0))
            info.create_system, info.compress_type = 3, zipfile.ZIP_DEFLATED
            info.external_attr = (0o755 if f.suffix == ".command" else 0o644) << 16  # the Mac file has to stay double-clickable
            z.writestr(info, f.read_bytes())
    return out.getvalue()


def same(a, b):
    a, b = zipfile.ZipFile(io.BytesIO(a)), zipfile.ZipFile(io.BytesIO(b))
    return a.namelist() == b.namelist() and all(a.read(n) == b.read(n) for n in a.namelist())


if __name__ == "__main__":
    if "--check" in sys.argv:
        sys.exit(0 if OUT.exists() and same(OUT.read_bytes(), build()) else "The download is out of date. Run play-cutter/tests/make_download.py")
    OUT.write_bytes(build())
    print(f"{OUT} ({OUT.stat().st_size // 1024} KB)")
