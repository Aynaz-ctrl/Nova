const studentName = aynStore.text('aynovaFirstName') || 'دوست من';
const savedProgress = Number(aynStore.text('aynovaProgress', '0'));
const progress = Number.isFinite(savedProgress) ? Math.min(100, Math.max(0, savedProgress)) : 0;

const nameEl = document.querySelector('#student-name');
const numberEl = document.querySelector('#progress-number');
const fillEl = document.querySelector('#progress-fill');

if (nameEl) nameEl.textContent = studentName;
if (numberEl) numberEl.textContent = `${progress.toLocaleString('fa-IR')}٪`;
if (fillEl) fillEl.style.width = `${progress}%`;
