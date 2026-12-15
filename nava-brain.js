// مغز نوا — پیدا کردن مرتبط‌ترین دانش از دانش‌نامه بر اساس سؤال فارسی کاربر.
// در مرورگر: window.NavaBrain. روی سرور: require('./nava-brain.js').
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./nava-knowledge.js'));
  else root.NavaBrain = factory(root.NavaKnowledge);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (knowledge) {
  const stopwords = new Set([
    'از', 'به', 'با', 'که', 'را', 'در', 'و', 'یا', 'برای', 'این', 'آن', 'من', 'تو', 'او', 'ما', 'شما',
    'یه', 'یک', 'است', 'هست', 'هستم', 'هستی', 'شد', 'شده', 'میشود', 'میشه', 'کن', 'کنم', 'بکن', 'بده',
    'بگو', 'لطفا', 'آیا', 'چی', 'چیه', 'چیست', 'چه', 'چطور', 'چگونه', 'چرا', 'کجا', 'کی', 'وقتی', 'تا',
    'هم', 'بر', 'رو', 'روی', 'مورد', 'درباره', 'درباره‌ی', 'خیلی', 'دارم', 'داره', 'دارد', 'بود', 'باشه',
    'نه', 'بله', 'اوکی', 'میخوام', 'میخواهم', 'باید', 'چند', 'چقدر', 'اینکه', 'اینکه', 'کنم', 'بهم',
    'بهم', 'بهت', 'می', 'های', 'ها', 'ای', 'ام', 'ات', 'اش', 'شان', 'مان', 'تان'
  ]);

  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';

  function normalize(input) {
    let s = String(input || '');
    s = s.replace(/[ً-ٰٟـ]/g, ''); // اعراب و کشیده
    s = s.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[أإآٱ]/g, 'ا').replace(/ؤ/g, 'و').replace(/ئ/g, 'ی').replace(/ة|ۀ/g, 'ه');
    s = s.replace(/[۰-۹]/g, (d) => String(persianDigits.indexOf(d)));
    s = s.replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)));
    s = s.replace(/[‌‍‎‏]/g, ' '); // نیم‌فاصله
    s = s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();
    // یکسان‌سازی املاهای رایج
    s = s.replace(/(^| )ای آی(?= |$)/g, '$1هوش مصنوعی');
    s = s.replace(/پرامت/g, 'پرامپت');
    s = s.replace(/چت جی پی تی/g, 'chatgpt');
    s = s.replace(/جی پی تی/g, 'gpt');
    s = s.replace(/پاور پوینت/g, 'پاورپوینت');
    s = s.replace(/دال ای/g, 'dall e');
    return s.replace(/\s+/g, ' ').trim();
  }

  function tokenize(normalized) {
    return normalized.split(' ').filter((t) => t.length > 1 && !stopwords.has(t));
  }

  // ---------- ایندکس دانش‌نامه ----------
  const entries = knowledge.entries.map((entry) => {
    const titleNorm = normalize(entry.title);
    const keywordsNorm = entry.keywords.map(normalize).filter(Boolean);
    const titleTokens = tokenize(titleNorm);
    const keywordTokens = [];
    keywordsNorm.forEach((k) => tokenize(k).forEach((t) => keywordTokens.push(t)));
    const bodyNorm = normalize(entry.text);
    const bodyTokens = tokenize(bodyNorm);
    return {
      entry,
      titleNorm,
      titleTokens,
      keywordsNorm,
      keywordTokens,
      bodyTokenSet: new Set(bodyTokens),
      strongTokens: new Set([...titleTokens, ...keywordTokens])
    };
  });

  // وزن هر کلمه بر اساس تعداد سندی که در آن آمده (کلمات کمیاب‌تر مهم‌ترند)
  const documentFrequency = new Map();
  entries.forEach((item) => {
    item.strongTokens.forEach((t) => {
      documentFrequency.set(t, (documentFrequency.get(t) || 0) + 1);
    });
  });
  const totalEntries = entries.length;
  function idf(token) {
    const df = documentFrequency.get(token) || 0;
    return Math.log(1 + totalEntries / (1 + df));
  }

  function scoreEntry(item, queryNorm, queryTokens) {
    let score = 0;

    // ۱) عبارت دقیق کلیدواژه یا عنوان داخل سؤال
    for (const phrase of item.keywordsNorm) {
      if (phrase.length < 3) continue;
      if (queryNorm === phrase || queryNorm.includes(phrase)) {
        const words = phrase.split(' ').length;
        score += 5 + words * 2.5;
      }
    }

    // ۱.۵) عدد بخش یا فصل (مثلاً «بخش ۲» یا «فصل ۳») باید دقیقاً همان باشد
    const queryNumbers = queryNorm.match(/[0-9]+/g) || [];
    const entryNumbers = normalize(`${item.entry.title} ${item.entry.keywords.join(' ')}`).match(/[0-9]+/g) || [];
    if (entryNumbers.length && queryNumbers.length) {
      if (entryNumbers.some((n) => queryNumbers.includes(n))) score += 7;
      else score -= 9;
    }
    const cleanTitle = item.titleNorm.replace(/^(چالش|آزمون پایان|آزمون)\s*/u, '');
    if (cleanTitle.length > 4 && (queryNorm.includes(cleanTitle) || (queryNorm.length > 6 && cleanTitle.includes(queryNorm) && queryNorm.split(' ').length >= 2))) {
      score += 9;
    }

    // ۲) تطبیق کلمه‌به‌کلمه
    const seen = new Set();
    for (const token of queryTokens) {
      if (seen.has(token)) continue;
      seen.add(token);
      const weight = idf(token);
      if (item.titleTokens.includes(token)) score += 4.2 * weight;
      else if (item.keywordTokens.includes(token)) score += 3.4 * weight;
      else if (item.bodyTokenSet.has(token)) score += 0.3 * weight;
    }
    return score;
  }

  function find(message, limit = 4) {
    const queryNorm = normalize(message);
    const queryTokens = tokenize(queryNorm);
    if (!queryTokens.length && !queryNorm) return [];
    const scored = entries
      .map((item) => ({ item, score: scoreEntry(item, queryNorm, queryTokens) }))
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((row) => ({
      id: row.item.entry.id,
      title: row.item.entry.title,
      text: row.item.entry.text,
      score: Math.round(row.score * 100) / 100
    }));
  }

  // ---------- نیت‌های ساده ----------
  const suggestionList = [
    'هوش مصنوعی چیست؟',
    'دربارهٔ پرامپت خوب توضیح بده',
    'چت‌بات چطور کار می‌کند؟',
    'چطور با هوش مصنوعی تصویر بسازم؟',
    'دورهٔ آی‌نوا چند فصل دارد؟'
  ];

  function topicList() {
    return 'دربارهٔ این موضوع‌ها می‌توانی از من بپرسی: هوش مصنوعی، یادگیری ماشین، چت جی پی تی، ساخت جیمیل، پرامپت‌نویسی، چت‌بات‌ها، ساخت تصویر، ساخت ویدئو، ساخت پاورپوینت، چالش‌ها، آزمون‌ها و بخش‌های سایت.';
  }

  function pick(personName) {
    return personName && String(personName).trim() ? String(personName).trim() : 'دوست من';
  }

  function answer(message, name) {
    const who = pick(name);
    const norm = normalize(message);
    const tokens = tokenize(norm);

    if (!norm) {
      return { reply: `سلام ${who}! سؤالت را بنویس تا کمکت کنم.`, topic: 'empty', confident: false };
    }

    // سلام و احوال‌پرسی در پیام کوتاه
    if (tokens.length <= 4 && /(^| )(سلام|درود|سلام علیکم|hi|hello|hey|احوال|خوبی|چطوری|صبح بخیر|شب بخیر)( |$)/.test(norm)) {
      return {
        reply: `سلام ${who}! من نوا هستم، ربات همراه یادگیری تو. آماده‌ام دربارهٔ درس‌ها، هوش مصنوعی و پرامپت‌نویسی با هم حرف بزنیم. چه سؤالی داری؟`,
        topic: 'greeting',
        confident: true
      };
    }
    if (tokens.length <= 4 && /(^| )(ممنون|مرسی|سپاس|دستت درد نکنه|دمت گرم|thanks|thank you|متشکرم)( |$)/.test(norm)) {
      return { reply: `خواهش می‌کنم ${who}! هر وقت سؤالی داشتی همین‌جا از من بپرس.`, topic: 'thanks', confident: true };
    }
    if (tokens.length <= 4 && /(^| )(خداحافظ|بای|فعلا|خدانگهدار|bye)( |$)/.test(norm)) {
      return { reply: `خداحافظ ${who}! یادت نره هر روز کمی درس بخوانی و کنجکاو باشی. من همیشه اینجا منتظرت هستم.`, topic: 'goodbye', confident: true };
    }

    // تو کی هستی / چه کارهایی بلدی
    if (/(تو کی هستی|کی هستی|اسمت چیست|اسمت چیه|نام تو|تو چیه|چیکار میکنی|چه کارهایی بلدی|چه کاری بلدی|چه کار میتونی|کمکم کن|کمک میخوام|راهنماییم کن|چطور میتونی کمکم)/.test(norm)) {
      return {
        reply: `من نوا هستم، ربات مهربان و کنجکاو آی‌نوا؛ همراه یادگیری تو. می‌توانم درس‌های دوره را ساده توضیح بدهم، دربارهٔ هوش مصنوعی و پرامپت‌نویسی جواب بدهم، ایدهٔ ساخت تصویر و ویدئو و پاورپوینت بدهم و در چالش‌ها و آزمون‌ها راهنماییت کنم.\n\n${topicList()}`,
        topic: 'identity',
        confident: true
      };
    }

    // حالت‌های روحی
    if (/(خسته ام|خسته‌ام|خستم|حوصله ندارم|حوصله‌ام سر رفته|ناراحتم|ناراحت هستم|غمگینم|دلم گرفته|سخته|خیلی سخت|نمیفهمم|نفهمیدم|نمیفهممش|بلد نیستم)/.test(norm)) {
      return {
        reply: `می‌فهمم ${who}! یادگیری گاهی سخت می‌شود و این کاملاً طبیعی است. بیا با هم قدم‌به‌قدم جلو برویم: اسم آن درس یا موضوعی که برایت سخت است را بنویس تا بسیار ساده و با یک مثال توضیحش بدهم. اگر خسته‌ای، کمی استراحت کن و بعد برگرد؛ تو می‌توانی!`,
        topic: 'mood',
        confident: true
      };
    }

    const matches = find(message, 4);
    const best = matches[0];
    if (best && best.score >= 5.5) {
      return { reply: best.text, topic: best.id, confident: true };
    }

    if (best && best.score >= 3.2) {
      return {
        reply: `شاید منظورت «${best.title}» باشد:\n\n${best.text}\n\nاگر سوالت چیز دیگری بود، کمی دقیق‌تر بنویس تا بهتر کمکت کنم.`,
        topic: best.id,
        confident: true
      };
    }

    return {
      reply: `سؤال خوبی پرسیدی ${who}! من یک ربات آموزشی هستم و بیشتر دربارهٔ درس‌های آی‌نوا و هوش مصنوعی می‌دانم؛ سوالت را کمی روشن‌تر یا دقیق‌تر بنویس تا جواب بهتری بدهم.\n\n${topicList()}\n\nمثلاً: «${suggestionList[Math.floor(Math.random() * suggestionList.length)]}»`,
      topic: 'fallback',
      confident: false
    };
  }

  // متن دانش مرتبط برای دادن به مدل زبانی (تا جوابش روی محتوای دوره سوار باشد)
  function contextFor(message, maxChars = 2800) {
    const matches = find(message, 4);
    let out = '';
    for (const match of matches) {
      const block = `[${match.title}]\n${match.text}\n`;
      if (out.length + block.length > maxChars) break;
      out += `${block}\n`;
    }
    return out.trim();
  }

  function allTopics() {
    return knowledge.entries.map((entry) => entry.title);
  }

  return { normalize, tokenize, find, answer, contextFor, allTopics, suggestionList };
});
