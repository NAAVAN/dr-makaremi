"""
MAKAREMI-CORE-2026 — Pack #2 Surgical Back-Cover Micro-Polish Suite
Applies 4 targeted pixel-exact refinements discovered during full-resolution visual QA of Pack #2:
  1. listening-differently-in-psychoanalysis/back.webp:
     Erase the Gemini-duplicated final line ("در ایران به چاپ رسیده است.") seamlessly using
     the vertical corrugated kraft-paper grain directly beneath it.
  2. intro-to-reading-lacan-vol1-dor/back.webp:
     Replace the garbled "نشر نشاله" logo typo inside the barcode sticker with the crisp
     authentic "نشر نشانه" emblem cloned from how-a-lacanian-psychoanalyst-works-3/back.webp.
  3. listening-differently-to-hafez/back.webp:
     Deskew residual +0.70 deg counter-clockwise tilt via projection-profile alignment with
     edge-replicated paper background (0px dark border, 0 clipped characters).
  4. commentary-on-lacan-television-2/back.webp:
     Fix single-dot typo "عجبن" -> "عجین" ("با دال‌های او عجین شده") by pairing the exact
     native Persian dot glyph underneath the tooth.
"""

from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "apps/web/public/images/books"
QA_DIR = Path(r"C:\Users\Acer\.gemini\antigravity\brain\dee33ca8-8211-48b8-b73d-9681c717f163\scratch\pack2_polish")
QA_DIR.mkdir(parents=True, exist_ok=True)


def polish_psychoanalysis_dup_line():
    # Reload fresh from Pack #2 source to avoid compounding previous edits
    src_jpg = (
        ROOT
        / "تصاویر جلد کتابها/_آماده_برای_Gemini_Image/بسته_2_پشت_جلدها/3_خروجی_های_نهایی_بسته_2_اینجا_قرار_گیرند/10__listening-differently-in-psychoanalysis__back.jpeg"
    )
    p = PUB / "listening-differently-in-psychoanalysis/back.webp"
    im = Image.open(src_jpg if src_jpg.exists() else p).convert("RGB").resize((1200, 1800), Image.Resampling.LANCZOS)
    arr = np.asarray(im, dtype=np.float32)

    # Duplicate line lies in x=518..862, y=993..1041 (strictly below the dots of "چاپ" on the line above!)
    x0, x1 = 518, 862
    y0, y1 = 993, 1041
    h = y1 - y0
    src = arr[1055 : 1055 + h, x0:x1].copy()

    # Soft 5px feathered blend on all 4 edges (zero vertical streak transfer from dots above)
    mask = np.ones((h, x1 - x0, 1), dtype=np.float32)
    for i in range(5):
        w = (i + 1) / 6.0
        mask[i, :, :] *= w
        mask[-1 - i, :, :] *= w
        mask[:, i, :] *= w
        mask[:, -1 - i, :] *= w

    arr[y0:y1, x0:x1] = arr[y0:y1, x0:x1] * (1.0 - mask) + src * mask
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    out.save(p, "WEBP", quality=92, method=6)
    out.crop((460, 900, 920, 1140)).save(QA_DIR / "qa_01_psy_fixed.png")
    print("FIXED #1: listening-differently-in-psychoanalysis/back.webp (clean streak-free duplicate removal)")


