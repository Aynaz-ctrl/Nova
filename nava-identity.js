// هویت ربات انتخاب‌شدهٔ کاربر — مشترک بین داشبورد، صفحهٔ چت و صفحهٔ دوره‌ها.
// «ربات انتخاب‌شده» همان شخصیتی است که در داشبورد انتخاب شده؛ اگر شخصیتی انتخاب نشده باشد،
// همان نوا پیش‌فرض است.
(function () {
  const PERSONALITY_KEY = 'aynovaNavaPersonality';

  const personalities = [
    { id: 'scientist', name: 'عاشق علم', hint: 'کنجکاو و اهل آزمایش', src: 'assets/nava-personality-scientist.jpg?v=1' },
    { id: 'thinker', name: 'متفکر', hint: 'دنبال جواب‌های عمیق', src: 'assets/nava-personality-thinker.jpg?v=1' },
    { id: 'dark', name: 'دارک', hint: 'مرموز و متفاوت', src: 'assets/nava-personality-dark.jpg?v=1' },
    { id: 'cool', name: 'باحال', hint: 'بااعتمادبه‌نفس و خفن', src: 'assets/nava-personality-cool.jpg?v=1' },
    { id: 'athlete', name: 'ورزشکار', hint: 'پرانرژی و پیگیر', src: 'assets/nava-personality-athlete.jpg?v=1' },
    { id: 'artist', name: 'هنرمند', hint: 'خلاق و رنگ‌دوست', src: 'assets/nava-personality-artist.jpg?v=1' },
    { id: 'musician', name: 'موزیسین', hint: 'اهل ریتم و صدا', src: 'assets/nava-personality-musician.jpg?v=1' },
    { id: 'chef', name: 'آشپز', hint: 'مهمان‌نواز و خوش‌ذوق', src: 'assets/nava-personality-chef.jpg?v=1' },
    { id: 'explorer', name: 'ماجراجو', hint: 'عاشق کشف مسیر تازه', src: 'assets/nava-personality-explorer.jpg?v=1' }
  ];

  const DEFAULT_ROBOT = {
    id: 'nava',
    name: 'نوا',
    hint: '',
    src: 'assets/nava-standing.png?v=12'
  };

  // متن‌های دقیق گفت‌وگو (بدون تغییر نگه داشته می‌شوند).
  const CHAT_LOCKED_MESSAGE = 'وقتی که فصل دوم رو شروع کردی میتونی با هم گپ بزنیم';
  const CHAT_WELCOME_MESSAGE = 'سلام به فصل دوم خوش اومدی بخش صحبت با نوا فعال شده هر وقت خواستی می تونیم باهم گپ بزنیم';

  function storedId() {
    try {
      return localStorage.getItem(PERSONALITY_KEY) || '';
    } catch {
      return '';
    }
  }

  function selected() {
    const id = storedId();
    return personalities.find((item) => item.id === id) || DEFAULT_ROBOT;
  }

  function hasFullAccess() {
    try {
      return localStorage.getItem('aynovaFullAccess') === 'true';
    } catch {
      return false;
    }
  }

  window.NavaIdentity = {
    PERSONALITY_KEY,
    personalities,
    DEFAULT_ROBOT,
    CHAT_LOCKED_MESSAGE,
    CHAT_WELCOME_MESSAGE,
    selected,
    hasFullAccess
  };
})();
