const chapterLessons = [3, 3, 4, 4];
const TOTAL_LESSONS = chapterLessons.reduce((sum, count) => sum + count, 0);
const TOTAL_CHALLENGES = 3;
const TOTAL_QUIZZES = 4;
const COURSE_NAME = 'دورهٔ جامع هوش مصنوعی و ابزارهای AI';

function parseStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}');
  } catch {
    return {};
  }
}

function fa(value) {
  return Number(value).toLocaleString('fa-IR');
}

function persianDate() {
  try {
    const text = new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date());
    return text.replace(/[٠-٩]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'['٠١٢٣٤٥٦٧٨٩'.indexOf(digit)]);
  } catch {
    return '۱۴۰۵';
  }
}

function certificateSerial(name) {
  const seed = [...name].reduce((total, char) => total + char.codePointAt(0), 0) + 137;
  return `AN-${persianDate().match(/[۰-۹]{4}/)?.[0] || '۱۴۰۵'}-${String(seed % 9000 + 1000).replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[digit])}`;
}

function readProgress() {
  const lessons = parseStored('aynovaLessons');
  const firstName = (localStorage.getItem('aynovaFirstName') || '').trim();
  const lastName = (localStorage.getItem('aynovaLastName') || '').trim();
  const fullName = [firstName, lastName].filter(Boolean).join(' ') || firstName;

  const completedLessons = chapterLessons.reduce((total, count, index) => {
    const chapter = index + 1;
    return total + [...Array(count)].filter((_, lessonIndex) => lessons[`${chapter}-${lessonIndex + 1}`]).length;
  }, 0);

  const challenges = [1, 2, 3].filter((id) => {
    const value = parseStored(`aynovaChallenge${id}`);
    return value && (value.answer !== undefined || value.score !== undefined);
  }).length;

  const quizzes = [1, 2, 3, 4].filter((id) => {
    const value = parseStored(`aynovaQuiz${id}`);
    return value && value.correct !== undefined;
  }).length;

  return { fullName, completedLessons, challenges, quizzes };
}

function renderCertificate(data) {
  const name = data.fullName || 'هنرجوی آی‌نوا';
  const lessons = Math.min(data.completedLessons, TOTAL_LESSONS);
  const challenges = Math.min(data.challenges, TOTAL_CHALLENGES);
  const quizzes = Math.min(data.quizzes, TOTAL_QUIZZES);
  const done = lessons + challenges + quizzes;
  const total = TOTAL_LESSONS + TOTAL_CHALLENGES + TOTAL_QUIZZES;
  const percentage = Math.round((done / total) * 100);
  const unlocked = lessons === TOTAL_LESSONS && challenges === TOTAL_CHALLENGES && quizzes === TOTAL_QUIZZES;

  document.querySelector('#student-name').textContent = name;
  document.querySelector('#certificate-name').textContent = name;
  document.querySelector('#certificate-serial').textContent = certificateSerial(name);
  document.querySelector('#certificate-date').textContent = persianDate();

  const rows = [
    ['#lock-lessons', lessons, TOTAL_LESSONS],
    ['#lock-challenges', challenges, TOTAL_CHALLENGES],
    ['#lock-quizzes', quizzes, TOTAL_QUIZZES]
  ];
  rows.forEach(([selector, value, goal]) => {
    const row = document.querySelector(selector);
    if (!row) return;
    row.querySelector('b').textContent = `${fa(value)} از ${fa(goal)}`;
    row.classList.toggle('done', value === goal);
  });

  document.querySelector('#lock-fill').style.width = `${percentage}%`;
  document.querySelector('#lock-percent').textContent = `${fa(percentage)}٪`;

  document.body.classList.toggle('certificate-unlocked', unlocked);
  document.querySelector('#certificate-lock').hidden = unlocked;

  document.querySelector('#nava-bubble').textContent = unlocked
    ? 'آفرین! مدرکت را گرفتی؛ به تو افتخار می‌کنم. قدم بعدی، ساختن یک پروژهٔ واقعی است!'
    : 'تو حتماً می‌تونی به دستش بیاری، پر قدرت ادامه بده!';

  document.title = unlocked ? `مدرک ${name} | AyNova AI` : 'مدرک پایان دوره | AyNova AI';
}

renderCertificate(readProgress());

const learnerId = localStorage.getItem('aynovaLearnerId');
if (learnerId) {
  fetch(aynApi(`/api/learners/${learnerId}/progress`))
    .then((response) => (response.ok ? response.json() : Promise.reject()))
    .then((data) => {
      const profile = data.learner?.profile || {};
      const lessons = data.learner?.lessons || {};
      const completedLessons = chapterLessons.reduce((total, count, index) => {
        const chapter = index + 1;
        return total + [...Array(count)].filter((_, lessonIndex) => lessons[`${chapter}-${lessonIndex + 1}`]).length;
      }, 0);
      const quizzes = Object.values(data.learner?.quizzes || {}).filter((quiz) => quiz && quiz.correct !== undefined).length;
      const challenges = Object.values(data.learner?.challenges || {}).filter((challenge) => challenge && (challenge.answer !== undefined || challenge.score !== undefined)).length;
      renderCertificate({
        fullName: [profile.firstName, profile.lastName].filter(Boolean).join(' '),
        completedLessons,
        quizzes,
        challenges
      });
    })
    .catch(() => undefined);
}
