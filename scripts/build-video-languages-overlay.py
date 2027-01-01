#!/usr/bin/env python3
"""
Builds `packages/shared/src/data/curator-overlays/video-languages-overlay.json`
classifying the authentic SPOKEN language (`fa` | `fr` | `en` | `bilingual`)
of every video across Vault + YouTube Channel Overlay without mutating the Vault
and with ZERO LLM tokens.

Signal Hierarchy (Fixed — NEVER blindly trusting YouTube's buggy auto-caption tags):
  1. Verified Manual / Curator Overrides (MANUAL_SPOKEN_OVERRIDES + video-language-overrides.json)
  2. Re-transcribed true-language records in transcripts/videos.json
  3. Local Persian Syntactic Coherence & Script Ratio on clean transcripts
  4. Authentic Title & Description Linguistic Pattern (Persian title NEVER forced to en/fr)
  5. YouTube true-language manifest ONLY as low-priority tie-breaker when no Persian signal exists
"""

import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
VAULT_VIDEOS = ROOT / "packages/shared/src/data/vault/videos.json"
CHANNEL_VIDEOS = ROOT / "packages/shared/src/data/curator-overlays/youtube-channel-videos.json"
CUSTOM_OVERRIDES_PATH = ROOT / "packages/shared/src/data/curator-overlays/video-language-overrides.json"
TRANSCRIPTS = ROOT / "packages/shared/src/data/transcripts/videos.json"
TRUE_LANG_MANIFEST = ROOT / "packages/shared/src/data/transcripts/video-true-language-manifest.json"
OUT_PATH = ROOT / "packages/shared/src/data/curator-overlays/video-languages-overlay.json"

FA_SYNTAX_CORE = {
    "است", "هست", "نیست", "بود", "نبود", "شود", "می‌شود", "شد", "شده", "دارد",
    "ندارد", "داشت", "دارند", "هستند", "می‌کند", "می‌کنند", "می‌کنیم", "می‌کنم",
    "کرد", "کرده", "می‌گوید", "می‌گویند", "می‌گوییم", "گفت", "باید", "نباید",
    "می‌تواند", "می‌توانیم", "برای", "درباره", "چون", "وقتی", "اگر", "ولی",
    "اما", "یعنی", "بنابراین", "همین", "همان", "اینکه", "بسیار", "خیلی",
    "همه", "یکی", "دیگر", "ایشان", "آنها", "اینها", "وجود", "واقع", "حقیقت",
    "جامعه", "انسان", "تاریخ", "فرهنگ", "شعر", "حافظ", "ایران", "ایرانی",
    "زبان", "فارسی", "روانکاوی", "روان‌کاوی", "مسئله", "سخن", "کتاب", "دوستان",
    "عزیز", "سلام",
}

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
    r"[éèêëàâçùûôîïœæ]|\b(le|la|les|des|du|une|pour|dans|avec|conférence|exposition|soirée|poésie|stratégie|diversité|maire|mairie|orsay|parle|août|fév|juillet|mars|avril|tableau|série|registre)\b",
    re.IGNORECASE,
)

