'use client';

import { useRef, useState } from 'react';
import { X, Trash2, Languages, Download, Upload, ZoomIn, Pencil, Check, Plus } from 'lucide-react';
import {
  CAT_ICONS,
  EXPENSE_CATEGORIES,
  GROCERY_CATEGORIES,
  THEME_OPTIONS,
  TRANSLATION_CAT_COLORS,
} from '@/lib/constants';
import { formatCurrency, formatDate } from '@/lib/format';
import { photoSrcToBase64 } from '@/lib/image';
import type {
  AppSettings,
  Bill,
  BillItem,
  CurrencySymbol,
  Expense,
  FullTranslation,
  ThemeId,
  TrackedItem,
} from '@/types/expense';
import { ItemPriceLineChart } from './Charts';

function ModalShell({
  title,
  onClose,
  tall = false,
  children,
}: {
  title: React.ReactNode;
  onClose: () => void;
  tall?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`animate-sheet-up relative z-10 flex w-full max-w-lg flex-col rounded-t-3xl border border-[var(--border)] bg-[var(--bg2)] shadow-2xl sm:rounded-3xl ${
          tall ? 'max-h-[90dvh]' : 'max-h-[85dvh]'
        }`}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border-light)] sm:hidden" />
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <div className="text-base font-bold">{title}</div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--card2)] hover:text-[var(--text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function BillDetailModal({
  bill,
  currency,
  apiKeyOverride,
  onClose,
  onUpdate,
  onDelete,
  onLoading,
  onOpenTranslation,
  onToast,
}: {
  bill: Bill;
  currency: CurrencySymbol;
  apiKeyOverride: string;
  onClose: () => void;
  onUpdate: (updated: Bill) => void;
  onDelete: (id: string) => void;
  onLoading: (text: string | null, abortController?: AbortController | null) => void;
  onOpenTranslation: (t: FullTranslation) => void;
  onToast: (msg: string, type?: 'success' | 'error' | '') => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editStore, setEditStore] = useState(bill.store);
  const [editDate, setEditDate] = useState(bill.date);
  const [editNotes, setEditNotes] = useState(bill.notes || '');
  const [editItems, setEditItems] = useState<BillItem[]>(() =>
    bill.items.map((it) => ({ ...it }))
  );
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newCat, setNewCat] = useState<string>('Vegetables');

  function startEditing() {
    setEditStore(bill.store);
    setEditDate(bill.date);
    setEditNotes(bill.notes || '');
    setEditItems(bill.items.map((it) => ({ ...it })));
    setConfirmDelete(false);
    setEditing(true);
  }

  function handleSaveEdit() {
    if (editItems.length === 0) {
      onToast('Keep at least 1 item or delete the bill', 'error');
      return;
    }
    const newTotal = editItems.reduce((s, it) => s + (Number(it.price) || 0), 0);
    const updated: Bill = {
      ...bill,
      store: editStore.trim() || 'Unknown Store',
      date: editDate || bill.date,
      notes: editNotes.trim(),
      items: editItems,
      total: parseFloat(newTotal.toFixed(2)),
    };
    onUpdate(updated);
    setEditing(false);
  }

  function handleAddEditItem() {
    const trimmed = newName.trim();
    if (!trimmed) {
      onToast('Enter item name', 'error');
      return;
    }
    setEditItems((prev) => [
      ...prev,
      {
        name: trimmed,
        price: Math.max(0, parseFloat(newPrice) || 0),
        qty: 1,
        category: newCat,
      },
    ]);
    setNewName('');
    setNewPrice('');
  }

  async function handleTranslate() {
    if (!bill.photo) return;
    const controller = new AbortController();
    onLoading('🇬🇧 Translating bill to English...', controller);

    try {
      const { base64, mimeType } = await photoSrcToBase64(bill.photo);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKeyOverride) headers['x-gemini-key'] = apiKeyOverride;

      const res = await fetch('/api/translate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          storeName: bill.store,
          dateStr: bill.date,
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

  const editTotal = editItems.reduce((s, it) => s + (Number(it.price) || 0), 0);

  return (
    <>
      <ModalShell title={editing ? `Edit · ${bill.store}` : bill.store} onClose={onClose} tall={editing}>
        <div className="space-y-4">
          {!editing ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-xl bg-[var(--card)] px-3 py-1.5">
                    📅 <strong>{formatDate(bill.date)}</strong>
                  </span>
                  <span className="rounded-xl bg-[var(--card)] px-3 py-1.5">
                    📦 <strong>{bill.items.length} items</strong>
                  </span>
                  <span className="tabular-nums rounded-xl bg-[var(--card)] px-3 py-1.5">
                    💰 <strong>{formatCurrency(bill.total, currency)}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={startEditing}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-light)] bg-[var(--card)] px-3 py-1.5 text-xs font-semibold transition hover:border-indigo-500 active:scale-95"
                >
                  <Pencil className="h-3.5 w-3.5 text-[var(--primary-light)]" />
                  Edit
                </button>
              </div>

              {bill.photo && (
                <button
                  type="button"
                  onClick={() => setZoomed(true)}
                  className="group relative block w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-2"
                >
                  <img
                    src={bill.photo}
                    alt="Receipt"
                    className="mx-auto max-h-56 rounded-xl object-contain"
                  />
                  <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-sm">
                    <ZoomIn className="h-3 w-3" /> Tap to zoom
                  </span>
                </button>
              )}

              {bill.notes && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
                  📝 {bill.notes}
                </div>
              )}

              <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3.5">
                {bill.items.map((item, idx) => {
                  const hasOrig =
                    item.nameOriginal &&
                    item.nameOriginal.toLowerCase() !== item.name.toLowerCase();
                  return (
                    <div key={`${item.name}-${idx}`} className="flex items-center gap-2 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium">
                          {CAT_ICONS[item.category] || '📦'} {item.name}
                          {item.qty > 1 ? ` ×${item.qty}` : ''}
                        </div>
                        {hasOrig && (
                          <div className="text-[11px] text-[var(--text-muted)]">
                            🇩🇪 {item.nameOriginal}
                          </div>
                        )}
                      </div>
                      <span className="rounded-lg bg-[var(--card2)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                        {item.category}
                      </span>
                      <span className="tabular-nums text-sm font-semibold text-[var(--primary-light)]">
                        {formatCurrency(item.price, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[var(--card)] px-4 py-3 text-base font-bold">
                <span>Total</span>
                <span className="tabular-nums text-[var(--primary-light)]">
                  {formatCurrency(bill.total, currency)}
                </span>
              </div>

              {bill.photo && (
                <button
                  type="button"
                  onClick={handleTranslate}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-4 py-2.5 text-sm font-semibold hover:border-indigo-500"
                >
                  <Languages className="h-4 w-4" />
                  🇬🇧 Translate Full Bill to English
                </button>
              )}

              {confirmDelete ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-4 py-2.5 text-sm font-semibold hover:border-indigo-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(bill.id)}
                    className="flex items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                    Confirm Delete
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-500/15 px-4 py-2.5 text-sm font-semibold text-red-400 hover:bg-red-500/25"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Bill
                </button>
              )}
            </>
          ) : (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Store Name
                  </label>
                  <input
                    type="text"
                    value={editStore}
                    onChange={(e) => setEditStore(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Date
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                  Notes
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional notes..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--text-muted)]">
                  Items ({editItems.length})
                </div>
                <div className="space-y-2">
                  {editItems.map((it, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-[1fr_76px_auto] gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-2 sm:grid-cols-[1fr_80px_115px_auto]"
                    >
                      <input
                        type="text"
                        value={it.name}
                        onChange={(e) =>
                          setEditItems((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                          )
                        }
                        className="rounded-lg border border-[var(--border)] bg-[var(--bg2)] px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={it.price}
                        onChange={(e) =>
                          setEditItems((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, price: Math.max(0, parseFloat(e.target.value) || 0) }
                                : row
                            )
                          )
                        }
                        className="tabular-nums rounded-lg border border-[var(--border)] bg-[var(--bg2)] px-2 py-1.5 text-xs outline-none focus:border-indigo-500"
                      />
                      <select
                        value={it.category}
                        onChange={(e) =>
                          setEditItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, category: e.target.value } : row
                            )
                          )
                        }
                        className="col-span-2 rounded-lg border border-[var(--border)] bg-[var(--bg2)] px-2 py-1.5 text-xs outline-none focus:border-indigo-500 sm:col-span-1"
                      >
                        {GROCERY_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {CAT_ICONS[c]} {c}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setEditItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/20 hover:text-red-400"
                        title="Remove item"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add Item inside edit */}
                <div className="grid grid-cols-[1fr_76px_auto] gap-1.5 rounded-2xl bg-[var(--card)] p-2 sm:grid-cols-[1fr_80px_115px_auto]">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Add item..."
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg2)] px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder={`${currency}0.00`}
                    className="tabular-nums rounded-lg border border-[var(--border)] bg-[var(--bg2)] px-2 py-1.5 text-xs outline-none focus:border-indigo-500"
                  />
                  <select
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value)}
                    className="col-span-2 rounded-lg border border-[var(--border)] bg-[var(--bg2)] px-2 py-1.5 text-xs outline-none focus:border-indigo-500 sm:col-span-1"
                  >
                    {GROCERY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CAT_ICONS[c]} {c}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddEditItem}
                    className="inline-flex items-center justify-center rounded-lg bg-[var(--card2)] px-2.5 py-1.5 text-xs font-semibold hover:bg-indigo-600 hover:text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[var(--card)] px-4 py-3 text-sm font-bold">
                <span>New Total</span>
                <span className="tabular-nums text-[var(--primary-light)]">
                  {formatCurrency(editTotal, currency)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-4 py-2.5 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
                >
                  <Check className="h-4 w-4" /> Save Changes
                </button>
              </div>
            </div>
          )}
        </div>
      </ModalShell>

      {zoomed && bill.photo && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setZoomed(false)}
        >
          <button
            type="button"
            onClick={() => setZoomed(false)}
            className="absolute top-4 right-4 rounded-full bg-white/15 p-2 text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={bill.photo}
            alt="Receipt zoomed"
            className="max-h-[90dvh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </>
  );
}

