/* حساب‌های آی‌نوا
   هر یادگیرنده یک حساب با نام و رمز خودش دارد. رمز هیچ‌وقت به‌صورت متن ساده ذخیره نمی‌شود؛
   فقط مشتق‌شدهٔ آن با نمک تصادفی و PBKDF2 نگه داشته می‌شود تا کسی نتواند رمز دیگری را بخواند.
   کلید حساب‌ها با «ayn» شروع می‌شود (نه «aynova») تا پاک‌شدن پیشرفت در پایان نشست آن‌ها را پاک نکند.
*/
(function () {
  const ACCOUNTS_KEY = 'aynAccounts';
  const LAST_KEY = 'aynLastAccount';
  const ITERATIONS = 150000;
  const MIN_LENGTH = 6;

  function readMap() {
    if (window.aynStore) {
      const map = window.aynStore.get(ACCOUNTS_KEY, {});
      return map && typeof map === 'object' ? map : {};
    }
    try {
      const parsed = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeMap(map) {
    if (window.aynStore) {
      window.aynStore.set(ACCOUNTS_KEY, map);
      return;
    }
    try {
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(map));
    } catch {}
  }

  function text(value) {
    return String(value ?? '').trim().replace(/\s+/g, ' ');
  }

  // دو نفر با فاصلهٔ اضافه یا حروف بزرگ/کوچک نباید دو حساب جدا بشوند.
  function keyFor(firstName, lastName) {
    return `${text(firstName).toLowerCase()}|${text(lastName).toLowerCase()}`;
  }

  function toHex(bytes) {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function fromHex(hex) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
    }
    return bytes;
  }

  function randomSalt() {
    if (window.crypto?.getRandomValues) {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      return toHex(bytes);
    }
    let salt = '';
    for (let index = 0; index < 32; index += 1) salt += Math.floor(Math.random() * 16).toString(16);
    return salt;
  }

  async function derivePBKDF2(password, saltHex, iterations) {
    const subtle = window.crypto?.subtle;
    if (!subtle) throw new Error('no-subtle');
    const encoder = new TextEncoder();
    const key = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits({ name: 'PBKDF2', salt: fromHex(saltHex), iterations, hash: 'SHA-256' }, key, 256);
    return toHex(new Uint8Array(bits));
  }

  // پشتیبان برای مرورگرهایی که Web Crypto ندارند (مثلاً بازکردن فایل بدون https).
  function deriveFallback(password, saltHex, iterations) {
    let hash = 2166136261;
    const input = `${saltHex}:${password}:${saltHex}`;
    for (let round = 0; round < 4000; round += 1) {
      for (let index = 0; index < input.length; index += 1) {
        hash ^= input.charCodeAt(index) + round;
        hash = Math.imul(hash, 16777619) >>> 0;
      }
    }
    return `f${hash.toString(16)}${iterations}`;
  }

  async function derive(password, saltHex, iterations, algo) {
    if (algo === 'pbkdf2') return derivePBKDF2(password, saltHex, iterations);
    return deriveFallback(password, saltHex, iterations);
  }

  async function makeSecret(password) {
    const salt = randomSalt();
    const subtle = Boolean(window.crypto?.subtle);
    const algo = subtle ? 'pbkdf2' : 'fallback';
    const iterations = subtle ? ITERATIONS : 4000;
    const hash = await derive(password, salt, iterations, algo);
    return { algo, salt, iterations, hash };
  }

  function list() {
    const map = readMap();
    return Object.values(map)
      .filter((account) => account && account.key)
      .sort((first, second) => String(second.lastLoginAt || '').localeCompare(String(first.lastLoginAt || '')));
  }

  function hasAccounts() {
    return list().length > 0;
  }

  function find(firstName, lastName) {
    return readMap()[keyFor(firstName, lastName)] || null;
  }

  function last() {
    let key = '';
    try {
      key = localStorage.getItem(LAST_KEY) || '';
    } catch {
      return null;
    }
    if (key) {
      const account = readMap()[key];
      if (account) return account;
    }
    return list()[0] || null;
  }

  function remember(account) {
    try {
      localStorage.setItem(LAST_KEY, account.key);
    } catch {}
  }

  function forget() {
    try {
      localStorage.removeItem(LAST_KEY);
    } catch {}
  }

  function passwordProblem(password) {
    const value = String(password || '');
    if (!value) return 'رمز عبور را وارد کن.';
    if (value.length < MIN_LENGTH) return `رمز عبور باید حداقل ${MIN_LENGTH.toLocaleString('fa-IR')} نویسه باشد.`;
    if (value.length > 64) return 'رمز عبور خیلی بلند است.';
    return '';
  }

  function phoneDigits(value) {
    return String(value || '').replace(/[۰-۹]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)).replace(/\D/g, '');
  }

  // راهِ بازیابی رمز، همان اطلاعاتی است که هنگام ثبت‌نام داده شده:
  // نام و نام‌خانوادگی برای پیدا کردن حساب، و شمارهٔ والد برای مطمئن‌شدن از اینکه خودِ اوست.
  function canRecover(account, phone) {
    if (!account || !account.secret) return false;
    const expected = phoneDigits(account.parentPhone);
    return Boolean(expected) && expected === phoneDigits(phone);
  }

  function findByPhone(phone) {
    const digits = phoneDigits(phone);
    if (!digits) return null;
    return list().find((account) => phoneDigits(account.parentPhone) === digits) || null;
  }

  // «تکراری» یعنی همین نام و نام‌خانوادگی قبلاً حساب دارد (خودِ همان آدم است).
  // اگر فقط شمارهٔ والد تکراری باشد، احتمالاً خواهر و برادرند؛ آن یکی فقط هشدار است نه مانع.
  function findDuplicate({ firstName, lastName, parentPhone }) {
    const byName = find(firstName, lastName);
    if (byName) return { kind: 'name', account: byName };
    const byPhone = findByPhone(parentPhone);
    if (byPhone) return { kind: 'phone', account: byPhone };
    return null;
  }

  async function resetPassword(account, phone, newPassword) {
    if (!account || !account.secret) return { ok: false, reason: 'missing' };
    if (!canRecover(account, phone)) return { ok: false, reason: 'verify' };

    const problem = passwordProblem(newPassword);
    if (problem) return { ok: false, reason: 'password', message: problem };

    const secret = await makeSecret(newPassword);
    const map = readMap();
    const record = map[account.key];
    if (!record) return { ok: false, reason: 'missing' };
    record.secret = secret;
    record.passwordChangedAt = new Date().toISOString();
    map[record.key] = record;
    writeMap(map);
    return { ok: true, account: record };
  }

  // پیشرفت (درس‌ها، آزمون‌ها، امتیاز، کاراکتر) در همین مرورگر یک جا ذخیره می‌شود،
  // پس هنگام عوض‌شدن حساب از آن یک نسخه می‌گیریم و هنگام ورود دوباره برمی‌گردانیم.
  const PROGRESS_KEYS = [
    'aynovaLessons', 'aynovaQuiz1', 'aynovaQuiz2', 'aynovaQuiz3', 'aynovaQuiz4',
    'aynovaChallenge1', 'aynovaChallenge2', 'aynovaChallenge3',
    'aynovaCompletedChapters', 'aynovaChapterCelebrated', 'aynovaChapterRatings',
    'aynovaNavaPersonality', 'aynovaNavaFeedback', 'aynovaFullAccess', 'aynovaLearnerId',
    'aynovaNavaWelcomePending',
    'aynovaCharacter', 'aynovaCharacterSelection', 'aynovaPendingChapter',
    // اتاق نوا: آیتم‌های دریافت‌شده، لباس و اکسسوری نوا و چیدمان اتاق
    'aynRoomConfig'
  ];

  function clearProgress() {
    try {
      PROGRESS_KEYS.forEach((key) => localStorage.removeItem(key));
    } catch {}
  }

  function saveSnapshot() {
    const account = last();
    if (!account) return;
    const map = readMap();
    const record = map[account.key];
    if (!record) return;
    const progress = {};
    try {
      PROGRESS_KEYS.forEach((key) => {
        const value = localStorage.getItem(key);
        if (value !== null) progress[key] = value;
      });
    } catch {
      return;
    }
    record.progress = progress;
    record.savedAt = new Date().toISOString();
    map[record.key] = record;
    writeMap(map);
  }

  function restoreSnapshot(account) {
    clearProgress();
    const progress = account?.progress || {};
    try {
      Object.entries(progress).forEach(([key, value]) => {
        if (PROGRESS_KEYS.includes(key) && typeof value === 'string') localStorage.setItem(key, value);
      });
    } catch {}
  }

  function saveProfile(account) {
    const profile = {
      firstName: account.firstName || '',
      lastName: account.lastName || '',
      age: account.age || '',
      parentPhone: account.parentPhone || '',
      gender: account.gender || ''
    };
    try {
      Object.entries(profile).forEach(([field, value]) => {
        if (value) localStorage.setItem(`aynova${field.charAt(0).toUpperCase()}${field.slice(1)}`, value);
      });
      if (account.learnerId) localStorage.setItem('aynovaLearnerId', account.learnerId);
      if (account.character) localStorage.setItem('aynovaCharacter', account.character);
      if (account.characterSelection) localStorage.setItem('aynovaCharacterSelection', JSON.stringify(account.characterSelection));
    } catch {}
  }

  function startSession(account) {
    saveProfile(account);
    try {
      sessionStorage.setItem('aynovaSessionStarted', 'true');
    } catch {}
    remember(account);
  }

  async function register({ firstName, lastName, age, parentPhone, gender, password, keepProgress = false }) {
    const key = keyFor(firstName, lastName);
    const byName = find(firstName, lastName);
    if (byName) return { ok: false, reason: 'exists', account: byName };

    const problem = passwordProblem(password);
    if (problem) return { ok: false, reason: 'password', message: problem };

    // پیشرفت حساب قبلی این دستگاه حفظ می‌شود و حساب تازه از صفر شروع می‌کند.
    saveSnapshot();
    if (!keepProgress) clearProgress();
    const map = readMap();
    const secret = await makeSecret(password);
    const now = new Date().toISOString();
    const account = {
      key,
      firstName: text(firstName),
      lastName: text(lastName),
      age: String(age || ''),
      parentPhone: text(parentPhone),
      gender: String(gender || ''),
      secret,
      createdAt: now,
      lastLoginAt: now
    };

    map[key] = account;
    writeMap(map);
    startSession(account);
    return { ok: true, account };
  }

  async function login(account, password) {
    if (!account || !account.secret) return { ok: false, reason: 'missing' };

    // همیشه نسخهٔ تازهٔ حساب خوانده می‌شود؛ اگر رمز در همین صفحه عوض شده باشد،
    // آبجکت قدیمی در حافظه نباید رمز قبلی را قبول کند.
    const byKey = readMap()[account.key];
    const record = byKey || account;

    // برای حساب‌هایی که با الگوریتم قدیمی‌تر ساخته شده‌اند هم سازگاریم.
    let hash = '';
    try {
      hash = await derive(String(password || ''), record.secret.salt, record.secret.iterations, record.secret.algo);
    } catch {
      return { ok: false, reason: 'unsupported', message: 'این مرورگر نمی‌تواند رمز را بررسی کند. با https سایت را باز کن.' };
    }

    if (hash !== record.secret.hash) return { ok: false, reason: 'wrong' };

    // پیشرفت کسی که تا حالا وارد بوده ذخیره و پیشرفت این حساب بازگردانده می‌شود.
    saveSnapshot();

    const map = readMap();
    const fresh = map[record.key] || record;
    fresh.lastLoginAt = new Date().toISOString();
    map[fresh.key] = fresh;
    writeMap(map);
    restoreSnapshot(fresh);
    startSession(fresh);
    return { ok: true, account: fresh };
  }

  function remove(account) {
    if (!account) return;
    const map = readMap();
    delete map[account.key];
    writeMap(map);
  }

  // اگر نام یا مشخصات در پروفایل عوض شد، حساب هم همان مقدار را نگه می‌دارد
  // ولی کلید ورود ثابت می‌ماند تا رمز کاربر عوض نشود.
  function updateFromProfile(extra = {}) {
    const lastAccount = last();
    if (!lastAccount) return;
    const map = readMap();
    const account = map[lastAccount.key];
    if (!account) return;

    const nextFirstName = text(localStorage.getItem('aynovaFirstName'));
    if (nextFirstName && nextFirstName !== account.firstName) {
      // اگر نام عوض شد، ورودِ بعدی با نام تازه انجام می‌شود؛ رمز همان می‌ماند.
      const nextKey = keyFor(nextFirstName, account.lastName);
      if (!map[nextKey]) {
        delete map[account.key];
        account.firstName = nextFirstName;
        account.key = nextKey;
      }
    }
    account.lastName = text(localStorage.getItem('aynovaLastName')) || account.lastName;
    account.age = localStorage.getItem('aynovaAge') || account.age;
    account.parentPhone = text(localStorage.getItem('aynovaParentPhone')) || account.parentPhone;
    account.gender = localStorage.getItem('aynovaGender') || account.gender;
    if (extra.character) account.character = extra.character;
    if (extra.characterSelection) account.characterSelection = extra.characterSelection;
    if (extra.learnerId) account.learnerId = extra.learnerId;
    map[account.key] = account;
    writeMap(map);
    try {
      localStorage.setItem(LAST_KEY, account.key);
    } catch {}
  }

  function logout() {
    saveSnapshot();
    try {
      for (let index = localStorage.length - 1; index >= 0; index -= 1) {
        const key = localStorage.key(index);
        if (key && key.startsWith('aynova')) localStorage.removeItem(key);
      }
      sessionStorage.removeItem('aynovaSessionStarted');
    } catch {}
  }

  // خروج کامل از حساب: حسابِ همین دستگاه پاک می‌شود، پس بار بعد صفحهٔ ثبت‌نام
  // از صفر باز می‌شود و ورود با رمز قبلی ممکن نیست.
  function signOut() {
    remove(last());
    forget();
    try {
      for (let index = localStorage.length - 1; index >= 0; index -= 1) {
        const key = localStorage.key(index);
        if (key && key.startsWith('aynova')) localStorage.removeItem(key);
      }
      sessionStorage.removeItem('aynovaSessionStarted');
    } catch {}
  }

  window.aynAuth = {
    keyFor,
    list,
    hasAccounts,
    find,
    last,
    remember,
    forget,
    register,
    login,
    remove,
    logout,
    signOut,
    updateFromProfile,
    saveSnapshot,
    restoreSnapshot,
    clearProgress,
    passwordProblem,
    phoneDigits,
    canRecover,
    resetPassword,
    findByPhone,
    findDuplicate,
    minLength: MIN_LENGTH
  };
})();
