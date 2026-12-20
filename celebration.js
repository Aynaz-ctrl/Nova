/* کارت جشن پایان درس و پایان فصل — مشترک بین صفحهٔ درس و صفحهٔ دوره‌ها */
(function () {
  const root = document.querySelector('#celebration');
  if (!root) return;

  const card = root.querySelector('.celebration-card');
  const eyebrowEl = root.querySelector('#celebration-eyebrow');
  const titleEl = root.querySelector('#celebration-title');
  const messageEl = root.querySelector('#celebration-message');
  const nextEl = root.querySelector('#celebration-next');
  const closeEl = root.querySelector('#celebration-close');
  const navaEl = root.querySelector('#celebration-nava-image');
  const extrasEl = root.querySelector('#chapter-extras');
  const certLink = root.querySelector('#chapter-cert-link');
  const ratingChapterEl = root.querySelector('#rating-chapter');
  const ratingStars = [...root.querySelectorAll('.rating-star')];
  const ratingNote = root.querySelector('#rating-note');
  const ratingGroup = root.querySelector('#rating-stars');
  const feedbackText = root.querySelector('#chapter-feedback-text');
  const feedbackSave = root.querySelector('#chapter-feedback-save');
  const feedbackNote = root.querySelector('#feedback-note');

  const personalitySources = {
    scientist: 'assets/nava-personality-scientist.jpg?v=1',
    thinker: 'assets/nava-personality-thinker.jpg?v=1',
    dark: 'assets/nava-personality-dark.jpg?v=1',
    cool: 'assets/nava-personality-cool.jpg?v=1',
    athlete: 'assets/nava-personality-athlete.jpg?v=1',
    artist: 'assets/nava-personality-artist.jpg?v=1',
    musician: 'assets/nava-personality-musician.jpg?v=1',
    chef: 'assets/nava-personality-chef.jpg?v=1',
    explorer: 'assets/nava-personality-explorer.jpg?v=1'
  };

  const ratingMessages = {
    1: 'متأسفیم که این فصل به دلت ننشست؛ با نظرت بهترش می‌کنیم.',
    2: 'ممنون که گفتی؛ روی بهترکردنش کار می‌کنیم.',
    3: 'خوب بود! ممنون از امتیازت.',
    4: 'عالی بود، ممنون که گفتی!',
    5: 'بی‌نظیر! خوشحالیم که این فصل را دوست داشتی.'
  };
  const defaultRatingNote = 'با زدن ستاره‌ها بگو این فصل چقدر به کارت آمد.';

  let currentRating = 0;
  let currentChapter = 0;
  let onClose = null;

  function readStore(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
    } catch {
      return fallback;
    }
  }

  function paintRating(value, picked) {
    ratingStars.forEach((star) => {
      const starValue = Number(star.dataset.value);
      star.classList.toggle('is-on', starValue <= value);
      star.setAttribute('aria-checked', String(starValue === value));
      if (starValue === value && picked) {
        star.classList.remove('is-picked');
        void star.offsetWidth;
        star.classList.add('is-picked');
      }
    });
  }

  function loadExtras(chapter) {
    currentChapter = Number(chapter) || 0;
    if (ratingChapterEl) ratingChapterEl.textContent = currentChapter.toLocaleString('fa-IR');

    const ratings = readStore('aynovaChapterRatings', {});
    currentRating = Number(ratings[currentChapter]) || 0;
    paintRating(currentRating, false);
    if (ratingNote) ratingNote.textContent = currentRating ? ratingMessages[currentRating] : defaultRatingNote;

    if (feedbackText) {
      const mine = readStore('aynovaNavaFeedback', []).filter((item) => String(item.chapter) === String(currentChapter)).pop();
      feedbackText.value = mine?.text || '';
    }
    if (feedbackSave) {
      feedbackSave.disabled = false;
      feedbackSave.textContent = 'ثبت نظر';
    }
    if (feedbackNote) {
      feedbackNote.hidden = true;
      feedbackNote.classList.remove('error');
    }
  }

  ratingStars.forEach((star) => {
    const value = Number(star.dataset.value);
    star.addEventListener('click', () => {
      currentRating = value;
      const ratings = readStore('aynovaChapterRatings', {});
      ratings[currentChapter] = value;
      localStorage.setItem('aynovaChapterRatings', JSON.stringify(ratings));
      paintRating(value, true);
      if (ratingNote) ratingNote.textContent = ratingMessages[value];
    });
    star.addEventListener('mouseenter', () => paintRating(value, false));
  });
  ratingGroup?.addEventListener('mouseleave', () => paintRating(currentRating, false));

  feedbackSave?.addEventListener('click', () => {
    const text = (feedbackText?.value || '').trim();
    if (!text) {
      if (!feedbackNote) return;
      feedbackNote.hidden = false;
      feedbackNote.classList.add('error');
      feedbackNote.textContent = 'یک جمله بنویس تا نظرت ثبت شود.';
      feedbackText?.focus();
      return;
    }

    const entry = { chapter: currentChapter, rating: currentRating, text, createdAt: new Date().toISOString() };
    const list = readStore('aynovaNavaFeedback', []).filter((item) => String(item.chapter) !== String(currentChapter));
    list.push(entry);
    localStorage.setItem('aynovaNavaFeedback', JSON.stringify(list.slice(-50)));

    feedbackNote.hidden = false;
    feedbackNote.classList.remove('error');
    feedbackNote.textContent = 'نظرت ثبت شد؛ ممنون که با نوا صادق بودی!';
    feedbackSave.disabled = true;
    feedbackSave.textContent = 'ثبت شد ✓';

    try {
      if (typeof window.aynApi === 'function') {
        fetch(window.aynApi('/api/feedback'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chapter: currentChapter,
            rating: currentRating,
            text,
            learnerId: localStorage.getItem('aynovaLearnerId') || '',
            firstName: localStorage.getItem('aynovaFirstName') || ''
          })
        }).catch(() => {});
      }
    } catch {}
  });

  function close() {
    root.hidden = true;
    document.body.classList.remove('score-muted');
    const callback = onClose;
    onClose = null;
    if (typeof callback === 'function') callback();
  }

  closeEl?.addEventListener('click', close);
  root.addEventListener('click', (event) => {
    if (event.target === root) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !root.hidden) close();
  });

  function open({ chapter = 0, eyebrow = 'آفرین!', title, message, href, label, chapterMode = false, notice = false, onClose: afterClose = null }) {
    root.classList.toggle('is-chapter', chapterMode && !notice);
    root.classList.toggle('is-notice', notice);
    if (extrasEl) extrasEl.hidden = !chapterMode || notice;
    if (certLink) certLink.hidden = !chapterMode || notice;
    if (chapterMode && !notice) loadExtras(chapter);

    eyebrowEl.textContent = eyebrow;
    titleEl.textContent = title;
    messageEl.textContent = message;
    nextEl.href = href;
    nextEl.textContent = label;

    const picked = localStorage.getItem('aynovaNavaPersonality') || '';
    if (navaEl && personalitySources[picked]) {
      navaEl.src = personalitySources[picked];
      navaEl.alt = 'ربات نوا که خودت انتخاب کردی';
    }

    onClose = afterClose;
    root.hidden = false;
    document.body.classList.add('score-muted');
    card.scrollTop = 0;
    card.focus({ preventScroll: true });
  }

  window.aynovaCelebration = { open, close };
})();
