"""
Phase 4 — Build Gemini Image Perfection Pack #2 (Back Covers Only)
Exports the 19 straightened, black-border-free Phase-1 back covers (already 100%
rectified with intact barcodes & text) into two clean upload folders plus a
tailored Super-Prompt guide so the user can optionally elevate their print finish
in Gemini Image and drop results into a dedicated Pack 2 output folder.
"""

from pathlib import Path
from PIL import Image

ROOT = Path(r"c:\Users\Acer\.gemini\antigravity\scratch\Dr.Makaremi")
PUB = ROOT / "apps/web/public/images/books"
BASE = ROOT / "تصاویر جلد کتابها" / "_آماده_برای_Gemini_Image" / "بسته_2_پشت_جلدها"
DIR_FA = BASE / "1_پشت_جلدهای_فارسی_و_دوزبانه"
DIR_FR = BASE / "2_پشت_جلدهای_فرانسوی_و_موزه‌ای"
DIR_OUT = BASE / "3_خروجی_های_نهایی_بسته_2_اینجا_قرار_گیرند"

for d in (DIR_FA, DIR_FR, DIR_OUT):
    d.mkdir(parents=True, exist_ok=True)

PACK2_FA = [
    ("01", "empathies-of-a-psychoanalyst", "back", "همدلی‌های یک روان‌کاو (کوتاه نوشته‌ها) — ISBN 978-622-6674-06-5"),
    ("02", "lacan-foundational-lectures-1", "back", "درس‌گفتارهایی پیرامون مبانی پایه‌ای آموزه‌های ژاک لاکان — ISBN 978-622-6674-23-2"),
    ("03", "commentary-on-lacan-television-2", "back", "شرحی بر تلویزیون لکان (درس‌گفتارهای دوم) — ISBN 978-622-6674-52-2"),
    ("04", "how-a-lacanian-psychoanalyst-works-3", "back", "یک روان‌کاو مکتب لکان چگونه کار می‌کند (درس‌گفتارهای سوم) — ISBN 978-622-6674-71-3"),
    ("05", "intro-to-reading-lacan-vol1-dor", "back", "درآمدی بر خوانش لاکان (بخش نخست — ژوئل دُر) — ISBN 978-622-6674-15-7"),
    ("06", "intro-to-reading-lacan-vol2-dor", "back", "درآمدی بر خوانش لاکان (بخش دوم و سوم — ژوئل دُر) — ISBN 978-622-6674-24-9"),
    ("07", "oedipus-most-important-concept-nasio", "back", "ادیپ: مهم‌ترین مفهوم روان‌کاوی (نازیو) — ISBN 978-964-5965-21-9"),
    ("08", "five-lectures-on-lacan-theory-nasio", "back", "پنج جستار درباره نظریه روان‌کاوی لکان (نازیو) — ISBN 978-622-6674-56-0"),
    ("09", "pathology-of-fragmentation-death-drive", "back", "آسیب‌شناسی ازهم‌گسستگی و رانه مرگ (دوزبانه — Clinique du Fracas) — ISBN 978-600-300-137-4"),
    ("10", "listening-differently-in-psychoanalysis", "back", "دگرشنیدن در روان‌کاوی (پردیس دانش) — ISBN 978-600-300-125-1"),
    ("11", "listening-differently-to-hafez", "back", "چند گفتار در دیگر شنیدن حافظ (چاپ ایران — پردیس دانش) — ISBN 978-600-300-138-1"),
    ("12", "another-look-at-secret-of-hafez", "back", "نگرشی دیگر بر راز حافظ (H&S Media لندن) — ISBN 978-1-78083-114-5"),
    ("13", "listening-differently-to-past", "back", "دگرشنیدن گذشته‌ها (نشر گردون) — ISBN 978-3-938406-18-2"),
    ("14", "geography-of-vakil-bazaar-mamdali", "back", "جغرافیای بازار وکیل (مم‌دلی — نشر گردون)"),
    ("15", "piano-with-four-hands", "back-gardoon-berlin", "پیانو با چهار دست (چاپ گردون برلین — حذف بازتاب نور سفید)"),
    ("16", "piano-with-four-hands", "back-harmattan-paris", "پیانو با چهار دست (چاپ دوزبانه لارماتان پاریس) — ISBN 978-2-343-01433-3"),
    ("17", "television-lacan", "back", "تلویزیون ژاک لاکان (رخ‌داد نو) — ISBN 978-600-6457-05-5"),
]

