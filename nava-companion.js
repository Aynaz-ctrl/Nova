// حالت‌های متحرک نوا: صحنه‌های گل/میز/نقاشی با ویدیوهای اصلی قبلی و حالت‌های شفاف
// مبل، نشسته و ایستاده با نسخهٔ WebM بدون پس‌زمینه نمایش داده می‌شوند.
const navaStates = [
  {
    key: 'standing',
    type: 'video',
    transparent: true,
    src: 'assets/nava-standing-motion.webm?v=2',
    fallback: 'assets/nava-standing.png?v=12',
    label: 'ربات نوا در حال ایستادن',
    name: 'ایستاده',
    className: 'standing-state'
  },
  {
    key: 'sofa',
    type: 'video',
    transparent: true,
    src: 'assets/nava-sofa-tea-motion.webm?v=3',
    fallback: 'assets/nava-sofa-tea-transparent.png?v=1',
    label: 'ربات نوا روی مبل در حال استراحت و نوشیدن چای',
    name: 'روی مبل',
    className: 'sofa-state'
  },
  {
    key: 'desk',
    type: 'video',
    src: 'assets/nava-desk-laptop-motion.mp4?v=1',
    label: 'ربات نوا پشت میز در حال کار با لپ‌تاپ',
    name: 'پشت میز',
    className: 'desk-state'
  },
  {
    key: 'garden',
    type: 'video',
    src: 'assets/nava-watering-flower.mp4?v=1',
    label: 'ربات نوا در حال آب دادن به گل‌ها',
    name: 'آب دادن به گل‌ها',
    theme: 'garden',
    className: 'garden-state'
  },
  {
    key: 'painting',
    type: 'video',
    src: 'assets/nava-painting-reference-exact.mp4?v=2',
    poster: 'assets/nava-painting-reference-exact-poster.jpg?v=1',
    fallback: 'assets/nava-painting-reference-exact-poster.jpg?v=1',
    label: 'ربات نوا در حال کشیدن لوگوی ای‌نوا',
    name: 'نقاشی',
    className: 'painting-state'
  },
  {
    key: 'sitting',
    type: 'video',
    transparent: true,
    src: 'assets/nava-sitting-motion.webm?v=2',
    fallback: 'assets/nava-sitting-home.png?v=1',
    label: 'ربات نوا در حال نشستن',
    name: 'نشسته',
    className: 'sitting-state'
  }
];

// کلیدهای ویدیوی شخصیت‌محور که ساخته شده‌اند: assets/nava-motion-<id>-<state>.webm
const navaVariantKeys = {};

const navaPersonalities = (window.NavaIdentity && window.NavaIdentity.personalities) || [
  { id: 'scientist', name: 'عاشق علم', hint: 'کنجکاو و اهل آزمایش', src: 'assets/nava-personality-scientist.jpg?v=1' },
  { id: 'thinker', name: 'متفکر', hint: 'دنبال جواب‌های عمیق', src: 'assets/nava-personality-thinker.jpg?v=1' },
  { id: 'dark', name: 'دارک', hint: 'مرموز و متفاوت', src: 'assets/nava-personality-dark.jpg?v=1' },
  { id: 'cool', name: 'باحال', hint: 'بااعتمادبه‌نفس و خفن', src: 'assets/nava-personality-cool.jpg?v=1' },
  { id: 'athlete', name: 'ورزشکار', hint: 'پرانرژی و پیگیر', src: 'assets/nava-personality-athlete.jpg?v=1' },
  { id: 'artist', name: 'هنرمند', hint: 'خلاق و رنگ‌دوست', src: 'assets/nava-personality-artist.jpg?v=1' },
  { id: 'musician', name: 'موزیسین', hint: 'اهل ریتم و صدا', src: 'assets/nava-personality-musician.jpg?v=1' },
  { id: 'chef', name: 'آشپز', hint: 'مهمان‌نواز و خوش‌ذوق', src: 'assets/nava-personality-chef.jpg?v=1' },
  { id: 'explorer', name: 'ماجراجو', hint: 'عاشق کشف مسیر تازه', src: 'assets/nava-personality-explorer.jpg?v=1' }
];

