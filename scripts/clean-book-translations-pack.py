"""
Sanitizes & aligns packages/shared/src/data/translations/books.json with verified
cover/back-cover facts and removes all legacy broken WP URLs and download noise.
"""

import json
import re
from pathlib import Path

ROOT = Path(r"c:\Users\Acer\.gemini\antigravity\scratch\Dr.Makaremi")
PACK_PATH = ROOT / "packages/shared/src/data/translations/books.json"

pack = json.loads(PACK_PATH.read_text(encoding="utf-8"))

OVERRIDES = {
    "empathies-of-a-psychoanalyst": {
        "fr": {
            "title": "Les Empathies d’un psychanalyste",
            "subtitle": "Écrits brefs (Koutah-Neveshteh-ha)",
            "publisher_name": "Éditions Neshaneh",
            "publication_city": "Téhéran",
            "synopsis": "Recueil d’écrits brefs et de réflexions cliniques, poétiques et civiques du Dr Hassan Makaremi (Éditions Neshaneh, peinture de couverture de l’auteur) autour de l’empathie, de la responsabilité humaine et de la force créatrice de la société civile.",
        },
        "en": {
            "title": "Empathies of a Psychoanalyst",
            "subtitle": "Short Writings",
            "publisher_name": "Neshaneh Publishing",
            "publication_city": "Tehran",
            "synopsis": "A collection of concise clinical, poetic, and civic reflections by Dr. Hassan Makaremi (Neshaneh Publishing, featuring the author’s cover painting) on empathy, human responsibility, education, and the inexhaustible strength of civil society.",
        },
    },
    "geography-of-vakil-bazaar-mamdali": {
        "fr": {
            "title": "Géographie du bazar Vakil",
            "subtitle": "Mamdali (Mohammad Ali) — Roman",
            "publisher_name": "Éditions Gardoon",
            "publication_city": "Berlin",
            "synopsis": "Roman poétique du Dr Hassan Makaremi (Éditions Gardoon, Berlin, 2005) ancré dans la mémoire sensible de Chiraz, du bazar Vakil, des ruelles parfumées d’orangers amers et des sanctuaires de Hâfez et Saadi, suivant le destin de la jeune fille de Mamdali au lendemain de la révolution.",
        },
        "en": {
            "title": "Geography of Vakil Bazaar",
            "subtitle": "Mamdali (Mohammad Ali) — A Novel",
            "publisher_name": "Gardoon Verlag",
            "publication_city": "Berlin",
            "synopsis": "A lyrical novel by Dr. Hassan Makaremi (Gardoon Verlag, Berlin, 2005) steeped in the sensory geography of Shiraz—Vakil Bazaar, orange-blossom alleyways, Baba-Kouhi, and the gardens of Hafez and Saadi—chronicling the quiet resilience of Mamdali’s young daughter in post-revolutionary Iran.",
        },
    },
    "ce-jardin-tu-es-en-lair": {
        "en": {
            "title": "This Garden, You Are Its Air (Ce jardin, tu en es l’air)",
            "subtitle": "Scattered Strands — Bilingual French/Persian Poetry & Calligraphy",
            "publisher_name": "Éditions L’Harmattan",
            "publication_city": "Paris",
            "synopsis": "A bilingual French–Persian poetry and calligraphy collection by Hassan Makaremi and Reza Afchar Nadéri (L’Harmattan, Poètes des cinq continents): “scattered strands” of elevated poetic fragments joined with Nasta’liq brushwork and pigment to open new symbolic horizons of human presence.",
        },
    },
    "pathology-of-fragmentation-death-drive": {
        "fr": {
            "title": "Clinique du Fracas et Pulsion de Mort",
            "subtitle": "Lésions, Sutures et Jouissances (Édition bilingue français/persan)",
            "publisher_name": "Éditions Pardis Danesh",
            "publication_city": "Téhéran",
            "synopsis": "Édition bilingue persan-français de l’étude clinique de trois cas rédigée par le Dr Houchang Guilyardi (hôpital de la Pitié-Salpêtrière, Paris) autour du fracas psychique et de la pulsion de mort ; traduite en persan par le Dr Hassan Makaremi avec l’Association Ravanpajouhan de France.",
        },
        "en": {
            "title": "Pathology of Fragmentation and Death Drive (Clinique du Fracas)",
            "subtitle": "Wounds, Sutures, and Jouissance — Bilingual Persian/French Edition",
            "publisher_name": "Pardis Danesh Publishing",
            "publication_city": "Tehran",
            "synopsis": "Bilingual Persian–French clinical case study by Dr. Houchang Guilyardi (Pitié-Salpêtrière Hospital, Paris) examining three hospital cases marked by psychic fragmentation and the death drive; translated into Persian by Dr. Hassan Makaremi with the Association of Psycho-Researchers in France.",
        },
    },
    "listening-differently-in-psychoanalysis": {
        "fr": {
            "subtitle": "Exemples d’application de la psychanalyse clinique (Recueil d’articles)",
            "publisher_name": "Éditions Pardis Danesh",
            "publication_city": "Téhéran",
            "synopsis": "Recueil d’articles cliniques et interdisciplinaires du Dr Hassan Makaremi (140 pages, trois parties et dix chapitres, préface du Centre Siavoshan) explorant la psychanalyse et la culture, la violence verbale, l’exil migratoire, l’altérité, l’accompagnement en fin de vie, les symboles du tapis persan et la psychologie collective iranienne.",
        },
        "en": {
            "subtitle": "Applications of Clinical Psychoanalysis (Collected Essays)",
            "publisher_name": "Pardis Danesh Publishing",
            "publication_city": "Tehran",
            "synopsis": "Collected clinical and interdisciplinary essays by Dr. Hassan Makaremi (140 pages, three parts and ten chapters, preface by Siavoshan Centre) exploring psychoanalysis and culture, verbal violence, migration, otherness, end-of-life accompaniment, symbolism in Persian carpets, and Iranian collective psychology.",
        },
    },
    "listening-differently-to-hafez": {
        "fr": {
            "publisher_name": "Éditions Pardis Danesh",
            "publication_city": "Téhéran",
            "synopsis": "Édition iranienne des essais psychanalytiques et littéraires du Dr Hassan Makaremi consacrés à Hâfez de Chiraz (publiée à Téhéran par Pardis Danesh avec le Centre Siavoshan) : méthodologie interdisciplinaire, vision hafézienne, amour et les deux mondes, et fonction du Cœur (« Del »).",
        },
        "en": {
            "publisher_name": "Pardis Danesh Publishing",
            "publication_city": "Tehran",
            "synopsis": "Iranian edition of Dr. Hassan Makaremi’s psychoanalytic and literary studies on Hafez of Shiraz (published in Tehran by Pardis Danesh with the Siavoshan Centre), exploring linguistics, Lacanian psychoanalysis, Henry Corbin’s insights, love and the two worlds, and the Heart.",
        },
    },
    "cultural-land-of-iran": {
        "fr": {
            "publisher_name": "H&S Media Ltd",
            "publication_city": "Londres",
            "synopsis": "Essai stratégique du Dr Hassan Makaremi définissant la « Terre culturelle de l’Iran » dans toute sa richesse géographique, linguistique, spirituelle et artistique, et proposant la culture, la justice sociale et les Droits de l’Homme comme socle durable de cohésion nationale.",
        },
        "en": {
            "title": "Iranian Cultural Land (Another Perspective on the Cultural Land of Iran)",
            "publisher_name": "H&S Media Ltd",
            "publication_city": "London",
            "synopsis": "Strategic essay by Dr. Hassan Makaremi articulating the “Iranian Cultural Land” across its living languages, beliefs, heritage, and natural geography, proposing cultural continuity alongside social justice and the Universal Declaration of Human Rights as the enduring foundation of national cohesion.",
        },
    },
    "document-de-reference-numero-3": {
        "fa": {
            "title": "سند مرجع شماره ۳ (IFCE)",
            "subtitle": "تدوین طرح مؤسسه: روش و دستاورد (آوریل ۲۰۱۴ – مارس ۲۰۱۵)",
            "publisher_name": "مؤسسهٔ فرانسوی اسب و سوارکاری (IFCE)",
            "publication_city": "سومور / پاریس",
            "synopsis": "سومین سند مرجع در تدوین طرح راهبردی مؤسسهٔ ملی اسب و سوارکاری فرانسه (IFCE) در بازهٔ آوریل ۲۰۱۴ تا مارس ۲۰۱۵؛ ترجمان قراردادهای اهداف و عملکرد (COP 2014–2017) به اهداف عملیاتی با روش OVAR، محک‌زنی و هدایت روش‌شناختی گروه آینده‌نگری توسط دکتر حسن مکارمی.",
        },
        "en": {
            "title": "Reference Document No. 3 (IFCE)",
            "subtitle": "Drafting the Institutional Project: Method and Outcome (April 2014 – March 2015)",
            "publisher_name": "IFCE — French Institute of Horse and Riding",
            "publication_city": "Saumur / Paris",
            "synopsis": "Third institutional reference volume documenting the strategic project of IFCE (April 2014 – March 2015), translating the 2014–2017 Performance Contract (COP) through the OVAR method, benchmarking, and the Foresight Group facilitated methodologically by Dr. Hassan Makaremi.",
        },
    },
    "another-look-at-secret-of-hafez": {
        "fr": {
            "publisher_name": "H&S Media Ltd",
            "publication_city": "Londres",
            "synopsis": "Recueil de recherches du Dr Hassan Makaremi publié à Londres par H&S Media en quatre parties : méthodologie linguistique et psychanalytique du secret de Hâfez, critique approfondie de l’interprétation de Daryoush Ashouri, l’amour et les deux mondes, et l’analyse du concept du Cœur.",
        },
        "en": {
            "title": "Another Look at the Secret of Hafez (The Secret of Hafez)",
            "publisher_name": "H&S Media Ltd",
            "publication_city": "London",
            "synopsis": "Collected research essays by Dr. Hassan Makaremi published in London by H&S Media in four parts: interdisciplinary methodology linking linguistics, psychoanalysis, and Henry Corbin; a critique of Dariush Ashouri’s work on Hafez; love and the two worlds; and the concept of the Heart.",
        },
    },
    "strategic-perspectives-future-iran": {
        "fr": {
            "title": "Quelques regards stratégiques sur l’avenir de l’Iran",
            "publisher_name": "H&S Media Ltd",
            "publication_city": "Londres",
            "synopsis": "Recueil de neuf essais stratégiques du Dr Hassan Makaremi (H&S Media, Londres) consacrés à la science-art de la stratégie moderne, au rôle des services stratégiques, à la place des femmes depuis la révolution constitutionnelle, à la religion civile et à la reconstruction pacifique de l’Iran.",
        },
        "en": {
            "title": "A Strategic View to Iran’s Future (Several Strategic Perspectives on Future Iran)",
            "publisher_name": "H&S Media Ltd",
            "publication_city": "London",
            "synopsis": "Nine strategic essays by Dr. Hassan Makaremi (H&S Media, London) applying modern strategic science to Iran’s peaceful transition—analyzing strategic services, regional parallels, women’s historical role, civic religion, and measurable goals for Iran’s reconstruction.",
        },
    },
    "strategic-look-at-transition": {
        "fr": {
            "title": "Un regard stratégique sur l’ère verte",
            "publisher_name": "H&S Media Ltd",
            "publication_city": "Londres",
            "synopsis": "Recueil de quinze articles et conférences du Dr Hassan Makaremi (dédié à Bagher Momeni, H&S Media, Londres) articulé en deux parties : analyse stratégique, clinique et juridique des événements de juin 2009 (Mouvement vert), suivie d’une feuille de route pour la reconstruction démocratique de l’Iran.",
        },
        "en": {
            "title": "A Strategic View on Iran’s Green Movement (A Strategic Look at the Green Era)",
            "publisher_name": "H&S Media Ltd",
            "publication_city": "London",
            "synopsis": "Fifteen essays and lectures by Dr. Hassan Makaremi (dedicated to Bagher Momeni, H&S Media, London) in two parts: a strategic, psychoanalytic, and human-rights analysis of Iran’s 2009 Green Movement, followed by strategic roadmaps for Iran’s democratic reconstruction.",
        },
    },
    "television-lacan": {
        "fr": {
            "title": "Télévision (Jacques Lacan — Édition bilingue)",
            "publisher_name": "Éditions Rokhdad-e No",
            "publication_city": "Téhéran",
            "synopsis": "Édition bilingue français-persan du célèbre entretien « Télévision » (1973) de Jacques Lacan, fruit d’une traduction collective de neuf membres de l’Association des psycho-chercheurs persanophones en France (dont le Dr Hassan Makaremi), condensant la pensée, le style et l’éthique de Lacan.",
        },
        "en": {
            "title": "Television (Jacques Lacan — Bilingual Persian/French Edition)",
            "publisher_name": "Rokhdad-e No Publishing",
            "publication_city": "Tehran",
            "synopsis": "Bilingual French–Persian edition of Jacques Lacan’s landmark 1973 text Television, translated collectively by nine members of the Association of Persian-Speaking Psycho-Researchers in France (including Dr. Hassan Makaremi), distilling Lacan’s theory, voice, and clinical ethics.",
        },
    },
    "le-langage-des-oiseaux-projet-d-installation": {
        "fa": {
            "publisher_name": "WCD پاریس (پروندهٔ هنری و چیدمان)",
            "publication_city": "پاریس",
            "synopsis": "طرح نمایشگاه و چیدمان چندرسانه‌ای پیرامون تابلوی عظیم ۲۰ مترمربعی (۲ در ۱۰ متر) «زبان پرندگان» بر پایهٔ اسطورهٔ سیمرغ به همراه چهار تصویرسازی نوری (پروژکشن) و بازآفرینی مدرن هنر کهن «پرده‌داری» در فضاسازی‌ای الهام‌گرفته از روستاهای کویر ایران.",
        },
        "en": {
            "publisher_name": "WCD Paris (Artistic & Scenographic Dossier)",
            "publication_city": "Paris",
            "synopsis": "Exhibition and scenography dossier centered on a monumental 20-square-metre painting (2m × 10m) inspired by the Simurgh myth of The Language of the Birds, paired with four video projections revisiting the Persian storytelling tradition of Pardeh Dari.",
        },
    },
    "regards-croises-calligraphie": {
        "en": {
            "title": "Intersecting Perspectives on Calligraphy — UNESCO 2009",
            "publisher_name": "WCD Paris / UNESCO",
            "publication_city": "Paris",
            "synopsis": "Full text of Dr. Hassan Makaremi’s address and horizontal exhibition monograph at UNESCO Headquarters in Paris (May 2009), celebrating the calligraphic dialogue between Iran and China alongside Master Fan Zeng, with a critical back-cover essay by Mina Rad.",
        },
    },
    "inevitable-escape-thirty-narratives": {
        "fr": {
            "publisher_name": "Éditions Noghteh (2 volumes, 1126 pages)",
            "publication_city": "Paris / Cologne",
            "synopsis": "Anthologie documentaire en deux volumes (1126 pages, dirigée par Mihan Rousta, Mahnaz Matin, Sirous Javidi et Nasser Mohajer) rassemblant trente témoignages d’exil politique hors d’Iran, dont le récit détaillé du départ de Bagher Momeni et du Dr Hassan Makaremi.",
        },
        "en": {
            "publisher_name": "Nashr-e Noghteh (2 Volumes, 1,126 Pages)",
            "publication_city": "Paris / Cologne",
            "synopsis": "A landmark two-volume oral-history anthology (1,126 pages, edited by Mihan Rousta, Mahnaz Matin, Sirous Javidi, and Nasser Mohajer) collecting thirty firsthand narratives of forced departure from Iran, including Dr. Hassan Makaremi’s chronicle alongside Bagher Momeni.",
        },
    },
    "listening-differently-to-past": {
        "fr": {
            "publisher_name": "Éditions Gardoon",
            "publication_city": "Berlin",
            "synopsis": "Recueil de dix-huit essais en psychanalyse appliquée (Éditions Gardoon, Berlin) mobilisant l’écoute clinique freudienne et lacanienne face à l’histoire, la mythologie, la littérature et la société iraniennes : Hâfez, le Shâhnâmeh, le Cœur et l’inconscient, la topologie des lieux saints et la symbolique du tapis persan.",
        },
        "en": {
            "publisher_name": "Gardoon Verlag",
            "publication_city": "Berlin",
            "synopsis": "Eighteen essays in applied psychoanalysis (Gardoon Verlag, Berlin) bringing Freudian and Lacanian clinical listening to Iranian history, mythology, literature, and culture—from Hafez and Ferdowsi’s Shahnameh to the Heart and the unconscious, topology of sacred sites, and Persian carpet symbolism.",
        },
    },
    "mutation-culturelle-livre-de-reference-les-haras-nationa": {
        "fa": {
            "title": "تحول فرهنگی ۱ (سند مرجع هاراس ناسیونو)",
            "publisher_name": "هاراس ناسیونو (مراکز ملی پرورش اسب فرانسه) — مدیریت راهبرد",
            "publication_city": "پاریس",
            "synopsis": "جلد نخست سند مرجع بازآفرینی بنیادین و تحول فرهنگی-سازمانی در مؤسسهٔ ملی پرورش اسب فرانسه (هاراس ناسیونو، سپتامبر ۲۰۰۴، با پیش‌گفتار اروه گیمار وزیر کشاورزی فرانسه)؛ گزارشی نمونه‌وار از نوسازی خدمات عمومی با راهبری دکتر حسن مکارمی در مدیریت راهبرد این نهاد.",
        },
        "en": {
            "title": "Cultural Transformation — Volume 1 (Les Haras nationaux)",
            "publisher_name": "Les Haras nationaux — Directorate of Strategy",
            "publication_city": "Paris",
            "synopsis": "First reference volume of Les Haras nationaux (September 2004, foreword by French Agriculture Minister Hervé Gaymard), chronicling the comprehensive cultural and organisational modernisation of the French National Studs led with Dr. Hassan Makaremi in the Directorate of Strategy.",
        },
    },
    "mutation-culturelle-livre-de-reference2-les-haras-nation": {
        "fa": {
            "title": "تحول فرهنگی ۲ (سند مرجع هاراس ناسیونو)",
            "publisher_name": "هاراس ناسیونو (مراکز ملی پرورش اسب فرانسه) — مدیریت راهبرد",
            "publication_city": "پاریس",
            "synopsis": "جلد دوم سند مرجع تحول فرهنگی و سازمانی مؤسسهٔ ملی پرورش اسب فرانسه (۲۰۰۵، با سرمقالهٔ امانوئل بور مدیرکل هاراس ناسیونو) پیرامون مرحلهٔ اجرایی استقرار حرفه‌های تازه، مدیریت مبتنی بر اهداف و ابزارهای هدایت راهبردی با مدیریت راهبرد دکتر حسن مکارمی.",
        },
        "en": {
            "title": "Cultural Transformation — Volume 2 (Les Haras nationaux)",
            "publisher_name": "Les Haras nationaux — Directorate of Strategy",
            "publication_city": "Paris",
            "synopsis": "Second reference volume of Les Haras nationaux (2005, editorial by Director General Emmanuelle Bour), documenting the operational rollout of new professions, management by objectives, and strategic steering tools under the Directorate of Strategy led by Dr. Hassan Makaremi.",
        },
    },
    "sexologie-et-ecoute-psychanalytique": {
        "fa": {
            "publisher_name": "دانشگاه پاریس ۷ (دنی دیدرو — دانشکده پزشکی)",
            "publication_city": "پاریس",
            "synopsis": "پایان‌نامهٔ دانشگاهی دکتر حسن مکارمی در دانشکده پزشکی دانشگاه پاریس ۷ (۲۰۰۳) در پاسخ به این پرسش بنیادین که ویژگی خاص «شنود روان‌کاوانه» (انتقال، تداعی آزاد، دال‌ها، فانتسم و سه ساحت واقعی-خیالی-نمادین) چگونه می‌تواند کارورزی بالینی سکسولوژی را غنا بخشد.",
        },
        "en": {
            "publisher_name": "Université Paris VII — Denis Diderot (Faculty of Medicine)",
            "publication_city": "Paris",
            "synopsis": "University dissertation defended in 2003 at the Faculty of Medicine, University of Paris VII (Denis Diderot), investigating how the specificity of psychoanalytic listening—transference, signifiers, fantasy, and the RSI registers—enriches clinical sexology.",
        },
    },
    "nouvel-entendement-recueil-darticles": {
        "fa": {
            "publisher_name": "WCD پاریس / کتابخانهٔ فرویدی لیموژ",
            "publication_city": "پاریس / لیموژ",
            "synopsis": "مجموعه سیزده مقاله و سخنرانی دکتر حسن مکارمی به زبان فرانسه (۱۹۹۸–۲۰۰۱) در کتابخانهٔ فرویدی لیموژ و نشریات تخصصی فرانسه: بیرون از پرانتز کاناپه، گوش روان‌کاو چگونه به انتقال ارزش‌ها، عشق، ناخودآگاه و دل، والایش عرفانی، رابطهٔ سوارکار و اسب، و توپولوژی اماکن مقدس گوش می‌سپارد.",
        },
        "en": {
            "publisher_name": "WCD Paris / Freudian Library of Limoges",
            "publication_city": "Paris / Limoges",
            "synopsis": "Thirteen French essays and lectures (1998–2001, largely at the Freudian Library of Limoges) listening beyond the analytic couch to value transmission, love, the Heart and the unconscious, mystical sublimation, the rider–horse bond, and the topology of sacred sites.",
        },
    },
    "experience-de-mise-en-place-du-pilotage-strategique-hn": {
        "fa": {
            "publisher_name": "هاراس ناسیونو (EPA) / WCD پاریس",
            "publication_city": "پاریس",
            "synopsis": "مطالعهٔ موردی و تدوین روش‌شناختی تجربهٔ استقرار سامانهٔ هدایت راهبردی (Pilotage stratégique) در یک مؤسسهٔ عمومی دولتی فرانسه (هاراس ناسیونو، حدود سال ۲۰۰۴)؛ از ریشه‌های تاریخی استراتژی (سون‌تزو و کلاوزویتس) تا کاربست ابزارهای نوین حکمرانی و تحول سازمانی.",
        },
        "en": {
            "publisher_name": "Les Haras nationaux (EPA) / WCD Paris",
            "publication_city": "Paris",
            "synopsis": "Case study and methodological treatise (ca. 2004) examining the implementation of strategic steering within a French public establishment (Les Haras nationaux), tracing strategy from classical roots (Sun Tzu, Clausewitz) to modern public-sector governance.",
        },
    },
    "ketab-daftar-khaterat": {
        "fr": {
            "title": "Le Cahier de mémoires (1981–1982)",
            "subtitle": "Daftaré Khâterât • Publié sous le pseudonyme de Hassan Mohebbi (Limoges, 1988–1990)",
            "publisher_name": "Éditions Shiraz",
            "publication_city": "Limoges, France",
            "synopsis": "Premier ouvrage testimonial de Hassan Makaremi, publié sous le nom d’emprunt de Hassan Mohebbi aux Éditions Shiraz à Limoges (1988–1990), consignant les années décisives 1981–1982 en Iran — matrice documentaire directement prolongée par « Le cahier d’Aziz » de Chowra Makaremi (Gallimard).",
        },
        "en": {
            "title": "Notebook of Memories (1981–1982)",
            "subtitle": "Daftaré Khâterât • Published under the pseudonym Hassan Mohebbi (Limoges, 1988–1990)",
            "publisher_name": "Shiraz Publishing",
            "publication_city": "Limoges, France",
            "synopsis": "Dr. Hassan Makaremi’s first documentary memoir, published under the pen name Hassan Mohebbi in Limoges, France (1988–1990), chronicling the turbulent years 1981–1982 in Iran—the foundational witness archive directly continued by Chowra Makaremi’s Le cahier d’Aziz (Gallimard).",
        },
    },
}

