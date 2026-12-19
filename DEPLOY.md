# استقرار آی‌نوا

## آدرس‌ها

| بخش | آدرس |
| --- | --- |
| دامنهٔ اختصاصی (اصلی) | https://www.novalearnai.ir |
| دامنهٔ ریشه | https://novalearnai.ir |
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

### هوش مصنوعی محلی روی همان سرور

مدل زبانی روی خود سرور نصب است و کلید بیرونی لازم ندارد:

- سرویس `ollama.service` روی `127.0.0.1:11434` گوش می‌دهد (فقط محلی، از بیرون بسته است).
- مدل نصب‌شده: `qwen2.5:1.5b` (حدود ۱ گیگ، مناسب یک هسته و ۲ گیگ رم).
- `/etc/nova/nova.env`:

```
OPENAI_API_URL=http://127.0.0.1:11434/v1/chat/completions
OPENAI_MODEL=qwen2.5:1.5b
OPENAI_API_KEY=local-ollama
OPENAI_MAX_TOKENS=160
OPENAI_TIMEOUT_MS=45000
OPENAI_TEMPERATURE=0.3
OPENAI_SYSTEM_PROMPT=...
```

- `OPENAI_MAX_TOKENS`، `OPENAI_TIMEOUT_MS`، `OPENAI_TEMPERATURE` و `OPENAI_SYSTEM_PROMPT` اختیاری‌اند.
- اگر بعداً کلید یک سرویس ابری گذاشته شد، فقط `OPENAI_API_URL` و `OPENAI_MODEL` و `OPENAI_API_KEY` را عوض کنید.
- عوض کردن مدل: `ollama pull <model>` بعد `OPENAI_MODEL` را در `nova.env` تغییر بدهید و `systemctl restart nova`.
- هشدار منابع: مدل بزرگ‌تر از ۱.۵ میلیارد پارامتر رم سرور را پر می‌کند و می‌تواند سرویس‌های دیگر را از کار بیندازد.

## نکتهٔ امنیتی

`GET /api/admin/overview` هنوز احراز هویت ندارد. اگر سایت عمومی شد، قبل از آن باید رمز یا توکن بگیرد.

## دامنهٔ اختصاصی `www.novalearnai.ir`

1. در پنل ثبت‌کنندهٔ دامنه (نیک / آروان / ایران‌سرور / ...) این رکوردهای DNS را بسازید:
   - `A` برای `@` (novalearnai.ir) → `89.42.199.90`
   - `A` برای `www` (www.novalearnai.ir) → `89.42.199.90`
   - (اختیاری، برای ایمیل) رکوردهای MX فعلی خودتان را دست نزنید.
2. بعد از انتشار DNS (چند دقیقه تا چند ساعت) روی سرور اجرا کنید:
   ```sh
   ssh root@89.42.199.90
   bash /opt/nova/deploy/setup-domain.sh
   ```
   این اسکریپت کانفیگ `deploy/nginx-novalearnai.conf` را نصب می‌کند، گواهی HTTPS برای `www.novalearnai.ir` و `novalearnai.ir` می‌گیرد، HTTP را به HTTPS هدایت می‌کند و `ALLOWED_ORIGINS` را به‌روز می‌کند.
3. بررسی:
   ```sh
   curl -I https://www.novalearnai.ir/
   curl -s https://www.novalearnai.ir/health
   ```
4. برای دیده‌شدن در گوگل، آدرس `https://www.novalearnai.ir/sitemap.xml` را در Google Search Console ثبت کنید. `robots.txt` و `sitemap.xml` در ریشهٔ پروژه آماده‌اند.

## وضعیت اتصال دامنه (روز بررسی)

