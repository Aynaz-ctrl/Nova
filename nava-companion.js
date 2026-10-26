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
  companion.className = 'nava-companion';
  companion.dataset.place = place;
  companion.dataset.pose = pose;
  companion.dataset.prop = prop;
  companion.setAttribute('aria-label', 'ربات نوا');
  companion.innerHTML = `<div class="nava-bubble">${messages[pose][Math.floor(Math.random() * messages[pose].length)]}</div><div class="nava-robot" role="button" tabindex="0" aria-label="گفت‌وگو با نوا"><div class="nava-head"><i class="nava-eye one"></i><i class="nava-eye two"></i><i class="nava-smile"></i></div><div class="nava-body"></div><i class="nava-arm one"></i><i class="nava-arm two"></i><i class="nava-leg one"></i><i class="nava-leg two"></i><i class="nava-book"></i><i class="nava-laptop"></i></div>`;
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
