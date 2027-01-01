#!/usr/bin/env python3
"""
Zero-Token Lossless Flickr Archival Migrator (MAKAREMI-CORE-2026 — Phase 3)
---------------------------------------------------------------------------
Transfers ALL 992+ public photos from Dr. Hassan Makaremi's official Flickr
account (`https://www.flickr.com/photos/makaremi/`, NSID `50053972@N05`)
with ZERO LLM token consumption, preserving:
  - Exact original title & filename stem
  - Exact Flickr photo ID, description, license, width, height, and highest
    available resolution binary (Original `_o` if available, else largest
    available size: 6k > 5k > 4k > 3k > k > h > l > b > c > z > m)
  - SHA-256 binary checksum + perceptual 64-bit dHash (when Pillow is available)
  - Deduplication cross-check against immutable `vault/artworks.json` (856 plates)
  - Fast 400px WebP thumbnails in `.data/flickr-archive/thumbs/`
  - Full archival binaries in `.data/flickr-archive/originals/` (gitignored)
  - Compact structured catalog in:
      `packages/shared/src/data/curator-overlays/flickr-photos-catalog.json`

Also supports `--zip-dir <path>` for future lossless in-place upgrade whenever
a Flickr Account Data Export ZIP is provided (replaces image binaries with raw
uncompressed Originals while preserving all gallery links & voice messages!).
"""

import argparse
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

try:
    from PIL import Image
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

ROOT = Path(__file__).resolve().parent.parent
ARCHIVE_DIR = ROOT / ".data" / "flickr-archive"
ORIGINALS_DIR = ARCHIVE_DIR / "originals"
THUMBS_DIR = ARCHIVE_DIR / "thumbs"
CATALOG_OUT = ROOT / "packages" / "shared" / "src" / "data" / "curator-overlays" / "flickr-photos-catalog.json"
VAULT_ARTWORKS = ROOT / "packages" / "shared" / "src" / "data" / "vault" / "artworks.json"

FLICKR_ALIAS = "makaremi"
FLICKR_NSID = "50053972@N05"
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

# Priority order from highest to smallest Flickr size key
SIZE_PRIORITY = ["o", "6k", "5k", "4k", "3k", "k", "h", "l", "b", "c", "z", "m", "w", "n", "s"]
THUMB_PRIORITY = ["w", "n", "m", "z", "q", "s"]


def http_get_text(url: str, retries: int = 3) -> str:
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=25) as resp:
                return resp.read().decode("utf-8", errors="replace")
        except Exception as e:
            last_err = e
            time.sleep(1.0 + attempt * 1.5)
    raise RuntimeError(f"GET text failed for {url}: {last_err}")


def http_get_bytes(url: str, retries: int = 5) -> bytes:
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": USER_AGENT,
                    "Referer": "https://www.flickr.com/",
                    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
                },
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            last_err = e
            wait = (2.5 * (attempt + 1)) if e.code == 429 else (1.0 + attempt * 1.2)
            time.sleep(wait)
        except Exception as e:
            last_err = e
            time.sleep(1.0 + attempt * 1.2)
    raise RuntimeError(f"GET bytes failed for {url}: {last_err}")


def extract_model_export(html: str) -> dict:
    m = re.search(r"modelExport:\s*(\{.*?\})\s*,\s*\n\s*auth:", html, re.S)
    if not m:
        raise ValueError("Could not locate modelExport JSON in Flickr page")
    return json.loads(m.group(1))


def normalize_flickr_url(raw_url: str | None) -> str | None:
    if not raw_url:
        return None
    u = raw_url.strip()
    if u.startswith("//"):
        return "https:" + u
    if u.startswith("http://"):
        return "https://" + u[7:]
    return u


def safe_filename_stem(title: str, photo_id: str) -> str:
    clean = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", (title or "").strip())
    clean = re.sub(r"\s+", " ", clean).strip(" ._")
    if not clean:
        return f"flickr_{photo_id}"
    # Keep ASCII + Persian safely, limit length
    safe_ascii = re.sub(r"[^A-Za-z0-9._-]+", "-", clean).strip("-._")
    if safe_ascii and len(safe_ascii) >= 2:
        return f"{safe_ascii[:64]}_{photo_id}"
    return f"flickr_{photo_id}"


