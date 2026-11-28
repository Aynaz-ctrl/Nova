import numpy as np
from PIL import Image, ImageFilter

W, H = 1400, 1000
rng = np.random.default_rng(7)

# base warm cream
base = np.zeros((H, W, 3), np.float32)
base[..., 0] = 250; base[..., 1] = 246; base[..., 2] = 236

# low-frequency blotches
small = rng.normal(0, 1, (H // 40, W // 40)).astype(np.float32)
blotch = np.asarray(Image.fromarray(((small - small.min()) / (np.ptp(small) + 1e-6) * 255).astype(np.uint8))
                    .resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(12))).astype(np.float32)
blotch = (blotch - blotch.mean()) / (blotch.std() + 1e-6)
for c in range(3):
    base[..., c] += blotch * (2.6 if c < 2 else 4.0)

# fine paper grain
grain = rng.normal(0, 3.4, (H, W)).astype(np.float32)
for c in range(3):
    base[..., c] += grain

# fibres
fib = np.zeros((H, W), np.float32)
for _ in range(1400):
    x, y = rng.integers(0, W), rng.integers(0, H)
    ln = rng.integers(6, 26)
    ang = rng.normal(0, 0.35)
    for t in range(ln):
        xx, yy = int(x + t * np.cos(ang)), int(y + t * np.sin(ang))
        if 0 <= xx < W and 0 <= yy < H:
            fib[yy, xx] += rng.normal(0, 5)
fib8 = np.clip(fib * 12 + 128, 0, 255).astype(np.uint8)
fib = (np.asarray(Image.fromarray(fib8).filter(ImageFilter.GaussianBlur(0.6))).astype(np.float32) - 128) / 12
for c in range(3):
    base[..., c] += fib

# soft vignette
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
vy = (yy / H - 0.5) ** 2
vx = (xx / W - 0.5) ** 2
vig = 1 - (vy + vx) * 0.14
for c in range(3):
    base[..., c] *= vig

out = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), 'RGB')
out.save('/project/assets/certificate-paper.jpg', quality=88, optimize=True)
print('saved', out.size)
