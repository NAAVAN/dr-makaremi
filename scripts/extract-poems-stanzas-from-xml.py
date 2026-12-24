#!/usr/bin/env python3
"""
Extracts 100% authentic WordPress stanza structure for all 300 poems (`mk_poem`)
from `hassanmakaremi.WordPress.2026-10-30.xml` without mutating the Immutable Vault.

Output:
  packages/shared/src/data/curator-overlays/poems-stanzas-overlay.json
"""

import html
import json
import pathlib
import re
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent
XML_PATH = ROOT / "hassanmakaremi.WordPress.2026-10-30.xml"
VAULT_POEMS_PATH = ROOT / "packages/shared/src/data/vault/poems.json"
OUT_PATH = ROOT / "packages/shared/src/data/curator-overlays/poems-stanzas-overlay.json"

NS = {
    "wp": "http://wordpress.org/export/1.2/",
    "content": "http://purl.org/rss/1.0/modules/content/",
}


def clean_line(text: str) -> str:
    s = html.unescape(text or "")
    s = s.replace("\r", "")
    # Preserve ZWNJ (\u200c) while converting NBSP & multi-spaces to clean single spaces
    s = s.replace("\u00a0", " ")
    s = re.sub(r"[ \t]+", " ", s).strip()
    return s


ARABIC_TO_PERSIAN_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "۰۱۲۳۴۵۶۷۸۹")
PERSIAN_LETTER_CLASS = r"[\u0621-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC]"


def clean_signature(text: str) -> str:
    s = clean_line(text)
    # Remove invisible bidi control characters that can break digit/word spacing
    s = re.sub(r"[\u200e\u200f\u202a-\u202e\u2066-\u2069]", "", s)
    # Collapse spaced 4-digit years (e.g. '۱ ۹ ۸ ۳' -> '۱۹۸۳')
    s = re.sub(
        r"(?<![۰-۹٠-٩0-9])([۰-۹٠-٩0-9])\s+([۰-۹٠-٩0-9])\s+([۰-۹٠-٩0-9])\s+([۰-۹٠-٩0-9])(?![۰-۹٠-٩0-9])",
        r"\1\2\3\4",
        s,
    )
    # Standardize Arabic-Indic digits to Persian digits when signature contains Persian text
    if re.search(PERSIAN_LETTER_CLASS, s):
        s = s.translate(ARABIC_TO_PERSIAN_DIGITS)
    # Fix missing space between digits and Persian letters (e.g., '۱۹۸۳حسن' -> '۱۹۸۳ حسن')
    s = re.sub(rf"([۰-۹0-9])({PERSIAN_LETTER_CLASS})", r"\1 \2", s)
    s = re.sub(rf"({PERSIAN_LETTER_CLASS})([۰-۹0-9])", r"\1 \2", s)
    s = re.sub(r"\s{2,}", " ", s).strip()
    return s


def extract_lines_from_fragment(frag: str) -> list[str]:
    """Extract ordered visual lines from an HTML fragment (handling <p>, <br>, <div>)."""
    if not frag:
        return []
    # Normalize breaks and block endings into explicit newlines
    s = re.sub(r"<br\s*/?>", "\n", frag, flags=re.IGNORECASE)
    s = re.sub(r"</(?:p|div|li|h[1-6]|blockquote)>", "\n", s, flags=re.IGNORECASE)
    s = re.sub(r"<(?:p|div|li|h[1-6]|blockquote)[^>]*>", "", s, flags=re.IGNORECASE)
    # Strip remaining inline tags (span, strong, em, etc.)
    s = re.sub(r"<[^>]+>", "", s)
    lines = []
    for raw_line in s.split("\n"):
        cleaned = clean_line(raw_line)
        if cleaned:
            lines.append(cleaned)
    return lines


