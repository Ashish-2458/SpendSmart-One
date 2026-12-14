'use client';

import { useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Sparkles,
  X,
  Save,
  Languages,
  Plus,
  Pencil,
  Check,
} from 'lucide-react';
import { CAT_ICONS, GROCERY_CATEGORIES } from '@/lib/constants';
import { formatCurrency, generateId, todayStr } from '@/lib/format';
import { compressImageFile } from '@/lib/image';
import type { Bill, BillItem, CurrencySymbol, FullTranslation } from '@/types/expense';

interface ScanViewProps {
  currency: CurrencySymbol;
  apiKeyOverride: string;
  initialDate?: string;
  onSaveBill: (bill: Bill) => void;
  onToast: (msg: string, type?: 'success' | 'error' | '') => void;
  onLoading: (text: string | null, abortController?: AbortController | null) => void;
  onOpenTranslation: (translation: FullTranslation) => void;
}

export function ScanView({
  currency,
  apiKeyOverride,
  initialDate,
  onSaveBill,
  onToast,
  onLoading,
  onOpenTranslation,
}: ScanViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageType, setImageType] = useState<string | null>(null);
  const [store, setStore] = useState('');
  const [date, setDate] = useState(initialDate || todayStr());
  const [items, setItems] = useState<BillItem[]>([]);
  const [hasScanned, setHasScanned] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);

  const [manualName, setManualName] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualCat, setManualCat] = useState<string>('Vegetables');

  async function handleFile(file: File) {
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      onToast('Please upload an image or PDF file', 'error');
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      setImageBase64(compressed.base64);
      setImageType(compressed.mimeType);
      setItems([]);
      setHasScanned(false);
      setEditingIdx(null);
      setDate(initialDate || todayStr());
    } catch {
      onToast('Could not read file', 'error');
    }
  }

  function clearScan() {
    setImageBase64(null);
    setImageType(null);
    setStore('');
    setDate(todayStr());
    setItems([]);
    setHasScanned(false);
    setEditingIdx(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  }

  async function handleExtractAI() {
    if (!imageBase64 || !imageType) {
      onToast('Please upload a receipt image first', 'error');
      return;
    }
    const controller = new AbortController();
    onLoading('✨ AI is reading & translating your receipt...', controller);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKeyOverride) headers['x-gemini-key'] = apiKeyOverride;

      const res = await fetch('/api/scan', {
        method: 'POST',
        headers,
        body: JSON.stringify({ imageBase64, mimeType: imageType }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);

      setItems(Array.isArray(data.items) ? data.items : []);
      setHasScanned(true);
      setEditingIdx(null);
      onToast('✅ Items extracted & translated!', 'success');
    } catch (err) {
      const e = err as Error;
      if (e.name === 'AbortError') return;
      onToast(`AI extraction failed: ${e.message.slice(0, 100)}`, 'error');
      setItems([]);
      setHasScanned(true);
    } finally {
      onLoading(null, null);
    }
  }

  async function handleTranslateFull() {
    if (!imageBase64 || !imageType) return;
    const controller = new AbortController();
    onLoading('🇬🇧 Translating full bill to English...', controller);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKeyOverride) headers['x-gemini-key'] = apiKeyOverride;

      const res = await fetch('/api/translate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64,
          mimeType: imageType,
          storeName: store.trim(),
          dateStr: date,
        }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      onOpenTranslation(data.translation);
    } catch (err) {
      const e = err as Error;
      if (e.name === 'AbortError') return;
      onToast(`Translation failed: ${e.message}`, 'error');
    } finally {
      onLoading(null, null);
    }
  }

  function handleAddManual() {
    const name = manualName.trim();
    if (!name) {
      onToast('Enter item name', 'error');
      return;
    }
    const price = parseFloat(manualPrice) || 0;
    setItems((prev) => [...prev, { name, price, qty: 1, category: manualCat }]);
    setManualName('');
    setManualPrice('');
    setHasScanned(true);
  }

  function handleUpdateItem(idx: number, patch: Partial<BillItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function handleRemoveItem(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
    if (editingIdx === idx) setEditingIdx(null);
  }

  function handleSaveBill() {
    if (items.length === 0) {
      onToast('No items to save', 'error');
      return;
    }
    const total = items.reduce((s, i) => s + (Number(i.price) || 0), 0);
    const bill: Bill = {
      id: generateId(),
      store: store.trim() || 'Unknown Store',
      date: date || todayStr(),
      photo: imageBase64 && imageType ? `data:${imageType};base64,${imageBase64}` : null,
      items: [...items],
      total: parseFloat(total.toFixed(2)),
      notes: '',
      createdAt: new Date().toISOString(),
    };
    onSaveBill(bill);
    clearScan();
  }

  const total = items.reduce((s, i) => s + (Number(i.price) || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Scan a Bill</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Snap or upload a receipt to extract & translate items
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[10px] font-semibold text-emerald-400">
          AI Ready
        </span>
      </div>

      {/* Drop / Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(f);
        }}
        className={`rounded-3xl border-2 border-dashed p-6 text-center transition ${
          isDragging
            ? 'border-indigo-400 bg-indigo-500/10'
            : 'border-[var(--border-light)] bg-[var(--card)]'
        }`}
      >
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/20 to-emerald-500/20 text-3xl">
          📸
        </div>
        <p className="text-sm font-semibold">Drop your receipt here</p>
        <p className="mb-4 text-xs text-[var(--text-muted)]">
          Auto-compressed · German → English translation
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />

        <div className="flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:bg-indigo-500 active:scale-95"
          >
            <Camera className="h-4 w-4" />
            Take Photo
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-5 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-indigo-500/60 active:scale-95"
          >
            <Upload className="h-4 w-4" />
            Choose File
          </button>
        </div>
      </div>

      {/* Preview Box */}
      {imageBase64 && (
        <div className="space-y-3.5 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Receipt Preview</h3>
            <button
              type="button"
              onClick={clearScan}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--card2)] hover:text-[var(--text)]"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </button>
          </div>

          {imageType === 'application/pdf' ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg2)] p-4 text-center text-xs text-[var(--text-muted)]">
              📄 PDF receipt loaded and ready for AI extraction
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg2)] p-2">
              <img
                src={`data:${imageType};base64,${imageBase64}`}
                alt="Receipt preview"
                className="mx-auto max-h-64 rounded-xl object-contain"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Store Name
              </label>
              <input
                type="text"
                value={store}
                onChange={(e) => setStore(e.target.value)}
                placeholder="e.g. REWE, Aldi, Lidl..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleExtractAI}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-emerald-600 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:brightness-110 active:scale-[0.99]"
          >
            <Sparkles className="h-4 w-4" />
            Extract Items with AI
          </button>
        </div>
      )}

      {/* Extracted Items / Manual Entry */}
      {(hasScanned || items.length > 0) && (
        <div className="space-y-3.5 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">Extracted Items ({items.length})</h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Tap the pencil icon to adjust any item before saving
              </p>
            </div>
            <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary-light)]">
              AI · Translated
            </span>
          </div>

          {items.length === 0 ? (
            <p className="rounded-2xl bg-[var(--bg2)] py-4 text-center text-xs text-[var(--text-muted)]">
              No items yet. Add manually below.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {items.map((item, idx) => {
                const hasOrig =
                  item.nameOriginal &&
                  item.nameOriginal.toLowerCase() !== item.name.toLowerCase();
                const isEditing = editingIdx === idx;

                if (isEditing) {
                  return (
                    <div key={idx} className="space-y-2 py-3">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_90px_130px]">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => handleUpdateItem(idx, { name: e.target.value })}
                          className="rounded-xl border border-indigo-500 bg-[var(--bg2)] px-3 py-1.5 text-xs outline-none"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.price}
                          onChange={(e) =>
                            handleUpdateItem(idx, {
                              price: Math.max(0, parseFloat(e.target.value) || 0),
                            })
                          }
                          className="tabular-nums rounded-xl border border-indigo-500 bg-[var(--bg2)] px-3 py-1.5 text-xs outline-none"
                        />
                        <select
                          value={item.category}
                          onChange={(e) => handleUpdateItem(idx, { category: e.target.value })}
                          className="rounded-xl border border-indigo-500 bg-[var(--bg2)] px-2.5 py-1.5 text-xs outline-none"
                        >
                          {GROCERY_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {CAT_ICONS[c]} {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setEditingIdx(null)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                        >
                          <Check className="h-3.5 w-3.5" /> Done
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={`${item.name}-${idx}`} className="flex items-center gap-2.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {CAT_ICONS[item.category] || '📦'} {item.name}
                        {item.qty > 1 ? ` ×${item.qty}` : ''}
                      </div>
                      {hasOrig && (
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          🇩🇪 {item.nameOriginal}
                        </div>
                      )}
                    </div>
                    <span className="hidden rounded-lg bg-[var(--card2)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] sm:inline">
                      {item.category}
                    </span>
                    <span className="tabular-nums text-sm font-semibold text-[var(--primary-light)]">
                      {formatCurrency(item.price, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingIdx(idx)}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--card2)] hover:text-[var(--text)]"
                      title="Edit item"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/20 hover:text-red-400"
                      title="Remove item"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add Manual Item Row */}
          <div className="grid grid-cols-1 gap-2 rounded-2xl bg-[var(--bg2)] p-2.5 sm:grid-cols-[1fr_90px_130px_auto]">
            <input
              type="text"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="Add item manually..."
              className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs outline-none focus:border-indigo-500"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              value={manualPrice}
              onChange={(e) => setManualPrice(e.target.value)}
              placeholder={`${currency}0.00`}
              className="tabular-nums rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs outline-none focus:border-indigo-500"
            />
            <select
              value={manualCat}
              onChange={(e) => setManualCat(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 py-2 text-xs outline-none focus:border-indigo-500"
            >
              {GROCERY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CAT_ICONS[c]} {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddManual}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-light)] bg-[var(--card2)] px-3 py-2 text-xs font-semibold hover:border-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 text-base font-bold">
            <span>Total</span>
            <span className="tabular-nums text-lg text-[var(--primary-light)]">
              {formatCurrency(total, currency)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleSaveBill}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 active:scale-[0.99]"
          >
            <Save className="h-4 w-4" />
            Save Bill
          </button>

          {imageBase64 && (
            <button
              type="button"
              onClick={handleTranslateFull}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-4 py-2.5 text-sm font-semibold transition hover:border-indigo-500"
            >
              <Languages className="h-4 w-4" />
              🇬🇧 View Full English Translation
            </button>
          )}
        </div>
      )}
    </div>
  );
}
