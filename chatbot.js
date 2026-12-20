const name = localStorage.getItem('aynovaFirstName') || 'دوست من';
const learnerKey = 'aynovaLearnerId';
document.querySelector('#student-name').textContent = name;
const form = document.querySelector('#chat-form');
const input = document.querySelector('#chat-input');
const messages = document.querySelector('#chat-messages');
const submitButton = form.querySelector('[type="submit"]');
const voiceInput = document.querySelector('#voice-input');
const voiceMode = document.querySelector('#voice-mode');
const voiceModeToggle = document.querySelector('#voice-mode-toggle');
const voiceModeClose = document.querySelector('#voice-mode-close');
const voiceOrbButton = document.querySelector('#voice-orb-button');
const voiceModeStatus = document.querySelector('#voice-mode-status');
const voiceModeTranscript = document.querySelector('#voice-mode-transcript');
const voiceModeTitle = document.querySelector('#voice-mode-title');

// چت با نوا فقط برای کسی باز است که حداقل فصل دوم را خریده باشد.
const navaIdentity = window.NavaIdentity;
const selectedRobot = navaIdentity
  ? navaIdentity.selected()
  : { id: 'nava', name: 'نوا', src: 'assets/nava-standing.png?v=12' };
const CHAT_LOCKED_MESSAGE = navaIdentity
  ? navaIdentity.CHAT_LOCKED_MESSAGE
  : 'وقتی که فصل دوم رو شروع کردی میتونی با هم گپ بزنیم';
let chatUnlocked = navaIdentity
  ? navaIdentity.hasFullAccess()
  : localStorage.getItem('aynovaFullAccess') === 'true';

const lockedCard = document.querySelector('#chat-locked');
const lockedImage = document.querySelector('#chat-locked-image');
const lockedName = document.querySelector('#chat-locked-name');
const lockedText = document.querySelector('#chat-locked-text');
const welcomeCard = document.querySelector('.welcome-message');

function lockChat() {
  chatUnlocked = false;
  if (lockedCard) {
    if (lockedImage) {
      lockedImage.src = selectedRobot.src;
      lockedImage.alt = selectedRobot.id === 'nava' ? 'ربات نوا' : `ربات نوا در شخصیت ${selectedRobot.name}`;
    }
    if (lockedName) lockedName.textContent = selectedRobot.id === 'nava' ? 'نوا' : `نوا · ${selectedRobot.name}`;
    if (lockedText) lockedText.textContent = CHAT_LOCKED_MESSAGE;
    lockedCard.hidden = false;
  }
  if (welcomeCard) welcomeCard.hidden = true;
  if (messages) messages.hidden = true;
  if (form) form.hidden = true;
  if (voiceModeToggle) { voiceModeToggle.disabled = true; voiceModeToggle.hidden = true; }
  if (voiceInput) voiceInput.disabled = true;
  if (submitButton) submitButton.disabled = true;
  if (input) input.disabled = true;
  if (voiceMode) voiceMode.hidden = true;
}

if (!chatUnlocked) lockChat();

let voiceModeEnabled = false;
let recognition;
let speakingMessage;
let voiceListening = false;
let voiceBusy = false;
let voiceTranscript = '';
let voiceInterim = '';
let voiceResultTimer = 0;
let voiceRestartTimer = 0;

let speechRun = 0;

// خوانندهٔ فارسیِ داخلی (آفلاین): وقتی دستگاه صدای فارسی ندارد یا صدای دستگاه کار نمی‌کند،
// نوا با این موتور فارسی می‌خواند تا هرگز مجبور نشود متن فارسی را با صدای انگلیسی بخواند.
const TTS_CACHE_NAME = 'ayn-nava-tts-v1';
const TTS_SCRIPT_URL = 'tts/espeak-ng.js';
const TTS_WASM_URL = 'tts/espeak-ng.wasm.gz';
const TTS_FIRST_LOAD_MESSAGE = 'برای بار اول، صدای فارسیِ نوا دارد آماده می‌شود؛ به اینترنت نیاز دارد و کمی طول می‌کشد.';
const TTS_PREPARING_MESSAGE = 'نوا دارد صدا را آماده می‌کند…';
const SPEECH_FAILED_MESSAGE = 'خواندن پیام با صدا ممکن نشد. یک‌بار دیگر روی دکمهٔ صدا بزن.';
// صدای اصلی نوا از سرور می‌آید (گفتار عصبی فارسی). کمی آهسته‌تر از نرخ طبیعی پخش می‌شود
// تا تُن صدا گرم‌تر و کمی بم‌تر باشد و بچگانه به نظر نرسد.
const TTS_SERVER_RATE = 0.97;
// صدای پشتیبانِ داخلی برای وقتی سرور در دسترس نیست (واریانت +f3 موتور فارسی espeak-ng).
const TTS_VOICE = 'fa+f3';
const TTS_SPEED = '142';
const TTS_PITCH = '48';
// یک WAV ساکت و کوتاه برای بازکردن قفل پخش صدا در همان لحظهٔ لمس کاربر (مخصوصاً iOS).
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=';

let offlineTtsFactory = null;
let offlineTtsFactoryPromise = null;
let offlineWasmPromise = null;
let offlineWasmReady = false;
let offlineAudioContext = null;
let offlineSource = null;
let offlineExtras = [];
let offlineAudioEl = null;
let offlineAudioUnlocked = false;
let offlineSpeechCache = new Map();

