const questionForm = document.querySelector('#question-form');
const questionNotice = document.querySelector('#question-notice');
const introButton = document.querySelector('#intro-button');
const introNotice = document.querySelector('#intro-notice');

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
