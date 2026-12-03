/* اتاق نوا — منطق صفحه
   - ربات نوا با لایه‌های SVG ساخته می‌شود؛ لباس، رنگ بدنه و جزئیات،
     و اکسسوری‌ها واقعاً روی همان تصویر اعمال می‌شوند.
   - هر وسیله آزادانه در اتاق گذاشته می‌شود: با کشیدن (ماوس یا انگشت)
     هر جای اتاق جابه‌جا می‌شود، بزرگ/کوچک و برعکس می‌شود و ذخیره می‌ماند.
   - قیمت‌ها و شرط آزادشدن در nava-room-catalog.js است؛ اگر سرور
     در دسترس باشد خرید و کسر امتیاز همان‌جا هم اعتبارسنجی می‌شود.
*/
(function () {
  'use strict';

  const CATALOG = window.NavaRoomCatalog;
  if (!CATALOG) return;

  const $ = (selector) => document.querySelector(selector);
  const STORAGE_KEY = 'aynRoomConfig';
  const ACCESSORY_SLOTS = ['hat', 'eyes', 'ears', 'neck'];

  // ناحیهٔ مجاز هر وسیله در صحنه (درصد از عرض/ارتفاع صحنه).
  const FLOOR_AREA = { xMin: 5, xMax: 95, yMin: 59, yMax: 96 };
  const WALL_AREA = { xMin: 6, xMax: 94, yMin: 13, yMax: 61 };
  const SCALE_MIN = 0.65;
  const SCALE_MAX = 1.9;

  // جای پیش‌فرض هر وسیله تا اتاق از اول خالی نباشد.
  const DEFAULT_SPOT = {
    rug: { x: 50, y: 82, s: 1.2 },
    desk: { x: 79, y: 88, s: 1 },
    chair: { x: 22, y: 88, s: 1 },
    bed: { x: 21, y: 86, s: 1 },
    lamp: { x: 92, y: 73, s: 1 },
    shelf: { x: 15, y: 72, s: 1 },
    sofa: { x: 79, y: 84, s: 1 },
    beanbag: { x: 52, y: 93, s: 1 },
    plant: { x: 9, y: 88, s: 1 },
    painting: { x: 66, y: 47, s: 1 },
    garland: { x: 50, y: 31, s: 1 },
    neon: { x: 33, y: 43, s: 1 },
    poster: { x: 50, y: 39, s: 1 }
  };

  const DEFAULT_STATE = {
    owned: [],
    equipped: { clothing: 'cloth-everyday', color: 'color-classic', detail: '', accessories: { hat: '', eyes: '', ears: '', neck: '' } },
    placed: [
      { id: 'furn-rug', x: 50, y: 82, s: 1.2, f: 0 },
      { id: 'furn-desk', x: 79, y: 88, s: 1, f: 0 },
      { id: 'furn-plant', x: 9, y: 88, s: 1, f: 0 }
    ],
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
  let selectedId = '';
  let drag = null;

  /* ---------------- ذخیره‌سازی ---------------- */

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function isWallItem(item) {
    return item.cat === 'decor';
  }

  function isFurniture(item) {
    return item.cat === 'furniture' || item.cat === 'decor';
  }

  function areaFor(item) {
    return isWallItem(item) ? WALL_AREA : FLOOR_AREA;
  }

  // ورودی ذخیره‌شده ممکن است قدیمی یا دستکاری‌شده باشد؛ فقط شناسه‌ها و
  // مختصات سالم نگه داشته می‌شوند تا چیزی خراب نشود.
  function sanitizePlaced(entry) {
    const item = CATALOG.byId[entry?.id];
    if (!item || !isFurniture(item)) return null;
    const area = areaFor(item);
    const spot = DEFAULT_SPOT[item.look.style] || { x: 50, y: 80, s: 1 };
    return {
      id: item.id,
      x: clamp(Number(entry.x) || spot.x, area.xMin, area.xMax),
      y: clamp(Number(entry.y) || spot.y, area.yMin, area.yMax),
      s: clamp(Number(entry.s) || spot.s, SCALE_MIN, SCALE_MAX),
      f: entry.f ? 1 : 0
    };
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

    if (Array.isArray(saved.placed)) {
      const seen = [];
      base.placed = saved.placed.map(sanitizePlaced).filter((entry) => {
        if (!entry || seen.includes(entry.id)) return false;
        seen.push(entry.id);
        return true;
      });
    } else if (saved.slots && typeof saved.slots === 'object') {
      // نسخهٔ قدیمی (جای ثابت) → چیدمان آزاد
      base.placed = [];
      Object.entries(saved.slots).forEach(([, id], index) => {
        const entry = sanitizePlaced({ id, x: 24 + index * 13, y: 80 });
        if (entry && !base.placed.some((placed) => placed.id === entry.id)) base.placed.push(entry);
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
    if (state.spent > lifetime) state.spent = lifetime;
    available = Math.max(0, lifetime - state.spent);
  }

  function ruleOf(item) {
    return { ...item.unlock, ...(overrides[item.id] || {}) };
  }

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
    return 'قفل‌شده';
  }

  function statusClass(item) {
    const status = statusOf(item);
    return status === 'locked' ? 'locked' : status;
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
          <path d="M74 150h52v34c0 10-8 18-18 18h-16c-10 0-18-8-18-18z" fill="${look.accent}" opacity=".94"/>
          <path d="M76 170h48v6h-48z" fill="#ffffff" opacity=".55"/>
          <path d="M76 184h48v4h-48z" fill="#ffffff" opacity=".32"/>
          <rect x="84" y="198" width="32" height="14" rx="7" fill="${look.accent}"/>
          <path d="M72 150h10v52h-10z" fill="#ffffff" opacity=".18"/>
        </g>`;
      case 'formal':
        return `<g>
          <path d="M70 148h60v64h-60z" fill="${look.accent}"/>
          <path d="M70 148h60v64h-60z" fill="#ffffff" opacity=".16"/>
          <path d="M88 148 100 168 112 148z" fill="#ffffff"/>
          <path d="M96 166h8l4 30-8 12-8-12z" fill="#0f1e3f"/>
          <circle cx="100" cy="198" r="3" fill="#ffffff" opacity=".85"/>
          <path d="M70 176h60v4h-60z" fill="#0f1e3f" opacity=".25"/>
        </g>`;
      case 'space':
        return `<g>
          <path d="M68 140h64v78h-64z" fill="#eef7ff" opacity=".97"/>
          <path d="M68 176h64v24h-64z" fill="${look.accent}" opacity=".88"/>
          <circle cx="100" cy="162" r="11" fill="none" stroke="${look.glow}" stroke-width="3"/>
          <circle cx="100" cy="162" r="4" fill="${look.glow}"/>
          <rect x="76" y="140" width="10" height="78" fill="#ffffff" opacity=".5"/>
          <rect x="78" y="208" width="44" height="10" rx="5" fill="#c9d9e8"/>
          <circle cx="86" cy="150" r="2" fill="#ffffff" opacity=".8"/>
        </g>`;
      case 'fantasy':
        return `<g>
          <path d="M77 150h46v58h-46z" fill="${look.accent}" opacity=".92"/>
          <path d="M74 148 56 240 84 208z" fill="${look.accent}" opacity=".6"/>
          <path d="M126 148 144 240 116 208z" fill="${look.accent}" opacity=".6"/>
          <path d="M56 240 84 208 84 214 66 240z" fill="#ffffff" opacity=".16"/>
          <circle cx="100" cy="176" r="10" fill="${look.glow}" opacity=".85"/>
          <circle cx="100" cy="176" r="4.5" fill="#ffffff"/>
        </g>`;
      case 'festive':
        return `<g>
          <path d="M74 150h52v50c0 6-5 10-11 10h-30c-6 0-11-4-11-10z" fill="${look.accent}" opacity=".93"/>
          <path d="M76 150 86 168 96 156 106 168 116 156 124 150z" fill="#ffffff" opacity=".68"/>
          <circle cx="88" cy="190" r="3.6" fill="#ffe9a8"/>
          <circle cx="112" cy="194" r="3" fill="#ffffff"/>
          <circle cx="100" cy="182" r="3.4" fill="#ffd166"/>
          <circle cx="100" cy="202" r="2.6" fill="#ffffff" opacity=".8"/>
        </g>`;
      default: // tee
        return `<g>
          <path d="M72 150h56v56c0 7-5 12-12 12h-32c-7 0-12-5-12-12z" fill="${look.accent}" opacity=".92"/>
          <path d="M88 150h24v10a12 12 0 0 0-24 0z" fill="${dark}" opacity=".32"/>
          <path d="M96 168h8v34h-8z" fill="#ffffff" opacity=".34"/>
          <path d="M72 150h56v56c0 7-5 12-12 12h-32c-7 0-12-5-12-12z" fill="#ffffff" opacity=".14"/>
        </g>`;
    }
  }

  function accessoryLayer(style, look) {
    if (style === 'cap') {
      return `<g><path d="M60 46c0-17 18-26 40-26s40 9 40 26z" fill="${look.accent}"/><path d="M140 46h30c4 0 6 3 4 7-16 3-30 1-34-2z" fill="${look.accent}"/><path d="M60 46c0-17 18-26 40-26s40 9 40 26z" fill="#ffffff" opacity=".16"/><rect x="58" y="40" width="84" height="6" rx="3" fill="${look.glow}" opacity=".85"/></g>`;
    }
    if (style === 'headband') {
      return `<g><rect x="48" y="38" width="104" height="13" rx="6.5" fill="${look.accent}"/><rect x="48" y="38" width="104" height="4" rx="2" fill="#ffffff" opacity=".35"/><circle cx="100" cy="44.5" r="5" fill="#ffffff" opacity=".85"/></g>`;
    }
    if (style === 'crown') {
      return `<g><path d="M66 40 78 8 90 28 100 0 110 28 122 8 134 40z" fill="#f7ce55" stroke="#d9a441" stroke-width="2" stroke-linejoin="round"/><path d="M78 8 100 28 122 8" fill="none" stroke="#fff5cc" stroke-width="1.6" opacity=".8"/><circle cx="100" cy="24" r="4" fill="#ff8fb8"/></g>`;
    }
    if (style === 'glasses') {
      return `<g><rect x="66" y="68" width="68" height="26" rx="12" fill="#222b40" opacity=".9"/><rect x="66" y="68" width="68" height="6" rx="3" fill="#ffffff" opacity=".18"/><rect x="71" y="74" width="24" height="14" rx="6" fill="${look.glow}" opacity=".42"/><rect x="105" y="74" width="24" height="14" rx="6" fill="${look.glow}" opacity=".42"/><path d="M60 74h8" stroke="#222b40" stroke-width="5"/><path d="M132 74h8" stroke="#222b40" stroke-width="5"/><path d="M72 74h6" stroke="#ffffff" stroke-width="2" opacity=".4"/></g>`;
    }
    if (style === 'headphones') {
      return `<g><path d="M46 56a54 60 0 0 0 108 0" fill="none" stroke="#222b40" stroke-width="9"/><rect x="28" y="60" width="22" height="40" rx="10" fill="#222b40"/><rect x="150" y="60" width="22" height="40" rx="10" fill="#222b40"/><rect x="33" y="67" width="12" height="26" rx="6" fill="${look.accent}"/><rect x="155" y="67" width="12" height="26" rx="6" fill="${look.accent}"/></g>`;
    }
    if (style === 'scarf') {
      return `<g><rect x="68" y="122" width="64" height="15" rx="7.5" fill="${look.accent}"/><path d="M118 135h14l5 44-17 6z" fill="${look.accent}" opacity=".9"/><rect x="68" y="122" width="64" height="4.5" rx="2.2" fill="#ffffff" opacity=".32"/><path d="M82 130h8v13h-8z" fill="#ffffff" opacity=".22"/></g>`;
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
    const bodyId = uniqueId('rb-body-');
    const glassId = uniqueId('rb-glass-');
    const eyeId = uniqueId('rb-eye-');
    const glowId = uniqueId('rb-glow-');
    const specId = uniqueId('rb-spec-');
    const accs = look.accessories || {};
    const hatItem = CATALOG.byId[accs.hat];
    const eyesItem = CATALOG.byId[accs.eyes];
    const earsItem = CATALOG.byId[accs.ears];
    const neckItem = CATALOG.byId[accs.neck];

    return `<svg viewBox="0 0 200 258" role="img" aria-label="ربات نوا" ${extra}>
      <defs>
        <linearGradient id="${bodyId}" x1=".18" y1="0" x2=".7" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="${look.body}"/><stop offset=".82" stop-color="${look.body2}"/><stop offset="1" stop-color="${look.body2}"/>
        </linearGradient>
        <linearGradient id="${glassId}" x1=".2" y1="0" x2=".8" y2="1">
          <stop offset="0" stop-color="#2c3a58"/><stop offset=".45" stop-color="#131c2e"/><stop offset="1" stop-color="#070c17"/>
        </linearGradient>
        <radialGradient id="${eyeId}" cx=".4" cy=".3" r=".8">
          <stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="${look.glow}"/><stop offset="1" stop-color="${look.accent}"/>
        </radialGradient>
        <radialGradient id="${glowId}" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="${look.glow}"/><stop offset="1" stop-color="${look.glow}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="${specId}" cx=".42" cy=".36" r=".55">
          <stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".55" stop-color="#ffffff" stop-opacity=".28"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <!-- سایهٔ تماس -->
      <ellipse cx="76" cy="249" rx="20" ry="3.4" fill="#0f1e3f" opacity=".22"/>
      <ellipse cx="124" cy="249" rx="20" ry="3.4" fill="#0f1e3f" opacity=".22"/>

      <!-- پاها و کفش‌ها -->
      <rect x="78" y="206" width="18" height="32" rx="9" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width=".8" stroke-opacity=".55"/>
      <rect x="104" y="206" width="18" height="32" rx="9" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width=".8" stroke-opacity=".55"/>
      <rect x="80" y="214" width="14" height="4" rx="2" fill="#1b2740" opacity=".35"/>
      <rect x="106" y="214" width="14" height="4" rx="2" fill="#1b2740" opacity=".35"/>
      <path d="M72 236h30v8a6 6 0 0 1-6 6h-12a12 12 0 0 1-12-12z" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width=".8" stroke-opacity=".6"/>
      <path d="M98 236h30v2a12 12 0 0 1-12 12h-12a6 6 0 0 1-6-6z" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width=".8" stroke-opacity=".6"/>
      <rect x="72" y="243" width="30" height="5" rx="2.5" fill="${look.accent}"/>
      <rect x="98" y="243" width="30" height="5" rx="2.5" fill="${look.accent}"/>
      <rect x="76" y="244.4" width="20" height="1.8" rx=".9" fill="${look.glow}" opacity=".9"/>
      <rect x="102" y="244.4" width="20" height="1.8" rx=".9" fill="${look.glow}" opacity=".9"/>

      <!-- بازوها -->
      <rect x="42" y="152" width="17" height="46" rx="8.5" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width=".8" stroke-opacity=".55"/>
      <rect x="141" y="152" width="17" height="46" rx="8.5" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width=".8" stroke-opacity=".55"/>
      <rect x="44" y="158" width="4" height="22" rx="2" fill="#ffffff" opacity=".5"/>
      <rect x="143" y="158" width="4" height="22" rx="2" fill="#ffffff" opacity=".5"/>
      <rect x="42" y="192" width="17" height="10" rx="5" fill="#1b2740"/>
      <rect x="141" y="192" width="17" height="10" rx="5" fill="#1b2740"/>
      <circle cx="50" cy="203" r="10.5" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width=".9" stroke-opacity=".6"/>
      <circle cx="150" cy="203" r="10.5" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width=".9" stroke-opacity=".6"/>
      <path d="M44 202h12M44 206h12M144 202h12M144 206h12" stroke="#1b2740" stroke-width="1.1" opacity=".35"/>
      <circle cx="50" cy="152" r="11" fill="#22314f"/>
      <circle cx="150" cy="152" r="11" fill="#22314f"/>
      <circle cx="50" cy="152" r="6" fill="${look.accent}" opacity=".85"/>
      <circle cx="150" cy="152" r="6" fill="${look.accent}" opacity=".85"/>

      <!-- بدن -->
      <rect x="58" y="138" width="84" height="74" rx="30" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width=".9" stroke-opacity=".5"/>
      <path d="M68 150c8-10 24-14 40-13 9 .5 17 3 23 7-10 1-18 4-25 9-14 10-28 8-38 6z" fill="#ffffff" opacity=".62"/>
      <path d="M60 186h80" stroke="#1b2740" stroke-width="1" opacity=".16"/>
      <circle cx="100" cy="172" r="14" fill="#16223a"/>
      <circle cx="100" cy="172" r="14" fill="none" stroke="${look.accent}" stroke-width="2.4"/>
      <circle cx="100" cy="172" r="10.4" fill="none" stroke="${look.accent}" stroke-width=".8" opacity=".55"/>
      <text x="100" y="178.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" font-weight="700" fill="${look.glow}">N</text>
      <rect x="86" y="196" width="28" height="4.6" rx="2.3" fill="${look.accent}" opacity=".85"/>
      <rect x="89" y="197.3" width="22" height="1.6" rx=".8" fill="${look.glow}"/>
      ${clothingLayer(look.clothing, look)}

      <!-- گردن -->
      <rect x="92" y="126" width="16" height="14" rx="6" fill="#1b2740"/>
      <rect x="94" y="129" width="12" height="2" rx="1" fill="${look.accent}" opacity=".8"/>

      <!-- گوشی‌های کناری -->
      <rect x="33" y="72" width="17" height="44" rx="8.5" fill="#22314f"/>
      <rect x="150" y="72" width="17" height="44" rx="8.5" fill="#22314f"/>
      <rect x="36" y="78" width="6.5" height="30" rx="3.2" fill="${look.accent}"/>
      <rect x="157.5" y="78" width="6.5" height="30" rx="3.2" fill="${look.accent}"/>
      <rect x="37.2" y="82" width="4" height="22" rx="2" fill="${look.glow}" opacity=".75"/>
      <rect x="158.8" y="82" width="4" height="22" rx="2" fill="${look.glow}" opacity=".75"/>

      <!-- سر و ویزور -->
      <rect x="46" y="34" width="108" height="98" rx="42" fill="url(#${bodyId})" stroke="${look.body2}" stroke-width=".9" stroke-opacity=".45"/>
      <rect x="46" y="34" width="108" height="98" rx="42" fill="url(#${specId})" opacity=".32"/>
      <path d="M56 44c10-7 26-9 44-8-16 0-30 4-40 12-2 2-5 3-6 1z" fill="#ffffff" opacity=".75"/>
      <path d="M50 108c6 12 20 20 38 22-16 2-30-4-38-16z" fill="#ffffff" opacity=".18"/>
      <rect x="60" y="54" width="80" height="60" rx="26" fill="url(#${glassId})"/>
      <rect x="60" y="54" width="80" height="60" rx="26" fill="none" stroke="#3b4c72" stroke-width="1" opacity=".8"/>
      <path d="M66 60 112 54" stroke="#ffffff" stroke-width="2.4" opacity=".16"/>
      <path d="M128 96c-8 10-22 12-34 8" stroke="${look.accent}" stroke-width="1.2" fill="none" opacity=".35"/>
      <ellipse cx="82" cy="64" rx="26" ry="9" fill="#ffffff" opacity=".09"/>
      <g class="rb-eyes">
        <circle cx="88" cy="81" r="13" fill="url(#${eyeId})"/>
        <circle cx="112" cy="81" r="13" fill="url(#${eyeId})"/>
        <circle class="rb-pupil" cx="88" cy="82" r="6" fill="#0b1424"/>
        <circle class="rb-pupil" cx="112" cy="82" r="6" fill="#0b1424"/>
        <circle cx="84" cy="76" r="3.6" fill="#ffffff" opacity=".95"/>
        <circle cx="108" cy="76" r="3.6" fill="#ffffff" opacity=".95"/>
        <circle cx="91" cy="86" r="2" fill="#ffffff" opacity=".5"/>
        <circle cx="115" cy="86" r="2" fill="#ffffff" opacity=".5"/>
      </g>
      <g fill="none" stroke="${look.accent}" stroke-width="2.2" stroke-linecap="round" opacity=".85">
        <path d="M79 63c3-2.4 7-3 11-1"/>
        <path d="M103 62c4-1.6 8-1 11 1.4"/>
      </g>
      <path d="M92 96c3.4 5 12.6 5 16 0" stroke="${look.glow}" stroke-width="3.4" fill="none" stroke-linecap="round"/>

      <!-- تیغهٔ بالای سر -->
      <path d="M92 38c-5-13-2-23 8-27 9 5 10 15 8 29z" fill="${look.accent}"/>
      <path d="M97 36c-3-10-1-17 5-20 5 4 5 11 2 19z" fill="#ffffff" opacity=".45"/>
      <circle class="rb-antenna" cx="100" cy="12" r="5.5" fill="url(#${glowId})"/>
      <circle cx="100" cy="12" r="2.4" fill="#ffffff" opacity=".9"/>

      ${neckItem ? accessoryLayer(neckItem.look.style, look) : ''}
      ${eyesItem ? accessoryLayer(eyesItem.look.style, look) : ''}
      ${earsItem ? accessoryLayer(earsItem.look.style, look) : ''}
      ${hatItem ? accessoryLayer(hatItem.look.style, look) : ''}
    </svg>`;
  }

  /* ---------------- تصویر وسایل اتاق ---------------- */

  const WOOD = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e8c79b"/><stop offset=".45" stop-color="#d3ab7c"/><stop offset="1" stop-color="#b58a5d"/>
    </linearGradient>`;

  // هر طرح: viewBox، عرض پایه (درصد از عرض صحنه) و بدنهٔ SVG.
  const ART = {
    rug: {
      vb: '0 0 340 170', w: 34,
      svg: (u) => `<defs>
          <linearGradient id="rg${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a6e2f5"/><stop offset=".5" stop-color="#7acbe5"/><stop offset="1" stop-color="#57a8c6"/></linearGradient>
          <radialGradient id="rg2${u}" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#f2fdff"/><stop offset="1" stop-color="#bfeaf8"/></radialGradient>
        </defs>
        <ellipse cx="170" cy="146" rx="158" ry="16" fill="#0f1e3f" opacity=".14"/>
        <ellipse cx="170" cy="104" rx="158" ry="54" fill="url(#rg${u})"/>
        <ellipse cx="170" cy="104" rx="158" ry="54" fill="none" stroke="#ffffff" stroke-width="3" opacity=".45"/>
        <ellipse cx="170" cy="104" rx="126" ry="40" fill="none" stroke="#eafcff" stroke-width="3" opacity=".55"/>
        <ellipse cx="170" cy="104" rx="92" ry="28" fill="url(#rg2${u})"/>
        <ellipse cx="170" cy="104" rx="92" ry="28" fill="none" stroke="#8fd6ee" stroke-width="2" opacity=".8"/>
        <path d="M170 82 182 96 170 122 158 96z" fill="#5aa9c7" opacity=".8"/>
        <path d="M170 88 178 97 170 114 162 97z" fill="#e8fbff" opacity=".9"/>
        <g stroke="#eafcff" stroke-width="2.4" opacity=".7">
          <path d="M62 84v34M74 79v44M86 76v50M98 75v52M110 76v50M122 79v44M134 84v34M146 90v22M194 90v22M206 84v34M218 79v44M230 76v50M242 75v52M254 76v50M266 79v44M278 84v34"/>
        </g>`
    },
    desk: {
      vb: '0 0 240 190', w: 17,
      svg: (u) => `<defs>${WOOD(`dw${u}`)}
          <linearGradient id="ds${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4b72"/><stop offset="1" stop-color="#1c2740"/></linearGradient>
          <linearGradient id="scr${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a8e6fb"/><stop offset="1" stop-color="#3f8fb5"/></linearGradient>
        </defs>
        <ellipse cx="120" cy="184" rx="104" ry="9" fill="#0f1e3f" opacity=".18"/>
        <rect x="18" y="108" width="204" height="15" rx="6" fill="url(#dw${u})"/>
        <rect x="18" y="108" width="204" height="5" rx="2.5" fill="#ffffff" opacity=".35"/>
        <rect x="32" y="123" width="13" height="60" rx="4" fill="#b58a5d"/>
        <rect x="195" y="123" width="13" height="60" rx="4" fill="#b58a5d"/>
        <rect x="32" y="123" width="4" height="60" fill="#ffffff" opacity=".16"/>
        <rect x="195" y="123" width="4" height="60" fill="#ffffff" opacity=".16"/>
        <rect x="36" y="147" width="168" height="7" rx="3" fill="#c69f73"/>
        <!-- لپ‌تاپ -->
        <path d="M96 62h66l10 46h-76z" fill="url(#ds${u})"/>
        <path d="M102 68h48l6 29h-54z" fill="url(#scr${u})" opacity=".9"/>
        <path d="M102 68h20l-4 29h-14z" fill="#ffffff" opacity=".28"/>
        <path d="M92 108h74l8 8h-82z" fill="#cdd8e4"/>
        <path d="M96 110h60" stroke="#ffffff" stroke-width="2" opacity=".5"/>
        <!-- ماگ -->
        <rect x="54" y="88" width="20" height="20" rx="4" fill="#f4f8fb"/>
        <rect x="50" y="88" width="28" height="6" rx="3" fill="#e2edf5"/>
        <path d="M66 88v-6a6 6 0 0 0-12 0" fill="none" stroke="#d5e3ec" stroke-width="2.6"/>
        <ellipse cx="64" cy="88" rx="8" ry="2.4" fill="#b07a4e" opacity=".7"/>
        <!-- دفتر -->
        <rect x="176" y="96" width="34" height="12" rx="3" fill="#59bfdf" transform="rotate(-6 193 102)"/>
        <rect x="180" y="96" width="26" height="3" rx="1.5" fill="#ffffff" opacity=".6" transform="rotate(-6 193 102)"/>`
    },
    chair: {
      vb: '0 0 120 180', w: 8.6,
      svg: (u) => `<defs>${WOOD(`cw${u}`)}
          <linearGradient id="cf${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#73cfe8"/><stop offset="1" stop-color="#3d8faf"/></linearGradient>
        </defs>
        <ellipse cx="60" cy="174" rx="46" ry="7" fill="#0f1e3f" opacity=".2"/>
        <rect x="26" y="16" width="68" height="52" rx="16" fill="url(#cf${u})"/>
        <rect x="32" y="22" width="56" height="20" rx="9" fill="#a8e6fb" opacity=".6"/>
        <rect x="20" y="68" width="80" height="14" rx="6" fill="url(#cf${u})"/>
        <rect x="20" y="68" width="80" height="4" rx="2" fill="#ffffff" opacity=".35"/>
        <rect x="26" y="80" width="68" height="18" rx="8" fill="#4ba3c2"/>
        <rect x="26" y="80" width="68" height="5" rx="2.5" fill="#ffffff" opacity=".25"/>
        <rect x="28" y="98" width="10" height="10" rx="3" fill="url(#cw${u})"/>
        <rect x="82" y="98" width="10" height="10" rx="3" fill="url(#cw${u})"/>
        <rect x="30" y="106" width="8" height="62" rx="3" fill="url(#cw${u})"/>
        <rect x="82" y="106" width="8" height="62" rx="3" fill="url(#cw${u})"/>
        <rect x="30" y="106" width="2.4" height="62" fill="#ffffff" opacity=".28"/>`
    },
    bed: {
      vb: '0 0 340 170', w: 27,
      svg: (u) => `<defs>${WOOD(`bw${u}`)}
          <linearGradient id="bl${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe9f7"/><stop offset="1" stop-color="#7cc6e0"/></linearGradient>
          <linearGradient id="bm${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e3edf5"/></linearGradient>
        </defs>
        <ellipse cx="170" cy="164" rx="150" ry="9" fill="#0f1e3f" opacity=".16"/>
        <rect x="18" y="86" width="300" height="48" rx="10" fill="url(#bm${u})"/>
        <rect x="18" y="118" width="300" height="24" rx="9" fill="#9fb3cd"/>
        <rect x="26" y="94" width="96" height="34" rx="12" fill="#ffffff"/>
        <rect x="26" y="94" width="96" height="12" rx="6" fill="#eef6fc"/>
        <rect x="134" y="88" width="176" height="60" rx="10" fill="url(#bl${u})"/>
        <rect x="134" y="88" width="176" height="16" rx="8" fill="#ffffff" opacity=".28"/>
        <path d="M150 108h142M150 120h142M150 132h142" stroke="#ffffff" stroke-width="2" opacity=".25"/>
        <rect x="20" y="52" width="20" height="88" rx="7" fill="url(#bw${u})"/>
        <rect x="20" y="52" width="6" height="88" fill="#ffffff" opacity=".25"/>
        <rect x="300" y="66" width="18" height="74" rx="7" fill="url(#bw${u})"/>
        <rect x="34" y="96" width="10" height="10" rx="3" fill="#b58a5d"/>
        <rect x="292" y="98" width="10" height="10" rx="3" fill="#b58a5d"/>`
    },
    lamp: {
      vb: '0 0 130 240', w: 7.6,
      svg: (u) => `<defs>
          <linearGradient id="lp${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd1e9"/><stop offset="1" stop-color="#3d8faf"/></linearGradient>
          <radialGradient id="lg${u}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6cf" stop-opacity=".95"/><stop offset=".55" stop-color="#ffe9a8" stop-opacity=".45"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
        </defs>
        <ellipse cx="65" cy="232" rx="46" ry="7" fill="#0f1e3f" opacity=".2"/>
        <ellipse cx="65" cy="222" rx="34" ry="10" fill="#d7c9a8"/>
        <ellipse cx="65" cy="220" rx="34" ry="10" fill="#e8dcc0"/>
        <rect x="61" y="74" width="8" height="148" fill="#c9b894"/>
        <rect x="61" y="74" width="3" height="148" fill="#ffffff" opacity=".5"/>
        <path d="M28 38h74l-13 40h-48z" fill="url(#lp${u})"/>
        <path d="M28 38h74l-4 12h-66z" fill="#ffffff" opacity=".3"/>
        <path d="M36 78h58l-4 8h-50z" fill="#eef9ff" opacity=".8"/>
        <circle cx="65" cy="60" r="52" fill="url(#lg${u})"/>`
    },
    shelf: {
      vb: '0 0 160 220', w: 10,
      svg: (u) => `<defs>${WOOD(`sw${u}`)}</defs>
        <ellipse cx="80" cy="214" rx="62" ry="6" fill="#0f1e3f" opacity=".18"/>
        <rect x="14" y="18" width="132" height="190" rx="10" fill="url(#sw${u})"/>
        <rect x="20" y="24" width="120" height="178" rx="6" fill="#f7fcff"/>
        <rect x="20" y="86" width="120" height="6" fill="url(#sw${u})" opacity=".55"/>
        <rect x="20" y="146" width="120" height="6" fill="url(#sw${u})" opacity=".55"/>
        <!-- کتاب‌های طبقهٔ اول -->
        <rect x="28" y="36" width="10" height="48" rx="1.6" fill="#2c6f8c"/>
        <rect x="40" y="40" width="9" height="44" rx="1.6" fill="#59bfdf"/>
        <rect x="51" y="34" width="11" height="50" rx="1.6" fill="#8fd6ee"/>
        <rect x="64" y="44" width="8" height="40" rx="1.6" fill="#3d8faf"/>
        <rect x="78" y="38" width="10" height="46" rx="1.6" fill="#bfe9f7"/>
        <!-- گلدان کوچک طبقهٔ دوم -->
        <rect x="96" y="112" width="22" height="24" rx="4" fill="#c58a63"/>
        <path d="M107 112c-1-12-8-16-14-14 1 12 6 15 14 14z" fill="#4fa87a"/>
        <path d="M107 112c-6-14-15-15-20-11 3 11 10 13 20 11z" fill="#58b183"/>
        <path d="M107 112c2-14 9-16 13-13-2 12-6 14-13 13z" fill="#6bc08f"/>
        <!-- طبقهٔ سوم -->
        <rect x="30" y="96" width="40" height="8" rx="2" fill="#e4eef6"/>
        <rect x="30" y="104" width="40" height="6" rx="2" fill="#cfe0ec"/>
        <rect x="30" y="156" width="46" height="16" rx="3" fill="#f0e2c8"/>
        <circle cx="53" cy="164" r="6" fill="#d9a441" opacity=".75"/>`
    },
    sofa: {
      vb: '0 0 280 160', w: 21,
      svg: (u) => `<defs>
          <linearGradient id="sf${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6cc7e2"/><stop offset="1" stop-color="#317e9e"/></linearGradient>
          <linearGradient id="sc${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ee2f4"/><stop offset="1" stop-color="#5eb4d2"/></linearGradient>
        </defs>
        <ellipse cx="140" cy="152" rx="124" ry="7" fill="#0f1e3f" opacity=".18"/>
        <rect x="18" y="48" width="244" height="72" rx="20" fill="url(#sf${u})"/>
        <rect x="34" y="26" width="212" height="42" rx="16" fill="#4b93b3"/>
        <rect x="34" y="30" width="212" height="10" rx="5" fill="#ffffff" opacity=".2"/>
        <rect x="30" y="66" width="86" height="36" rx="12" fill="url(#sc${u})"/>
        <rect x="122" y="66" width="86" height="36" rx="12" fill="url(#sc${u})"/>
        <rect x="30" y="66" width="86" height="8" rx="4" fill="#ffffff" opacity=".22"/>
        <rect x="122" y="66" width="86" height="8" rx="4" fill="#ffffff" opacity=".22"/>
        <rect x="18" y="100" width="244" height="24" rx="10" fill="#2b6f8d"/>
        <rect x="18" y="100" width="244" height="6" rx="3" fill="#000000" opacity=".14"/>
        <rect x="26" y="122" width="14" height="14" rx="4" fill="#b58a5d"/>
        <rect x="240" y="122" width="14" height="14" rx="4" fill="#b58a5d"/>
        <rect x="214" y="74" width="30" height="26" rx="9" fill="#fbd9e6" transform="rotate(8 229 87)"/>
        <rect x="214" y="74" width="30" height="8" rx="4" fill="#ffffff" opacity=".45" transform="rotate(8 229 87)"/>`
    },
    beanbag: {
      vb: '0 0 170 130', w: 11,
      svg: (u) => `<defs>
          <radialGradient id="bb${u}" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#ffe4ee"/><stop offset=".55" stop-color="#f7c2d5"/><stop offset="1" stop-color="#d995ab"/></radialGradient>
        </defs>
        <ellipse cx="85" cy="120" rx="72" ry="7" fill="#0f1e3f" opacity=".16"/>
        <path d="M16 86c0-34 26-56 69-56 43 0 69 22 69 56 0 16-12 26-30 26H46c-18 0-30-10-30-26z" fill="url(#bb${u})"/>
        <path d="M30 80c4-22 24-38 55-38 16 0 30 5 40 14-15-4-28-2-40 6-16 11-36 13-55 18z" fill="#ffffff" opacity=".5"/>
        <ellipse cx="85" cy="108" rx="52" ry="9" fill="#000000" opacity=".08"/>`
    },
    plant: {
      vb: '0 0 130 190', w: 8,
      svg: (u) => `<defs>
          <linearGradient id="pt${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d4916b"/><stop offset=".4" stop-color="#e6ad86"/><stop offset="1" stop-color="#b87350"/></linearGradient>
        </defs>
        <ellipse cx="65" cy="184" rx="40" ry="5.5" fill="#0f1e3f" opacity=".18"/>
        <path d="M36 124h58l-8 58h-42z" fill="url(#pt${u})"/>
        <path d="M36 124h58l-3 10h-52z" fill="#eec8a8"/>
        <rect x="32" y="116" width="66" height="12" rx="4" fill="#d9a47f"/>
        <rect x="32" y="116" width="66" height="4" rx="2" fill="#ffffff" opacity=".35"/>
        <path d="M65 116c-2-30-20-38-30-33 3 28 13 33 30 33z" fill="#4fa87a"/>
        <path d="M65 116c3-38 23-43 33-35-6 30-15 35-33 35z" fill="#6bc08f"/>
        <path d="M65 116c-1-25 5-48 13-56 4 23 2 41-13 56z" fill="#3f9468"/>
        <path d="M65 116c-8-18-20-24-26-20 4 16 14 20 26 20z" fill="#5db383"/>
        <path d="M52 96c-2-14-10-20-17-18 2 14 8 18 17 18z" fill="#3f9468" opacity=".65"/>`
    },
    painting: {
      vb: '0 0 190 156', w: 13.5,
      svg: (u) => `<defs>
          <linearGradient id="pf${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0d6ae"/><stop offset=".5" stop-color="#d5ab7c"/><stop offset="1" stop-color="#b58a5d"/></linearGradient>
          <linearGradient id="ps${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9f8ff"/><stop offset=".62" stop-color="#c8ecfa"/><stop offset="1" stop-color="#eaf6ff"/></linearGradient>
        </defs>
        <rect x="6" y="6" width="178" height="144" rx="6" fill="#0f1e3f" opacity=".16" transform="translate(3 4)"/>
        <rect x="6" y="6" width="178" height="144" rx="6" fill="url(#pf${u})"/>
        <rect x="16" y="16" width="158" height="124" rx="3" fill="url(#ps${u})"/>
        <circle cx="72" cy="62" r="26" fill="#8fd6ee" opacity=".85"/>
        <circle cx="72" cy="62" r="26" fill="none" stroke="#ffffff" stroke-width="2" opacity=".5"/>
        <path d="M16 110 62 66 104 110z" fill="#a8dff1"/>
        <path d="M84 124 122 86 158 124z" fill="#7cc6e0" opacity=".85"/>
        <circle cx="136" cy="46" r="12" fill="#ffdf9e"/>
        <path d="M16 140 74 112 128 140z" fill="#59bfdf" opacity=".45"/>
        <rect x="6" y="6" width="178" height="8" rx="3" fill="#ffffff" opacity=".22"/>
        <rect x="6" y="6" width="8" height="144" rx="3" fill="#000000" opacity=".1"/>`
    },
    garland: {
      vb: '0 0 320 100', w: 38,
      svg: (u) => `<defs>
          <linearGradient id="gc${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfe4ee"/></linearGradient>
        </defs>
        <path d="M4 10c76 62 240 62 312 0" fill="none" stroke="#b9d6e4" stroke-width="2.4"/>
        <g>
          <path d="M40 28 58 28 49 50z" fill="#59bfdf"/><path d="M40 28 58 28 49 33z" fill="#ffffff" opacity=".35"/>
          <path d="M84 44 102 44 93 66z" fill="#f0b6cd"/><path d="M84 44 102 44 93 49z" fill="#ffffff" opacity=".35"/>
          <path d="M128 52 146 52 137 74z" fill="#ffe0a3"/><path d="M128 52 146 52 137 57z" fill="#ffffff" opacity=".35"/>
          <path d="M172 50 190 50 181 72z" fill="#8fd6ee"/><path d="M172 50 190 50 181 55z" fill="#ffffff" opacity=".35"/>
          <path d="M216 40 234 40 225 62z" fill="#b7e4f7"/><path d="M216 40 234 40 225 45z" fill="#ffffff" opacity=".35"/>
          <path d="M260 24 278 24 269 46z" fill="#59bfdf"/><path d="M260 24 278 24 269 29z" fill="#ffffff" opacity=".35"/>
          <path d="M62 34 80 34 71 56z" fill="#ffe0a3"/><path d="M150 58 168 58 159 80z" fill="#f0b6cd"/><path d="M238 46 256 46 247 68z" fill="#ffe0a3"/>
        </g>`
    },
    neon: {
      vb: '0 0 240 120', w: 24,
      svg: (u) => `<defs>
          <filter id="nb${u}" x="-30%" y="-40%" width="160%" height="180%"><feGaussianBlur stdDeviation="4"/></filter>
        </defs>
        <text x="120" y="76" text-anchor="middle" font-family="Arial, sans-serif" font-size="58" font-weight="800" fill="none" stroke="#7fd6ff" stroke-width="4" filter="url(#nb${u})" opacity=".8">NOVA</text>
        <text x="120" y="76" text-anchor="middle" font-family="Arial, sans-serif" font-size="58" font-weight="800" fill="none" stroke="#eafcff" stroke-width="2.2">NOVA</text>
        <text x="120" y="76" text-anchor="middle" font-family="Arial, sans-serif" font-size="58" font-weight="800" fill="none" stroke="#7fd6ff" stroke-width="1.2" opacity=".9">NOVA</text>`
    },
    poster: {
      vb: '0 0 150 190', w: 10.5,
      svg: (u) => `<defs>
          <linearGradient id="po${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#233a63"/><stop offset=".55" stop-color="#101a33"/><stop offset="1" stop-color="#1d2b4c"/></linearGradient>
          <radialGradient id="pg${u}" cx=".4" cy=".32" r=".7"><stop offset="0" stop-color="#8fd6ee" stop-opacity=".7"/><stop offset="1" stop-color="#8fd6ee" stop-opacity="0"/></radialGradient>
        </defs>
        <rect x="4" y="4" width="142" height="182" rx="5" fill="#0f1e3f" opacity=".16"/>
        <rect x="0" y="0" width="142" height="182" rx="5" fill="url(#po${u})"/>
        <rect x="0" y="0" width="142" height="182" rx="5" fill="url(#pg${u})"/>
        <circle cx="44" cy="52" r="20" fill="#59bfdf" opacity=".38"/>
        <circle cx="44" cy="52" r="20" fill="none" stroke="#bfe9f7" stroke-width="1" opacity=".5"/>
        <circle cx="104" cy="40" r="9" fill="#ffe0a3" opacity=".9"/>
        <circle cx="98" cy="140" r="22" fill="#2c6f8c" opacity=".5"/>
        <path d="M10 168 58 96 106 168z" fill="#0f1e3f" opacity=".5"/>
        <path d="M20 168 58 112 96 168z" fill="#3f8fb5" opacity=".45"/>
        <g fill="#ffffff"><circle cx="26" cy="26" r="1.6"/><circle cx="118" cy="96" r="1.4"/><circle cx="72" cy="20" r="1.2"/><circle cx="132" cy="150" r="1.5"/><circle cx="60" cy="150" r="1.2"/><circle cx="16" cy="86" r="1.3"/></g>
        <text x="71" y="172" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" letter-spacing="2" fill="#bfe9f7" opacity=".85">NOVA</text>`
    }
  };

  function itemArt(item) {
    if (item.cat === 'clothing') {
      return robotSvg(resolveLook({ clothing: item.id, accessories: { hat: '', eyes: '', ears: '', neck: '' } }), 'aria-hidden="true"');
    }
    if (item.cat === 'accessory') {
      return robotSvg(resolveLook({ accessories: { [item.look.slot]: item.id } }), 'aria-hidden="true"');
    }
    if (item.cat === 'color') {
      if (item.look.slot === 'detail') return robotSvg(resolveLook({ detail: item.id }), 'aria-hidden="true"');
      return robotSvg(resolveLook({ color: item.id }), 'aria-hidden="true"');
    }
    if (item.cat === 'furniture' || item.cat === 'decor') {
      const art = ART[item.look.style];
      return art ? `<svg viewBox="${art.vb}" aria-hidden="true">${art.svg(uniqueId('i'))}</svg>` : '';
    }
    if (item.cat === 'background') {
      const colors = { day: '#dff2fa', sunset: '#ffc39a', space: '#1e3a5f', forest: '#b9e2cd' };
      return `<svg viewBox="0 0 120 90"><rect width="120" height="90" rx="10" fill="${colors[item.look.style] || '#dff2fa'}"/><rect y="60" width="120" height="30" fill="#0f1e3f" opacity=".16"/><rect y="58" width="120" height="3" fill="#ffffff" opacity=".6"/></svg>`;
    }
    return '';
  }

  /* ---------------- رنگ دیوار و کف ---------------- */

  const WALL_COLORS = [
    { id: 'wall-default', label: 'آبی روشن', value: 'linear-gradient(176deg,#f4fbff 0%,#e3f4fb 52%,#d3eaf5 100%)', swatch: '#e3f5fb' },
    { id: 'wall-cream', label: 'کرم', value: 'linear-gradient(176deg,#fffbf3 0%,#fdf3e3 54%,#f2e6cf 100%)', swatch: '#f7eed8' },
    { id: 'wall-mint', label: 'نعنایی', value: 'linear-gradient(176deg,#f3fdf7 0%,#e4f7ee 54%,#d2ecdd 100%)', swatch: '#dbf2e6' },
    { id: 'wall-lilac', label: 'یاسی', value: 'linear-gradient(176deg,#f8f6ff 0%,#efeafc 54%,#e1daf4 100%)', swatch: '#e8e4f8' },
    { id: 'wall-navy', label: 'سرمه‌ای', value: 'linear-gradient(176deg,#2d4370 0%,#22365e 54%,#17264a 100%)', swatch: '#22365e' }
  ];
  const FLOOR_COLORS = [
    { id: 'floor-default', label: 'آبی خاکستری', value: 'linear-gradient(178deg,#cfe4ee 0%,#bfd9e7 38%,#a8c6d8 100%)', swatch: '#c6dde8' },
    { id: 'floor-wood', label: 'چوب', value: 'linear-gradient(178deg,#e3cba6 0%,#d2b081 40%,#b58f60 100%)', swatch: '#d2b081' },
    { id: 'floor-marble', label: 'سنگ', value: 'linear-gradient(178deg,#f7f9fc 0%,#e8ecf2 40%,#d4dae4 100%)', swatch: '#e5e9ee' },
    { id: 'floor-green', label: 'چمن', value: 'linear-gradient(178deg,#cbe7c5 0%,#b2d8ab 40%,#93bb8c 100%)', swatch: '#b5dbb5' }
  ];

  /* ---------------- رندر صحنه ---------------- */

  function entryOf(id) {
    return state.placed.find((entry) => entry.id === id) || null;
  }

  function depthFactor(entry, item) {
    if (isWallItem(item)) return 1;
    return clamp(0.74 + 0.55 * ((entry.y - FLOOR_AREA.yMin) / (FLOOR_AREA.yMax - FLOOR_AREA.yMin)), 0.72, 1.32);
  }

  function widthOf(entry, item) {
    const art = ART[item.look.style];
    return (art ? art.w : 12) * entry.s * depthFactor(entry, item);
  }

  function stageSize() {
    const stage = $('#room-stage');
    const rect = stage && typeof stage.getBoundingClientRect === 'function' ? stage.getBoundingClientRect() : null;
    return { width: Math.max(1, rect?.width || 1), height: Math.max(1, rect?.height || 1) };
  }

  // موقعیت‌ها در درصد ذخیره می‌شوند ولی روی صفحه با ترنسفورم پیکسلی اعمال
  // می‌شوند؛ این‌طور کشیدن وسیله فقط لایهٔ ترکیب را عوض می‌کند و لگ نمی‌زند.
  function applyEntryStyles(node, entry, item, cachedSize) {
    const wall = isWallItem(item);
    const depth = depthFactor(entry, item);
    const { width, height } = cachedSize || stageSize();
    node.style.setProperty('--tx', `${((entry.x / 100) * width).toFixed(2)}px`);
    node.style.setProperty('--ty', `${((entry.y / 100) * height).toFixed(2)}px`);
    node.style.setProperty('--w', `${widthOf(entry, item).toFixed(2)}%`);
    node.style.setProperty('--sh', (wall ? 0.55 : clamp(0.4 + 0.7 * ((entry.y - FLOOR_AREA.yMin) / (FLOOR_AREA.yMax - FLOOR_AREA.yMin)), 0.4, 1.05)).toFixed(2));
    node.style.setProperty('--depth', clamp(depth - 0.7, 0, 0.7).toFixed(2));
    node.style.setProperty('--flip', entry.f ? '-1' : '1');
    node.style.zIndex = String(wall ? 40 + Math.round(entry.y) : 120 + Math.round((entry.y - 56) * 3));
  }

  // بعد از تغییر اندازهٔ صفحه، درصدها دوباره به پیکسل تبدیل می‌شوند.
  let resizeTimer = 0;
  function scheduleResize() {
    if (resizeTimer) return;
    resizeTimer = setTimeout(() => {
      resizeTimer = 0;
      if (drag) return;
      const host = $('#room-items');
      if (host) host.querySelectorAll('.placed').forEach((node) => {
        const entry = entryOf(node.dataset.item);
        const item = entry ? CATALOG.byId[entry.id] : null;
        if (entry && item) applyEntryStyles(node, entry, item);
      });
      positionToolbar();
    }, 120);
  }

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
    stage.classList.toggle('is-dark-wall', state.wall === 'wall-navy' || state.bg === 'space');

    renderPlaced();
    renderRobot();
    renderHeader();
  }

  function renderPlaced() {
    const host = $('#room-items');
    if (!host) return;
    host.innerHTML = '';
    state.placed.forEach((entry) => {
      const item = CATALOG.byId[entry.id];
      if (!item) return;
      const node = document.createElement('div');
      node.className = 'placed';
      node.dataset.item = entry.id;
      node.setAttribute('role', 'button');
      node.setAttribute('tabindex', '0');
      node.setAttribute('aria-label', `${item.name} — بکش تا جابه‌جا شود`);
      node.innerHTML = `${itemArt(item)}<span class="placed-shadow" aria-hidden="true"></span><span class="placed-handle" aria-hidden="true">⠿</span>`;
      applyEntryStyles(node, entry, item);
      if (entry.id === selectedId) node.classList.add('is-selected');
      node.addEventListener('pointerdown', (event) => startDrag(event, entry, node));
      node.addEventListener('keydown', (event) => {
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        select(entry.id);
        nudge(entry, event.key);
      });
      host.append(node);
    });
    positionToolbar();
  }

  function renderRobot() {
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

  /* ---------------- چیدمان آزاد: انتخاب و کشیدن ---------------- */

  function select(id) {
    selectedId = id || '';
    const host = $('#room-items');
    if (host) {
      host.querySelectorAll('.placed').forEach((node) => {
        node.classList.toggle('is-selected', node.dataset.item === selectedId);
      });
    }
    positionToolbar();
  }

  function positionToolbar(cachedSize) {
    const toolbar = $('#place-toolbar');
    if (!toolbar) return;
    const entry = selectedId ? entryOf(selectedId) : null;
    const item = entry ? CATALOG.byId[entry.id] : null;
    toolbar.hidden = !item;
    if (!item) return;
    $('#place-name').textContent = item.name;
    const rect = cachedSize ? { ...cachedSize } : stageSize();
    const left = clamp((entry.x / 100) * rect.width, 110, Math.max(110, rect.width - 110));
    toolbar.style.left = `${left}px`;
    toolbar.style.bottom = `${clamp(rect.height - (entry.y / 100) * rect.height + 44, 12, Math.max(12, rect.height - 40))}px`;
  }

  function nudge(entry, key) {
    const item = CATALOG.byId[entry.id];
    if (!item) return;
    const area = areaFor(item);
    const step = 1.6;
    if (key === 'ArrowLeft') entry.x = clamp(entry.x - step, area.xMin, area.xMax);
    if (key === 'ArrowRight') entry.x = clamp(entry.x + step, area.xMin, area.xMax);
    if (key === 'ArrowUp') entry.y = clamp(entry.y - step, area.yMin, area.yMax);
    if (key === 'ArrowDown') entry.y = clamp(entry.y + step, area.yMin, area.yMax);
    const node = document.querySelector(`.placed[data-item="${entry.id}"]`);
    if (node) applyEntryStyles(node, entry, item);
    positionToolbar();
    saveState();
  }

  const hasRaf = typeof requestAnimationFrame === 'function';

  function startDrag(event, entry, node) {
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
    const item = CATALOG.byId[entry.id];
    if (!item) return;
    // روی نوار ابزار یا لینک کلیک نشده باشد
    event.preventDefault();
    select(entry.id);
    drag = {
      entry,
      node,
      item,
      size: stageSize(),
      startX: entry.x,
      startY: entry.y,
      startClientX: event.clientX,
      startClientY: event.clientY,
      targetX: entry.x,
      targetY: entry.y,
      currentX: entry.x,
      currentY: entry.y,
      moved: false,
      raf: 0
    };
    node.classList.add('is-dragging');
    try { node.setPointerCapture(event.pointerId); } catch {}
    node.addEventListener('pointermove', onDragMove);
    node.addEventListener('pointerup', endDrag);
    node.addEventListener('pointercancel', endDrag);
    if (hasRaf) follow();
  }

  // دنبال‌کردن نرمِ انگشت/نشانگر: به‌جای چسبیدن خشک، وسیله با کمی وزن
  // و میان‌یابی به هدف می‌رسد؛ همان حسی که بازی‌های کوچک دارند.
  function follow() {
    if (!drag) return;
    const lerp = 0.34;
    drag.currentX += (drag.targetX - drag.currentX) * lerp;
    drag.currentY += (drag.targetY - drag.currentY) * lerp;
    if (Math.abs(drag.targetX - drag.currentX) < 0.04) drag.currentX = drag.targetX;
    if (Math.abs(drag.targetY - drag.currentY) < 0.04) drag.currentY = drag.targetY;
    drag.entry.x = drag.currentX;
    drag.entry.y = drag.currentY;
    applyEntryStyles(drag.node, drag.entry, drag.item, drag.size);
    positionToolbar(drag.size);
    drag.raf = drag.currentX === drag.targetX && drag.currentY === drag.targetY
      ? 0
      : requestAnimationFrame(follow);
  }

  function onDragMove(event) {
    if (!drag) return;
    const dx = ((event.clientX - drag.startClientX) / drag.size.width) * 100;
    const dy = ((event.clientY - drag.startClientY) / drag.size.height) * 100;
    if (Math.abs(dx) + Math.abs(dy) > 0.4) drag.moved = true;
    const area = areaFor(drag.item);
    drag.targetX = clamp(drag.startX + dx, area.xMin, area.xMax);
    drag.targetY = clamp(drag.startY + dy, area.yMin, area.yMax);
    if (!hasRaf) {
      drag.currentX = drag.targetX;
      drag.currentY = drag.targetY;
      drag.entry.x = drag.targetX;
      drag.entry.y = drag.targetY;
      applyEntryStyles(drag.node, drag.entry, drag.item, drag.size);
      positionToolbar(drag.size);
    }
  }

  function endDrag() {
    if (!drag) return;
    const { node, entry, item, raf, currentX, currentY, targetX, targetY } = drag;
    if (raf && hasRaf) cancelAnimationFrame(raf);
    node.classList.remove('is-dragging');
    node.removeEventListener('pointermove', onDragMove);
    node.removeEventListener('pointerup', endDrag);
    node.removeEventListener('pointercancel', endDrag);
    entry.x = targetX;
    entry.y = targetY;
    applyEntryStyles(node, entry, item);
    drag = null;
    saveState();
    positionToolbar();
  }

  function placeItem(item, options = {}) {
    const existing = entryOf(item.id);
    if (existing) {
      select(item.id);
      showToast(`${item.name} در اتاق است؛ همین‌جا می‌توانی جابه‌جایش کنی.`);
      return;
    }
    const area = areaFor(item);
    const spot = DEFAULT_SPOT[item.look.style] || { x: 50, y: 80, s: 1 };
    const entry = {
      id: item.id,
      x: clamp(Number(options.x) || spot.x, area.xMin, area.xMax),
      y: clamp(Number(options.y) || spot.y, area.yMin, area.yMax),
      s: clamp(Number(options.s) || spot.s, SCALE_MIN, SCALE_MAX),
      f: 0
    };
    // اگر جایی که می‌خواهیم بگذاریم اشغال است، کمی کنار می‌رویم.
    let attempts = 0;
    while (state.placed.some((other) => other.id !== entry.id && Math.abs(other.x - entry.x) < 6 && Math.abs(other.y - entry.y) < 5) && attempts < 12) {
      attempts += 1;
      entry.x = clamp(entry.x + (attempts % 2 ? 7 : -7), area.xMin, area.xMax);
      entry.y = clamp(entry.y - (attempts % 3 ? 2 : -2), area.yMin, area.yMax);
    }
    state.placed.push(entry);
    saveState();
    renderPlaced();
    renderSheet();
    select(item.id);
    showToast(`${item.name} در اتاق گذاشته شد؛ با کشیدن هر جایش ببر.`);
    const node = document.querySelector(`.placed[data-item="${entry.id}"]`);
    if (node) {
      node.classList.add('is-new');
      setTimeout(() => node.classList.remove('is-new'), 320);
    }
  }

  function removePlaced(item) {
    const before = state.placed.length;
    state.placed = state.placed.filter((entry) => entry.id !== item.id);
    if (state.placed.length === before) return;
    if (selectedId === item.id) selectedId = '';
    saveState();
    renderPlaced();
    renderSheet();
    showToast(`${item.name} از اتاق برداشته شد.`);
  }

  function updateSelected(action) {
    const entry = selectedId ? entryOf(selectedId) : null;
    if (!entry) return;
    const item = CATALOG.byId[entry.id];
    if (!item) return;
    if (action === 'bigger') entry.s = clamp(entry.s + 0.12, SCALE_MIN, SCALE_MAX);
    if (action === 'smaller') entry.s = clamp(entry.s - 0.12, SCALE_MIN, SCALE_MAX);
    if (action === 'flip') entry.f = entry.f ? 0 : 1;
    if (action === 'remove') {
      removePlaced(item);
      return;
    }
    if (action === 'done') {
      select('');
      showToast('چیدمان ذخیره شد.');
      return;
    }
    const node = document.querySelector(`.placed[data-item="${entry.id}"]`);
    if (node) applyEntryStyles(node, entry, item);
    saveState();
    positionToolbar();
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
    sheetTab = SHEET_CONFIG[mode].tabs[0].id;
    $('#overlay-eyebrow').textContent = SHEET_CONFIG[mode].eyebrow;
    $('#overlay-title').textContent = SHEET_CONFIG[mode].title;
    $('#room-overlay').hidden = false;
    renderSheet();
    $('#sheet-close').focus();
  }

  function closeSheet() {
    $('#room-overlay').hidden = true;
  }

  function renderSheet() {
    if ($('#room-overlay').hidden) return;
    const config = SHEET_CONFIG[sheetMode];
    const tabs = $('#sheet-tabs');
    tabs.innerHTML = '';
    config.tabs.forEach((tab) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `sheet-tab${tab.id === sheetTab ? ' active' : ''}`;
      button.textContent = tab.label;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(tab.id === sheetTab));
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
    if (sheetTab === 'furniture' || sheetTab === 'decor') {
      note.hidden = false;
      note.textContent = 'آیتمی را که داری «بگذار» و بعد در اتاق هرجایش می‌خواهی بکش.';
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
    const badge = document.createElement('span');
    badge.className = `item-badge ${equipped ? 'owned' : statusClass(item)}`;
    badge.textContent = equipped ? 'روی نوا / اتاق' : statusLabel(item);
    card.append(badge);

    const action = document.createElement('button');
    action.type = 'button';
    if (status === 'owned') {
      const placable = item.cat === 'furniture' || item.cat === 'decor';
      action.className = 'item-btn';
      action.textContent = placable ? (equipped ? 'برداشتن' : 'گذاشتن در اتاق') : (equipped ? 'برداشتن' : 'استفاده');
      action.addEventListener('click', () => {
        if (placable) {
          if (equipped) removePlaced(item);
          else placeItem(item);
          return;
        }
        if (equipped) unequip(item);
        else equip(item);
      });
    } else if (status === 'available' || status === 'buyable') {
      action.className = 'item-btn primary';
      action.textContent = rule.type === 'buy' ? 'خرید' : 'دریافت';
      action.addEventListener('click', () => openPreview(item));
    } else {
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
    if (item.cat === 'furniture' || item.cat === 'decor') return Boolean(entryOf(item.id));
    return false;
  }

  /* ---------------- اعمال روی نوا ---------------- */

  function equip(item) {
    if (!state.owned.includes(item.id) && statusOf(item) !== 'available') return;
    if (item.cat === 'furniture' || item.cat === 'decor') {
      placeItem(item);
      return;
    }
    if (item.cat === 'clothing') state.equipped.clothing = item.id;
    else if (item.cat === 'color') {
      if (item.look.slot === 'detail') state.equipped.detail = item.id;
      else state.equipped.color = item.id;
    } else if (item.cat === 'accessory') state.equipped.accessories[item.look.slot] = item.id;
    else if (item.cat === 'background') state.bg = item.id;

    saveState();
    renderRoom();
    renderSheet();
    showToast(`${item.name} اعمال شد.`);
  }

  function unequip(item) {
    if (item.cat === 'furniture' || item.cat === 'decor') {
      removePlaced(item);
      return;
    }
    if (item.cat === 'clothing') {
      if (state.equipped.clothing === item.id) return showToast('حداقل یکی از لباس‌ها باید روی نوا باشد.');
      return;
    }
    if (item.cat === 'background') {
      if (state.bg === item.id) state.bg = 'bg-day';
      else return;
    } else if (item.cat === 'accessory') {
      if (state.equipped.accessories[item.look.slot] === item.id) state.equipped.accessories[item.look.slot] = '';
    } else if (item.cat === 'color') {
      if (item.look.slot === 'detail') state.equipped.detail = '';
      else return showToast('رنگ بدنه با انتخاب یک رنگ تازه عوض می‌شود.');
    }
    saveState();
    renderRoom();
    renderSheet();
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
    if (!state.placed.length) {
      const empty = document.createElement('p');
      empty.className = 'empty-note';
      empty.textContent = 'اتاق خالی است؛ از تب «وسایل» یا «دکوراسیون» یک آیتم بگذار.';
      wrap.append(empty);
      return wrap;
    }
    state.placed.forEach((entry) => {
      const item = CATALOG.byId[entry.id];
      if (!item) return;
      const row = document.createElement('div');
      row.className = 'slot-row';
      row.innerHTML = `<div><b>${escapeHtml(item.name)}</b> <span>قابل جابه‌جایی با کشیدن</span></div>`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'item-btn';
      remove.textContent = 'برداشتن';
      remove.addEventListener('click', () => removePlaced(item));
      row.append(remove);
      wrap.append(row);
    });
    return wrap;
  }

  /* ---------------- پیش‌نمایش و خرید ---------------- */

  function openPreview(item) {
    previewItem = item;
    $('#preview-title').textContent = item.name;
    $('#preview-desc').textContent = item.hint;
    const stage = $('#preview-stage');
    stage.innerHTML = itemArt(item);
    stage.classList.toggle('is-room', item.cat === 'furniture' || item.cat === 'decor');
    $('#preview-overlay').hidden = false;

    const status = statusOf(item);
    const rule = ruleOf(item);
    const statusNode = $('#preview-status');
    const buy = $('#preview-buy');

    if (status === 'owned') {
      const placed = Boolean(entryOf(item.id));
      statusNode.textContent = placed
        ? 'این آیتم الان در اتاق است؛ با انگشت یا ماوس جابه‌جایش کن.'
        : 'این آیتم در حساب تو ذخیره شده است.';
      buy.textContent = placed ? 'برداشتن' : (item.cat === 'furniture' || item.cat === 'decor' ? 'گذاشتن در اتاق' : 'استفاده');
      buy.disabled = false;
      buy.onclick = () => {
        closePreview();
        if (placed) removePlaced(item);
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
      placed: state.placed,
      wall: state.wall,
      floor: state.floor,
      bg: state.bg,
      spent: state.spent
    };
  }

  function applyServerRoom(room) {
    if (!room || typeof room !== 'object') return;
    if (Array.isArray(room.owned)) state.owned = room.owned.filter((id) => CATALOG.byId[id]);
    if (Array.isArray(room.placed)) {
      const seen = [];
      state.placed = room.placed.map(sanitizePlaced).filter((entry) => {
        if (!entry || seen.includes(entry.id)) return false;
        seen.push(entry.id);
        return true;
      });
    }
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

  // دانش‌آموزِ نشانگر روی صورت نوا: مردمک‌ها کمی جابه‌جا می‌شوند.
  function trackEyes(clientX, clientY) {
    const robot = $('#room-robot');
    if (!robot || typeof robot.getBoundingClientRect !== 'function') return;
    const rect = robot.getBoundingClientRect();
    if (!rect || !rect.width) return;
    // پارالاکس ظریف دیوار و کف با حرکت نشانگر
    const stage = $('#room-stage');
    if (stage) {
      const stageRect = stage.getBoundingClientRect();
      if (stageRect.width) {
        const relX = clientX == null ? 0 : (clientX - stageRect.left) / stageRect.width - 0.5;
        const relY = clientY == null ? 0 : (clientY - stageRect.top) / stageRect.height - 0.5;
        stage.style.setProperty('--parx', `${(relX * -8).toFixed(2)}px`);
        stage.style.setProperty('--pary', `${(relY * -3.5).toFixed(2)}px`);
      }
    }
    let dx = 0;
    let dy = 0;
    if (clientX != null && clientY != null) {
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height * 0.36;
      dx = clamp(((clientX - centerX) / rect.width) * 4.2, -2.6, 2.6);
      dy = clamp(((clientY - centerY) / rect.height) * 6.5, -2.2, 2.6);
    }
    robot.querySelectorAll('.rb-pupil').forEach((pupil) => {
      pupil.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;
    });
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

    const toolbar = $('#place-toolbar');
    toolbar?.querySelectorAll('button[data-act]').forEach((button) => {
      button.addEventListener('click', () => updateSelected(button.dataset.act));
    });

    // ضربه روی جای خالی صحنه، انتخاب را برمی‌دارد.
    $('#room-stage')?.addEventListener('pointerdown', (event) => {
      if (event.target.closest('.placed') || event.target.closest('.place-toolbar') || event.target.closest('.room-robot')) return;
      select('');
    });

    // نوا نشانگر را دنبال می‌کند؛ همان حس زنده‌بودن بازی.
    const stage = $('#room-stage');
    stage?.addEventListener('pointermove', (event) => trackEyes(event.clientX, event.clientY));
    stage?.addEventListener('pointerleave', () => trackEyes(null));

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (!$('#preview-overlay').hidden) closePreview();
        else if (!$('#room-overlay').hidden) closeSheet();
        else select('');
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        const item = CATALOG.byId[selectedId];
        if (item) removePlaced(item);
      }
      if (selectedId && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        const entry = entryOf(selectedId);
        if (entry) {
          event.preventDefault();
          nudge(entry, event.key);
        }
      }
    });

    // نوا سلام می‌کند
    const robot = $('#room-robot');
    robot?.addEventListener('click', () => {
      if (robot.classList.contains('is-waving')) return;
      robot.classList.add('is-waving');
      const lines = ['نوا می‌گوید: خوشحالم که اینجایی!', 'نوا می‌گوید: اتاقت خیلی قشنگ شده!', 'نوا می‌گوید: بیا با هم درس بخوانیم؟', 'نوا می‌گوید: دوست خوبم، سلام!'];
      showToast(lines[Math.floor(Math.random() * lines.length)]);
      setTimeout(() => robot.classList.remove('is-waving'), 900);
    });
    robot?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        robot.click();
      }
    });

    window.addEventListener('resize', scheduleResize);
  }

  /* ---------------- راه‌اندازی ---------------- */

  function boot() {
    refreshPoints();
    bind();
    refreshAll();
    loadConfig();
    loadFromServer();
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
    placeItem: (id, options) => CATALOG.byId[id] && placeItem(CATALOG.byId[id], options),
    removeItem: (id) => CATALOG.byId[id] && removePlaced(CATALOG.byId[id]),
    select,
    updateSelected,
    openPreview: (id) => CATALOG.byId[id] && openPreview(CATALOG.byId[id])
  };

  boot();
})();
