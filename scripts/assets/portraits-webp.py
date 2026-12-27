"""
The portraits the app shows (public/characters/**/*.webp), from the PNG masters next to them.
GSG Console keeps using the PNG files (scripts/unity-console-build.mjs).

Run after a portrait changed:  python3 scripts/assets/portraits-webp.py [id …]   (needs Pillow)
"""
import pathlib
import sys
from PIL import Image

wanted = set(sys.argv[1:])
for png in sorted(pathlib.Path("public/characters").rglob("*.png")):
    if not wanted or png.stem in wanted:
        Image.open(png).save(png.with_suffix(".webp"), quality=90, method=6)
