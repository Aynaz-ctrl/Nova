const questionForm = document.querySelector('#question-form');
const questionNotice = document.querySelector('#question-notice');
const introButton = document.querySelector('#intro-button');
const introNotice = document.querySelector('#intro-notice');
const heroLogin = document.querySelector('#hero-login');
const heroWelcome = document.querySelector('#hero-welcome');

// از همان اولین نگاه به صفحهٔ اول مشخص است که این دستگاه قبلاً حساب ساخته یا نه.
function greetReturningUser() {
  const account = window.aynAuth?.last?.();
  if (!heroLogin) return;
  if (!account) {
    if (heroWelcome) heroWelcome.hidden = true;
    return;
  }

  const name = String(account.firstName || '').trim() || 'دوست من';
  const insideSession = sessionStorage.getItem('aynovaSessionStarted');
  heroLogin.href = insideSession ? 'dashboard.html' : 'signup.html?v=8';
  heroLogin.textContent = '';
  const label = document.createElement('span');
  label.textContent = insideSession ? `ادامهٔ خانهٔ آی‌نوا` : `ادامه با ${name}`;
  const arrow = document.createElement('span');
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '←';
  heroLogin.append(label, arrow);

  if (heroWelcome) {
    heroWelcome.textContent = insideSession
      ? `سلام ${name}! خوش برگشتی؛ خانهٔ آی‌نوا منتظرت است.`
      : `سلام ${name}! اسم تو روی این دستگاه ذخیره شده؛ برای واردشدن فقط رمز عبور خودت را وارد کن.`;
    heroWelcome.hidden = false;
  }
}

greetReturningUser();

// افکت ورود: هر بخش وقتی به دید می‌رسد نرم بالا می‌آید.
function setupEntryMotion() {
  const targets = document.querySelectorAll(
    '.hero-copy > *, .hero-visual, .section-heading, .about-copy, .about-spotlight, .feature-card, .contact-copy, .question-form'
  );
  if (!targets.length) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;

  targets.forEach((element, index) => {
    element.classList.add('reveal');
    if (element.classList.contains('feature-card')) {
      element.style.setProperty('--reveal-delay', `${(index % 3) * 0.1}s`);
    }
  });

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

  targets.forEach((element) => observer.observe(element));
}

setupEntryMotion();

introButton.addEventListener('click', () => {
  introNotice.hidden = false;
});

function toEnglishDigits(value) {
  return value.replace(/[۰-۹]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit));
}

function showNotice(message, isError) {
  questionNotice.textContent = message;
  questionNotice.classList.toggle('error', isError);
  questionNotice.hidden = false;
  questionNotice.focus();
}

questionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const firstName = document.querySelector('#question-first-name').value.trim();
  const lastName = document.querySelector('#question-last-name').value.trim();
  const phone = toEnglishDigits(document.querySelector('#question-phone').value.trim());
  const question = document.querySelector('#question-text').value.trim();

  if (!firstName || !lastName || !phone || !question) {
    showNotice('لطفاً نام، نام خانوادگی، شمارهٔ همراه و سؤال خود را کامل کنید.', true);
    return;
  }

  if (!/^09\d{9}$/.test(phone)) {
    showNotice('لطفاً شمارهٔ همراه را به‌صورت یک شمارهٔ موبایل معتبر وارد کنید.', true);
    return;
  }

  try {
    const response = await fetch(aynApi('/api/questions'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firstName, lastName, phone, question })
    });
    if (!response.ok) throw new Error();
    questionForm.reset();
    showNotice('سؤال شما ثبت شد. به‌زودی با شما تماس می‌گیریم.', false);
  } catch {
    showNotice('ثبت سؤال انجام نشد. لطفاً دوباره تلاش کنید.', true);
  }
});
