const auth = window.aynAuth;
const signupForm = document.querySelector('#signup-form');
const signupError = document.querySelector('#signup-error');
const loginPanel = document.querySelector('#login-panel');
const loginForm = document.querySelector('#login-form');
const loginError = document.querySelector('#login-error');
const loginPassword = document.querySelector('#login-password');
const loginHint = document.querySelector('#login-hint');
const pageEyebrow = document.querySelector('#page-eyebrow');
const pageTitle = document.querySelector('#page-title');
const authToast = document.querySelector('#auth-toast');
const switchToRegister = document.querySelector('#switch-to-register');
const switchToLogin = document.querySelector('#switch-to-login');
const switchToReset = document.querySelector('#switch-to-reset');
const resetPanel = document.querySelector('#reset-panel');
const resetForm = document.querySelector('#reset-form');
const resetError = document.querySelector('#reset-error');
const resetBack = document.querySelector('#reset-back');
const completionMessage = 'بعد از تکمیل کامل این بخش می‌توانید وارد بخش بعدی شوید.';

let loginTarget = null;
let pendingRemote = null;
let pending = false;
let toastTimer = 0;

function toEnglishDigits(value) {
  return value.replace(/[۰-۹]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit));
}

function displayName(account) {
  return `${account.firstName || ''} ${account.lastName || ''}`.trim() || 'دوست من';
}

function nextPage(account) {
  return account?.character ? 'dashboard.html' : 'characters.html?v=1';
}

function showToast(message) {
  authToast.textContent = message;
  authToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    authToast.hidden = true;
  }, 4000);
}

function showError(element, message) {
  element.textContent = message;
  element.hidden = false;
  element.focus();
}

function clearError(element) {
  element.hidden = true;
  element.textContent = '';
}

function busy(button, isBusy, label) {
  if (!button) return;
  button.disabled = isBusy;
  if (isBusy) {
    button.dataset.label = button.textContent;
    button.textContent = label || 'کمی صبر کن…';
    return;
  }
  if (button.dataset.label) button.textContent = button.dataset.label;
}

// اگر سرور آی‌نوا در دسترس باشد، پیش از ساختن حساب از آن می‌پرسیم
// که همین مشخصات قبلاً روی دستگاه دیگری ثبت شده یا نه. اگر سرور نبود،
// ثبت‌نام متوقف نمی‌شود و فقط بررسی محلی انجام می‌شود.
async function remoteDuplicate({ firstName, lastName, parentPhone }) {
  if (typeof aynApi !== 'function' || typeof fetch !== 'function') return { checked: false };
  const query = new URLSearchParams({ firstName, lastName, phone: parentPhone }).toString();
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 3500);
  try {
    const response = await fetch(`${aynApi('/api/learners/find')}?${query}`, {
      headers: { Accept: 'application/json' },
      signal: controller?.signal
    });
    if (!response.ok) return { checked: false };
    const data = await response.json();
    return {
      checked: true,
      duplicate: Boolean(data?.found) && data?.match !== 'phone',
      match: data?.match || '',
      phoneMatch: Boolean(data?.phoneMatch),
      learnerId: data?.learnerId || null,
      profile: data?.profile || null
    };
  } catch {
    return { checked: false };
  } finally {
    clearTimeout(timer);
  }
}

// اگر این دستگاه قبلاً (قبل از اضافه‌شدن رمز) ثبت‌نام کرده باشد،
// فیلدها با همان اطلاعات پر می‌شوند و پیشرفت قبلی با ساختن حساب حفظ می‌شود.
function prefillFromExistingProfile() {
  if (!auth || auth.hasAccounts()) return false;
  const legacy = {
    '#first-name': localStorage.getItem('aynovaFirstName'),
    '#last-name': localStorage.getItem('aynovaLastName'),
    '#age': localStorage.getItem('aynovaAge'),
    '#parent-phone': localStorage.getItem('aynovaParentPhone')
  };
  if (!legacy['#first-name']) return false;
  Object.entries(legacy).forEach(([selector, value]) => {
    const field = document.querySelector(selector);
    if (field && value) field.value = value;
  });
  const gender = localStorage.getItem('aynovaGender');
  const radio = gender ? document.querySelector(`input[name="gender"][value="${gender}"]`) : null;
  if (radio) radio.checked = true;
  showToast('اطلاعات قبلی‌ات را آوردیم؛ فقط یک رمز دلخواه انتخاب کن تا حسابت ساخته شود.');
  return true;
}

