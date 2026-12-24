const dashboard = document.querySelector('#dashboard');
const learnerTable = document.querySelector('#learners');
const questionsList = document.querySelector('#questions');
const searchField = document.querySelector('#learner-search');
const classForm = document.querySelector('#class-form');
const classIdField = document.querySelector('#class-id');
const classTitleField = document.querySelector('#class-title');
const classDescriptionField = document.querySelector('#class-description');
const classDateField = document.querySelector('#class-date');
const classTimeField = document.querySelector('#class-time');
const classStatusField = document.querySelector('#class-status');
const classSkyroomField = document.querySelector('#class-skyroom');
const classRecordingField = document.querySelector('#class-recording');
const classRecordingFile = document.querySelector('#class-recording-file');
const classUploadButton = document.querySelector('#class-upload');
const classUploadStatus = document.querySelector('#class-upload-status');
const classFormHint = document.querySelector('#class-form-hint');
const classFormError = document.querySelector('#class-form-error');
const classSaveButton = document.querySelector('#class-save');
const classCancelButton = document.querySelector('#class-cancel');
const classesTable = document.querySelector('#classes');
const classCount = document.querySelector('#class-count');
const defaultClassHint = 'تاریخ را به شکل سال/ماه/روز شمسی وارد کن؛ مثل ۱۴۰۵/۱۰/۰۱.';
const allowedVideoTypes = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime', 'video/x-m4v'];
const maxVideoBytes = 300 * 1024 * 1024;
const paymentsTable = document.querySelector('#payments');
const pendingPaymentCount = document.querySelector('#pending-payment-count');
const paymentsRefreshButton = document.querySelector('#payments-refresh');
const accessTable = document.querySelector('#access-learners');
const accessSearch = document.querySelector('#access-search');
const actionStatus = document.querySelector('#admin-action-status');
let overview = { learners: [], questions: [], feedback: [], payments: [] };
let classItems = [];
let paymentItems = [];
const paymentLearnerChoice = {};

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
    ? learners.map((learner) => `<tr><td>${escapeHtml(learner.firstName)} ${escapeHtml(learner.lastName)}</td><td dir="ltr">${escapeHtml(learner.parentPhone || '—')}</td><td>${escapeHtml(learner.age || '—')}</td><td><span class="admin-status access ${learner.fullAccess ? 'open' : 'closed'}">${learner.fullAccess ? 'باز' : 'بسته'}</span></td><td>${learner.lessons.toLocaleString('fa-IR')}</td><td>${learner.quizScore.toLocaleString('fa-IR')}</td><td>${learner.challengeScore.toLocaleString('fa-IR')}</td><td>${formatDate(learner.updatedAt)}</td></tr>`).join('')
    : '<tr><td class="empty" colspan="8">دانش‌آموزی پیدا نشد.</td></tr>';
}

function renderQuestions() {
  questionsList.innerHTML = overview.questions.length
    ? overview.questions.map((question) => `<article class="question"><div class="question-head"><span>${escapeHtml(question.firstName)} ${escapeHtml(question.lastName)}</span><span dir="ltr">${escapeHtml(question.phone)}</span><span>${formatDate(question.createdAt)}</span></div><h3>سؤال</h3><p>${escapeHtml(question.question)}</p></article>`).join('')
    : '<p class="empty">هنوز سؤالی ثبت نشده است.</p>';
}

function learnerLabel(learner) {
  return `${learner.firstName || ''} ${learner.lastName || ''}`.trim() || 'بدون نام';
}

function showActionStatus(message, isError = false) {
  actionStatus.textContent = message;
  actionStatus.classList.toggle('is-error', isError);
  actionStatus.hidden = false;
}

function paymentStatusLabel(status) {
  return status === 'approved' ? 'تأییدشده' : status === 'rejected' ? 'ردشده' : status === 'replaced' ? 'جایگزین‌شده' : 'در انتظار بررسی';
}

