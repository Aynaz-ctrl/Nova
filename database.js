const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const classUtils = require('./class-utils.js');

// مسیر داده به ترتیب: متغیر DATA_DIR، دیسک پایدار لیارا (/data)، پوشهٔ data کنار پروژه.
// روی لیارا دیسک به /data وصل می‌شود تا دیتابیس بین استقرارها پاک نشود.
function resolveDataDirectory() {
  if (process.env.DATA_DIR) return process.env.DATA_DIR;
  const diskPath = '/data';
  try {
    if (fs.statSync(diskPath).isDirectory()) {
      fs.accessSync(diskPath, fs.constants.W_OK);
      return diskPath;
    }
  } catch {}
  return path.join(__dirname, 'data');
}

const dataDirectory = resolveDataDirectory();
const filePath = path.join(dataDirectory, 'database.json');

function emptyDatabase() {
  return { learners: {} };
}

// اگر فایل دیتابیس خراب یا نصفه باشد، سرور نباید از کار بیفتد:
// نسخهٔ خراب کنار گذاشته می‌شود و با دیتابیس تازه ادامه می‌دهیم.
function read() {
  if (!fs.existsSync(filePath)) {
    const fresh = emptyDatabase();
    write(fresh);
    return fresh;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || !parsed.learners || typeof parsed.learners !== 'object') {
      throw new Error('invalid-database');
    }
    return parsed;
  } catch {
    try {
      fs.copyFileSync(filePath, `${filePath}.corrupt-${Date.now()}`);
    } catch {}
    const fresh = emptyDatabase();
    write(fresh);
    return fresh;
  }
}

