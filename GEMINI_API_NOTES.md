# Gemini API – Personal Notes
> Written from real experience building SpendSmart. Every mistake below actually happened.

---

## 1. The Basics — Minimum Working Call

### Endpoint format
```
POST https://generativelanguage.googleapis.com/v1beta/models/{MODEL_NAME}:generateContent?key={YOUR_API_KEY}
```

### Minimum working fetch (JavaScript, browser or Node)
```javascript
const API_KEY = 'AIzaSy...your key here...';
const MODEL   = 'gemini-3.6-flash';

async function askGemini(prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        parts: [{ text: prompt }]
      }]
    })
  });

  const data = await res.json();
  return data.candidates[0].content.parts[0].text;
}

askGemini('Say hello').then(console.log);
```

That's literally all you need for a chatbot. Nothing else.

---

## 2. Auth — The Mistake I Made

### ✅ CORRECT — API key as query parameter
```javascript
const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${API_KEY}`;
```

### ❌ WRONG — API key as header (causes timeouts/errors for this key type)
```javascript
// This DOES NOT work for standard API keys from Google AI Studio
headers: { 'x-goog-api-key': API_KEY }
```

**Why:** The `x-goog-api-key` header works only for certain OAuth/service account setups.
For the free API key from [aistudio.google.com/api-keys](https://aistudio.google.com/api-keys),
always use `?key=` as a query parameter.

---

## 3. Available Models (tested November 2026)

Get the live list for your key anytime:
```
GET https://generativelanguage.googleapis.com/v1beta/models?key={YOUR_API_KEY}
```

| Model | Speed | Good For | Status |
|---|---|---|---|
| `gemini-3.6-flash` | Fast | General, vision, chatbot | ✅ Stable |
| `gemini-3.5-flash` | Fast | General use | ✅ Stable |
| `gemini-3.5-flash-lite` | Very fast | Simple tasks | ✅ Stable |
| `gemini-3.1-flash-lite` | Very fast | Simple tasks | ✅ Stable |
| `gemini-3.8-flash` | Fast | Latest but overloaded | ⚠️ 503 frequent |
| `gemini-2.5-flash` | Fast | Was primary, now 404 | ❌ Not found |
| `gemini-2.0-flash` | - | Deprecated | ❌ Gone |
| `gemini-1.5-flash` | - | Old | ❌ Gone |

**Rule:** When in doubt, use `gemini-3.6-flash`. It's stable, fast, supports vision, and handles JSON well.

---

## 4. Sending Images (Vision / Multimodal)

```javascript
const res = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    contents: [{
      parts: [
        {
          inline_data: {
            mime_type: 'image/jpeg',   // or image/png, image/webp
            data: base64String         // just the base64, NO data:image/jpeg;base64, prefix
          }
        },
        { text: 'What is in this image?' }
      ]
    }]
  })
});
```

**Important:**
- `data` field = raw base64 only, strip the `data:image/jpeg;base64,` prefix
- Put the image part BEFORE the text part in the array
- Max inline image size: 20MB total request
- Compress images before sending — phone photos are 3-5MB, compress to <500KB

### Compress before sending (browser)
```javascript
function compressImage(base64, mimeType) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const MAX = 800; // px
      let w = img.width, h = img.height;
      if (w > MAX || h > MAX) {
        const r = Math.min(MAX/w, MAX/h);
        w = Math.round(w*r); h = Math.round(h*r);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const compressed = canvas.toDataURL('image/jpeg', 0.75);
      resolve({
        base64: compressed.split(',')[1],  // strip prefix
        mimeType: 'image/jpeg'
      });
    };
    img.src = `data:${mimeType};base64,${base64}`;
  });
}
```

---

## 5. The Token Truncation Bug — Most Painful Mistake

**Problem:** Response was a broken, incomplete JSON array:
```
[
  {"name": "Milk", "price": 0.99},
  {"name": "Bread", "price": 1.
```
_(cut off mid-value)_

**Cause:** `maxOutputTokens` was set too low (1024). A receipt with 15 items in JSON format
easily needs 2000+ tokens. When truncated, JSON is invalid and unparseable.

**Fix:** Set `maxOutputTokens` high enough — use 8192 for anything that returns structured data:
```javascript
generationConfig: {
  maxOutputTokens: 8192,  // never use 1024 for JSON responses
  temperature: 0.1
}
```

**Rule of thumb:**
- Simple text reply → 512–1024 is fine
- JSON with multiple items → minimum 4096, use 8192 to be safe
- Long document → 8192+

---

## 6. The Markdown Fence Bug — Second Most Painful

**Problem:** Even when you say "return ONLY JSON", the model often wraps it in markdown:
````
```json
[{"name": "Milk"}]
```
````

`JSON.parse()` on that string throws an error.

**Fix:** Always strip fences before parsing:
```javascript
function parseGeminiJSON(text, type = 'array') {
  if (!text) return null;

  // Strip ```json ... ``` fences (model adds these even when told not to)
  let clean = text.trim()
    .replace(/^```[a-zA-Z]*[\r\n]*/i, '')  // opening fence + newline
    .replace(/[\r\n]*```\s*$/i, '')          // closing fence
    .trim();

  // Try direct parse
  try { return JSON.parse(clean); } catch {}

  // Extract array or object from anywhere in the text
  const pattern = type === 'array' ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/;
  const match = clean.match(pattern);
  if (match) { try { return JSON.parse(match[0]); } catch {} }

  return null;
}
```

---

## 7. 503 "High Demand" Errors

New/popular models (like `gemini-3.8-flash`) often return:
```json
{"error": {"code": 503, "message": "This model is currently experiencing high demand..."}}
```

**Fix:** Keep a fallback list and try each one:
```javascript
const MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

async function callWithFallback(prompt) {
  for (const model of MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
        { method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }) }
      );
      if (res.status === 503) continue;  // try next model
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return data.candidates[0].content.parts[0].text;
    } catch {}
  }
  throw new Error('All models failed');
}
```

---

## 8. Always Add a Timeout

The browser's default fetch has no timeout. If the API hangs, your UI spins forever.

```javascript
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 30000); // 30 seconds

