/* مدیریت خطای مشترک آی‌نوا
   سه کار انجام می‌دهد:
   ۱) خواندن/نوشتن امن localStorage (اگر داده خراب بود، صفحه نمی‌شکند)
   ۲) گرفتن خطاهای پیش‌بینی‌نشده و نشان‌دادن پیام فارسی به‌جای صفحهٔ بی‌حرکت
   ۳) تبدیل خطای شبکه به جملهٔ فارسی که بچه‌ها بفهمند
*/
(function () {
  const TOAST_ID = 'ayn-error-toast';

  function injectStyles() {
    if (document.getElementById(`${TOAST_ID}-style`)) return;
    const style = document.createElement('style');
    style.id = `${TOAST_ID}-style`;
    style.textContent = `
      #${TOAST_ID} {
        position: fixed;
        inset-inline: 0;
        bottom: calc(16px + env(safe-area-inset-bottom));
        margin-inline: auto;
        width: min(92vw, 420px);
        z-index: 9999;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 14px;
        border-radius: 14px;
        border: 1px solid #a9ddef;
        background: #f0fbff;
        color: #14586f;
        font-family: Vazirmatn, system-ui, sans-serif;
        font-size: 13px;
        line-height: 1.8;
        box-shadow: 0 18px 40px -22px rgb(20 80 110 / 45%);
        transform: translateY(140%);
        opacity: 0;
        transition: transform .28s ease, opacity .28s ease;
        pointer-events: none;
      }
      #${TOAST_ID}.is-visible { transform: translateY(0); opacity: 1; pointer-events: auto; }
      #${TOAST_ID} button {
        flex: 0 0 auto;
        margin-inline-start: auto;
        border: 0;
        border-radius: 9px;
        padding: 5px 10px;
        background: #17506b;
        color: #fff;
        font: inherit;
        font-size: 12px;
        cursor: pointer;
      }
      @media (prefers-reduced-motion: reduce) {
        #${TOAST_ID} { transition: none; }
      }
    `;
    document.head.append(style);
  }

  let toast = null;
  let hideTimer = 0;
  let lastShown = 0;

  function showToast(message) {
    if (!document.body) return;
    const now = Date.now();
    if (now - lastShown < 4000) return; // پیام‌های تکراری پشت‌سرهم نمایش داده نمی‌شوند
    lastShown = now;

    injectStyles();
    if (!toast) {
      toast = document.createElement('div');
      toast.id = TOAST_ID;
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      const text = document.createElement('span');
      text.className = 'ayn-error-text';
      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = 'بستن';
      close.addEventListener('click', hideToast);
      toast.append(text, close);
      document.body.append(toast);
    }
    toast.querySelector('.ayn-error-text').textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideToast, 7000);
  }

  function hideToast() {
    clearTimeout(hideTimer);
    if (toast) toast.classList.remove('is-visible');
  }

  // پیام فارسی برای خطاهای رایج
  function friendlyMessage(error) {
    const name = error && error.name;
    const text = String((error && error.message) || '');
    if (name === 'AbortError') return '';
    if (/Failed to fetch|NetworkError|Load failed|network/i.test(text)) {
      return 'ارتباط با اینترنت برقرار نشد. اتصالت را بررسی کن و دوباره تلاش کن.';
    }
    if (/JSON|Unexpected token/i.test(text)) {
      return 'اطلاعات ذخیره‌شده خوانده نشد. صفحه را یک‌بار تازه کن.';
    }
    return 'یک مشکل غیرمنتظره پیش آمد. صفحه را یک‌بار تازه کن.';
  }

  // ---------- ۱) حافظهٔ امن ----------
  const store = {
    get(key, fallback = {}) {
      let raw = null;
      try {
        raw = localStorage.getItem(key);
      } catch {
        return fallback;
      }
      if (raw === null || raw === '') return fallback;
      try {
        return JSON.parse(raw);
      } catch {
        // دادهٔ خراب را پاک می‌کنیم تا دفعهٔ بعد دوباره نشکند.
        try {
          localStorage.removeItem(key);
        } catch {}
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    text(key, fallback = '') {
      try {
        return localStorage.getItem(key) ?? fallback;
      } catch {
        return fallback;
      }
    },
    flag(key) {
      return store.text(key) === 'true';
    }
  };

  // ---------- ۲) خطاهای پیش‌بینی‌نشده ----------
  let reported = false;
  function report(error, context) {
    if (reported) return;
    const message = friendlyMessage(error);
    if (!message) return;
    reported = true;
    try {
      console.error(`[AyNova] ${context || 'خطا'}`, error);
    } catch {}
    showToast(message);
  }

  window.addEventListener('error', (event) => {
    if (event.target && event.target !== window) return; // خطای بارگذاری تصویر/اسکریپت را نادیده بگیر
    report(event.error || event, 'unhandled error');
  });

  window.addEventListener('unhandledrejection', (event) => {
    report(event.reason, 'unhandled rejection');
  });

  // ---------- ۳) درخواست شبکه با پیام خطای روشن ----------
  async function requestJson(url, options) {
    let response;
    try {
      response = await fetch(url, options);
    } catch (error) {
      throw new Error(friendlyMessage(error));
    }
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok) {
      const serverMessage = data && typeof data.error === 'string' ? data.error : '';
      throw new Error(serverMessage || 'درخواست انجام نشد. دوباره تلاش کن.');
    }
    return data;
  }

  window.aynStore = store;
  window.aynRequest = requestJson;
  window.aynShowError = (message) => showToast(String(message || ''));
  window.aynFriendlyError = friendlyMessage;
})();
