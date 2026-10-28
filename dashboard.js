const studentName = localStorage.getItem('aynovaFirstName') || 'دوست من';
const progress = Number(localStorage.getItem('aynovaProgress') || 0);
document.querySelector('#student-name').textContent = studentName;
document.querySelector('#progress-number').textContent = `${progress}٪`;
document.querySelector('#progress-fill').style.width = `${progress}%`;

const navaStates = [
  { type: 'image', src: 'assets/nava-standing.png?v=5' },
  { type: 'video', src: 'assets/nava-painting-reference-exact.mp4?v=2' },
  { type: 'image', src: 'assets/nava-sitting-home.png?v=1' }
];
const stateIndex = Number(localStorage.getItem('aynovaNavaState') || 0) % navaStates.length;
const state = navaStates[stateIndex];
localStorage.setItem('aynovaNavaState', String((stateIndex + 1) % navaStates.length));
const image = document.querySelector('#nava-state-image');
const video = document.querySelector('#nava-state-video');
if (state.type === 'video') {
  video.src = state.src;
  video.hidden = false;
  video.autoplay = true;
  video.play().catch(() => {});
} else {
  image.src = state.src;
  image.hidden = false;
}