#!/usr/bin/env python3
"""
Local + Cloud Resumable ASR Pipeline — MAKAREMI-CORE-2026
---------------------------------------------------------
Supports BOTH:
  - `--provider local` (zero-cost local faster-whisper on CPU/GPU)
  - `--provider groq`  (ultra-fast Groq Whisper API: whisper-large-v3 / whisper-large-v3-turbo)
  - `--provider openai` (OpenAI Audio API: whisper-1 / gpt-4o-mini-transcribe)

Features:
  - Automatically loads GROQ_API_KEY / OPENAI_API_KEY from `.env.local` or env vars.
  - Fast Path (`--prefer-captions`, default ON): Checks matching YouTube VTT captions first.
  - Automatic ffmpeg compression (16kHz mono 48kbps MP3) + 25-minute chunk slicing
    with exact timestamp offset stitching so even 90-minute lectures never exceed API limits.
  - Expanded Dr. Hassan Makaremi Lacanian & Persian phonetic ASR post-normalizer.
  - 100% resumable: atomic checkpoint saved after EVERY single video into
    packages/shared/src/data/transcripts/videos.json.
  - Never mutates packages/shared/src/data/vault/videos.json.
  - Circuit breaker: halts cleanly on YouTube 429/bot gate or Groq daily quota limit.
"""

import argparse
import base64
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

ROOT = Path(__file__).resolve().parent.parent
TRANSCRIPTS_DIR = ROOT / "packages" / "shared" / "src" / "data" / "transcripts"
TRANSCRIPTS_FILE = TRANSCRIPTS_DIR / "videos.json"
QUEUE_FILE = TRANSCRIPTS_DIR / "asr-pending-queue.json"
SKIPPED_FILE = TRANSCRIPTS_DIR / "asr-skipped-unavailable.json"
ENV_LOCAL_FILE = ROOT / ".env.local"


class YouTubeRateLimitError(RuntimeError):
    """Raised immediately if YouTube returns 429 or bot-check gate."""


class YouTubeUnavailableError(RuntimeError):
    """Raised if a video is private, deleted, or unavailable."""


class CloudQuotaExhaustedError(RuntimeError):
    """Raised when cloud STT daily quota or billing limit is reached."""


def load_dotenv_local():
    """Loads key=value lines from .env.local into os.environ without overriding existing env vars."""
    if not ENV_LOCAL_FILE.exists():
        return
    for raw_line in ENV_LOCAL_FILE.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and val and key not in os.environ:
            os.environ[key] = val


def normalize_persian(text: str) -> str:
    if not text:
        return ""
    out = (
        text.replace("\u064A", "\u06CC")
        .replace("\u0643", "\u06A9")
        .replace("\u0640", "")
        .replace("\u00A0", " ")
    )
    zwnj = "\u200c"
    # Strip Whisper intro-music filler tags cleanly without harming genuine mentions of music
    if re.fullmatch(r"[\s\[\(\]\)\.,!،؟…\-]*(?:(?:موسیقی|موزیک)[\s\[\(\]\)\.,!،؟…\-]*)+", out):
        return ""
    out = re.sub(r"[\[\(]\s*(?:موسیقی|موزیک)\s*[\]\)]", " ", out)
    out = re.sub(r"\b(موسیقی|موزیک)(?:\s+\1)+\b", " ", out)
    out = re.sub(r"[ \t]{2,}", " ", out)
    out = re.sub(r"\b(ن?می)\s+([\u0600-\u06FF]{2,})", rf"\1{zwnj}\2", out)
    out = re.sub(r"([\u0600-\u06FF])\s+(ها|های|هایی|هایش|هایم|هایتان)\b", rf"\1{zwnj}\2", out)

    # Dr. Hassan Makaremi Lacanian & recurring Persian phonetic ASR corrections
    corrections = [
        (r"دگر\s*شنیدن", "دگرشنیدن"),
        (r"دیگر\s*شنیدن", "دگرشنیدن"),
        (r"ژاک\s+لکنیدن", "ژاک لکان"),
        (r"ژاک\s+لاکان", "ژاک لکان"),
        (r"\bلاکان\b", "لکان"),
        (r"جورج\s+پومیه", "ژرار پومیه"),
        (r"ژرار\s+پومیه", "ژرار پومیه"),
        (r"\bدلتو\b", "دولتو"),
        (r"ربان\s+کابل\s+لکنین", "روان‌کاو لکانی"),
        (r"روان\s+کابلکنی\s+چیمونه", "روان‌کاو لکانی چگونه"),
        (r"یک\s+روانکار\b", "یک روان‌کاو"),
        (r"روانکار\s+و\s+مراجع", "روان‌کاو و مراجع"),
        (r"ر[بو]ان\s*کا[بو]ی", "روان‌کاوی"),
        (r"ر[بو]ان\s*کا[بو]ان", "روان‌کاوان"),
        (r"ر[بو]ان\s*کا[بو]\b", "روان‌کاو"),
        (r"روان\s*[پب]جوهی", "روان‌پژوهی"),
        (r"روان\s*پژوهی", "روان‌پژوهی"),
        (r"روان\s*پریشی", "روان‌پریشی"),
        (r"روان\s*نژندی", "روان‌نژندی"),
        (r"\bلکنی\b", "لکانی"),
        (r"\bلکانیست\b", "لکانی"),
        (r"سلامی\s+جوگوی\s+خوش\s+آشنایی", "سلامی چو بوی خوش آشنایی"),
        (r"شستومین", "شصتمین"),
        (r"شست و پنجامی", "شصت و پنجمین"),
        (r"\bشست و (اول|دوم|سوم|چهارم|پنجم|ششم|هفتم|هشتم|نهم)(ین)?\b", r"شصت و \1\2"),
        (r"همیهنان", "هم‌میهنان"),
        (r"همه‌گی", "همگی"),
        (r"فصل\s+بحار", "فصل بهار"),
        (r"پارتی\s+زبانان", "پارسی‌زبانان"),
        (r"می‌?تمام\s+گفت", "می‌توان گفت"),
        (r"شراعت\s+بوهرانی", "شرایط بحرانی"),
        (r"شراعت", "شرایط"),
        (r"بوهرانی", "بحرانی"),
        (r"شراکعی", "شرایطی"),
        (r"گویزی", "گریزی"),
        (r"دروع", "دروغ"),
        (r"دریق", "دریغ"),
        (r"نامگزاری", "نام‌گذاری"),
        (r"جنابای\s+دکتر", "جناب آقای دکتر"),
        (r"آرز\s+اومندم", "آرزومندم"),
        (r"آقای\s+مکارم(?=\s|[،.؟!]|$)", "آقای مکارمی"),
        (r"دکتر\s+حسن\s+مکارم(?=\s|[،.؟!]|$)", "دکتر حسن مکارمی"),
        (r"دکتر\s+مکارم(?=\s|[،.؟!]|$)", "دکتر مکارمی"),
        (r"سرزمین\s+فرهنگی\s+ایران", "سرزمین فرهنگی ایران"),
        (r"عملیات\s+نام\s+پدر", "عملیات نام پدر"),
        (r"گره\s+ب[و]?رومه\s*ای", "گره بورومه‌ای"),
        (r"حالت\s+مرزی", "حالت مرزی"),
        (r"دکتر\s+مکارمی", "دکتر مکارمی"),
    ]
    for pat, repl in corrections:
        out = re.sub(pat, repl, out)
    return out.strip()


