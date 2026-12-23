"""Builds a forge figure: python build.py <name> [clay|bake|paint]. Without a step: bake, paint and export."""
import importlib
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anatomy import REPO  # noqa: E402

if __name__ == "__main__":
    name, step = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "all"
    t = time.time()
    module = importlib.import_module(name)
    figure = module.build()
    print(f"Formen {time.time() - t:.1f}s: " + ", ".join(f"{p.name} {len(p.high[1])}" for p in figure.pieces), flush=True)
    if step == "clay":
        from forge import clay
        # clay [angle,elevation,height,distance ...] for other views
        cams = [tuple(float(v) for v in a.split(",")) for a in sys.argv[3:]]
        clay(figure.pieces, os.path.join(figure.out, "clay.png"), *((cams, (680, 680)) if cams else getattr(module, "CLAY", ())), colors=getattr(module, "COLORS", None))
        print(figure.out)
    else:
        if step in ("all", "bake"):
            figure.bake()
        else:
            figure.load()
        module.paint(figure, os.path.join(REPO, "public/models/lab", module.FILE))
    print(f"fertig in {time.time() - t:.1f}s")
