const lessonId = new URLSearchParams(window.location.search).get('lesson') || '1-1';
const lessons = {
  1: ['هوش مصنوعی چیست؟', 'هوش مصنوعی چگونه یاد می‌گیرد؟', 'آشنایی با چت جی پی تی'],
  2: ['ساخت جیمیل بخش ۱', 'ساخت جیمیل بخش ۲', 'ورود و ثبت نام در هوش مصنوعی'],
  3: ['Prompt چیست؟', 'اصول پرامت نویسی بخش ۱', 'اصول پرامت نویسی بخش ۲', 'تست پرامت'],
  4: ['چت بات‌ها', 'ساخت تصویر', 'ساخت ویدئو', 'ساخت پاورپوینت']
};
const chapterTitles = { 1: 'آشنایی با دنیای هوش مصنوعی', 2: 'جیمیل و ورود', 3: 'هنر Prompt نویسی', 4: 'معرفی ابزارهای AI' };
const [chapterId, lessonNumber] = lessonId.split('-').map(Number);
const lessonTitle = lessons[chapterId]?.[lessonNumber - 1] || 'درس آموزشی';
const markDone = document.querySelector('#mark-done');
const nextPart = document.querySelector('#next-part');
const celebration = document.querySelector('#celebration');
const celebrationEyebrow = document.querySelector('#celebration-eyebrow');
const celebrationTitle = document.querySelector('#celebration-title');
const celebrationMessage = document.querySelector('#celebration-message');
const celebrationNext = document.querySelector('#celebration-next');
const celebrationClose = document.querySelector('#celebration-close');
const celebrationCard = document.querySelector('.celebration-card');
const celebrationNava = document.querySelector('#celebration-nava-image');
const chapterExtras = document.querySelector('#chapter-extras');
const chapterCertLink = document.querySelector('#chapter-cert-link');
const ratingChapter = document.querySelector('#rating-chapter');
const ratingStars = [...document.querySelectorAll('.rating-star')];
const ratingNote = document.querySelector('#rating-note');
const feedbackText = document.querySelector('#chapter-feedback-text');
const feedbackSave = document.querySelector('#chapter-feedback-save');
const feedbackNote = document.querySelector('#feedback-note');

const ratingMessages = {
  1: 'متأسفیم که این فصل به دلت ننشست؛ با نظرت بهترش می‌کنیم.',
  2: 'ممنون که گفتی؛ روی بهترکردنش کار می‌کنیم.',
  3: 'خوب بود! ممنون از امتیازت.',
  4: 'عالی بود، ممنون که گفتی!',
  5: 'بی‌نظیر! خوشحالیم که این فصل را دوست داشتی.'
};
const defaultRatingNote = 'با زدن ستاره‌ها بگو این فصل چقدر به کارت آمد.';
let currentRating = 0;

document.title = `${lessonTitle} | AyNova AI`;
document.querySelector('#chapter-name').textContent = `فصل ${chapterId.toLocaleString('fa-IR')}: ${chapterTitles[chapterId]}`;
document.querySelector('#lesson-title').textContent = lessonTitle;

// رباتی که دانش‌آموز انتخاب کرده، ساده و ایستاده در پیام تشویقی نشان داده می‌شود.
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
const pickedPersonality = localStorage.getItem('aynovaNavaPersonality') || '';
if (celebrationNava && personalitySources[pickedPersonality]) {
  celebrationNava.src = personalitySources[pickedPersonality];
  celebrationNava.alt = 'ربات نوا که خودت انتخاب کردی';
}

function showDoneState() {
  markDone.textContent = 'انجام شد ✓';
  markDone.classList.add('done');
  markDone.setAttribute('aria-pressed', 'true');
}

const saved = JSON.parse(localStorage.getItem('aynovaLessons') || '{}');
if (saved[lessonId]) showDoneState();