function normalizeSpeechText(text) {
  // همان آماده‌سازیِ سمت سرور (نشانه‌گذاری، خوانش «نَوا» و حذف ویرگول‌های اضافه) اینجا هم انجام می‌شود
  // تا صدای اصلی و صدای پشتیبان یکسان و درست بخوانند.
  if (window.NavaSpeech && typeof window.NavaSpeech.text === 'function') {
    return window.NavaSpeech.text(text);
  }
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function getOfflineAudioEl() {
  if (!offlineAudioEl) {
    try {
      offlineAudioEl = new Audio();
      offlineAudioEl.preload = 'auto';
      offlineAudioEl.playsInline = true;
      offlineAudioEl.setAttribute('playsinline', '');
    } catch {
      offlineAudioEl = null;
    }
  }
  return offlineAudioEl;
}

// مهم (مخصوصاً iOS): ساختن و آزادکردن AudioContext باید همان لحظهٔ لمس انجام شود.
function unlockOfflineAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (AudioCtx && !offlineAudioContext) {
    try {
      offlineAudioContext = new AudioCtx();
    } catch {
      offlineAudioContext = null;
    }
  }
  try {
    if (offlineAudioContext && offlineAudioContext.state === 'suspended') {
      const resumed = offlineAudioContext.resume();
      if (resumed && resumed.catch) resumed.catch(() => {});
    }
  } catch {
    /* پشتیبانی نمی‌شود */
  }
  // عنصر Audio را هم با یک فایل ساکت در همان لمس باز می‌کنیم تا اگر لازم شد، پخش با آن مسدود نشود.
  const el = getOfflineAudioEl();
  if (el && !offlineAudioUnlocked) {
    offlineAudioUnlocked = true;
    try {
      el.src = SILENT_WAV;
      const played = el.play();
      if (played && played.catch) played.catch(() => {});
    } catch {
      /* بعداً دوباره تلاش می‌شود */
    }
  }
  return offlineAudioContext;
}

// در لمس دکمه‌های حالت گفت‌وگو، پخش صدا را دوباره برای همان دستگاه آزاد می‌کنیم؛
// لازمهٔ شنیدن پاسخ صوتی در مرورگرهای موبایل که بعد از ضبط میکروفن صدا را قفل می‌کنند.
function primeVoiceAudio() {
  unlockOfflineAudio();
  try {
    if (offlineAudioContext && offlineAudioContext.state !== 'running') {
      const resumed = offlineAudioContext.resume();
      if (resumed && resumed.catch) resumed.catch(() => {});
    }
  } catch {
    /* پشتیبانی نمی‌شود */
  }
  const el = getOfflineAudioEl();
  if (!el || speakingMessage || offlineSource) return;
  try {
    el.src = SILENT_WAV;
    const played = el.play();
    if (played && played.catch) played.catch(() => {});
  } catch {
    /* بعداً دوباره تلاش می‌شود */
  }
}

function stopRobotExtras() {
  if (!offlineExtras.length) return;
  const extras = offlineExtras;
  offlineExtras = [];
  for (const node of extras) {
    try {
      if (typeof node.stop === 'function') node.stop();
      if (typeof node.disconnect === 'function') node.disconnect();
    } catch {
      /* قبلاً متوقف شده */
    }
  }
}

// جلوهٔ سبکِ رباتیک برای صدای نوا: بم‌ها کم می‌شوند، میانه‌ها کمی برجسته می‌شوند،
// یک لرزش فلزیِ بسیار خفیف (مدولاسیون حلقه‌ای) و اکوی کوتاه به صدا اضافه می‌شود
// تا صدا به قیافهٔ رباتیک نوا نزدیک‌تر باشد، بدون آنکه واژه‌ها ناواضح شوند.
function connectRobotVoice(context, source) {
  const highpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 95;
  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 5800;
  const presence = context.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 2400;
  presence.Q.value = 1.1;
  presence.gain.value = 2;

  const ringGain = context.createGain();
  ringGain.gain.value = 1;
  const ringDepth = context.createGain();
  ringDepth.gain.value = 0.05;
  const ringOsc = context.createOscillator();
  ringOsc.type = 'sine';
  ringOsc.frequency.value = 38;
  ringOsc.connect(ringDepth);
  ringDepth.connect(ringGain.gain);
  ringOsc.start();

  const delay = context.createDelay(0.06);
  delay.delayTime.value = 0.018;
  const echo = context.createGain();
  echo.gain.value = 0.09;

  source.connect(highpass);
  highpass.connect(lowpass);
  lowpass.connect(presence);
  presence.connect(ringGain);
  ringGain.connect(context.destination);
  ringGain.connect(delay);
  delay.connect(echo);
  echo.connect(context.destination);

  offlineExtras.push(ringOsc, ringDepth, ringGain, delay, echo, highpass, lowpass, presence);
  return ringGain;
}

function stopOfflineSpeech() {
  if (offlineAudioEl) {
    try {
      offlineAudioEl.onended = null;
      offlineAudioEl.onerror = null;
      offlineAudioEl.pause();
      offlineAudioEl.removeAttribute('src');
      offlineAudioEl.load();
    } catch {
      /* پشتیبانی نمی‌شود */
    }
  }
  stopRobotExtras();
  if (!offlineSource) return;
  const source = offlineSource;
  offlineSource = null;
  try {
    source.onended = null;
    source.stop();
  } catch {
    /* قبلاً تمام شده */
  }
}

function loadOfflineTtsFactory() {
  if (offlineTtsFactory) return Promise.resolve(offlineTtsFactory);
  if (!offlineTtsFactoryPromise) {
    offlineTtsFactoryPromise = import(`./${TTS_SCRIPT_URL}`)
      .then((module) => {
        offlineTtsFactory = module.default || module.ESpeakNG || null;
        if (!offlineTtsFactory) throw new Error('tts-module');
        return offlineTtsFactory;
      })
      .catch((error) => {
        offlineTtsFactoryPromise = null;
        throw error;
      });
  }
  return offlineTtsFactoryPromise;
}

