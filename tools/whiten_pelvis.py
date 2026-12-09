"""شکم/لگن نوا را از تیره به سفیدِ بدنه تغییر می‌دهد تا شبیه لباس تیره نباشد."""
import sys

import numpy as np
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else 'assets/nava-standing.png'
DST = sys.argv[2] if len(sys.argv) > 2 else SRC

img = Image.open(SRC).convert('RGBA')
arr = np.asarray(img).astype(np.float32)
h, w = arr.shape[:2]
rgb = arr[..., :3]
alpha = arr[..., 3]
lum = rgb.mean(axis=2)

Y0, Y1 = 985, 1320          # نوار لگن
band = np.zeros((h, w), bool)
band[Y0:Y1, :] = True

dark = band & (alpha > 180) & (lum < 165)
w_ = np.clip((165.0 - lum) / 45.0, 0.0, 1.0) * band * (alpha > 180)

t = np.clip((lum - 6.0) / 122.0, 0.0, 1.0) ** 0.78
shadow = np.array([172.0, 182.0, 200.0], np.float32)
light = np.array([253.0, 254.0, 255.0], np.float32)
target = shadow[None, None, :] + (light - shadow)[None, None, :] * t[..., None]

arr[..., :3] = rgb * (1 - w_[..., None]) + target * w_[..., None]

print('recoloured px', int((w_ > 0.5).sum()))
out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
out.save(DST, 'PNG', optimize=True)
print('saved', DST, out.size)
