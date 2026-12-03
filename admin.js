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
  dashboard.hidden = false;
  document.querySelector('#learner-count').textContent = overview.learners.length.toLocaleString('fa-IR');
  document.querySelector('#question-count').textContent = overview.questions.length.toLocaleString('fa-IR');
  renderLearners();
  renderQuestions();
}

async function loadOverview() {
  const response = await fetch(aynApi('/api/admin/overview'));
  if (!response.ok) throw new Error('اطلاعات پنل خوانده نشد.');
  const data = await response.json();
  overview = { learners: Array.isArray(data.learners) ? data.learners : [], questions: Array.isArray(data.questions) ? data.questions : [], feedback: Array.isArray(data.feedback) ? data.feedback : [] };
  showDashboard();
}

searchField.addEventListener('input', renderLearners);

loadOverview().catch((error) => {
  // صفحهٔ خالی و بی‌توضیح نمی‌گذاریم؛ به مدیر می‌گوییم مشکل کجاست.
  document.querySelector('#updated-at').textContent = 'دریافت اطلاعات انجام نشد؛ اتصال سرور را بررسی و صفحه را دوباره باز کن.';
  window.aynShowError?.(error?.message || 'دریافت اطلاعات پنل انجام نشد.');
});

// ---------- فروشگاه اتاق نوا: قیمت و شرط آزادسازی ----------
const roomItemsHost = document.querySelector('#room-items');
const roomSave = document.querySelector('#room-save');
const ROOM_RULES = [
  { type: 'free', label: 'رایگان (از اول باز)' },
  { type: 'points', label: 'با رسیدن به امتیاز' },
  { type: 'level', label: 'با رسیدن به سطح' },
  { type: 'buy', label: 'خرید با امتیاز' }
];

function roomRuleFor(item, overrides) {
  return { ...item.unlock, ...(overrides[item.id] || {}) };
}

function renderRoomItems(overrides) {
  const catalog = window.NavaRoomCatalog;
  if (!catalog || !roomItemsHost) return;
  roomItemsHost.innerHTML = '';
  catalog.items.forEach((item) => {
    const rule = roomRuleFor(item, overrides);
    const row = document.createElement('div');
    row.className = 'room-admin-row';
    row.dataset.item = item.id;
    row.innerHTML = `<div><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.hint)} · ${escapeHtml(item.id)}</small></div>`;

    const type = document.createElement('select');
    type.setAttribute('aria-label', `نوع آزادسازی ${item.name}`);
    ROOM_RULES.forEach((entry) => {
      const option = document.createElement('option');
      option.value = entry.type;
      option.textContent = entry.label;
      type.append(option);
    });
    type.value = rule.type;

    const value = document.createElement('input');
    value.type = 'number';
    value.min = '0';
    value.step = '1';
    value.setAttribute('aria-label', `مقدار ${item.name}`);
    const syncValue = () => {
      const current = type.value;
      value.hidden = current === 'free';
      value.disabled = current === 'free';
      value.value = current === 'buy' ? String(rule.price ?? 0) : current === 'free' ? '' : String(rule.value ?? 0);
      value.placeholder = current === 'buy' ? 'قیمت به امتیاز' : current === 'level' ? 'شمارهٔ سطح' : 'امتیاز لازم';
    };
    type.addEventListener('change', syncValue);
    syncValue();

    row.append(type, value);
    roomItemsHost.append(row);
  });
}

function collectRoomOverrides() {
  const overrides = {};
  roomItemsHost.querySelectorAll('.room-admin-row').forEach((row) => {
    const id = row.dataset.item;
    const [type, value] = row.querySelectorAll('select, input');
    if (!id || !type) return;
    if (type.value === 'free') overrides[id] = { type: 'free' };
    else if (type.value === 'buy') overrides[id] = { type: 'buy', price: Math.max(0, Math.round(Number(value.value) || 0)) };
    else overrides[id] = { type: type.value, value: Math.max(type.value === 'level' ? 1 : 0, Math.round(Number(value.value) || 0)) };
  });
  return overrides;
}

async function loadRoomConfig() {
  if (!roomItemsHost) return;
  try {
    const response = await fetch(aynApi('/api/room/config'));
    if (!response.ok) throw new Error('تنظیمات فروشگاه خوانده نشد.');
    const data = await response.json();
    renderRoomItems(data?.overrides || {});
  } catch (error) {
    roomItemsHost.innerHTML = '<p class="empty">تنظیمات فروشگاه خوانده نشد؛ اتصال سرور را بررسی کن.</p>';
    window.aynShowError?.(error?.message || 'تنظیمات فروشگاه خوانده نشد.');
  }
}

roomSave?.addEventListener('click', async () => {
  roomSave.disabled = true;
  roomSave.textContent = 'ذخیره…';
  try {
    const response = await fetch(aynApi('/api/room/config'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ overrides: collectRoomOverrides() })
    });
    if (!response.ok) throw new Error('ذخیرهٔ تنظیمات انجام نشد.');
    const data = await response.json();
    renderRoomItems(data?.overrides || {});
    roomSave.textContent = 'ذخیره شد ✓';
  } catch (error) {
    roomSave.textContent = 'ذخیره نشد';
    window.aynShowError?.(error?.message || 'ذخیرهٔ تنظیمات فروشگاه انجام نشد.');
  } finally {
    setTimeout(() => {
      roomSave.disabled = false;
      roomSave.textContent = 'ذخیرهٔ تغییرها';
    }, 1800);
  }
});

loadRoomConfig();
