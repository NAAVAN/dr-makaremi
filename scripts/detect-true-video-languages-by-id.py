#!/usr/bin/env python3
"""
Stage 1: Zero-Token True Spoken-Language Detector via YouTube Metadata & Local Lexicon Forensics
------------------------------------------------------------------------------------------------
Inspects ONLY YouTube metadata (via `yt-dlp --skip-download --dump-single-json`) for suspect IDs
plus local statistical lexicon hit-rate against Dr. Makaremi's authentic human-written Vault corpus.
ZERO audio downloaded, ZERO LLM tokens consumed!

Output:
  packages/shared/src/data/transcripts/video-true-language-manifest.json
"""

import json
import re
import subprocess
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRANSCRIPTS_DIR = ROOT / "packages" / "shared" / "src" / "data" / "transcripts"
TRANSCRIPTS_FILE = TRANSCRIPTS_DIR / "videos.json"
MANIFEST_OUT = TRANSCRIPTS_DIR / "video-true-language-manifest.json"
VAULT_VIDEOS_FILE = ROOT / "packages" / "shared" / "src" / "data" / "vault" / "videos.json"
CHANNEL_VIDEOS_FILE = (
    ROOT / "packages" / "shared" / "src" / "data" / "curator-overlays" / "youtube-channel-videos.json"
)

FOREIGN_SCRIPT_RE = re.compile(
    r"[\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0900-\u097F\u0590-\u05FF]"
)
INSTRUMENTAL_TITLE_RE = re.compile(
    r"(relaxing\s+piano\s+music|mozart\s+oboe\s+concerto|sleep\s+music|stress\s+relief|white\s+paradis|some\s+minutes\s+with\s+damavand|piano\s+[aà]\s+quatre\s+mains)",
    re.IGNORECASE,
)
BILINGUAL_TITLE_RE = re.compile(
    r"(soir[eé]e\s+de\s+po[eé]sie.*persane\s+fran[cç]ais|persian\s+english\s+subtitle|po[eé]sie\s+budapest|calligraphy\s+therapy\s+persian|bilingue|dوزبانه|دو\s*زبانه)",
    re.IGNORECASE,
)
FR_TITLE_RE = re.compile(
    r"[éèêëàâçùûôîïœæ]|\b(le|la|les|de|des|du|une|pour|dans|avec|conf[eé]rence|exposition|soir[eé]e|po[eé]sie|strat[eé]gie|diversit[eé]|maire|parle|ao[uû]t|f[eé]v|juillet|mars|avril|version\s+longue|registre\s+des\s+actions|pr[eé]sent)\b",
    re.IGNORECASE,
)
ES_TITLE_RE = re.compile(
    r"\b(miradas|caligraf[ií]a|semana\s+del\s+cine|iran[ií]|pintor|cal[ií]grafo|abril)\b",
    re.IGNORECASE,
)
RU_TITLE_RE = re.compile(r"[\u0400-\u04FF]")
EN_TITLE_RE = re.compile(
    r"\b(presents|romance\s+of\s+alexander|library|conversation|films\s+and\s+festivals|human\s+rights|session\s+of\s+hrc|important[s]?\s+concepts|all\s+human\s+beings|met\s+with\s+protests|exhibition|women'?s\s+day)\b",
    re.IGNORECASE,
)


def tok_fa(text: str) -> list[str]:
    return re.findall(r"[\u0600-\u06FF\u200c]{2,}", text or "")


def norm_w(w: str) -> str:
    return w.replace("\u200c", "").replace("\u064a", "\u06cc").replace("\u0643", "\u06a9")


def build_human_persian_lexicon(t_map: dict) -> tuple[set[str], set[str]]:
    lex = Counter()
    for rel in (
        "packages/shared/src/data/vault/articles.json",
        "packages/shared/src/data/vault/books.json",
        "packages/shared/src/data/vault/poems.json",
    ):
        data = json.loads((ROOT / rel).read_text(encoding="utf-8"))
        for item in data:
            for tr in item.get("translations") or []:
                for field in (
                    "title",
                    "subtitle",
                    "executive_summary",
                    "body_markdown",
                    "synopsis",
                    "table_of_contents_markdown",
                    "sample_chapter_markdown",
                ):
                    val = tr.get(field)
                    if isinstance(val, str):
                        lex.update(tok_fa(val))

    for rec in t_map.values():
        if isinstance(rec, dict) and rec.get("method") == "vault_editorial":
            lex.update(tok_fa(rec.get("transcriptMarkdown") or ""))

    exact = {w for w, c in lex.items() if c >= 2}
    normed = {norm_w(w) for w in exact}
    return exact, normed