async function loadOfflineWasm() {
  if (offlineWasmPromise) return offlineWasmPromise;
  offlineWasmPromise = (async () => {
    let bytes = null;
    if (window.caches) {
      try {
        const cache = await window.caches.open(TTS_CACHE_NAME);
        const hit = await cache.match(TTS_WASM_URL);
        if (hit) bytes = await hit.arrayBuffer();
      } catch {
        bytes = null;
      }
    }
    if (!bytes) {
      const response = await fetch(TTS_WASM_URL);
      if (!response.ok) throw new Error('tts-download');
      bytes = await response.arrayBuffer();
      // بعد از اولین دانلود در حافظهٔ مرورگر نگه می‌داریم تا دفعه‌های بعد فوری باشد.
      try {
        if (window.caches) {
          const cache = await window.caches.open(TTS_CACHE_NAME);
          await cache.put(TTS_WASM_URL, new Response(bytes.slice(0), { headers: { 'Content-Type': 'application/gzip' } }));
        }
      } catch {
        /* حافظهٔ مرورگر اجازه نداد */
      }
    }
    const head = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
    const gzipped = head.length === 2 && head[0] === 0x1f && head[1] === 0x8b;
    if (!gzipped) return bytes;
    if (!window.DecompressionStream) throw new Error('tts-decompress');
    const stream = new Blob([bytes]).stream().pipeThrough(new window.DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  })()
    .then((wasm) => {
      offlineWasmReady = true;
      return wasm;
    })
    .catch((error) => {
      offlineWasmPromise = null;
      throw error;
    });
  return offlineWasmPromise;
}

async function synthesizeOfflineSpeech(text) {
  const spoken = normalizeSpeechText(text);
  // روش اصلی: صدای عصبی فارسی از سرور نوا.
  try {
    const response = await fetch(aynApi(`/api/voice?text=${encodeURIComponent(spoken)}`), {
      headers: { Accept: 'audio/wav' }
    });
    const type = response.headers.get('Content-Type') || '';
    if (response.ok && type.includes('audio')) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > 44) return { wav: bytes, rate: TTS_SERVER_RATE };
    }
  } catch {
    /* سرور در دسترس نیست؛ نسخهٔ داخلی را امتحان می‌کنیم */
  }
  // پشتیبانِ آفلاین: موتور داخلی مرورگر.
  const [factory, wasmBinary] = await Promise.all([loadOfflineTtsFactory(), loadOfflineWasm()]);
  const espeak = await factory({
    wasmBinary,
    arguments: ['-v', TTS_VOICE, '-s', TTS_SPEED, '-p', TTS_PITCH, '-w', '/nava.wav', spoken],
    print: () => {},
    printErr: () => {}
  });
  return { wav: espeak.FS.readFile('/nava.wav'), rate: 1 };
}

// هر پاسخ یک‌بار ساخته و در حافظه نگه داشته می‌شود؛ بار دوم پخش فوری است.
function prepareOfflineSpeech(text) {
  const key = normalizeSpeechText(text);
  if (!key) return Promise.reject(new Error('empty-text'));
  if (offlineSpeechCache.has(key)) return offlineSpeechCache.get(key);
  const promise = synthesizeOfflineSpeech(key).catch((error) => {
    offlineSpeechCache.delete(key);
    throw error;
  });
  offlineSpeechCache.set(key, promise);
  // فقط چند پاسخ آخر در حافظه بماند.
  while (offlineSpeechCache.size > 12) {
    offlineSpeechCache.delete(offlineSpeechCache.keys().next().value);
  }
  return promise;
}

// شروع دانلود موتور فارسیِ داخلی در همان لحظهٔ لمس/هاور دکمهٔ صدا تا اگر صدای دستگاه جواب نداد،
// آماده‌بودنش طول نکشد. خودِ پخش فقط وقتی صدای دستگاه شکست خورد شروع می‌شود.
function prefetchOfflineTts() {
  // صدای اصلی از سرور می‌آید و به فایل سنگین مرورگری نیازی نیست؛ فقط اتصال AudioContext آزاد می‌شود.
}

// بعضی مرورگرها (مخصوصاً سافاری قدیمی‌تر) decodeAudioData را فقط با callback قبول می‌کنند.
function decodeWavBuffer(context, data) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (buffer) => {
      if (settled) return;
      settled = true;
      resolve(buffer);
    };
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    try {
      const result = context.decodeAudioData(data, ok, fail);
      if (result && typeof result.then === 'function') result.then(ok, fail);
    } catch (error) {
      fail(error);
    }
  });
}

// جمله‌های بلند را تکه‌تکه می‌کنیم؛ بعضی مرورگرها جمله‌های طولانی را نصفه می‌خوانند یا قطع می‌کنند.
function splitForSpeech(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const parts = clean.match(/[^.!?؟…\n]+[.!?؟…]*/g) || [clean];
  const chunks = [];
  let current = '';
  for (const rawPart of parts) {
    let part = rawPart.trim();
    if (!part) continue;
    if (current && (current.length + 1 + part.length) > 190) {
      chunks.push(current);
      current = '';
    }
    while (part.length > 190) {
      const cut = part.lastIndexOf(' ', 190);
      const index = cut > 40 ? cut : 190;
      if (current) {
        chunks.push(current);
        current = '';
      }
      chunks.push(part.slice(0, index).trim());
      part = part.slice(index).trim();
    }
    current = current ? `${current} ${part}` : part;
  }
  if (current) chunks.push(current);
  return chunks.filter(Boolean);
}