class TopLevelPoemParser(HTMLParser):
    """Balanced-tag parser that faithfully captures nested <div class="mk-strophe|mk-sign-poem|mk-quote-poem|mk-summary"> blocks."""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.blocks: list[tuple[str, str]] = []  # (block_kind, inner_html)
        self.capture_kind: str | None = None
        self.capture_depth = 0
        self.capture_buf: list[str] = []

    def handle_starttag(self, tag, attrs):
        t = tag.lower()
        attr_dict = dict(attrs)
        cls = (attr_dict.get("class") or "").lower()

        if self.capture_kind is not None:
            if t == "div":
                self.capture_depth += 1
            self.capture_buf.append(self.get_starttag_text() or f"<{tag}>")
            return

        if t == "div":
            for kind in ("mk-strophe", "mk-sign-poem", "mk-quote-poem", "mk-summary"):
                if kind in cls.split():
                    self.capture_kind = kind
                    self.capture_depth = 1
                    self.capture_buf = []
                    return

    def handle_startendtag(self, tag, attrs):
        if self.capture_kind is not None:
            self.capture_buf.append(self.get_starttag_text() or f"<{tag} />")

    def handle_endtag(self, tag):
        t = tag.lower()
        if self.capture_kind is not None:
            if t == "div":
                self.capture_depth -= 1
                if self.capture_depth == 0:
                    self.blocks.append((self.capture_kind, "".join(self.capture_buf)))
                    self.capture_kind = None
                    self.capture_buf = []
                    return
            self.capture_buf.append(f"</{tag}>")

    def handle_data(self, data):
        if self.capture_kind is not None:
            self.capture_buf.append(data)

    def handle_entityref(self, name):
        if self.capture_kind is not None:
            self.capture_buf.append(f"&{name};")

    def handle_charref(self, name):
        if self.capture_kind is not None:
            self.capture_buf.append(f"&#{name};")


SIGN_LINE_RE = re.compile(
    r"^(?:(?:پاریس|تهران|شیراز|لیموژ|لندن|کلن|برلین|پاییز|بهار|تابستان|زمستان|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند|paris|limoges|tehran)\b.{0,50}|.*حسن\s*مکارمی.*|.*hassan\s*makaremi.*|[۰-۹0-9]{4}(?:\s*/\s*[۰-۹0-9]{1,2}){0,2})$",
    re.IGNORECASE,
)


def parse_non_strophe_poem(raw_html: str) -> tuple[list[list[str]], str | None]:
    """Parse newer poems without mk-strophe divs (Gutenberg <p> or Facebook <div dir='auto'> blocks)."""
    # Replace <br> inside blocks with newline; mark empty spacer paragraphs/divs as stanza separators
    s = re.sub(r"<br\s*[^>]*>", "\n", raw_html, flags=re.IGNORECASE)
    # Normalize HTML non-breaking spaces before matching empty spacer blocks (strictly linear, no regex backtracking)
    s = s.replace("&nbsp;", "\u00a0").replace("&#160;", "\u00a0")
    s = re.sub(
        r"<(?:p|div)[^>]*>[\s\u00a0]*</(?:p|div)>",
        "\n<<<STANZA_BREAK>>>\n",
        s,
        flags=re.IGNORECASE,
    )
    # If content uses multiple Facebook wrapper divs (`o9v6fnle` / `kvgmc6g5`), each wrapper div is a stanza
    s = re.sub(
        r"</div>\s*<div[^>]*class=[\"'][^\"']*(?:o9v6fnle|kvgmc6g5)[^\"']*[\"'][^>]*>",
        "\n<<<STANZA_BREAK>>>\n",
        s,
        flags=re.IGNORECASE,
    )
    s = re.sub(r"</(?:p|div|li|blockquote)>", "\n", s, flags=re.IGNORECASE)
    s = re.sub(r"<[^>]+>", "", s)

    stanzas: list[list[str]] = []
    cur: list[str] = []
    for raw_line in s.split("\n"):
        if "<<<STANZA_BREAK>>>" in raw_line:
            if cur:
                stanzas.append(cur)
                cur = []
            continue
        cleaned = clean_line(raw_line)
        if cleaned:
            cur.append(cleaned)
    if cur:
        stanzas.append(cur)

    # Check if the final single-line stanza (or trailing line) is an author signature/date
    signature: str | None = None
    if stanzas:
        last_stanza = stanzas[-1]
        if len(last_stanza) == 1 and SIGN_LINE_RE.match(last_stanza[0]) and len(stanzas) > 1:
            signature = clean_signature(last_stanza[0])
            stanzas.pop()
        elif len(last_stanza) > 1 and SIGN_LINE_RE.match(last_stanza[-1]) and len(last_stanza[-1]) <= 60:
            signature = clean_signature(last_stanza.pop())

    return stanzas, signature


