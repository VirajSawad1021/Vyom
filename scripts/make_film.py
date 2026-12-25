"""Cuts the page's footage: one small looping video that holds all 18 clips, two full-size loops and a few stills.

Sources are Mixkit videos saved as <number>.mp4. Every one below says "Mixkit Stock Video Free License" on its own page.
Run: python scripts/make_film.py <ffmpeg> <folder with source clips>
"""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

FF, SRC = sys.argv[1:3]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "film")
LOOP, FADE = 4.0, 0.6
# name: Mixkit number, first second, speed, extra filter. The order is the order in src/home/film.ts.
CLIPS = [
    ("grey", 40225, 2, 1, ""), ("denim", 34500, 0.3, 1, ""), ("red", 40213, 2, 1, ""), ("gold", 40226, 1, 1, ",eq=brightness=0.05:gamma=1.15"), ("blue", 40211, 6, 1, ""), ("needle", 51012, 0.2, 1, ""),
    ("shop", 1384, 0.5, 1, ",eq=gamma=1.7:contrast=1.1"), ("tape", 42131, 1, 1, ",eq=gamma=1.15"), ("parcel", 42137, 0.2, 1, ""), ("rider", 39930, 1, 1, ""), ("tunnel", 4136, 0, 0.45, ""), ("city", 50998, 0.5, 1, ""),
    ("neon", 41160, 0, 1, ",eq=gamma=1.25"), ("coins", 18263, 1, 1, ""), ("clouds", 51102, 1, 1, ""), ("sky", 26108, 1, 1, ""), ("peaks", 4396, 1, 1, ""), ("dawn", 4695, 0, 1, ""),
]
# Phones can only be counted on to play 4:2:0 H.264 with few reference frames. The slow preset takes longer here, and makes smaller files.
SMALL = ["-c:v", "libx264", "-preset", "veryslow", "-refs", 4, "-pix_fmt", "yuv420p"]
COLOR = ["-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]


def run(*args):
    subprocess.run([FF, "-v", "error", "-y", *map(str, args)], check=True)


def loop(number, first, speed, extra, size, seconds, out, crf):
    """The end dissolves into the start, so the loop has no jump."""
    took = (seconds + FADE) * speed + 0.1
    run("-ss", first, "-t", took, "-i", f"{SRC}/{number}.mp4", "-filter_complex",
        f"[0:v]setpts=(PTS-STARTPTS)/{speed},fps=24,scale={size}:flags=lanczos{extra},format=yuv420p,split[a][b];"
        f"[a]trim={FADE}:{seconds + FADE},setpts=PTS-STARTPTS[x];[b]trim=0:{FADE},setpts=PTS-STARTPTS[y];"
        f"[x][y]xfade=duration={FADE}:offset={seconds - FADE},trim=0:{seconds}[v]", "-map", "[v]", "-an", *SMALL, "-crf", crf, "-threads", 3, *COLOR, "-movflags", "+faststart", out)


os.makedirs(OUT, exist_ok=True)
tmp = os.path.join(SRC, "tiles")
os.makedirs(tmp, exist_ok=True)
with ThreadPoolExecutor(4) as ex:
    list(ex.map(lambda c: loop(c[1], c[2], c[3], c[4], "448:252", LOOP, f"{tmp}/{c[0]}.mp4", 14), CLIPS))
    list(ex.map(lambda c: loop(*c), [(26108, 0.2, 1, "", "1280:720", 8, f"{OUT}/sky.mp4", 28), (4695, 0, 0.6, "", "1280:720", 8, f"{OUT}/dawn.mp4", 28)]))
grid = "|".join(f"{'+'.join(['w0'] * (i % 6)) or 0}_{'+'.join(['h0'] * (i // 6)) or 0}" for i in range(18))
run(*[x for c in CLIPS for x in ("-i", f"{tmp}/{c[0]}.mp4")], "-filter_complex", f"xstack=inputs=18:layout={grid}", "-an", *SMALL, "-crf", 29, "-g", 48, *COLOR, "-movflags", "+faststart", f"{OUT}/clips.mp4")
run("-i", f"{OUT}/clips.mp4", "-frames:v", 1, "-q:v", 5, f"{OUT}/clips.jpg")
for name in ("sky", "dawn"):
    run("-i", f"{OUT}/{name}.mp4", "-frames:v", 1, "-q:v", 5, f"{OUT}/{name}.jpg")
for name, number, at in (("bill", 40213, 4), ("aside", 40226, 5)):
    run("-ss", at, "-i", f"{SRC}/{number}.mp4", "-frames:v", 1, "-vf", "scale=1280:720", "-q:v", 6, f"{OUT}/{name}.jpg")
for name, number, at, extra in (("jacket", 40226, 6, ",eq=brightness=0.06:gamma=1.2"), ("jeans", 34500, 0.5, ""), ("tee", 40211, 6, "")):
    run("-ss", at, "-i", f"{SRC}/{number}.mp4", "-frames:v", 1, "-vf", f"crop=min(iw\\,ih)*0.7:min(iw\\,ih)*0.7,scale=144:144{extra}", "-q:v", 4, f"{OUT}/{name}.jpg")
