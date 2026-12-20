const savedLessons = aynStore.get('aynovaLessons');
const courseData = {
  2: ['ساخت جیمیل بخش ۱', 'ساخت جیمیل بخش ۲', 'ورود و ثبت نام در هوش مصنوعی'],
  3: ['Prompt چیست؟', 'اصول پرامت نویسی بخش ۱', 'اصول پرامت نویسی بخش ۲', 'تست پرامت'],
  4: ['چت بات‌ها', 'ساخت تصویر', 'ساخت ویدئو', 'ساخت پاورپوینت']
};
const modal = document.querySelector('#payment-modal');
const paymentForm = document.querySelector('#payment-form');
const paymentError = document.querySelector('#payment-error');

function updateChecks(scope = document) {
  scope.querySelectorAll('.check').forEach((mark) => {
    const done = Boolean(savedLessons[mark.dataset.lesson]);
    mark.classList.toggle('done', done);
    mark.textContent = done ? '✓' : '';
  });
}

function setupChapter(chapter) {
  const head = chapter.querySelector('.chapter-head');
  const list = chapter.querySelector('.lesson-list');
  if (!head || !list) return;
  list.classList.toggle('is-hidden', !chapter.classList.contains('open'));
  head.setAttribute('aria-expanded', String(chapter.classList.contains('open')));
  head.addEventListener('click', () => {
    const open = chapter.classList.toggle('open');
    list.classList.toggle('is-hidden', !open);
    head.setAttribute('aria-expanded', String(open));
  });
}

document.querySelectorAll('.chapter:not(.locked)').forEach(setupChapter);
updateChecks();
const lessonCount = document.querySelector('#lesson-count');
if (lessonCount) {
  const marks = document.querySelectorAll('#chapter-1-lessons .check');
  const done = [...marks].filter((mark) => savedLessons[mark.dataset.lesson]).length;
  lessonCount.textContent = `${done.toLocaleString('fa-IR')} از ${marks.length.toLocaleString('fa-IR')} درس تکمیل شده`;
}

function closePayment() {
  modal.hidden = true;
  paymentError.hidden = true;
}

document.querySelector('#payment-close').addEventListener('click', closePayment);
modal.addEventListener('click', (event) => {
  if (event.target === modal) closePayment();
});

document.querySelectorAll('.locked-head').forEach((head) => {
  head.addEventListener('click', () => {
    if (localStorage.getItem('aynovaFullAccess') === 'true') {
      unlockCourses();
      return;
    }
    modal.hidden = false;
    document.querySelector('#card-number').focus();
  });
});

paymentForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = [...paymentForm.querySelectorAll('input')];
  if (fields.some((field) => !field.value.trim())) {
    paymentError.hidden = false;
    return;
  }
  localStorage.setItem('aynovaFullAccess', 'true');
  // پیام خوش‌آمد ربات انتخاب‌شده در داشبورد هم یک‌بار نشان داده می‌شود.
  localStorage.setItem('aynovaNavaWelcomePending', '1');
  closePayment();
  unlockCourses();
  showNavaWelcome();
  // خرید همان‌جا به سرور هم فرستاده می‌شود تا بخش چت بدون معطلی برای این کاربر باز شود.
  window.aynovaSync?.save?.();
});

