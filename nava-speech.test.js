const test = require('node:test');
const assert = require('node:assert/strict');
const NavaSpeech = require('./nava-speech.js');

test('نام نوا در گفتار با فتحه و تکیهٔ درست می‌آید و واژه‌های دیگر دست‌نخورده می‌مانند', () => {
  assert.equal(NavaSpeech.text('من نوا هستم.'), 'من نَویٰ هستم.');
  assert.equal(NavaSpeech.text('نوا اینجاست.'), 'نَویٰ اینجاست.');
  assert.equal(NavaSpeech.text('آی‌نوا چه خوب است.'), 'آی‌نَویٰ چه خوب است.');
  assert.equal(NavaSpeech.text('نوازش و نواحی خوب‌اند.'), 'نوازش و نواحی خوب‌اند.');
});

test('خط نو ویرگول اضافه نمی‌سازد و به پایان جمله تبدیل می‌شود', () => {
  const spoken = NavaSpeech.text('سلام دوست من!\nمن نوا هستم\nامروز چطور می‌تونی کمکم کنی؟');
  assert.equal(spoken, 'سلام دوست من! من نَویٰ هستم. امروز چطور می‌تونی کمکم کنی؟');
  assert.ok(!spoken.includes('هستم، امروز'));
});

test('فهرست و پاراگراف با نقطه و بدون ویرگول‌های پشت‌سرهم خوانده می‌شود', () => {
  const spoken = NavaSpeech.text('یه موضوع جالب:\nاولین نکته\nدومین نکته\n\nخب، نوا، و دوستات.');
  assert.equal(spoken, 'یه موضوع جالب: اولین نکته. دومین نکته. خب، نَویٰ و دوستات.');
});

test('ویرگول پیش از و حذف و نشانه‌های تکراری جمع می‌شود', () => {
  assert.equal(NavaSpeech.text('من نوا هستم، و آماده‌ام،، کمک کنم،.'), 'من نَویٰ هستم و آماده‌ام، کمک کنم.');
});
