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
  if (!localStorage.getItem('aynovaFirstName') && profile.firstName) localStorage.setItem('aynovaFirstName', profile.firstName);
  if (!localStorage.getItem('aynovaLastName') && profile.lastName) localStorage.setItem('aynovaLastName', profile.lastName);
  if (!localStorage.getItem('aynovaAge') && profile.age) localStorage.setItem('aynovaAge', profile.age);
  if (!localStorage.getItem('aynovaParentPhone') && profile.parentPhone) localStorage.setItem('aynovaParentPhone', profile.parentPhone);
  if (!localStorage.getItem('aynovaGender') && profile.gender) localStorage.setItem('aynovaGender', profile.gender);
  if (!localStorage.getItem('aynovaLessons') && learner.lessons) localStorage.setItem('aynovaLessons', JSON.stringify(learner.lessons));
}

async function saveLearnerData() {
  const profile = localProfile();
  const character = localObject('aynovaCharacterSelection', null) || { gender: localStorage.getItem('aynovaCharacter') || '' };
  const response = await fetch('/api/learners', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ learnerId: localStorage.getItem('aynovaLearnerId'), name: profile.firstName, profile, character })
  });
  if (!response.ok) return;
  const data = await response.json();
  localStorage.setItem('aynovaLearnerId', data.learner.id);
  const progress = localProgress();
  await fetch(`/api/learners/${data.learner.id}/progress`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...progress, profile, character })
  });
}

async function startLearnerSync() {
  try {
    const profile = localProfile();
    const response = await fetch('/api/learners', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ learnerId: localStorage.getItem('aynovaLearnerId'), name: profile.firstName, profile })
    });
    if (!response.ok) return;
    const data = await response.json();
    localStorage.setItem('aynovaLearnerId', data.learner.id);
    applyServerLearner(data.learner);
    await saveLearnerData();
  } catch {
    return;
  }
}

window.aynovaSync = { save: saveLearnerData, start: startLearnerSync };
if (sessionStorage.getItem('aynovaSessionStarted')) startLearnerSync();