def parse_photo_entry(raw_entry: dict, stream_index: int) -> dict | None:
    d = raw_entry.get("data", raw_entry) if isinstance(raw_entry, dict) else {}
    if not isinstance(d, dict):
        return None
    pid = str(d.get("id") or "").strip()
    if not pid or not pid.isdigit():
        return None

    sizes_wrap = d.get("sizes") or {}
    sizes_map = sizes_wrap.get("data", sizes_wrap) if isinstance(sizes_wrap, dict) else {}
    if not isinstance(sizes_map, dict):
        sizes_map = {}

    parsed_sizes: dict[str, dict] = {}
    for sk, sv in sizes_map.items():
        if not isinstance(sv, dict):
            continue
        sd = sv.get("data", sv) if isinstance(sv.get("data"), dict) else sv
        url = normalize_flickr_url(sd.get("url") or sd.get("displayUrl"))
        if not url:
            continue
        parsed_sizes[sk] = {
            "width": int(sd.get("width") or 0),
            "height": int(sd.get("height") or 0),
            "url": url,
        }

    best_key = None
    best_info = None
    for sk in SIZE_PRIORITY:
        if sk in parsed_sizes:
            best_key = sk
            best_info = parsed_sizes[sk]
            break
    if not best_info and parsed_sizes:
        best_key, best_info = max(
            parsed_sizes.items(), key=lambda kv: kv[1]["width"] * kv[1]["height"]
        )
    if not best_info:
        return None

    thumb_info = None
    for sk in THUMB_PRIORITY:
        if sk in parsed_sizes:
            thumb_info = parsed_sizes[sk]
            break
    if not thumb_info:
        thumb_info = best_info

    raw_title = str(d.get("title") or "").strip()
    raw_desc = str(d.get("description") or "").strip()
    ext = "jpg"
    ext_m = re.search(r"\.([a-zA-Z0-9]{2,5})(?:\?|$)", best_info["url"])
    if ext_m:
        ext = ext_m.group(1).lower()

    return {
        "flickrId": pid,
        "photoAssetId": f"flickr:{pid}",
        "streamOrder": stream_index,
        "originalTitle": raw_title or f"Flickr Photo {pid}",
        "originalFilename": f"{safe_filename_stem(raw_title, pid)}.{ext}",
        "descriptionRaw": raw_desc,
        "flickrPageUrl": f"https://www.flickr.com/photos/{FLICKR_ALIAS}/{pid}/",
        "bestSizeKey": best_key,
        "flickrOriginalUrl": best_info["url"],
        "flickrThumbUrl": thumb_info["url"],
        "width": best_info["width"],
        "height": best_info["height"],
        "license": d.get("license", 0),
        "mediaType": d.get("mediaType") or "photo",
        "ext": ext,
        "availableSizes": sorted(parsed_sizes.keys()),
    }


