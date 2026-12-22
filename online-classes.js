const classesList = document.querySelector('#classes-list');
const classesStatus = document.querySelector('#classes-status');
const classesEmpty = document.querySelector('#classes-empty');
const videoModal = document.querySelector('#class-video-modal');
const videoTitle = document.querySelector('#class-video-title');
const videoElement = document.querySelector('#class-video');
const videoError = document.querySelector('#class-video-error');
const videoClose = document.querySelector('#class-video-close');
let classes = [];
let lastTrigger = null;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function renderClasses() {
  const utils = window.AynClassUtils;
  const now = new Date();
  const order = { live: 0, scheduled: 1, ended: 2 };
  const sorted = classes.slice().sort((first, second) => {
    const firstStatus = utils.effectiveStatus(first, now);
    const secondStatus = utils.effectiveStatus(second, now);
    if (order[firstStatus] !== order[secondStatus]) return order[firstStatus] - order[secondStatus];
    const firstTime = new Date(first.startsAt).getTime() || 0;
    const secondTime = new Date(second.startsAt).getTime() || 0;
    return firstStatus === 'scheduled' ? firstTime - secondTime : secondTime - firstTime;
  });

  classesEmpty.hidden = sorted.length > 0;
  if (!sorted.length) {
    classesList.innerHTML = '';
    return;
  }

  classesList.innerHTML = sorted.map((item) => {
    const status = utils.effectiveStatus(item, now);
    const day = utils.relativeDay(item.startsAt, now);
    const dayLabel = utils.relativeDayLabel(item.startsAt, now);
    const dateText = utils.formatClassDate(item.startsAt);
    const statusLabel = utils.statusLabel(status);
    const description = item.description ? `<p class="class-description">${escapeHtml(item.description)}</p>` : '';
    let action = '';

    if (status === 'live') {
      action = item.skyroomUrl
        ? `<a class="class-action join-live" href="${escapeHtml(item.skyroomUrl)}" target="_blank" rel="noopener noreferrer">ورود به کلاس</a>`
        : '<span class="class-action pending-link">لینک ورود به کلاس به‌زودی قرار می‌گیرد</span>';
    } else if (status === 'ended') {
      if (!item.recordingUrl) {
        action = '<span class="class-action pending-link">ویدئوی ضبط‌شده هنوز بارگذاری نشده است</span>';
      } else if (utils.isDirectVideoUrl(item.recordingUrl)) {
        action = `<button class="class-action watch-recording" type="button" data-watch="${escapeHtml(item.id)}"><span class="play-glyph" aria-hidden="true">▶</span>تماشای ویدئوی ضبط‌شده</button>`;
      } else {
        action = `<a class="class-action watch-recording" href="${escapeHtml(item.recordingUrl)}" target="_blank" rel="noopener noreferrer"><span class="play-glyph" aria-hidden="true">▶</span>تماشای ویدئوی ضبط‌شده</a>`;
      }
    } else {
      action = '<span class="class-action scheduled-note">این کلاس به‌زودی برگزار می‌شود</span>';
    }

    return `
      <article class="class-card is-${status}" data-status="${status}">
        <div class="class-card-head">
          <div class="class-date-wrap">
            <span class="class-date"><b class="nv-ic" data-ico="calendar" aria-hidden="true"></b><span>${escapeHtml(dateText)}</span></span>
            ${day ? `<span class="day-badge ${day}">${escapeHtml(dayLabel)}</span>` : ''}
          </div>
          <span class="class-status status-${status}">${status === 'live' ? '<i class="live-dot" aria-hidden="true"></i>' : ''}${escapeHtml(statusLabel)}</span>
        </div>
        <h2 class="class-title">${escapeHtml(item.title)}</h2>
        ${description}
        <div class="class-actions">${action}</div>
      </article>`;
  }).join('');
}

function openVideo(classId, trigger) {
  const utils = window.AynClassUtils;
  const item = classes.find((entry) => entry.id === classId);
  if (!item || !item.recordingUrl || !utils.isDirectVideoUrl(item.recordingUrl)) return;
  lastTrigger = trigger || null;
  videoTitle.textContent = item.title;
  videoError.hidden = true;
  videoElement.pause();
  videoElement.removeAttribute('src');
  videoElement.load();
  videoElement.src = item.recordingUrl;
  videoModal.hidden = false;
  document.body.classList.add('class-modal-open');
  videoClose.focus();
  videoElement.play().catch(() => {});
}

function closeVideo() {
  if (videoModal.hidden) return;
  videoElement.pause();
  videoElement.removeAttribute('src');
  videoElement.load();
  videoModal.hidden = true;
  videoError.hidden = true;
  document.body.classList.remove('class-modal-open');
  lastTrigger?.focus?.();
  lastTrigger = null;
}

async function loadClasses() {
  classesStatus.hidden = false;
  classesStatus.className = 'classes-status';
  classesStatus.textContent = 'در حال دریافت کلاس‌ها…';
  classesEmpty.hidden = true;
  classesList.innerHTML = '';
  try {
    const response = await fetch(aynApi('/api/classes'), { cache: 'no-store' });
    if (!response.ok) throw new Error('classes-request-failed');
    const data = await response.json();
    classes = Array.isArray(data.classes) ? data.classes : [];
    classesStatus.hidden = true;
    renderClasses();
  } catch {
    classes = [];
    classesStatus.className = 'classes-status is-error';
    classesStatus.innerHTML = 'دریافت کلاس‌ها انجام نشد. <button id="classes-retry" type="button">تلاش دوباره</button>';
    document.querySelector('#classes-retry')?.addEventListener('click', loadClasses);
  }
}

classesList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-watch]');
  if (button) openVideo(button.dataset.watch, button);
});

videoClose.addEventListener('click', closeVideo);
videoModal.addEventListener('click', (event) => {
  if (event.target === videoModal) closeVideo();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeVideo();
});
videoElement.addEventListener('error', () => {
  if (!videoModal.hidden) videoError.hidden = false;
});

loadClasses();
