'use client';

import { useMemo, useState } from 'react';
import {
  Trash2,
  Search,
  X,
  Camera,
  PlusCircle,
  Pencil,
  Repeat,
  Plus,
  Play,
  Pause,
  CheckCircle2,
} from 'lucide-react';
import { CAT_ICONS } from '@/lib/constants';
import {
  formatCurrency,
  formatDate,
  getCurrentMonthKey,
  getMonthKey,
  getMonthLabel,
} from '@/lib/format';
import type { Bill, CurrencySymbol, Expense, NavTab, RecurringExpense } from '@/types/expense';

interface BillsViewProps {
  bills: Bill[];
  expenses: Expense[];
  recurring: RecurringExpense[];
  currency: CurrencySymbol;
  onSelectBill: (bill: Bill) => void;
  onSelectExpense: (expense: Expense) => void;
  onDeleteBill: (id: string) => void;
  onDeleteExpense: (id: string) => void;
  onAddRecurring: () => void;
  onEditRecurring: (rec: RecurringExpense) => void;
  onDeleteRecurring: (id: string) => void;
  onLogRecurringNow: (rec: RecurringExpense) => void;
  onToggleRecurringActive: (rec: RecurringExpense) => void;
  onNavigate: (tab: NavTab) => void;
}

export function BillsView({
  bills,
  expenses,
  recurring,
  currency,
  onSelectBill,
  onSelectExpense,
  onDeleteBill,
  onDeleteExpense,
  onAddRecurring,
  onEditRecurring,
  onDeleteRecurring,
  onLogRecurringNow,
  onToggleRecurringActive,
  onNavigate,
}: BillsViewProps) {
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [subTab, setSubTab] = useState<'bills' | 'expenses' | 'recurring'>('bills');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const currentMonth = getCurrentMonthKey();

  const months = useMemo(() => {
    const keys = new Set<string>();
    bills.forEach((b) => {
      const k = getMonthKey(b.date);
      if (k) keys.add(k);
    });
    expenses.forEach((e) => {
      const k = getMonthKey(e.date);
      if (k) keys.add(k);
    });
    return Array.from(keys).sort().reverse();
  }, [bills, expenses]);

  const groupedBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = bills.filter((b) => {
      if (monthFilter && getMonthKey(b.date) !== monthFilter) return false;
      if (q) {
        const storeMatch = b.store.toLowerCase().includes(q);
        const itemMatch = b.items.some((i) => i.name.toLowerCase().includes(q));
        if (!storeMatch && !itemMatch) return false;
      }
      return true;
    });

    const grouped: Record<string, Bill[]> = {};
    filtered.forEach((b) => {
      const mk = getMonthKey(b.date);
      if (!grouped[mk]) grouped[mk] = [];
      grouped[mk].push(b);
    });

    return Object.entries(grouped).sort((a, b) => b[0].localeCompare(a[0]));
  }, [bills, search, monthFilter]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (monthFilter && getMonthKey(e.date) !== monthFilter) return false;
      if (q) {
        const match =
          e.desc.toLowerCase().includes(q) ||
          e.store.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [expenses, search, monthFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Activity</h2>
          <p className="text-xs text-[var(--text-muted)]">
            {bills.length} bill{bills.length !== 1 ? 's' : ''} · {expenses.length} quick expense
            {expenses.length !== 1 ? 's' : ''}
          </p>
        </div>

        <div className="inline-flex rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('bills')}
            className={`rounded-xl px-3 py-1.5 font-semibold transition ${
              subTab === 'bills'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Bills ({bills.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`rounded-xl px-3 py-1.5 font-semibold transition ${
              subTab === 'expenses'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Expenses ({expenses.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('recurring')}
            className={`rounded-xl px-3 py-1.5 font-semibold transition ${
              subTab === 'recurring'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Recurring ({recurring.length})
          </button>
        </div>
      </div>

      {/* Filters */}
      {subTab !== 'recurring' && (
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search store, item, or expense..."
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
        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className="rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 sm:w-48"
        >
          <option value="">All Months</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {getMonthLabel(m)}
            </option>
          ))}
        </select>
      </div>
      )}

      {subTab === 'bills' ? (
        groupedBills.length === 0 ? (
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] py-12 text-center">
            <div className="mb-2 text-3xl">🧾</div>
            <p className="text-sm font-semibold">No bills found</p>
            <p className="mb-4 text-xs text-[var(--text-muted)]">
              {search || monthFilter
                ? 'Try clearing your search or month filter.'
                : 'Scan a receipt to see it listed here.'}
            </p>
            {!search && !monthFilter && (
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
          <div className="space-y-5">
            {groupedBills.map(([monthKey, monthBills]) => {
              const groupTotal = monthBills.reduce((s, b) => s + b.total, 0);
              return (
                <div key={monthKey} className="space-y-2.5">
                  <div className="flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <span>
                      {getMonthLabel(monthKey)} ({monthBills.length})
                    </span>
                    <span className="tabular-nums text-[var(--primary-light)]">
                      {formatCurrency(groupTotal, currency)}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {monthBills.map((bill) => {
                      const extraCount = Math.max(bill.items.length - 3, 0);
                      const isConfirming = confirmDeleteId === bill.id;
                      return (
                        <div
                          key={bill.id}
                          className="flex w-full items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 transition hover:border-indigo-500/50"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectBill(bill)}
                            className="flex min-w-0 flex-1 items-center gap-3.5 text-left active:scale-[0.99]"
                          >
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--bg2)] text-xl">
                              {bill.photo ? (
                                <img
                                  src={bill.photo}
                                  alt="Receipt"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                CAT_ICONS.Groceries
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-semibold">{bill.store}</div>
                              <div className="text-xs text-[var(--text-muted)]">
                                {formatDate(bill.date)} · {bill.items.length} item
                                {bill.items.length !== 1 ? 's' : ''}
                              </div>
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {bill.items.slice(0, 3).map((i, idx) => (
                                  <span
                                    key={`${i.name}-${idx}`}
                                    className="rounded-lg bg-[var(--card2)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]"
                                  >
                                    {CAT_ICONS[i.category] || '📦'} {i.name}
                                  </span>
                                ))}
                                {extraCount > 0 && (
                                  <span className="rounded-lg bg-[var(--card2)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-dim)]">
                                    +{extraCount} more
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="tabular-nums shrink-0 text-sm font-bold text-[var(--primary-light)]">
                              {formatCurrency(bill.total, currency)}
                            </div>
                          </button>

                          {isConfirming ? (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteBill(bill.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded-xl bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-500"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-xl bg-[var(--card2)] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                                title="Cancel delete"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(bill.id)}
                              className="shrink-0 rounded-xl p-2 text-[var(--text-muted)] transition hover:bg-red-500/15 hover:text-red-400 active:scale-95"
                              title="Delete bill"
                              aria-label={`Delete bill from ${bill.store}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : subTab === 'expenses' ? (
        filteredExpenses.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] py-12 text-center">
          <div className="mb-2 text-3xl">💸</div>
          <p className="text-sm font-semibold">No quick expenses found</p>
          <p className="mb-4 text-xs text-[var(--text-muted)]">
            Log coffee, transport, or dining from the Add tab.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('add')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <PlusCircle className="h-3.5 w-3.5" /> Quick Expense
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredExpenses.map((exp) => (
            <div
              key={exp.id}
              className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--card2)] text-xl">
                {CAT_ICONS[exp.category] || '📦'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{exp.desc}</div>
                <div className="truncate text-xs text-[var(--text-muted)]">
                  {formatDate(exp.date)} · {exp.category}
                  {exp.store ? ` · ${exp.store}` : ''}
                </div>
                {exp.notes && (
                  <div className="mt-0.5 truncate text-[11px] text-[var(--text-dim)]">
                    {exp.notes}
                  </div>
                )}
              </div>
              <div className="tabular-nums text-sm font-bold text-[var(--primary-light)]">
                {formatCurrency(exp.amount, currency)}
              </div>
              {confirmDeleteId === exp.id ? (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteExpense(exp.id);
                      setConfirmDeleteId(null);
                    }}
                    className="rounded-xl bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-500"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="rounded-xl bg-[var(--card2)] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                    title="Cancel delete"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onSelectExpense(exp)}
                    className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--card2)] hover:text-[var(--text)]"
                    title="Edit expense"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(exp.id)}
                    className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-red-500/20 hover:text-red-400"
                    title="Delete expense"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )
      ) : null}

      {subTab === 'recurring' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Monthly Fixed Bills
              </div>
              <div className="tabular-nums text-2xl font-extrabold text-[var(--primary-light)]">
                {formatCurrency(
                  recurring
                    .filter((r) => r.active)
                    .reduce((s, r) => s + (Number(r.amount) || 0), 0),
                  currency
                )}
                <span className="text-xs font-medium text-[var(--text-muted)]"> / mo</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onAddRecurring}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" /> Add Recurring
            </button>
          </div>

          {recurring.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] py-10 text-center">
              <div className="mb-2 text-3xl">🔁</div>
              <p className="text-sm font-semibold">No recurring bills yet</p>
              <p className="mb-4 text-xs text-[var(--text-muted)]">
                Add monthly Rent, Mobile Plan, WiFi, or subscriptions to auto-log each month.
              </p>
              <button
                type="button"
                onClick={onAddRecurring}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <Repeat className="h-3.5 w-3.5" /> Add Fixed Bill
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {recurring.map((rec) => {
                const isLoggedThisMonth =
                  rec.lastLoggedMonth === currentMonth ||
                  expenses.some((e) => e.id === `rec_${rec.id}_${currentMonth}`);
                const isConfirming = confirmDeleteId === rec.id;

                return (
                  <div
                    key={rec.id}
                    className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3.5 transition ${
                      rec.active
                        ? 'border-[var(--border)] bg-[var(--card)]'
                        : 'border-[var(--border)] bg-[var(--card)]/50 opacity-65'
                    }`}
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--card2)] text-xl">
                      {CAT_ICONS[rec.category] || '🔁'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold">{rec.title}</span>
                        {!rec.active && (
                          <span className="rounded-full bg-[var(--card2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                            Paused
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        Day {rec.dayOfMonth} monthly · {rec.category}
                        {rec.autoLog ? ' · Auto' : ' · Manual'}
                      </div>
                      <div className="mt-1">
                        {isLoggedThisMonth ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> Logged this month
                          </span>
                        ) : rec.active ? (
                          <button
                            type="button"
                            onClick={() => onLogRecurringNow(rec)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--primary-light)] hover:bg-indigo-500/25"
                          >
                            Log Now
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="tabular-nums text-sm font-bold text-[var(--primary-light)]">
                      {formatCurrency(rec.amount, currency)}
                    </div>

                    {isConfirming ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteRecurring(rec.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-xl bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-xl bg-[var(--card2)] p-1.5 text-[var(--text-muted)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onToggleRecurringActive(rec)}
                          className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--card2)] hover:text-[var(--text)]"
                          title={rec.active ? 'Pause' : 'Resume'}
                        >
                          {rec.active ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4 text-emerald-400" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditRecurring(rec)}
                          className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--card2)] hover:text-[var(--text)]"
                          title="Edit recurring"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rec.id)}
                          className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-red-500/20 hover:text-red-400"
                          title="Delete recurring"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
