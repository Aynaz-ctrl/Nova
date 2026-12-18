const test = require('node:test');
const assert = require('node:assert/strict');
const NavaSpeech = require('./nava-speech.js');

test('نام نوا در گفتار با فتحه و تکیهٔ درست می‌آید و واژه‌های دیگر دست‌نخورده می‌مانند', () => {
  assert.equal(NavaSpeech.text('من نوا هستم.'), 'من نَویٰ هستم.');
  assert.equal(NavaSpeech.text('نوا اینجاست.'), 'نَویٰ اینجاست.');
  assert.equal(NavaSpeech.text('آی‌نوا چه خوب است.'), 'آی‌نَویٰ چه خوب است.');
  assert.equal(NavaSpeech.text('نوازش و نواحی خوب‌اند.'), 'نوازشُ نواحی خوب‌اند.');
});

test('خط نو ویرگول اضافه نمی‌سازد و به پایان جمله تبدیل می‌شود', () => {
  const spoken = NavaSpeech.text('سلام دوست من!\nمن نوا هستم\nامروز چطور می‌تونی کمکم کنی؟');
  assert.equal(spoken, 'سلام دوستِ من! من نَویٰ هستم. عِمروز چطور می‌تونی کمکم کنی؟');
  assert.ok(!spoken.includes('هستم، امروز'));
});

test('فهرست و پاراگراف با نقطه و بدون ویرگول‌های پشت‌سرهم خوانده می‌شود', () => {
  const spoken = NavaSpeech.text('یه موضوع جالب:\nاولین نکته\nدومین نکته\n\nخب، نوا، و دوستات.');
  assert.equal(spoken, 'یه موضوعِ جالب: اَوَلین نکته. دومین نکته. خب، نَویُٰ دوستات.');
});

test('ویرگول پیش از و حذف و نشانه‌های تکراری جمع می‌شود', () => {
  assert.equal(NavaSpeech.text('من نوا هستم، و آماده‌ام،، کمک کنم،.'), 'من نَویٰ هستمُ آماده‌ام، کمک کنم.');
});

test('کسرهٔ اضافه و «و»ِ عطف و واژه‌های با آغاز کوتاه درست خوانده می‌شوند', () => {
  assert.equal(NavaSpeech.text('هوش مصنوعی'), 'هوشِ مصنوعی');
  assert.equal(NavaSpeech.text('ابزارهای هوش مصنوعی'), 'عَبزارهایِ هوشِ مصنوعی');
  assert.equal(NavaSpeech.text('انجام تمرین عکس و ابزار'), 'عَنجامِ تمرینِ عَکسُ عَبزار');
  assert.equal(NavaSpeech.text('کتاب و دفتر'), 'کتابُ دفتر');
  assert.equal(NavaSpeech.text('گفت‌وگو'), 'گفتُ‌گو');
  assert.equal(NavaSpeech.text('سلام دوست من!'), 'سلام دوستِ من!');
  assert.equal(NavaSpeech.text('بخش ۲'), 'بخشِ ۲');
  assert.equal(NavaSpeech.text('هوش مصنوعی و عکس'), 'هوشِ مصنوعیُ عَکس');
  // هِ ملفوظ در پایان «ـاه» کسره می‌گیرد، نه همزهٔ هِ غیرملفوظ.
  assert.equal(NavaSpeech.text('ربات همراه تو'), 'رباتِ همراهِ تو');
  assert.equal(NavaSpeech.text('نگاه من'), 'نگاهِ من');
  assert.equal(NavaSpeech.text('خانه من'), 'خانهٔ من');
});

test('فعل‌ها کسرهٔ اضافه نمی‌گیرند و واژه‌های آغازشده با «ا» کوتاه خوانده می‌شوند', () => {
  assert.equal(NavaSpeech.text('آروم و با دقت انجامش بدی'), 'آرومُ با دقتِ عَنجامش بدی');
  assert.equal(NavaSpeech.text('می‌شه یه ربات ساخت'), 'می‌شه یه ربات ساخت');
  assert.equal(NavaSpeech.text('می‌خوام بدونم'), 'می‌خوام بدونم');
  assert.equal(NavaSpeech.text('اول با استفاده از ابزار اصلی، ادامه بده'), 'اَوَل با عِستفاده از عَبزارِ عَصلی، عِدامه بده');
  assert.equal(NavaSpeech.text('Gemini و Copilot'), 'جمینایُ کوپایلت');
});

test('متن نهایی پایدار است و اجرای دوباره روی آن تغییری نمی‌دهد', () => {
  for (const t of ['هوش مصنوعی و عکس ابزار خوب است.', 'سلام دوست من! من نوا هستم و آماده‌ام.']) {
    const once = NavaSpeech.text(t);
    assert.equal(NavaSpeech.text(once), once);
  }
});
