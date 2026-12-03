const chapters = [
  { id: 1, lessons: 3, title: 'فصل ۱: آشنایی با دنیای هوش مصنوعی' },
  { id: 2, lessons: 3, title: 'فصل ۲: جیمیل و ورود' },
  { id: 3, lessons: 4, title: 'فصل ۳: هنر Prompt نویسی' },
  { id: 4, lessons: 4, title: 'فصل ۴: معرفی ابزارهای AI' }
];

function storedObject(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}');
  } catch {
    return {};
  }
}

function browserProgress() {
  const quizzes = {};
  const challenges = {};
  chapters.forEach((chapter) => { quizzes[chapter.id] = storedObject(`aynovaQuiz${chapter.id}`); });
  [1, 2, 3].forEach((id) => { challenges[id] = storedObject(`aynovaChallenge${id}`); });
  return {
    name: localStorage.getItem('aynovaFirstName') || 'تو',
    lessons: storedObject('aynovaLessons'),
    quizzes,
    challenges
  };
}

function renderProgress(data) {
  const name = data.profile?.firstName || data.name || 'تو';
  const lessons = data.lessons || {};
  const quizzes = data.quizzes || {};
  const challenges = data.challenges || {};
  const completedLessons = Object.values(lessons).filter(Boolean).length;
  const totalLessons = chapters.reduce((total, chapter) => total + chapter.lessons, 0);
  const quizScore = Object.values(quizzes).reduce((total, quiz) => total + (quiz.score || 0), 0);
  const challengeScore = Object.values(challenges).reduce((total, challenge) => total + (challenge.score || 0), 0);
  const totalScore = window.aynScore?.total?.() ?? (completedLessons * 10 + quizScore + challengeScore);
  const percentage = Math.round((completedLessons / totalLessons) * 100);

  document.querySelector('#student-name').textContent = name;
  document.querySelector('#score-name').textContent = name;
  document.querySelector('#overall-progress').textContent = `${percentage.toLocaleString('fa-IR')}٪`;
  document.querySelector('#overall-fill').style.width = `${percentage}%`;
  document.querySelector('#completed-lessons').textContent = completedLessons.toLocaleString('fa-IR');
  document.querySelector('#lesson-total').textContent = `از ${totalLessons.toLocaleString('fa-IR')} درس`;
  document.querySelector('#total-score').textContent = totalScore.toLocaleString('fa-IR');

  const chapterProgress = chapters.map((chapter) => {
    const completed = [...Array(chapter.lessons)].filter((_, index) => lessons[`${chapter.id}-${index + 1}`]).length;
    return { ...chapter, completed, percentage: Math.round((completed / chapter.lessons) * 100) };
  });
  const strongest = [...chapterProgress].sort((first, second) => second.percentage - first.percentage)[0];
  const practice = [...chapterProgress].sort((first, second) => first.percentage - second.percentage)[0];
  document.querySelector('#strength-text').textContent = strongest.percentage
    ? `در ${strongest.title} ${strongest.percentage.toLocaleString('fa-IR')}٪ مسیر را پیش رفته‌ای. همین روند را ادامه بده.`
    : 'با انجام اولین درس، نقاط قوت تو اینجا نمایش داده می‌شود.';
  document.querySelector('#practice-text').textContent = practice.percentage < 100
    ? `برای کامل‌کردن ${practice.title} بیشتر تمرین کن؛ ${practice.completed.toLocaleString('fa-IR')} درس از ${practice.lessons.toLocaleString('fa-IR')} درس را انجام داده‌ای.`
    : 'همهٔ فصل‌ها کامل شده‌اند؛ آمادهٔ چالش‌های تازه هستی.';

  const progressList = document.querySelector('#chapter-progress');
  progressList.innerHTML = '';
  chapterProgress.forEach((chapter) => {
    const row = document.createElement('div');
    row.className = 'chapter-progress-row';
    row.innerHTML = `<strong>${chapter.title}</strong><span>${chapter.completed.toLocaleString('fa-IR')} از ${chapter.lessons.toLocaleString('fa-IR')} درس</span><div class="progress-track"><i style="width: ${chapter.percentage}%"></i></div>`;
    progressList.append(row);
  });
}

renderProgress(browserProgress());

const learnerId = localStorage.getItem('aynovaLearnerId');
if (learnerId) {
  fetch(aynApi(`/api/learners/${learnerId}/progress`))
    .then((response) => response.ok ? response.json() : Promise.reject())
    .then((data) => renderProgress(data.learner))
    .catch(() => undefined);
}
