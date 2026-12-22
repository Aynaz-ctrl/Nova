const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'aynova-classes-'));
process.env.DATA_DIR = temporaryDirectory;
const database = require('./database.js');

test.after(() => {
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
});

test('کلاس آنلاین ثبت، ویرایش، فهرست و حذف می‌شود', () => {
  const created = database.saveOnlineClass({
    title: 'کارگاه هوش مصنوعی',
    description: 'یک کلاس آزمایشی',
    startsAt: '2026-12-22T15:00:00.000Z',
    status: 'live',
    skyroomUrl: 'https://www.skyroom.online/ch/aynova/class-1',
    recordingUrl: ''
  });
  assert.equal(created.status, 201);
  assert.deepEqual(database.listOnlineClasses().map((item) => item.title), ['کارگاه هوش مصنوعی']);

  const updated = database.saveOnlineClass({
    title: 'کارگاه هوش مصنوعی',
    description: 'ضبط‌شده',
    startsAt: '2026-12-22T15:00:00.000Z',
    status: 'ended',
    skyroomUrl: '',
    recordingUrl: 'uploads/class-recording.mp4'
  }, created.item.id);
  assert.equal(updated.status, 200);
  assert.equal(updated.item.recordingUrl, '/uploads/class-recording.mp4');
  assert.equal(updated.item.status, 'ended');

  assert.equal(database.deleteOnlineClass(created.item.id), true);
  assert.equal(database.deleteOnlineClass(created.item.id), false);
  assert.deepEqual(database.listOnlineClasses(), []);
});

test('ورودی نامعتبر کلاس ثبت نمی‌شود', () => {
  assert.equal(database.saveOnlineClass({ title: '', startsAt: '2026-12-22T15:00:00.000Z' }).status, 400);
  assert.equal(database.saveOnlineClass({ title: 'کلاس', startsAt: 'not-a-date' }).status, 400);
  assert.equal(database.saveOnlineClass({ title: 'کلاس', startsAt: '2026-12-22T15:00:00.000Z', skyroomUrl: 'javascript:alert(1)' }).status, 400);
  assert.equal(database.saveOnlineClass({ title: 'کلاس', startsAt: '2026-12-22T15:00:00.000Z', recordingUrl: '//evil.example/video.mp4' }).status, 400);
  assert.equal(database.saveOnlineClass({ title: 'کلاس', startsAt: '2026-12-22T15:00:00.000Z' }, 'missing-id').status, 404);
});

test('ترتیب فهرست کلاس‌ها زنده، به‌زودی و برگزارشده است', () => {
  const future = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const past = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  database.saveOnlineClass({ title: 'کلاس گذشته', startsAt: past, status: 'ended' });
  database.saveOnlineClass({ title: 'کلاس آینده', startsAt: future, status: 'scheduled' });
  database.saveOnlineClass({ title: 'کلاس زنده', startsAt: past, status: 'live' });
  assert.deepEqual(database.listOnlineClasses().map((item) => item.title), ['کلاس زنده', 'کلاس آینده', 'کلاس گذشته']);
});
