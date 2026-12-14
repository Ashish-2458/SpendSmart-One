'use client';

import { useState } from 'react';
import { X, Check, Repeat } from 'lucide-react';
import { CAT_ICONS, EXPENSE_CATEGORIES, RECURRING_PRESETS } from '@/lib/constants';
import { generateId } from '@/lib/format';
import type { CurrencySymbol, RecurringExpense } from '@/types/expense';

interface RecurringModalProps {
  initial?: RecurringExpense | null;
  currency: CurrencySymbol;
  onClose: () => void;
  onSave: (rec: RecurringExpense) => void;
}

export function RecurringModal({
  initial,
  currency,
  onClose,
  onSave,
}: RecurringModalProps) {
  const [title, setTitle] = useState(initial?.title || '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [category, setCategory] = useState(initial?.category || 'Rent');
  const [dayOfMonth, setDayOfMonth] = useState(String(initial?.dayOfMonth || 1));
  const [autoLog, setAutoLog] = useState(initial ? initial.autoLog : true);
  const [active, setActive] = useState(initial ? initial.active : true);
  const [notes, setNotes] = useState(initial?.notes || '');
  const [error, setError] = useState('');

  function applyPreset(p: (typeof RECURRING_PRESETS)[number]) {
    setTitle(p.title);
    setAmount(String(p.amount));
    setCategory(p.category);
    setDayOfMonth(String(p.dayOfMonth));
    setError('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    const parsedAmt = parseFloat(amount);
    const parsedDay = Math.min(31, Math.max(1, parseInt(dayOfMonth, 10) || 1));

    if (!cleanTitle) {
      setError('Enter a name (e.g. Rent or Mobile Plan)');
      return;
    }
    if (!parsedAmt || parsedAmt <= 0) {
      setError('Enter a valid monthly amount');
      return;
    }

    onSave({
      id: initial?.id || generateId(),
      title: cleanTitle,
      amount: parseFloat(parsedAmt.toFixed(2)),
      category,
      dayOfMonth: parsedDay,
      autoLog,
      active,
      lastLoggedMonth: initial?.lastLoggedMonth,
      notes: notes.trim(),
      createdAt: initial?.createdAt || new Date().toISOString(),
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-sheet-up relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl border border-[var(--border)] bg-[var(--bg2)] shadow-2xl sm:rounded-3xl">
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border-light)] sm:hidden" />
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex items-center gap-2 text-base font-bold">
            <Repeat className="h-4 w-4 text-[var(--primary-light)]" />
            <span>{initial ? 'Edit Recurring Bill' : 'Add Recurring Bill'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--card2)] hover:text-[var(--text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            {!initial && (
              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Quick Presets
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RECURRING_PRESETS.map((p) => (
                    <button
                      key={p.title}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-xs font-medium transition hover:border-indigo-500 active:scale-95"
                    >
                      <span>{CAT_ICONS[p.category] || '📦'}</span>
                      <span>{p.title}</span>
                      <span className="tabular-nums text-[var(--primary-light)]">
                        {currency}
                        {p.amount}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Name *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Rent, Mobile Plan, WiFi..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                  Monthly Amount ({currency}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="tabular-nums w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                  Billing Day (1–31)
                </label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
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

            <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 text-xs">
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">Auto-log on due date</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Automatically adds to expenses on day {dayOfMonth || 1} each month
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoLog}
                  onChange={(e) => setAutoLog(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>

              {initial && (
                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[var(--border)] pt-2">
                  <div>
                    <div className="font-semibold">Active</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Pause if temporarily cancelled
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note (e.g. landlord, provider...)"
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
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                <Check className="h-4 w-4" /> Save
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