def format_timestamp(sec: float) -> str:
    s = max(0, int(sec))
    h = s // 3600
    m = (s % 3600) // 60
    r = s % 60
    if h > 0:
        return f"{h:02d}:{m:02d}:{r:02d}"
    return f"{m:02d}:{r:02d}"


def build_glossary_prompt(lang: str) -> str:
    if lang == "fr":
        return (
            "Conférence du Dr Hassan Makaremi : psychanalyse lacanienne, Jacques Lacan, "
            "Françoise Dolto, Gérard Pommier, Écouter autrement, Opération Nom-du-Père, "
            "État limite, Nœud borroméen, Le Symbolique, L'Imaginaire, Le Réel, "
            "Hafez de Chiraz, Terre culturelle de l'Iran, calligraphie persane, UNESCO, LDDHI, Khavaran."
        )
    if lang == "en":
        return (
            "Lecture featuring Dr. Hassan Makaremi: Persian calligraphy, Nasta'liq, Shekasteh, "
            "UNESCO cultural diversity, Hafez of Shiraz, Michael Barry, Lacanian psychoanalysis, "
            "Jacques Lacan, Iranian cultural heritage, human rights, LDDHI, Geneva."
        )
    if lang == "es":
        return (
            "Conferencia sobre la caligrafía persa y el cine iraní con el Dr. Hassan Makaremi, "
            "UNESCO, Hafez de Shiraz, arte y cultura iraní."
        )
    if lang == "ru":
        return (
            "Международная выставка каллиграфии, персидская каллиграфия, Хасан Макареми, "
            "Музей современной каллиграфии в Москве, Великий Новгород."
        )
    if lang in ("auto", "bilingual"):
        return ""
    return (
        "سخنرانی دکتر حسن مکارمی: سلامی چو بوی خوش آشنایی، در روان‌پژوهی، نگاه روان‌کاو، "
        "روان‌کاوی لکانی، ژاک لکان، فروید، فرانسواز دولتو، ژرار پومیه، دگرشنیدن، "
        "عملیات نام پدر، حالت مرزی، روان‌پریشی، روان‌نژندی، گره بورومه‌ای، ساحت نمادین، "
        "ساحت خیالی، ساحت واقعی، تورس، فورکلوژن، حافظ شیرازی، سرزمین فرهنگی ایران، دادخواهی، خاوران."
    )


def build_markdown_and_chapters(segments, lang: str):
    paragraphs = []
    chapters = []
    bucket = []
    bucket_start = segments[0]["startSec"] if segments else 0.0
    last_chapter_sec = -999.0

    for i, seg in enumerate(segments):
        text = normalize_persian(seg["text"]) if lang == "fa" else seg["text"].strip()
        if not text:
            continue
        if not bucket:
            bucket_start = seg["startSec"]
        bucket.append(text)
        joined = " ".join(bucket)
        elapsed = seg["endSec"] - bucket_start
        is_last = i == len(segments) - 1
        ends_sentence = bool(re.search(r"[.!?؟…]$", text))

        if is_last or (elapsed >= 42 and (ends_sentence or len(joined) >= 360)) or len(joined) >= 520:
            stamp = format_timestamp(bucket_start)
            paragraphs.append(f"**[{stamp}]** {joined}")
            if bucket_start - last_chapter_sec >= 300 or not chapters:
                chapters.append(
                    {
                        "startSec": int(bucket_start),
                        "title": " ".join(joined.split()[:9]),
                    }
                )
                last_chapter_sec = bucket_start
            bucket = []

    return "\n\n".join(paragraphs), chapters[:12]


def strip_rolling_overlap(prev_text: str, curr_text: str) -> str:
    """Removes rolling 2-line YouTube VTT overlap where suffix of prev_text repeats as prefix of curr_text."""
    if not prev_text or not curr_text:
        return curr_text
    if curr_text == prev_text:
        return ""
    if curr_text.startswith(prev_text):
        return curr_text[len(prev_text) :].strip()

    prev_words = prev_text.split()
    curr_words = curr_text.split()
    max_k = min(len(prev_words), len(curr_words), 20)
    for k in range(max_k, 1, -1):
        if prev_words[-k:] == curr_words[:k]:
            return " ".join(curr_words[k:]).strip()
    return curr_text


def dedupe_rolling_segments(segments, lang: str):
    cleaned = []
    rolling_window = ""
    for seg in segments:
        raw_txt = normalize_persian(seg.get("text", "")) if lang == "fa" else str(seg.get("text", "")).strip()
        if not raw_txt:
            continue
        dedup = strip_rolling_overlap(rolling_window, raw_txt)
        rolling_window = raw_txt
        if not dedup:
            continue
        cleaned.append(
            {
                "startSec": seg.get("startSec", 0.0),
                "endSec": seg.get("endSec", 0.0),
                "text": dedup,
            }
        )
    return cleaned


def parse_vtt_to_segments(vtt_text: str, lang: str):
    if not vtt_text:
        return []
    body = re.sub(r"^WEBVTT[^\n]*\n+", "", vtt_text, flags=re.IGNORECASE)
    blocks = [b.strip() for b in re.split(r"\r?\n\s*\r?\n", body) if b.strip()]

    def to_sec(raw: str) -> float:
        clean = raw.strip().replace(",", ".").split(" ")[0]
        parts = [float(p) for p in clean.split(":")]
        if len(parts) == 3:
            return parts[0] * 3600 + parts[1] * 60 + parts[2]
        if len(parts) == 2:
            return parts[0] * 60 + parts[1]
        return 0.0

    raw_segments = []
    for block in blocks:
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        time_idx = next((i for i, ln in enumerate(lines) if "-->" in ln), -1)
        if time_idx < 0:
            continue
        start_raw, end_raw = lines[time_idx].split("-->", 1)
        raw_txt = " ".join(lines[time_idx + 1 :])
        raw_txt = re.sub(r"<\d{2}:\d{2}:\d{2}\.\d{3}>", "", raw_txt)
        raw_txt = re.sub(r"<[^>]+>", " ", raw_txt)
        cleaned = re.sub(r"\s+", " ", html.unescape(raw_txt)).strip()
        if not cleaned or cleaned in ("[Music]", "[موسیقی]", "[Musique]", "[Applause]"):
            continue
        start_sec = round(to_sec(start_raw), 2)
        end_sec = round(max(start_sec + 0.5, to_sec(end_raw)), 2)
        raw_segments.append({"startSec": start_sec, "endSec": end_sec, "text": cleaned})

    return dedupe_rolling_segments(raw_segments, lang)