PACK2_FR = [
    ("01", "hafez-par-hafez", "back", "Hâfez, par Hâfez (L’Harmattan) — ISBN 978-2-296-96801-1 • 20€"),
    ("02", "regards-croises-calligraphie", "back", "Regards croisés sur la calligraphie (UNESCO — افقی 1600×1150)"),
    ("03", "document-de-reference-numero-3", "back", "Document de référence n°3 (IFCE — پس‌زمینه سفید یکدست بدون لکه)"),
    ("04", "mutation-culturelle-livre-de-reference2-les-haras-nation", "back", "Mutation Culturelle Vol. 2 (Haras nationaux — قرمز یکدست بدون خط‌وخش)"),
    ("05", "le-cahier-d-aziz-chowra-makaremi", "back", "Le cahier d’Aziz (Gallimard Folio Actuel — حذف برچسب قیمت 8,90€ و صاف‌کردن بارکد)"),
]

for num, slug, side, _title in PACK2_FA:
    src = PUB / slug / f"{side}.webp"
    dst = DIR_FA / f"{num}__{slug}__{side}.jpg"
    Image.open(src).convert("RGB").save(dst, "JPEG", quality=95)

for num, slug, side, _title in PACK2_FR:
    src = PUB / slug / f"{side}.webp"
    dst = DIR_FR / f"{num}__{slug}__{side}.jpg"
    Image.open(src).convert("RGB").save(dst, "JPEG", quality=95)

fa_table = "\n".join(f"| `{n}__{s}__{sd}.jpg` | {t} |" for n, s, sd, t in PACK2_FA)
fr_table = "\n".join(f"| `{n}__{s}__{sd}.jpg` | {t} |" for n, s, sd, t in PACK2_FR)

