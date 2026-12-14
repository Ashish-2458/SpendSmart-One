import { NextRequest, NextResponse } from 'next/server';
import { callGeminiWithImage, robustParseJSON } from '@/lib/gemini';
import type { BillItem } from '@/types/expense';

interface RawExtractedItem {
  name?: string;
  nameOriginal?: string;
  price?: number | string;
  qty?: number | string;
  category?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      imageBase64?: string;
      mimeType?: string;
    };

    const imageBase64 = body?.imageBase64;
    const mimeType = body?.mimeType || 'image/jpeg';

    if (!imageBase64) {
      return NextResponse.json({ error: 'Missing imageBase64' }, { status: 400 });
    }

    const overrideKey = req.headers.get('x-gemini-key') || undefined;

    const prompt = `Parse this German grocery receipt. Return a JSON array only, no markdown, no explanation.

Each item: {"name":"English name","nameOriginal":"German name","price":1.99,"qty":1,"category":"Vegetables"}

Categories: Vegetables, Fruits, Dairy, Meat, Bakery, Beverages, Snacks, Frozen, Household, Other

Rules:
- Translate German names to English (Kartoffeln=Potatoes, Milch=Milk, Brot=Bread, Käse=Cheese, Eier=Eggs, etc.)
- Skip tax lines (MwSt), total lines (Summe/Gesamt), and deposit lines (Pfand)
- price is a positive number
- Return ONLY the JSON array, starting with [ and ending with ]`;

    const text = await callGeminiWithImage(imageBase64, mimeType, prompt, overrideKey);
    const parsed = robustParseJSON<RawExtractedItem[]>(text, 'array');

    if (!Array.isArray(parsed)) {
      return NextResponse.json(
        { error: 'Could not parse AI response. Please try again.' },
        { status: 502 }
      );
    }

    const items: BillItem[] = parsed.map((item) => ({
      name: String(item.name || 'Unknown Item').trim(),
      nameOriginal: String(item.nameOriginal || item.name || '').trim(),
      price: Math.abs(parseFloat(String(item.price ?? 0))) || 0,
      qty: parseInt(String(item.qty ?? 1), 10) || 1,
      category: String(item.category || 'Other').trim() || 'Other',
    }));

    return NextResponse.json({ items });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI extraction failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