// ---------- پرداخت‌های کارت‌به‌کارت ----------
function renderPayments() {
  const pending = paymentItems.filter((item) => item.status === 'pending').length;
  if (pendingPaymentCount) pendingPaymentCount.textContent = pending.toLocaleString('fa-IR');
  if (!paymentItems.length) {
    paymentsTable.innerHTML = '<tr><td class="empty" colspan="7">هنوز درخواست پرداختی ثبت نشده است.</td></tr>';
    return;
  }
  paymentsTable.innerHTML = paymentItems.map((item) => {
    const fullName = `${item.firstName} ${item.lastName}`.trim();
    const shotUrl = item.screenshotUrl ? aynApi(item.screenshotUrl) : '';
    const shot = shotUrl
      ? `<a class="payment-shot-link" href="${escapeHtml(shotUrl)}" target="_blank" rel="noopener noreferrer"><img class="payment-shot" src="${escapeHtml(shotUrl)}" alt="اسکرین‌شات پرداخت ${escapeHtml(fullName)}" loading="lazy" /><span>بزرگ‌نمایی</span></a>`
      : '<span class="class-link-none">—</span>';
    const selected = paymentLearnerChoice[item.id] || item.grantedLearnerId || item.learnerId || '';
    const learnerOptions = ['<option value="">انتخاب دانش‌آموز…</option>']
      .concat(overview.learners.map((learner) => `<option value="${escapeHtml(learner.id)}"${learner.id === selected ? ' selected' : ''}>${escapeHtml(learnerLabel(learner))}${learner.parentPhone ? ` — ${escapeHtml(learner.parentPhone)}` : ''}</option>`))
      .join('');
    const actions = [];
    if (item.status !== 'approved' && item.status !== 'replaced') actions.push(`<button class="row-action approve" type="button" data-approve-payment="${escapeHtml(item.id)}">تأیید و باز کردن دسترسی</button>`);
    if (item.status === 'pending') actions.push(`<button class="row-action reject" type="button" data-reject-payment="${escapeHtml(item.id)}">رد</button>`);
    actions.push(`<button class="row-action delete" type="button" data-delete-payment="${escapeHtml(item.id)}">حذف</button>`);
    const statusNote = item.status === 'replaced'
      ? '<small class="payment-status-note">با اسکرین‌شات جدیدتر جایگزین شد</small>'
      : item.reviewedAt
        ? `<small class="payment-status-note">${formatDate(item.reviewedAt)}</small>`
        : '';
    return `<tr${item.status === 'replaced' ? ' class="is-replaced"' : ''}>
      <td><div class="admin-class-title"><strong>${escapeHtml(fullName || '—')}</strong>${item.resubmitted ? '<small><span class="payment-tag">ارسال مجدد</span></small>' : ''}${item.grantedName ? `<small>دسترسی داده‌شده به: ${escapeHtml(item.grantedName)}</small>` : ''}</div></td>
      <td dir="ltr">${escapeHtml(item.phone || '—')}</td>
      <td>${shot}</td>
      <td>${formatDate(item.createdAt)}</td>
      <td><span class="admin-status payment-${item.status}">${escapeHtml(paymentStatusLabel(item.status))}</span>${statusNote}</td>
      <td><select class="payment-learner-select" data-payment-learner="${escapeHtml(item.id)}" aria-label="انتخاب دانش‌آموز برای ${escapeHtml(fullName || 'این پرداخت')}">${learnerOptions}</select></td>
      <td><div class="row-actions">${actions.join('')}</div></td>
    </tr>`;
  }).join('');
}

async function loadPayments() {
  try {
    const response = await fetch(aynApi('/api/admin/payments'), { cache: 'no-store' });
    if (!response.ok) throw new Error('payments-request-failed');
    const data = await response.json();
    paymentItems = Array.isArray(data.payments) ? data.payments : [];
    renderPayments();
  } catch {
    if (!paymentItems.length) paymentsTable.innerHTML = '<tr><td class="empty" colspan="7">دریافت درخواست‌های پرداخت انجام نشد؛ دوباره تلاش کن.</td></tr>';
  }
}

