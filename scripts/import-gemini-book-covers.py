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
import sys
import json
import argparse
import importlib.util
from PIL import Image, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DEFAULT_DROP_IN_DIR = os.path.join(
    ROOT,
    "تصاویر جلد کتابها",
    "_آماده_برای_Gemini_Image",
    "4_خروجی_های_نهایی_Gemini_اینجا_قرار_گیرند",
)
PACK2_DROP_IN_DIR = os.path.join(
    ROOT,
    "تصاویر جلد کتابها",
    "_آماده_برای_Gemini_Image",
    "بسته_2_پشت_جلدها",
    "3_خروجی_های_نهایی_بسته_2_اینجا_قرار_گیرند",
)
PACK3_DROP_IN_DIR = os.path.join(
    ROOT,
    "تصاویر جلد کتابها",
    "_آماده_برای_Gemini_Image",
    "بسته_3_واتساپ",
    "2_خروجی_های_نهایی_بسته_3_اینجا_قرار_گیرند",
)
PUBLIC_BOOKS_DIR = os.path.join(ROOT, "apps", "web", "public", "images", "books")
MANIFEST_PATH = os.path.join(PUBLIC_BOOKS_DIR, "restored-covers-manifest.json")

spec = importlib.util.spec_from_file_location("rbc", os.path.join(ROOT, "scripts", "restore-book-covers.py"))
rbc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rbc)

FNAME_RE = re.compile(
    r"^(?:\d+__)?([a-z0-9-]+)__(front|back|spine|front-[a-z0-9-]+|back-[a-z0-9-]+)(?:\.png)?\.(png|jpe?g|webp)$",
    re.IGNORECASE,
)

# Prefer sticker-free clean variants when both exist in the drop-in folder
PACK2_PREFERRED_OVERRIDES = {
    ("le-cahier-d-aziz-chowra-makaremi", "back"): "05__le-cahier-d-aziz-chowra-makaremi__back. قطع جیبی.jpeg",
}


def make_pure_spine_bg(front_im, back_im, is_rtl):
    """Synthesize a pure, text-free, cylindrical-shaded binding cloth spine texture."""
    import numpy as np
    samples = []
    if front_im is not None:
        arr = np.asarray(front_im.convert("RGB"), dtype=np.float32)
        w = arr.shape[1]
        # Binding edge of front cover: right edge for RTL, left edge for LTR (outer 3.5% strip)
        strip = arr[:, int(w * 0.965) :] if is_rtl else arr[:, : int(w * 0.035)]
        samples.append(strip.reshape(-1, 3))
    if back_im is not None:
        arr = np.asarray(back_im.convert("RGB"), dtype=np.float32)
        w = arr.shape[1]
        # Binding edge of back cover: left edge for RTL, right edge for LTR (outer 3.5% strip)
        strip = arr[:, : int(w * 0.035)] if is_rtl else arr[:, int(w * 0.965) :]
        samples.append(strip.reshape(-1, 3))
    merged = np.concatenate(samples, axis=0)
    base_rgb = np.median(merged, axis=0)
    h, sw = 1800, 180
    x = np.linspace(-1.0, 1.0, sw)[None, :, None]
    shade = 0.86 + 0.14 * np.cos(x * 1.15)
    canvas = np.clip(base_rgb[None, None, :] * shade, 0, 255)
    # Subtle linen micro-grain
    rng = np.random.default_rng(42)
    grain = rng.normal(0, 1.8, (h, sw, 1))
    canvas = np.clip(canvas + grain, 0, 255).astype(np.uint8)
    return Image.fromarray(canvas)

