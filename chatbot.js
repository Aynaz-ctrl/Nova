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
let voiceModeEnabled = false;
let recognition;
let speakingMessage;
let voiceListening = false;
let voiceTranscript = '';
let voiceInterim = '';
let voiceFinishing = false;
let voiceFinishTimer = 0;

let speechRun = 0;
let speechVoices = [];

// خوانندهٔ فارسیِ داخلی (آفلاین): وقتی دستگاه صدای فارسی ندارد یا صدای دستگاه کار نمی‌کند،
// نوا با این موتور فارسی می‌خواند تا هرگز مجبور نشود متن فارسی را با صدای انگلیسی بخواند.
const TTS_CACHE_NAME = 'ayn-nava-tts-v1';
const TTS_SCRIPT_URL = 'tts/espeak-ng.js';
const TTS_WASM_URL = 'tts/espeak-ng.wasm.gz';
const TTS_FIRST_LOAD_MESSAGE = 'برای بار اول، صدای فارسیِ نوا دارد آماده می‌شود؛ به اینترنت نیاز دارد و کمی طول می‌کشد.';
const TTS_PREPARING_MESSAGE = 'نوا دارد صدا را آماده می‌کند…';
const SPEECH_FAILED_MESSAGE = 'خواندن پیام با صدا ممکن نشد. یک‌بار دیگر روی دکمهٔ صدا بزن.';
// صدای زنانهٔ گرم‌تر برای نوا (واریانت +f3 موتور فارسی espeak-ng).
const TTS_VOICE = 'fa+f3';
const TTS_SPEED = '150';
const TTS_PITCH = '58';
// یک WAV ساکت و کوتاه برای بازکردن قفل پخش صدا در همان لحظهٔ لمس کاربر (مخصوصاً iOS).
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=';

let offlineTtsFactory = null;
let offlineTtsFactoryPromise = null;
let offlineWasmPromise = null;
let offlineWasmReady = false;
let offlineAudioContext = null;
let offlineSource = null;
let offlineAudioEl = null;
let offlineAudioUnlocked = false;
let offlineSpeechCache = new Map();

function normalizeSpeechText(text) {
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

function refreshSpeechVoices() {
  if (!window.speechSynthesis) return [];
  try {
    speechVoices = window.speechSynthesis.getVoices() || [];
  } catch {
    speechVoices = [];
  }
  return speechVoices;
}

if (window.speechSynthesis) {
  refreshSpeechVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshSpeechVoices);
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
    if (offlineAudioContext && offlineAudioContext.state === 'suspended') offlineAudioContext.resume();
  } catch {
    /* پشتیبانی نمی‌شود */
  }
  // عنصر Audio را هم با یک فایل ساکت در همان لمس باز می‌کنیم تا پخش بعدی (بعد از آماده‌شدن صدا) مسدود نشود.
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
  const [factory, wasmBinary] = await Promise.all([loadOfflineTtsFactory(), loadOfflineWasm()]);
  const spoken = normalizeSpeechText(text);
  const espeak = await factory({
    wasmBinary,
    arguments: ['-v', TTS_VOICE, '-s', TTS_SPEED, '-p', TTS_PITCH, '-w', '/nava.wav', spoken],
    print: () => {},
    printErr: () => {}
  });
  return espeak.FS.readFile('/nava.wav');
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
  loadOfflineTtsFactory().catch(() => {});
  loadOfflineWasm().catch(() => {});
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

function speechVoiceCandidates() {
  // هر بار فهرست را تازه می‌خوانیم تا اگر کاربر بعداً صدای فارسی نصب کرد، همان لحظه دیده شود.
  const voices = refreshSpeechVoices();
  const isFa = (voice) => /^fa([-_]|$)/i.test(voice.lang || '') || /persian|farsi|فارسی/i.test(voice.name || '');
  const isLocal = (voice) => voice.localService !== false;
  const isWarm = (voice) => /dilara|hoda|maryam|mahsa|female|natural|زن|دختر/i.test(voice.name || '');
  const local = voices.filter((voice) => isFa(voice) && isLocal(voice));
  const remote = voices.filter((voice) => isFa(voice) && !isLocal(voice));
  // فقط صدای فارسی؛ صدای انگلیسی متن فارسی را نامفهوم می‌خواند، پس هرگز به آن برنمی‌گردیم.
  // صدای آفلاینِ خود دستگاه اول است؛ صدای آنلاین (مثل Google فارسی) در ایران ممکن است بی‌صدا شکست بخورد، پس آخر می‌آید.
  // در هر گروه، صداهای زنانه/طبیعی‌تر اول امتحان می‌شوند.
  return [...local.filter(isWarm), ...local.filter((voice) => !isWarm(voice)), ...remote.filter(isWarm), ...remote.filter((voice) => !isWarm(voice))];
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
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* پشتیبانی نمی‌شود */
  }
  stopOfflineSpeech();
  voiceMode?.classList.remove('is-speaking');
  speakingMessage?.classList.remove('is-speaking', 'is-loading');
  if (speakingMessage) speakingMessage.title = 'شنیدن پاسخ نوا';
  speakingMessage?.setAttribute('aria-pressed', 'false');
  speakingMessage = undefined;
}

