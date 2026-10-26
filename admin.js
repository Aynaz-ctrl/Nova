const loginCard = document.querySelector('#login-card');
const loginForm = document.querySelector('#login-form');
const passwordField = document.querySelector('#admin-password');
const loginError = document.querySelector('#login-error');
const dashboard = document.querySelector('#dashboard');
const learnerTable = document.querySelector('#learners');
const questionsList = document.querySelector('#questions');
const searchField = document.querySelector('#learner-search');
let overview = { learners: [], questions: [] };

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
}

function renderLearners() {
  const term = searchField.value.trim();
  const learners = overview.learners.filter((learner) => !term || `${learner.firstName} ${learner.lastName} ${learner.parentPhone}`.includes(term));
  learnerTable.innerHTML = learners.length
    ? learners.map((learner) => `<tr><td>${escapeHtml(learner.firstName)} ${escapeHtml(learner.lastName)}</td><td dir="ltr">${escapeHtml(learner.parentPhone || '—')}</td><td>${escapeHtml(learner.age || '—')}</td><td>${learner.lessons.toLocaleString('fa-IR')}</td><td>${learner.quizScore.toLocaleString('fa-IR')}</td><td>${learner.challengeScore.toLocaleString('fa-IR')}</td><td>${formatDate(learner.updatedAt)}</td></tr>`).join('')
    : '<tr><td class="empty" colspan="7">دانش‌آموزی پیدا نشد.</td></tr>';
}

function renderQuestions() {
  questionsList.innerHTML = overview.questions.length
    ? overview.questions.map((question) => `<article class="question"><div class="question-head"><span>${escapeHtml(question.firstName)} ${escapeHtml(question.lastName)}</span><span dir="ltr">${escapeHtml(question.phone)}</span><span>${formatDate(question.createdAt)}</span></div><h3>سؤال</h3><p>${escapeHtml(question.question)}</p></article>`).join('')
    : '<p class="empty">هنوز سؤالی ثبت نشده است.</p>';
}

function showDashboard() {
  loginCard.hidden = true;
  dashboard.hidden = false;
  document.querySelector('#learner-count').textContent = overview.learners.length.toLocaleString('fa-IR');
  document.querySelector('#question-count').textContent = overview.questions.length.toLocaleString('fa-IR');
  renderLearners();
  renderQuestions();
}

async function loadOverview() {
  const response = await fetch('/api/admin/overview');
  if (!response.ok) throw new Error();
  overview = await response.json();
  showDashboard();
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginError.hidden = true;
  const response = await fetch('/api/admin/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: passwordField.value })
  });
  if (!response.ok) {
    loginError.textContent = 'رمز مدیریت صحیح نیست.';
    loginError.hidden = false;
    return;
  }
  passwordField.value = '';
  await loadOverview();
});

searchField.addEventListener('input', renderLearners);

document.querySelector('#logout').addEventListener('click', async () => {
  await fetch('/api/admin/session', { method: 'DELETE' });
  overview = { learners: [], questions: [] };
  dashboard.hidden = true;
  loginCard.hidden = false;
});

loadOverview().catch(() => undefined);
