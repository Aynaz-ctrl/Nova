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
let voiceModeEnabled = false;
let recognition;
let speakingMessage;

function stopSpeaking() {
  window.speechSynthesis?.cancel();
  voiceMode.classList.remove('is-speaking');
  speakingMessage?.classList.remove('is-speaking');
  speakingMessage?.setAttribute('aria-pressed', 'false');
  speakingMessage = undefined;
}

function speakMessage(button, text) {
  if (!window.speechSynthesis) return;
  if (speakingMessage === button) {
    stopSpeaking();
    return;
  }

  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'fa-IR';
  utterance.rate = 0.92;
  speakingMessage = button;
  if (voiceModeEnabled && !voiceMode.hidden) voiceMode.classList.add('is-speaking');
  button.classList.add('is-speaking');
  button.setAttribute('aria-pressed', 'true');
  utterance.onend = utterance.onerror = () => {
    if (speakingMessage === button) {
      stopSpeaking();
      if (voiceModeEnabled) voiceModeStatus.textContent = 'برای پیام بعدی، دایرهٔ آبی را لمس کن.';
    }
  };
  window.speechSynthesis.speak(utterance);
}

function addVoiceOutput(message, text) {
  message.textContent = text;
  if (!window.speechSynthesis) return;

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

function openVoiceMode() {
  voiceModeEnabled = true;
  voiceMode.hidden = false;
  voiceModeStatus.textContent = 'برای شروع، دایرهٔ آبی را لمس کن.';
}

function closeVoiceMode() {
  voiceModeEnabled = false;
  recognition?.stop();
  stopSpeaking();
  voiceMode.hidden = true;
}

voiceModeToggle.addEventListener('click', openVoiceMode);
voiceModeClose.addEventListener('click', closeVoiceMode);
voiceOrbButton.addEventListener('click', () => {
  if (!recognition) {
    voiceModeStatus.textContent = 'گفت‌وگوی صوتی در این مرورگر پشتیبانی نمی‌شود.';
    return;
  }
  recognition.start();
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
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  voiceInput.addEventListener('click', () => {
    if (voiceInput.classList.contains('is-listening')) {
      recognition.stop();
      return;
    }
    recognition.start();
  });

  recognition.onstart = () => {
    voiceInput.classList.add('is-listening');
    showRecording();
    if (voiceModeEnabled) {
      voiceMode.classList.add('is-listening');
      voiceModeStatus.textContent = 'دارم گوش می‌دهم…';
    }
    voiceInput.setAttribute('aria-pressed', 'true');
    voiceInput.title = 'پایان گفتن پیام';
  };
  recognition.onresult = (event) => {
    input.value = event.results[0][0].transcript.trim();
    if (voiceModeEnabled) form.requestSubmit();
    else input.focus();
  };
  recognition.onerror = () => {
    hideRecording();
    input.placeholder = 'صدا دریافت نشد؛ دوباره تلاش کن.';
  };
  recognition.onend = () => {
    hideRecording();
    voiceInput.classList.remove('is-listening');
    voiceMode.classList.remove('is-listening');
    if (voiceModeEnabled) voiceModeStatus.textContent = 'نوا در حال پاسخ‌دادن است…';
    voiceInput.setAttribute('aria-pressed', 'false');
    voiceInput.title = 'گفتن پیام با صدا';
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
    const response = await fetch(aynApi('/api/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, name, learnerId: localStorage.getItem(learnerKey) })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'پاسخی دریافت نشد.');
    localStorage.setItem(learnerKey, data.learnerId);
    const replyVoiceButton = addVoiceOutput(pendingReply, data.reply);
    if (voiceModeEnabled) {
      voiceModeStatus.textContent = 'نوا در حال صحبت است…';
      speakMessage(replyVoiceButton, data.reply);
    }
  } catch (error) {
    pendingReply.textContent = error.message || 'ارتباط با نوا برقرار نشد. دوباره تلاش کن.';
    pendingReply.classList.add('error');
  } finally {
    input.disabled = false;
    voiceInput.disabled = !SpeechRecognition;
    submitButton.disabled = false;
    input.focus();
  }
});