# Forensically audited manual linguistic ground-truth overrides (Zero-Token Audit 2026-12)
MANUAL_SPOKEN_OVERRIDES: dict[str, str] = {
    # --- GENUINE PERSIAN TALKS WRONGLY FLAGGED BY YOUTUBE AUTO-CAPTIONS ---
    "BeHE2gijnCg": "fa",  # hafez-namayeshgah-mokry-2-ir (سخنرانی درباره حافظ — نمایشگاه خوشنویسی قسمت دوم)
    "nDrpJy_S13o": "fa",  # Sudwind 23 Session of HRC (گفتار کاملاً فارسی)
    "8Jm1emZ-Ons": "fa",  # Nahideh Anzalichi - Association Culture Libre (فارسی)
    "AGJNehd6RVI": "fa",  # Nahideh Anzalichi - Association Culture Libre (فارسی)
    "nBjPGDFiudQ": "fa",  # Nahideh Anzalichi - Association Culture Libre (فارسی)
    "c02Rjnl-TZI": "fa",  # Nahideh Anzalichi - Association Culture Libre (فارسی)
    "TRV4DQGWrAg": "fa",  # Nahideh Anzalichi - Association Culture Libre (فارسی)
    "O5nv1C2pCEI": "fa",  # Nahideh Anzalichi 25 juillet 2013 (فارسی)
    "5iBs_adbA_M": "fa",  # Nahideh Anzalichi - Association Culture Libre (فارسی)
    "iLuxJIX8ctQ": "fa",  # Nahideh Anzalichi - Association Culture Libre (فارسی)
    "MHkx1HZ6iVg": "fa",  # Nahideh Anzalichi - Association Culture Libre (فارسی)
    "2kbS4AwTnVs": "fa",  # پیام نوروزی ۱۳۹۶ استاد
    "0TdlsGtKCLM": "fa",  # Poésie Budapest: شعر بلند وهم (فارسی)
    "Ktiie4WBXJs": "fa",  # Total BM version longue (فارسی)

    # --- CONFIRMED FRENCH TALKS & EXHIBITIONS ---
    "4YSaXDyBX18": "fr",  # Hassan Makaremi parle de Hâfez de Chiraz
    "9etwB9e6m7o": "fr",  # tapie: Je suis si vert aujourd'hui
    "fyklSMOOMt0": "fr",  # Semana del Cine Iraní (French narration)
    "PsIjqHe8BCE": "fr",  # M. Le maire d'Orsay M. David Ros
    "Gs3PfW_hLN4": "fr",  # Stratégie politique fondée sur la culture
    "ItEdt8bm2BY": "fr",  # Conférence La psychiatrie Part-4
    "_bJXdxg9xt8": "fr",  # Conférence La psychiatrie Part-3
    "Ih9vCARZg6E": "fr",  # Conférence La psychiatrie Part-2
    "-NvwwAHx25o": "fr",  # Conférence La psychiatrie Part-1
    "vL_WpWgd448": "fr",  # UNESCO 2009 part-05
    "187aQNjyBGw": "fr",  # UNESCO 2009 part-07
    "F34uKML_4L8": "fr",  # 24 août 2023
    "zXIaonA9PA0": "fr",  # 21 août 2023
    "n0f3CGzXPkA": "fr",  # 16 août 2023
    "EztbX5xcwvU": "fr",  # 12 août 2023
    "CTYvWPuUFe0": "fr",  # Exhibition painting Mina RAD 2010 part 1 (French at Paris 13e)
    "XdcMToxCkDY": "fr",  # Exposition Hassan Makaremi Mairie Orsay 4
    "5l9rU-wVl80": "fr",  # Exposition Hassan Makaremi Mairie d'Orsay
    "10NoRdvf9VA": "fr",  # Exposition Hassan Makaremi Mairie d'Orsay
    "eQ5NHwyARms": "fr",  # Festival diversité culturelle UNESCO 2009
    "rrwkRQS1LRk": "fr",  # tableau 2, série Registre des actions
    "obLekpUbGgw": "fr",  # tableau 3, série Registre des actions
    "s6zVr7xOErs": "fr",  # tableau 4, série N'inscris pas a Registre
    "v-P7BtRs9hY": "fr",  # tableau 1, série Registre des actions
    "HVgdA6o4TeQ": "fr",  # Hafez par Hafez
    "qqQm_xgNEyU": "fr",  # Mina Rad exhibition 2010 part 2
    "amxgUhU28zU": "fr",  # Mina Rad exhibition 2010 part 1
    "JpL4eg5saUk": "fr",  # Mina Rad exhibition 2010 part 2
    "lJXrv1ZPE5A": "fr",  # یک روز در آتلیه نقاشی (French narration in Paris atelier)
    "w-oLvLeKtEU": "fr",  # Michael Barry parle de Hassan Makaremi (French)
    "QfPy5-UPbOw": "fr",  # Mina Rad présente Michael Barry parle de Hassan Makaremi
    "8rkg80SkyCI": "fr",  # Je ne suis pas Moi même
    "LQBOZXWu7Ns": "fr",  # Piano à quatre mains pendant la soirée Hafez

    # --- CONFIRMED ENGLISH TALKS ---
    "pXep8Uf8gKU": "en",  # Film MR 29072019 (English)
    "moCR_pigxEs": "en",  # Arash Shirinbab Calligraphies in Conversation (English)
    "gKyF0AwsfZY": "en",  # Dr. Michael Barry presents "The Persian Romance" (English)
    "tiqF4dPD_TQ": "en",  # All human beings (English)

    # --- CONFIRMED BILINGUAL / MULTILINGUAL TALKS ---
    "d4-dj1wi2Ys": "bilingual",  # Soirée de poésie, Persane Français
    "sruyMymoru8": "bilingual",  # Exposition Mairie d'Orsay (Persian + English/French)
    "apfVf7cYBXE": "bilingual",  # Exposition Mairie d'Orsay (French/English)
    "iI8uYOyNKvA": "bilingual",  # Calligraphy therapy Persian English subtitle
    "i__x5zj2_64": "bilingual",  # Saturday 12th décembre: Films and festivals (EN/FR panel)
    "FK8ry4NWZW0": "bilingual",  # Semana del Cine Iraní (Persian poetry + Spanish)
    "qibg0bl_38U": "bilingual",  # UNESCO Miradas entre-cruzadas (Spanish/French)
    "kIk7J3d0bSY": "bilingual",  # Veliky Novgorod Calligraphy Exhibition (Russian/International)
    "g_cqQsCtzB8": "bilingual",  # Exposition Orsay Hassan Makaremi نمایشگاه حسن مکارمی
    "txQWr2WHPD4": "bilingual",  # Drunk by carpette وقتی برای مستی قالی
    "piano-a-quatre-mains-pendant-la-soiree-hafez-par-hafez": "bilingual",
}