def clean_sample(raw):
    if not isinstance(raw, str) or not raw:
        return raw
    s = re.sub(r"\[[^\]]*\]\(https?://(?:www\.)?makaremi\.com/wp-content/uploads/[^)]+\)", "", raw, flags=re.I)
    s = re.sub(r"https?://(?:www\.)?makaremi\.com/wp-content/uploads/\S+", "", s, flags=re.I)
    s = re.sub(r"^\s*(?:##\s*)?(?:down\s*load|download|télécharger|دریافت)\s+(?:le\s+|the\s+|فایل\s+)?(?:pdf|پی‌دی‌اف|پی\s*دی\s*اف|unesco\s*fr|the\s+book)\s*:?\s*$", "", s, flags=re.I | re.M)
    s = re.sub(r"\[#([^\]]+)\]\(https?://www\.facebook\.com/hashtag/[^)]+\)", r"\1", s, flags=re.I)
    s = re.sub(r"http://www\.hands\.media/books/\?book=iranian-cultural-landhttps://books\.google\.fr/\S+", "", s, flags=re.I)
    s = re.sub(r"^##\s*$", "", s, flags=re.M)
    s = re.sub(r"\n{3,}", "\n\n", s).strip()
    return s

updated = 0
for slug, langs in pack.items():
    ov_slug = OVERRIDES.get(slug, {})
    for lc, entry in langs.items():
        if lc in ov_slug:
            entry.update(ov_slug[lc])
            updated += 1
        if "sample_chapter_markdown" in entry:
            entry["sample_chapter_markdown"] = clean_sample(entry["sample_chapter_markdown"])

PACK_PATH.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Cleaned & updated {updated} locale entries in packages/shared/src/data/translations/books.json")
