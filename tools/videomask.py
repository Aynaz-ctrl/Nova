import subprocess, io, sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

video = sys.argv[1]
out_mask = sys.argv[2]
W, H = 640, 360

def frame_at(t):
    data = subprocess.run(['ffmpeg','-v','error','-ss',t,'-i',video,'-vframes','1',
                           '-f','image2pipe','-vcodec','png','-'],capture_output=True).stdout
    return Image.open(io.BytesIO(data)).convert('RGB')

img = frame_at('2.5')
S = 320
small = img.resize((S, int(S*H/W)), Image.BILINEAR).filter(ImageFilter.GaussianBlur(1.0))
a = np.asarray(small).astype(np.float32)
h, w = a.shape[:2]

gx = np.zeros((h, w, 3)); gy = np.zeros((h, w, 3))
gx[:, 1:-1] = a[:, 2:] - a[:, :-2]
gy[1:-1, :] = a[2:, :] - a[:-2, :]
grad = np.sqrt((gx**2).sum(2) + (gy**2).sum(2))
thr = np.percentile(grad, 88)
print('grad thr', round(float(thr),1), 'small size', (w,h))

flat = grad < thr
# flood fill from borders over flat pixels
reach = np.zeros((h, w), bool); q = deque()
for x in range(w):
    for y in (0, h-1):
        if flat[y,x] and not reach[y,x]: reach[y,x]=True; q.append((y,x))
for y in range(h):
    for x in (0, w-1):
        if flat[y,x] and not reach[y,x]: reach[y,x]=True; q.append((y,x))
while q:
    y,x = q.popleft()
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
        ny,nx = y+dy, x+dx
        if 0<=ny<h and 0<=nx<w and flat[ny,nx] and not reach[ny,nx]:
            reach[ny,nx]=True; q.append((ny,nx))

# subject = not reached, then close holes and keep main blob
subject = ~reach
sub_img = Image.fromarray((subject*255).astype(np.uint8))
sub_img = sub_img.filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
mask = np.asarray(sub_img) > 127
full = Image.fromarray((mask*255).astype(np.uint8)).resize((W,H), Image.BILINEAR)
full.save(out_mask)
Image.open(out_mask).convert('L').point(lambda v: v).resize((320,180)).save('/tmp/mask-small.png')
print('subject share', round(float(mask.mean()),3))