guide = f"""# بستهٔ دوم سوپرپرامپت‌های تخصصی Gemini Image — استودیویی‌کردن پشت جلد کتاب‌ها

> **نکتهٔ مهم:** تمامی ۲۲ فایل موجود در این بسته، هم‌اکنون در فاز ۱ **بدون نوار سیاه، کاملاً تراز (۰ درجه) و با بارکد و متن کامل** روی سایت قرار گرفته‌اند. این بستهٔ اختیاری برای زمانی است که بخواهید بافت کاغذ، بازتاب نور فلاش، لکه‌ها یا برچسب قیمت کتاب‌فروشی را در Gemini Image به شفافیت چاپخانه‌ای (هم‌سطح روی جلدها) برسانید.
>
> **روش استفاده:** فایل خروجی هر تصویر را **دقیقاً با همان نام فایل ورودی** درون پوشهٔ زیر ذخیره کنید تا فقط فایل‌های جدید وارد شوند و هیچ‌یک از روی جلدهای قبلی تغییر نکنند:
> `3_خروجی_های_نهایی_بسته_2_اینجا_قرار_گیرند`

---

## پوشهٔ ۱: پشت جلدهای فارسی و دوزبانه ({len(PACK2_FA)} فایل — نسبت عمودی ۲:۳)

| نام فایل | عنوان کتاب و شابک مرجع |
|---|---|
{fa_table}

### سوپرپرامپت آماده برای پوشهٔ ۱ (کپی و پیست در Gemini Image):

```text
Perform a museum-grade digital print restoration of this Persian/bilingual book BACK cover into a flat, studio-lit, press-ready 2D graphic file (strict 2:3 vertical aspect ratio, edge-to-edge full bleed with ZERO borders, ZERO dark margins, ZERO table surface, ZERO tilt).

CRITICAL TYPOGRAPHY & FAITHFULNESS RULES:
1. Preserve EVERY SINGLE Persian and Latin word, punctuation mark, publisher logo (نشر نشانه / پردیس دانش / نشر گردون / رخ‌داد نو / H&S / L'Harmattan), author portrait, artwork, barcode bars, and ALL 13 ISBN digits with 100% verbatim accuracy — DO NOT rephrase, duplicate, drop, invent, or distort a single character or digit.
2. Remove smartphone photography artifacts ONLY: uneven lighting gradients, shadows, glossy glare/reflections, surface dust, scratches, paper scuffs, and fold creases.
3. Make the background color/artwork clean, vibrant, and uniform edge-to-edge while keeping all original ink crisp and high-contrast.
4. Ensure the barcode box and ISBN numbers sit cleanly inside the bottom margin with generous breathing room (never clipped at the edges).
```

---

## پوشهٔ ۲: پشت جلدهای فرانسوی و موزه‌ای ({len(PACK2_FR)} فایل)

| نام فایل | عنوان کتاب و نکات ویژه |
|---|---|
{fr_table}

### سوپرپرامپت A — برای فایل‌های عمودی (`01`، `03`، `04`):

```text
Perform a museum-grade digital print restoration of this French book BACK cover into a flat, studio-lit, press-ready 2D graphic file (strict 2:3 vertical aspect ratio, edge-to-edge full bleed with ZERO borders, ZERO table surface, ZERO tilt).

CRITICAL RULES:
1. Preserve EVERY SINGLE French word, accent (é, è, ê, à, ç, â, î, œ), publisher emblem (L'Harmattan / IFCE / Les Haras nationaux), author portrait, red calligraphy artwork, price, barcode, and ISBN digits with 100% verbatim accuracy — DO NOT duplicate or alter any line.
2. Remove all camera grain, paper stains, scuffs, scratches, creases, and uneven gray lighting cast so the paper background is clean, crisp, and press-ready (pure uniform crimson red for Haras nationaux Vol. 2; clean matte white for Hâfez par Hâfez and IFCE Doc n°3).
3. Keep all margins intact and unclipped on all four sides.
```

### سوپرپرامپت B — ویژهٔ آلبوم افقی یونسکو (`02__regards-croises-calligraphie__back.jpg` — نسبت افقی ۱۶۰۰×۱۱۵۰):

```text
Perform a museum-grade digital print restoration of this HORIZONTAL LANDSCAPE French UNESCO exhibition book BACK cover (preserve exact horizontal landscape aspect ratio ~1.39:1, do NOT crop to portrait, edge-to-edge clean matte white with ZERO dark top bar and ZERO stains).
Preserve the left red calligraphy painting ("H. MAKAREMI") and EVERY SINGLE word and accent of Mina RAD's French text verbatim without altering, repeating, or omitting a single line. Remove gray camera cast, paper smudges, and shadows.
```

### سوپرپرامپت C — ویژهٔ *Le cahier d’Aziz* (`05__le-cahier-d-aziz-chowra-makaremi__back.jpg` — قطع جیبی Folio):

```text
Perform a museum-grade digital print restoration of this French Gallimard Folio Actuel pocket book BACK cover (preserve tall pocket proportion ~0.63:1, clean matte off-white paper, crisp red "folio actuel" bottom band, ZERO glossy glare, ZERO borders).
Preserve EVERY SINGLE French word, accent, and vertical photo credit verbatim. Replace the crooked physical bookstore price sticker at bottom-right with a clean, straight, factory-printed white barcode box showing ISBN 978-2-07-304558-4 (barcode 9 782073 045584) cleanly integrated over the red folio band.
```
"""

(BASE / "سوپرپرامپت_های_پشت_جلد_Gemini_Image.md").write_text(guide, encoding="utf-8")
print(f"Created Pack 2 successfully: {len(PACK2_FA)} FA/Bilingual + {len(PACK2_FR)} FR back covers + Super-Prompt guide!")
