import { NextRequest, NextResponse } from 'next/server';
import { EXPENSE_CATEGORIES } from '@/lib/constants';
import { callGeminiText, robustParseJSON } from '@/lib/gemini';

interface RawParsedExpense {
  desc?: string;
  amount?: number | string;
  category?: string;
  date?: string;
  store?: string;
  notes?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      text?: string;
      today?: string;
    };

    const inputText = (body?.text || '').trim();
    if (!inputText) {
      return NextResponse.json({ error: 'Enter an expense description to parse' }, { status: 400 });
    }

    const today =
      body?.today && /^\d{4}-\d{2}-\d{2}$/.test(body.today)
        ? body.today
        : new Date().toISOString().slice(0, 10);

    const overrideKey = req.headers.get('x-gemini-key') || undefined;
    const allowedCategories = EXPENSE_CATEGORIES.join(', ');

    const prompt = `Extract an expense entry from this natural-language text.
Today's date is ${today}.
Input text: "${inputText.replace(/"/g, '\\"')}"

Allowed categories (pick the single best match): ${allowedCategories}

Return ONLY valid JSON with no markdown or extra text:
{
  "desc": "short clean item or expense description in English",
  "amount": 0.00,
  "category": "Other",
  "date": "${today}",
  "store": "",
  "notes": ""
}

Rules:
- Resolve relative dates like "yesterday", "today", "2 days ago", or specific dates using ${today} as today. Format as YYYY-MM-DD.
- "amount" must be a positive number (e.g. 4.80). If no amount is found, use 0.
- "store" should be the shop/place/service name if mentioned (e.g. Mensa, REWE, Uber, DB), otherwise "".
- "category" MUST be one of: ${allowedCategories}.`;

    const raw = await callGeminiText(prompt, overrideKey);
    const parsed = robustParseJSON<RawParsedExpense>(raw, 'object');

    if (!parsed || typeof parsed !== 'object') {
      return NextResponse.json(
        { error: 'Could not understand that expense text. Try including an amount.' },
        { status: 502 }
      );
    }

    const rawCat = String(parsed.category || 'Other').trim();
    const matchedCat =
      EXPENSE_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) || 'Other';

    const rawDate = String(parsed.date || '').trim();
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : today;

    const amount = Math.abs(parseFloat(String(parsed.amount ?? 0))) || 0;

    return NextResponse.json({
      expense: {
        desc: String(parsed.desc || inputText).trim(),
        amount: parseFloat(amount.toFixed(2)),
        category: matchedCat,
        date: validDate,
        store: String(parsed.store || '').trim(),
        notes: String(parsed.notes || '').trim(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Smart parse failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
