const fs = require('node:fs');
const path = require('node:path');

const dataDirectory = process.env.DATA_DIR || path.join(__dirname, 'data');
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
  const learner = database.learners[id] || { id, name: 'دوست من', profile: {}, character: null, lessons: {}, quizzes: {}, challenges: {}, messages: [], createdAt: new Date().toISOString() };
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
    updatedAt: learner.updatedAt || learner.createdAt
  })).sort((first, second) => new Date(second.updatedAt) - new Date(first.updatedAt));
  return { learners, questions: [...(database.questions || [])].reverse(), feedback: [...(database.feedback || [])].reverse() };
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
  if (sameName) return { learner: sameName, match: 'name' };
  const samePhone = digits
    ? learners.find((learner) => normalizePhone(learner.profile?.parentPhone) === digits)
    : null;
  if (samePhone) return { learner: samePhone, match: 'phone' };
  return null;
}

module.exports = { addFeedback, addMessage, addQuestion, adminOverview, findLearner, getLearner, saveProgress, upsertLearner, weeklyLeaders };
