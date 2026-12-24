const savedLessons = aynStore.get('aynovaLessons');
const courseData = {
  2: ['ساخت جیمیل بخش ۱', 'ساخت جیمیل بخش ۲', 'ورود و ثبت نام در هوش مصنوعی'],
  3: ['Prompt چیست؟', 'اصول پرامت نویسی بخش ۱', 'اصول پرامت نویسی بخش ۲', 'تست پرامت'],
  4: ['چت بات‌ها', 'ساخت تصویر', 'ساخت ویدئو', 'ساخت پاورپوینت']
};
const modal = document.querySelector('#payment-modal');
const paymentForm = document.querySelector('#payment-form');
const paymentError = document.querySelector('#payment-error');
const paymentDone = document.querySelector('#payment-done');
const paymentFirstName = document.querySelector('#payment-first-name');
const paymentLastName = document.querySelector('#payment-last-name');
const paymentPhone = document.querySelector('#payment-phone');
const paymentShot = document.querySelector('#payment-shot');
const paymentPreview = document.querySelector('#payment-preview');
const paymentPreviewImg = document.querySelector('#payment-preview-img');
const paymentSubmit = document.querySelector('#payment-submit');
const paymentDoneClose = document.querySelector('#payment-done-close');
const maxPaymentImageBytes = 8 * 1024 * 1024;
const allowedPaymentImageTypes = ['image/png', 'image/jpeg', 'image/webp'];
let paymentPreviewUrl = '';
let paymentBusy = false;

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

function showPaymentError(message) {
  paymentError.textContent = message;
  paymentError.hidden = false;
}

function clearPaymentPreview() {
  if (paymentPreviewUrl) URL.revokeObjectURL(paymentPreviewUrl);
  paymentPreviewUrl = '';
  paymentPreview.hidden = true;
  paymentPreviewImg.removeAttribute('src');
}

function resetPaymentForm() {
  paymentForm.reset();
  paymentError.hidden = true;
  paymentDone.hidden = true;
  paymentForm.hidden = false;
  clearPaymentPreview();
  paymentSubmit.disabled = false;
  paymentSubmit.textContent = 'ارسال اسکرین‌شات پرداخت';
  paymentBusy = false;
}

function closePayment() {
  if (paymentBusy) return;
  modal.hidden = true;
  paymentError.hidden = true;
}

// باز کردن بخش پرداخت کارت‌به‌کارت برای فصل‌های قفل‌شده (۲ تا ۴).
function openPaymentModal() {
  resetPaymentForm();
  paymentFirstName.value = localStorage.getItem('aynovaFirstName') || '';
  paymentLastName.value = localStorage.getItem('aynovaLastName') || '';
  paymentPhone.value = localStorage.getItem('aynovaParentPhone') || '';
  modal.hidden = false;
  if (!paymentFirstName.value) paymentFirstName.focus();
  else if (!paymentLastName.value) paymentLastName.focus();
  else paymentShot.focus();
}

document.querySelector('#payment-close').addEventListener('click', closePayment);
paymentDoneClose.addEventListener('click', closePayment);
modal.addEventListener('click', (event) => {
  if (event.target === modal) closePayment();
});

document.querySelectorAll('.locked-head').forEach((head) => {
  head.addEventListener('click', () => {
    if (localStorage.getItem('aynovaFullAccess') === 'true') {
      unlockCourses();
      return;
    }
    openPaymentModal();
  });
});

function paymentPhoneDigits(value) {
  return String(value || '').replace(/[۰-۹]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)).replace(/\D/g, '');
}

paymentShot.addEventListener('change', () => {
  paymentError.hidden = true;
  clearPaymentPreview();
  const file = paymentShot.files && paymentShot.files[0];
  if (!file) return;
  if (!allowedPaymentImageTypes.includes((file.type || '').toLowerCase())) {
    paymentShot.value = '';
    showPaymentError('فقط تصویر JPG، PNG یا WebP مجاز است.');
    return;
  }
  if (file.size > maxPaymentImageBytes) {
    paymentShot.value = '';
    showPaymentError('حجم تصویر بیش از حد مجاز است؛ حداکثر ۸ مگابایت.');
    return;
  }
  paymentPreviewUrl = URL.createObjectURL(file);
  paymentPreviewImg.src = paymentPreviewUrl;
  paymentPreview.hidden = false;
});

