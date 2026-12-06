"""
Fast Pixel CV Gate: Verifies that NO front or back book cover WebP has dark desk
border strips (>3px) on any of its 4 edges.
Distinguishes flat neutral dark desk/table border strips (uniform low luminance,
low saturation/blue cast, low row/col variance) from genuine dark midnight-blue
painterly artwork (e.g., nocturnal book covers with rich indigo chroma & texture).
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
    r_ch, g_ch, b_ch = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    lum = 0.299 * r_ch + 0.587 * g_ch + 0.114 * b_ch
    chroma = np.max(arr, axis=2) - np.min(arr, axis=2)
    h, w = lum.shape
    inner = float(np.median(lum[int(h * 0.15) : int(h * 0.85), int(w * 0.15) : int(w * 0.85)]))
    # Only light/mid-tone covers use higher relative threshold; dark nocturnal covers require near-black neutral strip
    th = min(44.0, inner * 0.40) if inner > 85 else 18.0

    def edge_run(sl_lum, sl_chr, n):
        r = 0
        for i in range(min(int(n * 0.2), n)):
            line_l = sl_lum[i]
            line_c = sl_chr[i]
            # Desk strip signature: >75% dark pixels, low chroma (neutral black/grey desk), low texture variance
            if (
                np.mean(line_l < th) > 0.75
                and float(np.median(line_c)) < 16.0
                and float(np.std(line_l)) < 18.0
            ):
                r += 1
            else:
                break
        return r

    d = {
        "L": edge_run(lum.T, chroma.T, w),
        "R": edge_run(lum.T[::-1], chroma.T[::-1], w),
        "T": edge_run(lum, chroma, h),
        "B": edge_run(lum[::-1], chroma[::-1], h),
    }
    if any(v > 3 for v in d.values()):
        bad.append(f"{p.parent.name}/{p.name}:{d}")

if bad:
    print("BAD: " + " ; ".join(bad))
    sys.exit(1)
print(f"OK ({checked} covers verified, 0 dark border strips > 3px)")
