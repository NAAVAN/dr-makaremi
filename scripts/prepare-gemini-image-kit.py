#!/usr/bin/env python3
"""
Builds the categorized upload kit inside:
  `تصاویر جلد کتابها/_آماده_برای_Gemini_Image/`
with upright, full-frame original JPEGs named with exact `<order>__<slug>__<side>.jpg`
so the user can upload them straight into Gemini Image outside Antigravity
and drop results into `4_خروجی_های_نهایی_Gemini_اینجا_قرار_گیرند/`.
"""

import os
import importlib.util
from PIL import Image, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW_DIR = os.path.join(ROOT, "تصاویر جلد کتابها")
KIT_DIR = os.path.join(RAW_DIR, "_آماده_برای_Gemini_Image")

spec = importlib.util.spec_from_file_location("rbc", os.path.join(ROOT, "scripts", "restore-book-covers.py"))
rbc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rbc)

BATCHES = {
    "1_اولویت_اول_تاری_بازتاب_نور_و_خراشیدگی": [
        (61, "le-cahier-d-aziz-chowra-makaremi", "front"),
        (53, "iran-way-out-of-deadlock", "front"),
        (52, "iran-way-out-of-deadlock", "back"),
        (48, "strategic-perspectives-future-iran", "front"),
        (62, "strategic-perspectives-future-iran", "back"),
        (58, "strategic-look-at-transition", "front"),
        (55, "strategic-look-at-transition", "back"),
        (3,  "ketab-daftar-khaterat", "front"),
        (9,  "ketab-daftar-khaterat", "back"),
        (33, "mutation-culturelle-livre-de-reference-les-haras-nationa", "front"),
        (34, "mutation-culturelle-livre-de-reference-les-haras-nationa", "back"),
        (18, "listening-differently-to-past", "front"),
    ],
    "2_اولویت_دوم_ترمیم_لبه_بریده_Outpaint": [
        (22, "ce-jardin-tu-es-en-lair", "front"),
        (23, "ce-jardin-tu-es-en-lair", "back"),
        (17, "cultural-land-of-iran", "back"),
        (24, "structure-and-psychoanalytic-diagnosis-dor", "front"),
        (51, "intro-to-reading-lacan-vol2-dor", "front"),
    ],
    "3_اختیاری_ارتقا_موزه‌ای_روی_جلدهای_هنری": [
        (1,  "regards-croises-calligraphie", "front"),
        (46, "empathies-of-a-psychoanalyst", "front"),
        (20, "lacan-foundational-lectures-1", "front"),
        (28, "commentary-on-lacan-television-2", "front"),
        (49, "how-a-lacanian-psychoanalyst-works-3", "front"),
        (42, "intro-to-reading-lacan-vol1-dor", "front"),
        (27, "oedipus-most-important-concept-nasio", "front"),
        (45, "five-lectures-on-lacan-theory-nasio", "front"),
        (12, "piano-with-four-hands", "front"),
        (10, "geography-of-vakil-bazaar-mamdali", "front"),
        (6,  "listening-differently-to-hafez", "front"),
        (8,  "another-look-at-secret-of-hafez", "front"),
        (16, "cultural-land-of-iran", "front"),
        (32, "hafez-par-hafez", "front"),
        (44, "listening-differently-in-psychoanalysis", "front"),
        (30, "television-lacan", "front"),
        (25, "pathology-of-fragmentation-death-drive", "front"),
        (35, "document-de-reference-numero-3", "front"),
    ],
}

DROP_IN_DIR = os.path.join(KIT_DIR, "4_خروجی_های_نهایی_Gemini_اینجا_قرار_گیرند")
os.makedirs(DROP_IN_DIR, exist_ok=True)


def main():
    raw_files = sorted(
        [
            f
            for f in os.listdir(RAW_DIR)
            if os.path.isfile(os.path.join(RAW_DIR, f))
            and f.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))
        ]
    )
    total = 0
    for folder, entries in BATCHES.items():
        out_dir = os.path.join(KIT_DIR, folder)
        os.makedirs(out_dir, exist_ok=True)
        for order_idx, (raw_idx, slug, side) in enumerate(entries, start=1):
            src = os.path.join(RAW_DIR, raw_files[raw_idx - 1])
            deg = rbc.VERIFIED_ROTATIONS.get(raw_idx, 0)
            with Image.open(src) as rim:
                im = ImageOps.exif_transpose(rim).convert("RGB")
                if deg:
                    im = im.rotate(deg, expand=True)
            fname = f"{order_idx:02d}__{slug}__{side}.jpg"
            im.save(os.path.join(out_dir, fname), "JPEG", quality=96)
            total += 1
    print(f"Prepared {total} categorized upright source images in: {KIT_DIR}")


if __name__ == "__main__":
    main()
