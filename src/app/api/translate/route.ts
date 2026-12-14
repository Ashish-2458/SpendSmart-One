import { NextRequest, NextResponse } from 'next/server';
import { callGeminiWithImage, robustParseJSON } from '@/lib/gemini';
import type { FullTranslation } from '@/types/expense';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      imageBase64?: string;
      mimeType?: string;
      storeName?: string;
      dateStr?: string;
    };

    const imageBase64 = body?.imageBase64;
    const mimeType = body?.mimeType || 'image/jpeg';

    if (!imageBase64) {
      return NextResponse.json({ error: 'Missing imageBase64' }, { status: 400 });
    }

    const overrideKey = req.headers.get('x-gemini-key') || undefined;

    const prompt = `You are translating a German supermarket receipt to English.

Analyze this receipt image and provide a complete, beautifully formatted English translation.
${body.storeName ? `Hint - store name: ${body.storeName}` : ''}
${body.dateStr ? `Hint - date: ${body.dateStr}` : ''}

Return ONLY valid JSON in this exact format, no markdown, no extra text:
{
  "storeName": "Store name in English if translatable, otherwise keep original",
  "date": "date shown on receipt if visible, otherwise empty string",
  "address": "store address if visible",
  "items": [
    {
      "lineNumber": 1,
      "nameOriginal": "exact German text from receipt",
      "nameEnglish": "translated English name",
      "qty": 1,
      "unitPrice": 1.99,
      "totalPrice": 1.99,
      "category": "Vegetables"
    }
  ],
  "subtotal": 0.00,
  "tax": 0.00,
  "total": 0.00,
  "paymentMethod": "cash or card if visible",
  "notes": "any other relevant info like loyalty points, discounts, etc."
}

Translation rules:
- Translate every German item name to clear, natural English
- Keep the original German text in nameOriginal
- For deposits (Pfand), mark category as "Deposit"
- For discounts (Rabatt), mark category as "Discount" and use negative price
- Identify the payment method if visible (Bar=Cash, EC=Debit Card, Kreditkarte=Credit Card)
- Return ONLY the JSON object`;

    const text = await callGeminiWithImage(imageBase64, mimeType, prompt, overrideKey);
    const result = robustParseJSON<FullTranslation>(text, 'object');

    if (!result || typeof result !== 'object') {
      return NextResponse.json(
        { error: 'Could not parse translation response' },
        { status: 502 }
      );
    }

    return NextResponse.json({ translation: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Translation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
