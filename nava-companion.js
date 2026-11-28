const navaStates = [
  {
    type: 'video',
    src: 'assets/nava-sofa-tea-motion.webm?v=1',
    fallback: 'assets/nava-sofa-tea-transparent.png?v=1',
    label: 'ربات نوا روی مبل در حال استراحت و نوشیدن چای'
  },
  { type: 'image', src: 'assets/nava-standing.png?v=5' },
  { type: 'video', src: 'assets/nava-desk-laptop-motion.mp4?v=1', label: 'ربات نوا در حال کار با لپ‌تاپ' },
  { type: 'video', src: 'assets/nava-painting-reference-exact.mp4?v=2', label: 'ربات نوا در حال نقاشی' },
  { type: 'video', src: 'assets/nava-watering-flower.mp4?v=1', label: 'ربات نوا در حال آب دادن به گل‌ها', theme: 'garden' },
  { type: 'image', src: 'assets/nava-sitting-home.png?v=1' }
];

function videoSupportsAlpha(video, done) {
  let settled = false;
  const finish = (supported) => {
    if (settled) return;
    settled = true;
    done(supported);
  };

  const probe = () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 4;
      canvas.height = 4;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(video, 0, 0, 4, 4);
      const pixel = context.getImageData(0, 0, 1, 1).data;
      finish(pixel[3] < 32);
    } catch {
      finish(false);
    }
  };

  video.addEventListener('error', () => finish(false), { once: true });
  video.addEventListener('loadeddata', () => {
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => probe());
    else setTimeout(probe, 250);
  }, { once: true });
  setTimeout(() => finish(false), 2500);
}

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
  document.body.classList.toggle('sofa-state', Boolean(state.fallback));

  const showImage = (src, label, className) => {
    video.hidden = true;
    video.pause();
    image.src = src;
    if (label) image.alt = label;
    image.hidden = false;
    if (className) document.body.classList.add(className);
  };

  if (state.type !== 'video') {
    showImage(state.src, state.label);
    return;
  }

  video.src = state.src;
  video.setAttribute('aria-label', state.label);
  video.hidden = false;
  video.loop = true;
  video.play().catch(() => {});

  if (!state.fallback) return;

  videoSupportsAlpha(video, (supported) => {
    if (!supported) showImage(state.fallback, state.label, 'sofa-state');
  });
}

initNavaCompanion();