function stopSpeaking() {
  speechRun += 1;
  stopOfflineSpeech();
  voiceMode?.classList.remove('is-speaking');
  speakingMessage?.classList.remove('is-speaking', 'is-loading');
  if (speakingMessage) speakingMessage.title = 'شنیدن پاسخ نوا';
  speakingMessage?.setAttribute('aria-pressed', 'false');
  speakingMessage = undefined;
}

// خواندن پیام با صدای فارسیِ سرور نوا انجام می‌شود و جمله‌به‌جمله پخش می‌شود؛
// این‌طور پاسخ‌های بلند هم کامل خوانده می‌شوند، زودتر شروع می‌شوند و مکث‌های طبیعی دارند.
function speakMessage(button, text, options = {}) {
  const active = Boolean(speakingMessage) || Boolean(offlineSource) || Boolean(offlineAudioEl && !offlineAudioEl.paused);
  if (speakingMessage === button && active) {
    stopSpeaking();
    return;
  }
  if (active) stopSpeaking();

  // بازکردن قفل پخش صدا باید همان لحظهٔ لمس انجام شود (مخصوصاً iOS).
  unlockOfflineAudio();
  speechRun += 1;
  const run = speechRun;

  const chunks = splitForSpeech(text);
  if (!chunks.length) {
    if (typeof options.onDone === 'function') options.onDone(false);
    return;
  }

  speakingMessage = button;
  if (voiceModeEnabled && !voiceMode.hidden) {
    voiceMode.classList.add('is-speaking');
    voiceModeStatus.textContent = 'نوا در حال صحبت است…';
  }
  button.classList.add('is-speaking');
  button.setAttribute('aria-pressed', 'true');

  const cached = offlineSpeechCache.has(normalizeSpeechText(chunks[0]));
  if (!cached) {
    button.classList.add('is-loading');
    button.title = 'در حال آماده‌سازی صدا…';
  }

  let noticeTimer = 0;

  const finish = (withError = false) => {
    if (run !== speechRun) return;
    window.clearTimeout(noticeTimer);
    stopSpeaking();
    if (voiceModeEnabled && !voiceMode.hidden && typeof options.onDone !== 'function') {
      voiceModeStatus.textContent = 'برای پیام بعدی، دایرهٔ آبی را لمس کن.';
    }
    if (withError) {
      window.aynShowError?.(SPEECH_FAILED_MESSAGE);
    }
    if (typeof options.onDone === 'function') {
      // گفتن تمام شد؛ حالت «در حال صحبت» را آزاد کن تا گفت‌وگو دوباره گوش بدهد.
      voiceListening = false;
      voiceBusy = false;
      if (voiceModeEnabled && !voiceMode.hidden) setVoiceState('idle');
      options.onDone(withError);
    }
  };

  const markPlaying = () => {
    window.clearTimeout(noticeTimer);
    button.classList.remove('is-loading');
    button.title = 'شنیدن پاسخ نوا';
  };

  // روش اصلی: WebAudio؛ AudioContext همان لحظهٔ لمس باز/آزاد شده و بعد از آماده‌شدن صدا بی‌وقفه پخش می‌کند.
  const playWithWebAudio = (wav, rate) => {
    const context = unlockOfflineAudio();
    if (!context) return Promise.reject(new Error('audio-context'));
    const data = wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength);
    return decodeWavBuffer(context, data).then((buffer) => new Promise((resolve, reject) => {
      if (run !== speechRun) {
        resolve();
        return;
      }
      stopOfflineSpeech();
      const source = context.createBufferSource();
      source.buffer = buffer;
      if (rate && rate !== 1) {
        try {
          source.playbackRate.value = rate;
        } catch {
          /* نرخ پیش‌فرض */
        }
      }
      try {
        connectRobotVoice(context, source);
      } catch {
        source.connect(context.destination);
      }
      offlineSource = source;
      let settled = false;
      const done = (okay) => {
        if (settled) return;
        settled = true;
        if (offlineSource === source) offlineSource = null;
        if (okay) resolve();
        else reject(new Error('playback'));
      };
      source.onended = () => {
        stopRobotExtras();
        done(true);
      };
      const startSource = () => {
        if (run !== speechRun || offlineSource !== source) {
          done(true);
          return;
        }
        markPlaying();
        try {
          source.start(0);
        } catch {
          done(false);
        }
      };
      if (context.state !== 'running') {
        // در برخی مرورگرهای موبایل، بعد از ضبط میکروفن، AudioContext معلق می‌شود و
        // resume بدون لمس کاربر بی‌پاسخ می‌ماند. اگر در زمان کوتاه فعال نشد، پخش با
        // عنصر Audio (که همان اول در لمس کاربر باز شده) ادامه پیدا می‌کند.
        let resumeTimer = window.setTimeout(() => {
          if (settled) return;
          if (offlineSource === source) offlineSource = null;
          done(false);
        }, 900);
        const settleResume = () => {
          window.clearTimeout(resumeTimer);
          if (settled) return;
          startSource();
        };
        try {
          Promise.resolve(context.resume()).then(settleResume, () => {
            window.clearTimeout(resumeTimer);
            done(false);
          });
        } catch {
          window.clearTimeout(resumeTimer);
          done(false);
        }
      } else {
        startSource();
      }
    }));
  };

  // روش جایگزین برای مرورگرهای بدون WebAudio: عنصر Audio با فایل WAV ساخته‌شده.
  const playWithAudioElement = (wav, rate) => new Promise((resolve, reject) => {
    if (run !== speechRun) {
      resolve();
      return;
    }
    const el = getOfflineAudioEl();
    if (!el) {
      reject(new Error('audio-element'));
      return;
    }
    let url = '';
    try {
      url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
    } catch {
      reject(new Error('audio-url'));
      return;
    }
    let settled = false;
    const cleanup = () => {
      if (url) {
        try { URL.revokeObjectURL(url); } catch { /* ok */ }
        url = '';
      }
    };
    const done = (okay) => {
      if (settled) return;
      settled = true;
      el.onended = null;
      el.onerror = null;
      cleanup();
      if (okay) resolve();
      else reject(new Error('audio-playback'));
    };
    el.onended = () => done(true);
    el.onerror = () => done(false);
    try {
      el.src = url;
      el.defaultPlaybackRate = rate || 1;
      el.playbackRate = rate || 1;
      const played = el.play();
      markPlaying();
      if (played && played.catch) played.catch(() => done(false));
    } catch {
      done(false);
    }
  });

  if (!cached) {
    noticeTimer = window.setTimeout(() => {
      if (run !== speechRun) return;
      window.aynShowError?.(TTS_PREPARING_MESSAGE);
    }, 700);
  }

  let chunkIndex = 0;
  const playNextChunk = () => {
    if (run !== speechRun) return;
    if (chunkIndex >= chunks.length) {
      finish();
      return;
    }
    const chunk = chunks[chunkIndex];
    chunkIndex += 1;
    prepareOfflineSpeech(chunk)
      .then(({ wav, rate }) => {
        if (run !== speechRun) return;
        const context = unlockOfflineAudio();
        if (!context) {
          markPlaying();
          playWithAudioElement(wav, rate).then(playNextChunk, () => {
            if (run === speechRun) finish(true);
          });
          return;
        }
        playWithWebAudio(wav, rate).then(playNextChunk, () => {
          if (run !== speechRun) return;
          markPlaying();
          playWithAudioElement(wav, rate).then(playNextChunk, () => {
            if (run === speechRun) finish(true);
          });
        });
      })
      .catch(() => {
        if (run === speechRun) finish(true);
      });
  };
  playNextChunk();
}