- کد پشتیبانی دامنهٔ `www.novalearnai.ir` روی برنچ `main` منتشر شد (`api.js`، `server.js`، `robots.txt`، `sitemap.xml` و اسکریپت `deploy/setup-domain.sh`).
- سرویس فعلی روی `https://89.42.199.90.sslip.io` سالم است، ولی هنوز کد قدیمی (بدون `robots.txt`/`sitemap.xml`) را اجرا می‌کند و باید با `nova-deploy` روی سرور به‌روزرسانی شود.
- دامنهٔ `novalearnai.ir` ثبت شده و نیازی به تغییر خود دامنه نیست؛ فقط DNS آن باید جواب بدهد. طبق whois، دامنه به `directi1.irandns.com` (`50.23.136.229`) و `directi2.irandns.com` (`50.23.75.96`) واگذار شده و این دو نیم‌سرور در حال حاضر جواب نمی‌دهند (پرت ۵۳ تایم‌اوت). کوئری از ریزالورهای خارجی (Cloudflare) و داخلی (Shecan) هر دو `SERVFAIL` می‌دهد. تا وقتی این نیم‌سرورها بالا نیایند یا در پنل ثبت‌کننده به نیم‌سرورهای سالم تغییر نکنند، هیچ رکورد `A` یا `CNAME`ای اثر ندارد و دامنه در اینترنت و داخل ایران باز نمی‌شود. (اگر در پنل امکان تغییر نیم‌سرور نیست، باید از پشتیبانی ثبت‌کننده/سرویس‌دهندهٔ `irandns` پیگیری شود.)
- سرور روی هر دو هاست `novalearnai.ir` و `www.novalearnai.ir` پاسخ می‌دهد (تست با `--resolve` روی `89.42.199.90`)، ولی چون DNS به سرور نمی‌رسد گواهی HTTPS صادر نشده و `setup-domain.sh` هنوز اجرا نشده است.
- اتصال SSH پروژه به سرور `89.42.199.90` با کلید فعلی پذیرفته نمی‌شود و سرور ثبت‌شده در پنل (`92.114.51.250`) سرور آی‌نوا نیست؛ برای اجرای `setup-domain.sh` باید سرور درست در تب «سرورها» ثبت و کلید پروژه روی آن مجاز شود.
- به‌روزرسانی بعدی (۱۸ دسامبر): دسترسی SSH به `89.42.199.90` برقرار شد، کد سرور با `nova-deploy` روی آخرین `main` است، کانفیگ `deploy/nginx-novalearnai.conf` در nginx نصب شد (HTTP با هدر `Host: www.novalearnai.ir` و `novalearnai.ir` پاسخ ۲۰۰ می‌دهد) و `ALLOWED_ORIGINS` سرویس `nova.service` هر دو دامنه را دارد.
- نیم‌سرورهای دامنه عوض شده‌اند و الان `ns1.liara.zone` و `ns2.liara.zone` هستند؛ زون روی Liara وجود دارد ولی هنوز هیچ رکورد `A` یا `CNAME` برای `novalearnai.ir` و `www.novalearnai.ir` ندارد (`ENODATA`/`ENOTFOUND` از خود نیم‌سرورهای Liara). باید در پنل DNS لیارا این دو رکورد ساخته شود:
  - `A` برای `@` → `89.42.199.90`
  - `A` برای `www` → `89.42.199.90` (یا `CNAME` برای `www` → `novalearnai.ir`)
  بعد از انتشار رکوردها، `certbot --nginx -d www.novalearnai.ir -d novalearnai.ir --redirect --non-interactive --agree-tos --register-unsafely-without-email` روی سرور اجرا شود تا HTTPS و ریدایرکت کامل شود.
- بررسی ۱۹ دسامبر: نیم‌سرورها همچنان `ns1.liara.zone`/`ns2.liara.zone` هستند و زون روی Liara فعال است، ولی رکورد `A` برای `@` هنوز ساخته نشده (پاسخ NOERROR بدون ANSWER) و `www` هنوز `NXDOMAIN` است. یعنی DNS دامنه هنوز به سرور نمی‌رسد؛ باید در پنل DNS لیارا رکوردهای `A` برای `@` و `www` → `89.42.199.90` ساخته شوند. گواهی HTTPS هم هنوز صادر نشده (`/etc/letsencrypt/live` فقط `89.42.199.90.sslip.io` را دارد).
- بررسی دوبارهٔ ۱۹ دسامبر بعد از «فعال شدن» زون در لیارا: پرس‌وجوی مستقیم از هر دو نیم‌سرور (`185.208.182.251` و `45.93.171.227`) همان نتیجه را داد: `novalearnai.ir A` → NOERROR بدون پاسخ، `www.novalearnai.ir A` → NXDOMAIN، NS همان `ns1/ns2.liara.zone`. «فعال» بودن زون در پنل لیارا به معنی ساخته‌شدن رکورد نیست؛ تا وقتی دو رکورد `A` ساخته نشوند دامنه در اینترنت باز نمی‌شود. سمت سرور آماده است: کد با `nova-deploy` روی `main` است، `nova` و `nginx` فعال‌اند، هاست‌های `novalearnai.ir` و `www.novalearnai.ir` روی HTTP پاسخ ۲۰۰ می‌دهند (`/`، `/health`، `/robots.txt`، `/sitemap.xml`) و بعد از انتشار DNS فقط اجرای `setup-domain.sh` برای گرفتن گواهی لازم است.
- اتصال نهایی ۱۹ دسامبر: رکوردهای `A` برای `@` و `www` به `89.42.199.90` رسیدند (تأیید از نیم‌سرورهای لیارا و ریزالور `1.1.1.1`). روی سرور `nova-deploy` اجرا شد، `deploy/setup-domain.sh` گواهی Let's Encrypt برای `www.novalearnai.ir` و `novalearnai.ir` گرفت (اعتبار تا ۱۹ مارس ۲۰۲۷، تمدید خودکار فعال) و nginx کانفیگ `novalearnai.conf` را با HTTPS مستقر کرد. `ALLOWED_ORIGINS` هر دو دامنه را دارد. بررسی شد: `https://www.novalearnai.ir/` و `https://novalearnai.ir/` هر دو ۲۰۰، HTTP هر دو به HTTPS ریدایرکت ۳۰۱، `/health` → `{"status":"ok"}`، `/robots.txt` و `/sitemap.xml` موجود، `/api/leaderboard` و `/api/room/config` پاسخ ۲۰۰. دامنه آماده است.
