(() => {
  const activities = [
    ['لپ‌تاپ', 'laptop', 'نوا پشت میز مشغول کار است.'],
    ['کتاب‌خوانی', 'book', 'نوا روی صندلی نشسته و کتاب می‌خواند.'],
    ['ورزش روی تردمیل', 'treadmill', 'نوا دارد روی تردمیل ورزش می‌کند.'],
    ['وزنه‌زدن', 'weights', 'نوا دارد تمرین قدرتی انجام می‌دهد.'],
    ['نقاشی', 'painting', 'نوا دارد با قلم‌مو نقاشی می‌کشد.'],
    ['آب دادن به گل‌ها', 'garden', 'نوا از گل‌ها و سبزه‌ها مراقبت می‌کند.'],
    ['چای خوردن', 'tea', 'نوا نشسته و یک فنجان چای می‌نوشد.'],
    ['مدیتیشن', 'meditation', 'نوا چند دقیقه آرام مدیتیشن می‌کند.'],
    ['خواب', 'bed', 'نوا در تختش خوابیده است.'],
    ['آهنگ خواندن', 'music', 'نوا دارد آهنگ می‌خواند.']
  ];
  const places = ['top', 'bottom', 'courses', 'side'];
  const hour = new Date().getHours();
  const activity = hour >= 22 || hour < 7 ? activities[8] : activities[Math.floor(Math.random() * activities.length)];
  const place = places[Math.floor(Math.random() * places.length)];
  const companion = document.createElement('aside');
  companion.className = `nava-companion place-${place} scene-${activity[1]}`;
  companion.setAttribute('aria-label', `نوا؛ ${activity[0]}`);
  companion.innerHTML = `<div class="nava-bubble">${activity[2]}</div><div class="nava-scene"><div class="nava-desk"><span class="nava-lid"></span><span class="nava-keyboard"></span></div><div class="nava-lamp"></div><div class="nava-chair"></div><div class="nava-book-prop"><i></i><i></i></div><div class="nava-treadmill"><span></span></div><div class="nava-weights"><i></i><i></i></div><div class="nava-easel"><span></span></div><div class="nava-palette"><i></i><i></i><i></i></div><div class="nava-garden"><i></i><i></i><i></i><i></i><span></span></div><div class="nava-watering"><span></span></div><div class="nava-sofa"></div><div class="nava-cushion"></div><div class="nava-cup"></div><div class="nava-steam"></div><div class="nava-rug"></div><div class="nava-bed"></div><div class="nava-blanket"></div><div class="nava-music"><i></i><i></i><i></i></div><div class="nava-robot" role="button" tabindex="0" aria-label="گفت‌وگو با نوا"><img class="nava-cutout" src="assets/nava-robot-cutout.png" alt="ربات نوا" /><span class="nava-zzz" aria-hidden="true">Z<span>z</span><i>z</i></span></div></div>`;
  document.body.append(companion);
  const robot = companion.querySelector('.nava-robot');
  const toggle = () => companion.classList.toggle('is-talking');
  robot.addEventListener('click', toggle);
  robot.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); }
  });
  const anchor = () => {
    if (place !== 'courses') return;
    const courses = document.querySelector('.courses');
    if (!courses) return;
    const box = courses.getBoundingClientRect();
    const height = window.innerWidth <= 700 ? 190 : 286;
    companion.style.top = `${Math.max(12, box.top - height + 14)}px`;
    companion.style.right = `${Math.max(12, window.innerWidth - box.right + 18)}px`;
  };
  anchor();
  window.addEventListener('resize', anchor);
})();
