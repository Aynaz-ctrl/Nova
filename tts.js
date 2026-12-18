// صدای نوا در سمت سرور: تبدیل متن پاسخ‌های نوا به گفتار فارسیِ طبیعی.
// یک کارگر پایتون (deploy/nava-tts-worker.py) مدل عصبی Piper را یک‌بار در حافظه
// بارگذاری می‌کند و درخواست‌ها را یکی‌یکی و با کش پاسخ می‌دهد.
const { spawn } = require('node:child_process');
const path = require('node:path');
const { createHash } = require('node:crypto');
const NavaSpeech = require('./nava-speech.js');

const pythonBin = process.env.NAVA_TTS_PYTHON || '/opt/nova-tts/venv/bin/python';
const workerScript = process.env.NAVA_TTS_WORKER || path.join(__dirname, 'deploy', 'nava-tts-worker.py');
const modelPath = process.env.NAVA_TTS_MODEL || '/opt/nova-tts/voices/fa_IR-magnoliasis-medium.onnx';
// نرخ طبیعی گفتار؛ پیش‌تر عمداً کند ساخته می‌شد تا در مرورگر تند شود و صدای باریک‌تر
// (بچگانه‌تر) بدهد. حالا همان نرخ طبیعی است و در مرورگر اندکی بم‌تر پخش می‌شود.
const lengthScale = Number(process.env.NAVA_TTS_LENGTH_SCALE) || 1.0;
const requestTimeoutMs = Number(process.env.NAVA_TTS_TIMEOUT_MS) || 30000;
const maxCacheEntries = 100;

const cache = new Map();
const pending = new Map();
let worker = null;
let workerBuffer = '';
let workerStderr = '';
let nextId = 1;
let queue = Promise.resolve();

function failAllPending(error) {
  for (const item of pending.values()) {
    clearTimeout(item.timer);
    item.reject(error);
  }
  pending.clear();
}

function handleWorkerLine(line) {
  let message = null;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  if (!message || message.ready) return;
  const item = pending.get(message.id);
  if (!item) return;
  pending.delete(message.id);
  clearTimeout(item.timer);
  if (message.error || !message.pcm) {
    item.reject(new Error(message.error || 'tts-empty'));
    return;
  }
  item.resolve({ pcm: Buffer.from(message.pcm, 'base64'), sampleRate: Number(message.sampleRate) || 22050 });
}

function ensureWorker() {
  if (worker && worker.exitCode === null && !worker.killed) return worker;
  workerBuffer = '';
  workerStderr = '';
  const child = spawn(pythonBin, [workerScript, modelPath, String(lengthScale)], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONUNBUFFERED: '1', OMP_NUM_THREADS: '1' }
  });
  worker = child;
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    workerBuffer += chunk;
    let index = workerBuffer.indexOf('\n');
    while (index >= 0) {
      const line = workerBuffer.slice(0, index).trim();
      workerBuffer = workerBuffer.slice(index + 1);
      if (line) handleWorkerLine(line);
      index = workerBuffer.indexOf('\n');
    }
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    workerStderr = (workerStderr + chunk).slice(-2000);
  });
  const onDown = (error) => {
    if (worker === child) {
      worker = null;
      workerBuffer = '';
      failAllPending(error || new Error('tts-worker-down'));
    }
  };
  child.on('error', onDown);
  child.on('exit', () => onDown(new Error('tts-worker-exit')));
  child.stdin.on('error', () => {});
  return child;
}

function requestWorker(text) {
  return new Promise((resolve, reject) => {
    const id = nextId;
    nextId += 1;
    let child = null;
    try {
      child = ensureWorker();
    } catch (error) {
      reject(error);
      return;
    }
    const timer = setTimeout(() => {
      if (!pending.has(id)) return;
      pending.delete(id);
      reject(new Error('tts-timeout'));
      // کارگر گیرکرده را می‌بندیم تا درخواست بعدی از نو شروع کند.
      try {
        if (worker === child) worker = null;
        child.kill('SIGKILL');
      } catch {
        /* workers may already be gone */
      }
    }, requestTimeoutMs);
    pending.set(id, { resolve, reject, timer });
    try {
      child.stdin.write(`${JSON.stringify({ id, text })}\n`);
    } catch (error) {
      pending.delete(id);
      clearTimeout(timer);
      reject(error);
    }
  });
}

function wavFromPcm(pcm, sampleRate) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function synthesizeSpeech(text) {
  const spoken = NavaSpeech.text(text);
  if (!spoken) {
    const error = new Error('empty-text');
    error.code = 'EMPTY_TEXT';
    throw error;
  }
  const key = createHash('sha1').update(spoken).digest('hex');
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  // درخواست‌ها پشت سر هم اجرا می‌شوند؛ سرور یک هستهٔ پردازشی دارد.
  const run = queue.then(() => requestWorker(spoken));
  queue = run.catch(() => {});
  const { pcm, sampleRate } = await run;
  const wav = wavFromPcm(pcm, sampleRate);
  cache.set(key, wav);
  while (cache.size > maxCacheEntries) cache.delete(cache.keys().next().value);
  return wav;
}

function stopSpeechWorker() {
  const child = worker;
  worker = null;
  failAllPending(new Error('tts-stopped'));
  if (!child) return;
  try {
    child.stdin.end();
    child.kill('SIGTERM');
  } catch {
    /* already stopped */
  }
}

module.exports = { synthesizeSpeech, stopSpeechWorker };
