const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { addFeedback, addMessage, addQuestion, adminOverview, createPaymentRequest, dataDirectory, deleteOnlineClass, deletePaymentRequest, findLearner, getLearner, latestPaymentForLearner, listOnlineClasses, listPaymentRequests, purchaseRoomItem, roomConfig, roomFor, saveOnlineClass, saveProgress, saveRoom, saveRoomConfig, setLearnerAccess, updatePaymentRequest, upsertLearner, weeklyLeaders } = require('./database');
const { generateReply } = require('./ai-client');
const NavaBrain = require('./nava-brain.js');
const { synthesizeSpeech, stopSpeechWorker } = require('./tts.js');

const port = Number(process.env.PORT) || 3000;
const publicDirectory = __dirname;
const maxMessageLength = 600;
// ویدئوهای ضبط‌شدهٔ کلاس‌ها در همین پوشه ذخیره و از نشانی /uploads/classes/... سرو می‌شوند.
const classUploadDirectory = process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : path.join(publicDirectory, 'uploads', 'classes');
const maxClassVideoBytes = 300 * 1024 * 1024;
const classVideoTypes = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/ogg': '.ogv',
  'video/quicktime': '.mov',
  'video/x-m4v': '.m4v'
};
// اسکرین‌شات‌های پرداخت کارت‌به‌کارت کنار دیتابیس (DATA_DIR) ذخیره می‌شوند تا
// جدا از کد برنامه بمانند و با استقرار تازه پاک نشوند.
const paymentUploadDirectory = path.join(dataDirectory, 'uploads', 'payments');
const maxPaymentImageBytes = 8 * 1024 * 1024;
const paymentImageTypes = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};

// دامنه‌هایی که اجازه دارند از مرورگر به این API وصل شوند.
// پیش‌فرض: سایت گیت‌هاب. دامنهٔ دیگر را با ALLOWED_ORIGINS و جدا‌شده با کاما اضافه کنید.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'https://www.novalearnai.ir,https://novalearnai.ir,https://aynaz-ctrl.github.io,http://localhost:3000,http://127.0.0.1:3000')
  .split(',')
  .map((item) => item.trim().replace(/\/+$/, ''))
  .filter(Boolean);

function applyCors(request, response) {
  const origin = request.headers.origin;
  if (!origin) return;
  const allowed = allowedOrigins.includes(origin);
  if (allowed) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    response.setHeader('Access-Control-Max-Age', '86400');
  }
}

function replyFor(message, name) {
  // نوا از دانش‌نامهٔ کامل دوره جواب می‌دهد؛ حتی بدون مدل زبانی یا اینترنت.
  return NavaBrain.answer(message, name).reply;
}

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    let settled = false;
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      if (settled) return;
      body += chunk;
      if (body.length > 4096) {
        settled = true;
        // بقیهٔ بدنهٔ درخواست خوانده و دور ریخته می‌شود تا مشتری پاسخ ۴۱۳ را دریافت کند.
        request.resume();
        reject(new Error('too-large'));
      }
    });
    request.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('invalid-json'));
      }
    });
    request.on('error', (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
  });
}

function learnerId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9-]{10,80}$/.test(value) ? value : randomUUID();
}

