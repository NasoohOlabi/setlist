import runpy
import subprocess
import sys
import time
from pathlib import Path

here = Path(__file__).resolve().parent
assets = here.parents[1] / "assets" / "demos"
assets.mkdir(parents=True, exist_ok=True)
options = [a for a in sys.argv[1:] if a in {"draft", "save", "resume"}]
requested = [a for a in sys.argv[1:] if a not in options]
models = requested or sorted(p.parent.name for p in Path("roster").glob("*/all.json"))
if not models:
    raise SystemExit("Export exercise poses first. See README.md.")
for name in models:
    folder = Path("roster") / name
    print("START", name, time.ctime(), flush=True)
    sys.argv = [str(here / "render.py"), name] + options
    runpy.run_path(sys.argv[0], run_name="__main__")
    if "draft" in options or "save" in options:
        continue
    for start, clip in (
        [(0, name), (96, "M970-vertical")] if name == "M970" else [(0, name)]
    ):
        frames = 30 if name == "walk" else 96
        subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-y",
                "-framerate",
                "24",
                "-start_number",
                str(start),
                "-i",
                str(folder / "frames/%03d.png"),
                "-frames:v",
                str(frames),
                "-c:v",
                "libx264",
                "-crf",
                "17",
                "-preset",
                "fast",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(assets / (clip + ".mp4")),
            ],
            check=True,
        )
    print("DONE", name, time.ctime(), flush=True)
