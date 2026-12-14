'use client';

import { useMemo, useState } from 'react';
import { Search, X, Camera } from 'lucide-react';
import { CAT_ICONS, GROCERY_CATEGORIES } from '@/lib/constants';
import { formatCurrency } from '@/lib/format';
import type { Bill, CurrencySymbol, NavTab, TrackedItem } from '@/types/expense';

interface ItemsViewProps {
  bills: Bill[];
  currency: CurrencySymbol;
  initialSearch?: string;
  onSelectItem: (item: TrackedItem) => void;
  onNavigate: (tab: NavTab) => void;
}

export function ItemsView({
  bills,
  currency,
  initialSearch = '',
  onSelectItem,
  onNavigate,
}: ItemsViewProps) {
  const [search, setSearch] = useState(initialSearch);
  const [category, setCategory] = useState('');

  const items = useMemo(() => {
    const itemMap: Record<string, TrackedItem> = {};
    bills.forEach((bill) => {
      bill.items.forEach((item) => {
        const key = item.name.toLowerCase().trim();
        if (!itemMap[key]) {
          itemMap[key] = {
            name: item.name,
            category: item.category,
            purchases: [],
          };
        }
        itemMap[key].purchases.push({
          date: bill.date,
          store: bill.store,
          price: item.price,
          billId: bill.id,
        });
      });
    });

    const q = search.trim().toLowerCase();
    return Object.values(itemMap)
      .filter((i) => {
        if (q && !i.name.toLowerCase().includes(q)) return false;
        if (category && i.category !== category) return false;
        return true;
      })
      .sort((a, b) => b.purchases.length - a.purchases.length);
  }, [bills, search, category]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Item Tracker</h2>
          <p className="text-xs text-[var(--text-muted)]">Compare item prices across receipts</p>
        </div>
        <span className="rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-[11px] font-medium text-[var(--text-muted)]">
          {items.length} tracked
        </span>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search items (e.g. Milk, Potatoes, Bread)..."
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--card)] py-2.5 pr-9 pl-10 text-sm outline-none focus:border-indigo-500"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--card2)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Horizontal Scrollable Category Chips */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategory('')}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
            category === ''
              ? 'border-indigo-500 bg-indigo-600 text-white'
              : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          All
        </button>
        {GROCERY_CATEGORIES.map((c) => {
          const active = category === c;
          return (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(active ? '' : c)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <span>{CAT_ICONS[c]}</span>
              <span>{c}</span>
            </button>
          );
        })}
      </div>

      {items.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] py-12 text-center">
          <div className="mb-2 text-3xl">📦</div>
          <p className="text-sm font-semibold">No items found</p>
          <p className="mb-4 text-xs text-[var(--text-muted)]">
            {search || category
              ? 'Try another keyword or clear your filters.'
              : 'Scan a grocery bill to track item prices over time.'}
          </p>
          {!search && !category && (
            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Camera className="h-3.5 w-3.5" /> Scan Receipt
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map((item) => {
            const sorted = [...item.purchases].sort((a, b) => b.date.localeCompare(a.date));
            const latest = sorted[0]?.price ?? 0;
            const prev = sorted[1]?.price;

            let trendBadge = null;
            if (prev !== undefined) {
              const diff = latest - prev;
              if (diff > 0.005) {
                trendBadge = (
                  <span className="tabular-nums mt-1 inline-flex items-center rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-400">
                    ↑ +{formatCurrency(diff, currency)}
                  </span>
                );
              } else if (diff < -0.005) {
                trendBadge = (
                  <span className="tabular-nums mt-1 inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                    ↓ -{formatCurrency(Math.abs(diff), currency)}
                  </span>
                );
              } else {
                trendBadge = (
                  <span className="mt-1 inline-flex items-center rounded-full bg-[var(--card2)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                    = steady
                  </span>
                );
              }
            }

            return (
              <button
                key={item.name.toLowerCase()}
                type="button"
                onClick={() => onSelectItem(item)}
                className="flex flex-col items-start rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4 text-left transition hover:border-indigo-500/50 active:scale-[0.98]"
              >
                <div className="mb-2.5 flex w-full items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--card2)] text-xl">
                    {CAT_ICONS[item.category] || '📦'}
                  </span>
                  <span className="tabular-nums rounded-full bg-[var(--card2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                    {item.purchases.length}×
                  </span>
                </div>
                <div className="line-clamp-2 w-full text-sm font-semibold">{item.name}</div>
                <div className="text-[11px] text-[var(--text-muted)]">{item.category}</div>
                <div className="tabular-nums mt-2 text-lg font-extrabold text-[var(--primary-light)]">
                  {formatCurrency(latest, currency)}
                </div>
                {trendBadge}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