def check_yt_dlp_error(stderr_text: str):
    lower = (stderr_text or "").lower()
    if "429" in lower or "too many requests" in lower or "confirm you’re not a bot" in lower or "confirm you're not a bot" in lower:
        raise YouTubeRateLimitError(stderr_text.strip())
    if "private video" in lower or "video unavailable" in lower or "this video has been removed" in lower:
        raise YouTubeUnavailableError(stderr_text.strip())


def try_fetch_matching_captions(
    youtube_id: str,
    lang: str,
    work_dir: Path,
    cookies_from_browser: str = "",
    cookies_file: str = "",
    sleep_sec: int = 4,
):
    url = f"https://www.youtube.com/watch?v={youtube_id}"
    out_tpl = str(work_dir / f"{youtube_id}.%(ext)s")
    sub_langs = "fa,fa-IR" if lang == "fa" else ("fr,fr-FR" if lang == "fr" else "en,en-GB,en-US")

    cmd = [
        sys.executable,
        "-m",
        "yt_dlp",
        "--skip-download",
        "--write-subs",
        "--write-auto-subs",
        "--sub-langs",
        sub_langs,
        "--sub-format",
        "vtt",
        "--js-runtimes",
        "node",
        "--sleep-requests",
        str(max(1, sleep_sec)),
        "--no-warnings",
        "-o",
        out_tpl,
    ]
    if cookies_from_browser:
        cmd.extend(["--cookies-from-browser", cookies_from_browser])
    elif cookies_file:
        cmd.extend(["--cookies", cookies_file])
    cmd.append(url)

    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        check_yt_dlp_error(proc.stderr or proc.stdout)
        return []

    vtt_files = sorted(work_dir.glob(f"{youtube_id}*.vtt"))
    if not vtt_files:
        return []

    vtt_text = vtt_files[0].read_text(encoding="utf-8", errors="ignore")
    segments = parse_vtt_to_segments(vtt_text, lang)
    if not segments:
        return []

    joined_sample = " ".join(s["text"] for s in segments[:25])
    if lang == "fa":
        persian_chars = len(re.findall(r"[\u0600-\u06FF]", joined_sample))
        if persian_chars < 40:
            return []
    return segments


def download_raw_audio(
    youtube_id: str,
    work_dir: Path,
    cookies_from_browser: str = "",
    cookies_file: str = "",
    sleep_sec: int = 5,
) -> Path:
    url = f"https://www.youtube.com/watch?v={youtube_id}"
    raw_out = work_dir / f"{youtube_id}.%(ext)s"

    yt_dlp_cmd = [
        sys.executable,
        "-m",
        "yt_dlp",
        "-f",
        "bestaudio/best",
        "--no-playlist",
        "--js-runtimes",
        "node",
        "--sleep-requests",
        str(max(1, sleep_sec)),
        "--no-warnings",
    ]
    if cookies_from_browser:
        yt_dlp_cmd.extend(["--cookies-from-browser", cookies_from_browser])
    elif cookies_file:
        yt_dlp_cmd.extend(["--cookies", cookies_file])
    yt_dlp_cmd.extend(["-o", str(raw_out), url])

    proc = subprocess.run(yt_dlp_cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        check_yt_dlp_error(proc.stderr or proc.stdout)
        raise RuntimeError((proc.stderr or proc.stdout or f"yt-dlp exit {proc.returncode}").strip())

    downloaded = [p for p in work_dir.glob(f"{youtube_id}.*") if p.suffix not in (".wav", ".mp3", ".vtt", ".part")]
    if not downloaded:
        raise RuntimeError(f"yt-dlp produced no audio file for {youtube_id}")
    return downloaded[0]


def get_audio_duration_sec(audio_path: Path) -> float:
    proc = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(audio_path),
        ],
        capture_output=True,
        text=True,
    )
    try:
        return float((proc.stdout or "0").strip())
    except ValueError:
        return 0.0


MAX_API_CHUNK_BYTES = 24 * 1024 * 1024  # Hard 24 MiB ceiling (25,165,824 bytes) to prevent HTTP 413


def encode_mp3_slice(
    raw_audio: Path,
    mp3_out: Path,
    bitrate: str = "48k",
    start_sec: float | None = None,
    duration_sec: float | None = None,
):
    cmd = ["ffmpeg", "-y"]
    if start_sec is not None:
        cmd.extend(["-ss", f"{start_sec:.3f}"])
    if duration_sec is not None:
        cmd.extend(["-t", f"{duration_sec:.3f}"])
    cmd.extend(
        [
            "-i",
            str(raw_audio),
            "-ac",
            "1",
            "-ar",
            "16000",
            "-b:a",
            bitrate,
            "-vn",
            str(mp3_out),
        ]
    )
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def ensure_chunk_under_24mib(
    raw_audio: Path,
    work_dir: Path,
    base_tag: str,
    offset_sec: float,
    slice_dur_sec: float,
):
    """
    Encodes an audio slice at 48k mono 16kHz MP3 and enforces a strict <= 24 MiB (25,165,824 bytes) ceiling:
      1. Try 48k mono 16kHz MP3 (~0.36 MB/min).
      2. If > 24 MiB, re-encode at 32k mono 16kHz MP3 (~0.24 MB/min).
      3. If still > 24 MiB (e.g. ultra-long lecture or missing ffprobe container duration),
         split automatically into 600s (10-min) sub-chunks at 32k (~2.4 MiB each) with exact offsets.
    """
    mp3_out = work_dir / f"{base_tag}.mp3"
    use_slice_bounds = offset_sec > 0 or slice_dur_sec > 0
    encode_mp3_slice(
        raw_audio,
        mp3_out,
        bitrate="48k",
        start_sec=offset_sec if use_slice_bounds else None,
        duration_sec=slice_dur_sec if slice_dur_sec > 0 else None,
    )
    if not mp3_out.exists() or mp3_out.stat().st_size <= 1000:
        return []

    if mp3_out.stat().st_size <= MAX_API_CHUNK_BYTES:
        return [(offset_sec, mp3_out)]

    print(
        f"  [CHUNK GUARD] {mp3_out.name} is {mp3_out.stat().st_size:,} bytes (> 24 MiB); re-encoding at 32k...",
        flush=True,
    )
    encode_mp3_slice(
        raw_audio,
        mp3_out,
        bitrate="32k",
        start_sec=offset_sec if use_slice_bounds else None,
        duration_sec=slice_dur_sec if slice_dur_sec > 0 else None,
    )
    if mp3_out.exists() and mp3_out.stat().st_size <= MAX_API_CHUNK_BYTES:
        return [(offset_sec, mp3_out)]

    actual_dur = slice_dur_sec if slice_dur_sec > 0 else get_audio_duration_sec(mp3_out)
    if actual_dur <= 0:
        actual_dur = 10800.0
    if mp3_out.exists():
        mp3_out.unlink()

    print(
        f"  [CHUNK GUARD] Splitting slice at offset {offset_sec:.0f}s into 600s sub-chunks at 32k...",
        flush=True,
    )
    sub_chunks = []
    sub_off = 0.0
    sub_idx = 0
    while sub_off < actual_dur:
        sub_dur = min(600.0, actual_dur - sub_off)
        sub_path = work_dir / f"{base_tag}_sub{sub_idx:02d}.mp3"
        encode_mp3_slice(
            raw_audio,
            sub_path,
            bitrate="32k",
            start_sec=offset_sec + sub_off,
            duration_sec=sub_dur,
        )
        if not sub_path.exists() or sub_path.stat().st_size <= 1000:
            break
        if sub_path.stat().st_size > MAX_API_CHUNK_BYTES:
            raise RuntimeError(
                f"Sub-chunk {sub_path.name} exceeded 24 MiB safety ceiling ({sub_path.stat().st_size} bytes)"
            )
        sub_chunks.append((offset_sec + sub_off, sub_path))
        sub_off += 600.0
        sub_idx += 1
    return sub_chunks