// پیام ربات انتخاب‌شده بعد از خرید فصل دوم؛ تصویر و نام همان رباتی است که کاربر انتخاب کرده.
function showNavaWelcome() {
  const card = document.querySelector('#nava-welcome');
  if (!card) return;
  const identity = window.NavaIdentity;
  const robot = identity
    ? identity.selected()
    : { id: 'nava', name: 'نوا', src: 'assets/nava-standing.png?v=12' };
  const image = document.querySelector('#nava-welcome-image');
  const robotName = document.querySelector('#nava-welcome-name');
  const text = document.querySelector('#nava-welcome-text');
  if (image) {
    image.src = robot.src;
    image.alt = robot.id === 'nava' ? 'ربات نوا' : `ربات نوا در شخصیت ${robot.name}`;
  }
  if (robotName) robotName.textContent = robot.id === 'nava' ? 'نوا' : `نوا · ${robot.name}`;
  if (text) {
    text.textContent = identity
      ? identity.CHAT_WELCOME_MESSAGE
      : 'سلام به فصل دوم خوش اومدی بخش صحبت با نوا فعال شده هر وقت خواستی می تونیم باهم گپ بزنیم';
  }
  card.hidden = false;
  if (typeof card.scrollIntoView === 'function') card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function unlockCourses() {
  document.querySelectorAll('.chapter.locked').forEach((chapter) => {
    const number = chapter.dataset.chapter;
    const lessons = courseData[number];
    if (!lessons) return;
    const title = chapter.querySelector('strong').textContent;
    chapter.classList.remove('locked');
    chapter.classList.add('unlocked');
    chapter.innerHTML = '';

    const head = document.createElement('button');
    head.className = 'chapter-head';
    head.type = 'button';
    head.setAttribute('aria-expanded', 'false');
    head.innerHTML = `<span class="chapter-copy"><strong>${title}</strong><small>۰ از ${lessons.length} درس تکمیل شده</small></span><span class="status available">در دسترس</span><span class="chapter-toggle" aria-hidden="true">⌄</span>`;

    const list = document.createElement('ul');
    list.className = 'lesson-list is-hidden';
    lessons.forEach((lesson, index) => {
      const id = `${number}-${index + 1}`;
      const item = document.createElement('li');
      item.innerHTML = `<a class="lesson-row" href="lesson.html?v=7&lesson=${id}"><span>${lesson}</span><span class="check" data-lesson="${id}" aria-hidden="true"></span></a>`;
      list.append(item);
    });
    chapter.append(head, list);
    setupChapter(chapter);
    updateChecks(chapter);
  });
}

if (localStorage.getItem('aynovaFullAccess') === 'true') unlockCourses();

// پیام جشن پایان فصل، همان‌جا در صفحهٔ دوره‌ها نمایش داده می‌شود.
const chapterTitles = {
  1: 'آشنایی با دنیای هوش مصنوعی',
  2: 'جیمیل و ورود',
  3: 'هنر Prompt نویسی',
  4: 'معرفی ابزارهای AI'
};

function openChapterCelebration() {
  const fromUrl = new URLSearchParams(window.location.search).get('celebrate');
  const pending = localStorage.getItem('aynovaPendingChapter');
  let chapter = Number(fromUrl || pending || 0);

  // اگر فصلی کامل شده ولی پیامش هنوز دیده نشده، همان پیام یک‌بار نشان داده می‌شود.
  if (!chapter) {
    const celebrated = aynStore.get('aynovaChapterCelebrated');
    const complete = Object.keys(chapterTitles).map(Number).find((id) => {
      const total = id === 1 || id === 2 ? 3 : 4;
      const done = [...Array(total)].every((_, index) => savedLessons[`${id}-${index + 1}`]);
      return done && !celebrated[id];
    });
    chapter = complete || 0;
  }

  if (!chapter || !chapterTitles[chapter]) return;

  localStorage.removeItem('aynovaPendingChapter');
  const celebrated = aynStore.get('aynovaChapterCelebrated');
  celebrated[chapter] = true;
  aynStore.set('aynovaChapterCelebrated', celebrated);

  if (fromUrl && window.history?.replaceState) {
    window.history.replaceState(null, '', 'courses.html?v=11');
  }

  window.aynovaCelebration?.open({
    chapter,
    chapterMode: true,
    eyebrow: 'تبریک! فصل تمام شد',
    title: `فصل ${chapter.toLocaleString('fa-IR')} را کامل کردی`,
    message: `آفرین! همهٔ درس‌های «${chapterTitles[chapter]}» را با موفقیت گذراندی. پر قدرت ادامه بده تا به مدرک آی‌نوا برسی؛ آزمون این فصل هم برایت باز شد.`,
    href: `quizzes.html?v=1&quiz=${chapter}`,
    label: 'رفتن به آزمون فصل'
  });
}

openChapterCelebration();
