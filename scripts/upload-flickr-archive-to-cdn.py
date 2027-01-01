#!/usr/bin/env python3
"""
One-Command Future CDN Promoter for Flickr Archive (Cloudflare R2 or Vercel Blob)
---------------------------------------------------------------------------------
Run this anytime AFTER migrating to Dr. Makaremi's independent Vercel / R2 account:

  # Option 1: Cloudflare R2 (S3-compatible)
  # Requires env: R2_ENDPOINT_URL, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_BASE_URL
  python scripts/upload-flickr-archive-to-cdn.py --target r2

  # Option 2: Vercel Blob Store
  # Requires env: BLOB_READ_WRITE_TOKEN
  python scripts/upload-flickr-archive-to-cdn.py --target vercel-blob

Updates `cdnOriginalUrl` and `cdnThumbUrl` in `flickr-photos-catalog.json` cleanly
with ZERO changes to gallery links, photoAssetIds, or voice messages.
"""

import argparse
import json
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ARCHIVE_DIR = ROOT / ".data" / "flickr-archive"
CATALOG_PATH = ROOT / "packages" / "shared" / "src" / "data" / "curator-overlays" / "flickr-photos-catalog.json"


def upload_vercel_blob(local_path: Path, remote_key: str, mime: str, token: str) -> str:
    req = urllib.request.Request(
        f"https://blob.vercel-storage.com/{remote_key}",
        data=local_path.read_bytes(),
        method="PUT",
        headers={
            "Authorization": f"Bearer {token}",
            "x-api-version": "7",
            "x-content-type": mime,
            "x-add-random-suffix": "0",
            "x-cache-control-max-age": "31536000",
        },
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
        return payload["url"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", choices=["r2", "vercel-blob"], required=True)
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()

    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    photos = catalog.get("photos", [])
    print(f"Promoting {len(photos)} Flickr archive assets to {args.target}...", flush=True)

    if args.target == "vercel-blob":
        token = os.environ.get("BLOB_READ_WRITE_TOKEN", "").strip()
        if not token:
            raise SystemExit("ERROR: BLOB_READ_WRITE_TOKEN is not set.")

        def work_blob(p: dict):
            if p.get("cdnOriginalUrl") and p.get("cdnThumbUrl"):
                return p
            orig_file = ARCHIVE_DIR / p["localOriginalRelPath"]
            if orig_file.exists():
                p["cdnOriginalUrl"] = upload_vercel_blob(
                    orig_file,
                    f"flickr/{p['localOriginalRelPath']}",
                    p.get("mimeType") or "image/jpeg",
                    token,
                )
            if p.get("localThumbRelPath"):
                thumb_file = ARCHIVE_DIR / p["localThumbRelPath"]
                if thumb_file.exists():
                    p["cdnThumbUrl"] = upload_vercel_blob(
                        thumb_file,
                        f"flickr/{p['localThumbRelPath']}",
                        "image/webp",
                        token,
                    )
            return p

        done = 0
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            futs = [pool.submit(work_blob, p) for p in photos]
            for fut in as_completed(futs):
                fut.result()
                done += 1
                if done % 50 == 0 or done == len(photos):
                    print(f"  Uploaded {done}/{len(photos)}", flush=True)

    elif args.target == "r2":
        import boto3  # pip install boto3

        endpoint = os.environ["R2_ENDPOINT_URL"].strip()
        bucket = os.environ["R2_BUCKET_NAME"].strip()
        pub_base = os.environ["R2_PUBLIC_BASE_URL"].strip().rstrip("/")
        s3 = boto3.client(
            "s3",
            endpoint_url=endpoint,
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"].strip(),
            aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"].strip(),
            region_name="auto",
        )

        def work_r2(p: dict):
            orig_file = ARCHIVE_DIR / p["localOriginalRelPath"]
            if orig_file.exists():
                key = f"flickr/{p['localOriginalRelPath']}"
                s3.upload_file(
                    str(orig_file),
                    bucket,
                    key,
                    ExtraArgs={"ContentType": p.get("mimeType") or "image/jpeg", "CacheControl": "public, max-age=31536000, immutable"},
                )
                p["cdnOriginalUrl"] = f"{pub_base}/{key}"
            if p.get("localThumbRelPath"):
                thumb_file = ARCHIVE_DIR / p["localThumbRelPath"]
                if thumb_file.exists():
                    tkey = f"flickr/{p['localThumbRelPath']}"
                    s3.upload_file(
                        str(thumb_file),
                        bucket,
                        tkey,
                        ExtraArgs={"ContentType": "image/webp", "CacheControl": "public, max-age=31536000, immutable"},
                    )
                    p["cdnThumbUrl"] = f"{pub_base}/{tkey}"
            return p

        done = 0
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            futs = [pool.submit(work_r2, p) for p in photos]
            for fut in as_completed(futs):
                fut.result()
                done += 1
                if done % 50 == 0 or done == len(photos):
                    print(f"  Uploaded {done}/{len(photos)}", flush=True)

    CATALOG_PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("CDN promotion complete and flickr-photos-catalog.json updated!", flush=True)


if __name__ == "__main__":
    main()
