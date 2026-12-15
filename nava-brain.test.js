const test = require('node:test');
const assert = require('node:assert/strict');
const knowledge = require('./nava-knowledge.js');
const brain = require('./nava-brain.js');

// سؤال‌های طبیعی که یک کودک ممکن است از نوا بپرسد → موضوعی که باید جوابش باشد
const lessonQuestions = {
  'ai-what': 'هوش مصنوعی چیه؟',
  'ai-learn': 'هوش مصنوعی چطور یاد می‌گیرد؟',
  chatgpt: 'چت جی پی تی چیست؟',
  'gmail-1': 'چطور جیمیل بسازم؟',
  'gmail-2': 'کد تایید جیمیل را چطور وارد کنم؟',
  'ai-signup': 'چطور در هوش مصنوعی ثبت نام کنم؟',
  'prompt-what': 'پرامپت چیست؟',
  'prompt-rules-1': 'چطور پرامپت خوب بنویسم؟',
  'prompt-rules-2': 'اصول پرامت نویسی بخش ۲ چیست؟',
  'prompt-test': 'تست پرامپت چه تمرینی دارد؟',
  chatbots: 'چت بات چیست؟',
  'image-gen': 'چطور با هوش مصنوعی تصویر بسازم؟',
  'video-gen': 'می‌خواهم با هوش مصنوعی ویدیو بسازم',
  presentation: 'چطور با هوش مصنوعی پاورپوینت بسازم؟',
  tools: 'ابزارهای هوش مصنوعی کدام‌اند؟',
  'challenge-1': 'جواب چالش ۱ چیست؟',
  'challenge-2': 'جواب چالش ۲ چیست؟',
  'challenge-3': 'جواب چالش ۳ چیست؟',
  'quiz-1': 'جواب آزمون فصل ۱ چیست؟',
  'quiz-2': 'جواب آزمون فصل ۲ چیست؟',
  'quiz-3': 'جواب آزمون فصل ۳ چیست؟',
  'quiz-4': 'جواب آزمون فصل ۴ چیست؟',
  'site-course': 'دورهٔ آی‌نوا چند فصل دارد؟',
  'site-quiz': 'آزمون کی باز می‌شود؟',
  'site-score': 'امتیاز را از کجا ببینم؟',
  'site-certificate': 'مدرک را چطور بگیرم؟',
  'site-notebook': 'دفترچه یادداشت کجاست؟',
  'site-room': 'اتاق نوا چیست؟',
  'site-profile': 'از پروفایل چطور خارج شوم؟',
  'site-characters': 'شخصیت‌های نوا چه کسانی هستند؟',
  'site-signup': 'چطور در آی‌نوا حساب بسازم؟',
  'safe-online': 'در اینترنت چطور ایمن باشم؟'
};

function sameWords(text) {
  return brain.normalize(text).replace(/ /g, '');
}

test('دانش‌نامه همهٔ درس‌های چهار فصل را پوشش می‌دهد', () => {
  const allTitles = sameWords(knowledge.entries.map((entry) => entry.title).join(' '));
  for (const chapter of knowledge.chapters) {
    for (const lesson of chapter.lessons) {
      const core = sameWords(lesson.replace(/بخش\s*[۱۲]/g, '').replace(/بخش [12]/g, ''));
      assert.ok(allTitles.includes(core), `درس «${lesson}» در دانش‌نامه نیست`);
    }
  }
});

test('هر سؤال درس به همان موضوع درست جواب می‌گیرد', () => {
  for (const [topic, question] of Object.entries(lessonQuestions)) {
    const answer = brain.answer(question, 'سارا');
    assert.equal(answer.topic, topic, `«${question}» → ${answer.topic} به‌جای ${topic}`);
    assert.equal(answer.confident, true, `«${question}» جواب مطمئن نگرفت`);
    assert.ok(answer.reply.length > 40, `جواب «${question}» کوتاه است`);
  }
});

test('عنوان هر مدخل دانش‌نامه به خودش جواب می‌دهد', () => {
  for (const entry of knowledge.entries) {
    const answer = brain.answer(entry.title, 'سارا');
    assert.equal(answer.topic, entry.id, `عنوان «${entry.title}» → ${answer.topic}`);
  }
});

test('هر چالش و هر آزمون دانش‌نامه با محتوای واقعی سایت یکی است', () => {
  assert.equal(knowledge.challenges.length, 3);
  assert.equal(knowledge.quizzes.length, 4);
  for (const quiz of knowledge.quizzes) {
    const option = quiz.options[quiz.answer];
    const reply = brain.answer(`جواب آزمون فصل ${quiz.id}`, 'سارا').reply;
    assert.ok(sameWords(reply).includes(sameWords(option)), `جواب درست آزمون ${quiz.id} در متن نوا نیست`);
  }
});

test('سلام، تشکر، خداحافظی و احوال‌پرسی درست جواب می‌گیرند', () => {
  assert.equal(brain.answer('سلام', 'علی').topic, 'greeting');
  assert.match(brain.answer('سلام', 'علی').reply, /علی/);
  assert.equal(brain.answer('مرسی', 'علی').topic, 'thanks');
  assert.equal(brain.answer('خداحافظ', 'علی').topic, 'goodbye');
  assert.equal(brain.answer('تو کی هستی؟', 'علی').topic, 'identity');
  assert.equal(brain.answer('حوصله ندارم', 'علی').topic, 'mood');
});

test('سؤال بی‌ربط با راهنمای موضوع‌ها جواب می‌گیرد، نه جواب الکی', () => {
  for (const question of ['قیمت بیت کوین چنده؟', 'آسمان چرا آبی است؟', 'یه لطیفه بگو']) {
    const answer = brain.answer(question, 'سارا');
    assert.equal(answer.confident, false);
    assert.match(answer.reply, /هوش مصنوعی|پرامپت|درس/);
  }
});

test('متن دانش مرتبط برای مدل زبانی ساخته می‌شود', () => {
  const context = brain.contextFor('پرامپت خوب چه ویژگی دارد؟');
  assert.match(context, /پرامپت/);
  assert.ok(context.length <= 2800);
});
