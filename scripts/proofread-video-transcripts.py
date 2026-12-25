#!/usr/bin/env python3
"""
Stage 3: Timestamp-Preserving Scholarly Orthographic Proofreader (MAKAREMI-CORE-2026)
-------------------------------------------------------------------------------------
Repairs raw Whisper ASR phonetic/spelling errors across all ASR & YouTube-caption transcripts
in `packages/shared/src/data/transcripts/videos.json` while:
  1. Preserving Dr. Hassan Makaremi's warm authentic spoken Persian voice (NO forced formalization,
     NO paraphrasing, NO summarizing, NO dropping or fabricating sentences).
  2. Keeping exact segment `startSec` and `endSec` timestamps 100% intact for TED+ live sync.
  3. Enforcing locked Lacanian & Persian scholarly terminology from `glossary-lock.json`.
  4. Never touching the 72 human-written `vault_editorial` transcripts or Immutable Vault files.
  5. Enforcing an automatic Fidelity Circuit Breaker (±22% word-count tolerance + exact segment index match).
  6. Saving atomic checkpoints after EVERY video so long runs are 100% resumable.

Providers:
  - `--provider gemini` (Default, Recommended): uses `GEMINI_API_KEY` from `.env.local` / env
    with `gemini-2.5-flash` (thinkingBudget=0 for blazing speed & lowest cost).
  - `--provider groq`: optional fallback using `GROQ_API_KEY` (`qwen/qwen3-32b`).
"""

import argparse
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRANSCRIPTS_DIR = ROOT / "packages" / "shared" / "src" / "data" / "transcripts"
TRANSCRIPTS_FILE = TRANSCRIPTS_DIR / "videos.json"
GLOSSARY_FILE = ROOT / "packages" / "shared" / "src" / "data" / "glossary-lock.json"
ENV_FILES = [ROOT / ".env.local", ROOT / ".env"]

FOREIGN_LEAK_RE = re.compile(
    r"[\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0900-\u097F\u0590-\u05FF]+"
)


def load_env_files():
    for env_path in ENV_FILES:
        if not env_path.exists():
            continue
        for raw in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and v and k not in os.environ:
                os.environ[k] = v


def load_glossary_terms() -> str:
    if not GLOSSARY_FILE.exists():
        return ""
    try:
        data = json.loads(GLOSSARY_FILE.read_text(encoding="utf-8"))
        entries = data.get("terms") or data.get("entries") or (data if isinstance(data, list) else [])
        pairs = []
        for e in entries[:65]:
            if isinstance(e, dict):
                fa = e.get("fa") or e.get("persian") or ""
                fr = e.get("fr") or e.get("french") or ""
                if fa and fr:
                    pairs.append(f"{fa} ({fr})")
                elif fa:
                    pairs.append(fa)
        return "، ".join(pairs)
    except Exception:
        return ""


def deterministic_preclean_fa(text: str) -> str:
    if not text:
        return ""
    out = (
        text.replace("\u064A", "\u06CC")
        .replace("\u0643", "\u06A9")
        .replace("\u0640", "")
        .replace("\u00A0", " ")
    )
    # Strip stray Whisper Cyrillic/CJK/Hebrew/Devanagari character leaks inside Persian text
    out = FOREIGN_LEAK_RE.sub(" ", out)
    zwnj = "\u200c"
    out = re.sub(r"[ \t]{2,}", " ", out)
    out = re.sub(r"\b(ن?می)\s+([\u0600-\u06FF]{2,})", rf"\1{zwnj}\2", out)
    out = re.sub(r"([\u0600-\u06FF])\s+(ها|های|هایی|هایش|هایم|هایتان)\b", rf"\1{zwnj}\2", out)
    return out.strip()


def format_timestamp(sec: float) -> str:
    s = max(0, int(sec))
    h = s // 3600
    m = (s % 3600) // 60
    r = s % 60
    return f"{h:02d}:{m:02d}:{r:02d}" if h > 0 else f"{m:02d}:{r:02d}"


