const name = localStorage.getItem('aynovaFirstName') || 'دوست من';
const learnerKey = 'aynovaLearnerId';
document.querySelector('#student-name').textContent = name;
const form = document.querySelector('#chat-form');
const input = document.querySelector('#chat-input');
const messages = document.querySelector('#chat-messages');
const submitButton = form.querySelector('[type="submit"]');
const voiceInput = document.querySelector('#voice-input');
let speakingMessage;

function stopSpeaking() {
  window.speechSynthesis?.cancel();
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
  button.classList.add('is-speaking');
  button.setAttribute('aria-pressed', 'true');
  utterance.onend = utterance.onerror = () => {
    if (speakingMessage === button) stopSpeaking();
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
}

function appendMessage(text, type) {
  const message = document.createElement('p');
  message.className = `message ${type}`;
  message.textContent = text;
  messages.append(message);
  message.scrollIntoView({ block: 'nearest' });
  return message;
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SpeechRecognition) {
  voiceInput.disabled = true;
  voiceInput.title = 'گفتن پیام با صدا در این مرورگر پشتیبانی نمی‌شود';
} else {
  const recognition = new SpeechRecognition();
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
    voiceInput.setAttribute('aria-pressed', 'true');
    voiceInput.title = 'پایان گفتن پیام';
  };
  recognition.onresult = (event) => {
    input.value = event.results[0][0].transcript.trim();
    input.focus();
  };
  recognition.onerror = () => {
    input.placeholder = 'صدا دریافت نشد؛ دوباره تلاش کن.';
  };
  recognition.onend = () => {
    voiceInput.classList.remove('is-listening');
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
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, name, learnerId: localStorage.getItem(learnerKey) })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'پاسخی دریافت نشد.');
    localStorage.setItem(learnerKey, data.learnerId);
    addVoiceOutput(pendingReply, data.reply);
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
