#!/usr/bin/env python3
"""
MAKAREMI-CORE-2026 — Zero-Token Drop-In Importer for Externally Restored Gemini Image Covers

Reads any PNG/JPG/WebP saved into:
  `تصاویر جلد کتابها/_آماده_برای_Gemini_Image/4_خروجی_های_نهایی_Gemini_اینجا_قرار_گیرند/`
with filenames following `<optional_number__><slug>__<side>.(png|jpg|jpeg|webp)`
(e.g. `01__le-cahier-d-aziz-chowra-makaremi__front.png` or `lacan-seminar-3-psychoses__front.png`),
converts them cleanly to production WebP inside `apps/web/public/images/books/<slug>/<side>.webp`,
regenerates color-matched `spine-bg.webp` if the book has no real spine photo, and updates
`apps/web/public/images/books/restored-covers-manifest.json`.
"""

import os
import re
import json
import importlib.util
from PIL import Image, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DROP_IN_DIR = os.path.join(
    ROOT,
    "تصاویر جلد کتابها",
    "_آماده_برای_Gemini_Image",
    "4_خروجی_های_نهایی_Gemini_اینجا_قرار_گیرند",
)
PUBLIC_BOOKS_DIR = os.path.join(ROOT, "apps", "web", "public", "images", "books")
MANIFEST_PATH = os.path.join(PUBLIC_BOOKS_DIR, "restored-covers-manifest.json")

spec = importlib.util.spec_from_file_location("rbc", os.path.join(ROOT, "scripts", "restore-book-covers.py"))
rbc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rbc)

FNAME_RE = re.compile(
    r"^(?:\d+__)?([a-z0-9-]+)__(front|back|spine|front-[a-z0-9-]+|back-[a-z0-9-]+)\.(png|jpe?g|webp)$",
    re.IGNORECASE,
)

LANDSCAPE_SLUGS = {"regards-croises-calligraphie"}
LTR_SLUGS = {
    "regards-croises-calligraphie",
    "hafez-par-hafez",
    "ce-jardin-tu-es-en-lair",
    "mutation-culturelle-livre-de-reference-les-haras-nationa",
    "mutation-culturelle-livre-de-reference2-les-haras-nation",
    "document-de-reference-numero-3",
    "le-cahier-d-aziz-chowra-makaremi",
    "le-langage-des-oiseaux-projet-d-installation",
    "sexologie-et-ecoute-psychanalytique",
    "nouvel-entendement-recueil-darticles",
    "experience-de-mise-en-place-du-pilotage-strategique-hn",
}


def main():
    if not os.path.isdir(DROP_IN_DIR):
        print(f"Drop-in folder not found: {DROP_IN_DIR}")
        return

    manifest = json.load(open(MANIFEST_PATH, "r", encoding="utf-8")) if os.path.exists(MANIFEST_PATH) else {}
    files = sorted(os.listdir(DROP_IN_DIR))
    imported = 0

    for fn in files:
        m = FNAME_RE.match(fn)
        if not m:
            continue
        slug, side, _ext = m.group(1).lower(), m.group(2).lower(), m.group(3)
        src_path = os.path.join(DROP_IN_DIR, fn)
        bdir = os.path.join(PUBLIC_BOOKS_DIR, slug)
        os.makedirs(bdir, exist_ok=True)

        with Image.open(src_path) as rim:
            im = ImageOps.exif_transpose(rim).convert("RGB")
            if side == "spine":
                target = (220, 1800)
            elif slug in LANDSCAPE_SLUGS:
                target = (1600, 1150)
            else:
                target = (1200, 1800)
            im = im.resize(target, Image.Resampling.LANCZOS)

        out_path = os.path.join(bdir, f"{side}.webp")
        im.save(out_path, "WEBP", quality=90, method=6)
        rel_url = f"/images/books/{slug}/{side}.webp"

        entry = manifest.setdefault(
            slug,
            {"frontUrl": None, "backUrl": None, "spineUrl": None, "hasRealSpine": False, "editions": []},
        )
        if side == "front":
            entry["frontUrl"] = rel_url
        elif side == "back":
            entry["backUrl"] = rel_url
        elif side == "spine":
            entry["spineUrl"] = rel_url
            entry["hasRealSpine"] = True
        else:
            # Edition variant e.g. front-harmattan-paris
            ed_kind, ed_id = side.split("-", 1)
            for ed in entry.get("editions", []):
                if ed.get("id") == ed_id:
                    ed[f"{ed_kind}Url"] = rel_url

        # Refresh synthetic hinge spine if no real photographed spine exists
        if not entry.get("hasRealSpine") and side in ("front", "back"):
            fp = os.path.join(bdir, "front.webp")
            bp = os.path.join(bdir, "back.webp")
            f_im = Image.open(fp).convert("RGB") if os.path.exists(fp) else None
            b_im = Image.open(bp).convert("RGB") if os.path.exists(bp) else None
            if f_im or b_im:
                sp_im = rbc.synthesize_seamless_spine_strip(f_im or b_im, b_im, slug not in LTR_SLUGS)
                sp_im.save(os.path.join(bdir, "spine-bg.webp"), "WEBP", quality=88, method=6)
                entry["spineUrl"] = f"/images/books/{slug}/spine-bg.webp"

        print(f"IMPORTED: {fn} -> {rel_url} ({target[0]}x{target[1]})")
        imported += 1

    if imported > 0:
        with open(MANIFEST_PATH, "w", encoding="utf-8") as mf:
            json.dump(manifest, mf, ensure_ascii=False, indent=2)
    print(f"DONE: {imported} Gemini-restored book cover textures imported into Digital Library.")


if __name__ == "__main__":
    main()
