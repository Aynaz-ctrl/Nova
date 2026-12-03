/* اتاق نوا — منطق صفحه
   - ربات نوا با لایه‌های SVG ساخته می‌شود؛ لباس، رنگ بدنه و جزئیات،
     و اکسسوری‌ها واقعاً روی همان تصویر اعمال می‌شوند.
   - وسایل اتاق در شش جای مشخص (شش اسلات) سوار می‌شوند و هر وقت
     بخواهی می‌توانی برداری یا عوض کنی.
   - قیمت‌ها و شرط آزادشدن در nava-room-catalog.js است؛ اگر سرور
     در دسترس باشد خرید و کسر امتیاز همان‌جا هم اعتبارسنجی می‌شود.
*/
(function () {
  'use strict';

  const CATALOG = window.NavaRoomCatalog;
  if (!CATALOG) return;

  const $ = (selector) => document.querySelector(selector);
  const STORAGE_KEY = 'aynRoomConfig';
  const ITEM_SLOTS = ['wall-top', 'wall-left', 'wall-center', 'floor-center', 'floor-left', 'floor-right'];
  const ACCESSORY_SLOTS = ['hat', 'eyes', 'ears', 'neck'];
  const SLOT_TITLES = {
    'wall-top': 'بالای دیوار', 'wall-left': 'گوشهٔ دیوار', 'wall-center': 'وسط دیوار',
    'floor-center': 'وسط کف', 'floor-left': 'سمت چپ کف', 'floor-right': 'سمت راست کف'
  };

  const DEFAULT_STATE = {
    owned: [],
    equipped: { clothing: 'cloth-everyday', color: 'color-classic', detail: '', accessories: { hat: '', eyes: '', ears: '', neck: '' } },
    slots: { 'wall-top': '', 'wall-left': '', 'wall-center': '', 'floor-center': 'furn-rug', 'floor-left': 'furn-plant', 'floor-right': 'furn-desk' },
    wall: 'wall-default',
    floor: 'floor-default',
    bg: 'bg-day',
    spent: 0,
    seen: [],
    fresh: []
  };

  const state = loadState();
  let overrides = {};
  let lifetime = 0;
  let available = 0;
  let sheetMode = 'look';
  let sheetTab = '';
  let previewItem = null;

  /* ---------------- ذخیره‌سازی ---------------- */

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function loadState() {
    const base = clone(DEFAULT_STATE);
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch { saved = null; }
    if (!saved || typeof saved !== 'object') return base;

    if (Array.isArray(saved.owned)) {
      base.owned = saved.owned.filter((id, index, list) => CATALOG.byId[id] && list.indexOf(id) === index);
    }
    if (saved.equipped && typeof saved.equipped === 'object') {
      base.equipped.clothing = CATALOG.byId[saved.equipped.clothing]?.look?.style ? saved.equipped.clothing : base.equipped.clothing;
      base.equipped.color = CATALOG.byId[saved.equipped.color]?.look?.slot === 'body' ? saved.equipped.color : base.equipped.color;
      base.equipped.detail = CATALOG.byId[saved.equipped.detail]?.look?.slot === 'detail' ? saved.equipped.detail : '';
      const accessories = saved.equipped.accessories || {};
      ACCESSORY_SLOTS.forEach((slot) => {
        const id = accessories[slot];
        if (CATALOG.byId[id]?.look?.slot === slot) base.equipped.accessories[slot] = id;
      });
    }
    if (saved.slots && typeof saved.slots === 'object') {
      ITEM_SLOTS.forEach((slot) => {
        const id = saved.slots[slot];
        if (CATALOG.byId[id]?.look?.place === slot) base.slots[slot] = id;
      });
    }
    if (CATALOG.byId[saved.bg]?.cat === 'background') base.bg = saved.bg;
    if (String(saved.wall || '').startsWith('wall-')) base.wall = saved.wall;
    if (String(saved.floor || '').startsWith('floor-')) base.floor = saved.floor;
    base.spent = Math.max(0, Number(saved.spent) || 0);
    base.seen = Array.isArray(saved.seen) ? saved.seen.filter((id) => CATALOG.byId[id]) : [];
    base.fresh = Array.isArray(saved.fresh) ? saved.fresh.filter((id) => CATALOG.byId[id]) : [];
    return base;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
    syncServer();
  }

  /* ---------------- امتیاز و وضعیت آیتم‌ها ---------------- */

  function refreshPoints() {
    const score = window.aynScore;
    const raw = score ? (typeof score.total === 'function' ? score.total() : score.total) : 0;
    lifetime = Math.max(0, Number(raw) || 0);
    // اگر امتیاز حساب کمتر از خرج‌شده باشد (مثلاً حساب تازه)، خرج از صفر شروع می‌شود.
    if (state.spent > lifetime) state.spent = lifetime;
    available = Math.max(0, lifetime - state.spent);
  }

  function ruleOf(item) {
    return { ...item.unlock, ...(overrides[item.id] || {}) };
  }

  // آیتم‌های مرحله‌ای با امتیاز بالای حساب باز می‌شوند (خرج‌کردن دوباره قفلشان نمی‌کند)،
  // آیتم‌های امتیازی با امتیاز موجود خریداری می‌شوند.
  function statusOf(item) {
    if (state.owned.includes(item.id)) return 'owned';
    const rule = ruleOf(item);
    if (rule.type === 'free') return 'available';
    if (rule.type === 'points') return lifetime >= Number(rule.value) ? 'available' : 'locked';
    if (rule.type === 'level') return CATALOG.levelFor(lifetime).level >= Number(rule.value) ? 'available' : 'level';
    if (rule.type === 'buy') return available >= Number(rule.price) ? 'buyable' : 'short';
    return 'locked';
  }

  function priceLabel(item) {
    const rule = ruleOf(item);
    if (rule.type === 'free') return 'رایگان';
    if (rule.type === 'buy') return `${Number(rule.price).toLocaleString('fa-IR')} امتیاز`;
    if (rule.type === 'points') return `با ${Number(rule.value).toLocaleString('fa-IR')} امتیاز باز می‌شود`;
    if (rule.type === 'level') return `با سطح ${Number(rule.value).toLocaleString('fa-IR')} باز می‌شود`;
    return '';
  }

  function statusLabel(item) {
    const status = statusOf(item);
    const rule = ruleOf(item);
    if (status === 'owned') return 'دریافت‌شده';
    if (status === 'available') return rule.type === 'free' ? 'رایگان' : 'قابل دریافت';
    if (status === 'buyable') return 'قابل دریافت';
    if (status === 'short') return 'نیازمند امتیاز بیشتر';
    if (status === 'level') return 'قفل‌شده';
    return 'قفل‌شده';
  }

  function statusClass(item) {
    const status = statusOf(item);
    if (status === 'locked') return 'locked';
    return status;
  }

  /* ---------------- تصویر ربات ---------------- */

  function resolveLook(overridesLook) {
    const colorItem = CATALOG.byId[overridesLook?.color || state.equipped.color];
    const detailItem = CATALOG.byId[overridesLook?.detail ?? state.equipped.detail];
    const base = colorItem?.look?.slot === 'body' ? colorItem.look : CATALOG.byId['color-classic'].look;
    const look = { body: base.body, body2: base.body2, accent: base.accent, glow: base.glow };
    if (detailItem?.look?.slot === 'detail') look.accent = detailItem.look.accent;
    look.clothing = CATALOG.byId[overridesLook?.clothing || state.equipped.clothing]?.look?.style || 'tee';
    look.accessories = { ...state.equipped.accessories, ...(overridesLook?.accessories || {}) };
    return look;
  }

  function clothingLayer(style, look) {
    const dark = look.body2;
    switch (style) {
      case 'sport':
        return `<g>
          <path d="M74 150h52v34c0 10-8 18-18 18h-16c-10 0-18-8-18-18z" fill="${look.accent}" opacity=".92"/>
          <path d="M76 168h48v20h-48z" fill="#ffffff" opacity=".5"/>
          <rect x="84" y="196" width="32" height="18" rx="7" fill="${look.accent}" opacity=".85"/>
        </g>`;
      case 'formal':
        return `<g>
          <path d="M70 148h60v64h-60z" fill="${look.accent}"/>
          <path d="M88 148 100 166 112 148z" fill="#ffffff"/>
          <path d="M96 164h8l4 30-8 12-8-12z" fill="#0f1e3f"/>
          <circle cx="100" cy="196" r="3" fill="#ffffff" opacity=".8"/>
        </g>`;
      case 'space':
        return `<g>
          <path d="M68 140h64v78h-64z" fill="#eef7ff" opacity=".96"/>
          <path d="M68 176h64v24h-64z" fill="${look.accent}" opacity=".85"/>
          <circle cx="100" cy="162" r="10" fill="none" stroke="${look.glow}" stroke-width="3"/>
          <circle cx="100" cy="162" r="4" fill="${look.glow}"/>
          <rect x="78" y="208" width="44" height="10" rx="5" fill="#c9d9e8"/>
        </g>`;
      case 'fantasy':
        return `<g>
          <path d="M76 150h48v58h-48z" fill="${look.accent}" opacity=".9"/>
          <path d="M74 148 58 236 82 206z" fill="${look.accent}" opacity=".55"/>
          <path d="M126 148 142 236 118 206z" fill="${look.accent}" opacity=".55"/>
          <circle cx="100" cy="176" r="9" fill="${look.glow}" opacity=".8"/>
          <circle cx="100" cy="176" r="4" fill="#ffffff"/>
        </g>`;
      case 'festive':
        return `<g>
          <path d="M74 150h52v50c0 6-5 10-11 10h-30c-6 0-11-4-11-10z" fill="${look.accent}" opacity=".9"/>
          <path d="M76 150 86 166 96 154 106 166 116 154 124 150z" fill="#ffffff" opacity=".65"/>
          <circle cx="88" cy="188" r="3.5" fill="#ffe9a8"/>
          <circle cx="112" cy="192" r="3" fill="#ffffff"/>
          <circle cx="100" cy="180" r="3.5" fill="#ffd166"/>
        </g>`;
      default: // tee
        return `<g>
          <path d="M72 150h56v56c0 7-5 12-12 12h-32c-7 0-12-5-12-12z" fill="${look.accent}" opacity=".9"/>
          <path d="M88 150h24v10a12 12 0 0 0-24 0z" fill="${dark}" opacity=".35"/>
          <path d="M96 168h8v34h-8z" fill="#ffffff" opacity=".35"/>
        </g>`;
    }
  }

  function accessoryLayer(kind, style, look) {
    if (style === 'cap') {
      return `<g><path d="M58 66a42 10 0 0 0 84 0z" fill="${look.accent}"/><path d="M142 66h30a8 8 0 0 0 0-8z" fill="${look.accent}"/><rect x="56" y="62" width="88" height="5" rx="2" fill="${look.glow}" opacity=".8"/></g>`;
    }
    if (style === 'headband') {
      return `<g><rect x="50" y="60" width="100" height="12" rx="6" fill="${look.accent}"/><circle cx="100" cy="66" r="5" fill="#ffffff" opacity=".8"/></g>`;
    }
    if (style === 'crown') {
      return `<g><path d="M66 54 78 26 90 44 100 16 110 44 122 26 134 54z" fill="#f4c74a" stroke="#d9a441" stroke-width="2" stroke-linejoin="round"/><circle cx="100" cy="40" r="4" fill="#ff8fb8"/></g>`;
    }
    if (style === 'glasses') {
      return `<g><rect x="44" y="44" width="112" height="20" rx="9" fill="#2b3450"/><rect x="56" y="48" width="36" height="12" rx="5" fill="${look.glow}" opacity=".5"/><rect x="108" y="48" width="36" height="12" rx="5" fill="${look.glow}" opacity=".5"/></g>`;
    }
    if (style === 'headphones') {
      return `<g><path d="M48 58a52 24 0 0 0 104 0" fill="none" stroke="#2b3450" stroke-width="9"/><rect x="24" y="50" width="24" height="34" rx="10" fill="#2b3450"/><rect x="152" y="50" width="24" height="34" rx="10" fill="#2b3450"/><rect x="29" y="56" width="14" height="22" rx="6" fill="${look.accent}"/><rect x="157" y="56" width="14" height="22" rx="6" fill="${look.accent}"/></g>`;
    }
    if (style === 'scarf') {
      return `<g><rect x="66" y="128" width="68" height="16" rx="8" fill="${look.accent}"/><path d="M120 140h16l6 40-16 6z" fill="${look.accent}" opacity=".85"/></g>`;
    }
    return '';
  }

  let svgSeq = 0;
  function uniqueId(prefix) {
    svgSeq += 1;
    return `${prefix}${svgSeq}`;
  }

  function robotSvg(lookInput, extra = '') {
    const look = lookInput;
    // هر تصویر شناسهٔ گرادیان خودش را دارد؛ وگرنه مرورگر همه را به اولین
    // تعریف صفحه وصل می‌کند و رنگ پیش‌نمایش‌ها یکی می‌شود.
    const bodyId = uniqueId('rb-body-');
    const glowId = uniqueId('rb-glow-');
    const accs = look.accessories || {};
    const hatItem = CATALOG.byId[accs.hat];
    const eyesItem = CATALOG.byId[accs.eyes];
    const earsItem = CATALOG.byId[accs.ears];
    const neckItem = CATALOG.byId[accs.neck];

    return `<svg viewBox="0 0 200 258" role="img" aria-label="ربات نوا" ${extra}>
      <defs>
        <linearGradient id="${bodyId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${look.body}"/><stop offset="1" stop-color="${look.body2}"/>
        </linearGradient>
        <radialGradient id="${glowId}" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="${look.glow}"/><stop offset="1" stop-color="${look.glow}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="248" rx="46" ry="7" fill="#0f1e3f" opacity=".12"/>
      <!-- پاها -->
      <rect x="76" y="208" width="20" height="34" rx="9" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width="1"/>
      <rect x="104" y="208" width="20" height="34" rx="9" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width="1"/>
      <rect x="70" y="234" width="32" height="12" rx="6" fill="${look.accent}" opacity=".9"/>
      <rect x="98" y="234" width="32" height="12" rx="6" fill="${look.accent}" opacity=".9"/>
      <!-- بازوها -->
      <rect x="40" y="150" width="20" height="52" rx="10" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width="1"/>
      <rect x="140" y="150" width="20" height="52" rx="10" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width="1"/>
      <circle cx="50" cy="206" r="12" fill="${look.body}" stroke="${look.body2}" stroke-width="1.5"/>
      <circle cx="150" cy="206" r="12" fill="${look.body}" stroke="${look.body2}" stroke-width="1.5"/>
      <!-- بدن -->
      <rect x="58" y="138" width="84" height="78" rx="30" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width="1.5"/>
      <circle cx="100" cy="182" r="12" fill="${look.accent}" opacity=".14"/>
      <text x="100" y="188" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" font-weight="700" fill="${look.accent}">N</text>
      ${clothingLayer(look.clothing, look)}
      <!-- گردن -->
      <rect x="90" y="128" width="20" height="14" rx="6" fill="${look.body2}"/>
      <!-- گوشی‌های کناری -->
      <rect x="34" y="76" width="16" height="34" rx="7" fill="${look.accent}"/>
      <rect x="150" y="76" width="16" height="34" rx="7" fill="${look.accent}"/>
      <rect x="38" y="84" width="8" height="16" rx="4" fill="${look.glow}" opacity=".55"/>
      <rect x="154" y="84" width="8" height="16" rx="4" fill="${look.glow}" opacity=".55"/>
      <!-- سر و ویزور -->
      <rect x="48" y="36" width="104" height="96" rx="40" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width="1.5"/>
      <rect x="62" y="56" width="76" height="56" rx="24" fill="#111726"/>
      <ellipse cx="88" cy="82" rx="8" ry="9" fill="${look.glow}"/>
      <ellipse cx="112" cy="82" rx="8" ry="9" fill="${look.glow}"/>
      <ellipse cx="85" cy="78" rx="3" ry="3.5" fill="#ffffff" opacity=".9"/>
      <ellipse cx="109" cy="78" rx="3" ry="3.5" fill="#ffffff" opacity=".9"/>
      <path d="M90 98c5 5 15 5 20 0" stroke="${look.glow}" stroke-width="4" fill="none" stroke-linecap="round"/>
      <!-- تیغهٔ بالای سر -->
      <path d="M92 36 100 16 108 36z" fill="${look.accent}"/>
      <circle cx="100" cy="14" r="5" fill="${look.glow}"/>
      ${neckItem ? accessoryLayer('neck', neckItem.look.style, look) : ''}
      ${eyesItem ? accessoryLayer('eyes', eyesItem.look.style, look) : ''}
      ${earsItem ? accessoryLayer('ears', earsItem.look.style, look) : ''}
      ${hatItem ? accessoryLayer('hat', hatItem.look.style, look) : ''}
    </svg>`;
  }

  /* ---------------- تصویر وسایل ---------------- */

  const FURNITURE_SVG = {
    rug: `<svg viewBox="0 0 220 76"><ellipse cx="110" cy="40" rx="104" ry="32" fill="#8fd6ee"/><ellipse cx="110" cy="40" rx="78" ry="23" fill="#bfe9f7"/><ellipse cx="110" cy="40" rx="48" ry="13" fill="#e8fbff"/></svg>`,
    desk: `<svg viewBox="0 0 160 120"><rect x="14" y="30" width="132" height="14" rx="5" fill="#d9b48a"/><rect x="26" y="44" width="10" height="60" rx="3" fill="#b58e63"/><rect x="124" y="44" width="10" height="60" rx="3" fill="#b58e63"/><rect x="26" y="58" width="108" height="8" rx="3" fill="#c6a077"/><rect x="88" y="14" width="34" height="24" rx="4" fill="#2c6f8c"/><rect x="93" y="18" width="24" height="15" rx="2" fill="#bfe9f7"/><circle cx="132" cy="20" r="8" fill="#59bfdf" opacity=".9"/></svg>`,
    chair: `<svg viewBox="0 0 110 140"><rect x="24" y="16" width="60" height="52" rx="12" fill="#59bfdf"/><rect x="30" y="30" width="48" height="26" rx="7" fill="#8fd6ee"/><rect x="18" y="70" width="74" height="16" rx="8" fill="#3b7ea1"/><rect x="24" y="86" width="9" height="44" rx="4" fill="#b58e63"/><rect x="77" y="86" width="9" height="44" rx="4" fill="#b58e63"/></svg>`,
    bed: `<svg viewBox="0 0 200 120"><rect x="10" y="52" width="180" height="42" rx="12" fill="#e8eef7"/><rect x="10" y="74" width="180" height="20" rx="9" fill="#9fb3cd"/><rect x="16" y="58" width="66" height="24" rx="9" fill="#ffffff"/><rect x="10" y="32" width="16" height="74" rx="6" fill="#b58e63"/><rect x="88" y="54" width="100" height="24" rx="8" fill="#59bfdf"/><rect x="174" y="38" width="16" height="66" rx="6" fill="#b58e63"/><path d="M104 54h70v6" stroke="#ffffff" stroke-width="3" opacity=".7"/></svg>`,
    lamp: `<svg viewBox="0 0 110 150"><path d="M46 16h20v96h-20z" fill="#c8a97e"/><ellipse cx="56" cy="142" rx="34" ry="7" fill="#c8a97e"/><path d="M20 34h72l-12 40h-48z" fill="#59bfdf"/><path d="M28 78h56l-4 8h-48z" fill="#8fd6ee"/><circle cx="56" cy="58" r="26" fill="#fff3c4" opacity=".55"/></svg>`,
    shelf: `<svg viewBox="0 0 130 160"><rect x="12" y="20" width="106" height="126" rx="10" fill="#d9b48a"/><rect x="20" y="28" width="90" height="34" rx="5" fill="#f6fbff"/><rect x="20" y="72" width="90" height="34" rx="5" fill="#f6fbff"/><rect x="20" y="116" width="90" height="26" rx="5" fill="#f6fbff"/><rect x="28" y="32" width="9" height="26" rx="2" fill="#2c6f8c"/><rect x="40" y="36" width="8" height="22" rx="2" fill="#59bfdf"/><rect x="50" y="34" width="10" height="24" rx="2" fill="#8fd6ee"/><rect x="74" y="78" width="28" height="22" rx="4" fill="#bfe9f7"/><circle cx="98" cy="128" r="12" fill="#8fd6ee"/><rect x="94" y="132" width="8" height="10" rx="2" fill="#59bfdf"/></svg>`,
    sofa: `<svg viewBox="0 0 190 120"><rect x="10" y="40" width="170" height="52" rx="16" fill="#3b7ea1"/><rect x="20" y="52" width="150" height="30" rx="10" fill="#59bfdf"/><rect x="10" y="84" width="170" height="16" rx="7" fill="#2c6f8c"/><rect x="22" y="26" width="146" height="22" rx="10" fill="#4b90b4"/><rect x="22" y="100" width="12" height="12" rx="4" fill="#b58e63"/><rect x="156" y="100" width="12" height="12" rx="4" fill="#b58e63"/><rect x="88" y="52" width="14" height="24" rx="5" fill="#e8f6fc"/></svg>`,
    beanbag: `<svg viewBox="0 0 150 110"><ellipse cx="75" cy="74" rx="66" ry="32" fill="#f0b6cd"/><ellipse cx="75" cy="62" rx="52" ry="27" fill="#fbd9e6"/><ellipse cx="75" cy="54" rx="28" ry="12" fill="#ffffff" opacity=".5"/></svg>`,
    plant: `<svg viewBox="0 0 110 150"><path d="M34 96h42l-6 40h-30z" fill="#c58a63"/><rect x="30" y="88" width="50" height="12" rx="6" fill="#d9a47f"/><path d="M55 88c-2-24-16-30-24-26 2 22 10 26 24 26z" fill="#4fa87a"/><path d="M55 88c2-30 18-34 26-28-4 24-12 28-26 28z" fill="#6bc08f"/><path d="M55 88c-1-20 4-38 10-44 3 18 1 32-10 44z" fill="#3f9468"/></svg>`,
    painting: `<svg viewBox="0 0 150 130"><rect x="8" y="8" width="134" height="114" rx="8" fill="#d9b48a"/><rect x="18" y="18" width="114" height="94" rx="4" fill="#e8f7ff"/><circle cx="60" cy="56" r="26" fill="#8fd6ee"/><path d="M18 96 60 60 96 96z" fill="#bfe9f7"/><circle cx="104" cy="44" r="12" fill="#ffe0a3"/><path d="M18 112 48 88 78 112z" fill="#59bfdf" opacity=".55"/></svg>`,
    garland: `<svg viewBox="0 0 260 80"><path d="M6 14c60 50 188 50 248 0" fill="none" stroke="#cfe4ee" stroke-width="3"/><g><path d="M38 30 50 30 44 46z" fill="#59bfdf"/><path d="M78 42 90 42 84 58z" fill="#f0b6cd"/><path d="M120 48 132 48 126 64z" fill="#ffe0a3"/><path d="M162 46 174 46 168 62z" fill="#8fd6ee"/><path d="M204 34 216 34 210 50z" fill="#b7e4f7"/><path d="M50 22 62 22 56 38z" fill="#ffe0a3"/><path d="M100 46 112 46 106 62z" fill="#59bfdf"/><path d="M142 50 154 50 148 66z" fill="#f0b6cd"/><path d="M186 42 198 42 192 58z" fill="#ffe0a3"/></g></svg>`,
    neon: `<svg viewBox="0 0 200 110"><text x="100" y="72" text-anchor="middle" font-family="Arial, sans-serif" font-size="56" font-weight="700" fill="none" stroke="#7fd6ff" stroke-width="3" filter="url(#neonBlur)">NOVA</text><defs><filter id="neonBlur"><feGaussianBlur stdDeviation="3"/></filter></defs></svg>`,
    poster: `<svg viewBox="0 0 120 150"><rect x="6" y="6" width="108" height="138" rx="7" fill="#101a30"/><circle cx="42" cy="40" r="16" fill="#59bfdf" opacity=".6"/><circle cx="82" cy="70" r="9" fill="#ffe0a3"/><path d="M20 128 60 60 100 128z" fill="#2c6f8c" opacity=".6"/><circle cx="30" cy="30" r="2" fill="#fff"/><circle cx="90" cy="24" r="1.6" fill="#fff"/><circle cx="64" cy="44" r="1.4" fill="#fff"/><circle cx="104" cy="98" r="1.5" fill="#fff"/></svg>`
  };

  function itemArt(item) {
    if (item.cat === 'clothing') {
      return robotSvg(resolveLook({ clothing: item.id, accessories: { hat: '', eyes: '', ears: '', neck: '' } }), 'aria-hidden="true"');
    }
    if (item.cat === 'accessory') {
      return robotSvg(resolveLook({ accessories: { [item.look.slot]: item.id } }), 'aria-hidden="true"');
    }
    if (item.cat === 'color') {
      if (item.look.slot === 'detail') {
        return robotSvg(resolveLook({ detail: item.id }), 'aria-hidden="true"');
      }
      return robotSvg(resolveLook({ color: item.id }), 'aria-hidden="true"');
    }
    if (item.cat === 'furniture' || item.cat === 'decor') return FURNITURE_SVG[item.look.style] || '';
    if (item.cat === 'background') {
      const colors = { day: '#dff2fa', sunset: '#ffc39a', space: '#1e3a5f', forest: '#b9e2cd' };
      return `<svg viewBox="0 0 120 90"><rect width="120" height="90" rx="10" fill="${colors[item.look.style] || '#dff2fa'}"/><rect y="58" width="120" height="32" fill="#0f1e3f" opacity=".15"/></svg>`;
    }
    return '';
  }

  /* ---------------- رنگ دیوار و کف ---------------- */

  const WALL_COLORS = [
    { id: 'wall-default', label: 'آبی روشن', value: 'linear-gradient(180deg,#eaf8fc,#d9f1fa)', swatch: '#e3f5fb' },
    { id: 'wall-cream', label: 'کرم', value: 'linear-gradient(180deg,#fdf6e8,#f5e9cf)', swatch: '#f7eed8' },
    { id: 'wall-mint', label: 'نعنایی', value: 'linear-gradient(180deg,#e6f8ef,#cfeede)', swatch: '#dbf2e6' },
    { id: 'wall-lilac', label: 'یاسی', value: 'linear-gradient(180deg,#f0eefb,#ded9f3)', swatch: '#e8e4f8' },
    { id: 'wall-navy', label: 'سرمه‌ای', value: 'linear-gradient(180deg,#22365e,#16264a)', swatch: '#22365e' }
  ];
  const FLOOR_COLORS = [
    { id: 'floor-default', label: 'آبی خاکستری', value: 'linear-gradient(180deg,#cfe4ee,#bcd7e5)', swatch: '#c6dde8' },
    { id: 'floor-wood', label: 'چوب', value: 'linear-gradient(180deg,#dcc29c,#c5a273)', swatch: '#d2b081' },
    { id: 'floor-marble', label: 'سنگ', value: 'linear-gradient(180deg,#f1f3f7,#dfe4ec)', swatch: '#e5e9ee' },
    { id: 'floor-green', label: 'چمن', value: 'linear-gradient(180deg,#c3e3c2,#a4cfa3)', swatch: '#b5dbb5' }
  ];

  /* ---------------- رندر اتاق ---------------- */

  function renderRoom() {
    const stage = $('#room-stage');
    if (!stage) return;
    stage.dataset.bg = CATALOG.byId[state.bg]?.look?.style || 'day';
    stage.dataset.wall = state.wall;
    stage.dataset.floor = state.floor;

    const wall = WALL_COLORS.find((entry) => entry.id === state.wall) || WALL_COLORS[0];
    const floor = FLOOR_COLORS.find((entry) => entry.id === state.floor) || FLOOR_COLORS[0];
    const wallNode = stage.querySelector('.room-wall');
    const floorNode = stage.querySelector('.room-floor');
    if (wallNode) wallNode.style.backgroundImage = wall.value;
    if (floorNode) floorNode.style.backgroundImage = floor.value;
    stage.classList.toggle('is-dark-wall', state.wall === 'wall-navy');

    ITEM_SLOTS.forEach((slot) => {
      const host = stage.querySelector(`[data-slot="${slot}"]`);
      if (!host) return;
      const item = CATALOG.byId[state.slots[slot]];
      host.innerHTML = item && item.look.place === slot ? itemArt(item) : '';
    });

    const robot = $('#room-robot');
    if (robot) robot.innerHTML = robotSvg(resolveLook());

    const outfit = CATALOG.byId[state.equipped.clothing];
    const accessories = ACCESSORY_SLOTS
      .map((slot) => CATALOG.byId[state.equipped.accessories[slot]]?.name)
      .filter(Boolean);
    const outfitNode = $('#robot-outfit');
    const accNode = $('#robot-accessories');
    if (outfitNode) outfitNode.textContent = outfit?.name || 'بدون لباس';
    if (accNode) accNode.textContent = accessories.length ? accessories.join(' · ') : 'بدون اکسسوری';

    renderHeader();
  }

  function renderHeader() {
    refreshPoints();
    const pointsNode = $('#room-points');
    const levelNode = $('#room-level');
    if (pointsNode) pointsNode.textContent = available.toLocaleString('fa-IR');
    if (levelNode) {
      const level = CATALOG.levelFor(lifetime);
      const next = CATALOG.nextLevel(lifetime);
      levelNode.textContent = next
        ? `سطح ${level.level} · ${level.title} · ${(next.min - lifetime).toLocaleString('fa-IR')} تا سطح بعد`
        : `سطح ${level.level} · ${level.title}`;
    }
  }

  /* ---------------- آیتم‌های تازه ---------------- */

  function renderFresh() {
    const strip = $('#fresh-strip');
    const list = $('#fresh-list');
    if (!strip || !list) return;

    const fresh = state.fresh
      .map((id) => CATALOG.byId[id])
      .filter((item) => item && !state.seen.includes(item.id))
      .slice(0, 6);

    strip.hidden = fresh.length === 0;
    list.innerHTML = '';
    fresh.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'fresh-item';
      button.innerHTML = `<span aria-hidden="true">${itemEmoji(item)}</span>${escapeHtml(item.name)}<small>${escapeHtml(statusLabel(item))}</small>`;
      button.addEventListener('click', () => openPreview(item));
      list.append(button);
    });

    if (fresh.length) {
      state.seen = state.seen.concat(fresh.map((item) => item.id));
      saveState();
    }
  }

  function itemEmoji(item) {
    const map = { clothing: '👕', accessory: '🎧', color: '🎨', furniture: '🪑', decor: '🖼️', background: '🌇' };
    return map[item.cat] || '✦';
  }

  /* ---------------- پنجرهٔ ظاهر / تزئین / فروشگاه ---------------- */

  const SHEET_CONFIG = {
    look: {
      eyebrow: 'شخصی‌سازی نوا',
      title: 'تغییر ظاهر',
      tabs: [
        { id: 'clothing', label: 'لباس‌ها' },
        { id: 'color', label: 'رنگ نوا' },
        { id: 'accessory', label: 'اکسسوری' }
      ]
    },
    decor: {
      eyebrow: 'اتاق نوا',
      title: 'تزئین اتاق',
      tabs: [
        { id: 'furniture', label: 'وسایل' },
        { id: 'decor', label: 'دکوراسیون' },
        { id: 'background', label: 'پس‌زمینه' },
        { id: 'paint', label: 'دیوار و کف' }
      ]
    },
    shop: {
      eyebrow: 'فروشگاه نوا',
      title: 'فروشگاه',
      tabs: CATALOG.categories.map((category) => ({ id: category.id, label: category.label }))
    }
  };

  function openSheet(mode) {
    sheetMode = mode;
    const config = SHEET_CONFIG[mode];
    sheetTab = config.tabs[0].id;
    $('#overlay-eyebrow').textContent = config.eyebrow;
    $('#overlay-title').textContent = config.title;
    $('#room-overlay').hidden = false;
    document.body.classList.add('sheet-open');
    renderSheet();
    $('#sheet-close').focus();
  }

  function closeSheet() {
    $('#room-overlay').hidden = true;
    document.body.classList.remove('sheet-open');
  }

  function renderSheet() {
    const config = SHEET_CONFIG[sheetMode];
    const tabs = $('#sheet-tabs');
    tabs.innerHTML = '';
    config.tabs.forEach((tab) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sheet-tab';
      button.textContent = tab.label;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(tab.id === sheetTab));
      if (tab.id === sheetTab) button.classList.add('active');
      button.addEventListener('click', () => {
        sheetTab = tab.id;
        renderSheet();
      });
      tabs.append(button);
    });

    const body = $('#sheet-body');
    body.innerHTML = '';
    if (sheetTab === 'paint') {
      body.append(renderPaintPanel());
    } else {
      const items = CATALOG.items.filter((item) => item.cat === sheetTab);
      body.append(renderItemGrid(items, sheetMode === 'shop' ? 'shop' : 'equip'));
    }
    renderSheetNote();
  }

  function renderSheetNote() {
    const note = $('#sheet-note');
    if (!note) return;
    if (sheetMode === 'shop') {
      note.hidden = false;
      note.textContent = `امتیاز قابل استفاده: ${available.toLocaleString('fa-IR')} — آیتم‌های خریداری‌شده دیگر از حساب کم نمی‌شوند.`;
      return;
    }
    note.hidden = true;
    note.textContent = '';
  }

  function renderItemGrid(items, mode) {
    const grid = document.createElement('div');
    grid.className = 'item-grid';
    items.forEach((item) => grid.append(renderItemCard(item, mode)));
    return grid;
  }

  function renderItemCard(item, mode) {
    const status = statusOf(item);
    const card = document.createElement('article');
    card.className = `item-card is-${statusClass(item)}`;
    if (status === 'owned') card.classList.add('is-owned');
    if (status === 'locked' || status === 'level' || status === 'short') card.classList.add('is-locked');

    const thumb = document.createElement('div');
    thumb.className = 'item-thumb';
    thumb.innerHTML = itemArt(item);
    card.append(thumb);

    const name = document.createElement('b');
    name.textContent = item.name;
    card.append(name);

    const hint = document.createElement('small');
    hint.textContent = item.hint;
    card.append(hint);

    const price = document.createElement('span');
    const rule = ruleOf(item);
    price.className = `item-price${rule.type === 'free' ? ' free' : status === 'short' ? ' short' : ''}`;
    price.textContent = priceLabel(item);
    card.append(price);

    const equipped = isEquipped(item);
    if (equipped) {
      const badge = document.createElement('span');
      badge.className = 'item-badge owned';
      badge.textContent = 'روی نوا / اتاق';
      card.append(badge);
    } else {
      const badge = document.createElement('span');
      badge.className = `item-badge ${statusClass(item)}`;
      badge.textContent = statusLabel(item);
      card.append(badge);
    }

    const action = document.createElement('button');
    action.type = 'button';
    if (status === 'owned') {
      action.className = 'item-btn';
      action.textContent = equipped ? 'برداشتن' : 'استفاده';
      action.addEventListener('click', () => {
        if (equipped) unequip(item);
        else equip(item);
      });
    } else if (status === 'available' || status === 'buyable') {
      action.className = 'item-btn primary';
      action.textContent = rule.type === 'buy' ? 'خرید' : 'دریافت';
      action.addEventListener('click', () => openPreview(item));
    } else {
      // حتی آیتم قفل‌شده هم پیش‌نمایش دارد تا بچه‌ها بدانند چطور باز می‌شود.
      action.className = 'item-btn';
      action.textContent = 'پیش‌نمایش';
      action.addEventListener('click', () => openPreview(item));
    }
    card.append(action);
    return card;
  }

  function isEquipped(item) {
    if (item.cat === 'clothing') return state.equipped.clothing === item.id;
    if (item.cat === 'color') {
      return item.look.slot === 'detail' ? state.equipped.detail === item.id : state.equipped.color === item.id;
    }
    if (item.cat === 'accessory') return state.equipped.accessories[item.look.slot] === item.id;
    if (item.cat === 'background') return state.bg === item.id;
    if (item.cat === 'furniture' || item.cat === 'decor') return state.slots[item.look.place] === item.id;
    return false;
  }

  /* ---------------- اعمال روی اتاق و ربات ---------------- */

  function equip(item) {
    if (state.owned.includes(item.id) === false && statusOf(item) !== 'available') return;
    if (item.cat === 'clothing') state.equipped.clothing = item.id;
    else if (item.cat === 'color') {
      if (item.look.slot === 'detail') state.equipped.detail = item.id;
      else state.equipped.color = item.id;
    } else if (item.cat === 'accessory') state.equipped.accessories[item.look.slot] = item.id;
    else if (item.cat === 'background') state.bg = item.id;
    else if (item.cat === 'furniture' || item.cat === 'decor') state.slots[item.look.place] = item.id;

    saveState();
    renderRoom();
    if (!$('#room-overlay').hidden) renderSheet();
    showToast(`${item.name} اعمال شد.`);
  }

  function unequip(item) {
    if (item.cat === 'clothing') {
      if (state.equipped.clothing === item.id) return showToast('حداقل یکی از لباس‌ها باید روی نوا باشد.');
      return;
    }
    if (item.cat === 'background') {
      if (state.bg === item.id) state.bg = 'bg-day';
      else return;
    } else if (item.cat === 'furniture' || item.cat === 'decor') {
      if (state.slots[item.look.place] === item.id) state.slots[item.look.place] = '';
    } else if (item.cat === 'accessory') {
      if (state.equipped.accessories[item.look.slot] === item.id) state.equipped.accessories[item.look.slot] = '';
    } else if (item.cat === 'color') {
      if (item.look.slot === 'detail') state.equipped.detail = '';
      else return showToast('رنگ بدنه با انتخاب یک رنگ تازه عوض می‌شود.');
    }
    saveState();
    renderRoom();
    if (!$('#room-overlay').hidden) renderSheet();
    showToast(`${item.name} برداشته شد.`);
  }

  function renderPaintPanel() {
    const wrap = document.createElement('div');
    wrap.className = 'paint-panel';

    const wallTitle = document.createElement('b');
    wallTitle.textContent = 'رنگ دیوار';
    wrap.append(wallTitle);
    const wallRow = document.createElement('div');
    wallRow.className = 'swatch-row';
    WALL_COLORS.forEach((entry) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `swatch${state.wall === entry.id ? ' active' : ''}`;
      button.style.background = entry.swatch;
      button.title = entry.label;
      button.setAttribute('aria-label', `دیوار ${entry.label}`);
      button.addEventListener('click', () => {
        state.wall = entry.id;
        saveState();
        renderRoom();
        renderSheet();
        showToast(`دیوار ${entry.label} شد.`);
      });
      wallRow.append(button);
    });
    wrap.append(wallRow);

    const floorTitle = document.createElement('b');
    floorTitle.textContent = 'رنگ کف';
    wrap.append(floorTitle);
    const floorRow = document.createElement('div');
    floorRow.className = 'swatch-row';
    FLOOR_COLORS.forEach((entry) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `swatch${state.floor === entry.id ? ' active' : ''}`;
      button.style.background = entry.swatch;
      button.title = entry.label;
      button.setAttribute('aria-label', `کف ${entry.label}`);
      button.addEventListener('click', () => {
        state.floor = entry.id;
        saveState();
        renderRoom();
        renderSheet();
        showToast(`کف ${entry.label} شد.`);
      });
      floorRow.append(button);
    });
    wrap.append(floorRow);

    const placedTitle = document.createElement('b');
    placedTitle.textContent = 'وسایل داخل اتاق';
    wrap.append(placedTitle);
    ITEM_SLOTS.forEach((slot) => {
      const item = CATALOG.byId[state.slots[slot]];
      const row = document.createElement('div');
      row.className = 'slot-row';
      row.innerHTML = `<div><b>${escapeHtml(SLOT_TITLES[slot])}</b> <span>${escapeHtml(item?.name || 'خالی')}</span></div>`;
      if (item) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'item-btn';
        remove.textContent = 'برداشتن';
        remove.addEventListener('click', () => unequip(item));
        row.append(remove);
      }
      wrap.append(row);
    });
    return wrap;
  }

  /* ---------------- پیش‌نمایش و خرید ---------------- */

  function openPreview(item) {
    previewItem = item;
    $('#preview-title').textContent = item.name;
    $('#preview-desc').textContent = item.hint;
    $('#preview-stage').innerHTML = itemArt(item);
    $('#preview-overlay').hidden = false;

    const status = statusOf(item);
    const rule = ruleOf(item);
    const statusNode = $('#preview-status');
    const buy = $('#preview-buy');

    if (status === 'owned') {
      statusNode.textContent = isEquipped(item) ? 'این آیتم الان روی نوا / اتاق است.' : 'این آیتم در حساب تو ذخیره شده است.';
      buy.textContent = isEquipped(item) ? 'برداشتن' : 'استفاده';
      buy.disabled = false;
      buy.onclick = () => {
        closePreview();
        if (isEquipped(item)) unequip(item);
        else equip(item);
      };
    } else if (status === 'short') {
      statusNode.textContent = `${(Number(rule.price) - available).toLocaleString('fa-IR')} امتیاز دیگر لازم داری. با دیدن درس‌ها و آزمون‌ها امتیاز بگیر.`;
      buy.textContent = 'امتیاز کافی نیست';
      buy.disabled = true;
      buy.onclick = null;
    } else if (status === 'locked' || status === 'level') {
      statusNode.textContent = rule.type === 'level'
        ? `این آیتم با رسیدن به سطح ${rule.value} باز می‌شود؛ الان سطح ${CATALOG.levelFor(lifetime).level} هستی.`
        : `${(Number(rule.value) - lifetime).toLocaleString('fa-IR')} امتیاز دیگر تا باز شدن این آیتم مانده.`;
      buy.textContent = 'قفل است';
      buy.disabled = true;
      buy.onclick = null;
    } else {
      statusNode.textContent = rule.type === 'buy'
        ? `با پرداخت ${Number(rule.price).toLocaleString('fa-IR')} امتیاز برای همیشه مال تو می‌شود.`
        : 'این آیتم رایگان است و برای همیشه در حساب تو می‌ماند.';
      buy.textContent = rule.type === 'buy' ? `خرید با ${Number(rule.price).toLocaleString('fa-IR')} امتیاز` : 'دریافت رایگان';
      buy.disabled = false;
      buy.onclick = () => acquire(item);
    }
    $('#preview-close').focus();
  }

  function closePreview() {
    $('#preview-overlay').hidden = true;
    previewItem = null;
  }

  async function acquire(item) {
    if (!item) return;
    if (state.owned.includes(item.id)) {
      showToast('این آیتم قبلاً دریافت شده است.');
      closePreview();
      return;
    }
    const status = statusOf(item);
    if (status !== 'available' && status !== 'buyable') {
      showToast('این آیتم هنوز باز نشده است.');
      return;
    }
    const rule = ruleOf(item);
    const price = rule.type === 'buy' ? Math.max(0, Number(rule.price) || 0) : 0;

    if (price > 0) {
      if (price > available) {
        showToast(`برای خرید ${(price - available).toLocaleString('fa-IR')} امتیاز دیگر لازم داری.`);
        return;
      }
      // اول از سرور اجازه می‌گیریم؛ اگر سرور در دسترس نبود، همان‌جا با قواعد کاتالوگ
      // اعتبارسنجی می‌کنیم تا امتیاز اشتباه کسر نشود.
      const server = await requestPurchase(item.id);
      if (server.conflict) {
        showToast('این آیتم قبلاً دریافت شده است.');
        closePreview();
        return;
      }
      if (server.short || server.locked) {
        showToast(server.locked ? 'این آیتم هنوز باز نشده است.' : 'امتیاز کافی نیست.');
        return;
      }
      state.spent = Math.min(lifetime, state.spent + price);
    }

    state.owned = state.owned.concat(item.id);
    equip(item);
    saveState();
    renderRoom();
    renderFresh();
    if (!$('#room-overlay').hidden) renderSheet();
    closePreview();
    showToast(price > 0 ? `${item.name} با ${price.toLocaleString('fa-IR')} امتیاز دریافت شد!` : `${item.name} به حساب تو اضافه شد!`);
  }

  /* ---------------- سرور (اعتبارسنجی خرید) ---------------- */

  function learnerId() {
    try {
      return window.aynAuth?.last()?.learnerId || localStorage.getItem('aynovaLearnerId') || '';
    } catch { return ''; }
  }

  async function requestPurchase(itemId) {
    const id = learnerId();
    if (!id || typeof fetch !== 'function') return { offline: true };
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), 3500);
    try {
      const response = await fetch(aynApi(`/api/learners/${encodeURIComponent(id)}/room/purchase`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, room: publicState() }),
        signal: controller?.signal
      });
      if (response.status === 409) return { conflict: true };
      if (response.status === 402) return { short: true };
      if (response.status === 403) return { locked: true };
      if (!response.ok) return { offline: true };
      const data = await response.json();
      if (data?.room) applyServerRoom(data.room);
      return { ok: true };
    } catch {
      return { offline: true };
    } finally {
      clearTimeout(timer);
    }
  }

  function publicState() {
    return {
      owned: state.owned,
      equipped: state.equipped,
      slots: state.slots,
      wall: state.wall,
      floor: state.floor,
      bg: state.bg,
      spent: state.spent
    };
  }

  function applyServerRoom(room) {
    if (!room || typeof room !== 'object') return;
    if (Array.isArray(room.owned)) state.owned = room.owned.filter((id) => CATALOG.byId[id]);
    if (Number.isFinite(room.spent)) state.spent = Math.max(0, room.spent);
    refreshPoints();
  }

  let syncing = false;
  async function syncServer() {
    const id = learnerId();
    if (!id || typeof fetch !== 'function' || syncing) return;
    syncing = true;
    try {
      const response = await fetch(aynApi(`/api/learners/${encodeURIComponent(id)}/room`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room: publicState() })
      });
      if (response.ok) {
        const data = await response.json();
        if (data?.room) applyServerRoom(data.room);
      }
    } catch {} finally {
      syncing = false;
    }
  }

  async function loadConfig() {
    if (typeof fetch !== 'function') return;
    try {
      const response = await fetch(aynApi('/api/room/config'), { headers: { Accept: 'application/json' } });
      if (!response.ok) return;
      const data = await response.json();
      if (data?.overrides && typeof data.overrides === 'object') {
        overrides = data.overrides;
        grantFreeItems();
        renderRoom();
        renderFresh();
      }
    } catch {}
  }

  async function loadFromServer() {
    const id = learnerId();
    if (!id || typeof fetch !== 'function') return;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), 3500);
    try {
      const response = await fetch(aynApi(`/api/learners/${encodeURIComponent(id)}/room`), {
        headers: { Accept: 'application/json' },
        signal: controller?.signal
      });
      if (!response.ok) return;
      const data = await response.json();
      if (data?.overrides) overrides = data.overrides;
      if (data?.room && Array.isArray(data.room.owned)) {
        applyServerRoom(data.room);
        saveLocalOnly();
        renderRoom();
        renderFresh();
      }
    } catch {} finally {
      clearTimeout(timer);
    }
  }

  function saveLocalOnly() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }

  /* ---------------- ارتباط با امتیاز ---------------- */

  // آیتم‌های رایگان از اول در حساب هستند و آیتم‌های مرحله‌ای (امتیاز/سطح)
  // لحظه‌ای که شرطشان برسد خودکار آزاد می‌شوند و یک‌بار در «تازه آزاد شد» می‌آیند.
  // آیتم‌های خریدنی هرگز خودکار آزاد نمی‌شوند؛ باید با امتیاز گرفته شوند.
  function grantFreeItems() {
    let changed = false;
    CATALOG.items.forEach((item) => {
      if (state.owned.includes(item.id)) return;
      const rule = ruleOf(item);
      const milestone = rule.type === 'points' || rule.type === 'level';
      const reached = milestone && statusOf(item) === 'available';
      if (rule.type === 'free' || reached) {
        state.owned.push(item.id);
        changed = true;
        if (reached && !state.fresh.includes(item.id) && !state.seen.includes(item.id)) {
          state.fresh = [item.id, ...state.fresh].slice(0, 12);
        }
      }
    });
    if (changed) saveLocalOnly();
  }

  /* ---------------- کمکی ---------------- */

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  let toastTimer = 0;
  function showToast(message) {
    const toast = $('#room-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 3600);
  }

  function refreshAll() {
    refreshPoints();
    grantFreeItems();
    renderRoom();
    renderFresh();
  }

  /* ---------------- رویدادها ---------------- */

  function bind() {
    $('#open-look')?.addEventListener('click', () => openSheet('look'));
    $('#open-decor')?.addEventListener('click', () => openSheet('decor'));
    $('#open-shop')?.addEventListener('click', () => openSheet('shop'));
    $('#sheet-close')?.addEventListener('click', closeSheet);
    $('#preview-close')?.addEventListener('click', closePreview);
    $('#preview-cancel')?.addEventListener('click', closePreview);

    $('#room-overlay')?.addEventListener('click', (event) => {
      if (event.target.id === 'room-overlay') closeSheet();
    });
    $('#preview-overlay')?.addEventListener('click', (event) => {
      if (event.target.id === 'preview-overlay') closePreview();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (!$('#preview-overlay').hidden) closePreview();
      else if (!$('#room-overlay').hidden) closeSheet();
    });

    // ضربه روی نوا: سلام و دست‌تکان دادن
    const robot = $('#room-robot');
    robot?.addEventListener('click', () => {
      if (robot.classList.contains('is-waving')) return;
      robot.classList.add('is-waving');
      const lines = ['نوا می‌گوید: خوشحالم که اینجایی!', 'نوا می‌گوید: اتاقت خیلی قشنگ شده!', 'نوا می‌گوید: بیا با هم درس بخوانیم؟', 'نوا می‌گوید: دوست خوبم، سلام!'];
      showToast(lines[Math.floor(Math.random() * lines.length)]);
      setTimeout(() => robot.classList.remove('is-waving'), 900);
    });
  }

  /* ---------------- راه‌اندازی ---------------- */

  function boot() {
    refreshPoints();
    bind();
    refreshAll();
    loadConfig();
    loadFromServer();
    // امتیاز در همان صفحه هم بالا می‌رود (دیدن درس، آزمون، چالش)؛
    // هر تغییری را با فاصلهٔ کوتاه می‌بینیم تا آیتم تازه همان‌جا باز شود.
    setInterval(() => {
      const before = lifetime;
      const beforeAvailable = available;
      refreshPoints();
      if (lifetime !== before || available !== beforeAvailable) {
        grantFreeItems();
        renderRoom();
        renderFresh();
      }
    }, 2000);
    window.addEventListener('storage', refreshAll);
  }

  window.AynRoom = {
    get state() { return clone(state); },
    refresh: refreshAll,
    openSheet,
    openPreview: (id) => CATALOG.byId[id] && openPreview(CATALOG.byId[id])
  };

  boot();
})();
