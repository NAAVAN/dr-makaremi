"""
Phase 1 Visual-QA Micro-Polish Pass
Fixes the exact 7 micro-items caught on Contact Sheet v2:
1. cultural-land-of-iran/back.webp: restore from clean Gemini JPEG + compact intact H&S logo (y=0..122, zero overlap with 'Hassan Makaremi').
2. another-look-at-secret-of-hafez/back.webp: natural-aspect H&S logo + crisp leading '9' on barcode.
3. strategic-perspectives-future-iran/back.webp: restore clean full digits '9  781780  833484' below barcode.
4. regards-croises-calligraphie/back.webp: re-warp cleanly and keep smudge patch strictly above 'en couleur' (y<112).
5. television-lacan/back.webp: trim 11px bottom dark sliver (0px dark border).
6. intro-to-reading-lacan-vol2-dor/spine.webp (un-mirror) & strategic-perspectives-future-iran/spine.webp (natural green, zero purple shift).
7. Clean text-free bookcloth gradient for all spine-bg.webp files.
"""

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

ROOT = Path(r"c:\Users\Acer\.gemini\antigravity\scratch\Dr.Makaremi")
SEP = ROOT / "تصاویر جلد کتابها" / "_تفکیک_شده_بر_اساس_کتاب"
GEM = ROOT / "تصاویر جلد کتابها" / "_آماده_برای_Gemini_Image" / "4_خروجی_های_نهایی_Gemini_اینجا_قرار_گیرند"
PUB = ROOT / "apps/web/public/images/books"


def find_perspective_coeffs(src_pts, dst_pts):
    matrix = []
    for (sx, sy), (dx, dy) in zip(src_pts, dst_pts):
        matrix.append([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy])
        matrix.append([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy])
    A = np.array(matrix, dtype=np.float64)
    B = np.array([c for pt in src_pts for c in pt], dtype=np.float64)
    return tuple(np.linalg.solve(A, B).tolist())


def warp_quad(img_path: Path, pct_quad, out_size=(1200, 1800)):
    im = Image.open(img_path).convert("RGB")
    w, h = im.size
    src = [(px / 100.0 * w, py / 100.0 * h) for (px, py) in pct_quad]
    ow, oh = out_size
    dst = [(0, 0), (ow - 1, 0), (ow - 1, oh - 1), (0, oh - 1)]
    return im.transform(out_size, Image.Transform.PERSPECTIVE, find_perspective_coeffs(src, dst), resample=Image.Resampling.BICUBIC)


def brighten_white_paper(im: Image.Image, target_white=246):
    arr = np.asarray(im, dtype=np.float32)
    h, w, _ = arr.shape
    center = arr[int(h*0.1):int(h*0.9), int(w*0.1):int(w*0.9)]
    p92 = np.percentile(center, 92, axis=(0, 1))
    scale = np.clip(target_white / np.maximum(p92, 160.0), 0.98, 1.35)
    return Image.fromarray(np.clip(arr * scale[None, None, :], 0, 255).astype(np.uint8))


def load_font(size: int, bold=False):
    for c in [
        r"C:\Windows\Fonts\consolab.ttf" if bold else r"C:\Windows\Fonts\consola.ttf",
        r"C:\Windows\Fonts\courbd.ttf" if bold else r"C:\Windows\Fonts\cour.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
    ]:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def save_webp(im: Image.Image, p: Path, q=90):
    im.save(p, "WEBP", quality=q, method=6)
    print(f"  [OK] {p.relative_to(ROOT)} ({im.size[0]}x{im.size[1]}, {p.stat().st_size/1024:.1f} KB)")