QA_DIR = r"C:\Users\Acer\.gemini\antigravity\brain\dee33ca8-8211-48b8-b73d-9681c717f163\scratch\gemini_qa"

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
    parser = argparse.ArgumentParser(description="Import Gemini-restored book covers into Digital Library.")
    parser.add_argument("--dir", default=None, help="Custom drop-in folder containing Gemini outputs")
    parser.add_argument("--pack2", action="store_true", help="Import from Phase 4 Pack #2 back-cover drop-in folder")
    parser.add_argument("--pack3", action="store_true", help="Import from Pack #3 WhatsApp drop-in folder")
    args = parser.parse_args()

    drop_in_dir = args.dir or (
        PACK3_DROP_IN_DIR if args.pack3 else PACK2_DROP_IN_DIR if args.pack2 else DEFAULT_DROP_IN_DIR
    )
    if not os.path.isdir(drop_in_dir):
        print(f"Drop-in folder not found: {drop_in_dir}")
        return

    manifest = json.load(open(MANIFEST_PATH, "r", encoding="utf-8")) if os.path.exists(MANIFEST_PATH) else {}
    files = sorted(os.listdir(drop_in_dir))
    imported = 0
    qa_items = []
    os.makedirs(QA_DIR, exist_ok=True)

    for fn in files:
        m = FNAME_RE.match(fn)
        if not m:
            # Allow explicitly preferred override filenames (e.g., sticker-free pocket variant)
            matched_override = None
            for (o_slug, o_side), o_fn in PACK2_PREFERRED_OVERRIDES.items():
                if fn == o_fn:
                    matched_override = (o_slug, o_side)
                    break
            if not matched_override:
                print(f"SKIPPED (unmatched pattern): {fn}")
                continue
            slug, side = matched_override
        else:
            slug, side, _ext = m.group(1).lower(), m.group(2).lower(), m.group(3)
            # Skip non-preferred file if preferred clean override exists in same folder
            pref = PACK2_PREFERRED_OVERRIDES.get((slug, side))
            if pref and os.path.exists(os.path.join(drop_in_dir, pref)) and fn != pref:
                print(f"SKIPPED (superseded by clean variant '{pref}'): {fn}")
                continue
        src_path = os.path.join(drop_in_dir, fn)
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
        qa_items.append((f"{slug[:24]} [{side}]", im.copy()))

        # Keep multi-edition covers synced with default book front/back covers
        if slug == "piano-with-four-hands" and side == "front":
            im.save(os.path.join(bdir, "front-gardoon-berlin.webp"), "WEBP", quality=90, method=6)
        elif slug == "piano-with-four-hands" and side == "back-gardoon-berlin":
            im.save(os.path.join(bdir, "back.webp"), "WEBP", quality=90, method=6)
            entry_sync = manifest.setdefault(
                slug,
                {"frontUrl": None, "backUrl": None, "spineUrl": None, "hasRealSpine": False, "editions": []},
            )
            entry_sync["backUrl"] = "/images/books/piano-with-four-hands/back.webp"
        elif slug == "inevitable-escape-thirty-narratives" and side == "front-fa-vol1":
            im.save(os.path.join(bdir, "front.webp"), "WEBP", quality=90, method=6)
            entry_sync = manifest.setdefault(
                slug,
                {"frontUrl": None, "backUrl": None, "spineUrl": None, "hasRealSpine": False, "editions": []},
            )
            entry_sync["frontUrl"] = "/images/books/inevitable-escape-thirty-narratives/front.webp"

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
            ed_kind, ed_id = side.split("-", 1)
            matched_ed = None
            for ed in entry.get("editions", []):
                if ed.get("id") == ed_id:
                    matched_ed = ed
                    break
            if matched_ed is None:
                matched_ed = {"id": ed_id, "frontUrl": None, "backUrl": None, "spineUrl": None}
                entry.setdefault("editions", []).append(matched_ed)
            matched_ed[f"{ed_kind}Url"] = rel_url

        if not entry.get("hasRealSpine") and side in ("front", "back", "back-gardoon-berlin", "front-fa-vol1"):
            fp = os.path.join(bdir, "front.webp")
            bp = os.path.join(bdir, "back.webp")
            f_im = Image.open(fp).convert("RGB") if os.path.exists(fp) else None
            b_im = Image.open(bp).convert("RGB") if os.path.exists(bp) else None
            if f_im or b_im:
                sp_im = make_pure_spine_bg(f_im, b_im, slug not in LTR_SLUGS)
                sp_im.save(os.path.join(bdir, "spine-bg.webp"), "WEBP", quality=88, method=6)
                entry["spineUrl"] = f"/images/books/{slug}/spine-bg.webp"

        print(f"IMPORTED: {fn} -> {rel_url} ({target[0]}x{target[1]})")
        imported += 1

    if imported > 0:
        with open(MANIFEST_PATH, "w", encoding="utf-8") as mf:
            json.dump(manifest, mf, ensure_ascii=False, indent=2)
        import math
        from PIL import ImageDraw
        per_sheet, cols = 20, 5
        cw, ch, lh = 440, 660, 36
        for s_i in range(math.ceil(len(qa_items) / per_sheet)):
            batch = qa_items[s_i * per_sheet : (s_i + 1) * per_sheet]
            rows = math.ceil(len(batch) / cols)
            canvas = Image.new("RGB", (cols * cw, rows * (ch + lh)), (20, 22, 28))
            dr = ImageDraw.Draw(canvas)
            for bi, (lbl, img) in enumerate(batch):
                r, c = bi // cols, bi % cols
                x0, y0 = c * cw, r * (ch + lh)
                dr.rectangle([x0 + 2, y0 + 2, x0 + cw - 2, y0 + lh - 2], fill=(38, 52, 68))
                dr.text((x0 + 8, y0 + 10), lbl, fill=(255, 235, 130))
                th = img.copy()
                th.thumbnail((cw - 16, ch - 16), Image.Resampling.LANCZOS)
                ox = x0 + (cw - th.size[0]) // 2
                oy = y0 + lh + (ch - th.size[1]) // 2
                canvas.paste(th, (ox, oy))
            sp = os.path.join(QA_DIR, f"gemini_qa_{s_i + 1}.jpg")
            canvas.save(sp, quality=90)
            print("GEMINI_QA_SHEET:", sp)
    print(f"DONE: {imported} Gemini-restored book cover textures imported into Digital Library.")


if __name__ == "__main__":
    main()