// صفحه سه حالت دارد: ورود با رمز برای کسی که قبلاً حساب ساخته،
// ساخت حساب برای کسی که تازه می‌آید، و انتخاب رمز تازه برای کسی که رمزش را فراموش کرده.
function setMode(mode, account) {
  const isLogin = mode === 'login';
  const isReset = mode === 'reset';

  if (isLogin || isReset) {
    // فقط وقتی حساب مشخصی داده نشده باشد، سراغ آخرین حساب این دستگاه می‌رویم؛
    // وگرنه ممکن بود با نام تازه‌ای که کاربر نوشته، حساب یک نفر دیگر باز شود.
    loginTarget = account !== undefined ? account : (auth?.last?.() || null);
  }

  if (isLogin) {
    pageEyebrow.textContent = 'ادامهٔ مسیر';
    pageTitle.textContent = 'ورود با رمز عبور';
  } else if (isReset) {
    pageEyebrow.textContent = 'فراموشی رمز';
    pageTitle.textContent = 'رمز عبور تازه';
    const resetFirstName = document.querySelector('#reset-first-name');
    if (resetFirstName && !resetFirstName.value && loginTarget) {
      resetFirstName.value = loginTarget.firstName || '';
      document.querySelector('#reset-last-name').value = loginTarget.lastName || '';
    }
  } else {
    pageEyebrow.textContent = 'شروع مسیر';
    pageTitle.textContent = 'اطلاعات اولیه';
    prefillFromExistingProfile();
  }

  loginPanel.hidden = !isLogin;
  if (loginHint) loginHint.hidden = !(isLogin && loginTarget?.remote);
  resetPanel.hidden = !isReset;
  signupForm.hidden = isLogin || isReset;
  // دکمهٔ «قبلاً حساب ساختم» همیشه در حالت ساخت حساب دیده می‌شود تا کسی که
  // حسابش را قبلاً ساخته (حتی روی دستگاه دیگر) راه ورود با رمز را گم نکند.
  switchToLogin.hidden = isLogin || isReset;
  if (isLogin) loginPassword.focus();
  else if (isReset) document.querySelector('#reset-first-name').focus();
  else document.querySelector('#first-name').focus();
}

function emphasizeLoginSwitch() {
  switchToLogin.classList.add('is-highlight');
}

function clearLoginSwitchEmphasis() {
  switchToLogin.classList.remove('is-highlight');
}

// حساب تکراری‌ای که فقط روی سرور پیدا شده را برای ورود با رمز آماده می‌کنیم.
// فقط وقتی شمارهٔ والد هم با همان حساب یکی باشد، اجازهٔ ورود روی این دستگاه داده می‌شود.
function remoteAccountTarget({ firstName, lastName, parentPhone, phoneMatch, learnerId, profile }) {
  if (!phoneMatch) return null;
  return {
    key: `remote:${auth?.keyFor ? auth.keyFor(firstName, lastName) : `${firstName}|${lastName}`}`,
    firstName,
    lastName,
    parentPhone: auth?.phoneDigits ? auth.phoneDigits(parentPhone) : parentPhone,
    age: profile?.age || '',
    gender: profile?.gender || '',
    learnerId: learnerId || null,
    remote: true
  };
}

