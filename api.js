// آدرس بک‌اند آی‌نوا در یک نقطه تنظیم می‌شود.
//
// سرور اصلی: https://89.42.199.90.sslip.io
// اگر صفحه از خود سرور یا از localhost باز شود، درخواست‌ها همان‌جا (same-origin) می‌روند.
// اگر صفحه از گیت‌هاب پیجز باز شود، خودکار به سرور اصلی وصل می‌شود.
//
// راه تغییر بدون دست‌زدن به کد: در کنسول مرورگر اجرا کنید
// localStorage.setItem('aynovaApiBase', 'https://example.com')
// و برای برگشت به حالت پیش‌فرض: localStorage.removeItem('aynovaApiBase')
window.AYNOVA_API_BASE = window.AYNOVA_API_BASE || '';

(function () {
  const SERVER_HOST = '89.42.199.90.sslip.io';
  const SERVER_BASE = 'https://' + SERVER_HOST;

  let host = '';
  try {
    host = window.location.hostname;
  } catch {
    host = '';
  }

  // روی همین سرور، لوکال‌هاست یا فایل محلی، آدرس نسبی درست است.
  const sameOrigin =
    host === SERVER_HOST ||
    host === 'www.novalearnai.ir' ||
    host === 'novalearnai.ir' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '';

  let stored = '';
  try {
    stored = localStorage.getItem('aynovaApiBase') || '';
  } catch {
    stored = '';
  }

  const base = (stored || window.AYNOVA_API_BASE || (sameOrigin ? '' : SERVER_BASE))
    .trim()
    .replace(/\/+$/, '');
  window.AYNOVA_API_BASE = base;

  window.aynApi = function aynApi(path) {
    const clean = String(path || '').replace(/^\/+/, '');
    return base ? `${base}/${clean}` : `/${clean}`;
  };
})();