def slice_audio_to_mp3_chunks(raw_audio: Path, work_dir: Path, chunk_sec: int = 1500):
    """
    Compresses audio to 16kHz mono MP3 and guarantees every returned chunk is <= 24 MiB (25,165,824 bytes).
    """
    total_dur = get_audio_duration_sec(raw_audio)
    if 0 < total_dur <= chunk_sec + 60:
        return ensure_chunk_under_24mib(raw_audio, work_dir, "chunk_000", 0.0, 0.0), total_dur

    if total_dur <= 0:
        # Container header lacked duration: encode & auto-split safely via ensure_chunk_under_24mib
        chunks = ensure_chunk_under_24mib(raw_audio, work_dir, "chunk_000", 0.0, 0.0)
        inferred_dur = sum(get_audio_duration_sec(p) for _, p in chunks)
        return chunks, inferred_dur

    chunks = []
    offset = 0.0
    idx = 0
    while offset < total_dur:
        slice_dur = min(float(chunk_sec), total_dur - offset)
        chunks.extend(ensure_chunk_under_24mib(raw_audio, work_dir, f"chunk_{idx:03d}", offset, slice_dur))
        offset += chunk_sec
        idx += 1
    return chunks, total_dur


def post_multipart_transcription(endpoint_url: str, api_key: str, fields: dict, file_path: Path):
    boundary = f"----MakaremiBoundary{int(time.time() * 1000)}"
    body_parts = []
    for k, v in fields.items():
        if v is None or v == "":
            continue
        body_parts.append(
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="{k}"\r\n\r\n'
            f"{v}\r\n".encode("utf-8")
        )

    file_size = file_path.stat().st_size
    if file_size > MAX_API_CHUNK_BYTES:
        raise RuntimeError(
            f"Safety guard blocked upload of {file_path.name}: {file_size:,} bytes > {MAX_API_CHUNK_BYTES:,} bytes (24 MiB)"
        )
    file_bytes = file_path.read_bytes()
    body_parts.append(
        (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{file_path.name}"\r\n'
            f"Content-Type: audio/mpeg\r\n\r\n"
        ).encode("utf-8")
        + file_bytes
        + b"\r\n"
    )
    body_parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    payload = b"".join(body_parts)

    req = urllib.request.Request(
        endpoint_url,
        data=payload,
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
            "User-Agent": "MakaremiArchiveASR/1.0",
        },
    )

    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=240) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="ignore")
            if e.code == 429:
                retry_after = e.headers.get("Retry-After")
                # Check if daily audio-seconds limit is hit (retry > 120s)
                wait_sec = int(retry_after) if retry_after and retry_after.isdigit() else 15
                lower_body = err_body.lower()
                if "per day" in lower_body or "asd" in lower_body or wait_sec > 180:
                    raise CloudQuotaExhaustedError(
                        f"HTTP 429 Cloud daily/hourly audio quota reached (retry_after={retry_after}s): {err_body[:300]}"
                    )
                if attempt < 3:
                    print(f"  [API 429] Polite pause {wait_sec + 2}s before retry {attempt + 1}/3...", flush=True)
                    time.sleep(wait_sec + 2)
                    continue
                raise CloudQuotaExhaustedError(f"HTTP 429 after retries: {err_body[:300]}")
            if e.code in (401, 402, 403):
                raise CloudQuotaExhaustedError(f"HTTP {e.code} auth/billing error: {err_body[:300]}")
            if attempt < 2 and e.code >= 500:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(f"HTTP {e.code}: {err_body[:300]}")


WHISPER_LANG_MAP = {
    "persian": "fa",
    "farsi": "fa",
    "fa": "fa",
    "french": "fr",
    "fr": "fr",
    "english": "en",
    "en": "en",
    "spanish": "es",
    "es": "es",
    "russian": "ru",
    "ru": "ru",
    "german": "de",
    "de": "de",
    "arabic": "ar",
    "ar": "ar",
}


def is_hallucinated_segment(seg: dict) -> bool:
    """Drops Whisper music/silence hallucinations & looping repetition segments using verbose_json metrics."""
    no_speech = float(seg.get("no_speech_prob") or 0.0)
    comp_ratio = float(seg.get("compression_ratio") or 1.0)
    avg_logprob = float(seg.get("avg_logprob") or 0.0)
    if no_speech > 0.78:
        return True
    if comp_ratio > 2.45:
        return True
    if avg_logprob < -1.25 and no_speech > 0.45:
        return True
    txt = str(seg.get("text") or "").strip()
    if not txt:
        return True
    if re.fullmatch(r"[\s\[\(\]\)\.,!،؟…\-]*(?:music|musique|applause|موسیقی|موزیک|تشویق)[\s\[\(\]\)\.,!،؟…\-]*", txt, re.I):
        return True
    return False