const nextId = lessonNumber < lessons[chapterId].length ? `${chapterId}-${lessonNumber + 1}` : null;
if (nextId) {
  nextPart.href = `lesson.html?v=7&lesson=${nextId}`;
} else {
  nextPart.href = 'courses.html?v=10';
  nextPart.textContent = 'بازگشت به دوره‌ها';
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

function loadChapterExtras() {
  ratingChapter.textContent = chapterId.toLocaleString('fa-IR');
  const ratings = JSON.parse(localStorage.getItem('aynovaChapterRatings') || '{}');
  currentRating = Number(ratings[chapterId]) || 0;
  paintRating(currentRating, false);
  ratingNote.textContent = currentRating ? ratingMessages[currentRating] : defaultRatingNote;

  const feedbacks = JSON.parse(localStorage.getItem('aynovaNavaFeedback') || '[]');
  const mine = feedbacks.filter((item) => String(item.chapter) === String(chapterId)).pop();
  feedbackText.value = mine?.text || '';
  feedbackSave.disabled = false;
  feedbackSave.textContent = 'ثبت نظر';
  feedbackNote.hidden = true;
  feedbackNote.classList.remove('error');
}

ratingStars.forEach((star) => {
  const value = Number(star.dataset.value);
  star.addEventListener('click', () => {
    currentRating = value;
    const ratings = JSON.parse(localStorage.getItem('aynovaChapterRatings') || '{}');
    ratings[chapterId] = value;
    localStorage.setItem('aynovaChapterRatings', JSON.stringify(ratings));
    paintRating(value, true);
    ratingNote.textContent = ratingMessages[value];
  });
  star.addEventListener('mouseenter', () => paintRating(value, false));
});
document.querySelector('#rating-stars')?.addEventListener('mouseleave', () => paintRating(currentRating, false));

feedbackSave.addEventListener('click', () => {
  const text = feedbackText.value.trim();
  if (!text) {
    feedbackNote.hidden = false;
    feedbackNote.classList.add('error');
    feedbackNote.textContent = 'یک جمله بنویس تا نظرت ثبت شود.';
    feedbackText.focus();
    return;
  }

  const entry = { chapter: chapterId, rating: currentRating, text, createdAt: new Date().toISOString() };
  const list = JSON.parse(localStorage.getItem('aynovaNavaFeedback') || '[]')
    .filter((item) => String(item.chapter) !== String(chapterId));
  list.push(entry);
  localStorage.setItem('aynovaNavaFeedback', JSON.stringify(list.slice(-50)));

  feedbackNote.hidden = false;
  feedbackNote.classList.remove('error');
  feedbackNote.textContent = 'نظرت ثبت شد؛ ممنون که با نوا صادق بودی!';
  feedbackSave.disabled = true;
  feedbackSave.textContent = 'ثبت شد ✓';

  // اگر بک‌اند در دسترس باشد، نظر برای معلم هم ذخیره می‌شود.
  try {
    if (typeof window.aynApi === 'function') {
      fetch(window.aynApi('/api/feedback'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapter: chapterId,
          rating: currentRating,
          text,
          learnerId: localStorage.getItem('aynovaLearnerId') || '',
          firstName: localStorage.getItem('aynovaFirstName') || ''
        })
      }).catch(() => {});
    }
  } catch {}
});

function openCelebration({ eyebrow, title, message, href, label, chapter = false }) {
  celebration.classList.toggle('is-chapter', chapter);
  chapterExtras.hidden = !chapter;
  chapterCertLink.hidden = !chapter;
  if (chapter) loadChapterExtras();
  celebrationEyebrow.textContent = eyebrow;
  celebrationTitle.textContent = title;
  celebrationMessage.textContent = message;
  celebrationNext.href = href;
  celebrationNext.textContent = label;
  celebration.hidden = false;
  celebrationCard.scrollTop = 0;
  celebrationCard.focus({ preventScroll: true });
}

function closeCelebration() {
  celebration.hidden = true;
  markDone.focus();
}

celebrationClose.addEventListener('click', closeCelebration);
celebration.addEventListener('click', (event) => {
  if (event.target === celebration) closeCelebration();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !celebration.hidden) closeCelebration();
});

// پیام تشویقی بعد از دیدن هر درس
function showLessonReward() {
  openCelebration({
    eyebrow: 'آفرین!',
    title: 'یک درس دیگر را کامل کردی',
    message: `درس «${lessonTitle}» را تا آخر یاد گرفتی. هر درسی که تمام می‌کنی، تو را به مدرک آی‌نوا نزدیک‌تر می‌کند.`,
    href: nextId ? `lesson.html?v=7&lesson=${nextId}` : 'courses.html?v=10',
    label: nextId ? 'درس بعدی' : 'بازگشت به دوره‌ها'
  });
}

// پیام ویژهٔ پایان هر فصل
function showChapterCelebration() {
  openCelebration({
    eyebrow: 'تبریک! فصل تمام شد',
    title: `فصل ${chapterId.toLocaleString('fa-IR')} را کامل کردی`,
    message: `آفرین! همهٔ درس‌های «${chapterTitles[chapterId]}» را با موفقیت گذراندی. پر قدرت ادامه بده تا به مدرک آی‌نوا برسی؛ آزمون این فصل هم برایت باز شد.`,
    href: `quizzes.html?v=1&quiz=${chapterId}`,
    label: 'رفتن به آزمون فصل',
    chapter: true
  });
}

markDone.addEventListener('click', () => {
  const current = JSON.parse(localStorage.getItem('aynovaLessons') || '{}');
  const firstTime = !current[lessonId];
  current[lessonId] = true;
  localStorage.setItem('aynovaLessons', JSON.stringify(current));
  window.aynovaSync?.save();
  showDoneState();
  if (!firstTime) return;

  const chapterFinished = lessons[chapterId].every((_, index) => current[`${chapterId}-${index + 1}`]);
  const completedChapters = JSON.parse(localStorage.getItem('aynovaCompletedChapters') || '{}');
  if (chapterFinished && !completedChapters[chapterId]) {
    completedChapters[chapterId] = true;
    localStorage.setItem('aynovaCompletedChapters', JSON.stringify(completedChapters));
    showChapterCelebration();
    return;
  }
  showLessonReward();
});
