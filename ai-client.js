const apiUrl = process.env.OPENAI_API_URL || 'https://api.openai.com/v1/chat/completions';
const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const apiKey = process.env.OPENAI_API_KEY;
const maxTokens = Number(process.env.OPENAI_MAX_TOKENS) || 500;
const timeoutMs = Number(process.env.OPENAI_TIMEOUT_MS) || 20_000;
const systemPrompt = process.env.OPENAI_SYSTEM_PROMPT;
const temperature = process.env.OPENAI_TEMPERATURE ? Number(process.env.OPENAI_TEMPERATURE) : 0.7;
const NavaBrain = require('./nava-brain.js');

function buildSystemPrompt(message, name) {
  const base = systemPrompt || `تو «نوا» مربی صمیمی و باحوصلهٔ یادگیری ${name || 'دانش‌آموز'} هستی. فارسی روان، طبیعی و گرم جواب بده؛ خشک، رباتیک یا بیش‌ازحد رسمی نباش. پاسخ را کوتاه اما مفید بنویس، اگر سوال مبهم بود یک سوال روشن‌کننده بپرس، و برای کودک از زبان ساده و امن استفاده کن. دربارهٔ موضوعات درسی هوش مصنوعی مثال ساده بزن و اگر پاسخ را نمی‌دانی صادقانه بگو.`;
  const context = NavaBrain.contextFor(message);
  if (!context) return base;
  return `${base}\n\nدانش دورهٔ آی‌نوا (پاسخ‌ها باید با این محتوا هم‌خوان باشد):\n${context}`;
}

async function generateReply(message, name) {
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: buildSystemPrompt(message.trim(), name) },
          { role: 'user', content: message.trim() }
        ]
      })
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { generateReply };