function speakMessage(button, text) {
  const synth = window.speechSynthesis;
  const Utterance = window.SpeechSynthesisUtterance;
  if (!synth || !Utterance) {
    window.aynShowError?.('این مرورگر خواندن پیام با صدا را پشتیبانی نمی‌کند. با کروم یا فایرفاکس امتحان کن.');
    return;
  }

  const active = synth.speaking || synth.pending || Boolean(speakingMessage);
  if (speakingMessage === button && active) {
    stopSpeaking();
    return;
  }

  const previousActive = active;
  // مهم: وقتی چیزی در حال پخش نیست cancel صدا نزن؛ در کروم cancel و speak پشت‌سرهم باعث می‌شود جملهٔ تازه بی‌صدا نادیده گرفته شود.
  if (previousActive) stopSpeaking();
  // صدای داخلی فارسی هم ممکن است لازم شود؛ پس زمینهٔ صدای مرورگر را همین لحظهٔ لمس آزاد می‌کنیم.
  unlockOfflineAudio();
  speechRun += 1;
  const run = speechRun;

  const chunks = splitForSpeech(text);
  if (!chunks.length) return;

  speakingMessage = button;
  if (voiceModeEnabled && !voiceMode.hidden) voiceMode.classList.add('is-speaking');
  button.classList.add('is-speaking');
  button.setAttribute('aria-pressed', 'true');

  let voices = speechVoiceCandidates();
  let maxVoiceTries = Math.max(1, Math.min(voices.length, 4));
  let voiceIndex = 0;
  let index = 0;
  let startTimer = 0;

  const clearStartTimer = () => {
    window.clearTimeout(startTimer);
    startTimer = 0;
  };

  const finish = (withError = false) => {
    if (run !== speechRun) return;
    clearStartTimer();
    stopSpeaking();
    if (voiceModeEnabled && !voiceMode.hidden) voiceModeStatus.textContent = 'برای پیام بعدی، دایرهٔ آبی را لمس کن.';
    if (withError) {
      window.aynShowError?.(SPEECH_FAILED_MESSAGE);
    }
  };

  // با موتور فارسیِ داخلی می‌خوانیم؛ نه با صدای انگلیسی.
  const startOffline = () => {
    if (run !== speechRun) return;
    // اگر بار اول است و دانلود کمی طول می‌کشد، به کاربر خبر می‌دهیم که چیزی خراب نشده.
    const cached = offlineSpeechCache.get(normalizeSpeechText(chunks.join(' ')));
    if (!cached || !offlineWasmReady) button.classList.add('is-loading');
    button.title = 'در حال آماده‌سازی صدا…';
    const noticeTimer = window.setTimeout(() => {
      if (run !== speechRun) return;
      window.aynShowError?.(offlineWasmReady ? TTS_PREPARING_MESSAGE : TTS_FIRST_LOAD_MESSAGE);
    }, 350);
    if (voiceModeEnabled && !voiceMode.hidden) voiceModeStatus.textContent = 'نوا در حال آماده‌سازی صدا…';

    // اول با عنصر Audio پخش می‌کنیم (پایدارتر روی موبایل و iOS)؛ اگر مسدود شد، با WebAudio.
    const playWithWebAudio = (wav) => {
      if (run !== speechRun) return;
      unlockOfflineAudio();
      const context = offlineAudioContext;
      if (!context) throw new Error('audio-context');
      const data = wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength);
      return decodeWavBuffer(context, data).then((buffer) => {
        if (run !== speechRun) return;
        stopOfflineSpeech();
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        offlineSource = source;
        source.onended = () => {
          if (offlineSource === source) offlineSource = null;
          if (run !== speechRun) return;
          finish();
        };
        const startSource = () => {
          if (run !== speechRun || offlineSource !== source) return;
          try {
            source.start(0);
          } catch {
            finish(true);
          }
        };
        if (context.state === 'suspended') {
          Promise.resolve(context.resume()).then(startSource, startSource);
        } else {
          startSource();
        }
      });
    };

    const playWav = (wav) => {
      if (run !== speechRun) return;
      button.classList.remove('is-loading');
      button.title = 'شنیدن پاسخ نوا';
      const el = getOfflineAudioEl();
      if (!el) return playWithWebAudio(wav);
      let url = '';
      try {
        url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
      } catch {
        return playWithWebAudio(wav);
      }
      const cleanup = () => {
        if (url) {
          try { URL.revokeObjectURL(url); } catch { /* ok */ }
          url = '';
        }
      };
      el.onended = () => {
        cleanup();
        if (run !== speechRun) return;
        finish();
      };
      el.onerror = () => {
        cleanup();
        if (run !== speechRun) return;
        playWithWebAudio(wav)?.catch?.(() => finish(true));
      };
      try {
        el.src = url;
        const played = el.play();
        if (played && played.catch) {
          played.catch(() => {
            cleanup();
            if (run !== speechRun) return;
            playWithWebAudio(wav)?.catch?.(() => finish(true));
          });
        }
      } catch {
        cleanup();
        playWithWebAudio(wav)?.catch?.(() => finish(true));
      }
    };

    prepareOfflineSpeech(chunks.join(' '))
      .then((wav) => {
        window.clearTimeout(noticeTimer);
        if (run !== speechRun) return;
        playWav(wav);
      })
      .catch(() => {
        window.clearTimeout(noticeTimer);
        if (run !== speechRun) return;
        button.classList.remove('is-loading');
        button.title = 'شنیدن پاسخ نوا';
        finish(true);
      });
  };

  const speakNext = () => {
    if (run !== speechRun) return;
    if (index >= chunks.length) {
      finish();
      return;
    }
    // بدون صدای فارسی هرگز speak نمی‌کنیم؛ وگرنه مرورگر متن فارسی را با صدای انگلیسیِ پیش‌فرض نامفهوم می‌خواند.
    if (!voices.length) {
      startOffline();
      return;
    }

    const voice = voices[voiceIndex] || null;
    const utterance = new Utterance(chunks[index]);
    utterance.lang = 'fa-IR';
    if (voice) {
      try {
        utterance.voice = voice;
        utterance.lang = voice.lang || 'fa-IR';
      } catch {
        /* با صدای پیش‌فرض خوانده می‌شود */
      }
    }
    utterance.rate = 0.95;
    try {
      utterance.pitch = 1.05;
    } catch {
      /* پشتیبانی نمی‌شود */
    }

    let attemptStarted = false;
    let startedAt = 0;

    const retryWithNextVoice = () => {
      if (run !== speechRun) return;
      clearStartTimer();
      // همین تکه را با صدای بعدی امتحان می‌کنیم؛ صدای آنلاین یا ناسازگار ممکن است بی‌صدا شکست بخورد.
      if (voiceIndex + 1 < maxVoiceTries) {
        voiceIndex += 1;
        window.setTimeout(speakNext, 150);
      } else {
        // هیچ صدای دستگاه جواب نداد؛ با موتور فارسیِ داخلی می‌خوانیم.
        startOffline();
      }
    };

    utterance.onstart = () => {
      if (run !== speechRun) return;
      attemptStarted = true;
      startedAt = Date.now();
      clearStartTimer();
    };
    utterance.onend = () => {
      if (run !== speechRun) return;
      clearStartTimer();
      // بعضی مرورگرها وقتی صدا واقعاً پخش نمی‌شود، بی‌صدا و فوری «پایان» را اعلام می‌کنند؛
      // حتی اگر onstart هم داده باشند (مثلاً موتور صوتی سیستم خراب باشد). این را شکست حساب می‌کنیم
      // تا نوا با صدای بعدی یا موتور فارسیِ داخلی بخواند، نه اینکه ساکت بماند.
      const elapsed = Date.now() - (attemptStarted ? startedAt : spokenAt);
      if (chunks[index].length > 12 && elapsed < 200) {
        retryWithNextVoice();
        return;
      }
      index += 1;
      speakNext();
    };
    utterance.onerror = (event) => {
      if (run !== speechRun) return;
      const reason = event?.error || '';
      if (reason === 'canceled' || reason === 'interrupted') return;
      retryWithNextVoice();
    };

    const spokenAt = Date.now();
    try {
      if (synth.paused) synth.resume();
      startTimer = window.setTimeout(() => {
        if (run !== speechRun || attemptStarted) return;
        // صدا در زمان معقول شروع نشد؛ فهرست صداها را تازه می‌کنیم و با صدای بعدی دوباره امتحان می‌کنیم.
        const fresh = speechVoiceCandidates();
        if (fresh.length && fresh.length !== voices.length) {
          voices = fresh;
          maxVoiceTries = Math.max(1, Math.min(voices.length, 4));
          voiceIndex = -1; // تا این تکه با اولین صدای تازه هم امتحان شود
        }
        try {
          synth.cancel();
        } catch {
          /* پشتیبانی نمی‌شود */
        }
        retryWithNextVoice();
      }, 3000);
      synth.speak(utterance);
    } catch {
      clearStartTimer();
      retryWithNextVoice();
    }
  };

  // مهم (مخصوصاً iOS): speak باید همان لحظهٔ لمس صدا زده شود، وگرنه مرورگر اجازهٔ پخش صدا نمی‌دهد.
  // پس اگر صدای فارسی از قبل در فهرست هست بی‌درنگ شروع می‌کنیم.
  const start = () => {
    if (run !== speechRun) return;
    voices = speechVoiceCandidates();
    maxVoiceTries = Math.max(1, Math.min(voices.length, 4));
    // صدای فارسی روی این دستگاه نیست؛ مستقیم با موتور فارسیِ داخلی می‌خوانیم.
    if (!voices.length) {
      startOffline();
      return;
    }
    if (previousActive) window.setTimeout(speakNext, 90);
    else speakNext();
  };

  if (voices.length) {
    start();
    return;
  }
  // فقط اگر فهرست صداها هنوز خالی است (کروم دسکتاپ در لحظهٔ اول) کوتاه صبر می‌کنیم تا voiceschanged برسد.
  let waitTimer = 0;
  const onVoices = () => {
    window.clearTimeout(waitTimer);
    try {
      synth.removeEventListener?.('voiceschanged', onVoices);
    } catch {
      /* پشتیبانی نمی‌شود */
    }
    refreshSpeechVoices();
    start();
  };
  try {
    synth.addEventListener?.('voiceschanged', onVoices);
  } catch {
    /* پشتیبانی نمی‌شود */
  }
  waitTimer = window.setTimeout(() => {
    try {
      synth.removeEventListener?.('voiceschanged', onVoices);
    } catch {
      /* پشتیبانی نمی‌شود */
    }
    start();
  }, 1200);
}