// دکمهٔ چشم رمز را نشان می‌دهد تا بچه‌ها اشتباه تایپ نکنند.
document.querySelectorAll('.peek').forEach((button) => {
  button.addEventListener('click', () => {
    const input = document.querySelector(`#${button.dataset.target}`);
    if (!input) return;
    const visible = input.type === 'text';
    input.type = visible ? 'password' : 'text';
    button.setAttribute('aria-pressed', String(!visible));
    button.setAttribute('aria-label', visible ? 'نمایش رمز عبور' : 'پنهان‌کردن رمز عبور');
  });
});

switchToRegister.addEventListener('click', () => {
  pendingRemote = null;
  clearLoginSwitchEmphasis();
  setMode('register');
  clearError(loginError);
  showToast('مشخصات و یک رمز دلخواه بنویس تا حساب تازه بسازیم.');
});

switchToLogin.addEventListener('click', async () => {
  const typedFirst = document.querySelector('#first-name').value.trim();
  const typedLast = document.querySelector('#last-name').value.trim();
  const typedPhone = toEnglishDigits(document.querySelector('#parent-phone').value.trim());
  const sameName = (first, last) => first.toLowerCase() === typedFirst.toLowerCase() && last.toLowerCase() === typedLast.toLowerCase();
  const local = typedFirst && typedLast ? auth?.find(typedFirst, typedLast) : null;
  const matchesPending = pendingRemote && typedFirst && typedLast
    && sameName(pendingRemote.firstName, pendingRemote.lastName);
  let target = local || (matchesPending ? pendingRemote : null);
  let phoneMismatch = false;

  // اگر روی این دستگاه حسابی نیست، سرور را هم با همان نام و شمارهٔ والد می‌پرسیم؛
  // حساب موجود روی دستگاه دیگر فقط با شمارهٔ والدِ همان حساب باز می‌شود.
  if (!target && typedFirst && typedLast && typedPhone) {
    const remote = await remoteDuplicate({ firstName: typedFirst, lastName: typedLast, parentPhone: typedPhone });
    if (remote.checked && remote.duplicate) {
      pendingRemote = remoteAccountTarget({ firstName: typedFirst, lastName: typedLast, parentPhone: typedPhone, ...remote });
      if (pendingRemote) target = pendingRemote;
      else phoneMismatch = true;
    }
  }

  setMode('login', target || null);
  clearError(signupError);
  clearError(resetError);
  clearLoginSwitchEmphasis();
  if (phoneMismatch) {
    showError(loginError, 'این نام قبلاً حساب ساخته، ولی شمارهٔ والدی که نوشتی با شمارهٔ همان حساب یکی نیست. همان شمارهٔ والدِ هنگام ثبت‌نام را در «ساخت حساب» بنویس و باز روی «قبلاً حساب ساختم» بزن.');
  } else if (!loginTarget) {
    showError(loginError, 'با این مشخصات حسابی پیدا نشد. نام و نام خانوادگی و شمارهٔ والدت را همان‌طور که هنگام ثبت‌نام نوشتی در «ساخت حساب» بنویس و باز روی «قبلاً حساب ساختم» بزن.');
  } else if (loginTarget.remote) {
    showToast('خوش برگشتی! رمزت را بنویس تا وارد شوی.');
  }
});

switchToReset.addEventListener('click', () => {
  setMode('reset', loginTarget);
  clearError(loginError);
  showToast('نام و شمارهٔ والدت را بنویس و یک رمز تازه برای خودت انتخاب کن.');
});

resetBack.addEventListener('click', () => {
  setMode('login');
  clearError(resetError);
});

resetForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (pending) return;
  clearError(resetError);

  const firstName = document.querySelector('#reset-first-name').value.trim();
  const lastName = document.querySelector('#reset-last-name').value.trim();
  const phone = document.querySelector('#reset-phone').value.trim();
  const password = document.querySelector('#reset-password').value;
  const confirm = document.querySelector('#reset-password-confirm').value;
  const submit = resetForm.querySelector('button[type="submit"]');

  if (!firstName || !lastName || !phone) {
    showError(resetError, 'نام، نام خانوادگی و شمارهٔ تماس والد را کامل بنویس.');
    return;
  }

  if (!/^09\d{9}$/.test(toEnglishDigits(phone))) {
    showError(resetError, 'شمارهٔ والد باید یک شمارهٔ موبایل معتبر باشد که با ۰۹ شروع شود.');
    document.querySelector('#reset-phone').focus();
    return;
  }

  if (!auth) {
    showError(resetError, 'در این مرورگر انجام نشد. صفحه را یک‌بار تازه کن و دوباره تلاش کن.');
    return;
  }

  const account = auth.find(firstName, lastName);
  if (!account) {
    showError(resetError, 'با این نام حسابی روی این دستگاه پیدا نشد. نام و نام خانوادگی را همان‌طور که هنگام ثبت‌نام نوشتی وارد کن.');
    return;
  }

  if (!auth.canRecover(account, phone)) {
    showError(resetError, 'این شماره با شمارهٔ والدی که هنگام ثبت‌نام ثبت شده یکی نیست. همان شماره را وارد کن یا از والدت بپرس.');
    document.querySelector('#reset-phone').focus();
    return;
  }

  const passwordProblem = auth.passwordProblem(password);
  if (passwordProblem) {
    showError(resetError, passwordProblem);
    document.querySelector('#reset-password').focus();
    return;
  }

  if (password !== confirm) {
    showError(resetError, 'رمز تازه و تکرارش با هم یکی نیستند. یک‌بار دیگر هر دو را بنویس.');
    document.querySelector('#reset-password-confirm').focus();
    return;
  }

  pending = true;
  busy(submit, true, 'ذخیرهٔ رمز…');
  try {
    const result = await auth.resetPassword(account, phone, password);

    if (!result.ok) {
      showError(resetError, result.message || 'رمز تازه ذخیره نشد. دوباره تلاش کن.');
      return;
    }

    resetForm.reset();
    setMode('login', result.account || account);
    loginPassword.value = '';
    loginPassword.focus();
    showError(loginError, `رمز ${displayName(account)} عوض شد. حالا با رمز تازه‌ات وارد شو.`);
    showToast('رمز عبور تازه ذخیره شد؛ با همان رمز وارد شو.');
  } catch {
    showError(resetError, 'رمز تازه ذخیره نشد. اتصال یا مرورگر را بررسی کن و دوباره تلاش کن.');
  } finally {
    pending = false;
    busy(submit, false);
  }
});

signupForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (pending) return;
  clearError(signupError);

  const firstName = document.querySelector('#first-name').value.trim();
  const lastName = document.querySelector('#last-name').value.trim();
  const parentPhone = document.querySelector('#parent-phone').value.trim();
  const age = document.querySelector('#age').value;
  const gender = document.querySelector('input[name="gender"]:checked');
  const password = document.querySelector('#password').value;
  const confirm = document.querySelector('#password-confirm').value;
  const submit = signupForm.querySelector('button[type="submit"]');

  if (!firstName || !lastName || !parentPhone || !age || !gender) {
    showError(signupError, completionMessage);
    return;
  }

  const phoneDigits = toEnglishDigits(parentPhone);
  if (!/^09\d{9}$/.test(phoneDigits)) {
    showError(signupError, 'لطفاً شمارهٔ تماس والد را به‌صورت یک شمارهٔ موبایل معتبر وارد کنید.');
    return;
  }

  if (!auth) {
    showError(signupError, 'ساخت حساب در این مرورگر انجام نشد. صفحه را یک‌بار تازه کن و دوباره تلاش کن.');
    return;
  }

  const passwordProblem = auth.passwordProblem(password);
  if (passwordProblem) {
    showError(signupError, passwordProblem);
    document.querySelector('#password').focus();
    return;
  }

  if (password !== confirm) {
    showError(signupError, 'رمز عبور و تکرارش با هم یکی نیستند. یک‌بار دیگر هر دو را بنویس.');
    document.querySelector('#password-confirm').focus();
    return;
  }

  // جلوی حساب تکراری را می‌گیریم: اگر این نام قبلاً حساب دارد،
  // حساب دوم ساخته نمی‌شود و همان کاربر باید رمزش را وارد کند.
  const duplicate = auth.findDuplicate({ firstName, lastName, parentPhone: phoneDigits });
  if (duplicate && duplicate.kind === 'name') {
    pendingRemote = null;
    clearLoginSwitchEmphasis();
    setMode('login', duplicate.account);
    showError(loginError, 'این اطلاعات تکراری است؛ با این نام قبلاً حساب ساخته شده. اگر خودتی، رمز عبورت را وارد کن.');
    showToast('این اطلاعات تکراری است؛ وارد حساب همان نام شو.');
    return;
  }

  if (duplicate && duplicate.kind === 'phone') {
    showToast(`این شمارهٔ والد قبلاً برای حساب «${displayName(duplicate.account)}» ثبت شده. اگر خواهر یا برادر او هستی مشکلی نیست؛ وگرنه شمارهٔ خودت را بنویس.`);
  }

  // اگر سرور در دسترس باشد، تکراری‌بودن روی دستگاه‌های دیگر هم بررسی می‌شود.
  const remote = await remoteDuplicate({ firstName, lastName, parentPhone: phoneDigits });
  if (remote.checked && remote.duplicate) {
    pendingRemote = remoteAccountTarget({ firstName, lastName, parentPhone: phoneDigits, ...remote });
    emphasizeLoginSwitch();
    showError(
      signupError,
      pendingRemote
        ? 'این اطلاعات تکراری است؛ با این مشخصات قبلاً حساب ساخته شده. اگر خودتی، دکمهٔ «قبلاً حساب ساختم؛ می‌خواهم با رمز عبور وارد شوم» را بزن و رمزت را وارد کن.'
        : 'این اطلاعات تکراری است؛ با این مشخصات قبلاً حساب ساخته شده، ولی شمارهٔ والد با شماره‌ای که قبلاً ثبت شده یکی نیست. همان شمارهٔ والد را وارد کن تا بتوانی با رمز عبورت وارد شوی.'
    );
    showToast('این اطلاعات تکراری است؛ با همین مشخصات قبلاً حساب ساخته شده.');
    return;
  }

  pending = true;
  busy(submit, true, 'ساخت حساب…');
  const keepProgress = !auth.hasAccounts();
  try {
    const result = await auth.register({ firstName, lastName, age, parentPhone: phoneDigits, gender: gender.value, password, keepProgress });

    if (!result.ok) {
      if (result.reason === 'exists') {
        pendingRemote = null;
        setMode('login', result.account);
        showError(loginError, 'این نام قبلاً حساب ساخته است. رمز عبورت را وارد کن.');
      } else {
        showError(signupError, result.message || 'ساخت حساب انجام نشد. دوباره تلاش کن.');
      }
      return;
    }

    localStorage.removeItem('aynovaFullAccess');

    try {
      const response = await fetch(aynApi('/api/learners'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: firstName,
          profile: { firstName, lastName, age, parentPhone: phoneDigits, gender: gender.value },
          character: { gender: gender.value }
        })
      });
      if (response.ok) {
        const data = await response.json();
        if (data?.learner?.id) {
          localStorage.setItem('aynovaLearnerId', data.learner.id);
          auth.updateFromProfile({ learnerId: data.learner.id });
        }
      }
    } catch {}

    window.location.href = 'characters.html?v=1';
  } catch {
    showError(signupError, 'ساخت حساب انجام نشد. اتصال یا مرورگر را بررسی کن و دوباره تلاش کن.');
  } finally {
    pending = false;
    busy(submit, false);
  }
});

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (pending) return;
  clearError(loginError);

  const password = loginPassword.value;
  const submit = loginForm.querySelector('button[type="submit"]');

  if (!auth) {
    showError(loginError, 'ورود در این مرورگر انجام نشد. صفحه را یک‌بار تازه کن و دوباره تلاش کن.');
    return;
  }

  if (!loginTarget) {
    showError(loginError, 'با این مشخصات حسابی پیدا نشد. نام و نام خانوادگی و شمارهٔ والدت را همان‌طور که هنگام ثبت‌نام نوشتی در «ساخت حساب» بنویس و باز روی «قبلاً حساب ساختم» بزن.');
    return;
  }

  if (!password) {
    showError(loginError, 'رمز عبورت را وارد کن.');
    loginPassword.focus();
    return;
  }

  // حسابی که قبلاً روی دستگاه دیگری ساخته شده: چون نام و شمارهٔ والدش تأیید
  // شده، همان رمزی که کاربر وارد می‌کند روی این دستگاه حساب را باز می‌کند.
  const localAccount = auth.find(loginTarget.firstName, loginTarget.lastName);
  if (!localAccount && loginTarget.remote) {
    const passwordProblem = auth.passwordProblem(password);
    if (passwordProblem) {
      showError(loginError, passwordProblem);
      loginPassword.focus();
      return;
    }

    pending = true;
    busy(submit, true, 'در حال ورود…');
    try {
      const result = await auth.register({
        firstName: loginTarget.firstName,
        lastName: loginTarget.lastName,
        age: loginTarget.age || localStorage.getItem('aynovaAge') || '',
        parentPhone: loginTarget.parentPhone || localStorage.getItem('aynovaParentPhone') || '',
        gender: loginTarget.gender || localStorage.getItem('aynovaGender') || '',
        password,
        keepProgress: !auth.hasAccounts()
      });

      if (!result.ok) {
        showError(loginError, result.message || 'ورود انجام نشد. دوباره تلاش کن.');
        return;
      }

      if (loginTarget.learnerId) {
        localStorage.setItem('aynovaLearnerId', loginTarget.learnerId);
        auth.updateFromProfile({ learnerId: loginTarget.learnerId });
      }
      pendingRemote = null;
      window.location.href = nextPage(result.account);
      return;
    } catch {
      showError(loginError, 'ورود انجام نشد. اتصال یا مرورگر را بررسی کن و دوباره تلاش کن.');
      return;
    } finally {
      pending = false;
      busy(submit, false);
    }
  }

  if (!localAccount) {
    showError(loginError, 'حسابی روی این دستگاه نیست. یک‌بار صفحه را تازه کن.');
    return;
  }

  pending = true;
  busy(submit, true, 'در حال ورود…');
  try {
    const result = await auth.login(localAccount, password);

    if (!result.ok) {
      const message = result.reason === 'wrong'
        ? 'رمز عبور درست نیست. دوباره امتحان کن؛ دکمهٔ نمایش رمز هم می‌تواند کمکت کند.'
        : result.message || 'ورود انجام نشد. دوباره تلاش کن.';
      showError(loginError, message);
      loginPassword.select();
      return;
    }

    pendingRemote = null;
    window.location.href = nextPage(result.account);
  } catch {
    showError(loginError, 'ورود انجام نشد. اتصال یا مرورگر را بررسی کن و دوباره تلاش کن.');
  } finally {
    pending = false;
    busy(submit, false);
  }
});

// از همان لحظهٔ بازشدن صفحه، اگر قبلاً حسابی ساخته شده باشد،
// صفحه مستقیم در حالت «ورود با رمز» باز می‌شود.
setMode(auth?.hasAccounts() && !new URLSearchParams(window.location.search).has('new') ? 'login' : 'register');