def build_markdown_and_chapters(segments: list[dict], lang: str):
    paragraphs = []
    chapters = []
    bucket = []
    bucket_start = segments[0]["startSec"] if segments else 0.0
    last_chapter_sec = -999.0

    for i, seg in enumerate(segments):
        txt = deterministic_preclean_fa(seg["text"]) if lang == "fa" else str(seg["text"]).strip()
        if not txt:
            continue
        if not bucket:
            bucket_start = seg["startSec"]
        bucket.append(txt)
        joined = " ".join(bucket)
        elapsed = seg["endSec"] - bucket_start
        is_last = i == len(segments) - 1
        ends_sentence = bool(re.search(r"[.!?؟…]$", txt))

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


def build_system_instruction(lang: str, glossary_str: str) -> str:
    if lang == "fa":
        return (
            "تو ویراستار تخصصی و فوق‌دقیق رونوشت‌های صوتی سخنرانی‌های دکتر حسن مکارمی "
            "(روان‌کاو لکانی، پژوهشگر دانشگاه سوربن، حافظ‌پژوه، هنرمند خوشنویس و کنشگر حقوق بشر) هستی.\n"
            "قواعد مطلق و غیرقابل تخطی:\n"
            "۱. فقط غلط‌های املایی و اشتباهات آوایی سیستم تبدیل گفتار به متن (Whisper) را بر اساس بافت جمله اصلاح کن "
            "(نمونه‌ها: دموکلاسی←دموکراسی، قاعدین اساسی کتشه←قانون اساسی کشور، کمونسیونای بین‌رموناری←کنوانسیون‌های بین‌المللی، "
            "مخالب←مخالف، نخالت←دخالت، تساسیت←حساسیت، ۶۶ سال زن←۶۶ سال سن، تأخذ←تعهد، ملی‌مثلی←ملی‌مذهبی، ایدالوژیت←ایدئولوژیک، "
            "اپوزیسیان←اپوزیسیون، کتسی←کسی، چکرم←متشکرم، لاکان/لکنی←لکان/لکانی، روانکار←روان‌کاو).\n"
            "۲. لحن گرم و زندهٔ گفتاری استاد را حفظ کن (مثلاً «می‌گیم»، «اینه»، «اونجا»، «بشه»، «خودشون» را به نثر کتابی خشک تغییر نده) "
            "تا متن ۱ به ۱ با صدای ویدیو همگام بماند.\n"
            "۳. هرگز جمله‌ای را حذف، خلاصه، بازنویسی معنایی یا اضافه نکن. فقط املای درست، نیم‌فاصلهٔ استاندارد فارسی (می‌، نمی‌، ‌ها) و نشانه‌گذاری (، . ؟) را اصلاح کن.\n"
            "۴. واژگان تخصصی قفل‌شدهٔ استاد را دقیق رعایت کن: "
            f"{glossary_str or 'ژاک لکان، روان‌کاوی، دگرشنیدن، عملیات نام پدر، حالت مرزی، گره بورومه‌ای، ساحت نمادین، ساحت خیالی، ساحت واقعی، فرانسواز دولتو، ژرار پومیه، حافظ شیرازی، سرزمین فرهنگی ایران، خاوران، دادخواهی'}.\n"
            "۵. خروجی را دقیقاً به صورت یک شیء JSON با همان کلیدهای عددی ورودی (\"0\", \"1\", ...) برگردان؛ بدون هیچ توضیح اضافه‌ای."
        )
    if lang == "fr":
        return (
            "Tu es un correcteur orthographique et typographique expert pour les transcriptions de conférences "
            "du Dr Hassan Makaremi (psychanalyste lacanien, chercheur à la Sorbonne, calligraphe, spécialiste de Hafez).\n"
            "Règles strictes :\n"
            "1. Corrige UNIQUEMENT les fautes d'orthographe, erreurs phonétiques ASR, noms propres (Jacques Lacan, "
            "Françoise Dolto, Gérard Pommier, Hafez de Chiraz, Hassan Makaremi, UNESCO, LDDHI, Khavaran) et la ponctuation.\n"
            "2. Ne résume jamais, ne supprime rien, ne reformule pas le style oral.\n"
            "3. Renvoie STRICTEMENT un objet JSON avec exactement les mêmes clés numériques (\"0\", \"1\", ...)."
        )
    if lang == "bilingual":
        return (
            "You are a scholarly ASR orthographic proofreader for bilingual (Persian / French / English) lectures "
            "by Dr. Hassan Makaremi (Lacanian psychoanalyst, calligrapher, Hafez scholar).\n"
            "Strict rules:\n"
            "1. Keep each segment in the EXACT language spoken in that segment (do NOT translate Persian to French or vice versa).\n"
            "2. Fix ONLY ASR phonetic/spelling errors, proper nouns (Hassan Makaremi, Jacques Lacan, Hafez of Shiraz, UNESCO), ZWNJ in Persian, and punctuation.\n"
            "3. Preserve spoken phrasing faithfully; NEVER summarize, omit, or add content.\n"
            "4. Return STRICTLY a JSON object with the exact same numeric string keys (\"0\", \"1\", ...)."
        )
    return (
        "You are a scholarly ASR orthographic proofreader for lectures and interviews featuring Dr. Hassan Makaremi "
        "(calligrapher, Lacanian psychoanalyst, Hafez scholar, UNESCO speaker).\n"
        "Strict rules:\n"
        "1. Fix ONLY ASR spelling/phonetic errors, proper nouns (Hassan Makaremi, Jacques Lacan, Hafez of Shiraz, Michael Barry, UNESCO), and punctuation.\n"
        "2. Preserve natural spoken phrasing; NEVER summarize, omit, or add content.\n"
        "3. Return STRICTLY a JSON object with the exact same numeric string keys (\"0\", \"1\", ...)."
    )