// اسکرین‌شات اول روی سرور بارگذاری می‌شود و بعد نشانی‌اش همراه مشخصات ثبت می‌شود.
function uploadPaymentImage(file) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', aynApi('/api/uploads/payment'));
    xhr.setRequestHeader('Content-Type', file.type || 'image/png');
    xhr.upload.addEventListener('progress', (event) => {
      if (!event.lengthComputable) return;
      const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
      paymentSubmit.textContent = `در حال بارگذاری… ${percent.toLocaleString('fa-IR')}٪`;
    });
    xhr.addEventListener('load', () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {}
      if (xhr.status === 201 && data.url) resolve(data);
      else reject(new Error(data.error || 'بارگذاری اسکرین‌شات انجام نشد؛ دوباره تلاش کن.'));
    });
    xhr.addEventListener('error', () => reject(new Error('ارتباط با سرور قطع شد؛ بارگذاری اسکرین‌شات انجام نشد.')));
    xhr.addEventListener('abort', () => reject(new Error('بارگذاری اسکرین‌شات متوقف شد.')));
    xhr.send(file);
  });
}

paymentForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (paymentBusy) return;
  paymentError.hidden = true;

  const firstName = paymentFirstName.value.trim();
  const lastName = paymentLastName.value.trim();
  const phone = paymentPhoneDigits(paymentPhone.value);
  const file = paymentShot.files && paymentShot.files[0];

  if (!firstName || !lastName) {
    showPaymentError('نام و نام خانوادگی را کامل وارد کن.');
    (firstName ? paymentLastName : paymentFirstName).focus();
    return;
  }
  if (phone && !/^09\d{9}$/.test(phone)) {
    showPaymentError('شمارهٔ تماس را درست وارد کن؛ مثل ۰۹۱۲۳۴۵۶۷۸۹.');
    paymentPhone.focus();
    return;
  }
  if (!file) {
    showPaymentError('اسکرین‌شات پرداخت را انتخاب کن.');
    paymentShot.focus();
    return;
  }
  if (!allowedPaymentImageTypes.includes((file.type || '').toLowerCase())) {
    showPaymentError('فقط تصویر JPG، PNG یا WebP مجاز است.');
    return;
  }
  if (file.size > maxPaymentImageBytes) {
    showPaymentError('حجم تصویر بیش از حد مجاز است؛ حداکثر ۸ مگابایت.');
    return;
  }

  paymentBusy = true;
  paymentSubmit.disabled = true;
  paymentSubmit.textContent = 'در حال بارگذاری…';
  try {
    const uploaded = await uploadPaymentImage(file);
    paymentSubmit.textContent = 'در حال ثبت درخواست…';
    const response = await fetch(aynApi('/api/payments'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName,
        lastName,
        phone,
        learnerId: localStorage.getItem('aynovaLearnerId') || '',
        screenshotUrl: uploaded.url
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'ثبت درخواست پرداخت انجام نشد؛ دوباره تلاش کن.');
    // پرداخت فقط پس از بررسی و تأیید مدیر باز می‌شود؛ این‌جا فقط درخواست ثبت می‌شود.
    paymentForm.hidden = true;
    paymentDone.hidden = false;
    paymentDoneClose.focus();
  } catch (error) {
    showPaymentError(error?.message || 'ارسال اسکرین‌شات انجام نشد؛ دوباره تلاش کن.');
  } finally {
    paymentBusy = false;
    paymentSubmit.disabled = false;
    paymentSubmit.textContent = 'ارسال اسکرین‌شات پرداخت';
  }
});

// اگر مدیر همین حالا دسترسی را باز کرده باشد، فصل‌های ۲ تا ۴ بدون رفرش باز می‌شوند.
window.addEventListener('aynova:access-changed', (event) => {
  if (event.detail?.fullAccess !== true) return;
  unlockCourses();
  if (!paymentBusy) modal.hidden = true;
});

// پیام ربات انتخاب‌شده بعد از خرید فصل دوم؛ مثل پیام‌های تبریک در یک باکس نمایش داده می‌شود.
function showNavaWelcome() {
  const identity = window.NavaIdentity;
  const robot = identity
    ? identity.selected()
    : { id: 'nava', name: 'نوا', src: 'assets/nava-standing.png?v=12' };
  const message = identity
    ? identity.CHAT_WELCOME_MESSAGE
    : 'سلام به فصل دوم خوش اومدی بخش صحبت با نوا فعال شده هر وقت خواستی می تونیم باهم گپ بزنیم';
  window.aynovaCelebration?.open?.({
    notice: true,
    eyebrow: 'فصل دوم',
    title: robot.id === 'nava' ? 'نوا' : `نوا · ${robot.name}`,
    message,
    href: 'chatbot.html?v=4',
    label: 'شروع گپ با نوا'
  });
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