def main():
    vault_poems = json.loads(VAULT_POEMS_PATH.read_text(encoding="utf-8"))
    wp_to_poem = {str(p["wp_id"]): p for p in vault_poems if p.get("wp_id")}

    tree = ET.parse(XML_PATH)
    channel = tree.getroot().find("channel")
    assert channel is not None

    overlay: dict[str, dict] = {}
    stats = {
        "total": 0,
        "strophe_based": 0,
        "fallback_based": 0,
        "total_stanzas": 0,
        "total_lines": 0,
        "with_signature": 0,
        "with_epigraph": 0,
        "with_summary": 0,
    }

    for item in channel.findall("item"):
        pid = item.findtext("wp:post_id", "", NS)
        if pid not in wp_to_poem:
            continue

        poem_rec = wp_to_poem[pid]
        slug = poem_rec["slug"]
        raw_html = item.findtext("content:encoded", "", NS) or ""
        post_date = (item.findtext("wp:post_date", "", NS) or "").strip()
        published_date = post_date[:10].replace("-", "/") if len(post_date) >= 10 else None

        parser = TopLevelPoemParser()
        parser.feed(raw_html)
        parser.close()

        stanzas: list[list[str]] = []
        signatures: list[str] = []
        epigraphs: list[str] = []
        summaries: list[str] = []

        if any(k == "mk-strophe" for k, _ in parser.blocks):
            stats["strophe_based"] += 1
            for kind, inner in parser.blocks:
                lines = extract_lines_from_fragment(inner)
                if not lines:
                    continue
                if kind == "mk-strophe":
                    stanzas.append(lines)
                elif kind == "mk-sign-poem":
                    signatures.append(clean_signature(" — ".join(lines)))
                elif kind == "mk-quote-poem":
                    epigraphs.append("\n".join(lines))
                elif kind == "mk-summary":
                    summaries.append("\n".join(lines))
        else:
            stats["fallback_based"] += 1
            # Still collect any mk-sign-poem / mk-quote-poem if present
            for kind, inner in parser.blocks:
                lines = extract_lines_from_fragment(inner)
                if not lines:
                    continue
                if kind == "mk-sign-poem":
                    signatures.append(clean_signature(" — ".join(lines)))
                elif kind == "mk-quote-poem":
                    epigraphs.append("\n".join(lines))
                elif kind == "mk-summary":
                    summaries.append("\n".join(lines))
            # Strip sign/quote blocks before fallback stanza parsing
            stripped = re.sub(
                r"<div[^>]*class=[\"'][^\"']*mk-(?:sign-poem|quote-poem|summary)[^\"']*[\"'][^>]*>[\s\S]*?</div>",
                "",
                raw_html,
                flags=re.IGNORECASE,
            )
            stanzas, inferred_sign = parse_non_strophe_poem(stripped)
            if inferred_sign and not signatures:
                signatures.append(inferred_sign)

        # Edge-case safety: ensure no poem ends up with 0 stanzas
        if not stanzas:
            fallback_lines = extract_lines_from_fragment(raw_html)
            if fallback_lines:
                stanzas = [fallback_lines]

        signature = " • ".join(s for s in signatures if s) or None
        epigraph = "\n\n".join(epigraphs) or None
        summary = "\n\n".join(summaries) or None

        overlay[slug] = {
            "wpId": int(pid),
            "publishedDate": published_date,
            "stanzas": stanzas,
            "signature": signature,
            "epigraph": epigraph,
            "summary": summary,
        }

        stats["total"] += 1
        stats["total_stanzas"] += len(stanzas)
        stats["total_lines"] += sum(len(st) for st in stanzas)
        if signature:
            stats["with_signature"] += 1
        if epigraph:
            stats["with_epigraph"] += 1
        if summary:
            stats["with_summary"] += 1

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(
        json.dumps(overlay, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print("POEMS STANZAS OVERLAY GENERATED:", stats)
    for sample_slug in ("mohajer-fa", "poem-3367", "caress-me"):
        if sample_slug in overlay:
            print(f"\nSAMPLE [{sample_slug}]:", json.dumps(overlay[sample_slug], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
