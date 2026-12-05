#!/usr/bin/env python3
"""
Syncs non-vault video progress manifests after any ASR transcription batch:
  - Updates `packages/shared/src/data/transcripts/asr-pending-queue.json` header metadata
    (`remainingCount`, `remainingDurationHours`, `transcribedCount`, `totalTranscriptWords`, `updatedAt`)
  - Updates `packages/shared/src/data/curator-overlays/video-health-manifest.json` header metadata
    (`generatedAt`, `totalRecords`, `uniqueYoutubeIds`, `healthyCount`, `privateOrUnavailableCount`)
Never touches `packages/shared/src/data/vault/`.
"""

import json
import os
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRANSCRIPTS_DIR = ROOT / "packages" / "shared" / "src" / "data" / "transcripts"
OVERLAYS_DIR = ROOT / "packages" / "shared" / "src" / "data" / "curator-overlays"
VAULT_VIDEOS_FILE = ROOT / "packages" / "shared" / "src" / "data" / "vault" / "videos.json"

VIDEOS_PACK_FILE = TRANSCRIPTS_DIR / "videos.json"
QUEUE_FILE = TRANSCRIPTS_DIR / "asr-pending-queue.json"
SKIPPED_FILE = TRANSCRIPTS_DIR / "asr-skipped-unavailable.json"
CHANNEL_OVERLAY_FILE = OVERLAYS_DIR / "youtube-channel-videos.json"
HEALTH_MANIFEST_FILE = OVERLAYS_DIR / "video-health-manifest.json"


def sync_manifests():
    now_iso = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    pack = json.loads(VIDEOS_PACK_FILE.read_text(encoding="utf-8")) if VIDEOS_PACK_FILE.exists() else {}
    skipped = json.loads(SKIPPED_FILE.read_text(encoding="utf-8")) if SKIPPED_FILE.exists() else {}
    queue = json.loads(QUEUE_FILE.read_text(encoding="utf-8")) if QUEUE_FILE.exists() else {"items": []}

    done_ids = {k.replace("yt:", "") for k in pack.keys()} | set(pack.keys())
    skipped_ids = {k.replace("yt:", "") for k in skipped.keys()} | set(skipped.keys())

    items = queue.get("items", []) if isinstance(queue, dict) else []
    remaining_items = [
        it
        for it in items
        if it.get("youtubeVideoId")
        and it["youtubeVideoId"] not in done_ids
        and f"yt:{it['youtubeVideoId']}" not in done_ids
        and it["youtubeVideoId"] not in skipped_ids
    ]
    total_words = sum(int(rec.get("wordCount", 0)) for rec in pack.values() if isinstance(rec, dict))
    rem_hours = round(sum(float(it.get("durationSec") or 0) for it in remaining_items) / 3600.0, 2)

    if isinstance(queue, dict):
        queue["updatedAt"] = now_iso
        queue["pendingCount"] = len(remaining_items)
        queue["remainingDurationHours"] = rem_hours
        queue["transcribedCount"] = len(pack)
        queue["totalTranscriptWords"] = total_words
        queue["skippedCount"] = len(skipped)
        QUEUE_FILE.write_text(json.dumps(queue, ensure_ascii=False, indent=2), encoding="utf-8")

    # Refresh video-health-manifest header counters safely without dropping entries
    if HEALTH_MANIFEST_FILE.exists():
        hm = json.loads(HEALTH_MANIFEST_FILE.read_text(encoding="utf-8"))
        vault_vids = json.loads(VAULT_VIDEOS_FILE.read_text(encoding="utf-8")) if VAULT_VIDEOS_FILE.exists() else []
        channel_vids = json.loads(CHANNEL_OVERLAY_FILE.read_text(encoding="utf-8")) if CHANNEL_OVERLAY_FILE.exists() else []
        seen_slugs = set()
        yt_ids = set()
        for v in list(vault_vids) + list(channel_vids):
            s = v.get("slug")
            if s and s != "5668":
                seen_slugs.add(s)
            yt = (v.get("youtube_video_id") or "").strip()
            if yt:
                yt_ids.add(yt)

        unavail_non_music = sum(
            1
            for rec in skipped.values()
            if isinstance(rec, dict) and "no_speech_or_music_only" not in str(rec.get("reason", "")).lower()
        )
        hm["generatedAt"] = now_iso
        hm["totalRecords"] = len(seen_slugs)
        hm["uniqueYoutubeIds"] = len(yt_ids)
        hm["healthyCount"] = max(0, len(yt_ids) - unavail_non_music)
        hm["privateOrUnavailableCount"] = max(int(hm.get("privateOrUnavailableCount", 0)), unavail_non_music)
        HEALTH_MANIFEST_FILE.write_text(json.dumps(hm, ensure_ascii=False, indent=2), encoding="utf-8")

    print(
        f"SYNCED MANIFESTS: transcribed={len(pack)}, words={total_words}, "
        f"pending={len(remaining_items)} ({rem_hours}h), skipped={len(skipped)}"
    )


if __name__ == "__main__":
    sync_manifests()