async function approvePayment(id) {
  const select = paymentsTable.querySelector(`[data-payment-learner="${id}"]`);
  const learnerId = select ? select.value : '';
  if (!learnerId) {
    showActionStatus('اول در ستون «دانش‌آموز» مشخص کن این پرداخت مربوط به کدام حساب است.', true);
    if (select) select.focus();
    return;
  }
  try {
    const response = await fetch(aynApi(`/api/admin/payments/${encodeURIComponent(id)}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'approved', learnerId })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'تأیید پرداخت انجام نشد.');
    delete paymentLearnerChoice[id];
    showActionStatus(`پرداخت تأیید شد و فصل‌های ۲ تا ۴ برای «${data.payment?.grantedName || 'دانش‌آموز'}» باز شد.`);
    await loadOverview().catch(() => {});
  } catch (error) {
    showActionStatus(error?.message || 'تأیید پرداخت انجام نشد.', true);
  }
}

async function rejectPayment(id) {
  try {
    const response = await fetch(aynApi(`/api/admin/payments/${encodeURIComponent(id)}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'rejected' })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'رد درخواست انجام نشد.');
    delete paymentLearnerChoice[id];
    showActionStatus('درخواست پرداخت رد شد.');
    await loadOverview().catch(() => {});
  } catch (error) {
    showActionStatus(error?.message || 'رد درخواست انجام نشد.', true);
  }
}

async function deletePayment(id) {
  if (!id || !window.confirm('این درخواست پرداخت و اسکرین‌شاتش حذف شود؟')) return;
  try {
    const response = await fetch(aynApi(`/api/admin/payments/${encodeURIComponent(id)}`), { method: 'DELETE' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'حذف درخواست انجام نشد.');
    delete paymentLearnerChoice[id];
    showActionStatus('درخواست پرداخت حذف شد.');
    await loadOverview().catch(() => {});
  } catch (error) {
    showActionStatus(error?.message || 'حذف درخواست انجام نشد.', true);
  }
}

// ---------- دسترسی دانش‌آموزان به فصل‌های ۲ تا ۴ ----------
function renderAccess() {
  const term = accessSearch.value.trim();
  const learners = overview.learners.filter((learner) => !term || `${learner.firstName} ${learner.lastName} ${learner.parentPhone}`.includes(term));
  accessTable.innerHTML = learners.length
    ? learners.map((learner) => `<tr>
        <td>${escapeHtml(learnerLabel(learner))}</td>
        <td dir="ltr">${escapeHtml(learner.parentPhone || '—')}</td>
        <td><span class="admin-status access ${learner.fullAccess ? 'open' : 'closed'}">${learner.fullAccess ? 'باز (فصل‌های ۲ تا ۴)' : 'بسته'}</span></td>
        <td><button class="row-action ${learner.fullAccess ? 'close-access' : 'approve'}" type="button" data-toggle-access="${escapeHtml(learner.id)}">${learner.fullAccess ? 'بستن دسترسی' : 'باز کردن دسترسی'}</button></td>
      </tr>`).join('')
    : '<tr><td class="empty" colspan="4">دانش‌آموزی پیدا نشد.</td></tr>';
}

async function toggleLearnerAccess(id) {
  const learner = overview.learners.find((item) => item.id === id);
  if (!learner) return;
  const next = !learner.fullAccess;
  try {
    const response = await fetch(aynApi(`/api/admin/learners/${encodeURIComponent(id)}/access`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullAccess: next })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'تغییر دسترسی انجام نشد.');
    showActionStatus(next
      ? `دسترسی فصل‌های ۲ تا ۴ برای «${learnerLabel(learner)}» باز شد.`
      : `دسترسی «${learnerLabel(learner)}» بسته شد.`);
    await loadOverview().catch(() => {});
  } catch (error) {
    showActionStatus(error?.message || 'تغییر دسترسی انجام نشد.', true);
  }
}

function showDashboard() {
  dashboard.hidden = false;
  document.querySelector('#learner-count').textContent = overview.learners.length.toLocaleString('fa-IR');
  document.querySelector('#question-count').textContent = overview.questions.length.toLocaleString('fa-IR');
  renderLearners();
  renderQuestions();
  renderPayments();
  renderAccess();
}

async function loadOverview() {
  const response = await fetch(aynApi('/api/admin/overview'));
  if (!response.ok) throw new Error('اطلاعات پنل خوانده نشد.');
  const data = await response.json();
  overview = { learners: Array.isArray(data.learners) ? data.learners : [], questions: Array.isArray(data.questions) ? data.questions : [], feedback: Array.isArray(data.feedback) ? data.feedback : [], payments: Array.isArray(data.payments) ? data.payments : [] };
  paymentItems = overview.payments;
  showDashboard();
}