// با اولین لمس/کلید کاربر، موتور فارسی را در پس‌زمینه آماده می‌کنیم تا اولین کلیک روی بلندگو معطل نماند.
let offlinePrimed = false;
function primeOfflineOnce() {
  // هر لمس/کلید دوباره AudioContext را آزاد می‌کند تا پخش بعدی هیچ‌وقت مسدود نشود.
  unlockOfflineAudio();
  if (offlinePrimed) return;
  offlinePrimed = true;
  prefetchOfflineTts();
}
['pointerdown', 'keydown', 'touchstart'].forEach((type) => {
  window.addEventListener(type, primeOfflineOnce, { passive: true });
});

function addVoiceOutput(message, text) {
  message.textContent = text;

  // پیام دیگر در حالت «در حال فکرکردن» نیست؛ نباید کم‌رنگ بماند.
  message.classList.remove('pending');
  message.classList.add('message-with-voice');
  const body = document.createElement('span');
  body.className = 'message-body';
  body.textContent = text;
  message.textContent = '';
  const button = document.createElement('button');
  button.className = 'voice-output';
  button.type = 'button';
  button.setAttribute('aria-label', 'شنیدن پاسخ نوا');
  button.setAttribute('aria-pressed', 'false');
  button.title = 'شنیدن پاسخ نوا';
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
  // همین که کاربر نشانگر را روی دکمه می‌آورد یا انگشتش را می‌گذارد، موتور فارسیِ داخلی را در پس‌زمینه آماده می‌کنیم.
  let primed = false;
  const prime = () => {
    if (primed) return;
    primed = true;
    prefetchOfflineTts();
  };
  // جملهٔ اول پاسخ را همان لحظه در پس‌زمینه آماده می‌کنیم تا اولین لمس دکمهٔ صدا فوری پخش شود.
  prepareOfflineSpeech(splitForSpeech(text)[0] || text).catch(() => {});
  button.addEventListener('pointerenter', prime, { once: true });
  button.addEventListener('pointerdown', prime, { once: true });
  button.addEventListener('focus', prime, { once: true });
  button.addEventListener('click', () => speakMessage(button, text));
  message.append(body, button);
  return button;
}

function appendMessage(text, type) {
  const message = document.createElement('p');
  message.className = `message ${type}`;
  message.textContent = text;
  messages.append(message);
  message.scrollIntoView({ block: 'nearest' });
  return message;
}

function setOrbState(listening, busy = false) {
  voiceOrbButton.textContent = busy ? 'قطع کردن' : listening ? 'پایان گفت‌وگو' : 'شروع گفت‌وگو';
  voiceOrbButton.classList.toggle('is-listening', listening);
}

function setVoiceState(state) {
  const listening = state === 'listening';
  const busy = state === 'thinking' || state === 'speaking';
  voiceListening = listening;
  voiceBusy = busy;
  voiceMode.classList.toggle('is-listening', listening);
  voiceMode.classList.toggle('is-thinking', state === 'thinking');
  if (state !== 'speaking') voiceMode.classList.remove('is-speaking');
  if (voiceModeTitle) {
    voiceModeTitle.textContent = state === 'speaking'
      ? 'نوا صحبت می‌کند'
      : state === 'thinking'
        ? 'نوا دارد فکر می‌کند'
        : 'نوا گوش می‌دهد';
  }
  setOrbState(listening, busy);
}

function resetVoiceTranscript(keepVisible = false) {
  voiceTranscript = '';
  voiceInterim = '';
  if (voiceModeTranscript && !keepVisible) {
    voiceModeTranscript.textContent = '';
    voiceModeTranscript.hidden = true;
  }
}

