const navaStates = [
  { type: 'image', src: 'assets/nava-sofa-tea-transparent.png?v=1', label: 'ربات نوا روی مبل در حال استراحت و نوشیدن چای' },
  { type: 'image', src: 'assets/nava-standing.png?v=5' },
  { type: 'video', src: 'assets/nava-desk-laptop-motion.mp4?v=1', label: 'ربات نوا در حال کار با لپ‌تاپ' },
  { type: 'video', src: 'assets/nava-painting-reference-exact.mp4?v=2', label: 'ربات نوا در حال نقاشی' },
  { type: 'video', src: 'assets/nava-watering-flower.mp4?v=1', label: 'ربات نوا در حال آب دادن به گل‌ها', theme: 'garden' },
  { type: 'image', src: 'assets/nava-sitting-home.png?v=1' }
];

function initNavaCompanion() {
  const image = document.querySelector('#nava-state-image');
  const video = document.querySelector('#nava-state-video');
  if (!image || !video) return;

  const stateIndex = Number(localStorage.getItem('aynovaNavaState') || 0) % navaStates.length;
  const state = navaStates[stateIndex];
  localStorage.setItem('aynovaNavaState', String((stateIndex + 1) % navaStates.length));

  const gardenActive = state.theme === 'garden' && Boolean(document.querySelector('.garden-decor'));
  document.body.classList.toggle('garden-theme', gardenActive);
  document.body.classList.toggle('sitting-state', state.type === 'image' && state.src.includes('nava-sitting-home'));
  document.body.classList.toggle('standing-state', state.type === 'image' && state.src.includes('nava-standing'));
  document.body.classList.toggle('sofa-state', state.type === 'image' && state.src.includes('nava-sofa-tea'));

  if (state.type === 'video') {
    video.src = state.src;
    video.setAttribute('aria-label', state.label);
    video.hidden = false;
    video.autoplay = true;
    video.loop = true;
    video.play().catch(() => {});
  } else {
    image.src = state.src;
    if (state.label) image.alt = state.label;
    image.hidden = false;
  }
}

initNavaCompanion();
