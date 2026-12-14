const GEMINI_MODELS = [
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

type GeminiPart =
  | { text: string }
  | { inline_data: { mime_type: string; data: string } };

export function robustParseJSON<T>(text: string, expect: 'array' | 'object'): T | null {
  if (!text) return null;

  const cleaned = text
    .trim()
    .replace(/^```[a-zA-Z]*[\r\n]*/i, '')
    .replace(/[\r\n]*```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // continue to pattern fallback
  }

  const pattern = expect === 'array' ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/;
  const match = cleaned.match(pattern);
  if (match) {
    try {
      return JSON.parse(match[0]) as T;
    } catch {
      // ignore
    }
  }

  try {
    return JSON.parse(text.trim()) as T;
  } catch {
    return null;
  }
}

async function callGeminiParts(
  parts: GeminiPart[],
  overrideApiKey?: string,
  maxOutputTokens = 8192
): Promise<string> {
  const apiKey = (overrideApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error(
      'Gemini API key is not configured. Add GEMINI_API_KEY in your host environment variables or in Settings.'
    );
  }

  const body = {
    contents: [{ parts }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens,
    },
  };

  let lastError: Error | null = null;

  for (const model of GEMINI_MODELS) {
    const url = `${GEMINI_BASE}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    for (let attempt = 1; attempt <= 2; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 45000);

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (text) return text;
          lastError = new Error('Empty response from Gemini API');
          break;
        }

        const errData = await res.json().catch(() => ({}));
        const errMsg = errData?.error?.message || `HTTP ${res.status}`;

        const lower = errMsg.toLowerCase();
        const isLoad =
          res.status === 503 ||
          lower.includes('overload') ||
          lower.includes('high demand') ||
          lower.includes('unavailable');
        const isGone =
          res.status === 404 ||
          lower.includes('not found') ||
          lower.includes('no longer available') ||
          lower.includes('deprecated');

        lastError = new Error(errMsg);
        if (isGone) break;
        if (isLoad && attempt === 1) {
          await new Promise((r) => setTimeout(r, 2000));
          continue;
        }
        break;
      } catch (err) {
        clearTimeout(timeoutId);
        const e = err as Error;
        lastError =
          e.name === 'AbortError'
            ? new Error('Request timed out. Check your internet connection.')
            : new Error(`Network error: ${e.message}`);
        break;
      }
    }
  }

  throw lastError || new Error('All Gemini models failed. Please try again.');
}

export async function callGeminiWithImage(
  base64Image: string,
  mimeType: string,
  prompt: string,
  overrideApiKey?: string
): Promise<string> {
  return callGeminiParts(
    [{ inline_data: { mime_type: mimeType, data: base64Image } }, { text: prompt }],
    overrideApiKey,
    8192
  );
}

export async function callGeminiText(
  prompt: string,
  overrideApiKey?: string
): Promise<string> {
  return callGeminiParts([{ text: prompt }], overrideApiKey, 1024);
}