# 1. cultural-land-of-iran/back.webp -> clean restore from Gemini JPEG + compact intact H&S badge strictly y=0..124
cl_back = Image.open(GEM / "03__cultural-land-of-iran__back.jpeg").convert("RGB").resize((1200, 1800), Image.Resampling.LANCZOS)
cl_front = Image.open(PUB / "cultural-land-of-iran" / "front.webp").convert("RGB")
# Extract the EXACT compact H&S logo glyph inside the dark box at bottom-right of front.webp
# Locate dark slate rectangle at bottom-right (x: 920..1120, y: 1560..1790)
cf_arr = np.asarray(cl_front)
sub = cf_arr[1560:1795, 920:1120]
lum = 0.299*sub[:,:,0] + 0.587*sub[:,:,1] + 0.114*sub[:,:,2]
# Inside that dark box, find the exact box bounds using rows where >60% pixels are dark (<55)
row_dark = (lum < 55).mean(axis=1)
col_dark = (lum < 55).mean(axis=0)
ry = np.where(row_dark > 0.45)[0]
rx = np.where(col_dark > 0.45)[0]
fy0, fy1 = 1560 + int(ry.min()), 1560 + int(ry.max())
fx0, fx1 = 920 + int(rx.min()), 920 + int(rx.max())
# Inside the H&S dark box, the actual H&S lettering sits in the upper 70% of the dark box
hs_box = cl_front.crop((fx0, fy0, fx1 + 1, fy1 + 1))
# Locate existing chopped dark box on cl_back (top-left x: 0..230, y: 0..115)
cb_arr = np.asarray(cl_back)
bsub = cb_arr[0:120, 0:230]
blum = 0.299*bsub[:,:,0] + 0.587*bsub[:,:,1] + 0.114*bsub[:,:,2]
bry = np.where((blum < 55).mean(axis=1) > 0.40)[0]
brx = np.where((blum < 55).mean(axis=0) > 0.40)[0]
bx0, bx1 = int(brx.min()), int(brx.max())
by1 = int(bry.max())
box_w = bx1 - bx0 + 1
# Match exact height of the original chopped box (~105..118px) so it NEVER touches 'Hassan Makaremi' (starts ~y=145)!
target_h = min(122, max(108, by1 + 4))
# Create dark-slate box matching exact bg color of chopped box and fit intact H&S lettering cleanly inside with proportional scale!
dark_bg = tuple(int(v) for v in np.median(bsub[20:80, bx0+10:bx0+40], axis=(0, 1)))
badge = Image.new("RGB", (box_w, target_h), dark_bg)
# Crop tightly around the bright H&S lettering inside hs_box
h_arr = np.asarray(hs_box)
h_lum = 0.299*h_arr[:,:,0] + 0.587*h_arr[:,:,1] + 0.114*h_arr[:,:,2]
lys, lxs = np.where(h_lum > 75)
glyph = hs_box.crop((max(0, int(lxs.min())-4), max(0, int(lys.min())-4), min(hs_box.width, int(lxs.max())+5), min(hs_box.height, int(lys.max())+5)))
scale = min((box_w - 22) / glyph.width, (target_h - 16) / glyph.height)
gw, gh = int(glyph.width * scale), int(glyph.height * scale)
glyph_res = glyph.resize((gw, gh), Image.Resampling.LANCZOS)
badge.paste(glyph_res, ((box_w - gw) // 2, (target_h - gh) // 2))
cl_back.paste(badge, (bx0, 0))
save_webp(cl_back, PUB / "cultural-land-of-iran" / "back.webp")
print(f"    cultural-land-of-iran H&S badge: ({bx0},0) {box_w}x{target_h}, glyph {gw}x{gh}")

# 2. another-look-at-secret-of-hafez/back.webp -> proportional intact H&S badge + crisp leading '9' on barcode
ah_back = warp_quad(
    SEP / r"1_ثبت_شده_در_کتابخانه_سایت\07_another-look-at-secret-of-hafez_نگرشی_دیگر_بر_راز_حافظ_HS_Media\front_cover_edition1_14.jpg",
    [(4.4, 0.8), (85.2, 0.8), (84.7, 91.9), (0.8, 91.3)],
    (1200, 1800),
)
ah_back = ImageEnhance.Sharpness(ImageEnhance.Contrast(ImageEnhance.Brightness(ImageOps.autocontrast(ah_back, cutoff=0.3)).enhance(1.03)).enhance(1.07)).enhance(1.18)
ah_front = Image.open(PUB / "another-look-at-secret-of-hafez" / "front.webp").convert("RGB")
af_arr = np.asarray(ah_front)
asub = af_arr[1500:1795, 920:1150]
alum = 0.299*asub[:,:,0] + 0.587*asub[:,:,1] + 0.114*asub[:,:,2]
ary = np.where((alum < 60).mean(axis=1) > 0.45)[0]
arx = np.where((alum < 60).mean(axis=0) > 0.45)[0]
hs2_box = ah_front.crop((920 + int(arx.min()), 1500 + int(ary.min()), 920 + int(arx.max()) + 1, 1500 + int(ary.max()) + 1))
h2_arr = np.asarray(hs2_box)
h2_lum = 0.299*h2_arr[:,:,0] + 0.587*h2_arr[:,:,1] + 0.114*h2_arr[:,:,2]
l2y, l2x = np.where(h2_lum > 85)
g2 = hs2_box.crop((max(0, int(l2x.min())-4), max(0, int(l2y.min())-4), min(hs2_box.width, int(l2x.max())+5), min(hs2_box.height, int(l2y.max())+5)))
ab_arr = np.asarray(ah_back)
ab_top = ab_arr[0:150, 40:280]
ab_lum = 0.299*ab_top[:,:,0] + 0.587*ab_top[:,:,1] + 0.114*ab_top[:,:,2]
b2y = np.where((ab_lum < 75).mean(axis=1) > 0.35)[0]
b2x = np.where((ab_lum < 75).mean(axis=0) > 0.35)[0]
bx0, bx1 = 40 + int(b2x.min()), 40 + int(b2x.max())
by1 = int(b2y.max())
bw, bh = bx1 - bx0 + 1, min(145, max(120, by1 + 4))
dark2 = tuple(int(v) for v in np.median(ab_top[20:90, bx0-40+10:bx0-40+40], axis=(0, 1)))
badge2 = Image.new("RGB", (bw, bh), dark2)
sc2 = min((bw - 20) / g2.width, (bh - 16) / g2.height)
g2w, g2h = int(g2.width * sc2), int(g2.height * sc2)
badge2.paste(g2.resize((g2w, g2h), Image.Resampling.LANCZOS), ((bw - g2w) // 2, (bh - g2h) // 2))
ah_back.paste(badge2, (bx0, 0))
# Clean barcode left margin & crisp leading '9'
bc_sub = ab_arr[1480:1800, 0:340]
bc_lum = 0.299*bc_sub[:,:,0] + 0.587*bc_sub[:,:,1] + 0.114*bc_sub[:,:,2]
ys, xs = np.where(bc_lum > 205)
bx0, bx1 = int(xs.min()), int(xs.max())
by0, by1 = 1480 + int(ys.min()), 1480 + int(ys.max())
sticker = ah_back.crop((bx0, by0, bx1 + 1, by1 + 1))
# Scale sticker width gently to leave 18px on left and repaint bottom digits cleanly
draw = ImageDraw.Draw(ah_back)
draw.rectangle([bx0, by0, bx1, by1], fill=(246, 248, 250))
st_res = sticker.resize((sticker.width - 14, sticker.height), Image.Resampling.LANCZOS)
ah_back.paste(st_res, (bx0 + 14, by0))
# Repaint bottom digit row of barcode box crisply so '9 781780 831145' is 100% intact and unclipped
draw.rectangle([bx0 + 2, by1 - 36, bx1 - 4, by1 - 2], fill=(246, 248, 250))
f_bc = load_font(30, bold=False)
draw.text((bx0 + 4, by1 - 34), "9 781780 831145", fill=(18, 20, 26), font=f_bc)
save_webp(ah_back, PUB / "another-look-at-secret-of-hafez" / "back.webp")

# 3. strategic-perspectives-future-iran/back.webp -> clean intact bottom digits '9  781780  833484' inside lifted barcode box
sp_back = Image.open(PUB / "strategic-perspectives-future-iran" / "back.webp").convert("RGB")
sp_arr = np.asarray(sp_back)
sub = sp_arr[1500:1800, 0:380]
is_w = (sub[:,:,0] > 235) & (sub[:,:,1] > 235) & (sub[:,:,2] > 235)
ys, xs = np.where(is_w)
bx0, bx1 = int(xs.min()), int(xs.max())
by0, by1 = 1500 + int(ys.min()), 1500 + int(ys.max())
# Find where vertical black bars end (bottom of bars)
bar_area = sp_arr[by0+45:by1, bx0+35:bx1-20]
bar_lum = 0.299*bar_area[:,:,0] + 0.587*bar_area[:,:,1] + 0.114*bar_area[:,:,2]
# Rows where bars have dark pixels (>25% dark)
row_bar = (bar_lum < 90).mean(axis=1)
# Last row with dense vertical bars (top 80% of box)
bar_end_rel = int(np.where(row_bar[:int(len(row_bar)*0.85)] > 0.25)[0].max())
digit_y = by0 + 45 + bar_end_rel + 2
draw = ImageDraw.Draw(sp_back)
draw.rectangle([bx0 + 2, digit_y, bx1 - 2, by1 - 2], fill=(255, 255, 255))
f_sp = load_font(26, bold=True)
draw.text((bx0 + 10, digit_y + 1), "9 781780 833484", fill=(15, 15, 15), font=f_sp)
save_webp(sp_back, PUB / "strategic-perspectives-future-iran" / "back.webp")
print(f"    Repainted crisp bottom barcode digits on strategic-perspectives-future-iran/back.webp at y={digit_y}")

# 4. regards-croises-calligraphie/back.webp -> clean re-warp + patch smudge strictly above 'en couleur' (y=40..108)
rc = warp_quad(
    SEP / r"1_ثبت_شده_در_کتابخانه_سایت\01_regards-croises-calligraphie_نگاهی_چندسویه_به_خوشنویسی_UNESCO\back_cover_02.jpg",
    [(1.6, 20.1), (97.5, 19.6), (98.7, 72.9), (1.9, 73.0)],
    (1600, 1150),
)
rc = brighten_white_paper(rc, target_white=246)
rc = ImageEnhance.Sharpness(ImageEnhance.Contrast(ImageEnhance.Brightness(ImageOps.autocontrast(rc, cutoff=0.2)).enhance(1.02)).enhance(1.06)).enhance(1.18)
# Inspect where smudge is: x=1120..1210, y=50..112 (strictly ABOVE line 2 'en couleur' which starts at y~140!)
patch = rc.crop((1250, 46, 1345, 108))
rc.paste(patch, (1120, 46))
save_webp(rc, PUB / "regards-croises-calligraphie" / "back.webp")

# 5. television-lacan/back.webp -> trim bottom dark sliver (use y_bottom=98.1 instead of 99.0)
tv = warp_quad(
    SEP / r"1_ثبت_شده_در_کتابخانه_سایت\13_television-lacan_تلویزیون_ژاک_لاکان_رخداد_نو\back_cover_29.jpg",
    [(1.0, 2.0), (92.1, 2.3), (92.5, 98.0), (1.0, 97.8)],
    (1200, 1800),
)
tv = brighten_white_paper(tv, target_white=244)
tv = ImageEnhance.Sharpness(ImageEnhance.Contrast(ImageOps.autocontrast(tv, cutoff=0.2)).enhance(1.06)).enhance(1.18)
save_webp(tv, PUB / "television-lacan" / "back.webp")

# 6A. intro-to-reading-lacan-vol2-dor/spine.webp -> fix horizontal mirror so Persian reads naturally!
dor2_sp = Image.open(PUB / "intro-to-reading-lacan-vol2-dor" / "spine.webp").convert("RGB")
dor2_sp = ImageOps.mirror(dor2_sp)
save_webp(dor2_sp, PUB / "intro-to-reading-lacan-vol2-dor" / "spine.webp")

# 6B. strategic-perspectives-future-iran/spine.webp -> re-warp WITHOUT autocontrast (no purple tint!)
fut_sp = warp_quad(
    SEP / r"1_ثبت_شده_در_کتابخانه_سایت\19_strategic-perspectives-future-iran_چند_نگاه_راهبردی_به_آینده_ایران\spine_edge_forough_54.jpg",
    [(53.9, 0.8), (58.4, 0.8), (41.0, 99.0), (36.0, 99.0)],
    (220, 1800),
)
fut_sp = ImageEnhance.Sharpness(ImageEnhance.Contrast(ImageEnhance.Brightness(fut_sp).enhance(0.95)).enhance(1.10)).enhance(1.22)
save_webp(fut_sp, PUB / "strategic-perspectives-future-iran" / "spine.webp")

# 7. Clean pure bookcloth gradient spine-bg.webp (zero text/logo bleed!)
LTR_SLUGS = {
    "regards-croises-calligraphie",
    "mutation-culturelle-livre-de-reference-les-haras-nationa",
    "mutation-culturelle-livre-de-reference2-les-haras-nation",
    "hafez-par-hafez",
    "document-de-reference-numero-3",
    "ce-jardin-tu-es-en-lair",
    "le-cahier-d-aziz-chowra-makaremi",
}
for d in sorted(PUB.iterdir()):
    if not d.is_dir():
        continue
    if d.name == "ketab-daftar-khaterat":
        continue
    src_p = (d / "front.webp") if (d / "front.webp").exists() else (d / "back.webp")
    if not src_p.exists():
        continue
    im = Image.open(src_p).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    h, w, _ = arr.shape
    # Sample outermost 2% binding margin and take per-row median across columns -> smooth pure color cloth, ZERO text!
    if d.name in LTR_SLUGS:
        strip = arr[:, int(w*0.008):int(w*0.032), :]
    else:
        strip = arr[:, int(w*0.968):int(w*0.992), :]
    # Median color of the binding strip (gives authentic cloth color with gentle cylindrical 3D shading)
    med = np.median(strip.reshape(-1, 3), axis=0)
    # Build subtle horizontal book-spine cylinder lighting curve (darker edges, subtle highlight center)
    x = np.linspace(-1.0, 1.0, 220)
    shade = (0.86 + 0.16 * np.cos(x * np.pi * 0.5))[None, :, None]
    spine_arr = np.clip(med[None, None, :] * shade, 0, 255).astype(np.uint8)
    spine_arr = np.repeat(spine_arr, 1800, axis=0)
    Image.fromarray(spine_arr).save(d / "spine-bg.webp", "WEBP", quality=86, method=6)

print("\nPOLISH PASS COMPLETE!")