// ---------- کلاس‌های آنلاین ----------
function renderClasses() {
  const utils = window.AynClassUtils;
  classCount.textContent = classItems.length.toLocaleString('fa-IR');
  if (!classItems.length) {
    classesTable.innerHTML = '<tr><td class="empty" colspan="5">هنوز کلاسی ثبت نشده است.</td></tr>';
    return;
  }
  const now = new Date();
  classesTable.innerHTML = classItems.map((item) => {
    const status = utils.effectiveStatus(item, now);
    const statusLabel = utils.statusLabel(status);
    const dateText = utils.formatClassDate(item.startsAt);
    const links = [];
    if (item.skyroomUrl) links.push(`<a class="class-link-chip" href="${escapeHtml(item.skyroomUrl)}" target="_blank" rel="noopener noreferrer">اسکای‌روم</a>`);
    if (item.recordingUrl) links.push(`<a class="class-link-chip" href="${escapeHtml(item.recordingUrl)}" target="_blank" rel="noopener noreferrer">ویدئو</a>`);
    return `<tr>
      <td><div class="admin-class-title"><strong>${escapeHtml(item.title)}</strong>${item.description ? `<small>${escapeHtml(item.description)}</small>` : ''}</div></td>
      <td>${escapeHtml(dateText)}</td>
      <td><span class="admin-status ${status}">${status === 'live' ? '<i aria-hidden="true"></i>' : ''}${escapeHtml(statusLabel)}</span></td>
      <td><div class="class-links">${links.length ? links.join('') : '<span class="class-link-none">—</span>'}</div></td>
      <td><div class="row-actions"><button class="row-action edit" type="button" data-edit="${escapeHtml(item.id)}">ویرایش</button><button class="row-action delete" type="button" data-delete="${escapeHtml(item.id)}">حذف</button></div></td>
    </tr>`;
  }).join('');
}

async function loadClasses() {
  try {
    const response = await fetch(aynApi('/api/classes'), { cache: 'no-store' });
    if (!response.ok) throw new Error('classes-request-failed');
    const data = await response.json();
    classItems = Array.isArray(data.classes) ? data.classes : [];
    renderClasses();
  } catch {
    classItems = [];
    classCount.textContent = '۰';
    classesTable.innerHTML = '<tr><td class="empty" colspan="5">دریافت کلاس‌ها انجام نشد؛ صفحه را دوباره باز کن.</td></tr>';
  }
}

function resetClassForm() {
  classForm.reset();
  classIdField.value = '';
  classSaveButton.textContent = 'ثبت کلاس';
  classCancelButton.hidden = true;
  classFormError.hidden = true;
  classUploadStatus.hidden = true;
  classUploadStatus.classList.remove('is-error');
  classUploadStatus.textContent = '';
  classUploadButton.disabled = false;
  classUploadButton.textContent = 'بارگذاری ویدئو';
  classFormHint.textContent = defaultClassHint;
  classFormHint.classList.remove('is-success');
}

function showClassError(message) {
  classFormError.textContent = message;
  classFormError.hidden = false;
}

function formatFileSize(bytes) {
  const value = Number(bytes) || 0;
  if (value >= 1024 * 1024) return `${(value / (1024 * 1024)).toLocaleString('fa-IR', { maximumFractionDigits: 1 })} مگابایت`;
  if (value >= 1024) return `${Math.round(value / 1024).toLocaleString('fa-IR')} کیلوبایت`;
  return `${value.toLocaleString('fa-IR')} بایت`;
}

function showUploadStatus(message, isError = false) {
  classUploadStatus.textContent = message;
  classUploadStatus.classList.toggle('is-error', isError);
  classUploadStatus.hidden = false;
}

