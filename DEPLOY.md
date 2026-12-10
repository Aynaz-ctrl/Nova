# استقرار آی‌نوا

## آدرس‌ها

| بخش | آدرس |
| --- | --- |
| سایت اصلی (گیت‌هاب پیجز) | https://aynaz-ctrl.github.io/Nova/ |
| سایت و API روی سرور | https://89.42.199.90.sslip.io |
| بررسی سلامت | https://89.42.199.90.sslip.io/health |

فرانت روی گیت‌هاب پیجز خودکار به API سرور وصل می‌شود (نگاه کنید به `api.js`).
اگر صفحه از خود سرور یا از `localhost` باز شود، درخواست‌ها همان‌جا (same-origin) می‌روند.

## سرور

- Ubuntu 24.04، Node.js 20، nginx، certbot
- کد: `/opt/nova` (کلون از `origin/main`)
- دیتابیس: `/var/lib/nova/database.json` (بیرون از پوشهٔ کد، پس با هر استقرار پاک نمی‌شود)
- سرویس: `nova.service` (کاربر `www-data`، پورت داخلی `3000`)
- nginx روی ۸۰ و ۴۴۳، همهٔ ترافیک HTTP به HTTPS هدایت می‌شود
- گواهی Let's Encrypt با `certbot.timer` خودکار تمدید می‌شود

## به‌روزرسانی کد روی سرور

```sh
ssh root@89.42.199.90
nova-deploy        # git fetch/reset به origin/main + ری‌استارت سرویس
```

## دستورهای پرکاربرد

```sh
systemctl status nova nginx
journalctl -u nova -n 50 --no-pager
cat /var/lib/nova/database.json
```

## تنظیم‌های سرویس

در `/etc/systemd/system/nova.service`:

- `PORT=3000`
- `DATA_DIR=/var/lib/nova`
- `ALLOWED_ORIGINS=https://aynaz-ctrl.github.io,https://89.42.199.90.sslip.io,http://89.42.199.90,http://localhost:3000`
- برای پاسخ‌های واقعی هوش مصنوعی، `OPENAI_API_KEY` (و در صورت نیاز `OPENAI_MODEL`) را هم اضافه کنید؛ بدون آن `ai-client.js` جواب‌های آمادهٔ فارسی می‌دهد.

## نکتهٔ امنیتی

`GET /api/admin/overview` هنوز احراز هویت ندارد. اگر سایت عمومی شد، قبل از آن باید رمز یا توکن بگیرد.
