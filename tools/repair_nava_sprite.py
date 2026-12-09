"""ترمیم اسپرایت نوا: پرکردن حفره‌های دست و پای راست از نیمهٔ آینه‌ای، و بستن ترک‌های نازک."""
import sys
from collections import deque

import numpy as np
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else 'assets/nava-standing.png'
DST = sys.argv[2] if len(sys.argv) > 2 else SRC

img = Image.open(SRC).convert('RGBA')
arr = np.asarray(img).astype(np.float32)
h, w = arr.shape[:2]
alpha = arr[..., 3] / 255.0
solid = alpha > 0.5

# --- محور تقارن بدنه (از ردیف‌های پاها اندازه‌گیری شده)
AXIS = 377.5
src_idx = np.clip((2 * AXIS - np.arange(w)).astype(int), 0, w - 1)
mir_arr = arr[:, src_idx]
mir_alpha = alpha[:, src_idx]
mir_solid = mir_alpha > 0.5


def shift(m, dy, dx):
    out = np.zeros_like(m)
    ys, xs = slice(max(0, dy), h + min(0, dy)), slice(max(0, dx), w + min(0, dx))
    ys0, xs0 = slice(max(0, -dy), h + min(0, -dy)), slice(max(0, -dx), w + min(0, -dx))
    out[ys, xs] = m[ys0, xs0]
    return out


# --- ۱) پرکردن نواحی گم‌شدهٔ نیمهٔ راست از تصویر آینه‌ای نیمهٔ چپ
missing = mir_solid & ~solid
votes = np.zeros((h, w), np.int8)
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1):
        votes += shift(missing.astype(np.int8), dy, dx)
damage = (votes >= 6) & (np.arange(w)[None, :] > 400) & (np.arange(h)[:, None] > 250)

# فقط حفره‌های واقعی: نواحی گم‌شده را کمی گشاد می‌کنیم تا لبه‌ها هم ترمیم شوند
region = damage.copy()
for _ in range(6):
    region |= shift(region, 1, 0) | shift(region, -1, 0) | shift(region, 0, 1) | shift(region, 0, -1)

# ماسک نرم: هرجا آلفای آینه‌ای بیشتر است، همان مقدار را برمی‌داریم
gain = np.clip((mir_alpha - alpha) * 2.5, 0.0, 1.0) * region
arr = arr * (1 - gain[..., None]) + mir_arr * gain[..., None]

alpha = arr[..., 3] / 255.0
solid = alpha > 0.5

# --- ۲) بستن ترک‌های نازک داخل بدنه
closed = solid.copy()
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1):
        closed |= shift(solid, dy, dx)
closed2 = closed.copy()
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1):
        closed2 &= shift(closed, dy, dx)

# بیرونِ بدنه از لبه‌ها flood-fill می‌شود تا فقط حفره‌های درونی پر شوند
outside = np.zeros((h, w), bool)
q = deque()
for x in range(w):
    for y in (0, h - 1):
        if not closed2[y, x] and not outside[y, x]:
            outside[y, x] = True
            q.append((y, x))
for y in range(h):
    for x in (0, w - 1):
        if not closed2[y, x] and not outside[y, x]:
            outside[y, x] = True
            q.append((y, x))
while q:
    y, x = q.popleft()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        y2, x2 = y + dy, x + dx
        if 0 <= y2 < h and 0 <= x2 < w and not closed2[y2, x2] and not outside[y2, x2]:
            outside[y2, x2] = True
            q.append((y2, x2))

fill = closed2 & ~solid & ~outside
print('crack px filled', int(fill.sum()))

# رنگ پیکسل‌های پرشده از نزدیک‌ترین همسایهٔ مات گرفته می‌شود
rgb = arr[..., :3].copy()
known = solid.copy()
for _ in range(4):
    grow = fill & ~known
    if not grow.any():
        break
    acc = np.zeros_like(rgb)
    cnt = np.zeros((h, w), np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            k = shift(known.astype(np.float32), dy, dx)
            acc += shift(rgb, dy, dx) * k[..., None]
            cnt += k
    ok = grow & (cnt > 0)
    rgb[ok] = acc[ok] / cnt[ok][:, None]
    known |= ok

# --- ۳) بستن حفره‌های کوچکِ بسته (که به بیرون راه ندارند)
seen = np.zeros((h, w), bool)
small_holes = np.zeros((h, w), bool)
for y0 in range(h):
    for x0 in range(w):
        if solid[y0, x0] or seen[y0, x0]:
            continue
        q = deque([(y0, x0)])
        seen[y0, x0] = True
        pts = [(y0, x0)]
        border = False
        while q:
            y, x = q.popleft()
            if y in (0, h - 1) or x in (0, w - 1):
                border = True
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                y2, x2 = y + dy, x + dx
                if 0 <= y2 < h and 0 <= x2 < w and not solid[y2, x2] and not seen[y2, x2]:
                    seen[y2, x2] = True
                    q.append((y2, x2))
                    pts.append((y2, x2))
        if not border and len(pts) <= 120:
            for py, px in pts:
                small_holes[py, px] = True
print('small hole px filled', int(small_holes.sum()))

if small_holes.any():
    known = solid.copy()
    for _ in range(4):
        grow = small_holes & ~known
        if not grow.any():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros((h, w), np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                k = shift(known.astype(np.float32), dy, dx)
                acc += shift(rgb, dy, dx) * k[..., None]
                cnt += k
        ok = grow & (cnt > 0)
        rgb[ok] = acc[ok] / cnt[ok][:, None]
        known |= ok
arr[..., :3] = rgb
arr[..., 3] = np.where(fill | small_holes, 255.0, arr[..., 3])

out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
out.save(DST, 'PNG', optimize=True)
print('saved', DST, out.size)