// با اولین لمس/کلید کاربر، موتور فارسی را در پس‌زمینه آماده می‌کنیم تا اولین کلیک روی بلندگو معطل نماند.
let offlinePrimed = false;
function primeOfflineOnce() {
  if (offlinePrimed) return;
  offlinePrimed = true;
  unlockOfflineAudio();
  prefetchOfflineTts();
}
['pointerdown', 'keydown', 'touchstart'].forEach((type) => {
  window.addEventListener(type, primeOfflineOnce, { once: true, passive: true });
});

function addVoiceOutput(message, text) {
  message.textContent = text;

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
  // پاسخ را همان لحظه در پس‌زمینه آماده می‌کنیم تا اولین لمس دکمهٔ صدا فوری پخش شود.
  if (!window.speechSynthesis || !speechVoiceCandidates().length) {
    prepareOfflineSpeech(text).catch(() => {});
  }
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

function setOrbState(listening) {
  voiceOrbButton.textContent = listening ? 'پایان گفت‌وگو' : 'شروع گفت‌وگو';
  voiceOrbButton.classList.toggle('is-listening', listening);
}

function resetVoiceTranscript() {
  voiceTranscript = '';
  voiceInterim = '';
  if (voiceModeTranscript) {
    voiceModeTranscript.textContent = '';
    voiceModeTranscript.hidden = true;
  }
}

function openVoiceMode() {
  voiceModeEnabled = true;
  voiceFinishing = false;
  voiceMode.hidden = false;
  resetVoiceTranscript();
  setOrbState(false);
  voiceModeStatus.textContent = 'برای شروع، دکمهٔ پایین را بزن.';
}

function closeVoiceMode() {
  window.clearTimeout(voiceFinishTimer);
  voiceFinishTimer = 0;
  voiceFinishing = false;
  voiceModeEnabled = false;
  voiceListening = false;
  try {
    recognition?.stop();
  } catch {
    /* already stopped */
  }
  hideRecording();
  voiceMode.classList.remove('is-listening');
  stopSpeaking();
  voiceMode.hidden = true;
  setOrbState(false);
  resetVoiceTranscript();
}

function startVoiceMode() {
  if (!recognition) {
    voiceModeStatus.textContent = 'گفت‌وگوی صوتی در این مرورگر پشتیبانی نمی‌شود.';
    return;
  }
  window.clearTimeout(voiceFinishTimer);
  voiceFinishTimer = 0;
  voiceFinishing = false;
  resetVoiceTranscript();
  voiceListening = true;
  voiceModeStatus.textContent = 'حرف بزن؛ هر چه بگویی همین‌جا نوشته می‌شود.';
  setOrbState(true);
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

function commitSpokenText() {
  voiceFinishing = false;
  const text = spokenText();

  if (!text) {
    voiceModeStatus.textContent = 'چیزی نشنیدم؛ دوباره «شروع گفت‌وگو» را بزن.';
    resetVoiceTranscript();
    return;
  }

  resetVoiceTranscript();
  voiceModeStatus.textContent = 'برای شروع، دکمهٔ پایین را بزن.';
  input.value = text;
  form.requestSubmit();
}

function endVoiceMode() {
  voiceListening = false;
  setOrbState(false);
  voiceMode.classList.remove('is-listening');
  hideRecording();

  // از حالت گفت‌وگوی صوتی خارج می‌شویم؛ متن داخل چت اصلی می‌رود.
  voiceMode.hidden = true;
  voiceModeEnabled = false;
  voiceFinishing = true;

  try {
    recognition?.stop();
  } catch {
    /* already stopped */
  }

  // کمی صبر می‌کنیم تا آخرین نتیجهٔ تشخیص برسد، بعد متن را به چت اصلی می‌فرستیم.
  window.clearTimeout(voiceFinishTimer);
  voiceFinishTimer = window.setTimeout(commitSpokenText, 280);
}

voiceModeToggle.addEventListener('click', openVoiceMode);
voiceModeClose.addEventListener('click', closeVoiceMode);
voiceOrbButton.addEventListener('click', () => {
  if (voiceListening) {
    endVoiceMode();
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
    if (voiceFinishing) return;
    voiceInterim = '';
    voiceInput.classList.add('is-listening');
    showRecording();
    voiceInput.setAttribute('aria-pressed', 'true');
    voiceInput.title = 'پایان گفتن پیام';
    if (voiceModeEnabled) {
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

    if (voiceFinishing) return;

    if (voiceModeEnabled) {
      if (voiceModeTranscript) {
        voiceModeTranscript.hidden = !live;
        voiceModeTranscript.textContent = live;
      }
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
      voiceListening = false;
      setOrbState(false);
      voiceMode.classList.remove('is-listening');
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

    // در حالت گفت‌وگوی صوتی تا وقتی کاربر «پایان گفت‌وگو» را نزده، دوباره گوش می‌دهیم.
    if (voiceModeEnabled && voiceListening) {
      window.setTimeout(() => {
        if (!voiceModeEnabled || !voiceListening) return;
        try {
          recognition.start();
        } catch {
          /* در حال اجراست */
        }
      }, 260);
      return;
    }

    hideRecording();
    voiceMode.classList.remove('is-listening');
    if (voiceModeEnabled) voiceModeStatus.textContent = 'برای شروع، دکمهٔ پایین را بزن.';
  };
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;

  stopSpeaking();
  appendMessage(text, 'user');
  input.value = '';
  input.disabled = true;
  voiceInput.disabled = true;
  submitButton.disabled = true;
  const pendingReply = appendMessage('نوا در حال فکرکردن است…', 'assistant pending');

  try {
    const brain = window.NavaBrain;
    const local = brain ? brain.answer(text, name) : null;
    let reply = local && local.confident ? local.reply : '';

    if (!reply) {
      // سؤال خارج از دانش‌نامه است: اول از سرور (مدل زبانی) می‌پرسیم و اگر در دسترس نبود،
      // نوا با دانش خودش جواب می‌دهد تا چت هرگز بی‌جواب نماند.
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 15000);
      try {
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

    const replyVoiceButton = addVoiceOutput(pendingReply, reply);
    if (voiceModeEnabled) {
      voiceModeStatus.textContent = 'نوا در حال صحبت است…';
      speakMessage(replyVoiceButton, reply);
    }
  } catch (error) {
    const network = /Failed to fetch|NetworkError|Load failed|fetch/i.test(String(error?.message || ''));
    pendingReply.textContent = network
      ? 'ارتباط با نوا برقرار نشد؛ اینترنتت را بررسی کن و دوباره تلاش کن.'
      : (error?.message || 'ارتباط با نوا برقرار نشد. دوباره تلاش کن.');
    pendingReply.classList.add('error');
  } finally {
    input.disabled = false;
    voiceInput.disabled = !SpeechRecognition;
    submitButton.disabled = false;
    input.focus();
  }
});