try {
  const res = await fetch(url, { ...options, signal: controller.signal });
  clearTimeout(timer);
  // handle response
} catch (err) {
  clearTimeout(timer);
  if (err.name === 'AbortError') throw new Error('Request timed out');
  throw err;
}
```

---

## 9. For a Chatbot — Multi-turn Conversation

Gemini doesn't store history. You send the full conversation every time:

```javascript
const history = [];  // keep this across turns

async function chat(userMessage) {
  history.push({
    role: 'user',
    parts: [{ text: userMessage }]
  });

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: history })
  });

  const data = await res.json();
  const reply = data.candidates[0].content.parts[0].text;

  // Add model reply to history for next turn
  history.push({
    role: 'model',
    parts: [{ text: reply }]
  });

  return reply;
}

// Usage
await chat('Hi, my name is Ashish');
await chat('What is my name?');  // Gemini will remember "Ashish"
```

---

## 10. System Instructions (give the AI a personality/role)

```javascript
body: JSON.stringify({
  system_instruction: {
    parts: [{ text: 'You are a helpful assistant for German students. Keep answers short and friendly.' }]
  },
  contents: [{
    parts: [{ text: userMessage }]
  }]
})
```

---

## 11. Full Response Structure

```json
{
  "candidates": [
    {
      "content": {
        "parts": [
          { "text": "The model's reply is here" }
        ],
        "role": "model"
      },
      "finishReason": "STOP"
    }
  ],
  "usageMetadata": {
    "promptTokenCount": 10,
    "candidatesTokenCount": 25,
    "totalTokenCount": 35
  }
}
```

Access the text: `data.candidates[0].content.parts[0].text`

---

## 12. Quick Checklist for Any New Project

- [ ] API key from [aistudio.google.com/api-keys](https://aistudio.google.com/api-keys)
- [ ] Key goes in `?key=` query param, NOT in headers
- [ ] Model: start with `gemini-3.6-flash`
- [ ] `maxOutputTokens`: 8192 if returning JSON, 1024 for simple text
- [ ] Strip markdown fences before `JSON.parse()`
- [ ] Add 30s timeout with `AbortController`
- [ ] Add fallback models for 503 errors
- [ ] Compress images before sending (max ~800px, JPEG 75%)
- [ ] For chat: send full `history` array every request
- [ ] Check live model list: `GET /v1beta/models?key=YOUR_KEY`
