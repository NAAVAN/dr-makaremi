"""
Fast Pixel CV Gate: Verifies that NO front or back book cover WebP has dark desk
border strips (>3px) on any of its 4 edges.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "apps/web/public/images/books"

bad = []
checked = 0
for p in sorted(PUB.glob("*/*.webp")):
    if p.name.startswith("spine"):
        continue
    checked += 1
    arr = np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)
    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    h, w = lum.shape
    inner = float(np.median(lum[int(h * 0.15) : int(h * 0.85), int(w * 0.15) : int(w * 0.85)]))
    th = min(48.0, inner * 0.42) if inner > 80 else 25.0

    def edge_run(sl, n):
        r = 0
        for i in range(min(int(n * 0.2), n)):
            if np.mean(sl[i] < th) > 0.65:
                r += 1
            else:
                break
        return r

    d = {
        "L": edge_run(lum.T, w),
        "R": edge_run(lum.T[::-1], w),
        "T": edge_run(lum, h),
        "B": edge_run(lum[::-1], h),
    }
    if any(v > 3 for v in d.values()):
        bad.append(f"{p.parent.name}/{p.name}:{d}")

if bad:
    print("BAD: " + " ; ".join(bad))
    sys.exit(1)
print(f"OK ({checked} covers verified, 0 dark border strips > 3px)")
