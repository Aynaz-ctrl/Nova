const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'aynova-payments-'));
process.env.DATA_DIR = temporaryDirectory;
const database = require('./database.js');

test.after(() => {
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
});

const { randomUUID } = require('node:crypto');
const sampleShot = '/uploads/payments/1234abcd-5678-90ef-abcd-1234567890ab.jpg';

function makeLearner(firstName, lastName) {
  return database.upsertLearner(
    randomUUID(),
    firstName,
    { firstName, lastName, parentPhone: '09121234567' }
  );
}

test('درخواست پرداخت کارت‌به‌کارت با اعتبارسنجی ثبت می‌شود', () => {
  const learner = makeLearner('سارا', 'احمدی');
  const created = database.createPaymentRequest({
    firstName: 'سارا',
    lastName: 'احمدی',
    phone: '۰۹۱۲۱۲۳۴۵۶۷',
    learnerId: learner.id,
    screenshotUrl: sampleShot
  });
  assert.equal(created.status, 201);
  assert.equal(created.item.status, 'pending');
  assert.equal(created.item.phone, '09121234567');
  assert.equal(created.item.learnerId, learner.id);
  assert.equal(created.item.screenshotUrl, sampleShot);

  assert.equal(database.createPaymentRequest({ firstName: '', lastName: 'احمدی', screenshotUrl: sampleShot }).status, 400);
  assert.equal(database.createPaymentRequest({ firstName: 'سارا', lastName: 'احمدی', screenshotUrl: '/uploads/other/a.jpg' }).status, 400);
  assert.equal(database.createPaymentRequest({ firstName: 'سارا', lastName: 'احمدی', phone: '12345', screenshotUrl: sampleShot }).status, 400);

  const listed = database.listPaymentRequests();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, created.item.id);
});

test('تأیید پرداخت فصل‌های ۲ تا ۴ را برای دانش‌آموز باز می‌کند', () => {
  const learner = makeLearner('علی', 'رضایی');
  assert.equal(Boolean(learner.fullAccess), false);

  const created = database.createPaymentRequest({
    firstName: 'علی',
    lastName: 'رضایی',
    screenshotUrl: sampleShot
  });
  // تا وقتی دانش‌آموز انتخاب نشده، تأیید انجام نمی‌شود.
  assert.equal(database.updatePaymentRequest(created.item.id, { status: 'approved' }).status, 400);

  const approved = database.updatePaymentRequest(created.item.id, { status: 'approved', learnerId: learner.id });
  assert.equal(approved.status, 200);
  assert.equal(approved.item.status, 'approved');
  assert.equal(approved.item.grantedLearnerId, learner.id);
  assert.equal(approved.item.grantedName, 'علی رضایی');
  assert.equal(Boolean(database.getLearner(learner.id).fullAccess), true);

  const rejected = database.updatePaymentRequest(created.item.id, { status: 'rejected' });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.item.status, 'rejected');
  assert.equal(database.updatePaymentRequest(created.item.id, { status: 'unknown' }).status, 400);
  assert.equal(database.updatePaymentRequest('missing-id', { status: 'rejected' }).status, 404);
});

test('مدیر می‌تواند دسترسی را باز و بسته کند یا درخواست را حذف کند', () => {
  const learner = makeLearner('مریم', 'کریمی');
  assert.equal(database.setLearnerAccess(learner.id, true).fullAccess, true);
  assert.equal(Boolean(database.getLearner(learner.id).fullAccess), true);
  assert.equal(database.setLearnerAccess(learner.id, false).fullAccess, false);
  assert.equal(Boolean(database.getLearner(learner.id).fullAccess), false);
  assert.equal(database.setLearnerAccess('missing-learner', true), null);

  const created = database.createPaymentRequest({ firstName: 'مریم', lastName: 'کریمی', screenshotUrl: sampleShot });
  const removed = database.deletePaymentRequest(created.item.id);
  assert.equal(removed.screenshotUrl, sampleShot);
  assert.equal(database.deletePaymentRequest(created.item.id), null);
  assert.equal(database.listPaymentRequests().some((item) => item.id === created.item.id), false);
});

test('ذخیرهٔ پیشرفت از سمت دانش‌آموز دسترسی باز نمی‌کند', () => {
  const learner = makeLearner('نیما', 'موسوی');
  database.saveProgress(learner.id, { fullAccess: true, lessons: { '1-1': true } });
  const updated = database.getLearner(learner.id);
  assert.equal(Boolean(updated.fullAccess), false);
  assert.equal(updated.lessons['1-1'], true);
});

test('ارسال دوبارهٔ اسکرین‌شات، درخواست قبلی را جایگزین و نسخهٔ جدید را ثبت می‌کند', () => {
  const learner = makeLearner('رضا', 'نوری');
  const first = database.createPaymentRequest({ firstName: 'رضا', lastName: 'نوری', learnerId: learner.id, screenshotUrl: sampleShot });
  assert.equal(first.item.status, 'pending');
  assert.equal(first.item.resubmitted, false);
  assert.equal(database.latestPaymentForLearner(learner.id).id, first.item.id);

  const secondShot = '/uploads/payments/aaaa1111-bbbb-2222-cccc-333344445555.png';
  const second = database.createPaymentRequest({ firstName: 'رضا', lastName: 'نوری', learnerId: learner.id, screenshotUrl: secondShot });
  assert.equal(second.item.status, 'pending');
  assert.equal(second.item.resubmitted, true);
  assert.equal(second.item.screenshotUrl, secondShot);

  const mine = database.listPaymentRequests().filter((item) => item.firstName === 'رضا' && item.lastName === 'نوری');
  assert.equal(mine.length, 2);
  assert.equal(mine.find((item) => item.id === first.item.id).status, 'replaced');
  assert.equal(database.latestPaymentForLearner(learner.id).id, second.item.id);
  assert.equal(database.latestPaymentForLearner(learner.id).screenshotUrl, secondShot);

  database.updatePaymentRequest(second.item.id, { status: 'rejected' });
  assert.equal(database.latestPaymentForLearner(learner.id).status, 'rejected');
  assert.equal(database.latestPaymentForLearner('missing-learner-id'), null);

  const approved = database.createPaymentRequest({ firstName: 'رضا', lastName: 'نوری', learnerId: learner.id, screenshotUrl: sampleShot });
  const ok = database.updatePaymentRequest(approved.item.id, { status: 'approved', learnerId: learner.id });
  assert.equal(ok.status, 200);
  assert.equal(database.latestPaymentForLearner(learner.id).status, 'approved');
});
