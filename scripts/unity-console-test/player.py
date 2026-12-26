"""Runs the packaged Linux player with virtual gamepads, as Player.ps1 does with the Windows one.

xvfb-run -a python3 scripts/unity-console-test/player.py <GSGConsole-…-Linux64.zip> [--height 1080] [--reduced]
"""
import argparse
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from PIL import Image

args = argparse.ArgumentParser()
args.add_argument("zip", type=Path)
args.add_argument("--height", type=int, choices=(720, 1080), default=720)
args.add_argument("--reduced", action="store_true")
args = args.parse_args()
width = args.height * 16 // 9
# The blank in the folder name is part of the test.
out = Path(tempfile.mkdtemp(prefix=f"Test {args.height} ", dir=args.zip.resolve().parent))
print(out, flush=True)
with zipfile.ZipFile(args.zip) as archive:
    archive.extractall(out)
player, log = out / "GSGConsole/GSGConsole.x86_64", out / "Player.log"
player.chmod(0o755)
command = [str(player), "-gsgCheck", "-screen-fullscreen", "0", "-screen-width", str(width), "-screen-height", str(args.height),
           "-logFile", str(log)] + (["-gsgReduced"] if args.reduced else [])
code = subprocess.run(command, cwd=out, timeout=1500).returncode
lines = log.read_text(errors="replace").splitlines()
print("\n".join(l for l in lines if re.search(r"\[Console\]|\[GSG\]|Exception|shader is not supported|Missing Script", l)))
if code or not any("[Console] PASS" in l for l in lines) or any(
        re.search(r"Exception:|Missing Script|shader is not supported|Failed to load player", l) for l in lines):
    sys.exit(f"Player-Test fehlgeschlagen ({code}): {log}")
for name in ("01-Start", "02-Spiele", "03-Modus", "03-Figuren", "05-VS", "06-Kombos", "06-Optionen", "07-Kampf", "10-Kampf", "12-Ergebnis", "25-Items", "25-Versus-Fahrt", "25-Versus-Wechsel"):
    with Image.open(out / f"Pruefung/{name}.png") as shot:
        if shot.size != (width, args.height):
            sys.exit(f"{name} {shot.size}")
        if len(shot.convert("RGB").resize((64, 36), Image.Resampling.NEAREST).getcolors(64 * 36)) < 5:
            sys.exit(f"Leeres Bild: {name}")
print(f"OK {width} x {args.height}")