function openVoiceMode() {
  if (!chatUnlocked) return;
  voiceModeEnabled = true;
  window.clearTimeout(voiceResultTimer);
  window.clearTimeout(voiceRestartTimer);
  voiceMode.hidden = false;
  resetVoiceTranscript();
  setVoiceState('idle');
  voiceModeStatus.textContent = 'برای شروع، دکمهٔ پایین را بزن.';
}

function closeVoiceMode() {
  window.clearTimeout(voiceResultTimer);
  window.clearTimeout(voiceRestartTimer);
  voiceModeEnabled = false;
  voiceListening = false;
  voiceBusy = false;
  try {
    recognition?.stop();
  } catch {
    /* already stopped */
  }
  hideRecording();
  stopSpeaking();
  voiceMode.hidden = true;
  voiceMode.classList.remove('is-listening', 'is-speaking', 'is-thinking');
  setOrbState(false);
  resetVoiceTranscript();
  if (voiceModeTitle) voiceModeTitle.textContent = 'نوا گوش می‌دهد';
}

// شروع (یا از سر گرفتن) گوش‌دادن. با keepReply متن پاسخ قبلی روی صفحه می‌ماند تا کاربر بخواندش.
function startVoiceMode({ keepReply = false } = {}) {
  if (!recognition) {
    voiceModeStatus.textContent = 'گفت‌وگوی صوتی در این مرورگر پشتیبانی نمی‌شود.';
    return;
  }
  primeVoiceAudio();
  window.clearTimeout(voiceResultTimer);
  window.clearTimeout(voiceRestartTimer);
  if (!voiceModeEnabled) {
    voiceModeEnabled = true;
    voiceMode.hidden = false;
  }
  resetVoiceTranscript(keepReply);
  setVoiceState('listening');
  voiceModeStatus.textContent = 'حرف بزن؛ هر چه بگویی همین‌جا نوشته می‌شود.';
  try {
    recognition.start();
  } catch {
    /* already running */
  }
}

// متن نهایی = هر چیزی که تا این لحظه شنیده و در پنل نوشته شده (نهایی + موقت)
function spokenText() {
  return `${voiceTranscript} ${voiceInterim}`.replace(/\s+/g, ' ').trim();
}

// وقتی کاربر گفتن را تمام کرد، خودکار همان‌جا در دایره به نوا می‌فرستیم تا صوتی جواب بدهد.
function scheduleVoiceCommit(finalized) {
  window.clearTimeout(voiceResultTimer);
  if (!spokenText()) return;
  voiceResultTimer = window.setTimeout(() => {
    voiceResultTimer = 0;
    if (!voiceModeEnabled || !voiceListening) return;
    const latest = spokenText();
    if (!latest) return;
    submitVoiceTurn(latest);
  }, finalized ? 700 : 1700);
}

function submitVoiceTurn(text) {
  window.clearTimeout(voiceResultTimer);
  voiceResultTimer = 0;
  window.clearTimeout(voiceRestartTimer);
  voiceRestartTimer = 0;
  if (!text) {
    voiceModeStatus.textContent = 'چیزی نشنیدم؛ دوباره حرف بزن.';
    return;
  }
  hideRecording();
  resetVoiceTranscript();
  if (voiceModeTranscript) {
    voiceModeTranscript.hidden = false;
    voiceModeTranscript.textContent = text;
  }
  setVoiceState('thinking');
  voiceModeStatus.textContent = 'نوا دارد فکر می‌کند…';
  try {
    recognition?.stop();
  } catch {
    /* already stopped */
  }
  sendMessage(text, { fromVoice: true });
}

// پس از تمام‌شدن پاسخ صوتی، بدون بستن محیط دوباره گوش می‌دهیم تا گفت‌وگو ادامه پیدا کند.
function resumeVoiceListening() {
  if (!voiceModeEnabled || voiceMode.hidden) return;
  window.clearTimeout(voiceRestartTimer);
  voiceRestartTimer = window.setTimeout(() => {
    if (!voiceModeEnabled || voiceMode.hidden || voiceBusy) return;
    startVoiceMode({ keepReply: true });
  }, 380);
}

// توقف گفت‌وگو بدون بستن دایره؛ کاربر می‌تواند دوباره شروع کند.
function stopVoiceConversation() {
  window.clearTimeout(voiceResultTimer);
  window.clearTimeout(voiceRestartTimer);
  const wasBusy = voiceBusy;
  voiceListening = false;
  voiceBusy = false;
  try {
    recognition?.stop();
  } catch {
    /* already stopped */
  }
  hideRecording();
  if (wasBusy) stopSpeaking();
  voiceMode.classList.remove('is-listening', 'is-speaking', 'is-thinking');
  setVoiceState('idle');
  voiceModeStatus.textContent = 'گفت‌وگو متوقف شد؛ برای شروع دوباره، دکمهٔ پایین را بزن.';
}

voiceModeToggle.addEventListener('click', () => {
  primeVoiceAudio();
  openVoiceMode();
});
voiceModeClose.addEventListener('click', closeVoiceMode);
voiceOrbButton.addEventListener('click', () => {
  if (voiceListening || voiceBusy) {
    stopVoiceConversation();
    return;
  }
  startVoiceMode();
});

// ---------- موج صدا هنگام ضبط ----------
const voiceRecording = document.querySelector('#voice-recording');
const barSets = [document.querySelector('#voice-bars'), document.querySelector('#voice-bars-mode')]
  .filter(Boolean)
  .map((container) => {
    const bars = [];
    for (let index = 0; index < 22; index += 1) {
      const bar = document.createElement('i');
      container.appendChild(bar);
      bars.push(bar);
    }
    return { container, bars };
  });

