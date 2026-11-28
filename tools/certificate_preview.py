from PIL import Image, ImageDraw, ImageFont

W, H = 1400, 1000
PAPER = "/project/assets/certificate-paper.jpg"
GOLD = (146, 108, 46)
INK = (18, 35, 63)
MUTED = (92, 89, 79)

base = Image.open(PAPER).convert("RGB").resize((W, H))
d = ImageDraw.Draw(base)

# light falloff
glow = Image.new("L", (W, H), 0)
gd = ImageDraw.Draw(glow)
gd.ellipse([-W * 0.35, -H * 0.5, W * 0.75, H * 0.6], fill=90)
base = Image.composite(Image.new("RGB", (W, H), (255, 253, 245)), base, glow.point(lambda v: int(v * 0.35)))
d = ImageDraw.Draw(base)

# double gold border
inset = 46
d.rectangle([inset, inset, W - inset, H - inset], outline=GOLD, width=1)
d.rectangle([inset + 10, inset + 10, W - inset - 10, H - inset - 10], outline=(GOLD[0], GOLD[1], GOLD[2]), width=3)
d.rectangle([inset + 16, inset + 16, W - inset - 16, H - inset - 16], outline=(GOLD[0] + 40, GOLD[1] + 40, GOLD[2] + 40), width=1)

F = "/usr/share/fonts/truetype/vazirmatn/"
def font(weight, size):
    return ImageFont.truetype(F + {"r": "Vazirmatn-Regular.ttf", "m": "Vazirmatn-Medium.ttf",
                                   "sb": "Vazirmatn-SemiBold.ttf", "b": "Vazirmatn-Bold.ttf",
                                   "xb": "Vazirmatn-ExtraBold.ttf"}[weight], size)

def text(y, s, f, fill, anchor="mm", x=W / 2):
    d.text((x, y), s, font=f, fill=fill, anchor=anchor, direction="rtl", language="fa")

# top row
text(outer_y := 96, "✦ Aynova AI", font("b", 26), INK, anchor="lm", x=W - 92)
text(96, "شناسهٔ گواهی: AN-۱۴۰۵-۱۲۷۴", font("r", 19), (122, 106, 78), anchor="rm", x=92)

text(196, "گواهی پایان دوره", font("b", 34), (154, 124, 63))
text(248, "دورهٔ جامع هوش مصنوعی و ابزارهای AI", font("xb", 52), INK)

text(320, "این گواهی به پاس تلاش و پشتکار", font("r", 27), MUTED)
text(410, "آیناز احمدی", font("xb", 92), (19, 42, 78))
d.line([(W / 2 - 320, 470), (W / 2 + 320, 470)], fill=INK, width=2)
text(510, "صادر می‌شود؛ کسی که مسیر یادگیری هوش مصنوعی را با موفقیت به پایان رساند.", font("r", 27), MUTED)

text(566, "مهارت‌های کسب‌شده", font("b", 21), (138, 116, 67))
skills = ["مباحث پایه", "آشنایی با ماشین لرنینگ", "آشنایی با ابزارهای AI", "اصول پرامت نویسی"]
fs = font("sb", 22)
gaps = 9
widths = [d.textlength(s, font=fs, direction="rtl", language="fa") + 24 for s in skills]
total = sum(widths) + gaps * (len(skills) - 1)
x = W / 2 + total / 2
for s, w in zip(skills, widths):
    x -= w
    d.rounded_rectangle([x, 592, x + w, 636], radius=22, fill=(255, 252, 243), outline=(178, 150, 96), width=1)
    d.text((x + w / 2, 614), s, font=fs, fill=(63, 58, 47), anchor="mm", direction="rtl", language="fa")
    x -= gaps

# divider + completion note
dy = 672
d.line([(W / 2 - 190, dy), (W / 2 - 26, dy)], fill=(170, 142, 92), width=1)
d.line([(W / 2 + 26, dy), (W / 2 + 190, dy)], fill=(170, 142, 92), width=1)
text(dy, "✦", font("b", 20), (154, 124, 63))
text(dy + 40, "این گواهی پس از تکمیل ۱۴ درس، ۳ چالش و ۴ آزمون دوره صادر شده است.", font("r", 19), (122, 114, 99))

# signature
sy = 800
d.line([(W - 150, sy), (W - 150, sy + 60)], fill=(80, 70, 50), width=1)
sig = [(W - 330, sy + 20), (W - 318, sy + 4), (W - 306, sy + 26), (W - 296, sy + 8),
       (W - 284, sy + 22), (W - 272, sy + 6), (W - 260, sy + 20), (W - 248, sy + 8),
       (W - 238, sy + 22), (W - 226, sy + 10), (W - 214, sy + 20), (W - 202, sy + 12),
       (W - 190, sy + 18), (W - 178, sy + 14), (W - 166, sy + 20)]
d.line(sig, fill=(36, 57, 92), width=2, joint="curve")
text(sy + 72, "مدیریت آموزش آی‌نوا", font("r", 17), (107, 100, 87))

# seal
cx, cy, r = W / 2, 838, 62
d.polygon([(cx - 22, cy + 40), (cx - 22, cy + 118), (cx, cy + 104), (cx + 22, cy + 118), (cx + 22, cy + 40)],
          fill=(26, 78, 124))
for i, rad in enumerate([78, 71]):
    d.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], outline=(210, 178, 96) if i == 0 else (16, 50, 79), width=3 if i == 0 else 5)
d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(29, 77, 124), outline=(16, 50, 79), width=2)
text(cy - 14, "✦", font("b", 34), (238, 244, 253))
text(cy + 16, "Aynova AI", font("b", 17), (238, 244, 253))
text(cy + 40, "تأیید شده", font("r", 15), (222, 232, 245))

# meta
text(790, "تاریخ صدور", font("r", 17), (107, 100, 87), anchor="rm", x=150)
text(814, "۷ آذر ۱۴۰۵", font("sb", 21), (63, 58, 47), anchor="rm", x=150)
text(854, "وضعیت", font("r", 17), (107, 100, 87), anchor="rm", x=150)
text(878, "کامل شده", font("sb", 21), (63, 58, 47), anchor="rm", x=150)

base.save("/project/outputs/certificate-preview.png")
print("saved", base.size)