def probe_youtube_metadata(yt_id: str) -> dict:
    url = f"https://www.youtube.com/watch?v={yt_id}"
    cmd = [
        sys.executable,
        "-m",
        "yt_dlp",
        "--skip-download",
        "--dump-single-json",
        "--no-warnings",
        url,
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=45)
        if proc.returncode != 0:
            err = (proc.stderr or proc.stdout or "").strip()
            return {"ok": False, "error": err[:220]}
        d = json.loads(proc.stdout)
        ac = list((d.get("automatic_captions") or {}).keys())
        orig_ac = [k for k in ac if k.endswith("-orig")]
        subs = list((d.get("subtitles") or {}).keys())
        return {
            "ok": True,
            "ytLanguage": d.get("language"),
            "origAutoCaps": orig_ac,
            "subtitles": subs,
            "categories": d.get("categories") or [],
            "duration": d.get("duration") or 0,
            "ytTitle": d.get("title") or "",
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:220]}


def normalize_lang_code(raw: str | None) -> str | None:
    if not raw:
        return None
    base = raw.lower().split("-")[0].strip()
    if base in ("fa", "fr", "en", "es", "ru", "de", "ar", "it"):
        return base
    return None


def classify_video(
    yt_id: str,
    rec: dict,
    meta_info: dict,
    hit_rate: float,
    uniq_4g: float,
    foreign_script_hits: int,
    yt_probe: dict | None,
) -> dict:
    method = rec.get("method", "unknown")
    cur_lang = rec.get("sourceLang", "fa")
    title = meta_info.get("title") or ""
    has_fa_title = bool(re.search(r"[\u0600-\u06FF]", title))
    word_count = rec.get("wordCount") or 0

    if method == "vault_editorial":
        return {
            "action": "vault_gold_locked",
            "trueLang": cur_lang,
            "reason": "Human-written Vault editorial transcript (locked)",
        }

    # 1. Instrumental / Music-only detection
    yt_cats = [c.lower() for c in (yt_probe or {}).get("categories", [])]
    if INSTRUMENTAL_TITLE_RE.search(title):
        return {
            "action": "music_or_silent",
            "trueLang": "none",
            "reason": "Instrumental/music video with Whisper hallucinations",
        }
    if "music" in yt_cats and not has_fa_title and (uniq_4g < 0.60 or hit_rate < 0.75):
        return {
            "action": "music_or_silent",
            "trueLang": "none",
            "reason": f"YouTube category=Music with low Persian coherence (hit={hit_rate:.3f}, 4g={uniq_4g:.3f})",
        }
    if uniq_4g < 0.45 and word_count < 120:
        return {
            "action": "music_or_silent",
            "trueLang": "none",
            "reason": f"Short looping Whisper hallucination (4g={uniq_4g:.3f}, w={word_count})",
        }

    # Extract authoritative YouTube language signals
    yt_lang = normalize_lang_code((yt_probe or {}).get("ytLanguage"))
    orig_caps = (yt_probe or {}).get("origAutoCaps") or []
    # When YouTube lists a single *-orig auto-caption track, it is YouTube's ASR-detected original audio language!
    single_orig_lang = normalize_lang_code(orig_caps[0]) if len(orig_caps) == 1 else None
    has_fa_orig = any(k.startswith("fa") for k in orig_caps)
    has_fr_orig = any(k.startswith("fr") for k in orig_caps)
    has_en_orig = any(k.startswith("en") for k in orig_caps)
    has_es_orig = any(k.startswith("es") for k in orig_caps)
    has_ru_orig = any(k.startswith("ru") for k in orig_caps)

    # 2. Explicit bilingual events (French/English host or recitation + Persian speech)
    if BILINGUAL_TITLE_RE.search(title):
        return {
            "action": "retranscribe_bilingual",
            "trueLang": "bilingual",
            "reason": "Explicitly bilingual/multilingual video title — requires chunk auto-detect ASR",
        }

    # 3. Direct authoritative YouTube single-language confirmation (non-Persian!)
    authoritative_non_fa = None
    if single_orig_lang and single_orig_lang != "fa":
        authoritative_non_fa = single_orig_lang
    elif yt_lang and yt_lang != "fa" and not has_fa_orig:
        authoritative_non_fa = yt_lang

    # Special case: Russian/Spanish/English/French titles where YouTube confirms non-FA OR hit_rate is clearly non-FA
    if authoritative_non_fa:
        # Wait: sometimes a Persian talk hosted on a French account has yt_lang='fr' even when audio is genuinely Persian (hit >= 0.82)!
        # Distinguish genuine Persian speech from French-forced-into-Persian gibberish using hit_rate!
        if cur_lang == "fa":
            if hit_rate < 0.80 or foreign_script_hits > 0:
                return {
                    "action": "retranscribe_non_fa",
                    "trueLang": authoritative_non_fa,
                    "reason": f"YouTube metadata={authoritative_non_fa} (orig={orig_caps}) & low Persian hit={hit_rate:.3f} (was forced fa!)",
                }
            # High Persian hit_rate >= 0.80 despite yt_lang=fr -> check if it's genuinely Persian OR French-hosted bilingual!
            if single_orig_lang == authoritative_non_fa and not has_fa_title:
                return {
                    "action": "retranscribe_bilingual",
                    "trueLang": "bilingual",
                    "reason": f"YouTube orig_auto_cap={single_orig_lang} with Latin title & hit={hit_rate:.3f} — verify via auto-detect ASR",
                }
        else:
            # Already transcribed as non-FA! Verify it matches authoritative language
            if cur_lang == authoritative_non_fa:
                return {
                    "action": "proofread_non_fa_only",
                    "trueLang": cur_lang,
                    "reason": f"Already transcribed in true language ({cur_lang}); needs proofreading only",
                }
            return {
                "action": "retranscribe_non_fa",
                "trueLang": authoritative_non_fa,
                "reason": f"Current lang={cur_lang} mismatches YouTube orig={authoritative_non_fa}",
            }

    # 4. Already non-FA transcripts without conflicting YouTube signal
    if cur_lang in ("fr", "en", "es", "ru"):
        return {
            "action": "proofread_non_fa_only",
            "trueLang": cur_lang,
            "reason": f"Existing {cur_lang} ASR/caption transcript — ready for proofreading",
        }

    # 5. Foreign-script leaks inside Persian OR severe Persian lexicon failure on Latin-titled video
    if foreign_script_hits >= 5 or (not has_fa_title and hit_rate < 0.75):
        guessed = (
            "ru"
            if (has_ru_orig or RU_TITLE_RE.search(title))
            else "es"
            if (has_es_orig or ES_TITLE_RE.search(title))
            else "fr"
            if (has_fr_orig or FR_TITLE_RE.search(title))
            else "en"
            if (has_en_orig or EN_TITLE_RE.search(title))
            else "auto"
        )
        return {
            "action": "retranscribe_bilingual" if guessed == "auto" else "retranscribe_non_fa",
            "trueLang": "bilingual" if guessed == "auto" else guessed,
            "reason": f"Severe Persian anomaly (hit={hit_rate:.3f}, foreign_chars={foreign_script_hits}, orig={orig_caps})",
        }

    # 6. Remaining Latin-titled videos with moderate hit_rate (0.75..0.81) where YouTube had NO fa-orig -> auto-detect verify!
    if not has_fa_title and hit_rate < 0.81 and not has_fa_orig:
        if has_fr_orig or has_en_orig or has_es_orig or has_ru_orig:
            target = (
                "fr"
                if has_fr_orig
                else "en"
                if has_en_orig
                else "es"
                if has_es_orig
                else "ru"
            )
            return {
                "action": "retranscribe_bilingual",
                "trueLang": "bilingual",
                "reason": f"Latin title + hit={hit_rate:.3f} + YouTube orig={orig_caps} (auto-detect safe re-ASR)",
            }

    # 7. Genuine Persian ASR / Captions video -> Stage 3 Gemini 2.5 Flash Orthographic Proofreading ONLY!
    return {
        "action": "proofread_fa_only",
        "trueLang": "fa",
        "reason": f"Genuine Persian audio (hit={hit_rate:.3f}, yt_lang={yt_lang}, orig={orig_caps})",
    }


