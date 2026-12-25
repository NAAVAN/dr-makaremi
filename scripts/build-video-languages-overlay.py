#!/usr/bin/env python3
"""
Builds `packages/shared/src/data/curator-overlays/video-languages-overlay.json`
classifying the authentic SPOKEN language (`fa` | `fr` | `en` | `bilingual`)
of every video across Vault + YouTube Channel Overlay without mutating the Vault.
"""

import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
VAULT_VIDEOS = ROOT / "packages/shared/src/data/vault/videos.json"
CHANNEL_VIDEOS = ROOT / "packages/shared/src/data/curator-overlays/youtube-channel-videos.json"
TRANSCRIPTS = ROOT / "packages/shared/src/data/transcripts/videos.json"
TRUE_LANG_MANIFEST = ROOT / "packages/shared/src/data/transcripts/video-true-language-manifest.json"
OUT_PATH = ROOT / "packages/shared/src/data/curator-overlays/video-languages-overlay.json"

FR_STOPWORDS = {
    "le", "la", "les", "de", "des", "du", "un", "une", "et", "est", "dans",
    "que", "qui", "pour", "avec", "pas", "vous", "nous", "sont", "sur",
    "mais", "comme", "tout", "très", "cette", "être", "plus", "aussi",
    "fait", "dire", "donc", "alors", "parce", "chez", "notre", "votre",
}
EN_STOPWORDS = {
    "the", "and", "is", "of", "to", "in", "that", "for", "with", "you",
    "are", "this", "have", "from", "not", "they", "we", "was", "what",
    "about", "which", "there", "their", "would", "been", "will", "because",
}
FR_TITLE_RE = re.compile(
    r"[éèêëàâçùûôîïœæ]|\b(le|la|les|des|du|une|pour|dans|avec|conférence|exposition|soirée|poésie|stratégie|diversité|maire|parle|août|fév|juillet|mars|avril)\b",
    re.IGNORECASE,
)

# Verified manual linguistic overrides for tricky/short/bilingual videos
MANUAL_SPOKEN_OVERRIDES: dict[str, str] = {
    "4YSaXDyBX18": "fr",   # Hassan Makaremi parle de Hâfez de Chiraz
    "9etwB9e6m7o": "fr",   # tapie: Je suis si vert aujourd'hui
    "d4-dj1wi2Ys": "bilingual",  # Soirée de poésie, Persane Français
    "ycPE_jzNsgU": "bilingual",  # UNESCO 2009 part-06 (Persian + French)
    "sruyMymoru8": "bilingual",  # Exposition Mairie d'Orsay 2 (Persian + English)
    "fyklSMOOMt0": "fr",   # Semana del Cine Iraní (French narration)
    "PsIjqHe8BCE": "fr",   # M. Le maire d'Orsay M. David Ros
    "Gs3PfW_hLN4": "fr",   # Stratégie politique fondée sur la culture
    "ItEdt8bm2BY": "fr",   # Conférence La psychiatrie Part-4
    "_bJXdxg9xt8": "fr",   # Conférence La psychiatrie Part-3
    "Ih9vCARZg6E": "fr",   # Conférence La psychiatrie Part-2
    "-NvwwAHx25o": "fr",   # Conférence La psychiatrie Part-1
    "vL_WpWgd448": "fr",   # UNESCO 2009 part-05
    "187aQNjyBGw": "fr",   # UNESCO 2009 part-07
    "F34uKML_4L8": "fr",   # 24 août 2023
    "zXIaonA9PA0": "fr",   # 21 août 2023
    "n0f3CGzXPkA": "fr",   # 16 août 2023
    "EztbX5xcwvU": "fr",   # 12 août 2023
    "apfVf7cYBXE": "en",   # Exposition Mairie d'Orsay (English dialogue)
    "pXep8Uf8gKU": "en",   # Film MR 29072019 (English)
    "i__x5zj2_64": "en",   # Saturday 12th décembre: Films and festivals (English/international panel)
    "piano-a-quatre-mains-pendant-la-soiree-hafez-par-hafez": "bilingual",
}