function uploadClassVideo() {
  const file = classRecordingFile.files && classRecordingFile.files[0];
  if (!file) {
    showClassError('برای بارگذاری، اول یک فایل ویدئویی انتخاب کن.');
    classRecordingFile.focus();
    return;
  }
  const type = file.type || 'video/mp4';
  if (!allowedVideoTypes.includes(type)) {
    showClassError('فایل انتخاب‌شده ویدئو نیست؛ فرمت‌های MP4، WebM، OGG یا MOV مجازند.');
    return;
  }
  if (file.size > maxVideoBytes) {
    showClassError('حجم ویدئو بیش از حد مجاز است؛ حداکثر ۳۰۰ مگابایت.');
    return;
  }

  classFormError.hidden = true;
  classFormHint.classList.remove('is-success');
  classSaveButton.disabled = true;
  classUploadButton.disabled = true;
  classUploadButton.textContent = 'در حال بارگذاری…';
  showUploadStatus('در حال بارگذاری ویدئو…');

  const finish = () => {
    classSaveButton.disabled = false;
    classUploadButton.disabled = false;
    classUploadButton.textContent = 'بارگذاری ویدئو';
  };

  const xhr = new XMLHttpRequest();
  xhr.open('POST', aynApi('/api/uploads/video'));
  xhr.setRequestHeader('Content-Type', type);
  xhr.upload.addEventListener('progress', (event) => {
    if (!event.lengthComputable) return;
    const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
    showUploadStatus(`در حال بارگذاری ویدئو… ${percent.toLocaleString('fa-IR')}٪`);
  });
  xhr.addEventListener('load', () => {
    let data = {};
    try {
      data = JSON.parse(xhr.responseText || '{}');
    } catch {}
    if (xhr.status === 201 && data.url) {
      classRecordingField.value = data.url;
      classRecordingFile.value = '';
      showUploadStatus(`ویدئو بارگذاری شد (${formatFileSize(data.size || file.size)}) و لینکش در فرم قرار گرفت.`);
      classFormHint.textContent = 'ویدئو آماده است؛ بعد از تکمیل اطلاعات، کلاس را ذخیره کن.';
    } else {
      showUploadStatus(data.error || 'بارگذاری ویدئو انجام نشد؛ دوباره تلاش کن.', true);
    }
    finish();
  });
  xhr.addEventListener('error', () => {
    showUploadStatus('ارتباط با سرور قطع شد؛ بارگذاری ویدئو انجام نشد.', true);
    finish();
  });
  xhr.addEventListener('abort', () => {
    showUploadStatus('بارگذاری ویدئو متوقف شد.', true);
    finish();
  });
  xhr.send(file);
}