export function ItemDetailModal({
  item,
  currency,
  theme,
  onClose,
}: {
  item: TrackedItem;
  currency: CurrencySymbol;
  theme: ThemeId;
  onClose: () => void;
}) {
  const sorted = [...item.purchases].sort((a, b) => b.date.localeCompare(a.date));
  const avg = sorted.reduce((s, p) => s + p.price, 0) / Math.max(sorted.length, 1);
  const min = Math.min(...sorted.map((p) => p.price));
  const max = Math.max(...sorted.map((p) => p.price));
  const chrono = [...sorted].reverse();

  return (
    <ModalShell title={item.name} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--card)] text-2xl">
            {CAT_ICONS[item.category] || '📦'}
          </div>
          <div>
            <h4 className="text-base font-bold">{item.name}</h4>
            <p className="text-xs text-[var(--text-muted)]">
              {item.category} · Bought {sorted.length}×
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-indigo-500/25 bg-[var(--card)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Average</div>
            <div className="tabular-nums text-sm font-bold text-[var(--primary-light)]">
              {formatCurrency(avg, currency)}
            </div>
          </div>
          <div className="rounded-2xl border border-emerald-500/25 bg-[var(--card)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Lowest</div>
            <div className="tabular-nums text-sm font-bold text-emerald-400">
              {formatCurrency(min, currency)}
            </div>
          </div>
          <div className="rounded-2xl border border-orange-500/25 bg-[var(--card)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Highest</div>
            <div className="tabular-nums text-sm font-bold text-orange-400">
              {formatCurrency(max, currency)}
            </div>
          </div>
          <div className="rounded-2xl border border-purple-500/25 bg-[var(--card)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Times Bought</div>
            <div className="tabular-nums text-sm font-bold text-purple-400">{sorted.length}</div>
          </div>
        </div>

        <div>
          <h5 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Purchase History
          </h5>
          <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3.5">
            {sorted.map((p, idx) => {
              const prev = sorted[idx + 1];
              let trend = null;
              if (prev) {
                if (p.price > prev.price) trend = <span className="text-red-400">↑</span>;
                else if (p.price < prev.price)
                  trend = <span className="text-emerald-400">↓</span>;
                else trend = <span className="text-[var(--text-muted)]">-</span>;
              }
              return (
                <div
                  key={`${p.billId}-${idx}`}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div>
                    <div className="font-medium">{formatDate(p.date)}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">🏪 {p.store}</div>
                  </div>
                  <div className="tabular-nums text-sm font-semibold">
                    {trend} {formatCurrency(p.price, currency)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <h5 className="mb-2 text-xs font-semibold">Price Trend</h5>
          <ItemPriceLineChart
            labels={chrono.map((p) => formatDate(p.date))}
            prices={chrono.map((p) => p.price)}
            currency={currency}
            theme={theme}
          />
        </div>
      </div>
    </ModalShell>
  );
}

export function TranslationModal({
  data,
  currency,
  onClose,
}: {
  data: FullTranslation;
  currency: CurrencySymbol;
  onClose: () => void;
}) {
  const grouped: Record<string, FullTranslation['items']> = {};
  (data.items || []).forEach((item) => {
    const cat = item.category || 'Other';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(item);
  });

  return (
    <ModalShell title="🇬🇧 Full English Translation" onClose={onClose} tall>
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="text-2xl">🏪</div>
          <div>
            <div className="text-sm font-bold">{data.storeName || 'Unknown Store'}</div>
            {data.address && (
              <div className="text-xs text-[var(--text-muted)]">{data.address}</div>
            )}
            {data.date && (
              <div className="text-xs text-[var(--text-muted)]">📅 {data.date}</div>
            )}
          </div>
        </div>

        {Object.entries(grouped).map(([cat, catItems]) => {
          const catTotal = catItems.reduce((s, i) => s + (Number(i.totalPrice) || 0), 0);
          return (
            <div
              key={cat}
              className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]"
            >
              <div
                className="flex items-center justify-between bg-[var(--card2)] px-3.5 py-2 text-xs font-semibold"
                style={{ borderLeft: `3px solid ${TRANSLATION_CAT_COLORS[cat] || '#8888a8'}` }}
              >
                <span>
                  {CAT_ICONS[cat] || '📦'} {cat}
                </span>
                <span className="tabular-nums">{formatCurrency(catTotal, currency)}</span>
              </div>
              <div className="divide-y divide-[var(--border)] px-3.5">
                {catItems.map((item, idx) => (
                  <div
                    key={`${item.nameOriginal}-${idx}`}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">
                        {item.nameEnglish || item.nameOriginal}
                      </div>
                      {item.nameOriginal && item.nameOriginal !== item.nameEnglish && (
                        <div className="text-[11px] text-[var(--text-muted)]">
                          🇩🇪 {item.nameOriginal}
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      {item.qty > 1 && (
                        <div className="tabular-nums text-[10px] text-[var(--text-muted)]">
                          ×{item.qty} @ {formatCurrency(item.unitPrice, currency)}
                        </div>
                      )}
                      <div
                        className={`tabular-nums text-sm font-semibold ${
                          cat === 'Discount' ? 'text-emerald-400' : 'text-[var(--primary-light)]'
                        }`}
                      >
                        {formatCurrency(item.totalPrice, currency)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        <div className="space-y-1.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 text-sm">
          {Boolean(data.subtotal) && (
            <div className="flex justify-between text-[var(--text-muted)]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(data.subtotal, currency)}</span>
            </div>
          )}
          {Boolean(data.tax) && (
            <div className="flex justify-between text-[var(--text-muted)]">
              <span>Tax (MwSt)</span>
              <span className="tabular-nums">{formatCurrency(data.tax, currency)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base font-bold">
            <span>Total</span>
            <span className="tabular-nums text-[var(--primary-light)]">
              {formatCurrency(data.total, currency)}
            </span>
          </div>
          {data.paymentMethod && (
            <div className="flex justify-between text-xs text-[var(--text-muted)]">
              <span>Payment</span>
              <span>{data.paymentMethod}</span>
            </div>
          )}
        </div>

        {data.notes && (
          <div className="rounded-xl bg-[var(--card)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
            ℹ️ {data.notes}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

export function ExpenseEditModal({
  expense,
  currency,
  onClose,
  onSave,
}: {
  expense: Expense;
  currency: CurrencySymbol;
  onClose: () => void;
  onSave: (updated: Expense) => void;
}) {
  const [desc, setDesc] = useState(expense.desc);
  const [amount, setAmount] = useState(String(expense.amount));
  const [category, setCategory] = useState(expense.category);
  const [date, setDate] = useState(expense.date);
  const [store, setStore] = useState(expense.store || '');
  const [notes, setNotes] = useState(expense.notes || '');
  const [error, setError] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsedAmt = parseFloat(amount);
    if (!desc.trim()) {
      setError('Enter a description');
      return;
    }
    if (!parsedAmt || parsedAmt <= 0) {
      setError('Enter a valid amount');
      return;
    }
    onSave({
      ...expense,
      desc: desc.trim(),
      amount: parseFloat(parsedAmt.toFixed(2)),
      category,
      date: date || expense.date,
      store: store.trim(),
      notes: notes.trim(),
    });
  }

  return (
    <ModalShell title="Edit Quick Expense" onClose={onClose} tall>
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Description *
          </label>
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Amount ({currency}) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="tabular-nums w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Date *
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
            Category
          </label>
          <div className="flex flex-wrap gap-1.5">
            {EXPENSE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  category === cat
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-[var(--border)] bg-[var(--card2)] text-[var(--text-muted)]'
                }`}
              >
                <span>{CAT_ICONS[cat] || '📦'}</span>
                <span>{cat}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Store / Place
          </label>
          <input
            type="text"
            value={store}
            onChange={(e) => setStore(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Notes
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-4 py-2.5 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            <Check className="h-4 w-4" /> Save Changes
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function SettingsModal({
  settings,
  onClose,
  onSave,
  onExportBackup,
  onImportBackup,
  onClearAll,
}: {
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: AppSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => Promise<void>;
  onClearAll: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(settings.name);
  const [budget, setBudget] = useState(settings.budget ? String(settings.budget) : '');
  const [monthlyIncome, setMonthlyIncome] = useState(
    settings.monthlyIncome ? String(settings.monthlyIncome) : ''
  );
  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, number>>(
    () => ({ ...(settings.categoryBudgets || {}) })
  );
  const [newCatName, setNewCatName] = useState<string>('Groceries');
  const [newCatLimit, setNewCatLimit] = useState('');
  const [apiKey, setApiKey] = useState(settings.apiKey || '');
  const [currency, setCurrency] = useState<CurrencySymbol>(settings.currency || '€');
  const [theme, setTheme] = useState<ThemeId>(settings.theme || 'obsidian');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  function handleAddCategoryBudget() {
    const val = parseFloat(newCatLimit);
    if (!val || val <= 0) return;
    setCategoryBudgets((prev) => ({ ...prev, [newCatName]: parseFloat(val.toFixed(2)) }));
    setNewCatLimit('');
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportError('');
    try {
      const text = await file.text();
      await onImportBackup(text);
      onClose();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import backup');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  }

  return (
    <ModalShell title="Settings & Appearance" onClose={onClose} tall>
      <div className="space-y-4">
        {/* Theme Selector */}
        <div>
          <label className="mb-2 block text-xs font-medium text-[var(--text-muted)]">
            Theme
          </label>
          <div className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map((t) => {
              const active = theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`flex flex-col items-start rounded-2xl border p-2.5 text-left transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-500/15'
                      : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--border-light)]'
                  }`}
                >
                  <span
                    className="mb-2 h-5 w-full rounded-lg border border-white/15"
                    style={{ backgroundColor: t.swatch }}
                  />
                  <span className="text-xs font-semibold">{t.label}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">{t.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Your Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ashish"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Monthly Income ({currency})
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={monthlyIncome}
              onChange={(e) => setMonthlyIncome(e.target.value)}
              placeholder="e.g. 850"
              className="tabular-nums w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Monthly Budget ({currency})
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="e.g. 600"
              className="tabular-nums w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Currency
          </label>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencySymbol)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          >
            <option value="€">€ Euro</option>
            <option value="₹">₹ INR</option>
            <option value="$">$ USD</option>
            <option value="£">£ GBP</option>
          </select>
        </div>

        {/* Category Budgets */}
        <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div>
            <div className="text-xs font-semibold">Category Budgets (Monthly)</div>
            <div className="text-[10px] text-[var(--text-muted)]">
              Note: &quot;Groceries&quot; includes all scanned grocery bills + Groceries expenses
            </div>
          </div>

          {Object.keys(categoryBudgets).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(categoryBudgets).map(([cat, cap]) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-light)] bg-[var(--card2)] px-2.5 py-1 text-xs font-medium"
                >
                  <span>{CAT_ICONS[cat] || '📦'}</span>
                  <span>{cat}</span>
                  <span className="tabular-nums font-bold text-[var(--primary-light)]">
                    {formatCurrency(cap, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCategoryBudgets((prev) => {
                        const next = { ...prev };
                        delete next[cat];
                        return next;
                      })
                    }
                    className="rounded-full p-0.5 text-[var(--text-muted)] hover:text-red-400"
                    title="Remove limit"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-[1fr_80px_auto] gap-1.5">
            <select
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-2.5 py-2 text-xs outline-none focus:border-indigo-500"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CAT_ICONS[c] || '📦'} {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              step="1"
              value={newCatLimit}
              onChange={(e) => setNewCatLimit(e.target.value)}
              placeholder={`${currency}150`}
              className="tabular-nums rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-2.5 py-2 text-xs outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={handleAddCategoryBudget}
              className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Set
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Custom Gemini API Key (optional)
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Leave blank to use server key"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
          <p className="mt-1 text-[11px] text-[var(--text-dim)]">
            Uses your hosted GEMINI_API_KEY env var by default.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onSave({
              name: name.trim(),
              budget: parseFloat(budget) || 0,
              monthlyIncome: parseFloat(monthlyIncome) || 0,
              categoryBudgets,
              apiKey: apiKey.trim(),
              currency,
              theme,
            })
          }
          className="w-full rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-500"
        >
          Save Settings
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-3 py-2.5 text-xs font-semibold hover:border-indigo-500"
          >
            <Download className="h-4 w-4" />
            Export JSON
          </button>

          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-3 py-2.5 text-xs font-semibold hover:border-emerald-500 disabled:opacity-50"
          >
            <Upload className="h-4 w-4 text-emerald-400" />
            {importing ? 'Restoring...' : 'Restore JSON'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>

        {importError && <p className="text-xs text-red-400">{importError}</p>}

        {confirmClear ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-4 py-2.5 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="rounded-2xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-500"
            >
              Confirm Clear All
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="w-full rounded-2xl bg-red-500/15 px-4 py-2.5 text-sm font-semibold text-red-400 hover:bg-red-500/25"
          >
            🗑️ Clear All Data
          </button>
        )}
      </div>
    </ModalShell>
  );
}