def classify_text(text: str) -> tuple[str | None, bool]:
    """Returns (primary_lang, is_bilingual)."""
    if not text:
        return None, False
    # Strip markdown timestamp headers before counting
    clean = re.sub(r"\*\*?\[\d{1,2}:\d{2}(?::\d{2})?\]\*\*?", " ", text)
    fa_chars = len(re.findall(r"[\u0600-\u06FF]", clean))
    lat_chars = len(re.findall(r"[A-Za-zÀ-ÿ]", clean))
    total = fa_chars + lat_chars
    if total < 25:
        return None, False

    fa_ratio = fa_chars / total
    lat_ratio = lat_chars / total

    # Bilingual when both Persian and Latin scripts have substantial spoken volume
    if fa_chars >= 200 and lat_chars >= 200 and 0.22 <= fa_ratio <= 0.78:
        return "bilingual", True

    if fa_ratio >= 0.55:
        return "fa", False

    words = re.findall(r"[a-zà-ÿ']+", clean.lower())
    fr_hits = sum(1 for w in words if w in FR_STOPWORDS)
    en_hits = sum(1 for w in words if w in EN_STOPWORDS)
    if fr_hits >= en_hits and (fr_hits >= 3 or re.search(r"[éèêëàâçùûôîïœ]", clean.lower())):
        return "fr", False
    if en_hits > fr_hits and en_hits >= 3:
        return "en", False
    return ("fr" if FR_TITLE_RE.search(clean) else "en"), False


def main():
    v_vault = json.loads(VAULT_VIDEOS.read_text(encoding="utf-8"))
    v_ch_raw = json.loads(CHANNEL_VIDEOS.read_text(encoding="utf-8"))
    v_ch = v_ch_raw.get("videos", v_ch_raw) if isinstance(v_ch_raw, dict) else v_ch_raw
    t_raw = json.loads(TRANSCRIPTS.read_text(encoding="utf-8"))
    t_map = t_raw.get("transcripts", t_raw)
    manifest_videos = {}
    if TRUE_LANG_MANIFEST.exists():
        manifest_videos = json.loads(TRUE_LANG_MANIFEST.read_text(encoding="utf-8")).get("videos", {})

    def map_to_ui_lang(raw_lang: str | None) -> str | None:
        if raw_lang in ("fa", "fr", "en", "bilingual"):
            return raw_lang
        if raw_lang in ("es", "ru", "de", "it"):
            # International non-Persian talks (Spanish/Russian UNESCO/Novgorod) map to 'bilingual' (international/multilingual) or 'en'
            return "bilingual"
        return None

    by_youtube_id: dict[str, str] = {}
    by_slug: dict[str, str] = {}
    counts: dict[str, int] = {"fa": 0, "fr": 0, "en": 0, "bilingual": 0}
    seen_keys: set[str] = set()

    for v in v_vault + v_ch:
        slug = v.get("slug") or ""
        if not slug or slug == "5668":
            continue
        yt = (v.get("youtube_video_id") or "").strip()
        dedupe_key = yt or slug

        lang: str | None = None
        # Priority 1: Stage 1 YouTube-verified true spoken language manifest (NEVER fooled by forced-Persian gibberish!)
        if yt and yt in manifest_videos:
            m_entry = manifest_videos[yt]
            m_lang = map_to_ui_lang(m_entry.get("trueLang"))
            if m_lang:
                lang = m_lang
        # Priority 2: Re-transcribed true language record in transcripts/videos.json
        if not lang and yt and yt in t_map and isinstance(t_map[yt], dict) and t_map[yt].get("retranscribedTrueLang"):
            lang = map_to_ui_lang(t_map[yt].get("sourceLang"))
        # Priority 3: Verified manual overrides
        if not lang and yt and yt in MANUAL_SPOKEN_OVERRIDES:
            lang = MANUAL_SPOKEN_OVERRIDES[yt]
        elif not lang and slug in MANUAL_SPOKEN_OVERRIDES:
            lang = MANUAL_SPOKEN_OVERRIDES[slug]
        # Priority 4: Transcript / title heuristic fallback
        if not lang:
            tr = (t_map.get(yt) if yt else None) or t_map.get(slug)
            t_text = (tr.get("transcriptMarkdown") or "")[:4000] if isinstance(tr, dict) else ""
            detected, is_bi = classify_text(t_text)
            if is_bi:
                lang = "bilingual"
            elif detected:
                lang = detected
            else:
                t0 = (v.get("translations") or [{}])[0]
                title = t0.get("title") or ""
                if re.search(r"[\u0600-\u06FF]", title):
                    lang = "fa"
                else:
                    lc = (t0.get("languages_code") or "").lower()[:2]
                    if lc in ("fr", "en"):
                        lang = lc
                    elif FR_TITLE_RE.search(title):
                        lang = "fr"
                    else:
                        lang = "fa"

        if yt:
            by_youtube_id[yt] = lang
        by_slug[slug] = lang
        if dedupe_key not in seen_keys:
            seen_keys.add(dedupe_key)
            counts[lang] = counts.get(lang, 0) + 1

    payload = {
        "version": "1.0.0",
        "counts": counts,
        "byYoutubeId": by_youtube_id,
        "bySlug": by_slug,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("VIDEO LANGUAGES OVERLAY GENERATED:", counts, f"total_unique={len(seen_keys)}")


if __name__ == "__main__":
    main()
