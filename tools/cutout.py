import sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
img = Image.open(src).convert('RGB')
w, h = img.size
arr = np.asarray(img).astype(np.int16)
mx = arr.max(axis=2); mn = arr.min(axis=2)

# conservative background candidate: bright and neutral
cand = (mn >= 243) & ((mx - mn) <= 6)
print('candidate bg share', round(cand.mean(), 3))

# min-pool to a coarse grid so thin subject edges are never marked as bg
k = 4
S_h, S_w = h // k, w // k
pool = cand[:S_h * k, :S_w * k].reshape(S_h, k, S_w, k).all(axis=(1, 3))
pool[:2, :] = cand[:8:4, :][::1][:0].shape[0:0] if False else pool[:2, :]
seed_all = pool.copy()

q = deque()
reach = np.zeros_like(pool)
for x in range(S_w):
    for y in (0, S_h - 1):
        if pool[y, x] and not reach[y, x]:
            reach[y, x] = True; q.append((y, x))
for y in range(S_h):
    for x in (0, S_w - 1):
        if pool[y, x] and not reach[y, x]:
            reach[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    if y > 0 and pool[y-1, x] and not reach[y-1, x]: reach[y-1, x] = True; q.append((y-1, x))
    if y < S_h-1 and pool[y+1, x] and not reach[y+1, x]: reach[y+1, x] = True; q.append((y+1, x))
    if x > 0 and pool[y, x-1] and not reach[y, x-1]: reach[y, x-1] = True; q.append((y, x-1))
    if x < S_w-1 and pool[y, x+1] and not reach[y, x+1]: reach[y, x+1] = True; q.append((y, x+1))

reach_img = Image.fromarray((reach * 255).astype(np.uint8)).resize((w, h), Image.NEAREST)
reach_full = np.asarray(reach_img.filter(ImageFilter.MaxFilter(9))) > 127
bgmask = reach_full & cand
print('bg share', round(bgmask.mean(), 3))

alpha = np.where(bgmask, 0, 255).astype(np.uint8)
a = np.asarray(Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255.0
bg = np.array([250.0, 250.0, 250.0])
safe = np.clip(a, 0, 1)[..., None]
rgb = (np.asarray(img).astype(np.float32) - bg * (1 - safe)) / np.maximum(safe, 1e-3)
rgb = np.clip(rgb, 0, 255)
rgb[a < 0.02] = 0
Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA').save(dst, 'PNG', optimize=True)
print('bbox', Image.open(dst).getbbox())

# --- polish pass: trim fringe, drop specks, crop
from collections import deque as _dq
im = Image.open(dst)
arr = np.asarray(im)
a = arr[..., 3].astype(np.uint8)
a_img = Image.fromarray(a)
a = np.asarray(a_img.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.0))).astype(np.float32) / 255.0

solid = a > 0.35
# keep only components touching the biggest one; drop tiny islands
hh, ww = solid.shape
step = 4
small = solid[::step, ::step]
labels = np.zeros(small.shape, np.int32)
best = 0; best_id = 0; cur = 0
for yy in range(small.shape[0]):
    for xx in range(small.shape[1]):
        if small[yy, xx] and labels[yy, xx] == 0:
            cur += 1; labels[yy, xx] = cur; qq = _dq([(yy, xx)]); size = 0
            while qq:
                y2, x2 = qq.popleft(); size += 1
                for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
                    y3, x3 = y2+dy, x2+dx
                    if 0 <= y3 < small.shape[0] and 0 <= x3 < small.shape[1] and small[y3, x3] and labels[y3, x3] == 0:
                        labels[y3, x3] = cur; qq.append((y3, x3))
            if size > best:
                best, best_id = size, cur
keep_small = (labels == best_id)
keep = np.asarray(Image.fromarray((keep_small*255).astype(np.uint8)).resize((ww, hh), Image.NEAREST).filter(ImageFilter.MaxFilter(3))) > 127
a = a * keep

rgb = arr[..., :3].astype(np.float32)
safe = np.clip(a, 0, 1)[..., None]
bgc = np.array([250.0, 250.0, 250.0])
rgb = np.clip((rgb - bgc * (1 - safe)) / np.maximum(safe, 1e-3), 0, 255)
rgb[a < 0.03] = 0
out = Image.fromarray(np.dstack([rgb, a*255]).astype(np.uint8), 'RGBA')
bbox = out.getbbox()
pad = 10
box = (max(0, bbox[0]-pad), max(0, bbox[1]-pad), min(ww, bbox[2]+pad), min(hh, bbox[3]+pad))
out = out.crop(box)
out.save(dst, 'PNG', optimize=True)
print('final size', out.size, 'components kept', keep_small.sum())
