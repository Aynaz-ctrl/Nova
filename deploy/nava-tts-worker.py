#!/usr/bin/env python3
"""صدای نوا: کارگر محلیِ تبدیل متن فارسی به گفتار با موتور عصبی Piper.

این برنامه یک‌بار مدل را در حافظه بارگذاری می‌کند و سپس هر خط JSON ورودی
(‏{"id": 1, "text": "..."}‎) را به یک خط JSON خروجی
(‏{"id": 1, "sampleRate": 22050, "pcm": "<base64>"}‎) تبدیل می‌کند.
PCM خروجی ۱۶ بیتی، تک‌کاناله و بدون هدر WAV است؛ سرور Node هدر WAV را می‌سازد.

اجرا:  python nava-tts-worker.py <model.onnx> [lengthScale]
"""
import base64
import json
import sys

import numpy as np
from piper_tts import PiperVoice, SynthesisConfig


def main() -> int:
    if len(sys.argv) < 2:
        sys.stderr.write("usage: nava-tts-worker.py <model.onnx> [lengthScale]\n")
        return 2
    model_path = sys.argv[1]
    # کمی آهسته‌تر می‌سازیم تا وقتی مرورگر با نرخ پخش بالاتر (صدای بچگانه‌تر) پخشش کند،
    # سرعت گفتار طبیعی بماند.
    length_scale = float(sys.argv[2]) if len(sys.argv) > 2 else 1.27
    voice = PiperVoice.load(model_path)
    config = SynthesisConfig(length_scale=length_scale, normalize_audio=True)
    sample_rate = int(voice.config.sample_rate)

    # پیام آمادگی برای سرور تا بداند مدل بارگذاری شده است.
    sys.stdout.write(json.dumps({"ready": True, "sampleRate": sample_rate}) + "\n")
    sys.stdout.flush()

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        request_id = None
        try:
            request = json.loads(line)
            request_id = request.get("id")
            text = str(request.get("text") or "").strip()
            if not text:
                raise ValueError("empty-text")
            parts = []
            for chunk in voice.synthesize(text, syn_config=config):
                pcm = chunk.audio_int16_bytes
                if pcm:
                    parts.append(pcm)
                    # مکث کوتاه بین جمله‌ها
                    parts.append(b"\x00\x00" * int(sample_rate * 0.18))
            payload = {
                "id": request_id,
                "sampleRate": sample_rate,
                "pcm": base64.b64encode(b"".join(parts)).decode("ascii"),
            }
        except Exception as error:  # noqa: BLE001 - خطا باید به سرور برگردد
            payload = {"id": request_id, "error": str(error)[:200]}
        sys.stdout.write(json.dumps(payload) + "\n")
        sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
