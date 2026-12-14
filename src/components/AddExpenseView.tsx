'use client';

import { useState } from 'react';
import { PlusCircle, Sparkles } from 'lucide-react';
import { CAT_ICONS, EXPENSE_CATEGORIES } from '@/lib/constants';
import { generateId, todayStr } from '@/lib/format';
import type { CurrencySymbol, Expense } from '@/types/expense';

interface AddExpenseViewProps {
  currency: CurrencySymbol;
  apiKeyOverride?: string;
  initialDate?: string;
  onAddExpense: (expense: Expense) => void;
  onToast: (msg: string, type?: 'success' | 'error' | '') => void;
}

const SMART_EXAMPLES = [
  '€4.80 coffee at Mensa yesterday',
  '€12.50 Uber ride home',
  '€3.40 bread at Lidl',
];

export function AddExpenseView({
  currency,
  apiKeyOverride,
  initialDate,
  onAddExpense,
  onToast,
}: AddExpenseViewProps) {
  const [smartText, setSmartText] = useState('');
  const [parsing, setParsing] = useState(false);

  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Groceries');
  const [date, setDate] = useState(initialDate || todayStr());
  const [store, setStore] = useState('');
  const [notes, setNotes] = useState('');

  async function handleSmartFill(textOverride?: string) {
    const query = (textOverride ?? smartText).trim();
    if (!query) {
      onToast('Type something like "€4.80 coffee at Mensa yesterday"', 'error');
      return;
    }

    setParsing(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKeyOverride) headers['x-gemini-key'] = apiKeyOverride;

      const res = await fetch('/api/parse-expense', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: query,
          today: initialDate || todayStr(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);

      const exp = data.expense as {
        desc: string;
        amount: number;
        category: string;
        date: string;
        store: string;
        notes: string;
      };

      setDesc(exp.desc || '');
      if (exp.amount > 0) setAmount(String(exp.amount));
      if (exp.category) setCategory(exp.category);
      if (exp.date) setDate(exp.date);
      setStore(exp.store || '');
      if (exp.notes) setNotes(exp.notes);
      setSmartText('');
      onToast('✨ Filled by AI — review & save!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Smart fill failed', 'error');
    } finally {
      setParsing(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedDesc = desc.trim();
    const parsedAmount = parseFloat(amount);

    if (!trimmedDesc) {
      onToast('Enter a description', 'error');
      return;
    }
    if (!parsedAmount || parsedAmount <= 0) {
      onToast('Enter a valid amount', 'error');
      return;
    }
    if (!date) {
      onToast('Select a date', 'error');
      return;
    }

    onAddExpense({
      id: generateId(),
      desc: trimmedDesc,
      amount: parseFloat(parsedAmount.toFixed(2)),
      category,
      date,
      store: store.trim(),
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    });

    setDesc('');
    setAmount('');
    setStore('');
    setNotes('');
    setDate(todayStr());
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Quick Expense</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Type one line for AI to fill, or enter manually below
        </p>
      </div>

      {/* One-Line AI Smart Fill */}
      <div className="space-y-2.5 rounded-3xl border border-indigo-500/30 bg-[var(--card)] p-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-light)]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>AI Smart Quick Add</span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={smartText}
            onChange={(e) => setSmartText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSmartFill();
              }
            }}
            placeholder='e.g. "€4.80 coffee at Mensa yesterday"'
            className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
          <button
            type="button"
            disabled={parsing}
            onClick={() => handleSmartFill()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500 active:scale-95 disabled:opacity-60"
          >
            <Sparkles className={`h-3.5 w-3.5 ${parsing ? 'animate-spin' : ''}`} />
            {parsing ? 'Filling...' : 'Fill'}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SMART_EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={parsing}
              onClick={() => {
                setSmartText(ex);
                handleSmartFill(ex);
              }}
              className="rounded-full border border-[var(--border)] bg-[var(--card2)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-muted)] transition hover:border-indigo-500/50 hover:text-[var(--text)]"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Big Amount Card */}
        <div
          className="rounded-3xl border border-[var(--border)] p-5"
          style={{ background: 'var(--hero-gradient), var(--card)' }}
        >
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Amount *
          </label>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-[var(--text-muted)]">{currency}</span>
            <input
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="tabular-nums w-full bg-transparent text-4xl font-extrabold tracking-tight outline-none placeholder:text-[var(--text-dim)]"
            />
          </div>
        </div>

        {/* Details Card */}
        <div className="space-y-4 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
              Description *
            </label>
            <input
              type="text"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="e.g. Coffee at Starbucks, Train ticket..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
          </div>

          {/* Tap-to-pick Category Chips */}
          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-muted)]">
              Category
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_CATEGORIES.map((cat) => {
                const selected = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                      selected
                        ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                        : 'border-[var(--border)] bg-[var(--card2)] text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <span>{CAT_ICONS[cat] || '📦'}</span>
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
                Date *
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
                Store / Place
              </label>
              <input
                type="text"
                value={store}
                onChange={(e) => setStore(e.target.value)}
                placeholder="e.g. REWE, DB, Mensa"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 active:scale-[0.98]"
          >
            <PlusCircle className="h-4 w-4" />
            Save Expense
          </button>
        </div>
      </form>
    </div>
  );
}