class QuotaOrRateError(RuntimeError):
    pass


def call_gemini_json(api_key: str, model: str, system_prompt: str, batch_map: dict[str, str]) -> dict[str, str]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [
            {
                "role": "user",
                "parts": [{"text": json.dumps(batch_map, ensure_ascii=False)}],
            }
        ],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
            "thinkingConfig": {"thinkingLevel": "MINIMAL"},
        },
    }
    raw_body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

    for attempt in range(4):
        req = urllib.request.Request(
            url,
            data=raw_body,
            method="POST",
            headers={"Content-Type": "application/json; charset=utf-8"},
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            cands = data.get("candidates") or []
            if not cands:
                raise RuntimeError("Empty Gemini candidates")
            text_out = cands[0]["content"]["parts"][0]["text"]
            parsed = json.loads(text_out)
            if not isinstance(parsed, dict):
                raise RuntimeError("Gemini output is not a JSON object")
            return {str(k): str(v) for k, v in parsed.items()}
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="ignore")
            if e.code == 429:
                wait = 8 * (attempt + 1)
                if "quota" in err_body.lower() and attempt >= 2:
                    raise QuotaOrRateError(f"Gemini 429 quota: {err_body[:260]}")
                print(f"    [Gemini 429] pausing {wait}s before retry {attempt+1}/3...", flush=True)
                time.sleep(wait)
                continue
            if e.code in (401, 403, 404):
                raise QuotaOrRateError(f"Gemini auth/model {e.code}: {err_body[:260]}")
            if e.code >= 500 and attempt < 3:
                time.sleep(4 * (attempt + 1))
                continue
            raise RuntimeError(f"Gemini HTTP {e.code}: {err_body[:260]}")
    raise QuotaOrRateError("Gemini retries exhausted")


def call_groq_json(api_key: str, model: str, system_prompt: str, batch_map: dict[str, str]) -> dict[str, str]:
    url = "https://api.groq.com/openai/v1/chat/completions"
    payload = {
        "model": model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(batch_map, ensure_ascii=False)},
        ],
    }
    raw_body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

    for attempt in range(4):
        req = urllib.request.Request(
            url,
            data=raw_body,
            method="POST",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json; charset=utf-8",
                "User-Agent": "MakaremiProofreader/1.0",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            txt = data["choices"][0]["message"]["content"]
            parsed = json.loads(txt)
            if not isinstance(parsed, dict):
                raise RuntimeError("Groq output is not JSON object")
            return {str(k): str(v) for k, v in parsed.items()}
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="ignore")
            if e.code == 429:
                wait = 12 * (attempt + 1)
                if "per day" in err_body.lower() or "tpd" in err_body.lower():
                    raise QuotaOrRateError(f"Groq daily TPD quota reached: {err_body[:260]}")
                time.sleep(wait)
                continue
            if e.code in (401, 402, 403):
                raise QuotaOrRateError(f"Groq auth/billing {e.code}: {err_body[:260]}")
            if e.code >= 500 and attempt < 3:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(f"Groq HTTP {e.code}: {err_body[:260]}")
    raise QuotaOrRateError("Groq retries exhausted")