let meterStream = null;
let meterContext = null;
let meterFrame = 0;
let meterPhase = 0;

function paintBars(levels) {
  barSets.forEach(({ bars }) => {
    bars.forEach((bar, index) => {
      const level = levels[index] ?? 0.12;
      bar.style.height = `${Math.max(10, Math.round(level * 100))}%`;
    });
  });
}

function stopMicMeter() {
  cancelAnimationFrame(meterFrame);
  meterFrame = 0;
  meterStream?.getTracks().forEach((track) => track.stop());
  meterStream = null;
  try {
    meterContext?.close?.();
  } catch {
    /* already closed */
  }
  meterContext = null;
}

function startMicMeter() {
  stopMicMeter();
  if (!barSets.length) return;

  const animate = (readLevel) => {
    const count = barSets[0]?.bars.length || 0;
    const step = () => {
      meterPhase += 0.22;
      const base = readLevel();
      const levels = Array.from({ length: count }, (_, index) => {
        const wave = 0.5 + 0.5 * Math.sin(meterPhase + index * 0.55);
        const envelope = Math.sin((Math.PI * (index + 1)) / (count + 1));
        return Math.min(1, 0.1 + base * (0.55 + wave * 0.75) * envelope + 0.08 * wave);
      });
      paintBars(levels);
      meterFrame = requestAnimationFrame(step);
    };
    step();
  };

  const fallback = () => animate(() => 0.55);

  if (!navigator.mediaDevices?.getUserMedia) {
    fallback();
    return;
  }

  navigator.mediaDevices.getUserMedia({ audio: true })
    .then((stream) => {
      meterStream = stream;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        fallback();
        return;
      }
      meterContext = new AudioCtx();
      const analyser = meterContext.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.75;
      meterContext.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);

      animate(() => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let index = 0; index < data.length; index += 1) {
          const value = (data[index] - 128) / 128;
          sum += value * value;
        }
        const rms = Math.sqrt(sum / data.length);
        return Math.min(1, rms * 6.5);
      });
    })
    .catch(fallback);
}

function showRecording() {
  if (voiceRecording) voiceRecording.hidden = false;
  barSets.forEach(({ container }) => { container.hidden = false; });
  startMicMeter();
}

function hideRecording() {
  if (voiceRecording) voiceRecording.hidden = true;
  barSets.forEach(({ container }) => { container.hidden = true; });
  stopMicMeter();
  paintBars([]);
}

window.addEventListener('pagehide', () => stopMicMeter());

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SpeechRecognition) {
  voiceInput.disabled = true;
  voiceInput.title = 'گفتن پیام با صدا در این مرورگر پشتیبانی نمی‌شود';
} else {
  recognition = new SpeechRecognition();
  recognition.lang = 'fa-IR';
  recognition.interimResults = true;
  recognition.continuous = true;
  recognition.maxAlternatives = 1;

  voiceInput.addEventListener('click', () => {
    if (voiceInput.classList.contains('is-listening')) {
      recognition.stop();
      return;
    }
    voiceTranscript = '';
    recognition.start();
  });

  recognition.onstart = () => {
    voiceInterim = '';
    voiceInput.classList.add('is-listening');
    showRecording();
    voiceInput.setAttribute('aria-pressed', 'true');
    voiceInput.title = 'پایان گفتن پیام';
    if (voiceModeEnabled && voiceListening) {
      voiceMode.classList.add('is-listening');
      voiceModeStatus.textContent = 'حرف بزن؛ هر چه بگویی همین‌جا نوشته می‌شود.';
      setOrbState(true);
    }
  };

  recognition.onresult = (event) => {
    let interim = '';
    let finalText = '';
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const piece = event.results[index][0].transcript;
      if (event.results[index].isFinal) finalText += ` ${piece}`;
      else interim += ` ${piece}`;
    }
    if (finalText.trim()) voiceTranscript = `${voiceTranscript} ${finalText}`.trim();
    voiceInterim = interim.trim();
    const live = spokenText();

    if (voiceModeEnabled) {
      if (!voiceListening) return;
      if (voiceModeTranscript) {
        voiceModeTranscript.hidden = !live;
        voiceModeTranscript.textContent = live;
      }
      // به‌محض تمام‌شدن جملهٔ کاربر، خودکار در همان دایره فرستاده و صوتی پاسخ داده می‌شود.
      scheduleVoiceCommit(Boolean(finalText.trim()) && !voiceInterim);
      return;
    }

    input.value = live;
    if (finalText.trim()) {
      voiceInput.classList.remove('is-listening');
      voiceInput.setAttribute('aria-pressed', 'false');
      voiceInput.title = 'گفتن پیام با صدا';
      recognition.stop();
      input.focus();
    }
  };

  recognition.onerror = (event) => {
    const ignored = ['no-speech', 'aborted', 'audio-capture'].includes(event.error);
    if (voiceModeEnabled && voiceListening) {
      if (ignored) return;
      setVoiceState('idle');
      voiceModeStatus.textContent = 'صدا دریافت نشد؛ دوباره «شروع گفت‌وگو» را بزن.';
      hideRecording();
      return;
    }
    hideRecording();
    input.placeholder = 'صدا دریافت نشد؛ دوباره تلاش کن.';
  };

  recognition.onend = () => {
    voiceInput.classList.remove('is-listening');
    voiceInput.setAttribute('aria-pressed', 'false');
    voiceInput.title = 'گفتن پیام با صدا';

    // در حالت گفت‌وگوی صوتی تا وقتی کاربر گفت‌وگو را متوقف نکرده، دوباره گوش می‌دهیم.
    if (voiceModeEnabled && voiceListening) {
      // اگر جملهٔ کاربر تمام شده و در حال فرستادن آن هستیم، restart لازم نیست.
      if (voiceResultTimer) return;
      window.setTimeout(() => {
        if (!voiceModeEnabled || !voiceListening || voiceBusy) return;
        try {
          recognition.start();
        } catch {
          /* در حال اجراست */
        }
      }, 260);
      return;
    }

    hideRecording();
    if (voiceModeEnabled) {
      if (!voiceBusy) setVoiceState('idle');
      return;
    }
    voiceMode.classList.remove('is-listening');
  };
}