function write(database) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(database, null, 2)}\n`);
  fs.renameSync(temporaryPath, filePath);
}

function getLearner(id) {
  const database = read();
  return database.learners[id] || null;
}

function upsertLearner(id, name, profile = {}, character = null) {
  const database = read();
  const learner = database.learners[id] || { id, name: 'دوست من', profile: {}, character: null, fullAccess: false, lessons: {}, quizzes: {}, challenges: {}, messages: [], createdAt: new Date().toISOString() };
  learner.name = name || learner.name;
  learner.profile = { ...learner.profile, ...profile };
  if (character) learner.character = character;
  learner.updatedAt = new Date().toISOString();
  database.learners[id] = learner;
  write(database);
  return learner;
}

function saveProgress(id, progress) {
  const database = read();
  const learner = database.learners[id];
  if (!learner) return null;
  const timestamp = new Date().toISOString();
  learner.lessons = learner.lessons || {};
  learner.quizzes = learner.quizzes || {};
  learner.challenges = learner.challenges || {};
  learner.activity = learner.activity || [];

  Object.entries(progress.lessons || {}).forEach(([lessonId, complete]) => {
    if (complete && !learner.lessons[lessonId]) learner.activity.push({ type: 'lesson', points: 10, createdAt: timestamp });
  });
  Object.entries(progress.quizzes || {}).forEach(([quizId, result]) => {
    if (result?.score && learner.quizzes[quizId]?.score !== result.score) learner.activity.push({ type: 'quiz', points: result.score, createdAt: timestamp });
  });
  Object.entries(progress.challenges || {}).forEach(([challengeId, result]) => {
    if (result?.score && learner.challenges[challengeId]?.score !== result.score) learner.activity.push({ type: 'challenge', points: result.score, createdAt: timestamp });
  });

  learner.lessons = progress.lessons || learner.lessons;
  learner.quizzes = progress.quizzes || learner.quizzes;
  learner.challenges = progress.challenges || learner.challenges;
  learner.profile = { ...learner.profile, ...(progress.profile || {}) };
  if (progress.character) learner.character = progress.character;
  // دسترسی فصل‌های ۲ تا ۴ فقط از پنل مدیریت داده می‌شود؛ کلاینت نمی‌تواند خودش باز کند.
  learner.activity = learner.activity.slice(-1000);
  learner.updatedAt = timestamp;
  write(database);
  return learner;
}

function addMessage(id, role, text) {
  const database = read();
  const learner = database.learners[id];
  if (!learner) return null;
  learner.messages.push({ role, text, createdAt: new Date().toISOString() });
  learner.messages = learner.messages.slice(-100);
  learner.updatedAt = new Date().toISOString();
  write(database);
}

function addQuestion(question) {
  const database = read();
  database.questions = database.questions || [];
  database.questions.push({ ...question, createdAt: new Date().toISOString() });
  database.questions = database.questions.slice(-1000);
  write(database);
}

function addFeedback(feedback) {
  const database = read();
  database.feedback = database.feedback || [];
  database.feedback.push({ ...feedback, createdAt: new Date().toISOString() });
  database.feedback = database.feedback.slice(-1000);
  write(database);
}

// ---------- کلاس‌های آنلاین ----------
const CLASS_STATUSES = ['scheduled', 'live', 'ended'];

function cleanClassUrl(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return '';
  if (text.length > 1000 || /\s/.test(text)) return null;
  if (/^https?:\/\/\S+$/i.test(text)) return text;
  if (/^\/(?!\/)\S+$/.test(text)) return text;
  if (/^(uploads|assets|outputs)\/\S+$/.test(text)) return `/${text}`;
  return null;
}

function normalizeClassInput(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const title = typeof input.title === 'string' ? input.title.trim().slice(0, 120) : '';
  if (!title) return { error: 'عنوان کلاس را وارد کن.' };

  const startsAtDate = input.startsAt ? new Date(input.startsAt) : null;
  if (!startsAtDate || Number.isNaN(startsAtDate.getTime())) {
    return { error: 'تاریخ و ساعت برگزاری معتبر نیست.' };
  }

  const status = CLASS_STATUSES.includes(input.status) ? input.status : 'scheduled';
  const description = typeof input.description === 'string' ? input.description.trim().slice(0, 1000) : '';
  const skyroomUrl = cleanClassUrl(input.skyroomUrl);
  if (skyroomUrl === null) return { error: 'لینک اسکای‌روم معتبر نیست.' };
  const recordingUrl = cleanClassUrl(input.recordingUrl);
  if (recordingUrl === null) return { error: 'لینک ویدئوی ضبط‌شده معتبر نیست.' };

  return {
    value: {
      title,
      description,
      startsAt: startsAtDate.toISOString(),
      status,
      skyroomUrl,
      recordingUrl
    }
  };
}

function sortOnlineClasses(classes) {
  const rank = { live: 0, scheduled: 1, ended: 2 };
  return classes.slice().sort((first, second) => {
    const firstStatus = classUtils.effectiveStatus(first);
    const secondStatus = classUtils.effectiveStatus(second);
    if (rank[firstStatus] !== rank[secondStatus]) return rank[firstStatus] - rank[secondStatus];
    const firstTime = new Date(first.startsAt).getTime() || 0;
    const secondTime = new Date(second.startsAt).getTime() || 0;
    return firstStatus === 'scheduled' ? firstTime - secondTime : secondTime - firstTime;
  });
}

function listOnlineClasses() {
  const database = read();
  const classes = Array.isArray(database.onlineClasses) ? database.onlineClasses : [];
  const clean = classes
    .filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && typeof item.title === 'string' && !Number.isNaN(new Date(item.startsAt).getTime()))
    .map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description || '',
      startsAt: new Date(item.startsAt).toISOString(),
      status: CLASS_STATUSES.includes(item.status) ? item.status : 'scheduled',
      skyroomUrl: typeof item.skyroomUrl === 'string' ? item.skyroomUrl : '',
      recordingUrl: typeof item.recordingUrl === 'string' ? item.recordingUrl : '',
      createdAt: item.createdAt || item.updatedAt || new Date(item.startsAt).toISOString(),
      updatedAt: item.updatedAt || item.createdAt || new Date(item.startsAt).toISOString()
    }));
  return sortOnlineClasses(clean);
}

function saveOnlineClass(raw, id) {
  const parsed = normalizeClassInput(raw);
  if (parsed.error) return { status: 400, error: parsed.error };

  const database = read();
  database.onlineClasses = Array.isArray(database.onlineClasses) ? database.onlineClasses : [];
  const now = new Date().toISOString();

  if (id) {
    const index = database.onlineClasses.findIndex((item) => item && item.id === id);
    if (index === -1) return { status: 404, error: 'کلاس پیدا نشد.' };
    const current = database.onlineClasses[index];
    const item = { ...current, ...parsed.value, id, createdAt: current.createdAt || now, updatedAt: now };
    database.onlineClasses[index] = item;
    write(database);
    return { status: 200, item };
  }

  let classId = typeof raw?.id === 'string' && /^[a-zA-Z0-9-]{6,80}$/.test(raw.id) ? raw.id : randomUUID();
  if (database.onlineClasses.some((item) => item && item.id === classId)) classId = randomUUID();
  const item = { id: classId, ...parsed.value, createdAt: now, updatedAt: now };
  database.onlineClasses.push(item);
  database.onlineClasses = database.onlineClasses.slice(-500);
  write(database);
  return { status: 201, item };
}

function deleteOnlineClass(id) {
  const database = read();
  if (!Array.isArray(database.onlineClasses)) return false;
  const next = database.onlineClasses.filter((item) => item && item.id !== id);
  if (next.length === database.onlineClasses.length) return false;
  database.onlineClasses = next;
  write(database);
  return true;
}

// ---------- پرداخت کارت‌به‌کارت و دسترسی دانش‌آموزان ----------
// تا راه‌افتادن درگاه پرداخت، دانش‌آموز اسکرین‌شات واریز را می‌فرستد و مدیر
// از پنل، درخواست را بررسی و دسترسی فصل‌های ۲ تا ۴ را برای حساب دانش‌آموز باز می‌کند.
const PAYMENT_STATUSES = ['pending', 'approved', 'rejected', 'replaced'];
const PAYMENT_PLAN = 'chapters-2-4';
const PAYMENT_AMOUNT = 1500000;
// نشانی اسکرین‌شات فقط از پوشهٔ خودمان و با نام تصادفی ساخته‌شده در سرور پذیرفته می‌شود.
const PAYMENT_SHOT_PATTERN = /^\/uploads\/payments\/[a-zA-Z0-9-]{6,80}\.(jpg|png|webp)$/;

function cleanPersonName(value, max = 50) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}

function normalizePaymentInput(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const firstName = cleanPersonName(input.firstName);
  const lastName = cleanPersonName(input.lastName);
  if (!firstName || !lastName) return { error: 'نام و نام خانوادگی را کامل وارد کن.' };

  const phone = normalizePhone(input.phone).slice(0, 11);
  if (phone && !/^09\d{9}$/.test(phone)) return { error: 'شمارهٔ تماس معتبر نیست.' };

  const screenshotUrl = typeof input.screenshotUrl === 'string' ? input.screenshotUrl.trim() : '';
  if (!PAYMENT_SHOT_PATTERN.test(screenshotUrl)) return { error: 'اسکرین‌شات پرداخت را دوباره بارگذاری کن.' };

  const learnerId = typeof input.learnerId === 'string' && /^[a-zA-Z0-9-]{10,80}$/.test(input.learnerId) ? input.learnerId : '';
  return { value: { firstName, lastName, phone, learnerId, screenshotUrl } };
}

function cleanPaymentRequest(item) {
  const status = PAYMENT_STATUSES.includes(item.status) ? item.status : 'pending';
  return {
    id: item.id,
    firstName: item.firstName || '',
    lastName: item.lastName || '',
    phone: item.phone || '',
    learnerId: item.learnerId || '',
    plan: PAYMENT_PLAN,
    amount: PAYMENT_AMOUNT,
    screenshotUrl: PAYMENT_SHOT_PATTERN.test(item.screenshotUrl || '') ? item.screenshotUrl : '',
    status,
    grantedLearnerId: item.grantedLearnerId || '',
    grantedName: item.grantedName || '',
    resubmitted: Boolean(item.resubmitted),
    createdAt: item.createdAt || item.updatedAt || '',
    updatedAt: item.updatedAt || item.createdAt || '',
    reviewedAt: item.reviewedAt || ''
  };
}

function listPaymentRequests() {
  const database = read();
  const payments = Array.isArray(database.paymentRequests) ? database.paymentRequests : [];
  return payments
    .filter((item) => item && typeof item === 'object' && typeof item.id === 'string')
    .map(cleanPaymentRequest)
    .sort((first, second) => String(second.createdAt).localeCompare(String(first.createdAt)));
}

function createPaymentRequest(raw) {
  const parsed = normalizePaymentInput(raw);
  if (parsed.error) return { status: 400, error: parsed.error };

  const database = read();
  database.paymentRequests = Array.isArray(database.paymentRequests) ? database.paymentRequests : [];
  const now = new Date().toISOString();
  // اگر حساب دانش‌آموز شناخته‌شده نبود، پیوند خالی می‌ماند تا مدیر خودش انتخاب کند.
  const learnerId = parsed.value.learnerId && database.learners[parsed.value.learnerId] ? parsed.value.learnerId : '';
  // اگر دانش‌آموز دوباره اسکرین‌شات فرستاده باشد (مثلاً اشتباه ارسال کرده)، درخواست‌های
  // «در انتظار» قبلی‌اش جایگزین‌شده علامت می‌خورند تا مدیر فقط آخرین اسکرین‌شات را بررسی کند.
  let resubmitted = false;
  if (learnerId) {
    database.paymentRequests.forEach((existing) => {
      if (!existing || existing.learnerId !== learnerId) return;
      resubmitted = true;
      if (existing.status === 'pending') {
        existing.status = 'replaced';
        existing.updatedAt = now;
      }
    });
  }
  const item = {
    id: randomUUID(),
    ...parsed.value,
    learnerId,
    resubmitted,
    plan: PAYMENT_PLAN,
    amount: PAYMENT_AMOUNT,
    status: 'pending',
    grantedLearnerId: '',
    grantedName: '',
    createdAt: now,
    updatedAt: now,
    reviewedAt: ''
  };
  database.paymentRequests.push(item);
  database.paymentRequests = database.paymentRequests.slice(-1000);
  write(database);
  return { status: 201, item: cleanPaymentRequest(item) };
}

// آخرین درخواست پرداخت یک دانش‌آموز برای نشان‌دادن وضعیت به خودش (در انتظار / تأیید / رد).
function latestPaymentForLearner(learnerId) {
  if (typeof learnerId !== 'string' || !/^[a-zA-Z0-9-]{10,80}$/.test(learnerId)) return null;
  const database = read();
  const payments = Array.isArray(database.paymentRequests) ? database.paymentRequests : [];
  for (let index = payments.length - 1; index >= 0; index -= 1) {
    const item = payments[index];
    if (!item || typeof item !== 'object' || item.learnerId !== learnerId) continue;
    // درخواستی که با ارسال جدید جایگزین شده دیگر درخواست فعالی نیست.
    if (item.status === 'replaced') return null;
    return cleanPaymentRequest(item);
  }
  return null;
}

function updatePaymentRequest(id, raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const status = input.status;
  if (!PAYMENT_STATUSES.includes(status)) return { status: 400, error: 'وضعیت درخواست معتبر نیست.' };

  const database = read();
  const payments = Array.isArray(database.paymentRequests) ? database.paymentRequests : [];
  const index = payments.findIndex((item) => item && item.id === id);
  if (index === -1) return { status: 404, error: 'درخواست پرداخت پیدا نشد.' };

  const item = payments[index];
  const now = new Date().toISOString();
  let learner = null;
  let updated = { ...item, status, updatedAt: now };

  if (status === 'approved') {
    const learnerId = typeof input.learnerId === 'string' && /^[a-zA-Z0-9-]{10,80}$/.test(input.learnerId)
      ? input.learnerId
      : item.learnerId;
    learner = database.learners[learnerId];
    if (!learner) return { status: 400, error: 'دانش‌آموز انتخاب‌شده پیدا نشد؛ اول حسابش را انتخاب کن.' };
    learner.fullAccess = true;
    learner.accessGrantedAt = now;
    learner.updatedAt = now;
    updated = {
      ...updated,
      learnerId,
      grantedLearnerId: learnerId,
      grantedName: `${learner.profile?.firstName || learner.name || ''} ${learner.profile?.lastName || ''}`.trim(),
      reviewedAt: now
    };
  } else if (status === 'rejected') {
    updated = { ...updated, reviewedAt: now, grantedLearnerId: '', grantedName: '' };
  } else {
    updated = { ...updated, reviewedAt: '', grantedLearnerId: '', grantedName: '' };
  }

  payments[index] = updated;
  database.paymentRequests = payments;
  write(database);
  return { status: 200, item: cleanPaymentRequest(updated), learner };
}

function deletePaymentRequest(id) {
  const database = read();
  if (!Array.isArray(database.paymentRequests)) return null;
  const index = database.paymentRequests.findIndex((item) => item && item.id === id);
  if (index === -1) return null;
  const [removed] = database.paymentRequests.splice(index, 1);
  write(database);
  return { screenshotUrl: typeof removed.screenshotUrl === 'string' ? removed.screenshotUrl : '' };
}

// دسترسی فصل‌های ۲ تا ۴ را مدیر از پنل باز یا بسته می‌کند.
function setLearnerAccess(id, fullAccess) {
  const database = read();
  const learner = database.learners[id];
  if (!learner) return null;
  const now = new Date().toISOString();
  learner.fullAccess = Boolean(fullAccess);
  if (learner.fullAccess) learner.accessGrantedAt = now;
  else delete learner.accessGrantedAt;
  learner.updatedAt = now;
  write(database);
  return learner;
}

function weeklyLeaders() {
  const database = read();
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));

  return Object.values(database.learners)
    .map((learner) => {
      const activity = (learner.activity || []).filter((item) => new Date(item.createdAt) >= start);
      const totals = activity.reduce((result, item) => {
        result.points += item.points || 0;
        if (item.type === 'lesson') result.lessons += 1;
        if (item.type === 'quiz') result.quizzes += 1;
        if (item.type === 'challenge') result.challenges += 1;
        return result;
      }, { points: 0, lessons: 0, quizzes: 0, challenges: 0 });
      return { firstName: learner.profile?.firstName || learner.name, lastName: learner.profile?.lastName || '', gender: learner.profile?.gender || learner.character?.gender || 'girl', ...totals };
    })
    .filter((learner) => learner.points > 0)
    .sort((first, second) => second.points - first.points || second.lessons - first.lessons || second.quizzes - first.quizzes)
    .slice(0, 20);
}

function adminOverview() {
  const database = read();
  const learners = Object.values(database.learners).map((learner) => ({
    id: learner.id,
    firstName: learner.profile?.firstName || learner.name,
    lastName: learner.profile?.lastName || '',
    parentPhone: learner.profile?.parentPhone || '',
    age: learner.profile?.age || '',
    gender: learner.profile?.gender || '',
    lessons: Object.values(learner.lessons || {}).filter(Boolean).length,
    quizScore: Object.values(learner.quizzes || {}).reduce((total, quiz) => total + (quiz.score || 0), 0),
    challengeScore: Object.values(learner.challenges || {}).reduce((total, challenge) => total + (challenge.score || 0), 0),
    messages: (learner.messages || []).length,
    fullAccess: Boolean(learner.fullAccess),
    accessGrantedAt: learner.accessGrantedAt || '',
    updatedAt: learner.updatedAt || learner.createdAt
  })).sort((first, second) => new Date(second.updatedAt) - new Date(first.updatedAt));
  return {
    learners,
    questions: [...(database.questions || [])].reverse(),
    feedback: [...(database.feedback || [])].reverse(),
    payments: listPaymentRequests()
  };
}

// ---------- اتاق نوا ----------
const roomCatalog = require('./nava-room-catalog');

const ROOM_SLOTS = ['wall-top', 'wall-left', 'wall-center', 'floor-center', 'floor-left', 'floor-right'];
// ناحیهٔ مجاز هر وسیله در صحنه، همان محدوده‌ای که کلاینت استفاده می‌کند.
const PLACE_AREA = {
  floor: { xMin: 5, xMax: 95, yMin: 59, yMax: 96 },
  wall: { xMin: 6, xMax: 94, yMin: 13, yMax: 61 }
};
const SCALE_MIN = 0.65;
const SCALE_MAX = 1.9;
const ACCESSORY_SLOTS = ['hat', 'eyes', 'ears', 'neck'];
const WALL_IDS = ['wall-default', 'wall-cream', 'wall-mint', 'wall-lilac', 'wall-navy'];
const FLOOR_IDS = ['floor-default', 'floor-wood', 'floor-marble', 'floor-green'];

// مجموع امتیازهای عمر حساب از روی دفتر فعالیت؛ همان مبنایی که امتیاز سایت نشان می‌دهد.
function earnedPoints(learner) {
  return (learner.activity || []).reduce((total, entry) => total + (Number(entry.points) || 0), 0);
}

// قیمت‌ها/شرط‌های آزادسازی که مدیر از پنل عوض می‌کند روی کاتالوگ سوار می‌شوند.
function roomConfig() {
  const database = read();
  return {
    overrides: database.roomConfig?.overrides && typeof database.roomConfig.overrides === 'object' ? database.roomConfig.overrides : {}
  };
}

function saveRoomConfig(overrides) {
  const database = read();
  const clean = {};
  Object.entries(overrides && typeof overrides === 'object' ? overrides : {}).forEach(([id, rule]) => {
    if (!roomCatalog.byId[id] || !rule || typeof rule !== 'object') return;
    if (rule.type === 'free') clean[id] = { type: 'free' };
    else if (rule.type === 'season') clean[id] = { type: 'season' };
    else if (rule.type === 'buy' && Number.isFinite(Number(rule.price))) clean[id] = { type: 'buy', price: Math.max(0, Math.round(Number(rule.price))) };
    else if (rule.type === 'points' && Number.isFinite(Number(rule.value))) clean[id] = { type: 'points', value: Math.max(0, Math.round(Number(rule.value))) };
    else if (rule.type === 'level' && Number.isFinite(Number(rule.value))) clean[id] = { type: 'level', value: Math.min(10, Math.max(1, Math.round(Number(rule.value)))) };
  });
  database.roomConfig = { overrides: clean, updatedAt: new Date().toISOString() };
  write(database);
  return roomConfig();
}

function emptyRoom() {
  return {
    owned: [],
    equipped: { clothing: 'cloth-everyday', color: 'color-classic', detail: '', accessories: { hat: '', eyes: '', ears: '', neck: '' } },
    placed: [],
    wall: 'wall-default',
    floor: 'floor-default',
    bg: 'bg-day',
    spent: 0
  };
}

// یک وسیلهٔ چیده‌شده در اتاق: فقط آیتم واقعی کاتالوگ با مختصات سالم قبول می‌شود.
function normalizePlaced(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = [];
  return raw.map((entry) => {
    const id = entry && typeof entry === 'object' ? entry.id : '';
    const item = roomCatalog.byId[id];
    if (!item || (item.cat !== 'furniture' && item.cat !== 'decor') || seen.includes(id)) return null;
    seen.push(id);
    const area = item.cat === 'decor' ? PLACE_AREA.wall : PLACE_AREA.floor;
    const x = Number(entry.x);
    const y = Number(entry.y);
    const s = Number(entry.s);
    return {
      id,
      x: Math.min(area.xMax, Math.max(area.xMin, Number.isFinite(x) ? x : 50)),
      y: Math.min(area.yMax, Math.max(area.yMin, Number.isFinite(y) ? y : 80)),
      s: Math.min(SCALE_MAX, Math.max(SCALE_MIN, Number.isFinite(s) ? s : 1)),
      f: entry.f ? 1 : 0
    };
  }).filter(Boolean);
}

// فقط شناسه‌های واقعی کاتالوگ و مقدارهای سالم نگه داشته می‌شوند؛
// ورودی خراب یا دستکاری‌شده نمی‌تواند آیتم قلابی به حساب اضافه کند.
function normalizeRoom(raw) {
  const room = emptyRoom();
  if (!raw || typeof raw !== 'object') return room;

  if (Array.isArray(raw.owned)) {
    room.owned = raw.owned.filter((id, index, list) => roomCatalog.byId[id] && list.indexOf(id) === index);
  }
  const equipped = raw.equipped && typeof raw.equipped === 'object' ? raw.equipped : {};
  if (roomCatalog.byId[equipped.clothing]?.look?.style) room.equipped.clothing = equipped.clothing;
  if (roomCatalog.byId[equipped.color]?.look?.slot === 'body') room.equipped.color = equipped.color;
  if (roomCatalog.byId[equipped.detail]?.look?.slot === 'detail') room.equipped.detail = equipped.detail;
  ACCESSORY_SLOTS.forEach((slot) => {
    const id = equipped.accessories?.[slot];
    if (roomCatalog.byId[id]?.look?.slot === slot) room.equipped.accessories[slot] = id;
  });
  if (Array.isArray(raw.placed)) {
    room.placed = normalizePlaced(raw.placed);
  } else {
    // نسخهٔ قدیمی (جای ثابت) برای حساب‌های قبلی
    room.placed = normalizePlaced(ROOM_SLOTS.map((slot, index) => ({
      id: raw.slots?.[slot],
      x: 24 + index * 13,
      y: 80
    })).filter((entry) => entry.id));
  }
  if (roomCatalog.byId[raw.bg]?.cat === 'background') room.bg = raw.bg;
  if (WALL_IDS.includes(raw.wall)) room.wall = raw.wall;
  if (FLOOR_IDS.includes(raw.floor)) room.floor = raw.floor;
  room.spent = Math.max(0, Math.round(Number(raw.spent) || 0));
  return room;
}

// «شروع فصل دوم»: دسترسی کامل خریده شده و دست‌کم یک درس از فصل‌های دوم به بعد تکمیل شده است.
function hasStartedSeason(learner) {
  if (!learner || learner.fullAccess !== true) return false;
  const lessons = learner.lessons || {};
  return Object.keys(lessons).some((key) => lessons[key] && !key.startsWith('1-'));
}

// آیتم‌های غیرقابل‌استفاده (مثل آیتم‌های فصل دوم قبل از شروع فصل دوم) را از
// چیدمان، لباس و پس‌زمینهٔ ذخیره‌شده بیرون می‌کشد.
function sanitizeRoomAccess(room, { points, owned, overrides, fullAccess }) {
  const usable = (id) => {
    const item = roomCatalog.byId[id];
    if (!item) return false;
    const status = roomCatalog.statusOf(item, { points, owned, overrides, fullAccess }).status;
    return status === 'owned' || status === 'available';
  };
  room.placed = (room.placed || []).filter((entry) => usable(entry.id));
  if (!usable(room.equipped.clothing)) room.equipped.clothing = 'cloth-everyday';
  if (!usable(room.equipped.color)) room.equipped.color = 'color-classic';
  if (room.equipped.detail && !usable(room.equipped.detail)) room.equipped.detail = '';
  ACCESSORY_SLOTS.forEach((slot) => {
    const id = room.equipped.accessories[slot];
    if (id && !usable(id)) room.equipped.accessories[slot] = '';
  });
  if (!usable(room.bg)) room.bg = 'bg-day';
  return room;
}

function roomFor(id) {
  const learner = getLearner(id);
  if (!learner) return null;
  const points = earnedPoints(learner);
  const room = normalizeRoom(learner.room);
  // خرج هرگز بیشتر از امتیاز کسب‌شده ثبت نمی‌شود.
  if (room.spent > points) room.spent = points;
  const { overrides } = roomConfig();
  sanitizeRoomAccess(room, { points, owned: room.owned, overrides, fullAccess: hasStartedSeason(learner) });
  return { room, points, available: Math.max(0, points - room.spent), fullAccess: Boolean(learner.fullAccess) };
}

function saveRoom(id, raw) {
  const database = read();
  const learner = database.learners[id];
  if (!learner) return null;
  const points = earnedPoints(learner);
  const fullAccess = Boolean(learner.fullAccess);
  const seasonAccess = hasStartedSeason(learner);
  const current = normalizeRoom(learner.room);
  const incoming = normalizeRoom(raw);
  const { overrides } = roomConfig();

  // مالکیت فقط با خرید ثبت می‌شود؛ ولی آیتم‌های رایگان و آیتم‌هایی که
  // شرط مرحله‌ای‌شان (امتیاز/سطح) رسیده است از سمت کاربر پذیرفته می‌شوند.
  const owned = current.owned.slice();
  incoming.owned.forEach((itemId) => {
    if (owned.includes(itemId)) return;
    const item = roomCatalog.byId[itemId];
    const status = roomCatalog.statusOf(item, { points, owned, overrides, fullAccess: seasonAccess }).status;
    if (status === 'available') owned.push(itemId);
  });

  // وسیله‌ای که در اتاق چیده شده باید مالکیتش هم ثبت شده باشد.
  const placed = incoming.placed.filter((entry) => {
    if (owned.includes(entry.id)) return true;
    const item = roomCatalog.byId[entry.id];
    const status = roomCatalog.statusOf(item, { points, owned, overrides, fullAccess: seasonAccess }).status;
    if (status === 'available') {
      owned.push(entry.id);
      return true;
    }
    return false;
  });

  const room = { ...incoming, owned, placed };
  sanitizeRoomAccess(room, { points, owned, overrides, fullAccess: seasonAccess });
  // خرج فقط بالا می‌رود و هرگز از امتیاز کسب‌شده بیشتر نمی‌شود.
  room.spent = Math.min(points, Math.max(current.spent, incoming.spent));
  learner.room = room;
  learner.updatedAt = new Date().toISOString();
  write(database);
  return { room, points, available: Math.max(0, points - room.spent), fullAccess };
}

function ruleFor(item, overrides) {
  return { ...item.unlock, ...(overrides[item.id] || {}) };
}

// خرید فقط اگر در سرور مجاز باشد ثبت می‌شود: آیتم تکراری، قفل نبودن،
// و امتیاز کافی. امتیاز هرگز منفی نمی‌شود.
function purchaseRoomItem(id, itemId) {
  const learner = getLearner(id);
  if (!learner) return { status: 404, error: 'پروفایل پیدا نشد.' };
  const item = roomCatalog.byId[itemId];
  if (!item) return { status: 400, error: 'این آیتم وجود ندارد.' };

  const { overrides } = roomConfig();
  const rule = ruleFor(item, overrides);
  const room = normalizeRoom(learner.room);
  if (room.owned.includes(itemId)) return { status: 409, error: 'این آیتم قبلاً دریافت شده است.', conflict: true };

  const points = earnedPoints(learner);
  const available = Math.max(0, points - room.spent);
  const seasonAccess = hasStartedSeason(learner);
  const status = roomCatalog.statusOf(item, { points, owned: room.owned, overrides, fullAccess: seasonAccess }).status;
  if (status === 'short') return { status: 402, error: 'امتیاز کافی نیست.', short: true };
  if (status !== 'available' && status !== 'buyable') {
    return { status: 403, error: 'این آیتم هنوز باز نشده است.', locked: true };
  }

  const price = rule.type === 'buy' ? Math.max(0, Math.round(Number(rule.price) || 0)) : 0;
  if (price > available) return { status: 402, error: 'امتیاز کافی نیست.', short: true };

  room.owned.push(itemId);
  room.spent = Math.min(points, room.spent + price);
  const database = read();
  const fresh = database.learners[id];
  fresh.room = room;
  fresh.updatedAt = new Date().toISOString();
  write(database);

  return { status: 200, room, points, available: Math.max(0, points - room.spent) };
}

// برای جلوگیری از ثبت‌نام تکراری: آیا همین نام (یا همین شمارهٔ والد) قبلاً ثبت شده است؟
function normalizeName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizePhone(value) {
  return String(value || '').replace(/[۰-۹]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)).replace(/\D/g, '');
}

// match: 'name' یعنی قطعاً خودِ همان آدم است (مانع ثبت‌نام).
// match: 'phone' یعنی فقط شمارهٔ والد مشترک است (احتمالاً خواهر و برادر؛ مانع نیست).
function findLearner({ firstName = '', lastName = '', phone = '' }) {
  const database = read();
  const name = normalizeName(firstName);
  const family = normalizeName(lastName);
  const digits = normalizePhone(phone);
  if (!name && !digits) return null;
  const learners = Object.values(database.learners);
  const sameName = name && family
    ? learners.find((learner) => normalizeName(learner.profile?.firstName) === name && normalizeName(learner.profile?.lastName) === family)
    : null;
  if (sameName) {
    // اگر شمارهٔ والد هم با همان حساب یکی باشد، هویت برای ورود با رمز تأیید شده است.
    const phoneMatch = Boolean(digits) && normalizePhone(sameName.profile?.parentPhone) === digits;
    return { learner: sameName, match: 'name', phoneMatch };
  }
  const samePhone = digits
    ? learners.find((learner) => normalizePhone(learner.profile?.parentPhone) === digits)
    : null;
  if (samePhone) return { learner: samePhone, match: 'phone', phoneMatch: true };
  return null;
}

module.exports = {
  addFeedback, addMessage, addQuestion, adminOverview, createPaymentRequest, dataDirectory, deleteOnlineClass,
  deletePaymentRequest, findLearner, getLearner, latestPaymentForLearner, listOnlineClasses, listPaymentRequests, purchaseRoomItem,
  roomConfig, roomFor, saveOnlineClass, saveProgress, saveRoom, saveRoomConfig, setLearnerAccess,
  updatePaymentRequest, upsertLearner, weeklyLeaders
};