// بارگذاری مستقیم فایل ویدئوی کلاس؛ فایل با نام تصادفی ذخیره می‌شود تا نام اصلی
// کاربر مسیر ذخیره را تعیین نکند و فقط فرمت‌های ویدئویی شناخته‌شده پذیرفته شوند.
function receiveClassVideo(request, response) {
  return new Promise((resolve) => {
    const contentType = String(request.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const extension = classVideoTypes[contentType];
    if (!extension) {
      request.resume();
      sendJson(response, 415, { error: 'فقط فایل ویدئویی MP4، WebM، OGG یا MOV پذیرفته می‌شود.' });
      resolve();
      return;
    }
    const declaredSize = Number(request.headers['content-length']);
    if (Number.isFinite(declaredSize) && declaredSize > maxClassVideoBytes) {
      request.resume();
      sendJson(response, 413, { error: 'حجم ویدئو بیش از حد مجاز است؛ حداکثر ۳۰۰ مگابایت.' });
      resolve();
      return;
    }

    const fileName = `${randomUUID()}${extension}`;
    const finalPath = path.join(classUploadDirectory, fileName);
    const temporaryPath = `${finalPath}.part`;
    let received = 0;
    let finished = false;
    let writable;

    const fail = (status, message) => {
      if (finished) return;
      finished = true;
      if (writable) {
        request.unpipe(writable);
        writable.destroy();
      } else {
        request.resume();
      }
      fs.rm(temporaryPath, { force: true }, () => {});
      if (!response.headersSent) sendJson(response, status, { error: message });
      resolve();
    };

    try {
      fs.mkdirSync(classUploadDirectory, { recursive: true });
      writable = fs.createWriteStream(temporaryPath);
    } catch {
      request.resume();
      sendJson(response, 500, { error: 'ذخیرهٔ ویدئو روی سرور ممکن نشد.' });
      resolve();
      return;
    }

    request.on('data', (chunk) => {
      received += chunk.length;
      if (received > maxClassVideoBytes) fail(413, 'حجم ویدئو بیش از حد مجاز است؛ حداکثر ۳۰۰ مگابایت.');
    });
    request.on('aborted', () => fail(400, 'بارگذاری ویدئو نیمه‌کاره ماند.'));
    request.on('error', () => fail(400, 'بارگذاری ویدئو انجام نشد.'));
    writable.on('error', () => fail(500, 'ذخیرهٔ ویدئو روی سرور ممکن نشد.'));
    writable.on('finish', () => {
      if (finished) return;
      if (!received) {
        finished = true;
        fs.rm(temporaryPath, { force: true }, () => {});
        sendJson(response, 400, { error: 'فایلی فرستاده نشد.' });
        resolve();
        return;
      }
      finished = true;
      fs.rename(temporaryPath, finalPath, (error) => {
        if (error) {
          fs.rm(temporaryPath, { force: true }, () => {});
          sendJson(response, 500, { error: 'ذخیرهٔ ویدئو روی سرور ممکن نشد.' });
          resolve();
          return;
        }
        sendJson(response, 201, { url: `/uploads/classes/${fileName}`, size: received });
        resolve();
      });
    });

    request.pipe(writable);
  });
}

// امضای ابتدای فایل تصویری را بررسی می‌کنیم تا فایل غیرتصویری با پسوند تصویر ذخیره نشود.
function matchesImageSignature(buffer, extension) {
  if (extension === '.jpg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (extension === '.png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (extension === '.webp') {
    return buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  }
  return false;
}

// بارگذاری اسکرین‌شات پرداخت (JPG/PNG/WebP تا ۸ مگابایت) با نام تصادفی در پوشهٔ داده.
function receivePaymentImage(request, response) {
  return new Promise((resolve) => {
    const contentType = String(request.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const extension = paymentImageTypes[contentType];
    if (!extension) {
      request.resume();
      sendJson(response, 415, { error: 'فقط تصویر JPG، PNG یا WebP پذیرفته می‌شود.' });
      resolve();
      return;
    }
    const declaredSize = Number(request.headers['content-length']);
    if (Number.isFinite(declaredSize) && declaredSize > maxPaymentImageBytes) {
      request.resume();
      sendJson(response, 413, { error: 'حجم تصویر بیش از حد مجاز است؛ حداکثر ۸ مگابایت.' });
      resolve();
      return;
    }

    const fileName = `${randomUUID()}${extension}`;
    const finalPath = path.join(paymentUploadDirectory, fileName);
    const temporaryPath = `${finalPath}.part`;
    let received = 0;
    let finished = false;
    let writable;

    const fail = (status, message) => {
      if (finished) return;
      finished = true;
      if (writable) {
        request.unpipe(writable);
        writable.destroy();
      } else {
        request.resume();
      }
      fs.rm(temporaryPath, { force: true }, () => {});
      if (!response.headersSent) sendJson(response, status, { error: message });
      resolve();
    };

    try {
      fs.mkdirSync(paymentUploadDirectory, { recursive: true });
      writable = fs.createWriteStream(temporaryPath);
    } catch {
      request.resume();
      sendJson(response, 500, { error: 'ذخیرهٔ تصویر روی سرور ممکن نشد.' });
      resolve();
      return;
    }

    request.on('data', (chunk) => {
      received += chunk.length;
      if (received > maxPaymentImageBytes) fail(413, 'حجم تصویر بیش از حد مجاز است؛ حداکثر ۸ مگابایت.');
    });
    request.on('aborted', () => fail(400, 'بارگذاری تصویر نیمه‌کاره ماند.'));
    request.on('error', () => fail(400, 'بارگذاری تصویر انجام نشد.'));
    writable.on('error', () => fail(500, 'ذخیرهٔ تصویر روی سرور ممکن نشد.'));
    writable.on('finish', () => {
      if (finished) return;
      if (!received) {
        finished = true;
        fs.rm(temporaryPath, { force: true }, () => {});
        sendJson(response, 400, { error: 'فایلی فرستاده نشد.' });
        resolve();
        return;
      }
      let signatureOk = false;
      try {
        const header = Buffer.alloc(16);
        const descriptor = fs.openSync(temporaryPath, 'r');
        const readBytes = fs.readSync(descriptor, header, 0, 16, 0);
        fs.closeSync(descriptor);
        signatureOk = matchesImageSignature(header.subarray(0, readBytes), extension);
      } catch {
        signatureOk = false;
      }
      if (!signatureOk) {
        finished = true;
        fs.rm(temporaryPath, { force: true }, () => {});
        sendJson(response, 415, { error: 'فایل انتخاب‌شده تصویر معتبری نیست.' });
        resolve();
        return;
      }
      finished = true;
      fs.rename(temporaryPath, finalPath, (error) => {
        if (error) {
          fs.rm(temporaryPath, { force: true }, () => {});
          sendJson(response, 500, { error: 'ذخیرهٔ تصویر روی سرور ممکن نشد.' });
          resolve();
          return;
        }
        sendJson(response, 201, { url: `/uploads/payments/${fileName}`, size: received });
        resolve();
      });
    });

    request.pipe(writable);
  });
}

// نمایش اسکرین‌شات پرداخت برای پنل مدیریت؛ فقط نام‌های تصادفی ساخته‌شده در سرور پذیرفته می‌شوند.
function servePaymentImage(request, response, fileName) {
  const types = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
  const extension = path.extname(fileName).toLowerCase();
  const filePath = path.join(paymentUploadDirectory, fileName);
  if (!/^[a-zA-Z0-9-]{6,80}\.(jpg|png|webp)$/.test(fileName) || !types[extension] || !fs.existsSync(filePath)) {
    sendJson(response, 404, { error: 'تصویر پیدا نشد.' });
    return;
  }
  const size = fs.statSync(filePath).size;
  response.writeHead(200, {
    'Content-Type': types[extension],
    'Content-Length': size,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  fs.createReadStream(filePath).pipe(response);
}

function publicLearner(learner) {
  return { id: learner.id, name: learner.name, profile: learner.profile || {}, character: learner.character || null, fullAccess: Boolean(learner.fullAccess), lessons: learner.lessons, quizzes: learner.quizzes, challenges: learner.challenges, updatedAt: learner.updatedAt };
}

function learnerProgress(learner) {
  return { id: learner.id, name: learner.name, profile: { firstName: learner.profile?.firstName || learner.name, gender: learner.profile?.gender || '' }, fullAccess: Boolean(learner.fullAccess), lessons: learner.lessons || {}, quizzes: learner.quizzes || {}, challenges: learner.challenges || {}, updatedAt: learner.updatedAt };
}

function serveStatic(request, response) {
  try {
    const requestPath = new URL(request.url, `http://${request.headers.host}`).pathname;
    const fileName = requestPath === '/' ? 'index.html' : decodeURIComponent(requestPath).replace(/^\/+/, '');
    const filePath = path.resolve(publicDirectory, fileName);
    const privatePath = fileName.startsWith('data/') || fileName === 'server.js' || fileName === 'database.js' || fileName === 'package.json';

    if (privatePath || !filePath.startsWith(`${publicDirectory}${path.sep}`) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('صفحه پیدا نشد.');
      return;
    }

    const types = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.webm': 'video/webm', '.mp4': 'video/mp4', '.ogg': 'video/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon' };
    const type = types[path.extname(filePath)] || 'application/octet-stream';
    const isMedia = /^(video|audio)\//.test(type);
    const contentType = isMedia ? type : `${type}; charset=utf-8`;
    const media = isMedia ? path.extname(filePath) : '';
    const size = fs.statSync(filePath).size;
    const range = media && request.headers.range ? /^bytes=(\d*)-(\d*)$/.exec(request.headers.range) : null;

    if (media) {
      let start = 0;
      let end = size - 1;
      if (range) {
        start = range[1] ? Number(range[1]) : 0;
        end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        if (!range[1] && range[2]) {
          start = Math.max(0, size - Number(range[2]));
          end = size - 1;
        }
      }
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
        response.writeHead(416, { 'Content-Range': `bytes */${size}` });
        response.end();
        return;
      }
      const headers = {
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Cache-Control': 'no-store',
      };
      if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
      response.writeHead(range ? 206 : 200, headers);
      if (request.method === 'HEAD') { response.end(); return; }
      fs.createReadStream(filePath, { start, end }).pipe(response);
      return;
    }

    const stream = fs.createReadStream(filePath);
    // هدرها را تا بازشدن واقعی فایل نمی‌فرستیم تا خطای خواندن قابل جبران باشد.
    stream.once('open', () => {
      response.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
      if (request.method === 'HEAD') { stream.destroy(); response.end(); return; }
      stream.pipe(response);
    });
    // اگر خواندن فایل وسط کار خطا داد، به‌جای کرش‌کردن سرور، خطا را ببند.
    stream.on('error', () => {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('خواندن فایل انجام نشد.');
    });
  } catch {
    if (!response.headersSent) {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('درخواست معتبر نیست.');
    }
  }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  applyCors(request, response);

  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }

  try {
    if (request.method === 'GET' && url.pathname === '/health') {
      sendJson(response, 200, { status: 'ok' });
      return;
    }

    // صدای نوا: متن پیام را به گفتار فارسیِ طبیعی تبدیل می‌کند و WAV برمی‌گرداند.
    if (request.method === 'GET' && url.pathname === '/api/voice') {
      const text = (url.searchParams.get('text') || '').trim();
      if (!text) {
        sendJson(response, 400, { error: 'متنی برای خواندن فرستاده نشد.' });
        return;
      }
      if (text.length > 600) {
        sendJson(response, 400, { error: 'متن صدا باید حداکثر ۶۰۰ نویسه باشد.' });
        return;
      }
      try {
        const wav = await synthesizeSpeech(text);
        response.writeHead(200, {
          'Content-Type': 'audio/wav',
          'Content-Length': wav.length,
          'Cache-Control': 'public, max-age=86400'
        });
        response.end(wav);
      } catch (error) {
        if (error && error.code === 'EMPTY_TEXT') {
          sendJson(response, 400, { error: 'متنی برای خواندن فرستاده نشد.' });
          return;
        }
        console.error('voice failed:', error && error.message);
        sendJson(response, 503, { error: 'ساخت صدا ممکن نشد.' });
      }
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/admin/overview') {
      sendJson(response, 200, adminOverview());
      return;
    }

    // ---------- پرداخت کارت‌به‌کارت و دسترسی دانش‌آموزان ----------
    if (request.method === 'POST' && url.pathname === '/api/uploads/payment') {
      await receivePaymentImage(request, response);
      return;
    }

    if (request.method === 'POST' && url.pathname === '/api/payments') {
      const body = await readBody(request);
      const result = createPaymentRequest(body);
      if (result.status !== 201) {
        sendJson(response, result.status, { error: result.error });
        return;
      }
      sendJson(response, 201, { payment: result.item });
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/admin/payments') {
      sendJson(response, 200, { payments: listPaymentRequests() });
      return;
    }

    const paymentMatch = url.pathname.match(/^\/api\/admin\/payments\/([a-zA-Z0-9-]{6,80})$/);
    if (request.method === 'PUT' && paymentMatch) {
      const body = await readBody(request);
      const result = updatePaymentRequest(paymentMatch[1], body);
      if (result.status !== 200) {
        sendJson(response, result.status, { error: result.error });
        return;
      }
      sendJson(response, 200, {
        payment: result.item,
        learner: result.learner ? { id: result.learner.id, fullAccess: Boolean(result.learner.fullAccess) } : null
      });
      return;
    }
    if (request.method === 'DELETE' && paymentMatch) {
      const removed = deletePaymentRequest(paymentMatch[1]);
      if (!removed) {
        sendJson(response, 404, { error: 'درخواست پرداخت پیدا نشد.' });
        return;
      }
      // فایل اسکرین‌شات هم پاک می‌شود تا تصویر بی‌استفاده روی سرور نماند.
      const fileMatch = /^\/uploads\/payments\/([a-zA-Z0-9-]{6,80}\.(?:jpg|png|webp))$/.exec(removed.screenshotUrl || '');
      if (fileMatch) fs.rm(path.join(paymentUploadDirectory, fileMatch[1]), { force: true }, () => {});
      sendJson(response, 200, { deleted: true });
      return;
    }

    const accessMatch = url.pathname.match(/^\/api\/admin\/learners\/([a-zA-Z0-9-]{10,80})\/access$/);
    if (request.method === 'PUT' && accessMatch) {
      const body = await readBody(request);
      if (typeof body.fullAccess !== 'boolean') {
        sendJson(response, 400, { error: 'وضعیت دسترسی معتبر نیست.' });
        return;
      }
      const learner = setLearnerAccess(accessMatch[1], body.fullAccess);
      if (!learner) {
        sendJson(response, 404, { error: 'دانش‌آموز پیدا نشد.' });
        return;
      }
      sendJson(response, 200, { learner: { id: learner.id, fullAccess: Boolean(learner.fullAccess) } });
      return;
    }

    const paymentImageMatch = url.pathname.match(/^\/uploads\/payments\/([^/]+)$/);
    if ((request.method === 'GET' || request.method === 'HEAD') && paymentImageMatch) {
      servePaymentImage(request, response, decodeURIComponent(paymentImageMatch[1]));
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/leaderboard') {
      sendJson(response, 200, { leaders: weeklyLeaders() });
      return;
    }

    // ---------- کلاس‌های آنلاین ----------
    if (request.method === 'POST' && url.pathname === '/api/uploads/video') {
      await receiveClassVideo(request, response);
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/classes') {
      sendJson(response, 200, { classes: listOnlineClasses() });
      return;
    }

    if (request.method === 'POST' && url.pathname === '/api/classes') {
      const body = await readBody(request);
      const result = saveOnlineClass(body);
      if (result.status !== 201) {
        sendJson(response, result.status, { error: result.error });
        return;
      }
      sendJson(response, 201, { class: result.item });
      return;
    }

    const classMatch = url.pathname.match(/^\/api\/classes\/([a-zA-Z0-9-]{6,80})$/);
    if (request.method === 'PUT' && classMatch) {
      const body = await readBody(request);
      const result = saveOnlineClass(body, classMatch[1]);
      if (result.status !== 200) {
        sendJson(response, result.status, { error: result.error });
        return;
      }
      sendJson(response, 200, { class: result.item });
      return;
    }
    if (request.method === 'DELETE' && classMatch) {
      if (!deleteOnlineClass(classMatch[1])) {
        sendJson(response, 404, { error: 'کلاس پیدا نشد.' });
        return;
      }
      sendJson(response, 200, { deleted: true });
      return;
    }

    if (request.method === 'POST' && url.pathname === '/api/questions') {
      const body = await readBody(request);
      const firstName = typeof body.firstName === 'string' ? body.firstName.trim().slice(0, 50) : '';
      const lastName = typeof body.lastName === 'string' ? body.lastName.trim().slice(0, 50) : '';
      const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
      const question = typeof body.question === 'string' ? body.question.trim().slice(0, maxMessageLength) : '';
      if (!firstName || !lastName || !/^09\d{9}$/.test(phone) || !question) {
        sendJson(response, 400, { error: 'اطلاعات سؤال کامل یا معتبر نیست.' });
        return;
      }
      addQuestion({ id: randomUUID(), firstName, lastName, phone, question });
      sendJson(response, 201, { saved: true });
      return;
    }

    if (request.method === 'POST' && url.pathname === '/api/feedback') {
      const body = await readBody(request);
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : '';
      if (!text) {
        sendJson(response, 400, { error: 'متن نظر خالی است.' });
        return;
      }
      const chapter = Number(body.chapter);
      const rating = Number(body.rating);
      addFeedback({
        id: randomUUID(),
        learnerId: typeof body.learnerId === 'string' ? body.learnerId.slice(0, 80) : '',
        firstName: typeof body.firstName === 'string' ? body.firstName.trim().slice(0, 50) : '',
        chapter: Number.isFinite(chapter) ? chapter : 0,
        rating: Number.isFinite(rating) ? Math.min(5, Math.max(0, Math.round(rating))) : 0,
        text
      });
      sendJson(response, 201, { saved: true });
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/learners/find') {
      const found = findLearner({
        firstName: url.searchParams.get('firstName') || '',
        lastName: url.searchParams.get('lastName') || '',
        phone: url.searchParams.get('phone') || ''
      });
      const phoneMatch = Boolean(found?.phoneMatch);
      sendJson(response, 200, {
        found: Boolean(found),
        match: found?.match || '',
        name: found?.learner?.profile?.firstName || '',
        phoneMatch,
        // فقط وقتی شمارهٔ والد با حساب موجود یکی است، شناسه و مشخصات پایه برمی‌گردد
        // تا همان کاربر بتواند روی دستگاه تازه با رمز عبور وارد شود.
        learnerId: phoneMatch ? found.learner.id : null,
        profile: phoneMatch
          ? { age: found.learner.profile?.age || '', gender: found.learner.profile?.gender || '' }
          : null
      });
      return;
    }

    if (request.method === 'POST' && url.pathname === '/api/learners') {
      const body = await readBody(request);
      const id = learnerId(body.learnerId);
      const profile = body.profile && typeof body.profile === 'object' ? body.profile : {};
      // ثبت‌نام تکراری پذیرفته نمی‌شود؛ ولی به‌روزرسانی پروفایل همان یادگیرنده همیشه آزاد است.
      if (!getLearner(id)) {
        const duplicate = findLearner({
          firstName: typeof profile.firstName === 'string' ? profile.firstName : '',
          lastName: typeof profile.lastName === 'string' ? profile.lastName : '',
          phone: typeof profile.parentPhone === 'string' ? profile.parentPhone : ''
        });
        if (duplicate && duplicate.match === 'name') {
          sendJson(response, 409, { error: 'این اطلاعات تکراری است؛ با همین مشخصات قبلاً حساب ساخته شده.' });
          return;
        }
      }
      const learner = upsertLearner(
        id,
        typeof body.name === 'string' ? body.name.trim().slice(0, 50) : '',
        profile,
        body.character && typeof body.character === 'object' ? body.character : null
      );
      sendJson(response, 201, { learner: publicLearner(learner) });
      return;
    }

    const progressMatch = url.pathname.match(/^\/api\/learners\/([a-zA-Z0-9-]{10,80})\/progress$/);    if (request.method === 'GET' && progressMatch) {
      const learner = getLearner(progressMatch[1]);
      if (!learner) {
        sendJson(response, 404, { error: 'پروفایل پیدا نشد.' });
        return;
      }
      sendJson(response, 200, { learner: learnerProgress(learner) });
      return;
    }
    if (request.method === 'PUT' && progressMatch) {
      const body = await readBody(request);
      const learner = saveProgress(progressMatch[1], body);
      if (!learner) {
        sendJson(response, 404, { error: 'پروفایل پیدا نشد.' });
        return;
      }
      sendJson(response, 200, { learner: publicLearner(learner) });
      return;
    }

    // وضعیت آخرین درخواست پرداخت دانش‌آموز برای نمایش «در حال بررسی / تأیید شد / رد شد».
    const learnerPaymentMatch = url.pathname.match(/^\/api\/learners\/([a-zA-Z0-9-]{10,80})\/payment$/);
    if (request.method === 'GET' && learnerPaymentMatch) {
      const learner = getLearner(learnerPaymentMatch[1]);
      if (!learner) {
        sendJson(response, 404, { error: 'پروفایل پیدا نشد.' });
        return;
      }
      sendJson(response, 200, { payment: latestPaymentForLearner(learnerPaymentMatch[1]), fullAccess: Boolean(learner.fullAccess) });
      return;
    }

    // ---------- اتاق نوا ----------
    if (request.method === 'GET' && url.pathname === '/api/room/config') {
      sendJson(response, 200, roomConfig());
      return;
    }

    if (request.method === 'PUT' && url.pathname === '/api/room/config') {
      const body = await readBody(request);
      sendJson(response, 200, saveRoomConfig(body.overrides));
      return;
    }

    const roomMatch = url.pathname.match(/^\/api\/learners\/([a-zA-Z0-9-]{10,80})\/room$/);
    if (request.method === 'GET' && roomMatch) {
      const data = roomFor(roomMatch[1]);
      if (!data) {
        sendJson(response, 404, { error: 'پروفایل پیدا نشد.' });
        return;
      }
      sendJson(response, 200, { ...data, overrides: roomConfig().overrides });
      return;
    }
    if (request.method === 'PUT' && roomMatch) {
      const body = await readBody(request);
      const data = saveRoom(roomMatch[1], body.room);
      if (!data) {
        sendJson(response, 404, { error: 'پروفایل پیدا نشد.' });
        return;
      }
      sendJson(response, 200, data);
      return;
    }

    const purchaseMatch = url.pathname.match(/^\/api\/learners\/([a-zA-Z0-9-]{10,80})\/room\/purchase$/);
    if (request.method === 'POST' && purchaseMatch) {
      const body = await readBody(request);
      const itemId = typeof body.itemId === 'string' ? body.itemId : '';
      const result = purchaseRoomItem(purchaseMatch[1], itemId);
      if (result.status !== 200) {
        sendJson(response, result.status, { error: result.error, conflict: result.conflict, short: result.short, locked: result.locked });
        return;
      }
      sendJson(response, 200, result);
      return;
    }

    if (request.method === 'POST' && url.pathname === '/api/chat') {
      const body = await readBody(request);
      if (typeof body.message !== 'string' || !body.message.trim()) {
        sendJson(response, 400, { error: 'پیام را وارد کن.' });
        return;
      }
      if (body.message.length > maxMessageLength) {
        sendJson(response, 400, { error: 'پیام باید حداکثر ۶۰۰ نویسه باشد.' });
        return;
      }
      const id = learnerId(body.learnerId);
      const learner = upsertLearner(id, typeof body.name === 'string' ? body.name.trim().slice(0, 50) : '');
      // چت با نوا فقط برای خریداران حداقل فصل دوم باز است.
      if (!learner.fullAccess) {
        sendJson(response, 403, { error: 'وقتی که فصل دوم رو شروع کردی میتونی با هم گپ بزنیم', locked: true });
        return;
      }
      const reply = await generateReply(body.message, learner.name) || replyFor(body.message, learner.name);
      addMessage(id, 'user', body.message.trim());
      addMessage(id, 'assistant', reply);
      sendJson(response, 200, { learnerId: id, reply });
      return;
    }
  } catch (error) {
    sendJson(response, error.message === 'too-large' ? 413 : 400, { error: error.message === 'too-large' ? 'درخواست خیلی بزرگ است.' : 'درخواست معتبر نیست.' });
    return;
  }

  if (request.method === 'GET' || request.method === 'HEAD') {
    serveStatic(request, response);
    return;
  }

  sendJson(response, 405, { error: 'این روش درخواست پشتیبانی نمی‌شود.' });
});

server.listen(port, () => {
  console.log(`AyNova is running on port ${port}`);
});

// خطاهای سطح اتصال (مثلاً درخواست نصفه‌کاره) نباید سرور را بخوابانند.
server.on('clientError', (error, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

function shutdown() {
  stopSpeechWorker();
  server.close(() => process.exit(0));
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