def main():
    t_map = json.loads(TRANSCRIPTS_FILE.read_text(encoding="utf-8"))
    if "transcripts" in t_map:
        t_map = t_map["transcripts"]

    v_vault = json.loads(VAULT_VIDEOS_FILE.read_text(encoding="utf-8"))
    v_ch_raw = json.loads(CHANNEL_VIDEOS_FILE.read_text(encoding="utf-8"))
    v_ch = v_ch_raw.get("videos", v_ch_raw) if isinstance(v_ch_raw, dict) else v_ch_raw

    meta = {}
    for v in v_vault + v_ch:
        yt = (v.get("youtube_video_id") or "").strip()
        if yt and yt not in meta:
            t0 = (v.get("translations") or [{}])[0]
            meta[yt] = {
                "slug": v.get("slug") or "",
                "title": (t0.get("title") or "").strip(),
                "lc": (t0.get("languages_code") or "").strip(),
                "series": v.get("series_slug") or "",
                "dur": v.get("duration_sec") or v.get("duration_seconds") or 0,
            }

    exact_lex, norm_lex = build_human_persian_lexicon(t_map)

    # Load previous manifest cache so yt-dlp probes are resumable and never repeated
    prev_probes = {}
    if MANIFEST_OUT.exists():
        try:
            old = json.loads(MANIFEST_OUT.read_text(encoding="utf-8"))
            for k, entry in (old.get("videos") or {}).items():
                if isinstance(entry.get("ytProbe"), dict) and entry["ytProbe"].get("ok"):
                    prev_probes[k] = entry["ytProbe"]
        except Exception:
            pass

    stats_by_id = {}
    probe_targets = []
    for yt_id, rec in t_map.items():
        if not isinstance(rec, dict):
            continue
        md = rec.get("transcriptMarkdown") or ""
        fa_words = tok_fa(md)
        n_fa = len(fa_words)
        hits = sum(1 for w in fa_words if (w in exact_lex or norm_w(w) in norm_lex))
        hit_rate = round(hits / n_fa, 3) if n_fa > 0 else 1.0

        all_w = re.findall(r"\S+", re.sub(r"\*\*\[\d{1,2}:\d{2}(?::\d{2})?\]\*\*", "", md))
        if len(all_w) >= 20:
            grams = [" ".join(all_w[i : i + 4]) for i in range(len(all_w) - 3)]
            uniq_4g = round(len(set(grams)) / len(grams), 3)
        else:
            uniq_4g = 1.0

        foreign_hits = len(FOREIGN_SCRIPT_RE.findall(md)) if rec.get("sourceLang") == "fa" else 0
        info = meta.get(yt_id, {"slug": yt_id, "title": yt_id, "lc": "", "series": "", "dur": 0})
        has_fa_title = bool(re.search(r"[\u0600-\u06FF]", info["title"]))

        stats_by_id[yt_id] = {
            "hit_rate": hit_rate,
            "uniq_4g": uniq_4g,
            "foreign_hits": foreign_hits,
            "n_fa": n_fa,
            "has_fa_title": has_fa_title,
            "info": info,
        }

        if rec.get("method") == "vault_editorial":
            continue

        # Probe YouTube metadata ONLY for suspect IDs (zero waste on clear Persian talks!)
        is_suspect = (
            not has_fa_title
            or rec.get("sourceLang") != "fa"
            or hit_rate < 0.78
            or uniq_4g < 0.72
            or foreign_hits > 0
            or bool(INSTRUMENTAL_TITLE_RE.search(info["title"]))
            or bool(BILINGUAL_TITLE_RE.search(info["title"]))
        )
        if is_suspect and yt_id not in prev_probes:
            probe_targets.append(yt_id)

    print(
        f"Stage 1: Total transcripts={len(t_map)} | Cached probes={len(prev_probes)} | "
        f"New YouTube ID metadata probes needed={len(probe_targets)}",
        flush=True,
    )

    probes = dict(prev_probes)
    if probe_targets:
        t0 = time.time()
        done = 0
        with ThreadPoolExecutor(max_workers=4) as pool:
            futs = {pool.submit(probe_youtube_metadata, yt_id): yt_id for yt_id in probe_targets}
            for fut in as_completed(futs):
                yt_id = futs[fut]
                probes[yt_id] = fut.result()
                done += 1
                if done % 15 == 0 or done == len(probe_targets):
                    ok_cnt = sum(1 for k in probe_targets if probes.get(k, {}).get("ok"))
                    print(
                        f"  Probed {done}/{len(probe_targets)} IDs ({ok_cnt} ok) in {time.time()-t0:.1f}s...",
                        flush=True,
                    )

    videos_out = {}
    action_counts = Counter()
    lang_counts = Counter()
    re_asr_dur_sec = 0

    for yt_id, rec in t_map.items():
        if not isinstance(rec, dict):
            continue
        st = stats_by_id[yt_id]
        yt_probe = probes.get(yt_id)
        decision = classify_video(
            yt_id=yt_id,
            rec=rec,
            meta_info=st["info"],
            hit_rate=st["hit_rate"],
            uniq_4g=st["uniq_4g"],
            foreign_script_hits=st["foreign_hits"],
            yt_probe=yt_probe,
        )
        action_counts[decision["action"]] += 1
        lang_counts[decision["trueLang"]] += 1
        if decision["action"] in ("retranscribe_non_fa", "retranscribe_bilingual"):
            re_asr_dur_sec += int(rec.get("durationSec") or st["info"].get("dur") or 0)

        videos_out[yt_id] = {
            "youtubeVideoId": yt_id,
            "slug": st["info"]["slug"],
            "title": st["info"]["title"],
            "series": st["info"]["series"],
            "currentMethod": rec.get("method"),
            "currentLang": rec.get("sourceLang"),
            "durationSec": int(rec.get("durationSec") or st["info"].get("dur") or 0),
            "wordCount": rec.get("wordCount") or 0,
            "persianLexiconHitRate": st["hit_rate"],
            "uniq4Gram": st["uniq_4g"],
            "foreignScriptHits": st["foreign_hits"],
            "action": decision["action"],
            "trueLang": decision["trueLang"],
            "reason": decision["reason"],
            "ytProbe": yt_probe,
        }

    manifest = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "totalVideos": len(videos_out),
        "actionCounts": dict(action_counts),
        "trueLangCounts": dict(lang_counts),
        "retranscribeTotalHours": round(re_asr_dur_sec / 3600.0, 2),
        "videos": videos_out,
    }
    MANIFEST_OUT.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print("\n=== STAGE 1 COMPLETE: TRUE LANGUAGE MANIFEST GENERATED ===")
    print("Action counts:", dict(action_counts))
    print("True language counts:", dict(lang_counts))
    print(f"Total audio to re-transcribe in Stage 2: {re_asr_dur_sec/3600.0:.2f} hours")

    print("\n--- MUSIC / SILENT HALLUCINATIONS TO PURGE ---")
    for e in videos_out.values():
        if e["action"] == "music_or_silent":
            print(f"  {e['youtubeVideoId']} | w={e['wordCount']:5d} | {e['title'][:75]} | {e['reason']}")

    print("\n--- NON-PERSIAN VIDEOS TO RE-TRANSCRIBE IN TRUE LANGUAGE ---")
    for e in sorted(
        (x for x in videos_out.values() if x["action"] == "retranscribe_non_fa"),
        key=lambda x: (x["trueLang"], -x["wordCount"]),
    ):
        print(f"  {e['youtubeVideoId']} | {e['currentLang']}->{e['trueLang']:2s} | hit={e['persianLexiconHitRate']:.3f} | w={e['wordCount']:5d} | {e['title'][:65]}")

    print("\n--- BILINGUAL / AUTO-DETECT VIDEOS TO RE-TRANSCRIBE ---")
    for e in sorted(
        (x for x in videos_out.values() if x["action"] == "retranscribe_bilingual"),
        key=lambda x: -x["wordCount"],
    ):
        print(f"  {e['youtubeVideoId']} | {e['currentLang']}->bi | hit={e['persianLexiconHitRate']:.3f} | w={e['wordCount']:5d} | {e['title'][:65]}")


if __name__ == "__main__":
    main()
