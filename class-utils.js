(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AynClassUtils = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const TEHRAN_TIME_ZONE = 'Asia/Tehran';
  // از سال ۲۰۲۲ ساعت تابستانی در ایران اجرا نمی‌شود؛ ساعت تهران همیشه +۰۳:۳۰ است.
  const TEHRAN_OFFSET_MINUTES = 210;
  const STATUS_LABELS = {
    scheduled: 'به‌زودی',
    live: 'در حال اجرا',
    ended: 'برگزار شده'
  };
  const DAY_LABELS = {
    today: 'امروز',
    yesterday: 'دیروز'
  };
  const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function toPersianDigits(value) {
    return String(value ?? '').replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
  }

  function toLatinDigits(value) {
    return String(value ?? '')
      .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  }

  function toDate(value) {
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function tehranParts(value) {
    const date = toDate(value);
    if (!date) return null;
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: TEHRAN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(date);
    const values = {};
    parts.forEach((part) => {
      if (part.type !== 'literal') values[part.type] = Number(part.value);
    });
    return {
      year: values.year,
      month: values.month,
      day: values.day,
      hour: values.hour === 24 ? 0 : values.hour,
      minute: values.minute,
      key: `${values.year}-${pad(values.month)}-${pad(values.day)}`
    };
  }

  function dateKey(value) {
    const parts = tehranParts(value);
    return parts ? parts.key : '';
  }

  function shiftDateKey(key, days) {
    const [year, month, day] = String(key).split('-').map(Number);
    if (!year || !month || !day) return '';
    const shifted = new Date(Date.UTC(year, month - 1, day + days));
    return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
  }

  // برچسب «امروز» یا «دیروز» بر اساس تقویم تهران؛ برای بقیهٔ روزها رشتهٔ خالی.
  function relativeDay(value, now = new Date()) {
    const targetKey = dateKey(value);
    const todayKey = dateKey(now);
    if (!targetKey || !todayKey) return '';
    if (targetKey === todayKey) return 'today';
    if (targetKey === shiftDateKey(todayKey, -1)) return 'yesterday';
    return '';
  }

  function relativeDayLabel(value, now = new Date()) {
    return DAY_LABELS[relativeDay(value, now)] || '';
  }

  function effectiveStatus(item, now = new Date()) {
    if (!item) return 'scheduled';
    if (item.status === 'live') return 'live';
    if (item.status === 'ended') return 'ended';
    const startsAt = toDate(item.startsAt);
    const current = toDate(now);
    if (startsAt && current && startsAt.getTime() <= current.getTime()) return 'ended';
    return 'scheduled';
  }

  function statusLabel(status) {
    return STATUS_LABELS[status] || STATUS_LABELS.scheduled;
  }

  function formatClassDate(value) {
    const date = toDate(value);
    if (!date) return '';
    const parts = tehranParts(date);
    const jalali = gregorianToJalali(parts.year, parts.month, parts.day);
    const weekday = new Intl.DateTimeFormat('fa-IR', { timeZone: TEHRAN_TIME_ZONE, weekday: 'long' }).format(date);
    const day = `${weekday} ${toPersianDigits(jalali.jd)} ${JALALI_MONTHS[jalali.jm - 1]} ${toPersianDigits(jalali.jy)}`;
    const time = `${toPersianDigits(pad(parts.hour))}:${toPersianDigits(pad(parts.minute))}`;
    return `${day} · ساعت ${time}`;
  }

  function formatClassTime(value) {
    const parts = tehranParts(value);
    return parts ? `${pad(parts.hour)}:${pad(parts.minute)}` : '';
  }

  function isDirectVideoUrl(value) {
    const url = String(value || '').trim();
    if (!url) return false;
    let pathname = url;
    try {
      pathname = new URL(url, 'https://aynova.local').pathname;
    } catch {
      return false;
    }
    return /\.(mp4|webm|ogg|ogv|m4v|mov)$/i.test(pathname);
  }

  // ---------- تبدیل تاریخ شمسی و میلادی ----------
  function div(first, second) {
    return Math.trunc(first / second);
  }

  function gregorianToJalali(gy, gm, gd) {
    const gDaysInMonth = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let jy = gy <= 1600 ? 0 : 979;
    gy -= gy <= 1600 ? 621 : 1600;
    const gy2 = gm > 2 ? gy + 1 : gy;
    let days = 365 * gy + div(gy2 + 3, 4) - div(gy2 + 99, 100) + div(gy2 + 399, 400) - 80 + gd + gDaysInMonth[gm - 1];
    jy += 33 * div(days, 12053);
    days %= 12053;
    jy += 4 * div(days, 1461);
    days %= 1461;
    if (days > 365) {
      jy += div(days - 1, 365);
      days = (days - 1) % 365;
    }
    const jm = days < 186 ? 1 + div(days, 31) : 7 + div(days - 186, 30);
    const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
    return { jy, jm, jd };
  }

  function jalaliToGregorian(jy, jm, jd) {
    jy += 1595;
    let days = -355668 + 365 * jy + div(jy, 33) * 8 + div((jy % 33) + 3, 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
    let gy = 400 * div(days, 146097);
    days %= 146097;
    if (days > 36524) {
      days -= 1;
      gy += 100 * div(days, 36524);
      days %= 36524;
      if (days >= 365) days += 1;
    }
    gy += 4 * div(days, 1461);
    days %= 1461;
    if (days > 365) {
      gy += div(days - 1, 365);
      days = (days - 1) % 365;
    }
    let gd = days + 1;
    const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
    const monthLengths = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let gm = 1;
    while (gm <= 12 && gd > monthLengths[gm]) {
      gd -= monthLengths[gm];
      gm += 1;
    }
    return { gy, gm, gd };
  }

  function isValidJalali(jy, jm, jd) {
    if (!Number.isInteger(jy) || !Number.isInteger(jm) || !Number.isInteger(jd)) return false;
    if (jy < 1300 || jy > 1500 || jm < 1 || jm > 12 || jd < 1) return false;
    if (jd > (jm <= 6 ? 31 : 30)) return false;
    const gregorian = jalaliToGregorian(jy, jm, jd);
    const roundTrip = gregorianToJalali(gregorian.gy, gregorian.gm, gregorian.gd);
    return roundTrip.jy === jy && roundTrip.jm === jm && roundTrip.jd === jd;
  }

  function parseJalaliDate(value) {
    const text = toLatinDigits(value).trim().replace(/[.\-\s]+/g, '/');
    const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(text);
    if (!match) return null;
    const jy = Number(match[1]);
    const jm = Number(match[2]);
    const jd = Number(match[3]);
    return isValidJalali(jy, jm, jd) ? { jy, jm, jd } : null;
  }

  // ورودی تاریخ شمسی + ساعت تهران را به ISO استاندارد (UTC) تبدیل می‌کند.
  function tehranDateTimeToIso(jy, jm, jd, time) {
    if (!isValidJalali(jy, jm, jd)) return null;
    const match = /^(\d{1,2}):(\d{1,2})$/.exec(toLatinDigits(time).trim());
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) return null;
    const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
    const utcMillis = Date.UTC(gy, gm - 1, gd, hour, minute) - TEHRAN_OFFSET_MINUTES * 60 * 1000;
    const date = new Date(utcMillis);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  function formatJalaliInput(value) {
    const parts = tehranParts(value);
    if (!parts) return '';
    const jalali = gregorianToJalali(parts.year, parts.month, parts.day);
    return `${jalali.jy}/${pad(jalali.jm)}/${pad(jalali.jd)}`;
  }

  return {
    TEHRAN_TIME_ZONE,
    DAY_LABELS,
    STATUS_LABELS,
    dateKey,
    effectiveStatus,
    formatClassDate,
    formatClassTime,
    formatJalaliInput,
    gregorianToJalali,
    isDirectVideoUrl,
    isValidJalali,
    jalaliToGregorian,
    parseJalaliDate,
    relativeDay,
    relativeDayLabel,
    statusLabel,
    tehranDateTimeToIso,
    tehranParts,
    toLatinDigits,
    toPersianDigits
  };
});
