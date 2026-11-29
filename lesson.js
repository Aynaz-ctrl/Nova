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
const celebrationNava = document.querySelector('#celebration-nava-image');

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

function openCelebration({ eyebrow, title, message, href, label }) {
  celebrationEyebrow.textContent = eyebrow;
  celebrationTitle.textContent = title;
  celebrationMessage.textContent = message;
  celebrationNext.href = href;
  celebrationNext.textContent = label;
  celebration.hidden = false;
  celebrationClose.focus();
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
    eyebrow: 'فصل تمام شد!',
    title: `فصل ${chapterId.toLocaleString('fa-IR')} را کامل کردی`,
    message: `آفرین! همهٔ درس‌های «${chapterTitles[chapterId]}» را با موفقیت گذراندی. حالا آزمون این فصل باز شده؛ آماده‌ای؟`,
    href: `quizzes.html?v=1&quiz=${chapterId}`,
    label: 'رفتن به آزمون فصل'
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