const PERSONALITY_KEY = (window.NavaIdentity && window.NavaIdentity.PERSONALITY_KEY) || 'aynovaNavaPersonality';

function buildPersonalityPicker(onPick, onReset, currentId) {
  const overlay = document.createElement('div');
  overlay.className = 'nava-picker';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'nava-picker-title');
  overlay.hidden = true;

  overlay.innerHTML = `
    <div class="nava-picker-panel">
      <button class="nava-picker-close" type="button" aria-label="بستن انتخاب ربات">×</button>
      <p class="nava-picker-eyebrow">همراه تو در آی‌نوا</p>
      <h2 id="nava-picker-title">کدام نوا باشه؟</h2>
      <p class="nava-picker-intro">هر شخصیت یک حال‌وهوای متفاوت دارد. یکی را انتخاب کن تا نوا با همان ظاهر کنارت بماند.</p>
      <div class="nava-picker-grid" role="radiogroup" aria-label="شخصیت‌های نوا"></div>
      <div class="nava-picker-footer">
        <button class="nava-picker-reset" type="button" hidden>بازگشت به حالت‌های همیشگی</button>
        <span class="nava-picker-note" role="status" aria-live="polite"></span>
      </div>
    </div>`;

  const grid = overlay.querySelector('.nava-picker-grid');
  const note = overlay.querySelector('.nava-picker-note');
  const reset = overlay.querySelector('.nava-picker-reset');

  navaPersonalities.forEach((item) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'nava-picker-card';
    card.dataset.navaId = item.id;
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', String(item.id === currentId));
    card.innerHTML = `<img src="${item.src}" alt="نوا در شخصیت ${item.name}" loading="lazy" /><strong>${item.name}</strong><small>${item.hint}</small><span class="nava-picker-check" aria-hidden="true">✓</span>`;
    card.addEventListener('click', () => {
      grid.querySelectorAll('.nava-picker-card').forEach((other) => other.setAttribute('aria-checked', String(other === card)));
      reset.hidden = false;
      note.textContent = `«${item.name}» انتخاب شد`;
      window.setTimeout(() => {
        close();
        onPick(item);
      }, 550);
    });
    grid.appendChild(card);
  });

  if (currentId) reset.hidden = false;
  reset.addEventListener('click', () => {
    note.textContent = 'به حالت‌های همیشگی برگشتی';
    window.setTimeout(() => {
      close();
      onReset();
    }, 450);
  });

  const close = () => {
    overlay.hidden = true;
    document.body.classList.remove('nava-picker-open');
    lastFocus?.focus?.();
  };

  let lastFocus = null;
  const open = (trigger) => {
    lastFocus = trigger || document.activeElement;
    overlay.hidden = false;
    document.body.classList.add('nava-picker-open');
    const active = overlay.querySelector('.nava-picker-card[aria-checked="true"]') || overlay.querySelector('.nava-picker-card');
    active?.focus();
  };

  overlay.querySelector('.nava-picker-close').addEventListener('click', close);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !overlay.hidden) close();
  });

  document.body.appendChild(overlay);
  return { open, close };
}

