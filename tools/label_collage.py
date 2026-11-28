from PIL import Image, ImageDraw, ImageFont, ImageFilter

SRC = '/project/outputs/assets/nava-nine-personalities-collage-7332f5cc.jpg'
OUT = '/project/outputs/assets/nava-nine-personalities-collage-labeled.png'

img = Image.open(SRC).convert('RGB')
cols = [(14, 334), (351, 671), (688, 1009)]
rows = [(16, 337), (352, 673), (689, 1012)]

labels = [
    ('عاشق علم', 'کنجکاو و اهل آزمایش'),
    ('متفکر', 'دنبال جواب‌های عمیق'),
    ('دارک', 'مرموز و متفاوت'),
    ('باحال', 'بااعتمادبه‌نفس و خفن'),
    ('ورزشکار', 'پرانرژی و پیگیر'),
    ('هنرمند', 'خلاق و رنگ‌دوست'),
    ('موزیسین', 'اهل ریتم و صدا'),
    ('آشپز', 'مهمان‌نواز و خوش‌ذوق'),
    ('ماجراجو', 'عاشق کشف مسیر تازه'),
]

PANEL = 430
GAP = 30
MARGIN = 40
CAP_H = 86
RADIUS = 22

W = MARGIN * 2 + PANEL * 3 + GAP * 2
H = MARGIN * 2 + (PANEL + CAP_H) * 3 + GAP * 2

canvas = Image.new('RGB', (W, H), (248, 251, 253))
draw = ImageDraw.Draw(canvas)

font_path = '/usr/share/fonts/truetype/vazirmatn/Vazirmatn-SemiBold.ttf'
font_small = '/usr/share/fonts/truetype/vazirmatn/Vazirmatn-Regular.ttf'
f_title = ImageFont.truetype(font_path, 34)
f_sub = ImageFont.truetype(font_small, 21)

def rounded(img_panel, radius):
    mask = Image.new('L', img_panel.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img_panel.size[0] - 1, img_panel.size[1] - 1], radius, fill=255)
    out = img_panel.copy()
    out.putalpha(mask)
    return out

idx = 0
for r, (y0, y1) in enumerate(rows):
    for c, (x0, x1) in enumerate(cols):
        panel = img.crop((x0, y0, x1 + 1, y1 + 1)).resize((PANEL, PANEL), Image.LANCZOS)
        card = rounded(panel, RADIUS)

        px = MARGIN + c * (PANEL + GAP)
        py = MARGIN + r * (PANEL + CAP_H + GAP)

        # soft shadow
        sh = Image.new('RGBA', (PANEL + 40, PANEL + 40), (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle([20, 22, PANEL + 20, PANEL + 26], RADIUS, fill=(15, 30, 63, 40))
        canvas.paste(Image.alpha_composite(
            Image.new('RGBA', sh.size, (0, 0, 0, 0)), sh.filter(ImageFilter.GaussianBlur(9))
        ).convert('RGB'), (px - 20, py - 20), sh.filter(ImageFilter.GaussianBlur(9)))

        canvas.paste(card, (px, py), card)

        title, sub = labels[idx]
        idx += 1

        draw.text((px + PANEL / 2, py + PANEL + 30), title, font=f_title,
                  fill=(15, 30, 63), anchor='mm', direction='rtl', language='fa')
        draw.text((px + PANEL / 2, py + PANEL + 66), sub, font=f_sub,
                  fill=(110, 130, 150), anchor='mm', direction='rtl', language='fa')

canvas.save(OUT, optimize=True)
print('saved', OUT, canvas.size)
