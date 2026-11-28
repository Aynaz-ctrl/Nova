import subprocess, sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
W, H = 640, 360
CROP = (128, 18, 348, 342)

proc = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', src, '-f', 'rawvideo',
                         '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
enc = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba',
                        '-s', f'{CROP[2]}x{CROP[3]}', '-r', '24', '-i', '-', '-an',
                        '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0',
                        '-b:v', '0', '-crf', '28', '-row-mt', '1', '-cpu-used', '2',
                        '-metadata:s:v:0', 'alpha_mode=1', dst],
                       stdin=subprocess.PIPE)

S = 2  # work at half resolution for flood fill
hs, ws = H // S, W // S
n = 0
while True:
    buf = proc.stdout.read(W * H * 3)
    if len(buf) < W * H * 3:
        break
    a = np.frombuffer(buf, np.uint8).reshape(H, W, 3).astype(np.int16)

    green = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
    strong = green > 12
    small = strong[:hs * S, :ws * S].reshape(hs, S, ws, S).mean(axis=(1, 3)) > 0.75

    reach = np.zeros((hs, ws), bool)
    q = deque()
    for x in range(ws):
        for y in (0, hs - 1):
            if small[y, x] and not reach[y, x]:
                reach[y, x] = True; q.append((y, x))
    for y in range(hs):
        for x in (0, ws - 1):
            if small[y, x] and not reach[y, x]:
                reach[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        if y > 0 and small[y-1, x] and not reach[y-1, x]: reach[y-1, x] = True; q.append((y-1, x))
        if y < hs-1 and small[y+1, x] and not reach[y+1, x]: reach[y+1, x] = True; q.append((y+1, x))
        if x > 0 and small[y, x-1] and not reach[y, x-1]: reach[y, x-1] = True; q.append((y, x-1))
        if x < ws-1 and small[y, x+1] and not reach[y, x+1]: reach[y, x+1] = True; q.append((y, x+1))

    bg_small = Image.fromarray((reach * 255).astype(np.uint8))
    bg = np.asarray(bg_small.resize((W, H), Image.BILINEAR).filter(ImageFilter.MaxFilter(3))) > 100

    alpha = np.where(bg, 0, 1).astype(np.float32)
    # soft transition only in a thin rim just outside the background
    near_bg = np.asarray(Image.fromarray((bg * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) > 100
    rim = near_bg & ~bg
    alpha[rim] = np.clip((green[rim] - 14) / -12.0 + 1, 0, 1)

    rgb = a.astype(np.float32)
    over = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
    rgb[..., 1] -= np.clip(over, 0, None) * 0.9
    rgb = np.clip(rgb, 0, 255)

    img = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')
    r, g, b, al = img.split()
    al = al.filter(ImageFilter.GaussianBlur(0.7))
    img = Image.merge('RGBA', (r, g, b, al)).crop((CROP[0], CROP[1], CROP[0] + CROP[2], CROP[1] + CROP[3]))
    enc.stdin.write(np.asarray(img).tobytes())
    n += 1

proc.stdout.close(); proc.wait()
enc.stdin.close(); enc.wait()
print('frames', n)
