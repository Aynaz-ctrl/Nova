if (!sessionStorage.getItem('aynovaSessionStarted')) {
  for (let index = localStorage.length - 1; index >= 0; index -= 1) {
    const key = localStorage.key(index);
    if (key?.startsWith('aynova')) localStorage.removeItem(key);
  }

  window.location.replace('index.html?v=5');
}

function localObject(key, fallback = {}) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

function localProfile() {
  return {
    firstName: localStorage.getItem('aynovaFirstName') || '',
    lastName: localStorage.getItem('aynovaLastName') || '',
    age: localStorage.getItem('aynovaAge') || '',
    parentPhone: localStorage.getItem('aynovaParentPhone') || '',
    gender: localStorage.getItem('aynovaGender') || ''
  };
}

function localProgress() {
  const quizzes = {};
  const challenges = {};
  for (let index = 1; index <= 4; index += 1) quizzes[index] = localObject(`aynovaQuiz${index}`);
  for (let index = 1; index <= 3; index += 1) challenges[index] = localObject(`aynovaChallenge${index}`);
  return { lessons: localObject('aynovaLessons'), quizzes, challenges };
}

function applyServerLearner(learner) {
  const profile = learner.profile || {};
  if (profile.firstName) localStorage.setItem('aynovaFirstName', profile.firstName);
  if (profile.lastName) localStorage.setItem('aynovaLastName', profile.lastName);
  if (profile.age) localStorage.setItem('aynovaAge', profile.age);
  if (profile.parentPhone) localStorage.setItem('aynovaParentPhone', profile.parentPhone);
  if (profile.gender) localStorage.setItem('aynovaGender', profile.gender);
  if (learner.character?.gender) localStorage.setItem('aynovaCharacter', learner.character.gender);
  // دسترسی فصل‌های ۲ تا ۴ را مدیر از پنل باز می‌کند و از سرور برمی‌گردد؛ پس با پاک‌شدن حافظهٔ مرورگر هم از دست نمی‌رود.
  if (learner.fullAccess === true) localStorage.setItem('aynovaFullAccess', 'true');
  else localStorage.removeItem('aynovaFullAccess');
  localStorage.setItem('aynovaLessons', JSON.stringify(learner.lessons || {}));
  Object.entries(learner.quizzes || {}).forEach(([id, result]) => localStorage.setItem(`aynovaQuiz${id}`, JSON.stringify(result)));
  Object.entries(learner.challenges || {}).forEach(([id, result]) => localStorage.setItem(`aynovaChallenge${id}`, JSON.stringify(result)));
}

// ذخیره در سرور «تلاش می‌کند» ولی هیچ‌وقت درس‌خواندن را متوقف نمی‌کند:
// اگر اینترنت نبود، پیشرفت در همین مرورگر ذخیره شده و بعداً دوباره فرستاده می‌شود.
async function saveLearnerData() {
  try {
    const profile = localProfile();
    const character = localObject('aynovaCharacterSelection', null) || { gender: localStorage.getItem('aynovaCharacter') || '' };
    const response = await fetch(aynApi('/api/learners'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ learnerId: localStorage.getItem('aynovaLearnerId'), name: profile.firstName, profile, character })
    });
    if (!response.ok) return;
    const data = await response.json();
    if (!data?.learner?.id) return;
    localStorage.setItem('aynovaLearnerId', data.learner.id);
    const progress = localProgress();
    await fetch(aynApi(`/api/learners/${data.learner.id}/progress`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...progress,
        profile,
        character
      })
    });
  } catch {
    return;
  }
}

async function startLearnerSync() {
  try {
    const learnerId = localStorage.getItem('aynovaLearnerId');
    if (learnerId) {
      const response = await fetch(aynApi(`/api/learners/${learnerId}/progress`));
      if (response.ok) {
        const data = await response.json();
        applyServerLearner(data.learner);
        // صفحه‌های باز (مثل دوره‌ها) با همین رویداد از بازشدن دسترسی باخبر می‌شوند.
        try {
          window.dispatchEvent(new CustomEvent('aynova:access-changed', { detail: { fullAccess: data.learner?.fullAccess === true } }));
        } catch {}
        return;
      }
    }

    const profile = localProfile();
    const response = await fetch(aynApi('/api/learners'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: profile.firstName, profile })
    });
    if (!response.ok) return;
    const data = await response.json();
    localStorage.setItem('aynovaLearnerId', data.learner.id);
    window.aynAuth?.updateFromProfile?.({ learnerId: data.learner.id });
    await saveLearnerData();
  } catch {
    return;
  }
}

window.aynovaSync = { save: saveLearnerData, start: startLearnerSync };
if (sessionStorage.getItem('aynovaSessionStarted')) startLearnerSync();
