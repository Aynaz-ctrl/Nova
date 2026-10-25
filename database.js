const fs = require('node:fs');
const path = require('node:path');

const dataDirectory = process.env.DATA_DIR || path.join(__dirname, 'data');
const filePath = path.join(dataDirectory, 'database.json');

function read() {
  if (!fs.existsSync(filePath)) {
    write({ learners: {} });
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function write(database) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(database, null, 2)}\n`);
  fs.renameSync(temporaryPath, filePath);
}

function getLearner(id) {
  const database = read();
  return database.learners[id] || null;
}

function upsertLearner(id, name, profile = {}, character = null) {
  const database = read();
  const learner = database.learners[id] || { id, name: 'دوست من', profile: {}, character: null, lessons: {}, quizzes: {}, challenges: {}, messages: [], createdAt: new Date().toISOString() };
  learner.name = name || learner.name;
  learner.profile = { ...learner.profile, ...profile };
  if (character) learner.character = character;
  learner.updatedAt = new Date().toISOString();
  database.learners[id] = learner;
  write(database);
  return learner;
}

function saveProgress(id, progress) {
  const database = read();
  const learner = database.learners[id];
  if (!learner) return null;
  learner.lessons = progress.lessons || learner.lessons;
  learner.quizzes = progress.quizzes || learner.quizzes;
  learner.challenges = progress.challenges || learner.challenges;
  learner.profile = { ...learner.profile, ...(progress.profile || {}) };
  if (progress.character) learner.character = progress.character;
  learner.updatedAt = new Date().toISOString();
  write(database);
  return learner;
}

function addMessage(id, role, text) {
  const database = read();
  const learner = database.learners[id];
  if (!learner) return null;
  learner.messages.push({ role, text, createdAt: new Date().toISOString() });
  learner.messages = learner.messages.slice(-100);
  learner.updatedAt = new Date().toISOString();
  write(database);
}

function addQuestion(question) {
  const database = read();
  database.questions = database.questions || [];
  database.questions.push({ ...question, createdAt: new Date().toISOString() });
  database.questions = database.questions.slice(-1000);
  write(database);
}

module.exports = { addMessage, addQuestion, getLearner, saveProgress, upsertLearner };