// پاسخ نوا به یک پیام: اول دانش‌نامهٔ محلی، بعد سرور (مدل زبانی)، و در نهایت جواب محلی.
async function getNavaReply(text) {
  const brain = window.NavaBrain;
  const local = brain ? brain.answer(text, name) : null;
  let reply = local && local.confident ? local.reply : '';

  if (!reply) {
    // سؤال خارج از دانش‌نامه است: اول از سرور (مدل زبانی) می‌پرسیم و اگر در دسترس نبود،
    // نوا با دانش خودش جواب می‌دهد تا چت هرگز بی‌جواب نماند.
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    const askServer = async () => {
      const response = await fetch(aynApi('/api/chat'), {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, name, learnerId: localStorage.getItem(learnerKey) })
      });
      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      return { response, data };
    };
    try {
      let { response, data } = await askServer();
      // اگر خرید در این مرورگر ثبت شده ولی هنوز به سرور نرسیده، یک‌بار همگام‌سازی و دوباره تلاش می‌کنیم.
      if (response.status === 403 && localStorage.getItem('aynovaFullAccess') === 'true') {
        try { await window.aynovaSync?.save?.(); } catch { /* ادامه با تلاش دوباره */ }
        ({ response, data } = await askServer());
      }
      if (response.status === 403) {
        lockChat();
        return (data && typeof data.error === 'string' && data.error.trim()) || CHAT_LOCKED_MESSAGE;
      }
      if (response.ok && data && typeof data.reply === 'string' && data.reply.trim()) {
        reply = data.reply.trim();
        if (data.learnerId) localStorage.setItem(learnerKey, data.learnerId);
      }
    } catch {
      /* سرور یا اینترنت در دسترس نیست؛ جواب محلی را می‌دهیم */
    } finally {
      window.clearTimeout(timer);
    }
  }

  if (!reply) {
    reply = local ? local.reply : 'الان نتوانستم جواب بدهم؛ یک‌بار دیگر بپرس.';
  }
  return reply;
}

async function sendMessage(text, { fromVoice = false } = {}) {
  if (!chatUnlocked) {
    lockChat();
    return;
  }
  stopSpeaking();
  appendMessage(text, 'user');
  if (!fromVoice) {
    input.value = '';
    input.disabled = true;
    voiceInput.disabled = true;
    submitButton.disabled = true;
  }
  const pendingReply = appendMessage('نوا در حال فکرکردن است…', 'assistant pending');

  try {
    const reply = await getNavaReply(text);
    const replyVoiceButton = addVoiceOutput(pendingReply, reply);
    if (fromVoice && voiceModeEnabled && !voiceMode.hidden) {
      // پاسخ صوتی در همان محیط دایره خوانده می‌شود و بعد دوباره گوش می‌دهد.
      if (voiceModeTranscript) {
        voiceModeTranscript.hidden = false;
        voiceModeTranscript.textContent = reply;
      }
      setVoiceState('speaking');
      voiceMode.classList.add('is-speaking');
      voiceModeStatus.textContent = 'نوا در حال صحبت است…';
      speakMessage(replyVoiceButton, reply, {
        onDone: (withError) => {
          if (voiceModeEnabled && !voiceMode.hidden) {
            voiceModeStatus.textContent = withError
              ? 'خواندن پاسخ با صدا ممکن نشد؛ دوباره حرف بزن.'
              : 'نوا جواب داد؛ حالا نوبت توست…';
          }
          if (voiceModeEnabled && !voiceMode.hidden) resumeVoiceListening();
        }
      });
    } else if (voiceModeEnabled) {
      voiceModeStatus.textContent = 'نوا در حال صحبت است…';
      speakMessage(replyVoiceButton, reply);
    }
  } catch (error) {
    const network = /Failed to fetch|NetworkError|Load failed|fetch/i.test(String(error?.message || ''));
    pendingReply.textContent = network
      ? 'ارتباط با نوا برقرار نشد؛ اینترنتت را بررسی کن و دوباره تلاش کن.'
      : (error?.message || 'ارتباط با نوا برقرار نشد. دوباره تلاش کن.');
    pendingReply.classList.add('error');
    if (fromVoice && voiceModeEnabled && !voiceMode.hidden) {
      if (voiceModeTranscript) {
        voiceModeTranscript.hidden = false;
        voiceModeTranscript.textContent = pendingReply.textContent;
      }
      voiceModeStatus.textContent = 'جوابی پیدا نشد؛ دوباره حرف بزن.';
      if (voiceBusy) resumeVoiceListening();
    }
  } finally {
    if (!fromVoice && chatUnlocked) {
      input.disabled = false;
      voiceInput.disabled = !SpeechRecognition;
      submitButton.disabled = false;
      input.focus();
    }
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!chatUnlocked) return;
  const text = input.value.trim();
  if (!text) return;
  sendMessage(text);
});