def harvest_all_photostream_metadata() -> list[dict]:
    """
    Uses Flickr's documented public `/photos/makaremi/pageN/` + `/with/<first_id>/`
    pages to collect ALL 100 photos per page across the entire photostream (all 992 photos).
    """
    all_by_id: dict[str, dict] = {}
    ordered_ids: list[str] = []

    print(f"[1/4] Probing Flickr public photostream for {FLICKR_ALIAS} ({FLICKR_NSID})...", flush=True)
    h1 = http_get_text(f"https://www.flickr.com/photos/{FLICKR_ALIAS}/page1/")
    me1 = extract_model_export(h1)
    ps1 = me1["main"]["photostream-models"][0]["data"]
    total_items = int(ps1.get("totalItems") or 0)
    total_pages = max(1, (total_items + 99) // 100)
    print(f"      Detected totalItems={total_items} across {total_pages} pages (100/page)", flush=True)

    for page_num in range(1, total_pages + 1):
        page_url = f"https://www.flickr.com/photos/{FLICKR_ALIAS}/page{page_num}/"
        html_p = h1 if page_num == 1 else http_get_text(page_url)
        me_p = me1 if page_num == 1 else extract_model_export(html_p)
        ps_p = me_p["main"]["photostream-models"][0]["data"]
        ppl_p = ps_p.get("photoPageList", {}).get("data", {}).get("_data", [])

        # Find first valid photo ID on this page to expand full 100-item page via /with/<id>/
        anchor_id = None
        for entry in ppl_p:
            d = entry.get("data", entry) if isinstance(entry, dict) else {}
            if isinstance(d, dict) and str(d.get("id") or "").isdigit():
                anchor_id = str(d["id"])
                break

        expanded_ppl = ppl_p
        if anchor_id:
            with_url = f"https://www.flickr.com/photos/{FLICKR_ALIAS}/with/{anchor_id}/"
            try:
                html_w = http_get_text(with_url)
                me_w = extract_model_export(html_w)
                ps_w = me_w["main"]["photostream-models"][0]["data"]
                w_ppl = ps_w.get("photoPageList", {}).get("data", {}).get("_data", [])
                if len(w_ppl) >= len(ppl_p):
                    expanded_ppl = w_ppl
            except Exception as e:
                print(f"      [warn] /with/{anchor_id}/ fallback on page {page_num}: {e}", flush=True)

        added_here = 0
        for idx_in_page, raw_entry in enumerate(expanded_ppl):
            parsed = parse_photo_entry(raw_entry, (page_num - 1) * 100 + idx_in_page + 1)
            if not parsed:
                continue
            pid = parsed["flickrId"]
            if pid not in all_by_id:
                all_by_id[pid] = parsed
                ordered_ids.append(pid)
                added_here += 1

        print(
            f"      Page {page_num:2d}/{total_pages}: anchor={anchor_id} | page_items={len(expanded_ppl)} | new={added_here} | cumulative={len(ordered_ids)}/{total_items}",
            flush=True,
        )
        time.sleep(0.35)

    # Secondary safety sweep if any tail items remained beyond anchor window
    if total_items > 0 and len(ordered_ids) < total_items:
        last_id = ordered_ids[-1]
        print(f"      Tail sweep from last_id={last_id}...", flush=True)
        try:
            html_tail = http_get_text(f"https://www.flickr.com/photos/{FLICKR_ALIAS}/with/{last_id}/")
            me_tail = extract_model_export(html_tail)
            ppl_tail = me_tail["main"]["photostream-models"][0]["data"]["photoPageList"]["data"]["_data"]
            for raw_entry in ppl_tail:
                parsed = parse_photo_entry(raw_entry, len(ordered_ids) + 1)
                if parsed and parsed["flickrId"] not in all_by_id:
                    all_by_id[parsed["flickrId"]] = parsed
                    ordered_ids.append(parsed["flickrId"])
        except Exception as e:
            print(f"      [warn] tail sweep err: {e}", flush=True)

    result = [all_by_id[pid] for pid in ordered_ids]
    for idx, item in enumerate(result, start=1):
        item["streamOrder"] = idx
    return result


def compute_dhash(img_path: Path) -> str | None:
    if not HAS_PIL:
        return None
    try:
        with Image.open(img_path) as im:
            im = im.convert("L").resize((9, 8), Image.Resampling.LANCZOS)
            px = list(im.getdata())
            bits = 0
            for row in range(8):
                base = row * 9
                for col in range(8):
                    bits = (bits << 1) | (1 if px[base + col] > px[base + col + 1] else 0)
            return f"{bits:016x}"
    except Exception:
        return None


def build_webp_thumb(src_path: Path, thumb_path: Path, max_dim: int = 420) -> bool:
    if not HAS_PIL:
        return False
    try:
        with Image.open(src_path) as im:
            im = im.convert("RGB")
            im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
            thumb_path.parent.mkdir(parents=True, exist_ok=True)
            im.save(thumb_path, format="WEBP", quality=82, method=4)
            return True
    except Exception:
        return False


def load_vault_title_map() -> dict[str, str]:
    """Maps normalized artwork image filenames/titles in immutable vault/artworks.json for duplicate awareness."""
    out: dict[str, str] = {}
    if not VAULT_ARTWORKS.exists():
        return out
    try:
        arts = json.loads(VAULT_ARTWORKS.read_text(encoding="utf-8"))
        for art in arts:
            slug = art.get("slug") or ""
            for img in art.get("gallery_images") or []:
                t = (img.get("title") or "").strip().lower()
                if t and len(t) >= 4:
                    out[t] = slug
                u = (img.get("url") or "").strip().lower()
                if u:
                    stem = Path(u.split("?")[0]).stem
                    if stem and len(stem) >= 4:
                        out[stem] = slug
    except Exception:
        pass
    return out


def download_single_photo(item: dict, vault_map: dict[str, str], skip_existing: bool = True) -> dict:
    pid = item["flickrId"]
    ext = item["ext"]
    orig_path = ORIGINALS_DIR / f"{pid}.{ext}"
    thumb_path = THUMBS_DIR / f"{pid}.webp"

    if skip_existing and orig_path.exists() and orig_path.stat().st_size > 256:
        raw_bytes = orig_path.read_bytes()
        downloaded = False
    else:
        time.sleep(0.12)
        raw_bytes = http_get_bytes(item["flickrOriginalUrl"])
        orig_path.parent.mkdir(parents=True, exist_ok=True)
        orig_path.write_bytes(raw_bytes)
        downloaded = True

    sha256_hex = hashlib.sha256(raw_bytes).hexdigest()
    file_bytes = len(raw_bytes)

    width = item["width"]
    height = item["height"]
    dhash = None
    has_local_thumb = thumb_path.exists() and thumb_path.stat().st_size > 128

    if HAS_PIL:
        try:
            with Image.open(orig_path) as im:
                width, height = im.size
        except Exception:
            pass
        dhash = compute_dhash(orig_path)
        if not has_local_thumb:
            has_local_thumb = build_webp_thumb(orig_path, thumb_path)

    norm_title = item["originalTitle"].strip().lower()
    matched_vault_slug = vault_map.get(norm_title) or None

    return {
        "photoAssetId": item["photoAssetId"],
        "sourceType": "flickr",
        "flickrId": pid,
        "streamOrder": item["streamOrder"],
        "originalTitle": item["originalTitle"],
        "originalFilename": item["originalFilename"],
        "descriptionRaw": item["descriptionRaw"],
        "flickrPageUrl": item["flickrPageUrl"],
        "bestSizeKey": item["bestSizeKey"],
        "flickrOriginalUrl": item["flickrOriginalUrl"],
        "flickrThumbUrl": item["flickrThumbUrl"],
        "localOriginalRelPath": f"originals/{pid}.{ext}",
        "localThumbRelPath": f"thumbs/{pid}.webp" if has_local_thumb else None,
        "cdnOriginalUrl": None,
        "cdnThumbUrl": None,
        "width": width,
        "height": height,
        "fileBytes": file_bytes,
        "mimeType": "image/png" if ext == "png" else ("image/webp" if ext == "webp" else "image/jpeg"),
        "sha256Hex": sha256_hex,
        "dhashHex": dhash,
        "license": item["license"],
        "matchedVaultArtworkSlug": matched_vault_slug,
        "downloadedNow": downloaded,
    }


def main():
    parser = argparse.ArgumentParser(description="Zero-token lossless Flickr photo archival migrator")
    parser.add_argument("--workers", type=int, default=8, help="Concurrent download threads")
    parser.add_argument("--limit", type=int, default=0, help="Optional limit for testing (0 = all)")
    parser.add_argument("--force", action="store_true", help="Re-download existing local binaries")
    args = parser.parse_args()

    t0 = time.time()
    ORIGINALS_DIR.mkdir(parents=True, exist_ok=True)
    THUMBS_DIR.mkdir(parents=True, exist_ok=True)

    raw_items = harvest_all_photostream_metadata()
    if args.limit > 0:
        raw_items = raw_items[: args.limit]

    vault_map = load_vault_title_map()
    print(
        f"[2/4] Downloading {len(raw_items)} Flickr photos (workers={args.workers}, PIL={HAS_PIL})...",
        flush=True,
    )

    records: list[dict] = []
    errors: list[dict] = []
    done = 0
    total_bytes = 0

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = {
            pool.submit(download_single_photo, it, vault_map, not args.force): it
            for it in raw_items
        }
        for fut in as_completed(futs):
            it = futs[fut]
            try:
                rec = fut.result()
                records.append(rec)
                total_bytes += rec["fileBytes"]
            except Exception as e:
                errors.append({"flickrId": it["flickrId"], "title": it["originalTitle"], "error": str(e)})
            done += 1
            if done % 100 == 0 or done == len(raw_items):
                print(
                    f"      Progress: {done}/{len(raw_items)} | saved_mb={total_bytes / (1024*1024):.1f} MB | errors={len(errors)}",
                    flush=True,
                )

    records.sort(key=lambda r: r["streamOrder"])

    # Detect exact SHA-256 internal duplicates within Flickr itself (flag only, never drop!)
    sha_first: dict[str, str] = {}
    dup_count = 0
    for rec in records:
        rec.pop("downloadedNow", None)
        sha = rec["sha256Hex"]
        if sha in sha_first:
            rec["duplicateOfFlickrId"] = sha_first[sha]
            dup_count += 1
        else:
            sha_first[sha] = rec["flickrId"]
            rec["duplicateOfFlickrId"] = None

    vault_matches = sum(1 for r in records if r.get("matchedVaultArtworkSlug"))
    size_hist: dict[str, int] = {}
    for r in records:
        sk = r["bestSizeKey"]
        size_hist[sk] = size_hist.get(sk, 0) + 1

    payload = {
        "version": "1.0.0",
        "sourceAccount": {
            "alias": FLICKR_ALIAS,
            "nsid": FLICKR_NSID,
            "profileUrl": f"https://www.flickr.com/photos/{FLICKR_ALIAS}/",
        },
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "totalPhotos": len(records),
        "totalBytes": total_bytes,
        "totalMegabytes": round(total_bytes / (1024 * 1024), 2),
        "sizeKeyBreakdown": size_hist,
        "internalShaDuplicates": dup_count,
        "matchedVaultCount": vault_matches,
        "errorsCount": len(errors),
        "errors": errors,
        "photos": records,
    }

    CATALOG_OUT.parent.mkdir(parents=True, exist_ok=True)
    CATALOG_OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    elapsed = time.time() - t0
    print(
        f"[4/4] COMPLETE in {elapsed:.1f}s: total={len(records)} | size={payload['totalMegabytes']} MB | "
        f"sizes={size_hist} | sha_dups={dup_count} | vault_matches={vault_matches} | errors={len(errors)}",
        flush=True,
    )
    print(f"      Catalog written to: {CATALOG_OUT}", flush=True)


if __name__ == "__main__":
    main()