def transcribe_via_cloud_api(
    provider: str,
    model_name: str,
    api_key: str,
    raw_audio: Path,
    lang: str,
    work_dir: Path,
):
    endpoint = (
        "https://api.groq.com/openai/v1/audio/transcriptions"
        if provider == "groq"
        else "https://api.openai.com/v1/audio/transcriptions"
    )
    # For bilingual/auto-detect videos, use shorter 300s (5-min) chunks so each speaker/language switch is detected cleanly!
    is_auto = lang in ("auto", "bilingual")
    chunk_sec = 300 if is_auto else 1500
    chunks, total_dur = slice_audio_to_mp3_chunks(raw_audio, work_dir, chunk_sec=chunk_sec)
    all_segments = []
    detected_langs: list[str] = []

    for offset_sec, mp3_path in chunks:
        resp_fmt = "verbose_json" if (provider == "groq" or model_name == "whisper-1") else "json"
        fields: dict = {
            "model": model_name,
            "response_format": resp_fmt,
            "temperature": "0",
        }
        # CRITICAL: NEVER force language="fa" when lang is auto/bilingual!
        if lang in ("fa", "fr", "en", "es", "ru", "de"):
            fields["language"] = lang
            prompt_txt = build_glossary_prompt(lang)
            if prompt_txt:
                fields["prompt"] = prompt_txt

        data = post_multipart_transcription(endpoint, api_key, fields, mp3_path)
        chunk_lang_raw = str(data.get("language") or lang or "").lower().strip()
        chunk_lang = WHISPER_LANG_MAP.get(chunk_lang_raw, lang if lang not in ("auto", "bilingual") else "fa")
        detected_langs.append(chunk_lang)

        raw_segs = data.get("segments")
        if isinstance(raw_segs, list) and len(raw_segs) > 0:
            for s in raw_segs:
                if is_hallucinated_segment(s):
                    continue
                txt = normalize_persian(s.get("text", "")) if chunk_lang == "fa" else str(s.get("text", "")).strip()
                if txt:
                    all_segments.append(
                        {
                            "startSec": round(offset_sec + float(s.get("start", 0.0)), 2),
                            "endSec": round(offset_sec + float(s.get("end", 0.0)), 2),
                            "text": txt,
                        }
                    )
        else:
            full_text = str(data.get("text", "")).strip()
            if full_text:
                txt = normalize_persian(full_text) if chunk_lang == "fa" else full_text
                all_segments.append(
                    {
                        "startSec": round(offset_sec, 2),
                        "endSec": round(offset_sec + min(float(chunk_sec), max(1.0, total_dur - offset_sec)), 2),
                        "text": txt,
                    }
                )

    return all_segments, total_dur, detected_langs


def transcribe_via_gemini_audio(
    model_name: str,
    api_key: str,
    raw_audio: Path,
    hint_lang: str,
    work_dir: Path,
):
    """
    Native multimodal audio transcription via Gemini 2.5 Flash:
      - Zero forced-language distortion: transcribes each spoken utterance in its TRUE language
        (French, English, Spanish, Russian, Persian, or Bilingual code-switching).
      - Built-in instrumental/music rejection (returns music_only + empty segments).
      - Uses 480s (8-min) 32kbps MP3 chunks (~1.9 MB each) so per-segment timestamps stay sharp.
    """
    chunk_sec = 480
    chunks, total_dur = slice_audio_to_mp3_chunks(raw_audio, work_dir, chunk_sec=chunk_sec)
    endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"

    all_segments = []
    detected_langs: list[str] = []

    hint_note = (
        f"Metadata suggests the primary language may be '{hint_lang}', but ALWAYS trust the ACTUAL audio you hear."
        if hint_lang in ("fr", "en", "es", "ru", "fa")
        else "This recording may be French, English, Spanish, Russian, Persian, or bilingual code-switching. ALWAYS transcribe each segment in the EXACT language actually spoken in the audio."
    )

    sys_prompt = (
        "You are an ultra-accurate verbatim scholarly audio transcriber for Dr. Hassan Makaremi's international archive "
        "(Paris, UNESCO, Moscow Museum of Modern Calligraphy, Sorbonne, Lacanian psychoanalysis, Hafez of Shiraz, LDDHI).\n"
        f"{hint_note}\n"
        "STRICT RULES:\n"
        "1. NEVER transliterate French, English, Spanish, or Russian speech into Persian/Arabic script. Write every utterance in its true native script and orthography.\n"
        "2. For Persian speech: use accurate standard Persian spelling, ZWNJ (می‌، نمی‌، ‌ها), and Dr. Makaremi's terminology "
        "(دکتر حسن مکارمی، ژاک لکان، روان‌کاوی، دگرشنیدن، فرانسواز دولتو، ژرار پومیه، حافظ شیرازی، سرزمین فرهنگی ایران، خاوران، دادخواهی) while preserving his warm natural spoken phrasing.\n"
        "3. For French/English/Spanish/Russian speech: spell proper names accurately (Hassan Makaremi, Jacques Lacan, Hafez de Chiraz, Françoise Dolto, Gérard Pommier, Michael Barry, UNESCO, Mina Rad, Nahideh Anzalichi, Association Culture Libre, LDDHI).\n"
        "4. If the chunk is ONLY instrumental music, applause, or silence with NO intelligible human speech, return {\"detectedLanguage\": \"music_only\", \"segments\": []}.\n"
        "5. Break speech into natural 8-to-25 second segments with accurate integer `startSec` and `endSec` offsets relative to the START of this audio clip (starting at 0).\n"
        "6. Output STRICT JSON matching: {\"detectedLanguage\": \"fr|en|fa|es|ru|bilingual|music_only\", \"segments\": [{\"startSec\": 0, \"endSec\": 15, \"text\": \"...\"}]}"
    )

    for offset_sec, mp3_path in chunks:
        chunk_dur = get_audio_duration_sec(mp3_path) or float(chunk_sec)
        b64_audio = base64.b64encode(mp3_path.read_bytes()).decode("ascii")
        payload = {
            "system_instruction": {"parts": [{"text": sys_prompt}]},
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"inline_data": {"mime_type": "audio/mp3", "data": b64_audio}},
                        {
                            "text": (
                                f"Transcribe this {int(round(chunk_dur))}-second audio clip verbatim with accurate "
                                "relative startSec/endSec timestamps (0 to clip duration) as JSON."
                            )
                        },
                    ],
                }
            ],
            "generationConfig": {
                "temperature": 0.0,
                "responseMimeType": "application/json",
                "thinkingConfig": {"thinkingLevel": "MINIMAL"},
            },
        }
        raw_body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

        data = None
        for attempt in range(4):
            req = urllib.request.Request(
                endpoint,
                data=raw_body,
                method="POST",
                headers={"Content-Type": "application/json; charset=utf-8"},
            )
            try:
                with urllib.request.urlopen(req, timeout=240) as resp:
                    resp_json = json.loads(resp.read().decode("utf-8"))
                cands = resp_json.get("candidates") or []
                if not cands:
                    raise RuntimeError("Empty Gemini audio candidates")
                txt_out = cands[0]["content"]["parts"][0]["text"]
                data = json.loads(txt_out)
                break
            except urllib.error.HTTPError as e:
                err_body = e.read().decode("utf-8", errors="ignore")
                if e.code == 429:
                    wait = 10 * (attempt + 1)
                    if attempt >= 3:
                        raise CloudQuotaExhaustedError(f"Gemini audio 429: {err_body[:260]}")
                    print(f"  [Gemini 429] pausing {wait}s before retry {attempt+1}/3...", flush=True)
                    time.sleep(wait)
                    continue
                if e.code in (401, 403, 404):
                    raise CloudQuotaExhaustedError(f"Gemini audio auth/model {e.code}: {err_body[:260]}")
                if e.code >= 500 and attempt < 3:
                    time.sleep(5 * (attempt + 1))
                    continue
                raise RuntimeError(f"Gemini audio HTTP {e.code}: {err_body[:260]}")
            except json.JSONDecodeError as je:
                if attempt < 2:
                    time.sleep(2)
                    continue
                raise RuntimeError(f"Gemini audio invalid JSON: {je}")

        if not isinstance(data, dict):
            continue

        det = str(data.get("detectedLanguage") or "").lower().strip()
        if det == "music_only":
            continue
        mapped_lang = WHISPER_LANG_MAP.get(det, det if det == "bilingual" else "")
        if mapped_lang:
            detected_langs.append(mapped_lang)

        raw_segs = data.get("segments") or []
        prev_end = 0.0
        for s in raw_segs:
            if not isinstance(s, dict):
                continue
            txt = str(s.get("text") or "").strip()
            if not txt:
                continue
            if re.fullmatch(r"[\s\[\(\]\)\.,!،؟…\-]*(?:music|musique|applause|silence|موسیقی|موزیک|سکوت)[\s\[\(\]\)\.,!،؟…\-]*", txt, re.I):
                continue
            if re.search(r"[\u0600-\u06FF]", txt):
                txt = normalize_persian(txt)
            if not txt:
                continue
            try:
                st = float(s.get("startSec", prev_end))
                en = float(s.get("endSec", st + 8.0))
            except (TypeError, ValueError):
                st, en = prev_end, prev_end + 8.0
            st = max(0.0, min(chunk_dur, st))
            en = max(st + 0.5, min(chunk_dur, en))
            prev_end = en
            all_segments.append(
                {
                    "startSec": round(offset_sec + st, 2),
                    "endSec": round(offset_sec + en, 2),
                    "text": txt,
                }
            )

    return all_segments, total_dur, detected_langs