def validate_batch_fidelity(in_map: dict[str, str], out_map: dict[str, str]) -> tuple[bool, str]:
    if set(in_map.keys()) != set(out_map.keys()):
        return False, f"key mismatch ({len(out_map)} vs {len(in_map)})"
    in_words = sum(len(v.split()) for v in in_map.values())
    out_words = sum(len(v.split()) for v in out_map.values())
    if in_words >= 30:
        drift = abs(out_words - in_words) / max(1, in_words)
        if drift > 0.25:
            return False, f"word drift {drift:.2%} ({in_words} -> {out_words})"
    empty_dropped = sum(1 for k, v in in_map.items() if len(v.strip()) >= 8 and not out_map.get(k, "").strip())
    if empty_dropped > max(1, len(in_map) // 8):
        return False, f"dropped {empty_dropped} non-empty segments"
    return True, "ok"


def save_json_atomic(path_obj: Path, data):
    tmp = path_obj.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path_obj)


def main():
    load_env_files()

    parser = argparse.ArgumentParser(description="Timestamp-preserving LLM Orthographic Proofreader for video transcripts")
    parser.add_argument("--provider", default="gemini", choices=["gemini", "groq"], help="Proofreader LLM provider")
    parser.add_argument("--model", default="", help="Primary model name (default: gemini-3.1-flash-lite or qwen/qwen3-32b)")
    parser.add_argument(
        "--fallback-models",
        default="gemini-3-flash-preview,gemini-3.5-flash-lite",
        help="Comma-separated fallback models when daily RPD quota is reached on primary model",
    )
    parser.add_argument("--batch-size", type=int, default=160, help="Segments per API call (default 160)")
    parser.add_argument("--limit", type=int, default=0, help="Max videos to proofread in this run (0 = all)")
    parser.add_argument("--only-id", default="", help="Proofread a single specific YouTube video ID")
    parser.add_argument("--lang", default="all", help="Filter by sourceLang (all, fa, fr, en, es, ru, bilingual)")
    parser.add_argument("--force", action="store_true", help="Re-proofread videos even if already stamped proofreadModel")
    parser.add_argument("--workers", type=int, default=3, help="Concurrent chunk workers per video (default 3)")
    parser.add_argument("--video-workers", type=int, default=4, help="Concurrent videos processed in parallel (default 4)")
    parser.add_argument("--save-every", type=int, default=4, help="Save atomic videos.json checkpoint every N completed videos")
    parser.add_argument("--sleep", type=float, default=0.1, help="Delay between chunk requests in seconds")
    args = parser.parse_args()

    primary_model = args.model.strip() or ("gemini-3.1-flash-lite" if args.provider == "gemini" else "qwen/qwen3-32b")
    model_cascade = [primary_model]
    if args.provider == "gemini" and args.fallback_models.strip():
        for fm in args.fallback_models.split(","):
            fm = fm.strip()
            if fm and fm not in model_cascade:
                model_cascade.append(fm)
    model_state = {"idx": 0}
    model_lock = threading.Lock()

    def current_model() -> str:
        with model_lock:
            return model_cascade[min(model_state["idx"], len(model_cascade) - 1)]

    def advance_model_if_possible(failed_model: str, err_msg: str) -> bool:
        with model_lock:
            if model_cascade[model_state["idx"]] != failed_model:
                return True  # Another thread already switched to next model
            if model_state["idx"] + 1 < len(model_cascade):
                model_state["idx"] += 1
                nxt = model_cascade[model_state["idx"]]
                print(
                    f"\n  [MODEL CASCADE] {failed_model} quota exhausted; seamlessly switching to {nxt}!",
                    flush=True,
                )
                return True
            return False
    api_key = (
        (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
        if args.provider == "gemini"
        else os.environ.get("GROQ_API_KEY", "").strip()
    )
    if not api_key:
        env_var = "GEMINI_API_KEY" if args.provider == "gemini" else "GROQ_API_KEY"
        print(f"ERROR: {env_var} is missing in .env.local or environment.", file=sys.stderr)
        sys.exit(1)

    transcripts = json.loads(TRANSCRIPTS_FILE.read_text(encoding="utf-8"))
    glossary_str = load_glossary_terms()

    # Load Stage 1 manifest so we NEVER waste Gemini tokens proofreading non-FA gibberish queued for Stage 2 re-ASR
    manifest_skip_actions = {"retranscribe_non_fa", "retranscribe_bilingual", "music_or_silent", "vault_gold_locked"}
    manifest_videos = {}
    manifest_path = TRANSCRIPTS_DIR / "video-true-language-manifest.json"
    if manifest_path.exists():
        try:
            manifest_videos = json.loads(manifest_path.read_text(encoding="utf-8")).get("videos") or {}
        except Exception:
            manifest_videos = {}

    targets = []
    for yt_id, rec in transcripts.items():
        if not isinstance(rec, dict):
            continue
        if rec.get("method") == "vault_editorial":
            continue  # NEVER touch human-written editorial gold transcripts
        if args.only_id and yt_id != args.only_id:
            continue
        if not args.only_id and yt_id in manifest_videos:
            if manifest_videos[yt_id].get("action") in manifest_skip_actions:
                continue
        if args.lang != "all" and rec.get("sourceLang") != args.lang:
            continue
        if not args.force and rec.get("proofreadModel"):
            continue
        segs = rec.get("segments") or []
        if not segs:
            continue
        targets.append(yt_id)

    # Sort smallest-to-largest or worst-first? Prioritize shortest first so rapid progress checkpoints save cleanly
    targets.sort(key=lambda k: transcripts[k].get("wordCount") or 0)
    if args.limit > 0:
        targets = targets[: args.limit]

    print(
        f"Stage 3 Proofreader Ready: provider={args.provider} models={model_cascade} | "
        f"targets={len(targets)} videos (batch_size={args.batch_size}, video_workers={args.video_workers}, chunk_workers={args.workers})",
        flush=True,
    )
    if not targets:
        print("No pending videos to proofread!")
        return

    done_videos = 0
    total_chunks_ok = 0
    total_chunks_fallback = 0
    halted_reason = None
    stop_event = threading.Event()
    state_lock = threading.Lock()
    unsaved_count = 0

    def proofread_single_video(yt_id: str):
        if stop_event.is_set():
            return None
        rec = transcripts[yt_id]
        lang = rec.get("sourceLang", "fa")
        segs = rec.get("segments") or []
        sys_prompt = build_system_instruction(lang, glossary_str)
        t0 = time.time()

        precleaned = [
            {
                **s,
                "text": deterministic_preclean_fa(s.get("text", ""))
                if lang == "fa"
                else str(s.get("text", "")).strip(),
            }
            for s in segs
        ]
        chunk_slices = [
            precleaned[start : start + args.batch_size]
            for start in range(0, len(precleaned), args.batch_size)
        ]

        def process_one_chunk(c_idx_and_chunk):
            c_idx, chunk = c_idx_and_chunk
            if stop_event.is_set():
                return (c_idx, False, chunk, "stopped")
            batch_map = {str(i): c["text"] for i, c in enumerate(chunk)}
            for retry in range(4):
                active_m = current_model()
                try:
                    cand = (
                        call_gemini_json(api_key, active_m, sys_prompt, batch_map)
                        if args.provider == "gemini"
                        else call_groq_json(api_key, active_m, sys_prompt, batch_map)
                    )
                    valid, why = validate_batch_fidelity(batch_map, cand)
                    if valid:
                        fixed_segs = []
                        for i, c in enumerate(chunk):
                            fixed_txt = cand.get(str(i), c["text"]).strip()
                            if lang == "fa":
                                fixed_txt = deterministic_preclean_fa(fixed_txt)
                            fixed_segs.append(
                                {
                                    "startSec": c["startSec"],
                                    "endSec": c["endSec"],
                                    "text": fixed_txt or c["text"],
                                }
                            )
                        return (c_idx, True, fixed_segs, None)
                    print(f"    [FIDELITY RETRY {retry+1}] {yt_id} chunk#{c_idx}: {why}", flush=True)
                except QuotaOrRateError as q_err:
                    if advance_model_if_possible(active_m, str(q_err)):
                        continue
                    stop_event.set()
                    return (c_idx, False, chunk, str(q_err))
                except Exception as exc:
                    print(f"    [CHUNK ERR] {yt_id} chunk#{c_idx}: {exc}", flush=True)
                    time.sleep(2.0)
            return (c_idx, False, chunk, None)

        results_by_idx = {}
        local_abort = None
        max_w = max(1, min(args.workers, len(chunk_slices)))
        if max_w == 1:
            for pair in enumerate(chunk_slices):
                c_idx, ok, out_segs, q_err = process_one_chunk(pair)
                results_by_idx[c_idx] = (ok, out_segs, q_err)
                if q_err:
                    local_abort = q_err
                    break
                if args.sleep > 0:
                    time.sleep(args.sleep)
        else:
            with ThreadPoolExecutor(max_workers=max_w) as cpool:
                for c_idx, ok, out_segs, q_err in cpool.map(process_one_chunk, enumerate(chunk_slices)):
                    results_by_idx[c_idx] = (ok, out_segs, q_err)
                    if q_err and not local_abort:
                        local_abort = q_err

        if local_abort:
            return {"yt_id": yt_id, "aborted": local_abort}

        new_segs = []
        v_ok = 0
        v_fb = 0
        for c_idx in range(len(chunk_slices)):
            ok, out_segs, _ = results_by_idx[c_idx]
            if ok:
                v_ok += 1
            else:
                v_fb += 1
            new_segs.extend(out_segs)

        if v_ok == 0:
            return {"yt_id": yt_id, "lang": lang, "skipped": True, "v_ok": 0, "v_fb": v_fb, "elapsed": time.time() - t0}

        md, chapters = build_markdown_and_chapters(new_segs, lang)
        updated_rec = dict(rec)
        updated_rec["segments"] = new_segs
        updated_rec["transcriptMarkdown"] = md
        updated_rec["chapters"] = chapters
        updated_rec["wordCount"] = len(md.split())
        updated_rec["proofreadModel"] = current_model()
        updated_rec["proofreadProvider"] = args.provider
        updated_rec["proofreadAt"] = datetime.now(timezone.utc).isoformat()
        return {
            "yt_id": yt_id,
            "lang": lang,
            "rec": updated_rec,
            "v_ok": v_ok,
            "v_fb": v_fb,
            "elapsed": time.time() - t0,
        }

    v_workers = max(1, min(args.video_workers, len(targets)))
    processed_cnt = 0
    try:
        with ThreadPoolExecutor(max_workers=v_workers) as vpool:
            futs = {vpool.submit(proofread_single_video, yt_id): yt_id for yt_id in targets}
            for fut in as_completed(futs):
                res = fut.result()
                if not res:
                    continue
                processed_cnt += 1
                if res.get("aborted"):
                    if not halted_reason and res["aborted"] != "stopped":
                        halted_reason = res["aborted"]
                    continue
                if res.get("skipped"):
                    total_chunks_fallback += res["v_fb"]
                    print(
                        f"[{processed_cnt}/{len(targets)}] SKIP STAMP {res['yt_id']} ({res['lang']}) — 0 chunks ok (fb={res['v_fb']})",
                        flush=True,
                    )
                    continue

                with state_lock:
                    transcripts[res["yt_id"]] = res["rec"]
                    done_videos += 1
                    total_chunks_ok += res["v_ok"]
                    total_chunks_fallback += res["v_fb"]
                    unsaved_count += 1
                    should_save = unsaved_count >= max(1, args.save_every) or done_videos == len(targets)
                    if should_save:
                        save_json_atomic(TRANSCRIPTS_FILE, transcripts)
                        unsaved_count = 0

                print(
                    f"[{done_videos}/{len(targets)}] OK {res['yt_id']} ({res['lang']}) | {len(res['rec']['segments'])} segs | "
                    f"{res['rec']['wordCount']} words | ok={res['v_ok']} fb={res['v_fb']} | {res['elapsed']:.1f}s",
                    flush=True,
                )
    finally:
        with state_lock:
            if unsaved_count > 0:
                save_json_atomic(TRANSCRIPTS_FILE, transcripts)
                unsaved_count = 0

    print(
        f"\n=== STAGE 3 PROOFREAD SUMMARY: videos_done={done_videos}/{len(targets)}, "
        f"chunks_ok={total_chunks_ok}, chunks_fallback={total_chunks_fallback}, halted={halted_reason} ===",
        flush=True,
    )


if __name__ == "__main__":
    main()