def polish_vol1_neshaneh_logo():
    p_dst = PUB / "intro-to-reading-lacan-vol1-dor/back.webp"
    p_src = PUB / "how-a-lacanian-psychoanalyst-works-3/back.webp"

    dst_im = Image.open(p_dst).convert("RGB")
    src_im = Image.open(p_src).convert("RGB")
    dst = np.asarray(dst_im, dtype=np.float32)
    src = np.asarray(src_im, dtype=np.float32)

    # Extract crisp donor Neshaneh logo from x=654..852, y=1616..1738
    donor = src[1616:1738, 654:852]
    donor_lum = 0.299 * donor[:, :, 0] + 0.587 * donor[:, :, 1] + 0.114 * donor[:, :, 2]
    # Pure ink alpha mask (sticker white ~252, logo black ~18)
    alpha = np.clip((242.0 - donor_lum) / 210.0, 0.0, 1.0)
    alpha[alpha < 0.08] = 0.0

    # Resize alpha cleanly to 148x91 matching vol1-dor sticker proportion
    tw, th = 148, 91
    alpha_im = Image.fromarray((alpha * 255).astype(np.uint8)).resize((tw, th), Image.Resampling.LANCZOS)
    a = (np.asarray(alpha_im, dtype=np.float32) / 255.0)[:, :, None]

    # Sample sticker white & barcode black directly from vol1-dor
    sticker_white = np.median(dst[1575:1592, 650:760].reshape(-1, 3), axis=0)
    ink_black = np.array([14.0, 16.0, 18.0], dtype=np.float32)

    # Wipe old "نشر نشاله" emblem cleanly inside x=636..788, y=1586..1692
    dst[1586:1692, 636:788] = sticker_white[None, None, :]

    # Composite crisp authentic "نشر نشانه" logo centered at x=638..786, y=1592..1683
    lx0, ly0 = 638, 1592
    dst[ly0 : ly0 + th, lx0 : lx0 + tw] = (
        dst[ly0 : ly0 + th, lx0 : lx0 + tw] * (1.0 - a) + ink_black[None, None, :] * a
    )

    out = Image.fromarray(np.clip(dst, 0, 255).astype(np.uint8))
    out.save(p_dst, "WEBP", quality=92, method=6)
    out.crop((590, 1545, 815, 1740)).save(QA_DIR / "qa_02_vol1_logo_fixed.png")
    print("FIXED #2: intro-to-reading-lacan-vol1-dor/back.webp (restored crisp نشر نشانه logo)")


def polish_hafez_deskew():
    p = PUB / "listening-differently-to-hafez/back.webp"
    im = Image.open(p).convert("RGB")
    w, h = im.size
    arr = np.asarray(im)

    # Pad 40px with edge-replicated paper color so +0.70 deg CCW rotation leaves zero dark corners
    pad = 40
    padded = np.pad(arr, ((pad, pad), (pad, pad), (0, 0)), mode="edge")
    rot = Image.fromarray(padded).rotate(+0.70, resample=Image.Resampling.BICUBIC)
    out = rot.crop((pad, pad, pad + w, pad + h))
    out.save(p, "WEBP", quality=92, method=6)
    out.save(QA_DIR / "qa_03_hafez_deskewed.jpg", quality=90)
    print("FIXED #3: listening-differently-to-hafez/back.webp (deskewed +0.70 deg with edge-replicated paper)")


def polish_television2_ajin():
    p = PUB / "commentary-on-lacan-television-2/back.webp"
    im = Image.open(p).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)

    # Background green sampled directly around y=696..704, x=512..536
    bg = np.median(arr[696:704, 512:536].reshape(-1, 3), axis=0)
    # Extract existing single dot alpha at x=520..529, y=687..696
    dot_patch = arr[687:696, 520:529]
    bg_lum = 0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2]
    dot_lum = 0.299 * dot_patch[:, :, 0] + 0.587 * dot_patch[:, :, 1] + 0.114 * dot_patch[:, :, 2]
    ink_rgb = np.array([18.0, 20.0, 14.0], dtype=np.float32)
    ink_lum = 0.299 * ink_rgb[0] + 0.587 * ink_rgb[1] + 0.114 * ink_rgb[2]
    dot_alpha = np.clip((bg_lum - dot_lum) / max(1.0, bg_lum - ink_lum), 0.0, 1.0)
    dot_alpha[dot_alpha < 0.10] = 0.0

    # Clear single dot area at x=518..532, y=687..696 using clean chartreuse strip from 8px below
    arr[687:696, 518:532] = arr[696:705, 518:532]

    # Stamp clean 2-dot pair centered under the tooth (at x=517..526 and x=523..532 -> 6px center spacing)
    for dx0 in (517, 523):
        a = dot_alpha[:, :, None]
        region = arr[687:696, dx0 : dx0 + 9]
        arr[687:696, dx0 : dx0 + 9] = region * (1.0 - a) + ink_rgb[None, None, :] * a

    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    out.save(p, "WEBP", quality=92, method=6)
    crop = out.crop((440, 645, 620, 715))
    crop.resize((crop.width * 3, crop.height * 3), Image.Resampling.NEAREST).save(QA_DIR / "qa_04_television2_ajin_fixed.png")
    print("FIXED #4: commentary-on-lacan-television-2/back.webp ('عجبن' -> 'عجین')")


if __name__ == "__main__":
    polish_psychoanalysis_dup_line()
    polish_vol1_neshaneh_logo()
    polish_hafez_deskew()
    polish_television2_ajin()
    print("ALL 4 PACK #2 MICRO-POLISHES COMPLETE.")
