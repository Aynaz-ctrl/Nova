(() => {
  const activities = [
    { name: 'دانشمند کوچک', tile: 0, prop: 'brain', message: 'نوا دارد ایده‌های تازه پیدا می‌کند.' },
    { name: 'کار با لپ‌تاپ', tile: 1, prop: 'laptop', message: 'نوا مشغول کار با لپ‌تاپ است.' },
    { name: 'کتاب‌خوانی', tile: 2, prop: 'book', message: 'نوا روی صندلی نشسته و کتاب می‌خواند.' },
    { name: 'ساختن و تعمیر', tile: 3, prop: 'tools', message: 'نوا دارد یک چیز تازه می‌سازد.' },
    { name: 'کشف فضا', tile: 4, prop: 'space', message: 'نوا در حال کشف کهکشان‌هاست.' },
    { name: 'نقاشی', tile: 5, prop: 'painting', message: 'نوا دارد نقاشی می‌کشد.' },
    { name: 'آب دادن به گل‌ها', tile: 6, prop: 'plant', message: 'نوا به گل‌ها آب می‌دهد.' },
    { name: 'آهنگ خواندن', tile: 7, prop: 'music', message: 'نوا دارد آهنگ می‌خواند.' },
    { name: 'ورزش', tile: 8, prop: 'exercise', message: 'نوا دارد ورزش می‌کند.' },
    { name: 'آموزش دادن', tile: 9, prop: 'teaching', message: 'نوا دارد چیزهای جالب یاد می‌دهد.' }
  ];
  const places = ['top', 'bottom', 'courses', 'side'];
  const hour = new Date().getHours();
  const activity = activities[Math.floor(Math.random() * activities.length)];
  const sleep = hour >= 22 || hour < 7;
  const place = places[Math.floor(Math.random() * places.length)];
  const companion = document.createElement('aside');
  companion.className = `nava-companion place-${place} ${sleep ? 'is-sleeping' : ''}`;
  companion.dataset.tile = activity.tile;
  companion.dataset.activity = activity.prop;
  companion.setAttribute('aria-label', `نوا؛ ${activity.name}`);
  companion.innerHTML = `<div class="nava-bubble">${sleep ? 'شب بخیر! نوا کمی خوابیده است.' : activity.message}</div><div class="nava-robot" role="button" tabindex="0" aria-label="گفت‌وگو با نوا"><div class="nava-sprite" role="img" aria-label="نوا در حال ${activity.name}"></div><span class="nava-zzz" aria-hidden="true">Z<span>z</span><i>z</i></span></div>`;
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
  const anchor = () => {
    if (place !== 'courses') return;
    const courses = document.querySelector('.courses');
    if (!courses) return;
    const box = courses.getBoundingClientRect();
    companion.style.top = `${Math.max(82, box.top - 112)}px`;
    companion.style.right = `${Math.max(12, window.innerWidth - box.right + 24)}px`;
  };
  anchor();
  window.addEventListener('resize', anchor);
})();
