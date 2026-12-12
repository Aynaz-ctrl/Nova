/* نشان امتیاز آی‌نوا
   امتیاز از سه منبع ساخته می‌شود (هم‌خوان با سرور):
   هر درس ۱۰ امتیاز، هر آزمون امتیاز آزمون، هر چالش امتیاز چالش.
   این فایل خودش نشان و پیام را می‌سازد تا فقط با یک تگ اسکریپت به صفحه‌ها اضافه شود.
*/
(function () {
  if (window.aynScore) return;

  const LESSON_POINTS = 10;
  const QUIZ_CHAPTERS = 4;
  const CHALLENGES = 3;

  function readObject(key) {
    if (window.aynStore) return window.aynStore.get(key);
    try {
      return JSON.parse(localStorage.getItem(key) || '{}');
    } catch {
      return {};
    }
  }

  function compute() {
    const lessons = readObject('aynovaLessons');
    const lessonList = Object.keys(lessons).filter((id) => lessons[id]);
    const lessonPoints = lessonList.length * LESSON_POINTS;

    const quizList = [];
    for (let id = 1; id <= QUIZ_CHAPTERS; id += 1) {
      const quiz = readObject(`aynovaQuiz${id}`);
      if (quiz && typeof quiz.score === 'number') quizList.push({ id, score: quiz.score });
    }
    const quizPoints = quizList.reduce((total, quiz) => total + quiz.score, 0);

    const challengeList = [];
    for (let id = 1; id <= CHALLENGES; id += 1) {
      const challenge = readObject(`aynovaChallenge${id}`);
      if (challenge && typeof challenge.score === 'number') challengeList.push({ id, score: challenge.score });
    }
    const challengePoints = challengeList.reduce((total, challenge) => total + challenge.score, 0);

    return {
      total: lessonPoints + quizPoints + challengePoints,
      parts: {
        lessons: { count: lessonList.length, points: lessonPoints },
        quizzes: { count: quizList.length, points: quizPoints },
        challenges: { count: challengeList.length, points: challengePoints }
      }
    };
  }

  // ---------- ظاهر ----------
  function injectStyles() {
    if (document.getElementById('ayn-score-style')) return;
    const style = document.createElement('style');
    style.id = 'ayn-score-style';
    style.textContent = `
      .score-dock {
        position: fixed;
        top: calc(14px + env(safe-area-inset-top));
        inset-inline-end: 16px;
        z-index: 45;
        font-family: Vazirmatn, system-ui, sans-serif;
        color: #0f1e3f;
      }
      .score-pill {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 7px 12px 7px 12px;
        border: 1px solid #2b4a78;
        border-radius: 999px;
        background: linear-gradient(150deg, #17325c 0%, #0f1e3f 100%);
        box-shadow: 0 11px 24px -12px rgb(15 30 63 / 70%), 0 0 0 3px rgb(89 191 223 / 16%);
        font: inherit;
        cursor: pointer;
        transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
      }
      .score-dock { transition: opacity .2s ease, transform .2s ease; }
      body.score-muted .score-dock { opacity: 0; transform: translateY(-6px); pointer-events: none; }
      .score-pill:hover { border-color: #59bfdf; box-shadow: 0 14px 30px -12px rgb(15 30 63 / 70%), 0 0 0 4px rgb(89 191 223 / 26%); }
      .score-pill:active { transform: scale(.97); }
      .score-pill[aria-expanded="true"] { border-color: #59bfdf; background: linear-gradient(150deg, #1d5a86 0%, #17325c 100%); }
      .score-gem { width: 20px; height: 22px; flex: 0 0 auto; filter: drop-shadow(0 3px 6px rgb(44 140 200 / 35%)); }
      .score-copy { display: grid; line-height: 1.1; text-align: start; }
      .score-copy b {
        font-size: 1.02rem;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        color: #ffffff;
        transition: color .25s ease;
      }
      .score-copy small { color: #bfe3f4; font-size: .58rem; font-weight: 700; letter-spacing: .02em; }
      .score-dock.is-bumped .score-pill { animation: score-bump .55s cubic-bezier(.3, 1.5, .5, 1); }
      .score-dock.is-bumped .score-copy b { color: #8fe0f8; }
      @keyframes score-bump {
        0% { transform: scale(1); }
        35% { transform: scale(1.14) rotate(-2deg); }
        100% { transform: scale(1); }
      }
      .score-panel {
        position: absolute;
        top: calc(100% + 9px);
        inset-inline-end: 0;
        width: min(86vw, 250px);
        padding: 13px 14px 12px;
        border: 1px solid #e1edf2;
        border-radius: 16px;
        background: #fff;
        box-shadow: 0 22px 50px -20px rgb(15 30 63 / 38%);
        animation: score-panel-in .2s ease both;
      }
      .score-panel[hidden] { display: none; }
      @keyframes score-panel-in { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: none; } }
      .score-panel-title { margin: 0 0 8px; color: #6b8398; font-size: .68rem; font-weight: 700; }
      .score-rows { display: grid; gap: 5px; }
      .score-row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 7px 9px;
        border-radius: 10px;
        background: #f5fbff;
        font-size: .76rem;
        font-weight: 600;
      }
      .score-row em { flex: 1; color: #55708a; font-style: normal; }
      .score-row b { color: #0b4b6b; font-variant-numeric: tabular-nums; }
      .score-row small { color: #8ba0b1; font-size: .64rem; }
      .score-total-row { background: #0f1e3f; color: #fff; margin-top: 3px; }
      .score-total-row em { color: #cfe6f2; }
      .score-total-row b { color: #bfe9f7; }
      .score-hint { margin: 9px 0 0; color: #8ba0b1; font-size: .66rem; line-height: 1.7; }

      .score-toast {
        position: fixed;
        top: calc(64px + env(safe-area-inset-top));
        inset-inline: 0;
        width: min(92vw, 340px);
        margin-inline: auto;
        z-index: 70;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 14px;
        border: 1px solid #a9ddef;
        border-radius: 14px;
        background: linear-gradient(180deg, #f4fdff 0%, #e2f5fc 100%);
        box-shadow: 0 20px 44px -24px rgb(20 90 120 / 45%);
        color: #14586f;
        transform: translateY(-130%);
        opacity: 0;
        transition: transform .32s cubic-bezier(.3, 1.2, .5, 1), opacity .28s ease;
        pointer-events: none;
      }
      .score-toast.is-shown { transform: translateY(0); opacity: 1; }
      .score-toast-gem { font-size: 1.2rem; }
      .score-toast p { margin: 0; font-size: .82rem; font-weight: 700; line-height: 1.6; }
      .score-toast b { font-variant-numeric: tabular-nums; color: #1f8fb8; }
      .score-toast span { display: block; color: #4a7f96; font-size: .72rem; font-weight: 600; }

      @media (max-width: 760px) {
        .score-dock { top: calc(9px + env(safe-area-inset-top)); inset-inline-end: 9px; }
        .score-pill { padding: 6px 10px; gap: 6px; }
        .score-gem { width: 17px; height: 19px; }
        .score-copy b { font-size: .92rem; }
        .score-toast { top: calc(52px + env(safe-area-inset-top)); }
      }
      @media (prefers-reduced-motion: reduce) {
        .score-pill, .score-toast { transition: none; }
        .score-dock.is-bumped .score-pill { animation: none; }
        .score-panel { animation: none; }
      }
    `;
    document.head.append(style);
  }

  const GEM_SVG = `<svg class="score-gem" viewBox="0 0 20 22" aria-hidden="true">
      <defs><linearGradient id="aynGem" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#d7f4ff"/><stop offset=".45" stop-color="#66cdec"/>
        <stop offset="1" stop-color="#2b86ad"/>
      </linearGradient></defs>
      <path d="M10 1 18 8.5 10 21 2 8.5Z" fill="url(#aynGem)" stroke="#2b86ad" stroke-width=".7" stroke-linejoin="round"/>
      <path d="M10 1 10 21M2 8.5 18 8.5M10 1 5.6 8.5 10 21M10 1 14.4 8.5 10 21" fill="none" stroke="#f2fdff" stroke-width=".7" opacity=".75"/>
    </svg>`;

  let dock = null;
  let valueEl = null;
  let pillEl = null;
  let panelEl = null;
  let rowsEl = null;
  let toastEl = null;
  let toastPointsEl = null;

  function build() {
    injectStyles();

    dock = document.createElement('div');
    dock.className = 'score-dock';
    dock.innerHTML = `
      <button class="score-pill" type="button" aria-expanded="false" aria-controls="ayn-score-panel" aria-label="امتیازهای من">
        ${GEM_SVG}
        <span class="score-copy"><b id="ayn-score-value">۰</b><small>امتیاز</small></span>
      </button>
      <div class="score-panel" id="ayn-score-panel" hidden>
        <p class="score-panel-title">امتیازهای گرفته‌شده</p>
        <div class="score-rows" id="ayn-score-rows"></div>
        <p class="score-hint">با دیدن هر درس ۱۰ امتیاز می‌گیری؛ آزمون و چالش هم امتیاز خودشان را دارند.</p>
      </div>
    `;
    document.body.append(dock);

    valueEl = dock.querySelector('#ayn-score-value');
    pillEl = dock.querySelector('.score-pill');
    panelEl = dock.querySelector('#ayn-score-panel');
    rowsEl = dock.querySelector('#ayn-score-rows');

    toastEl = document.createElement('div');
    toastEl.className = 'score-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    toastEl.innerHTML = `<span class="score-toast-gem nv-ic" data-ico="gem" aria-hidden="true"></span><p><b id="ayn-score-toast-points">+۱۰</b> به امتیازت اضافه شد<span>پر قدرت ادامه بده!</span></p>`;
    document.body.append(toastEl);
    toastPointsEl = toastEl.querySelector('#ayn-score-toast-points');

    pillEl.addEventListener('click', () => {
      const open = panelEl.hidden;
      panelEl.hidden = !open;
      pillEl.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('click', (event) => {
      if (panelEl.hidden) return;
      if (dock.contains(event.target)) return;
      panelEl.hidden = true;
      pillEl.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panelEl.hidden) {
        panelEl.hidden = true;
        pillEl.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function fa(value) {
    return Number(value).toLocaleString('fa-IR');
  }

  function paint(data) {
    if (valueEl) valueEl.textContent = fa(data.total);
    if (!rowsEl) return;
    const { parts } = data;
    rowsEl.innerHTML = `
      <div class="score-row"><em><b class="nv-ic" data-ico="book" aria-hidden="true"></b>درس‌های دیده‌شده</em><b>${fa(parts.lessons.points)}</b><small>${fa(parts.lessons.count)} درس</small></div>
      <div class="score-row"><em><b class="nv-ic" data-ico="checklist" aria-hidden="true"></b>آزمون‌ها</em><b>${fa(parts.quizzes.points)}</b><small>${fa(parts.quizzes.count)} آزمون</small></div>
      <div class="score-row"><em><b class="nv-ic" data-ico="star" aria-hidden="true"></b>چالش‌ها</em><b>${fa(parts.challenges.points)}</b><small>${fa(parts.challenges.count)} چالش</small></div>
      <div class="score-row score-total-row"><em>مجموع امتیازها</em><b>${fa(data.total)}</b></div>
    `;
  }

  let toastTimer = 0;
  function celebrate(gained) {
    if (!toastEl) return;
    toastPointsEl.textContent = `+${fa(gained)}`;
    toastEl.classList.add('is-shown');
    dock.classList.remove('is-bumped');
    void dock.offsetWidth;
    dock.classList.add('is-bumped');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-shown');
      dock.classList.remove('is-bumped');
    }, 3600);
  }

  let lastTotal = null;

  function refresh() {
    const data = compute();
    paint(data);
    if (lastTotal !== null && data.total > lastTotal) celebrate(data.total - lastTotal);
    lastTotal = data.total;
    return data;
  }

  function boot() {
    build();
    refresh();
    // تغییر امتیاز در تب‌های دیگر هم دیده شود.
    window.addEventListener('storage', refresh);
    // صفحه‌های آزمون و چالش بدون جابه‌جایی صفحه ذخیره می‌کنند؛ با فاصلهٔ کوتاه بررسی می‌کنیم.
    setInterval(refresh, 1200);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refresh();
    });
  }

  window.aynScore = { total: () => compute().total, parts: () => compute(), refresh };

  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot);
})();
