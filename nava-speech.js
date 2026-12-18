// آماده‌سازی متن برای خواندن با صدا: نوا باید کلمات را درست و روان بخواند.
// این ماژول هم در سرور (Node) و هم در مرورگر استفاده می‌شود.
// کارها: حذف نشانه‌های مارک‌داون و شکلک‌ها، تبدیل رقم‌های لاتین به فارسی،
// و برگردان واژه‌های لاتین (مثل نام دانش‌آموز یا ChatGPT) به حروف فارسی.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NavaSpeech = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // واژه‌های لاتین رایج در سایت که خواندن فارسی‌شان از روی حروف لاتین بهتر است.
  const LATIN_WORDS = {
    aynova: 'آی‌نوا',
    aynaz: 'آیناز',
    nava: 'نوا',
    nova: 'نوا',
    chatgpt: 'چت جی پی تی',
    gpt: 'جی پی تی',
    ai: 'ای آی',
    api: 'ای پی آی',
    google: 'گوگل',
    youtube: 'یوتیوب',
    powerpoint: 'پاورپوینت',
    windows: 'ویندوز',
    instagram: 'اینستاگرام',
    telegram: 'تلگرام',
    whatsapp: 'واتساپ',
    laptop: 'لپ‌تاپ',
    prompt: 'پرامپت',
    robot: 'ربات',
    hello: 'هلو',
    bye: 'بای',
    ok: 'اوکی',
    yes: 'یس',
    no: 'نو',
    python: 'پایتون',
    javascript: 'جاوا اسکریپت',
    html: 'اچ تی ام ال',
    css: 'سی اس اس',
    pdf: 'پی دی اف',
    word: 'ورد'
  };

  const LETTER_NAMES = {
    a: 'ای', b: 'بی', c: 'سی', d: 'دی', e: 'ای', f: 'اف', g: 'جی', h: 'اچ',
    i: 'آی', j: 'جی', k: 'کی', l: 'ال', m: 'ام', n: 'ان', o: 'او', p: 'پی',
    q: 'کیو', r: 'آر', s: 'اس', t: 'تی', u: 'یو', v: 'وی', w: 'دبلیو', x: 'اکس',
    y: 'وای', z: 'زد'
  };

  // حروف صدادار فارسی با اعراب، تا موتور گفتار کلمه را درست بخواند.
  const VOWELS = { a: 'َ', e: 'ِ', o: 'ُ', i: 'ی', u: 'و' };
  const INITIAL_VOWELS = { a: 'آ', e: 'اِ', o: 'او', i: 'ای', u: 'او' };
  const CONSONANTS = {
    b: 'ب', p: 'پ', t: 'ت', j: 'ج', d: 'د', r: 'ر', z: 'ز', s: 'س', f: 'ف',
    g: 'گ', k: 'ک', l: 'ل', m: 'م', n: 'ن', h: 'ه', v: 'و', w: 'و', y: 'ی',
    q: 'ق', x: 'کس'
  };
  const DIGRAPHS = [
    ['sh', 'ش'], ['ch', 'چ'], ['kh', 'خ'], ['gh', 'ق'], ['ph', 'ف'],
    ['th', 'ت'], ['ck', 'ک'], ['wh', 'و'], ['oo', 'و'], ['ee', 'ی'],
    ['ea', 'ی'], ['ou', 'و'], ['ow', 'و'], ['ay', 'ی'], ['ai', 'ی'],
    ['ey', 'ی'], ['ei', 'ی'], ['au', 'و'], ['qu', 'کو']
  ];

  function transliterateLatin(word) {
    const lower = word.toLowerCase();
    let out = '';
    let i = 0;
    while (i < lower.length) {
      const rest = lower.slice(i);
      let matched = false;
      for (const [pair, fa] of DIGRAPHS) {
        if (rest.startsWith(pair)) {
          // «ay» و «ai» در آغاز کلمه مثل «آی» خوانده می‌شوند (Aynaz → آیناز)
          if (i === 0 && (pair === 'ay' || pair === 'ai')) out += 'آی';
          else out += fa;
          i += pair.length;
          matched = true;
          break;
        }
      }
      if (matched) continue;
      const ch = lower[i];
      i += 1;
      if (ch === 'a' && i === lower.length) { out += 'ا'; continue; }
      if (ch === 'e' && i === lower.length && lower.length > 2) { out += 'ه'; continue; }
      if (i === 1 && VOWELS[ch]) { out += INITIAL_VOWELS[ch]; continue; }
      if (VOWELS[ch]) { out += VOWELS[ch]; continue; }
      if (ch === 'c') { out += /[eiy]/.test(lower[i] || '') ? 'س' : 'ک'; continue; }
      if (CONSONANTS[ch]) { out += CONSONANTS[ch]; continue; }
      if (/[0-9]/.test(ch)) { out += toPersianDigits(ch); continue; }
      out += ch;
    }
    return out;
  }

  function toPersianDigits(value) {
    return String(value).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  }

  function latinTokenToPersian(token) {
    const lower = token.toLowerCase();
    if (LATIN_WORDS[lower]) return LATIN_WORDS[lower];
    // سرواژه‌ها و کلمه‌های خیلی کوتاه حرف‌به‌حرف خوانده شوند: AI → ای آی
    if (/^[A-Z]{2,5}$/.test(token) || lower.length <= 2) {
      return token.toLowerCase().split('').map((ch) => LETTER_NAMES[ch] || ch).join(' ');
    }
    // نام‌های لاتین با حرف بزرگ شروع می‌شوند یا شکل معمول واژه‌اند
    return transliterateLatin(token);
  }

  function speechText(text) {
    let value = String(text || '');
    if (!value.trim()) return '';

    // یک‌شکل‌سازی حروف عربی/فارسی
    value = value.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ۀ/g, 'هٔ').replace(/\u200c+/g, '\u200c');

    // لینک‌ها و نشانی‌ها خوانده نشوند.
    value = value.replace(/https?:\/\/\S+/gi, ' لینک ');

    // شکلک‌ها و نشانه‌های تزئینی
    value = value.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ');

    // مارک‌داون ساده
    value = value
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*[-*•]\s+/gm, '')
      .replace(/^\s*\d+[.)]\s+/gm, '');
    value = value.replace(/[*_`#>|]/g, ' ');

    // رقم‌های لاتین → فارسی (موتور فارسی رقم فارسی را درست می‌خواند)
    value = toPersianDigits(value);

    // واژه‌های لاتین → حروف فارسی
    value = value.replace(/[A-Za-z][A-Za-z0-9']*/g, (token) => latinTokenToPersian(token));

    // خط تیره و فاصله‌های اضافه
    value = value.replace(/\s*[\r\n]+\s*/g, (match, offset, whole) => (/[،.!?؟؛:…]\s*$/.test(whole.slice(0, offset)) ? ' ' : '، '));
    value = value.replace(/[ \t]+/g, ' ').replace(/\s+([،.!?؟؛:])/g, '$1').trim();
    // چند نشانهٔ پشت‌سرهم
    value = value.replace(/([،؛])(\s*[،؛])+/g, '$1').replace(/،\s*([.!?؟])/g, '$1');
    return value;
  }

  return { text: speechText, transliterateLatin, toPersianDigits };
});
