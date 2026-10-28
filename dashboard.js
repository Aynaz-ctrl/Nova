const studentName = localStorage.getItem('aynovaFirstName') || 'دوست من';
const progress = Number(localStorage.getItem('aynovaProgress') || 0);
document.querySelector('#student-name').textContent = studentName;
document.querySelector('#progress-number').textContent = `${progress}٪`;
document.querySelector('#progress-fill').style.width = `${progress}%`;

const navaStates = [
  { type: 'image', src: 'assets/nava-standing.png?v=5' },
  { type: 'video', src: 'assets/nava-desk-laptop-motion.mp4?v=1', label: 'ربات نوا در حال کار با لپ‌تاپ' },
  { type: 'video', src: 'assets/nava-painting-reference-exact.mp4?v=2', label: 'ربات نوا در حال نقاشی' },
  { type: 'video', src: 'assets/nava-watering-flower.mp4?v=1', label: 'ربات نوا در حال آب دادن به گل‌ها', theme: 'garden' },
  { type: 'image', src: 'assets/nava-sitting-home.png?v=1' }
];
const stateIndex = Number(localStorage.getItem('aynovaNavaState') || 0) % navaStates.length;
const state = navaStates[stateIndex];
localStorage.setItem('aynovaNavaState', String((stateIndex + 1) % navaStates.length));
document.body.classList.toggle('garden-theme', state.theme === 'garden');
document.body.classList.toggle('sitting-state', state.type === 'image' && state.src.includes('nava-sitting-home'));
document.body.classList.toggle('standing-state', state.type === 'image' && state.src.includes('nava-standing'));
const image = document.querySelector('#nava-state-image');
const video = document.querySelector('#nava-state-video');
if (state.type === 'video') {
  video.src = state.src;
  video.setAttribute('aria-label', state.label);
  video.hidden = false;
  video.autoplay = true;
  video.loop = true;
  video.play().catch(() => {});
} else {
  image.src = state.src;
  image.hidden = false;
}