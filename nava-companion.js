(() => {
  const places = ['top', 'bottom', 'courses', 'side'];
  const poses = ['stand', 'sit', 'sleep'];
  const props = ['', 'book', 'laptop'];
  const hour = new Date().getHours();
  const place = places[Math.floor(Math.random() * places.length)];
  const pose = hour >= 22 || hour < 7 ? (Math.random() < 0.72 ? 'sleep' : 'sit') : poses[Math.floor(Math.random() * poses.length)];
  const prop = props[Math.floor(Math.random() * props.length)];
  const messages = {
    stand: ['سلام! من نوا هستم.', 'آماده‌ای یک چیز تازه یاد بگیری؟'],
    sit: ['اینجا کنارتم، قدم‌به‌قدم.', 'بیا با هم پیشرفت کنیم!'],
    sleep: ['شب بخیر! نوا دارد خواب می‌بیند.', 'یه استراحت کوچیک هم لازمه!']
  };
  const companion = document.createElement('aside');
  companion.className = `nava-companion place-${place} pose-${pose} prop-${prop || 'none'}`;
  companion.setAttribute('aria-label', 'ربات نوا');
  companion.innerHTML = `<div class="nava-bubble">${messages[pose][Math.floor(Math.random() * messages[pose].length)]}</div><div class="nava-robot" role="button" tabindex="0" aria-label="گفت‌وگو با نوا"><svg class="nava-art" viewBox="0 0 220 270" aria-hidden="true"><defs><linearGradient id="nava-shell" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".48" stop-color="#e8faff"/><stop offset="1" stop-color="#7fd6ed"/></linearGradient><linearGradient id="nava-deep" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d568b"/><stop offset="1" stop-color="#071b3c"/></linearGradient><linearGradient id="nava-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a7f4ff"/><stop offset=".45" stop-color="#258dc4"/><stop offset="1" stop-color="#0a2658"/></linearGradient><filter id="nava-glow"><feGaussianBlur stdDeviation="3"/></filter><filter id="nava-soft"><feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#102d59" flood-opacity=".25"/></filter></defs><ellipse class="nava-ground" cx="110" cy="258" rx="69" ry="8"/><g class="nava-figure" filter="url(#nava-soft)"><path class="nava-backpack" d="M49 135C27 143 26 188 45 200l15-9-2-51z"/><path class="nava-antenna" d="M110 17V6"/><circle class="nava-antenna-dot" cx="110" cy="5" r="5"/><path class="nava-neck" d="M93 78h34v18H93z"/><path class="nava-head" d="M60 35c0-18 17-28 50-28s50 10 50 28v32c0 20-18 31-50 31S60 87 60 67z"/><path class="nava-visor" d="M74 46c0-9 13-16 36-16s36 7 36 16v16c0 10-13 16-36 16s-36-6-36-16z"/><path class="nava-visor-shine" d="M83 40c8-5 18-7 28-7"/><g class="nava-eyes"><path d="M88 54h8"/><path d="M124 54h8"/></g><path class="nava-smile" d="M101 68c6 5 12 5 18 0"/><path class="nava-ear" d="M55 51h8v19h-8zM157 51h8v19h-8z"/><path class="nava-body" d="M61 101c0-12 14-20 49-20s49 8 49 20v83c0 15-17 25-49 25s-49-10-49-25z"/><path class="nava-chest" d="M81 113c0-7 8-12 29-12s29 5 29 12v39c0 8-8 12-29 12s-29-4-29-12z"/><path class="nava-chest-screen" d="M91 121h38v22H91z"/><path class="nava-logo" d="M102 137l7-12 7 12 7-12"/><circle class="nava-status" cx="89" cy="173" r="4"/><circle class="nava-status" cx="101" cy="173" r="4"/><path class="nava-arm arm-left" d="M62 113C43 117 32 134 26 153c-3 9 3 17 11 18s13-4 16-12l17-26z"/><path class="nava-hand hand-left" d="M27 150c-10 2-17 10-14 19s12 11 20 5l7-10z"/><path class="nava-arm arm-right" d="M158 113c19 4 30 21 36 40 3 9-3 17-11 18s-13-4-16-12l-17-26z"/><path class="nava-hand hand-right" d="M193 150c10 2 17 10 14 19s-12 11-20 5l-7-10z"/><path class="nava-hip" d="M73 190h74v16H73z"/><path class="nava-leg leg-left" d="M78 198v38c0 10 7 16 16 16s15-6 15-16v-38z"/><path class="nava-leg leg-right" d="M111 198v38c0 10 7 16 15 16s15-6 15-16v-38z"/><path class="nava-foot" d="M74 247c0-7 8-11 19-11h12c6 0 10 5 8 11-2 6-12 9-25 9-9 0-14-3-14-9zM107 247c0-7 8-11 19-11h12c6 0 10 5 8 11-2 6-12 9-25 9-9 0-14-3-14-9z"/><g class="nava-book"><path d="M14 133c17-7 28-5 40 3v39c-12-8-23-10-40-3z"/><path d="M54 136c12-8 23-10 40-3v39c-17-7-28-5-40 3z"/><path d="M54 136v39"/><path class="book-line" d="M25 145h19M25 153h19M65 145h19M65 153h19"/></g><g class="nava-laptop"><path d="M160 147h52v35h-52z"/><path class="laptop-screen" d="M166 153h40v23h-40z"/><path class="laptop-star" d="M186 158l3 6 6 1-5 4 1 6-5-3-5 3 1-6-5-4 6-1z"/><path class="laptop-base" d="M153 184h66l-8 10h-50z"/></g></g></svg></div>`;
  document.body.append(companion);
  const robot = companion.querySelector('.nava-robot');
  const toggle = () => companion.classList.toggle('is-talking');
  robot.addEventListener('click', toggle);
  robot.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggle();
    }
  });
})();