function fillClassForm(item) {
  const utils = window.AynClassUtils;
  classIdField.value = item.id;
  classTitleField.value = item.title || '';
  classDescriptionField.value = item.description || '';
  classDateField.value = utils.formatJalaliInput(item.startsAt);
  classTimeField.value = utils.formatClassTime(item.startsAt);
  classStatusField.value = item.status || 'scheduled';
  classSkyroomField.value = item.skyroomUrl || '';
  classRecordingField.value = item.recordingUrl || '';
  classSaveButton.textContent = 'ذخیره تغییرات';
  classCancelButton.hidden = false;
  classFormError.hidden = true;
  classFormHint.textContent = `در حال ویرایش «${item.title}»؛ تاریخ را به شکل شمسی مثل ${utils.formatJalaliInput(new Date())} وارد کن.`;
  classFormHint.classList.remove('is-success');
  classForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function submitClass(event) {
  event.preventDefault();
  classFormError.hidden = true;
  classFormHint.classList.remove('is-success');
  const utils = window.AynClassUtils;
  const title = classTitleField.value.trim();
  if (!title) {
    showClassError('عنوان کلاس را وارد کن.');
    classTitleField.focus();
    return;
  }
  const jalali = utils.parseJalaliDate(classDateField.value);
  if (!jalali) {
    showClassError('تاریخ را به شکل سال/ماه/روز شمسی وارد کن؛ مثل ۱۴۰۵/۱۰/۰۱.');
    classDateField.focus();
    return;
  }
  if (!classTimeField.value) {
    showClassError('ساعت برگزاری کلاس را وارد کن.');
    classTimeField.focus();
    return;
  }
  const startsAt = utils.tehranDateTimeToIso(jalali.jy, jalali.jm, jalali.jd, classTimeField.value);
  if (!startsAt) {
    showClassError('تاریخ یا ساعت برگزاری معتبر نیست.');
    return;
  }
  const payload = {
    title,
    description: classDescriptionField.value.trim(),
    startsAt,
    status: classStatusField.value,
    skyroomUrl: classSkyroomField.value.trim(),
    recordingUrl: classRecordingField.value.trim()
  };
  const editingId = classIdField.value;
  classSaveButton.disabled = true;
  try {
    const response = await fetch(aynApi(editingId ? `/api/classes/${encodeURIComponent(editingId)}` : '/api/classes'), {
      method: editingId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'ثبت کلاس انجام نشد.');
    const wasEditing = Boolean(editingId);
    resetClassForm();
    classFormHint.textContent = wasEditing ? 'تغییرات کلاس ذخیره شد.' : 'کلاس تازه ثبت شد.';
    classFormHint.classList.add('is-success');
    await loadClasses();
  } catch (error) {
    showClassError(error?.message || 'ثبت کلاس انجام نشد.');
  } finally {
    classSaveButton.disabled = false;
  }
}

async function deleteClassItem(id) {
  if (!id || !window.confirm('این کلاس حذف شود؟')) return;
  try {
    const response = await fetch(aynApi(`/api/classes/${encodeURIComponent(id)}`), { method: 'DELETE' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'حذف کلاس انجام نشد.');
    if (classIdField.value === id) resetClassForm();
    classFormHint.textContent = 'کلاس حذف شد.';
    classFormHint.classList.add('is-success');
    await loadClasses();
  } catch (error) {
    showClassError(error?.message || 'حذف کلاس انجام نشد.');
  }
}

classesTable.addEventListener('click', (event) => {
  const editButton = event.target.closest('[data-edit]');
  if (editButton) {
    const item = classItems.find((entry) => entry.id === editButton.dataset.edit);
    if (item) fillClassForm(item);
    return;
  }
  const deleteButton = event.target.closest('[data-delete]');
  if (deleteButton) deleteClassItem(deleteButton.dataset.delete);
});

classForm.addEventListener('submit', submitClass);
classCancelButton.addEventListener('click', resetClassForm);
classUploadButton.addEventListener('click', uploadClassVideo);

searchField.addEventListener('input', renderLearners);

// ---------- رویدادهای پرداخت کارت‌به‌کارت و دسترسی ----------
paymentsTable.addEventListener('change', (event) => {
  const select = event.target.closest('[data-payment-learner]');
  if (select) paymentLearnerChoice[select.dataset.paymentLearner] = select.value;
});

paymentsTable.addEventListener('click', (event) => {
  const approveButton = event.target.closest('[data-approve-payment]');
  if (approveButton) {
    approvePayment(approveButton.dataset.approvePayment);
    return;
  }
  const rejectButton = event.target.closest('[data-reject-payment]');
  if (rejectButton) {
    rejectPayment(rejectButton.dataset.rejectPayment);
    return;
  }
  const deleteButton = event.target.closest('[data-delete-payment]');
  if (deleteButton) deletePayment(deleteButton.dataset.deletePayment);
});

if (paymentsRefreshButton) paymentsRefreshButton.addEventListener('click', loadPayments);
// لیست پرداخت‌ها هر ۲۰ ثانیه خودکار تازه می‌شود تا اسکرین‌شات تازه‌ای که دانش‌آموز فرستاده در پنل ظاهر شود.
setInterval(() => {
  if (!document.hidden) loadPayments();
}, 20000);

accessTable.addEventListener('click', (event) => {
  const toggleButton = event.target.closest('[data-toggle-access]');
  if (toggleButton) toggleLearnerAccess(toggleButton.dataset.toggleAccess);
});
if (accessSearch) accessSearch.addEventListener('input', renderAccess);

loadOverview().catch((error) => {
  // صفحهٔ خالی و بی‌توضیح نمی‌گذاریم؛ به مدیر می‌گوییم مشکل کجاست.
  document.querySelector('#updated-at').textContent = 'دریافت اطلاعات انجام نشد؛ اتصال سرور را بررسی و صفحه را دوباره باز کن.';
  window.aynShowError?.(error?.message || 'دریافت اطلاعات پنل انجام نشد.');
});
loadClasses();
