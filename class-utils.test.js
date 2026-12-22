const test = require('node:test');
const assert = require('node:assert/strict');
const utils = require('./class-utils.js');

test('برچسب امروز و دیروز بر اساس تقویم تهران درست است', () => {
  const now = '2026-12-22T17:00:00Z';
  assert.equal(utils.relativeDay('2026-12-22T15:00:00Z', now), 'today');
  assert.equal(utils.relativeDayLabel('2026-12-22T15:00:00Z', now), 'امروز');
  assert.equal(utils.relativeDay('2026-12-21T15:00:00Z', now), 'yesterday');
  assert.equal(utils.relativeDayLabel('2026-12-21T15:00:00Z', now), 'دیروز');
  assert.equal(utils.relativeDay('2026-12-20T15:00:00Z', now), '');
  assert.equal(utils.relativeDay('2026-12-23T15:00:00Z', now), '');
  // ساعت ۲۱ UTC روز ۲۱ دسامبر در تهران ۰۰:۳۰ روز ۲۲ است.
  assert.equal(utils.relativeDay('2026-12-21T21:00:00Z', now), 'today');
});

test('وضعیت مؤثر کلاس زنده، آینده و برگزارشده را تشخیص می‌دهد', () => {
  const now = '2026-12-22T12:00:00Z';
  assert.equal(utils.effectiveStatus({ status: 'live', startsAt: '2026-12-20T12:00:00Z' }, now), 'live');
  assert.equal(utils.effectiveStatus({ status: 'ended', startsAt: '2026-12-25T12:00:00Z' }, now), 'ended');
  assert.equal(utils.effectiveStatus({ status: 'scheduled', startsAt: '2026-12-23T12:00:00Z' }, now), 'scheduled');
  assert.equal(utils.effectiveStatus({ status: 'scheduled', startsAt: '2026-12-22T11:00:00Z' }, now), 'ended');
  assert.equal(utils.statusLabel('live'), 'در حال اجرا');
});

test('تبدیل تاریخ شمسی و میلادی رفت‌وبرگشتی درست است', () => {
  assert.deepEqual(utils.gregorianToJalali(2024, 3, 20), { jy: 1403, jm: 1, jd: 1 });
  assert.deepEqual(utils.jalaliToGregorian(1403, 1, 1), { gy: 2024, gm: 3, gd: 20 });
  assert.equal(utils.formatJalaliInput('2026-12-22T10:00:00Z'), '1405/10/01');
  assert.deepEqual(utils.parseJalaliDate('۱۴۰۵/۱۰/۰۱'), { jy: 1405, jm: 10, jd: 1 });
  assert.equal(utils.parseJalaliDate('1405/13/01'), null);
  assert.equal(utils.parseJalaliDate('1404/12/30'), null);
  assert.equal(utils.tehranDateTimeToIso(1405, 10, 1, '18:30'), '2026-12-22T15:00:00.000Z');
  assert.equal(utils.formatClassTime('2026-12-22T15:00:00Z'), '18:30');
});

test('نمایش تاریخ کلاس و تشخیص لینک مستقیم ویدئو درست است', () => {
  const formatted = utils.formatClassDate('2026-12-22T15:00:00Z');
  assert.match(formatted, /۱۸:۳۰/);
  assert.match(formatted, /دی/);
  assert.equal(utils.isDirectVideoUrl('/uploads/class.mp4'), true);
  assert.equal(utils.isDirectVideoUrl('https://example.com/recording.webm?x=1'), true);
  assert.equal(utils.isDirectVideoUrl('https://skyroom.online/ch/room'), false);
  assert.equal(utils.isDirectVideoUrl(''), false);
});
