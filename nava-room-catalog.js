/* کاتالوگ آیتم‌های «اتاق نوا»
   همهٔ آیتم‌ها یک‌جا تعریف شده‌اند تا اضافه‌کردن آیتم تازه فقط یک سطر باشد.
   هر آیتم شناسهٔ یکتا (id) و یک شرط آزادشدن دارد:
     unlock: { type: 'free' }                 از اول باز است
     unlock: { type: 'points', value: 120 }   با رسیدن به ۱۲۰ امتیاز خودکار باز می‌شود
     unlock: { type: 'level', value: 3 }      با رسیدن به سطح ۳ باز می‌شود
     unlock: { type: 'season' }               با شروع فصل دوم خودکار باز می‌شود
     unlock: { type: 'buy', price: 60 }       باید با ۶۰ امتیاز خریده شود
   این فایل هم در مرورگر و هم در سرور (server.js) استفاده می‌شود.
*/
(function (root, factory) {
  const catalog = factory();
  if (typeof module === 'object' && module.exports) module.exports = catalog;
  else root.NavaRoomCatalog = catalog;
})(typeof window !== 'undefined' ? window : this, function () {
  const CATEGORIES = [
    { id: 'clothing', label: 'لباس‌ها', icon: 'shirt' },
    { id: 'accessory', label: 'اکسسوری‌ها', icon: 'headphones' },
    { id: 'color', label: 'رنگ‌های ربات', icon: 'palette' },
    { id: 'furniture', label: 'وسایل اتاق', icon: 'chair' },
    { id: 'decor', label: 'دکوراسیون', icon: 'frame' },
    { id: 'background', label: 'پس‌زمینه‌ها', icon: 'city' }
  ];

  // سطح‌ها از روی مجموع امتیازهای عمر حساب محاسبه می‌شوند.
  const LEVELS = [
    { level: 1, min: 0, title: 'تازه‌کار' },
    { level: 2, min: 50, title: 'کنجکاو' },
    { level: 3, min: 100, title: 'کاوشگر' },
    { level: 4, min: 150, title: 'سازنده' },
    { level: 5, min: 200, title: 'ستارهٔ نوا' }
  ];

  const ITEMS = [
    // ---------- لباس‌ها ----------
    { id: 'cloth-everyday', cat: 'clothing', name: 'لباس روزمره', hint: 'همان تی‌شرت آبی همیشگی', unlock: { type: 'free' }, look: { style: 'tee' } },
    { id: 'cloth-sport', cat: 'clothing', name: 'لباس ورزشی', hint: 'برای دویدن و پریدن', unlock: { type: 'free' }, look: { style: 'sport' } },
    { id: 'cloth-formal', cat: 'clothing', name: 'لباس رسمی', hint: 'کت و کراوات', unlock: { type: 'season' }, look: { style: 'formal' } },
    { id: 'cloth-fantasy', cat: 'clothing', name: 'لباس فانتزی', hint: 'شنل قهرمان‌ها', unlock: { type: 'level', value: 4 }, look: { style: 'fantasy' } },
    { id: 'cloth-festive', cat: 'clothing', name: 'لباس جشن', hint: 'برای روزهای خاص', unlock: { type: 'points', value: 160 }, look: { style: 'festive' } },
    { id: 'cloth-space', cat: 'clothing', name: 'لباس فضایی', hint: 'برای سفر به ستاره‌ها', unlock: { type: 'points', value: 200 }, look: { style: 'space' } },

    // ---------- اکسسوری‌ها ----------
    { id: 'acc-cap', cat: 'accessory', name: 'کلاه کپ', hint: 'کلاه سادهٔ روزمره', unlock: { type: 'free' }, look: { style: 'cap', slot: 'hat' } },
    { id: 'acc-scarf', cat: 'accessory', name: 'شال گردن', hint: 'گرم و رنگارنگ', unlock: { type: 'season' }, look: { style: 'scarf', slot: 'neck' } },
    { id: 'acc-headband', cat: 'accessory', name: 'هدبند ورزشی', hint: 'برای تمرین‌های سخت', unlock: { type: 'points', value: 80 }, look: { style: 'headband', slot: 'hat' } },
    { id: 'acc-headphones', cat: 'accessory', name: 'هدفون', hint: 'با موسیقی حرکت کن', unlock: { type: 'buy', price: 45 }, look: { style: 'headphones', slot: 'ears' } },
    { id: 'acc-glasses', cat: 'accessory', name: 'عینک خاص', hint: 'عینک آفتابی آینده‌نگر', unlock: { type: 'level', value: 4 }, look: { style: 'glasses', slot: 'eyes' } },
    { id: 'acc-crown', cat: 'accessory', name: 'تاج', hint: 'برای ستارهٔ نوا', unlock: { type: 'level', value: 5 }, look: { style: 'crown', slot: 'hat' } },

    // ---------- رنگ‌های ربات ----------
    { id: 'color-classic', cat: 'color', name: 'سفید نوا', hint: 'ظاهر اصلی و همیشگی', unlock: { type: 'free' }, look: { slot: 'body', body: '#f7fbff', body2: '#dbe9f4', accent: '#2c6f8c', glow: '#7fd6ff' } },
    { id: 'color-sky', cat: 'color', name: 'آبی آسمان', hint: 'رنگ دوم برند', unlock: { type: 'free' }, look: { slot: 'body', body: '#bfe9f7', body2: '#8fd6ee', accent: '#1f6f8f', glow: '#e8fbff' } },
    { id: 'color-mint', cat: 'color', name: 'نعنایی', hint: 'خنک و تازه', unlock: { type: 'points', value: 60 }, look: { slot: 'body', body: '#c9f3e4', body2: '#9fe3cd', accent: '#1c7a63', glow: '#c9fff0' } },
    { id: 'color-rose', cat: 'color', name: 'صورتی', hint: 'مهربان و نرم', unlock: { type: 'buy', price: 30 }, look: { slot: 'body', body: '#fbd9e6', body2: '#f0b6cd', accent: '#9c3d63', glow: '#ffe3f1' } },
    { id: 'color-sunset', cat: 'color', name: 'غروب', hint: 'نارنجی گرم', unlock: { type: 'points', value: 180 }, look: { slot: 'body', body: '#ffe0c2', body2: '#ffc191', accent: '#a65a1d', glow: '#fff0d6' } },
    { id: 'color-navy', cat: 'color', name: 'سرمه‌ای', hint: 'رنگ اصلی برند', unlock: { type: 'level', value: 3 }, look: { slot: 'body', body: '#3b5480', body2: '#26385c', accent: '#9adcf0', glow: '#bfe9f7' } },
    { id: 'color-gold', cat: 'color', name: 'جزئیات طلایی', hint: 'خط‌ها و حلقه‌ها طلایی', unlock: { type: 'buy', price: 40 }, look: { slot: 'detail', accent: '#d9a441', detailBody: null } },
    { id: 'color-green', cat: 'color', name: 'جزئیات سبز', hint: 'خط‌ها و حلقه‌ها سبز', unlock: { type: 'points', value: 140 }, look: { slot: 'detail', accent: '#2f9e6b' } },

    // ---------- وسایل اتاق ----------
    { id: 'furn-rug', cat: 'furniture', name: 'فرش', hint: 'فرش گرد آبی', unlock: { type: 'free' }, look: { style: 'rug', place: 'floor-center' } },
    { id: 'furn-desk', cat: 'furniture', name: 'میز', hint: 'میز کار نوا', unlock: { type: 'free' }, look: { style: 'desk', place: 'floor-right' } },
    { id: 'furn-chair', cat: 'furniture', name: 'صندلی', hint: 'صندلی راحت', unlock: { type: 'free' }, look: { style: 'chair', place: 'floor-left' } },
    { id: 'furn-lamp', cat: 'furniture', name: 'چراغ', hint: 'نور ملایم اتاق', unlock: { type: 'free' }, look: { style: 'lamp', place: 'floor-right' } },
    { id: 'furn-sofa', cat: 'furniture', name: 'مبل', hint: 'مبل راحت سه‌نفره', unlock: { type: 'season' }, look: { style: 'sofa', place: 'floor-right' } },
    { id: 'furn-shelf', cat: 'furniture', name: 'کتابخانه', hint: 'قفسهٔ کتاب‌ها', unlock: { type: 'season' }, look: { style: 'shelf', place: 'floor-left' } },
    { id: 'furn-wardrobe', cat: 'furniture', name: 'کمد لباس', hint: 'کمد چوبی دو در', unlock: { type: 'season' }, look: { style: 'wardrobe', place: 'floor-left' } },
    { id: 'furn-plant', cat: 'furniture', name: 'گلدان', hint: 'یک گیاه سبز', unlock: { type: 'season' }, look: { style: 'plant', place: 'floor-left' } },
    { id: 'furn-plant-tall', cat: 'furniture', name: 'گلدان بلند', hint: 'برگ‌های پهن و بلند', unlock: { type: 'season' }, look: { style: 'plant-tall', place: 'floor-left' } },
    { id: 'furn-laptop', cat: 'furniture', name: 'میز لپ‌تاپ', hint: 'لپ‌تاپ روی میز کوچک', unlock: { type: 'season' }, look: { style: 'laptop', place: 'floor-center' } },
    { id: 'furn-bed', cat: 'furniture', name: 'تخت', hint: 'برای استراحت بعد از درس', unlock: { type: 'season' }, look: { style: 'bed', place: 'floor-left' } },
    { id: 'furn-beanbag', cat: 'furniture', name: 'پاف', hint: 'برای نشستن روی زمین', unlock: { type: 'buy', price: 20 }, look: { style: 'beanbag', place: 'floor-center' } },
    { id: 'furn-plant-cactus', cat: 'furniture', name: 'کاکتوس', hint: 'گلدان کوچک کنار پنجره', unlock: { type: 'points', value: 100 }, look: { style: 'plant-cactus', place: 'floor-left' } },

    // ---------- دکوراسیون ----------
    { id: 'decor-painting', cat: 'decor', name: 'تابلو', hint: 'تابلوی انتزاعی آبی', unlock: { type: 'season' }, look: { style: 'painting', place: 'wall-center' } },
    { id: 'decor-clock', cat: 'decor', name: 'ساعت دیواری', hint: 'ساعت چوبی روی دیوار', unlock: { type: 'season' }, look: { style: 'clock', place: 'wall-center' } },
    { id: 'decor-vase', cat: 'decor', name: 'گلدان تزئینی', hint: 'گلدان سرامیکی با گل', unlock: { type: 'season' }, look: { style: 'vase', place: 'floor-center' } },
    { id: 'decor-books', cat: 'decor', name: 'دستهٔ کتاب', hint: 'چند کتاب روی هم', unlock: { type: 'season' }, look: { style: 'books', place: 'floor-center' } },
    { id: 'decor-garland', cat: 'decor', name: 'پرچم‌های جشن', hint: 'آویز رنگی دیوار', unlock: { type: 'points', value: 40 }, look: { style: 'garland', place: 'wall-top' } },
    { id: 'decor-neon', cat: 'decor', name: 'نئون نوا', hint: 'نور نئون روی دیوار', unlock: { type: 'level', value: 4 }, look: { style: 'neon', place: 'wall-center' } },
    { id: 'decor-poster', cat: 'decor', name: 'پوستر ستاره', hint: 'پوستر کهکشان', unlock: { type: 'level', value: 3 }, look: { style: 'poster', place: 'wall-center' } },

    // ---------- پس‌زمینه‌ها ----------
    { id: 'bg-day', cat: 'background', name: 'روز روشن', hint: 'اتاق همیشگی', unlock: { type: 'free' }, look: { style: 'day' } },
    { id: 'bg-sunset', cat: 'background', name: 'غروب', hint: 'نور نارنجی غروب', unlock: { type: 'season' }, look: { style: 'sunset' } },
    { id: 'bg-space', cat: 'background', name: 'فضا', hint: 'ستاره‌ها و کهکشان', unlock: { type: 'season' }, look: { style: 'space' } },
    { id: 'bg-forest', cat: 'background', name: 'جنگل', hint: 'سبزی و آرامش', unlock: { type: 'season' }, look: { style: 'forest' } }
  ];

  const byId = {};
  ITEMS.forEach((item) => { byId[item.id] = item; });

  const FREE_BY_CATEGORY = {};
  ITEMS.forEach((item) => {
    FREE_BY_CATEGORY[item.cat] = FREE_BY_CATEGORY[item.cat] || [];
    FREE_BY_CATEGORY[item.cat].push(item.id);
  });

  function levelFor(points) {
    const safe = Math.max(0, Number(points) || 0);
    let current = LEVELS[0];
    LEVELS.forEach((entry) => {
      if (safe >= entry.min) current = entry;
    });
    return current;
  }

  function nextLevel(points) {
    const current = levelFor(points);
    return LEVELS.find((entry) => entry.level === current.level + 1) || null;
  }

  // وضعیت یک آیتم را از روی امتیاز/سطح، دسترسی فصل دوم و فهرست آیتم‌های خریده‌شده می‌گوید.
  function statusOf(item, { points = 0, owned = [], overrides = {}, fullAccess = false }) {
    const rule = { ...item.unlock, ...(overrides[item.id] || {}) };
    const isOwned = owned.includes(item.id);

    // قفل «فصل دوم» بر دریافت‌های قدیمی اولویت دارد: آیتمی که قبلاً رایگان بوده
    // نباید برای کسی که فصل دوم را شروع نکرده باز بماند.
    if (rule.type === 'season') {
      if (!fullAccess) return { status: 'season', rule };
      return { status: isOwned ? 'owned' : 'available', rule };
    }
    if (isOwned) return { status: 'owned', rule };

    if (rule.type === 'free') return { status: 'available', rule };
    if (rule.type === 'points') {
      return points >= rule.value ? { status: 'available', rule } : { status: 'locked', missing: rule.value - points, rule };
    }
    if (rule.type === 'level') {
      const level = levelFor(points);
      return level.level >= rule.value ? { status: 'available', rule } : { status: 'level', missingLevel: rule.value - level.level, rule };
    }
    if (rule.type === 'buy') {
      return points >= rule.price ? { status: 'buyable', rule } : { status: 'short', missing: rule.price - points, rule };
    }
    return { status: 'locked', rule };
  }

  const STATUS_LABELS = {
    free: 'رایگان',
    available: 'قابل دریافت',
    locked: 'قفل‌شده',
    level: 'قفل‌شده',
    season: 'فصل دوم',
    short: 'نیازمند امتیاز بیشتر',
    buyable: 'قابل دریافت',
    owned: 'دریافت‌شده'
  };

  return {
    version: 3,
    categories: CATEGORIES,
    levels: LEVELS,
    items: ITEMS,
    byId,
    levelFor,
    nextLevel,
    statusOf,
    statusLabels: STATUS_LABELS
  };
});
