"""Packages the console player on Linux, as console-package.ps1 does on Windows. Needs Pillow for the WebP artwork."""
import re
import shutil
import sys
import zipfile
from pathlib import Path

from PIL import Image

player, name = Path(sys.argv[1]), sys.argv[2]
root = Path(__file__).resolve().parent.parent
assets = player / "GSGConsole_Data/StreamingAssets/Console"
assets.mkdir(parents=True, exist_ok=True)
for art in ("valley", "island", "golden-kombat", "kart-adventure", "tricky-tracks"):
    with Image.open(root / f"src/assets/expedition/{art}.webp") as image:
        image.save(assets / f"{art}.png")
shutil.copyfile(root / "docs/minigames/console-start.txt", player / "START.txt")
archive = player.parent / f"{name}.zip"
with zipfile.ZipFile(archive, "x", zipfile.ZIP_DEFLATED, compresslevel=6) as out:
    for file in sorted(p for p in player.rglob("*") if p.is_file()):
        path = file.relative_to(player).as_posix()
        if not re.search(r"BackUpThisFolder|DoNotShip|BurstDebugInformation|\.pdb$|\.mdb$", path):
            out.write(file, f"GSGConsole/{path}")
print(archive)