def save_json_atomic(path_obj: Path, data):
    tmp = path_obj.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path_obj)


def install_dependencies():
    print("Installing yt-dlp and faster-whisper into current Python environment...")
    subprocess.run(
        [sys.executable, "-m", "pip", "install", "--upgrade", "yt-dlp", "faster-whisper"],
        check=True,
    )
    print("Setup complete. Verify ffmpeg is available:", shutil.which("ffmpeg"))


def main():
    load_dotenv_local()

    parser = argparse.ArgumentParser(description="Local + Cloud Resumable ASR for Dr. Makaremi videos")
    parser.add_argument("--setup", action="store_true", help="Install yt-dlp and faster-whisper")
    parser.add_argument("--provider", default="local", choices=["local", "groq", "openai", "gemini"], help="ASR engine provider")
    parser.add_argument("--model", default="", help="Model name (default: large-v3-turbo local, whisper-large-v3 groq, whisper-1 openai, gemini-2.5-flash gemini)")
    parser.add_argument("--device", default="auto", choices=["auto", "cpu", "cuda"], help="Local execution device")
    parser.add_argument("--compute-type", default="auto", help="Local compute type (int8 CPU, float16 CUDA)")
    parser.add_argument("--beam-size", type=int, default=2, help="Local Whisper beam size")
    parser.add_argument("--cpu-threads", type=int, default=0, help="Local CPU threads (0 = auto)")
    parser.add_argument("--limit", type=int, default=0, help="Max videos to process in this run (0 = all)")
    parser.add_argument("--max-duration-sec", type=int, default=0, help="Skip videos longer than N seconds (0 = no cap)")
    parser.add_argument("--captions-only", action="store_true", help="Only harvest free YouTube captions")
    parser.add_argument("--no-prefer-captions", action="store_true", help="Force ASR even if YouTube captions exist")
    parser.add_argument("--reclean-existing", action="store_true", help="Re-run Persian phonetic normalizer over existing asr_verified records and exit")
    parser.add_argument("--manifest-retranscribe", action="store_true", help="Stage 2: Purge hallucinated music transcripts and re-transcribe non-FA/bilingual videos from video-true-language-manifest.json")
    parser.add_argument("--only-id", default="", help="Transcribe a single specific YouTube video ID")
    parser.add_argument("--cookies-from-browser", default="", help="Browser name for yt-dlp (chrome, edge, firefox)")
    parser.add_argument("--cookies", default="", help="Optional Netscape cookies.txt path for yt-dlp")
    parser.add_argument("--sleep", type=int, default=4, help="Polite delay in seconds between YouTube requests")
    args = parser.parse_args()

    if args.setup:
        install_dependencies()
        return

    transcripts = json.loads(TRANSCRIPTS_FILE.read_text(encoding="utf-8")) if TRANSCRIPTS_FILE.exists() else {}

    if args.reclean_existing:
        updated = 0
        for key, rec in transcripts.items():
            if rec.get("sourceLang") == "fa" and rec.get("method") in ("asr_verified", "youtube_captions"):
                raw_segs = rec.get("segments") or []
                if rec.get("method") == "youtube_captions":
                    new_segs = dedupe_rolling_segments(raw_segs, "fa")
                else:
                    new_segs = [
                        {**s, "text": normalize_persian(s.get("text", ""))}
                        for s in raw_segs
                        if normalize_persian(s.get("text", ""))
                    ]
                if new_segs:
                    md, chaps = build_markdown_and_chapters(new_segs, "fa")
                    rec["segments"] = new_segs
                    rec["transcriptMarkdown"] = md
                    rec["chapters"] = chaps
                    rec["wordCount"] = len(md.split())
                else:
                    rec["transcriptMarkdown"] = normalize_persian(rec.get("transcriptMarkdown", ""))
                    rec["wordCount"] = len(rec["transcriptMarkdown"].split())
                updated += 1
        save_json_atomic(TRANSCRIPTS_FILE, transcripts)
        print(f"Re-normalized {updated} existing Persian transcripts cleanly.")
        return

    if not shutil.which("ffmpeg"):
        print("ERROR: ffmpeg is not on PATH.", file=sys.stderr)
        sys.exit(1)

    if not QUEUE_FILE.exists():
        print(f"Queue file missing ({QUEUE_FILE}). Run `node scripts/extract-youtube-transcripts.mjs` first.", file=sys.stderr)
        sys.exit(1)

    model_name = args.model.strip()
    if not model_name:
        if args.provider == "groq":
            model_name = "whisper-large-v3"
        elif args.provider == "openai":
            model_name = "whisper-1"
        elif args.provider == "gemini":
            model_name = "gemini-3.5-flash"
        else:
            model_name = "large-v3-turbo"

    api_key = ""
    if args.provider == "groq" and not args.captions_only:
        api_key = os.environ.get("GROQ_API_KEY", "").strip()
        if not api_key:
            print("ERROR: GROQ_API_KEY not found in .env.local or environment.", file=sys.stderr)
            sys.exit(1)
    elif args.provider == "openai" and not args.captions_only:
        api_key = os.environ.get("OPENAI_API_KEY", "").strip()
        if not api_key:
            print("ERROR: OPENAI_API_KEY not found in .env.local or environment.", file=sys.stderr)
            sys.exit(1)
    elif args.provider == "gemini" and not args.captions_only:
        api_key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
        if not api_key:
            print("ERROR: GEMINI_API_KEY not found in .env.local or environment.", file=sys.stderr)
            sys.exit(1)

    queue_data = json.loads(QUEUE_FILE.read_text(encoding="utf-8"))
    items = queue_data.get("items", [])
    skipped = json.loads(SKIPPED_FILE.read_text(encoding="utf-8")) if SKIPPED_FILE.exists() else {}

    if args.manifest_retranscribe:
        manifest_path = TRANSCRIPTS_DIR / "video-true-language-manifest.json"
        if not manifest_path.exists():
            print(f"ERROR: {manifest_path} not found. Run scripts/detect-true-video-languages-by-id.py first.", file=sys.stderr)
            sys.exit(1)
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        m_videos = manifest.get("videos", {})

        # Step 2A: Purge verified instrumental / music-only Whisper hallucinations cleanly
        purged_music = 0
        for yt_id, entry in m_videos.items():
            if entry.get("action") == "music_or_silent":
                if yt_id in transcripts:
                    del transcripts[yt_id]
                    purged_music += 1
                skipped[yt_id] = {
                    "youtubeVideoId": yt_id,
                    "slug": entry.get("slug") or yt_id,
                    "reason": f"instrumental_music_only: {entry.get('reason', '')}",
                    "checkedAt": datetime.now(timezone.utc).isoformat(),
                }
        if purged_music > 0:
            save_json_atomic(TRANSCRIPTS_FILE, transcripts)
            save_json_atomic(SKIPPED_FILE, skipped)
            print(f"Purged {purged_music} hallucinated instrumental/music transcripts cleanly.", flush=True)

        # Build re-transcription queue for non-FA & bilingual videos not yet re-transcribed cleanly
        pending = []
        for yt_id, entry in m_videos.items():
            act = entry.get("action")
            if act not in ("retranscribe_non_fa", "retranscribe_bilingual"):
                continue
            existing = transcripts.get(yt_id)
            if existing and existing.get("retranscribedTrueLang"):
                continue
            if args.only_id and yt_id != args.only_id:
                continue
            pending.append(
                {
                    "youtubeVideoId": yt_id,
                    "slug": entry.get("slug") or yt_id,
                    "sourceLang": "bilingual" if act == "retranscribe_bilingual" else entry.get("trueLang", "auto"),
                    "titleFa": entry.get("title") or yt_id,
                    "durationSec": entry.get("durationSec") or 0,
                    "_forceNoCaptions": True,
                    "_manifestAction": act,
                }
            )
        # Process shortest non-Persian videos first so maximum count finishes fast even if quota pauses
        pending.sort(key=lambda x: x.get("durationSec") or 0)
        if args.max_duration_sec > 0:
            pending = [it for it in pending if (it.get("durationSec") or 0) <= args.max_duration_sec]
    elif args.only_id:
        pending = [it for it in items if it["youtubeVideoId"] == args.only_id]
    else:
        pending = [
            it
            for it in items
            if it["youtubeVideoId"] not in transcripts and it["youtubeVideoId"] not in skipped
        ]
        if args.max_duration_sec > 0:
            pending = [it for it in pending if (it.get("durationSec") or 0) <= args.max_duration_sec]

    if args.limit > 0:
        pending = pending[: args.limit]

    if not pending:
        print("All eligible queued videos already have transcripts in transcripts/videos.json!")
        return

    local_model = None
    if args.provider == "local" and not args.captions_only:
        try:
            from faster_whisper import WhisperModel
        except ImportError:
            print("faster-whisper is not installed yet. Run: python scripts/transcribe-audio-asr.py --setup", file=sys.stderr)
            sys.exit(1)

        device = args.device
        compute_type = args.compute_type
        if device == "auto":
            try:
                import ctranslate2
                device = "cuda" if ctranslate2.get_cuda_device_count() > 0 else "cpu"
            except Exception:
                device = "cpu"
        if compute_type == "auto":
            compute_type = "float16" if device == "cuda" else "int8"

        threads = args.cpu_threads if args.cpu_threads > 0 else min(8, os.cpu_count() or 4)
        print(
            f"Loading faster-whisper model={model_name} device={device} "
            f"compute_type={compute_type} cpu_threads={threads} beam_size={args.beam_size}...",
            flush=True,
        )
        local_model = WhisperModel(model_name, device=device, compute_type=compute_type, cpu_threads=threads)

    print(
        f"Ready! Provider={args.provider} model={model_name} | Processing {len(pending)} videos "
        f"(prefer_captions={not args.no_prefer_captions}, captions_only={args.captions_only}).",
        flush=True,
    )

    completed_captions = 0
    completed_asr = 0
    unavailable_count = 0
    failed = 0
    halted_reason = None

    for idx, item in enumerate(pending, start=1):
        yt_id = item["youtubeVideoId"]
        lang = item.get("sourceLang", "fa")
        title = item.get("titleFa", item.get("slug", yt_id))
        t0 = time.time()
        print(f"\n[{idx}/{len(pending)}] {yt_id} ({lang}, {item.get('durationSec', 0)}s) — {title}", flush=True)

        with tempfile.TemporaryDirectory(prefix="makaremi_asr_") as tmp:
            try:
                # Step A: Fast caption-first check unless disabled or manifest true-language re-ASR
                if not args.no_prefer_captions and not item.get("_forceNoCaptions"):
                    cap_segments = try_fetch_matching_captions(
                        yt_id,
                        lang,
                        Path(tmp),
                        cookies_from_browser=args.cookies_from_browser,
                        cookies_file=args.cookies,
                        sleep_sec=args.sleep,
                    )
                    if cap_segments:
                        markdown, chapters = build_markdown_and_chapters(cap_segments, lang)
                        wc = len(markdown.split())
                        if wc >= 35:
                            transcripts[yt_id] = {
                                "key": yt_id,
                                "sourceLang": lang,
                                "method": "youtube_captions",
                                "durationSec": int(cap_segments[-1]["endSec"] or item.get("durationSec") or 0),
                                "wordCount": wc,
                                "chapters": chapters,
                                "segments": cap_segments,
                                "transcriptMarkdown": markdown,
                                "updatedAt": datetime.now(timezone.utc).isoformat(),
                            }
                            save_json_atomic(TRANSCRIPTS_FILE, transcripts)
                            completed_captions += 1
                            print(
                                f"  OK [CAPTION]: {len(cap_segments)} segments, {wc} words "
                                f"in {time.time() - t0:.1f}s (saved checkpoint)",
                                flush=True,
                            )
                            time.sleep(max(1, args.sleep))
                            continue

                if args.captions_only:
                    print("  SKIP [captions-only]: no matching YouTube caption track.", flush=True)
                    time.sleep(max(1, args.sleep))
                    continue

                # Step B: Download lightweight audio + transcribe via Cloud API or Local Whisper
                raw_audio = download_raw_audio(
                    yt_id,
                    Path(tmp),
                    cookies_from_browser=args.cookies_from_browser,
                    cookies_file=args.cookies,
                    sleep_sec=args.sleep,
                )

                detected_chunk_langs: list[str] = []
                if args.provider == "gemini":
                    segments, actual_dur, detected_chunk_langs = transcribe_via_gemini_audio(
                        model_name, api_key, raw_audio, lang, Path(tmp)
                    )
                elif args.provider in ("groq", "openai"):
                    segments, actual_dur, detected_chunk_langs = transcribe_via_cloud_api(
                        args.provider, model_name, api_key, raw_audio, lang, Path(tmp)
                    )
                else:
                    wav_out = Path(tmp) / f"{yt_id}.wav"
                    subprocess.run(
                        ["ffmpeg", "-y", "-i", str(raw_audio), "-ac", "1", "-ar", "16000", "-vn", str(wav_out)],
                        check=True,
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                    )
                    seg_iter, info = local_model.transcribe(
                        str(wav_out),
                        language=lang if lang in ("fa", "fr", "en", "es", "ru") else None,
                        beam_size=args.beam_size,
                        vad_filter=True,
                        vad_parameters={"min_silence_duration_ms": 600},
                        condition_on_previous_text=False,
                        initial_prompt=build_glossary_prompt(lang) or None,
                    )
                    resolved_local_lang = WHISPER_LANG_MAP.get(str(getattr(info, "language", "") or "").lower(), lang)
                    detected_chunk_langs = [resolved_local_lang]
                    segments = []
                    for s in seg_iter:
                        txt = normalize_persian(s.text) if resolved_local_lang == "fa" else s.text.strip()
                        if txt:
                            segments.append(
                                {
                                    "startSec": round(float(s.start), 2),
                                    "endSec": round(float(s.end), 2),
                                    "text": txt,
                                }
                            )
                    actual_dur = float(info.duration or item.get("durationSec") or 0)

                # Determine final resolved sourceLang from actual ASR detections (or actual script ratio for Gemini!)
                final_lang = lang
                if detected_chunk_langs:
                    unique_langs = sorted(set(detected_chunk_langs))
                    if "bilingual" in unique_langs or ("fa" in unique_langs and len(unique_langs) >= 2):
                        final_lang = "bilingual"
                    elif len(unique_langs) == 1:
                        final_lang = unique_langs[0]
                    else:
                        final_lang = max(unique_langs, key=lambda l: detected_chunk_langs.count(l))

                markdown, chapters = build_markdown_and_chapters(segments, final_lang)
                if len(markdown.strip()) < 60:
                    unavailable_count += 1
                    if yt_id in transcripts:
                        del transcripts[yt_id]
                        save_json_atomic(TRANSCRIPTS_FILE, transcripts)
                    skipped[yt_id] = {
                        "youtubeVideoId": yt_id,
                        "slug": item.get("slug"),
                        "reason": f"no_speech_or_music_only ({len(markdown.strip())} chars)",
                        "checkedAt": datetime.now(timezone.utc).isoformat(),
                    }
                    save_json_atomic(SKIPPED_FILE, skipped)
                    print(
                        f"  SKIP [MUSIC/SILENT]: Transcript too short ({len(markdown.strip())} chars); removed & recorded in asr-skipped-unavailable.json.",
                        flush=True,
                    )
                    continue

                rec_payload = {
                    "key": yt_id,
                    "sourceLang": final_lang,
                    "method": "asr_verified",
                    "asrModel": model_name,
                    "retranscribedTrueLang": True if args.manifest_retranscribe else False,
                    "durationSec": int(actual_dur or item.get("durationSec") or 0),
                    "wordCount": len(markdown.split()),
                    "chapters": chapters,
                    "segments": segments,
                    "transcriptMarkdown": markdown,
                    "updatedAt": datetime.now(timezone.utc).isoformat(),
                }
                if args.provider == "gemini":
                    rec_payload["proofreadModel"] = model_name
                    rec_payload["proofreadProvider"] = "gemini_audio"
                    rec_payload["proofreadAt"] = rec_payload["updatedAt"]
                transcripts[yt_id] = rec_payload
                save_json_atomic(TRANSCRIPTS_FILE, transcripts)
                completed_asr += 1
                print(
                    f"  OK [{args.provider.upper()}]: {len(segments)} segments, {transcripts[yt_id]['wordCount']} words "
                    f"in {time.time() - t0:.1f}s (saved checkpoint)",
                    flush=True,
                )
                time.sleep(max(1, args.sleep))

            except YouTubeRateLimitError as rl_err:
                halted_reason = "youtube_rate_limit"
                print(
                    f"\n  HALT [YOUTUBE RATE-LIMIT]: Stopping cleanly with all checkpoints saved.\n  Detail: {rl_err}",
                    file=sys.stderr,
                    flush=True,
                )
                break
            except CloudQuotaExhaustedError as q_err:
                halted_reason = "cloud_quota"
                print(
                    f"\n  HALT [CLOUD QUOTA]: Cloud API quota/billing limit reached. All completed videos are safely saved!\n  Detail: {q_err}",
                    file=sys.stderr,
                    flush=True,
                )
                break
            except YouTubeUnavailableError as unavail_err:
                unavailable_count += 1
                skipped[yt_id] = {
                    "youtubeVideoId": yt_id,
                    "slug": item.get("slug"),
                    "reason": str(unavail_err)[:240],
                    "checkedAt": datetime.now(timezone.utc).isoformat(),
                }
                save_json_atomic(SKIPPED_FILE, skipped)
                print(f"  UNAVAILABLE: recorded {yt_id} in asr-skipped-unavailable.json", flush=True)
            except Exception as exc:
                failed += 1
                print(f"  ERROR on {yt_id}: {exc}", file=sys.stderr, flush=True)

    if completed_asr + completed_captions + unavailable_count > 0:
        try:
            sync_script = ROOT / "scripts" / "sync-video-progress-manifests.py"
            if sync_script.exists():
                subprocess.run([sys.executable, str(sync_script)], check=False)
        except Exception as sync_err:
            print(f"  WARN: manifest sync skipped: {sync_err}", file=sys.stderr, flush=True)

    print(
        f"\n=== ASR RUN SUMMARY: provider={args.provider}, captions={completed_captions}, asr={completed_asr}, "
        f"unavailable={unavailable_count}, failed={failed}, halted={halted_reason}, "
        f"total_saved={len(transcripts)} ===",
        flush=True,
    )


if __name__ == "__main__":
    main()
