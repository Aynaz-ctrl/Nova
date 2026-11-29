const leaderboard = document.querySelector('#leaderboard');
const weeklyStatus = document.querySelector('#weekly-status');

function avatarPosition(index) {
  const column = index % 4;
  const row = Math.floor(index / 4) % 2;
  return `${(column / 3) * 100}% ${row * 100}%`;
}

function displayName(learner) {
  return `${learner.firstName || 'دانش‌آموز'}${learner.lastName ? ` ${learner.lastName.charAt(0)}.` : ''}`;
}

function renderLeaders(leaders) {
  leaderboard.innerHTML = '';
  if (!leaders.length) {
    weeklyStatus.textContent = 'با ثبت پیشرفت، امتیازها وارد جدول این هفته می‌شوند.';
    return;
  }

  weeklyStatus.textContent = 'رتبه‌ها بر اساس فعالیت و امتیاز ثبت‌شده از ابتدای این هفته محاسبه می‌شوند.';
  leaders.forEach((learner, index) => {
    const card = document.createElement('article');
    const gender = learner.gender === 'boy' ? 'boy' : 'girl';
    card.className = `leader-card${index < 3 ? ' top-three' : ''}`;
    card.innerHTML = `<span class="rank">${(index + 1).toLocaleString('fa-IR')}</span><span class="avatar ${gender}" style="background-position:${avatarPosition(index)}" aria-hidden="true"></span><h2 class="leader-name">${displayName(learner)}</h2><p class="points">${learner.points.toLocaleString('fa-IR')} امتیاز این هفته</p><div class="stats"><span><b>${learner.lessons.toLocaleString('fa-IR')}</b><em>درس تکمیل‌شده</em></span><span><b>${learner.challenges.toLocaleString('fa-IR')}</b><em>چالش انجام‌شده</em></span><span><b>${learner.quizzes.toLocaleString('fa-IR')}</b><em>آزمون انجام‌شده</em></span></div>`;
    leaderboard.append(card);
  });
}

fetch(aynApi('/api/leaderboard'))
  .then((response) => response.ok ? response.json() : Promise.reject())
  .then((data) => renderLeaders(data.leaders || []))
  .catch(() => {
    weeklyStatus.textContent = 'دریافت رتبه‌بندی این هفته انجام نشد. کمی بعد دوباره تلاش کن.';
  });