function initNavaCompanion() {
  const image = document.querySelector('#nava-state-image');
  const video = document.querySelector('#nava-state-video');
  const aside = document.querySelector('.nava-state');
  if (!image || !video) return;

  let personality = navaPersonalities.find((item) => item.id === localStorage.getItem(PERSONALITY_KEY)) || null;

  const pickButton = () => document.querySelector('.nava-pick');
  const stateClasses = ['garden-theme', 'sitting-state', 'standing-state', 'sofa-state', 'painting-state', 'desk-state', 'garden-state', 'personality-state'];

  // در نسخهٔ موبایل حالت‌های نشسته و ایستاده کلاً کنار گذاشته می‌شوند.
  const mobileQuery = window.matchMedia ? window.matchMedia('(max-width: 760px)') : null;
  const isMobile = () => Boolean(mobileQuery && mobileQuery.matches);
  const availableStates = () => (isMobile()
    ? navaStates.filter((item) => !['sitting', 'standing'].includes(item.key))
    : navaStates);
  if (mobileQuery && mobileQuery.addEventListener) {
    mobileQuery.addEventListener('change', () => render());
  }

  // انتخاب حالت نوا از منوی خودش؛ پیش‌فرض «ایستاده» است تا کاربر همیشه همان
  // ربات ایستاده در گوشه را ببیند و با منو ویدیوهای دیگر (میز، گل، مبل، نقاشی) را ببیند.
  const STATE_KEY = 'aynovaNavaStateKey';
  let chosenState = localStorage.getItem(STATE_KEY) || 'standing';
  const stateButtons = new Map();
  const menu = aside ? aside.querySelector('.nava-menu') : null;
  if (menu) {
    const list = document.createElement('div');
    list.className = 'nava-state-list';
    const title = document.createElement('strong');
    title.textContent = 'حالت نوا';
    list.append(title);
    availableStates().forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nava-state-pick';
      btn.dataset.navaState = item.key;
      btn.textContent = item.name || item.label;
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        chosenState = item.key;
        localStorage.setItem(STATE_KEY, item.key);
        setMenuOpen(false);
        render();
      });
      stateButtons.set(item.key, btn);
      list.append(btn);
    });
    const anchor = menu.querySelector('strong');
    if (anchor && anchor.nextSibling) menu.insertBefore(list, anchor.nextSibling);
    else menu.append(list);
  }

  // لمس کاراکتر روی موبایل، همان منوی دسکتاپ را باز و بسته می‌کند.
  const setMenuOpen = (open) => {
    aside.classList.toggle('is-open', open);
    aside.setAttribute('aria-expanded', String(open));
  };
  if (aside) {
    aside.setAttribute('aria-expanded', 'false');
    aside.addEventListener('click', (event) => {
      if (aside.classList.contains('nava-menu')) return;
      if (event.target.closest('.nava-menu')) return;
      if (!event.target.closest('#nava-state-image, #nava-state-video')) return;
      setMenuOpen(!aside.classList.contains('is-open'));
    });
    document.addEventListener('click', (event) => {
      if (!aside.contains(event.target)) setMenuOpen(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    });
    aside.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        if (event.target.closest('.nava-menu')) return;
        event.preventDefault();
        setMenuOpen(!aside.classList.contains('is-open'));
      }
    });
  }

  const showImage = (src, label, extraClass) => {
    video.hidden = true;
    video.pause();
    image.src = src;
    image.alt = label || 'ربات نوا';
    image.hidden = false;
    if (extraClass) document.body.classList.add(extraClass);
  };

  const render = () => {
    stateClasses.forEach((name) => document.body.classList.remove(name));

    const button = pickButton();
    if (button) button.textContent = personality ? 'تغییر ربات' : 'انتخاب ربات';

    const states = availableStates();
    const state = states.find((item) => item.key === chosenState) || states[0] || navaStates[0];
    stateButtons.forEach((btn, key) => btn.setAttribute('aria-pressed', String(key === state.key)));

    const gardenActive = state.theme === 'garden' && Boolean(document.querySelector('.garden-decor'));
    if (gardenActive) document.body.classList.add('garden-theme');

    if (state.type !== 'video') {
      if (personality) {
        showImage(personality.src, `ربات نوا در شخصیت ${personality.name}`, 'personality-state');
        return;
      }
      showImage(state.src, state.label, state.className);
      return;
    }

    image.hidden = true;

    const variantReady = personality && state.key && (navaVariantKeys[personality.id] || []).includes(state.key);
    const playerSrc = variantReady
      ? `assets/nava-motion-${personality.id}-${state.key}.webm?v=1`
      : state.src;
    const videoLabel = variantReady
      ? `ربات نوا در شخصیت ${personality.name}، ${state.label}`
      : state.label;

    video.src = playerSrc;
    video.poster = variantReady ? '' : (state.poster || '');
    video.setAttribute('aria-label', videoLabel);
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.autoplay = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.hidden = false;

    const playVideo = () => {
      const started = video.play();
      if (started && started.catch) {
        started.catch(() => {
          // اگر مرورگر پخش خودکار را تا اولین لمس/کلیک عقب انداخت، همان لحظه شروع می‌کنیم.
          const kick = () => {
            video.play().catch(() => {});
            window.removeEventListener('pointerdown', kick);
            window.removeEventListener('touchstart', kick);
            window.removeEventListener('keydown', kick);
            window.removeEventListener('scroll', kick);
          };
          window.addEventListener('pointerdown', kick, { once: true, passive: true });
          window.addEventListener('touchstart', kick, { once: true, passive: true });
          window.addEventListener('keydown', kick, { once: true });
          window.addEventListener('scroll', kick, { once: true, passive: true });
        });
      }
    };
    playVideo();

    if (variantReady || !state.fallback) return;

    const fallback = () => {
      if (video.hidden) return;
      showImage(state.fallback, state.label, state.className);
    };
    video.addEventListener('error', fallback, { once: true });

    // بررسی شفافیت فقط برای ویدیوهای شفاف (WebM با کانال آلفا) انجام می‌شود؛
    // ویدیوهای صحنه‌ای گل، میز و نقاشی پس‌زمینه دارند و نباید به تصویر ثابت برگردند.
    if (!state.transparent) return;

    // اگر مرورگر کانال شفاف ویدیو را پشتیبانی نکند، همان تصویر شفاف نمایش داده می‌شود
    // تا هرگز زمینهٔ مشکی یا کادر رنگی دور نوا دیده نشود. بررسی باید روی فریم کامل
    // انجام شود چون این ویدیوها تنگ برش خورده‌اند و گوشهٔ تصویر خودِ ربات است.
    let alphaChecked = false;
    const checkAlpha = () => {
      if (alphaChecked || video.hidden) return;
      alphaChecked = true;
      try {
        const width = video.videoWidth;
        const height = video.videoHeight;
        if (!width || !height) {
          fallback();
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(video, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height).data;
        let hasTransparency = false;
        for (let i = 3; i < pixels.length; i += 4 * 3) {
          if (pixels[i] < 32) {
            hasTransparency = true;
            break;
          }
        }
        if (!hasTransparency) fallback();
      } catch {
        // اگر خواندن پیکسل ممکن نبود، ویدیو را متوقف نمی‌کنیم تا همان نسخهٔ متحرک پخش شود.
      }
    };
    const scheduleAlphaCheck = () => {
      if (video.requestVideoFrameCallback) {
        video.requestVideoFrameCallback(() => checkAlpha());
        window.setTimeout(checkAlpha, 1600);
      } else {
        window.setTimeout(checkAlpha, 200);
      }
    };
    if (video.readyState >= 2) scheduleAlphaCheck();
    else video.addEventListener('loadeddata', scheduleAlphaCheck, { once: true });
  };

  const picker = buildPersonalityPicker(
    (picked) => {
      localStorage.setItem(PERSONALITY_KEY, picked.id);
      personality = picked;
      render();
    },
    () => {
      localStorage.removeItem(PERSONALITY_KEY);
      personality = null;
      render();
    },
    personality?.id || null
  );

  document.querySelectorAll('.nava-pick').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      setMenuOpen(false);
      picker.open(button);
    });
  });

  // «صحبت با نوا» فقط وقتی باز می‌شود که فصل دوم خریده شده باشد؛ در غیر این صورت
  // همان ربات انتخاب‌شده پیام را در یک باکس (مثل پیام‌های تبریک) نشان می‌دهد و کاربر به صفحهٔ چت نمی‌رود.
  const chatLink = document.querySelector('.nava-menu a[href^="chatbot.html"]');
  if (chatLink) {
    chatLink.addEventListener('click', (event) => {
      const identity = window.NavaIdentity;
      const unlocked = identity ? identity.hasFullAccess() : localStorage.getItem('aynovaFullAccess') === 'true';
      if (unlocked) return;
      event.preventDefault();
      setMenuOpen(false);
      const robotName = personality ? `نوا · ${personality.name}` : 'نوا';
      window.aynovaCelebration?.open?.({
        notice: true,
        eyebrow: 'صحبت با نوا',
        title: robotName,
        message: identity
          ? identity.CHAT_LOCKED_MESSAGE
          : 'وقتی که فصل دوم رو شروع کردی میتونی با هم گپ بزنیم',
        href: 'courses.html?v=11',
        label: 'رفتن به دوره‌ها'
      });
    }, true);
  }

  render();
}

initNavaCompanion();
