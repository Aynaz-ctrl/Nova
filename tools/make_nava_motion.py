#!/usr/bin/env python3
"""ساخت ویدیوهای WebM شفاف و متحرک نوا از روی تصاویر شفاف موجود.

خروجی‌ها در assets/ ذخیره می‌شوند و در nava-companion.js و صفحهٔ اول استفاده می‌شوند.
"""
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
FPS = 24
SECONDS = 4


def ease_frames(count=FPS * SECONDS):
    for i in range(count):
        yield i / count


def encode_webm(frames, width, height, out_path, crf=30):
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{width}x{height}", "-r", str(FPS), "-i", "-",
        "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", str(crf),
        "-auto-alt-ref", "0", "-cpu-used", "2", "-deadline", "good", "-row-mt", "1",
        "-an", str(out_path),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for frame in frames:
        proc.stdin.write(frame.tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        raise SystemExit(f"ffmpeg failed for {out_path}")


def canvas_float(im, width, height, angle_deg=0.0, dx=0.0, dy=0.0, pivot=None):
    """تصویر RGBA را دور نقطهٔ pivot می‌چرخاند و جابه‌جا می‌کند و روی بوم شفاف می‌نشاند."""
    if pivot is None:
        pivot = (im.width / 2, im.height)
    if angle_deg:
        im = im.rotate(angle_deg, resample=Image.BICUBIC, center=pivot)
    out = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    out.alpha_composite(im, (int(round(dx)), int(round(dy))))
    return out


def animate_rigid(src, out_name, width, height, offset, pivot, bob, tilt, sway=0.0, scale=1.0, crf=30):
    """حرکت طبیعی کل بدن: نفس‌کشیدن/بالا-پایین رفتن و خم شدن نرم."""
    im = Image.open(ASSETS / src).convert("RGBA")
    if scale != 1.0:
        im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    base = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    base.alpha_composite(im, offset)
    pivot_out = (offset[0] + pivot[0] * scale, offset[1] + pivot[1] * scale)

    def frames():
        for t in ease_frames():
            a = 2 * math.pi * t
            angle = tilt * math.sin(a) + tilt * 0.35 * math.sin(2 * a + 0.6)
            dy = bob * (math.sin(a - math.pi / 2) + 0.25 * math.sin(2 * a))
            dx = sway * math.sin(a + 0.4)
            out = canvas_float(base, width, height, angle, dx, dy, pivot=pivot_out)
            yield out

    encode_webm(frames(), width, height, ASSETS / out_name, crf=crf)
    print("built", out_name, width, height)


def build_painting():
    src = Image.open(ASSETS / "nava-painting.png").convert("RGBA")
    W, H = src.size
    arr = np.array(src)

    # ناحیهٔ دست، ساعد و قلم‌مو (مختصات در تصویر اصلی ۹۶۵×۹۸۹)
    arm_poly = [(463, 352), (700, 386), (700, 452), (565, 466), (498, 468), (452, 476), (438, 428), (444, 378)]
    mask_img = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask_img).polygon(arm_poly, fill=255)
    mask_img = mask_img.filter(ImageFilter.GaussianBlur(1.2))
    arm_mask = np.array(mask_img).astype(np.float32) / 255.0
    opaque = (arr[:, :, 3] > 8).astype(np.float32)
    arm_alpha = (arm_mask * opaque * 255).astype(np.uint8)

    # نقطهٔ لولا (مچ دست) از برش بازو بیرون می‌ماند تا هنگام چرخش سوراخ ایجاد نشود.
    PIVOT = (468, 430)
    yy, xx = np.mgrid[0:H, 0:W]
    keep_circle = ((xx - PIVOT[0]) ** 2 + (yy - PIVOT[1]) ** 2) < 27 ** 2

    arm_rgba = arr.copy()
    arm_rgba[:, :, 3] = np.where(keep_circle, 0, arm_alpha)
    arm_layer = Image.fromarray(arm_rgba, "RGBA")
    # فقط کادر بازو را برای چرخش سریع نگه می‌داریم؛ مرکز چرخش نسبت به این کادر محاسبه می‌شود.
    ax0, ay0, ax1, ay1 = 420, 330, 710, 490
    arm_crop = arm_layer.crop((ax0, ay0, ax1, ay1))
    arm_crop = arm_crop.resize((arm_crop.width * 2, arm_crop.height * 2), Image.LANCZOS)
    pivot_local = ((PIVOT[0] - ax0) * 2, (PIVOT[1] - ay0) * 2)

    # لایهٔ پایهٔ ربات بدون بازو (تا سمت چپ صفحه)
    base_rgba = arr.copy()
    base_rgba[:, :, 3] = np.where(keep_circle, base_rgba[:, :, 3], (base_rgba[:, :, 3] * (1 - arm_mask)).astype(np.uint8))
    robot_only = base_rgba.copy()
    robot_only[:, 460:, 3] = 0  # سه‌پایه و بوم جدا می‌شوند
    robot_base = Image.fromarray(robot_only, "RGBA")

    # لایهٔ سه‌پایه/بوم: ناحیهٔ قلم‌مو با انتشار رنگ از اطراف پر می‌شود
    easel_rgba = arr.copy()
    easel_rgba[:, :460, 3] = 0
    erase = (arm_alpha > 0) & (~keep_circle) & (xx >= 460)
    erf = erase & (xx >= (678 - (yy - 200) * 0.34))  # فقط داخل بوم پر می‌شود؛ بیرون بوم شفاف می‌ماند
    fill = easel_rgba[:, :, :3].astype(np.float32)
    known = (~erf).astype(np.float32) * (easel_rgba[:, :, 3].astype(np.float32) / 255.0)
    er = erf.copy()
    for _ in range(70):
        if not er.any():
            break
        wsum = np.zeros((H, W), np.float32)
        csum = np.zeros((H, W, 3), np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            k = np.roll(known, (dy, dx), axis=(0, 1))
            c = np.roll(fill * known[:, :, None], (dy, dx), axis=(0, 1))
            wsum += k
            csum += c
        ready = er & (wsum > 0)
        if not ready.any():
            break
        fill[ready] = csum[ready] / wsum[ready][:, None]
        known[ready] = 1
        er[ready] = False
    easel_rgba[:, :, :3] = np.clip(fill, 0, 255).astype(np.uint8)
    easel_rgba[:, :, 3] = np.where(erf, np.where(known > 0, 255, 0), np.where(erase, 0, easel_rgba[:, :, 3])).astype(np.uint8)
    easel_rgba[:, :, :3] = np.where((erase & (~erf))[:, :, None], 0, easel_rgba[:, :, :3])
    easel = Image.fromarray(easel_rgba, "RGBA")

    # بوم بزرگ‌تر از تصویر اصلی تا چرخش/جابه‌جایی ربات از کادر بیرون نزند
    PAD = 40
    CW, CH = W + PAD * 2, H + PAD * 2
    easel_canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    easel_canvas.alpha_composite(easel, (PAD, PAD))

    feet = (PAD + 250, PAD + 985)

    def frames():
        for t in ease_frames():
            a = 2 * math.pi * t
            angle = 0.9 * math.sin(a) + 0.25 * math.sin(2 * a + 0.7)
            bob = 8.0 * (math.sin(a - math.pi / 2) + 0.25 * math.sin(2 * a))
            sway = 4.0 * math.sin(a + 0.5)
            swing = 5.4 * math.sin(a) + 1.6 * math.sin(2 * a + 0.4)  # درجه

            arm_rot = arm_crop.rotate(swing, resample=Image.BICUBIC, center=pivot_local)
            arm_back = arm_rot.resize((ax1 - ax0, ay1 - ay0), Image.LANCZOS)

            robot = robot_base.copy()
            robot.alpha_composite(arm_back, (ax0, ay0))
            robot_canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
            robot_canvas.alpha_composite(robot, (PAD, PAD))

            moved = canvas_float(robot_canvas, CW, CH, angle, sway, bob, pivot=feet)
            frame = easel_canvas.copy()
            frame.alpha_composite(moved)
            yield frame

    encode_webm(frames(), CW, CH, ASSETS / "nava-painting-motion.webm", crf=28)
    print("built nava-painting-motion.webm", CW, CH)


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    if what in ("all", "painting"):
        build_painting()
    if what in ("all", "standing"):
        # 752x2093 → نصف اندازه برای حجم کم و کیفیت کافی در نمایش ۴۶۰px
        scale = 0.5
        w, h = 376, 1046
        pad = 24
        animate_rigid(
            "nava-standing.png", "nava-standing-motion.webm",
            w + pad * 2, h + pad * 2, (pad, pad), (376, 1046),
            bob=20.0, tilt=1.5, sway=5.0, scale=scale, crf=30,
        )
    if what in ("all", "sitting"):
        animate_rigid(
            "nava-sitting-home.png", "nava-sitting-motion.webm",
            585, 867, (20, 16), (272, 827),
            bob=15.0, tilt=2.0, sway=4.0, crf=30,
        )


if __name__ == "__main__":
    main()