def norm_fa(text: str) -> str:
    return text.replace("\u064a", "\u06cc").replace("\u0643", "\u06a9")


def classify_text(text: str) -> tuple[str | None, bool]:
    """Returns (primary_lang, is_bilingual) using local Persian syntactic coherence + Latin stopwords."""
    if not text:
        return None, False
    clean = re.sub(r"\*\*?\[\d{1,2}:\d{2}(?::\d{2})?\]\*\*?|https?://\S+", " ", text)
    fa_chars = len(re.findall(r"[\u0600-\u06FF]", clean))
    lat_chars = len(re.findall(r"[A-Za-zÀ-ÿ]", clean))
    total = fa_chars + lat_chars
    if total < 25:
        return None, False

    fa_ratio = fa_chars / total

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

    curator_overrides: dict[str, str] = {}
    if CUSTOM_OVERRIDES_PATH.exists():
        try:
            raw_co = json.loads(CUSTOM_OVERRIDES_PATH.read_text(encoding="utf-8"))
            if isinstance(raw_co, dict):
                curator_overrides = raw_co.get("overrides", raw_co)
        except Exception:
            pass

    def map_to_ui_lang(raw_lang: str | None) -> str | None:
        if raw_lang in ("fa", "fr", "en", "bilingual"):
            return raw_lang
        if raw_lang in ("es", "ru", "de", "it"):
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

        t0 = (v.get("translations") or [{}])[0]
        title = t0.get("title") or ""
        has_fa_title = len(re.findall(r"[\u0600-\u06FF]", title)) >= 4
        has_lat_title = len(re.findall(r"[A-Za-zÀ-ÿ]", title)) >= 6
        is_pure_fa_title = has_fa_title and not has_lat_title

        lang: str | None = None

        # Priority 1: Live Pishkhan Curator Overrides & Forensically Audited Manual Overrides
        if slug in curator_overrides:
            lang = map_to_ui_lang(curator_overrides[slug])
        elif yt and yt in curator_overrides:
            lang = map_to_ui_lang(curator_overrides[yt])
        elif yt and yt in MANUAL_SPOKEN_OVERRIDES:
            lang = MANUAL_SPOKEN_OVERRIDES[yt]
        elif slug in MANUAL_SPOKEN_OVERRIDES:
            lang = MANUAL_SPOKEN_OVERRIDES[slug]

        # Priority 2: Re-transcribed or Professor-Edited transcript record
        if not lang and yt and yt in t_map and isinstance(t_map[yt], dict):
            if t_map[yt].get("retranscribedTrueLang") or t_map[yt].get("method") == "professor_edited":
                lang = map_to_ui_lang(t_map[yt].get("sourceLang"))

        # Priority 3: Clean Transcript Syntactic / Script Analysis
        if not lang:
            tr = (t_map.get(yt) if yt else None) or t_map.get(slug)
            t_text = (tr.get("transcriptMarkdown") or "")[:5000] if isinstance(tr, dict) else ""
            detected, is_bi = classify_text(t_text)
            if is_bi:
                lang = "bilingual"
            elif detected:
                lang = detected

        # Priority 4: Pure Persian title NEVER gets overridden by buggy YouTube auto-caption tags
        if not lang and is_pure_fa_title:
            lang = "fa"

        # Priority 5: Manifest tie-breaker (ONLY for non-Persian-titled videos with no clean transcript)
        if not lang and yt and yt in manifest_videos:
            m_lang = map_to_ui_lang(manifest_videos[yt].get("trueLang"))
            if m_lang:
                lang = m_lang

        # Priority 6: Title / locale code fallback
        if not lang:
            if has_fa_title and has_lat_title:
                lang = "bilingual"
            elif has_fa_title:
                lang = "fa"
            elif FR_TITLE_RE.search(title):
                lang = "fr"
            else:
                lc = (t0.get("languages_code") or "").lower()[:2]
                lang = lc if lc in ("fr", "en") else "fa"

        if yt:
            by_youtube_id[yt] = lang
        by_slug[slug] = lang
        if dedupe_key not in seen_keys:
            seen_keys.add(dedupe_key)
            counts[lang] = counts.get(lang, 0) + 1

    payload = {
        "version": "2.0.0",
        "counts": counts,
        "byYoutubeId": by_youtube_id,
        "bySlug": by_slug,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("VIDEO LANGUAGES OVERLAY v2 GENERATED:", counts, f"total_unique={len(seen_keys)}")


if __name__ == "__main__":
    main()
