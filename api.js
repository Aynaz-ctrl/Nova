// آدرس بک‌اند آی‌نوا در یک نقطه تنظیم می‌شود.
// اگر سایت و API روی یک دامنه باشند، همین مقدار خالی درست است.
// برای اتصال به سرور جدا، آدرس کامل را اینجا بگذارید، مثلاً:
// window.AYNOVA_API_BASE = 'https://api.example.com';
//
// راه سریع‌تر بدون تغییر کد: در کنسول مرورگر اجرا کنید
// localStorage.setItem('aynovaApiBase', 'https://api.example.com')
window.AYNOVA_API_BASE = window.AYNOVA_API_BASE || '';

(function () {
  let stored = '';
  try {
    stored = localStorage.getItem('aynovaApiBase') || '';
  } catch {
    stored = '';
  }

  const base = (stored || window.AYNOVA_API_BASE || '').trim().replace(/\/+$/, '');
  window.AYNOVA_API_BASE = base;

  window.aynApi = function aynApi(path) {
    const clean = String(path || '').replace(/^\/+/, '');
    return base ? `${base}/${clean}` : `/${clean}`;
  };
})();
