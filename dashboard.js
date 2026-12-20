// خانهٔ آی‌نوا: یک نگاه به وضعیت واقعی بچه و یک دکمه برای ادامهٔ درس.
// شمارش‌ها همه از همان داده‌ای می‌آید که درس، آزمون و چالش ذخیره می‌کنند.
const lessonsByChapter = {
  1: ['هوش مصنوعی چیست؟', 'هوش مصنوعی چگونه یاد می‌گیرد؟', 'آشنایی با چت جی پی تی'],
  2: ['ساخت جیمیل بخش ۱', 'ساخت جیمیل بخش ۲', 'ورود و ثبت نام در هوش مصنوعی'],
  3: ['Prompt چیست؟', 'اصول پرامت نویسی بخش ۱', 'اصول پرامت نویسی بخش ۲', 'تست پرامت'],
  4: ['چت بات‌ها', 'ساخت تصویر', 'ساخت ویدئو', 'ساخت پاورپوینت']
};
const chapterTitles = {
  1: 'آشنایی با دنیای هوش مصنوعی',
  2: 'جیمیل و ورود',
  3: 'هنر Prompt نویسی',
  4: 'معرفی ابزارهای AI'
};
const TOTAL_CHALLENGES = 3;
const TOTAL_QUIZZES = 4;

function fa(value) {
  return Number(value).toLocaleString('fa-IR');
}

function setText(selector, value) {
  const element = document.querySelector(selector);
  if (element) element.textContent = value;
}

const studentName = aynStore.text('aynovaFirstName') || 'دوست من';
const savedLessons = aynStore.get('aynovaLessons');

const chapterIds = Object.keys(lessonsByChapter);
const lessonIds = chapterIds.flatMap((chapterId) =>
  lessonsByChapter[chapterId].map((_, index) => `${chapterId}-${index + 1}`)
);

const doneLessons = lessonIds.filter((id) => Boolean(savedLessons[id])).length;
const doneChapters = chapterIds.filter((chapterId) =>
  lessonsByChapter[chapterId].every((_, index) => savedLessons[`${chapterId}-${index + 1}`])
).length;

function doneCount(prefix, total) {
  let count = 0;
  for (let id = 1; id <= total; id += 1) {
    const saved = aynStore.get(`${prefix}${id}`);
    if (saved && typeof saved.score === 'number') count += 1;
  }
  return count;
}

const doneChallenges = doneCount('aynovaChallenge', TOTAL_CHALLENGES);
const doneQuizzes = doneCount('aynovaQuiz', TOTAL_QUIZZES);

// اولین درسی که هنوز دیده نشده؛ اگر همه تمام شده باشند null برمی‌گردد.
function nextLesson() {
  for (const chapterId of chapterIds) {
    const lessons = lessonsByChapter[chapterId];
    for (let index = 0; index < lessons.length; index += 1) {
      const id = `${chapterId}-${index + 1}`;
      if (!savedLessons[id]) {
        return { id, chapterId: Number(chapterId), index, total: lessons.length, title: lessons[index] };
      }
    }
  }
  return null;
}

const next = nextLesson();
const percent = Math.round((doneLessons / lessonIds.length) * 100);

setText('#student-name', studentName);

const eyebrowEl = document.querySelector('#continue-eyebrow');
const titleEl = document.querySelector('#lesson-title');
const metaEl = document.querySelector('#continue-meta');
const buttonEl = document.querySelector('#continue-lesson');
const numberEl = document.querySelector('#progress-number');
const fillEl = document.querySelector('#progress-fill');

if (eyebrowEl) eyebrowEl.textContent = doneLessons ? 'ادامهٔ آموزش' : 'شروع یادگیری';

if (titleEl) titleEl.textContent = next ? next.title : 'همهٔ درس‌ها را کامل کردی';

if (metaEl) {
  metaEl.textContent = next
    ? `فصل ${fa(next.chapterId)}: ${chapterTitles[next.chapterId]} · درس ${fa(next.index + 1)} از ${fa(next.total)}`
    : 'حالا نوبت آزمون‌های پایانی و چالش‌هاست.';
}

if (buttonEl) {
  if (next) {
    buttonEl.textContent = doneLessons ? 'ادامهٔ درس' : 'شروع درس اول';
    buttonEl.href = `lesson.html?v=9&lesson=${next.id}`;
  } else {
    buttonEl.textContent = 'رفتن به آزمون‌ها';
    buttonEl.href = 'quizzes.html?v=1';
  }
}

if (numberEl) numberEl.textContent = `${fa(percent)}٪`;
if (fillEl) fillEl.style.width = `${percent}%`;

setText('#stat-chapters', fa(doneChapters));
setText('#stat-lessons', `${fa(doneLessons)} درس از ${fa(lessonIds.length)}`);
setText('#stat-challenges', fa(doneChallenges));
setText('#stat-challenges-note', `از ${fa(TOTAL_CHALLENGES)} چالش`);
setText('#stat-quizzes', fa(doneQuizzes));
setText('#stat-quizzes-note', `از ${fa(TOTAL_QUIZZES)} آزمون`);

// نوا همین وضعیت را در یک جملهٔ کوتاه می‌گوید.
function navaLine() {
  if (!doneLessons && !doneChallenges && !doneQuizzes) {
    return 'تازه شروع کردیم؛ بریم سراغ درس اول؟';
  }
  const steps = [];
  if (doneChapters) steps.push(`${fa(doneChapters)} فصل`);
  steps.push(`${fa(doneLessons)} درس`);
  const extras = [];
  if (doneChallenges) extras.push(`${fa(doneChallenges)} چالش حل کردی`);
  if (doneQuizzes) extras.push(`${fa(doneQuizzes)} آزمون دادی`);
  let line = `${steps.join(' و ')} را کامل کردی`;
  if (extras.length) line += `، ${extras.join(' و ')}`;
  return `${line}؛ همین‌طور ادامه بده!`;
}

const navaSay = document.querySelector('#nava-say');
if (navaSay) {
  const pendingWelcome = localStorage.getItem('aynovaNavaWelcomePending') === '1'
    && localStorage.getItem('aynovaFullAccess') === 'true';
  if (pendingWelcome) {
    // بعد از خرید فصل دوم، همان ربات انتخاب‌شده پیام خوش‌آمد را در باکس پیام می‌دهد.
    localStorage.removeItem('aynovaNavaWelcomePending');
    const robot = window.NavaIdentity ? window.NavaIdentity.selected() : { id: 'nava', name: 'نوا' };
    window.aynovaCelebration?.open?.({
      notice: true,
      eyebrow: 'فصل دوم',
      title: robot.id === 'nava' ? 'نوا' : `نوا · ${robot.name}`,
      message: window.NavaIdentity
        ? window.NavaIdentity.CHAT_WELCOME_MESSAGE
        : 'سلام به فصل دوم خوش اومدی بخش صحبت با نوا فعال شده هر وقت خواستی می تونیم باهم گپ بزنیم',
      href: 'chatbot.html?v=3',
      label: 'شروع گپ با نوا'
    });
  }
  navaSay.textContent = navaLine();
  navaSay.hidden = false;
}
