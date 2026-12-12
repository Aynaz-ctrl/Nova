/* دفترچهٔ یادداشت آی‌نوا
   یادداشت‌ها در IndexedDB ذخیره می‌شوند (با پشتیبان localStorage) تا عکس‌ها هم جا شوند.
*/
(function () {
  const listEl = document.querySelector('#note-list');
  if (!listEl) return;

  const emptyEl = document.querySelector('#note-empty');
  const editorEl = document.querySelector('#note-editor');
  const placeholderEl = document.querySelector('#note-placeholder');
  const titleEl = document.querySelector('#note-title');
  const contentEl = document.querySelector('#note-content');
  const paperEl = document.querySelector('#note-paper');
  const saveStateEl = document.querySelector('#save-state');
  const footEl = document.querySelector('#editor-foot');
  const searchEl = document.querySelector('#note-search');
  const newBtn = document.querySelector('#new-note');
  const deleteBtn = document.querySelector('#note-delete');
  const imageInput = document.querySelector('#image-input');
  const stickerToggle = document.querySelector('#sticker-toggle');
  const stickerPanel = document.querySelector('#sticker-panel');
  const textColors = document.querySelector('#text-colors');
  const highlightColors = document.querySelector('#highlight-colors');
  const paperPicks = document.querySelector('#paper-picks');
  const patternPicks = document.querySelector('#pattern-picks');
  const welcome = document.querySelector('#welcome');
  const welcomeStart = document.querySelector('#welcome-start');

  const CURRENT_KEY = 'aynNotebookCurrent';
  const SEEN_KEY = 'aynNotebookSeen';
  const FALLBACK_KEY = 'aynNotebookNotes';

  const PAPER_TONES = {
    cream: '#e7d7ae', sky: '#bfe6f3', rose: '#f3c9d4',
    mint: '#c3e9d6', lilac: '#d9cff3', night: '#3d4d70'
  };
  const PAPERS = [
    { id: 'cream', label: 'کاغذ کرم' },
    { id: 'sky', label: 'کاغذ آبی' },
    { id: 'rose', label: 'کاغذ صورتی' },
    { id: 'mint', label: 'کاغذ نعنایی' },
    { id: 'lilac', label: 'کاغذ بنفش' },
    { id: 'night', label: 'کاغذ شبانه' }
  ];
  const PATTERNS = ['lined', 'dotted', 'grid', 'plain'];
  const TEXT_PALETTE = ['#0f1e3f', '#2c6f8c', '#1f7a4d', '#b23a3a', '#8a5a06', '#6b3fa0', '#c2417a', '#ffffff'];
  const HIGHLIGHT_PALETTE = ['#fff2a8', '#c9f2df', '#cfeaff', '#ffd9e6', '#e6dcff', '#ffe0c2', 'transparent'];
  // استیکرها از پک آیکون سایت می‌آیند (icons.css) تا همه‌جا یک‌دست باشند.
  const STICKERS = [
    { id: 'star', label: 'ستاره' }, { id: 'sparkle', label: 'جرقه' }, { id: 'heart', label: 'قلب' },
    { id: 'check', label: 'تیک' }, { id: 'bulb', label: 'ایده' }, { id: 'pin', label: 'سنجاق' },
    { id: 'moon', label: 'ماه' }, { id: 'sun', label: 'خورشید' }, { id: 'flower', label: 'گل' },
    { id: 'leaf', label: 'برگ' }, { id: 'rocket', label: 'موشک' }, { id: 'trophy', label: 'جام' },
    { id: 'pencil', label: 'مداد' }, { id: 'palette', label: 'رنگ' }, { id: 'smile', label: 'لبخند' },
    { id: 'balloon', label: 'بادکنک' }, { id: 'butterfly', label: 'پروانه' }, { id: 'rainbow', label: 'رنگین‌کمان' },
    { id: 'party', label: 'جشن' }, { id: 'cat', label: 'گربه' }, { id: 'apple', label: 'سیب' },
    { id: 'whale', label: 'نهنگ' }, { id: 'medal', label: 'مدال' }, { id: 'book', label: 'کتاب' }
  ];
  // یادداشت‌های قدیمی ایموجی داشتند؛ موقع باز شدن به آیکون هم‌خانواده‌اش تبدیل می‌شوند.
  const LEGACY_STICKERS = {
    '⭐': 'star', '✨': 'sparkle', '🌟': 'star', '🎈': 'balloon', '🌈': 'rainbow', '🦋': 'butterfly',
    '🌸': 'flower', '🍀': 'leaf', '💡': 'bulb', '📌': 'pin', '✅': 'check', '❤️': 'heart', '❤': 'heart',
    '😀': 'smile', '🚀': 'rocket', '🎉': 'party', '🐱': 'cat', '🌙': 'moon', '☀️': 'sun', '☀': 'sun',
    '🍎': 'apple', '✏️': 'pencil', '✏': 'pencil', '🎨': 'palette', '🏆': 'trophy', '🌻': 'flower', '🐳': 'whale'
  };

  function stickerMarkup(id) {
    return `<span class="sticker nv-ic" data-ico="${id}" aria-hidden="true"></span>`;
  }

  function migrateStickers(html) {
    if (!html) return '';
    return html.replace(/<span class="sticker">([^<]*)<\/span>/g, (whole, glyph) => {
      const id = LEGACY_STICKERS[glyph] || LEGACY_STICKERS[glyph.replace(/\uFE0F/g, '')];
      return id ? stickerMarkup(id) : whole;
    });
  }

  let notes = [];
  let current = null;
  let saveTimer = 0;
  let lastSavedAt = 0;

  // ---------- ذخیره‌سازی ----------
  let dbPromise = null;
  function openDB() {
    if (!window.indexedDB) return Promise.reject(new Error('no-idb'));
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        let request;
        try {
          request = indexedDB.open('aynNotebook', 1);
        } catch (error) {
          reject(error);
          return;
        }
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('notes')) db.createObjectStore('notes', { keyPath: 'id' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('idb-error'));
        request.onblocked = () => reject(new Error('idb-blocked'));
      });
    }
    return dbPromise;
  }

  function readFallback() {
    try {
      const parsed = JSON.parse(localStorage.getItem(FALLBACK_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeFallback(list) {
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  const storage = {
    async all() {
      try {
        const db = await openDB();
        return await new Promise((resolve, reject) => {
          const request = db.transaction('notes', 'readonly').objectStore('notes').getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
        });
      } catch {
        return readFallback();
      }
    },
    async put(note) {
      try {
        const db = await openDB();
        await new Promise((resolve, reject) => {
          const request = db.transaction('notes', 'readwrite').objectStore('notes').put(note);
          request.onsuccess = () => resolve();
          request.onerror = () => reject(request.error);
        });
        return true;
      } catch {
        const list = readFallback().filter((item) => item.id !== note.id);
        list.push(note);
        return writeFallback(list);
      }
    },
    async remove(id) {
      try {
        const db = await openDB();
        await new Promise((resolve, reject) => {
          const request = db.transaction('notes', 'readwrite').objectStore('notes').delete(id);
          request.onsuccess = () => resolve();
          request.onerror = () => reject(request.error);
        });
        return true;
      } catch {
        return writeFallback(readFallback().filter((item) => item.id !== id));
      }
    }
  };

  // ---------- ابزارک‌ها ----------
  function newId() {
    return `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function plainText(html) {
    const box = document.createElement('div');
    box.innerHTML = String(html || '');
    return (box.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function faDate(value) {
    try {
      return new Date(value).toLocaleDateString('fa-IR', { month: 'long', day: 'numeric' });
    } catch {
      return '';
    }
  }

  function setSaveState(text) {
    if (saveStateEl) saveStateEl.textContent = text;
  }

  function emptyNote() {
    return {
      id: newId(),
      title: '',
      html: '',
      paper: { color: 'cream', pattern: 'lined' },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  // ---------- فهرست ----------
  function visibleNotes() {
    const term = (searchEl?.value || '').trim();
    if (!term) return notes;
    return notes.filter((note) => `${note.title} ${plainText(note.html)}`.includes(term));
  }

  function renderList() {
    const items = visibleNotes();
    listEl.innerHTML = '';
    items.forEach((note) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `note-card${current && current.id === note.id ? ' is-active' : ''}`;
      card.dataset.id = note.id;
      card.style.setProperty('--card-tone', PAPER_TONES[note.paper?.color] || PAPER_TONES.cream);

      const title = document.createElement('strong');
      title.textContent = String(note.title || '').trim() || 'یادداشت بی‌عنوان';
      const snippet = document.createElement('span');
      snippet.className = 'note-card-snippet';
      snippet.textContent = plainText(note.html) || 'هنوز چیزی نوشته نشده…';
      const date = document.createElement('small');
      date.textContent = faDate(note.updatedAt);

      card.append(title, snippet, date);
      card.addEventListener('click', () => openNote(note.id));
      listEl.append(card);
    });

    if (emptyEl) {
      const nothingAtAll = notes.length === 0;
      emptyEl.hidden = items.length > 0;
      emptyEl.textContent = nothingAtAll
        ? 'هنوز یادداشتی نداری. با دکمهٔ «یادداشت تازه» شروع کن.'
        : 'یادداشتی با این عبارت پیدا نشد.';
    }
  }

  // ---------- کاغذ و ابزار ----------
  function applyPaper(note) {
    const color = PAPERS.some((paper) => paper.id === note.paper?.color) ? note.paper.color : 'cream';
    const pattern = PATTERNS.includes(note.paper?.pattern) ? note.paper.pattern : 'lined';
    PAPERS.forEach((paper) => paperEl.classList.toggle(`paper-${paper.id}`, paper.id === color));
    PATTERNS.forEach((name) => paperEl.classList.toggle(`pattern-${name}`, name === pattern));
    paperPicks?.querySelectorAll('.paper-pick').forEach((button) => {
      button.classList.toggle('is-on', button.dataset.paper === color);
    });
    patternPicks?.querySelectorAll('.pattern-pick').forEach((button) => {
      button.classList.toggle('is-on', button.dataset.pattern === pattern);
    });
    note.paper = { color, pattern };
  }

  function buildSwatches(container, palette, command, isHighlight) {
    if (!container) return;
    container.innerHTML = '';
    palette.forEach((color) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'swatch';
      button.style.setProperty('--sw', color === 'transparent' ? '#ffffff' : color);
      button.title = color === 'transparent' ? 'پاک‌کردن رنگ' : color;
      button.setAttribute('aria-label', color === 'transparent' ? 'پاک‌کردن رنگ' : `رنگ ${color}`);
      if (color === 'transparent') button.textContent = '×';
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', () => {
        contentEl.focus();
        try {
          document.execCommand('styleWithCSS', false, true);
          document.execCommand(command, false, isHighlight && color === 'transparent' ? 'transparent' : color);
        } catch {}
        scheduleSave();
      });
      container.append(button);
    });
  }

  function buildPaperPicks() {
    if (!paperPicks) return;
    paperPicks.innerHTML = '';
    PAPERS.forEach((paper) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'paper-pick';
      button.dataset.paper = paper.id;
      button.title = paper.label;
      button.setAttribute('aria-label', paper.label);
      button.style.setProperty('--pp', paper.id === 'cream' ? '#fffdf5' : paper.id === 'sky' ? '#f2fbff' : paper.id === 'rose' ? '#fff5f7' : paper.id === 'mint' ? '#f3fdf8' : paper.id === 'lilac' ? '#f8f5ff' : '#1b2740');
      button.addEventListener('click', () => {
        if (!current) return;
        current.paper = { ...current.paper, color: paper.id };
        applyPaper(current);
        scheduleSave();
      });
      paperPicks.append(button);
    });
  }

  function buildPatternPicks() {
    if (!patternPicks) return;
    const labels = { lined: 'خط‌دار', dotted: 'نقطه‌ای', grid: 'شطرنجی', plain: 'ساده' };
    const glyphs = { lined: '≡', dotted: '·', grid: '▦', plain: '▢' };
    patternPicks.innerHTML = '';
    PATTERNS.forEach((pattern) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pattern-pick';
      button.dataset.pattern = pattern;
      button.textContent = glyphs[pattern];
      button.title = labels[pattern];
      button.setAttribute('aria-label', `کاغذ ${labels[pattern]}`);
      button.addEventListener('click', () => {
        if (!current) return;
        current.paper = { ...current.paper, pattern };
        applyPaper(current);
        scheduleSave();
      });
      patternPicks.append(button);
    });
  }

  function buildStickers() {
    if (!stickerPanel) return;
    stickerPanel.innerHTML = '';
    STICKERS.forEach((sticker) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = `<b class="nv-ic" data-ico="${sticker.id}" aria-hidden="true"></b>`;
      button.title = sticker.label;
      button.setAttribute('aria-label', `افزودن ${sticker.label}`);
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', () => {
        contentEl.focus();
        try {
          document.execCommand('insertHTML', false, `${stickerMarkup(sticker.id)}&nbsp;`);
        } catch {}
        scheduleSave();
        stickerPanel.hidden = true;
        stickerToggle?.setAttribute('aria-expanded', 'false');
      });
      stickerPanel.append(button);
    });
  }

  // ---------- باز کردن و ذخیره ----------
  function openNote(id) {
    const note = notes.find((item) => item.id === id);
    if (!note) return;
    current = note;
    titleEl.value = note.title || '';
    contentEl.innerHTML = migrateStickers(note.html || '');
    applyPaper(note);
    editorEl.hidden = false;
    placeholderEl.hidden = true;
    lastSavedAt = 0;
    setSaveState('');
    updateFoot();
    renderList();
    try {
      localStorage.setItem(CURRENT_KEY, note.id);
    } catch {}
  }

  function updateFoot() {
    if (!footEl) return;
    const count = plainText(contentEl.innerHTML).length;
    const saved = lastSavedAt ? ` · آخرین ذخیره ${faDate(lastSavedAt)}` : '';
    footEl.textContent = `${count.toLocaleString('fa-IR')} نویسه${saved}`;
  }

  function scheduleSave() {
    if (!current) return;
    setSaveState('در حال ذخیره…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 600);
  }

  async function saveNow() {
    if (!current) return;
    current.title = titleEl.value;
    current.html = contentEl.innerHTML;
    current.updatedAt = new Date().toISOString();
    const ok = await storage.put({ ...current });
    if (ok) {
      lastSavedAt = Date.now();
      setSaveState('ذخیره شد ✓');
      const index = notes.findIndex((item) => item.id === current.id);
      if (index >= 0) notes[index] = current;
      renderList();
      updateFoot();
    } else {
      setSaveState('ذخیره نشد؛ فضای مرورگر پر است.');
      window.aynShowError?.('یادداشت ذخیره نشد. چند عکس حذف کن یا فضای مرورگر را آزاد کن.');
    }
  }

  async function createNote() {
    const note = emptyNote();
    notes.unshift(note);
    const ok = await storage.put(note);
    if (!ok) {
      window.aynShowError?.('ساخت یادداشت انجام نشد. فضای مرورگر را بررسی کن.');
      return;
    }
    openNote(note.id);
    titleEl.focus();
  }

  // ---------- رخدادها ----------
  newBtn?.addEventListener('click', createNote);

  searchEl?.addEventListener('input', renderList);

  titleEl?.addEventListener('input', scheduleSave);
  contentEl?.addEventListener('input', () => {
    scheduleSave();
    updateFoot();
  });
  contentEl?.addEventListener('blur', () => {
    clearTimeout(saveTimer);
    saveNow();
  });

  // چسباندن متن از بیرون به‌صورت متن ساده انجام می‌شود تا صفحه خراب نشود.
  contentEl?.addEventListener('paste', (event) => {
    const items = event.clipboardData?.items;
    if (items) {
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          event.preventDefault();
          const file = item.getAsFile();
          if (file) addImages([file]);
          return;
        }
      }
    }
    const text = event.clipboardData?.getData('text/plain');
    if (text) {
      event.preventDefault();
      document.execCommand('insertText', false, text);
      scheduleSave();
    }
  });

  document.querySelectorAll('.editor-toolbar [data-command]').forEach((button) => {
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      contentEl.focus();
      try {
        document.execCommand('styleWithCSS', false, false);
        document.execCommand(button.dataset.command, false, null);
      } catch {}
      scheduleSave();
    });
  });

  document.querySelectorAll('.editor-toolbar [data-block]').forEach((button) => {
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      contentEl.focus();
      try {
        document.execCommand('formatBlock', false, button.dataset.block);
      } catch {}
      scheduleSave();
    });
  });

  deleteBtn?.addEventListener('click', async () => {
    if (!current) return;
    const name = current.title.trim() || 'این یادداشت';
    if (!window.confirm(`«${name}» حذف شود؟ این کار برگشت‌پذیر نیست.`)) return;
    const id = current.id;
    await storage.remove(id);
    notes = notes.filter((item) => item.id !== id);
    current = null;
    editorEl.hidden = true;
    placeholderEl.hidden = false;
    setSaveState('');
    try {
      localStorage.removeItem(CURRENT_KEY);
    } catch {}
    renderList();
  });

  stickerToggle?.addEventListener('click', () => {
    if (!stickerPanel) return;
    const open = stickerPanel.hidden;
    stickerPanel.hidden = !open;
    stickerToggle.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (event) => {
    if (!stickerPanel || stickerPanel.hidden) return;
    if (stickerPanel.contains(event.target) || stickerToggle?.contains(event.target)) return;
    stickerPanel.hidden = true;
    stickerToggle?.setAttribute('aria-expanded', 'false');
  });

  // ---------- عکس‌ها ----------
  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error || new Error('read-error'));
      reader.readAsDataURL(file);
    });
  }

  function shrink(dataUrl, maxSide = 1100, quality = 0.82) {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        if (scale >= 1 && dataUrl.length < 700000) {
          resolve(dataUrl);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext('2d');
        if (!context) {
          resolve(dataUrl);
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(dataUrl);
        }
      };
      image.onerror = () => resolve(dataUrl);
      image.src = dataUrl;
    });
  }

  async function addImages(files) {
    const list = [...files].filter((file) => file && file.type.startsWith('image/'));
    if (!list.length) return;
    contentEl.focus();
    setSaveState('در حال افزودن عکس…');
    for (const file of list) {
      try {
        const raw = await readFile(file);
        const small = await shrink(raw);
        document.execCommand('insertHTML', false, `<img src="${small}" alt="عکس یادداشت" />`);
      } catch {
        window.aynShowError?.('این عکس اضافه نشد. یک عکس دیگر امتحان کن.');
      }
    }
    scheduleSave();
  }

  imageInput?.addEventListener('change', () => {
    if (imageInput.files && imageInput.files.length) addImages(imageInput.files);
    imageInput.value = '';
  });

  // ---------- پیام خوش‌آمد (فقط بار اول) ----------
  function maybeShowWelcome() {
    let seen = '1';
    try {
      seen = localStorage.getItem(SEEN_KEY) || '';
    } catch {
      seen = '1';
    }
    if (seen) return;
    if (!welcome) return;
    setTimeout(() => {
      welcome.hidden = false;
      welcomeStart?.focus();
    }, 450);
  }

  function closeWelcome() {
    if (!welcome) return;
    welcome.hidden = true;
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {}
  }

  welcomeStart?.addEventListener('click', closeWelcome);
  welcome?.addEventListener('click', (event) => {
    if (event.target === welcome) closeWelcome();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && welcome && !welcome.hidden) closeWelcome();
  });

  // ---------- شروع ----------
  async function boot() {
    buildSwatches(textColors, TEXT_PALETTE, 'foreColor', false);
    buildSwatches(highlightColors, HIGHLIGHT_PALETTE, 'hiliteColor', true);
    buildPaperPicks();
    buildPatternPicks();
    buildStickers();

    try {
      notes = (await storage.all()).sort((first, second) => String(second.updatedAt).localeCompare(String(first.updatedAt)));
    } catch {
      notes = [];
    }

    let lastId = '';
    try {
      lastId = localStorage.getItem(CURRENT_KEY) || '';
    } catch {}

    const target = notes.find((note) => note.id === lastId) || notes[0];
    if (target) openNote(target.id);
    else {
      editorEl.hidden = true;
      placeholderEl.hidden = false;
    }
    renderList();
    maybeShowWelcome();
  }

  boot();

  // وقتی کاربر تب را عوض می‌کند یا گوشی را می‌بندد، یادداشت فوراً ذخیره شود.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && saveTimer) {
      clearTimeout(saveTimer);
      saveNow();
    }
  });

  window.addEventListener('beforeunload', () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      if (current) {
        current.title = titleEl.value;
        current.html = contentEl.innerHTML;
        current.updatedAt = new Date().toISOString();
        storage.put({ ...current });
      }
    }
  });
})();
