'use client';

import { useMemo } from 'react';
import { Camera, Plus, ArrowUpRight, SlidersHorizontal, CalendarDays, Repeat, CheckCircle2, Target } from 'lucide-react';
import { CAT_ICONS } from '@/lib/constants';
import { formatCurrency, formatDate, getCurrentMonthKey, getMonthKey, getMonthLabel } from '@/lib/format';
import type { Bill, CurrencySymbol, Expense, NavTab, RecurringExpense, ThemeId } from '@/types/expense';
import { CategoryDoughnutChart, WeeklyBarChart } from './Charts';

interface DashboardViewProps {
  bills: Bill[];
  expenses: Expense[];
  recurring: RecurringExpense[];
  budget: number;
  monthlyIncome: number;
  categoryBudgets: Record<string, number>;
  currency: CurrencySymbol;
  userName: string;
  theme: ThemeId;
  onSelectBill: (bill: Bill) => void;
  onSelectTopItem: (itemName: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenSettings: () => void;
  onAddRecurring: () => void;
  onLogRecurringNow: (rec: RecurringExpense) => void;
}

export function DashboardView({
  bills,
  expenses,
  recurring,
  budget,
  monthlyIncome,
  categoryBudgets,
  currency,
  userName,
  theme,
  onSelectBill,
  onSelectTopItem,
  onNavigate,
  onOpenSettings,
  onAddRecurring,
  onLogRecurringNow,
}: DashboardViewProps) {
  const thisMonth = getCurrentMonthKey();
  const monthLabel = getMonthLabel(thisMonth);

  const {
    monthTotal,
    uniqueItemsCount,
    avgBill,
    weeklyLabels,
    weeklyAmounts,
    categoryEntries,
    monthCatTotals,
    topItems,
    recentBills,
  } = useMemo(() => {
    const monthBills = bills.filter((b) => getMonthKey(b.date) === thisMonth);
    const monthExpenses = expenses.filter((e) => getMonthKey(e.date) === thisMonth);

    const billTotal = monthBills.reduce((s, b) => s + (b.total || 0), 0);
    const expenseTotal = monthExpenses.reduce((s, e) => s + (e.amount || 0), 0);

    const itemSet = new Set(bills.flatMap((b) => b.items.map((i) => i.name.toLowerCase())));
    const avg = bills.length > 0 ? bills.reduce((s, b) => s + b.total, 0) / bills.length : 0;

    // Last 7 days
    const wLabels: string[] = [];
    const wAmounts: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${day}`;
      wLabels.push(d.toLocaleDateString('en-DE', { weekday: 'short' }));

      const bAmt = bills.filter((b) => b.date === dateStr).reduce((s, b) => s + b.total, 0);
      const eAmt = expenses.filter((e) => e.date === dateStr).reduce((s, e) => s + e.amount, 0);
      wAmounts.push(parseFloat((bAmt + eAmt).toFixed(2)));
    }

    // Category breakdown
    const catTotals: Record<string, number> = {};
    bills.forEach((b) => {
      b.items.forEach((item) => {
        const cat = item.category || 'Other';
        catTotals[cat] = (catTotals[cat] || 0) + (item.price || 0);
      });
    });
    expenses.forEach((e) => {
      const cat = e.category || 'Other';
      catTotals[cat] = (catTotals[cat] || 0) + (e.amount || 0);
    });
    const sortedCats = Object.entries(catTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    // Top bought items
    const itemCount: Record<string, { name: string; count: number; category: string }> = {};
    bills.forEach((b) => {
      b.items.forEach((item) => {
        const key = item.name.toLowerCase();
        if (!itemCount[key]) {
          itemCount[key] = { name: item.name, count: 0, category: item.category };
        }
        itemCount[key].count++;
      });
    });
    const sortedTop = Object.values(itemCount)
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    // This month's spend by category (for Category Budgets)
    const monthCatTotals: Record<string, number> = {};
    monthBills.forEach((b) => {
      monthCatTotals['Groceries'] = (monthCatTotals['Groceries'] || 0) + (b.total || 0);
      b.items.forEach((item) => {
        const cat = item.category || 'Other';
        monthCatTotals[cat] = (monthCatTotals[cat] || 0) + (item.price || 0);
      });
    });
    monthExpenses.forEach((e) => {
      const cat = e.category || 'Other';
      monthCatTotals[cat] = (monthCatTotals[cat] || 0) + (e.amount || 0);
    });

    return {
      monthTotal: billTotal + expenseTotal,
      uniqueItemsCount: itemSet.size,
      avgBill: avg,
      weeklyLabels: wLabels,
      weeklyAmounts: wAmounts,
      categoryEntries: sortedCats,
      monthCatTotals,
      topItems: sortedTop,
      recentBills: bills.slice(0, 5),
    };
  }, [bills, expenses, thisMonth]);

  const budgetPct = budget > 0 ? Math.min((monthTotal / budget) * 100, 100) : 0;
  const budgetBarColor =
    budgetPct >= 90 ? 'bg-red-500' : budgetPct >= 70 ? 'bg-amber-500' : 'bg-emerald-500';
  const remaining = Math.max(budget - monthTotal, 0);
  const netBalance = monthlyIncome > 0 ? monthlyIncome - monthTotal : null;
  const categoryBudgetList = Object.entries(categoryBudgets || {}).filter(([, cap]) => cap > 0);

  return (
    <div className="space-y-4">
      {/* Greeting */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            {userName ? `Welcome back, ${userName}` : 'Overview'}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">{monthLabel}</p>
        </div>
        <span className="rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-[11px] font-medium text-[var(--text-muted)]">
          {bills.length + expenses.length} entries
        </span>
      </div>

      {/* Hero Monthly Spend Card */}
      <div
        className="relative overflow-hidden rounded-3xl border border-[var(--border)] p-5 shadow-lg"
        style={{ background: 'var(--hero-gradient), var(--card)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Spent in {monthLabel}
            </p>
            <p className="tabular-nums mt-1 text-4xl font-extrabold tracking-tight">
              {formatCurrency(monthTotal, currency)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            {netBalance !== null && (
              <div className="rounded-2xl border border-[var(--border-light)] bg-[var(--card)]/85 px-3 py-1.5 text-right backdrop-blur-sm">
                <div className="text-[10px] font-medium text-[var(--text-muted)]">
                  Net Balance ({formatCurrency(monthlyIncome, currency)} in)
                </div>
                <div
                  className={`tabular-nums text-sm font-bold ${
                    netBalance < 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {netBalance >= 0 ? '+' : ''}
                  {formatCurrency(netBalance, currency)}
                </div>
              </div>
            )}

            {budget > 0 ? (
              <div className="rounded-2xl border border-[var(--border-light)] bg-[var(--card)]/80 px-3 py-1.5 text-right backdrop-blur-sm">
                <div className="text-[10px] font-medium text-[var(--text-muted)]">Budget Left</div>
                <div
                  className={`tabular-nums text-sm font-bold ${
                    monthTotal > budget ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  {formatCurrency(remaining, currency)}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-light)] bg-[var(--card)]/80 px-3 py-1.5 text-[11px] font-semibold text-[var(--text)] transition hover:border-indigo-500 active:scale-95"
              >
                <SlidersHorizontal className="h-3 w-3" /> Set Budget / Income
              </button>
            )}
          </div>
        </div>

        {/* Budget Bar inside Hero */}
        {budget > 0 && (
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-[11px] font-medium text-[var(--text-muted)]">
              <span>{budgetPct.toFixed(0)}% of monthly budget</span>
              <span className="tabular-nums">{formatCurrency(budget, currency)} limit</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg2)]/70">
              <div
                className={`h-full rounded-full transition-all duration-500 ${budgetBarColor}`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
          </div>
        )}

        {/* 3 Mini Metrics */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--border)]/70 pt-3.5">
          <div>
            <p className="text-[10px] font-medium text-[var(--text-muted)]">Grocery Bills</p>
            <p className="tabular-nums text-base font-bold">{bills.length}</p>
          </div>
          <div>
            <p className="text-[10px] font-medium text-[var(--text-muted)]">Unique Items</p>
            <p className="tabular-nums text-base font-bold">{uniqueItemsCount}</p>
          </div>
          <div>
            <p className="text-[10px] font-medium text-[var(--text-muted)]">Avg / Bill</p>
            <p className="tabular-nums text-base font-bold">{formatCurrency(avgBill, currency)}</p>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('scan')}
          className="flex items-center justify-center gap-1.5 rounded-2xl bg-indigo-600 px-3 py-3 text-xs font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-500 active:scale-[0.98] sm:text-sm"
        >
          <Camera className="h-4 w-4 shrink-0" />
          <span>Scan</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('add')}
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 py-3 text-xs font-semibold text-[var(--text)] transition hover:border-indigo-500/50 active:scale-[0.98] sm:text-sm"
        >
          <Plus className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>Expense</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('calendar')}
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-3 py-3 text-xs font-semibold text-[var(--text)] transition hover:border-indigo-500/50 active:scale-[0.98] sm:text-sm"
        >
          <CalendarDays className="h-4 w-4 shrink-0 text-[var(--primary-light)]" />
          <span>Calendar</span>
        </button>
      </div>

      {/* Monthly Fixed / Recurring Bills Summary */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Repeat className="h-4 w-4 text-[var(--primary-light)]" />
            <h3 className="text-sm font-semibold">Monthly Fixed Bills</h3>
          </div>
          <button
            type="button"
            onClick={onAddRecurring}
            className="text-xs font-semibold text-[var(--primary-light)] hover:underline"
          >
            + Add
          </button>
        </div>
        {recurring.filter((r) => r.active).length === 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg2)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
            <span>Track monthly Rent, Mobile Plan, or subscriptions automatically</span>
            <button
              type="button"
              onClick={onAddRecurring}
              className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-500"
            >
              Setup
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {recurring
                .filter((r) => r.active)
                .map((rec) => {
                  const logged =
                    rec.lastLoggedMonth === thisMonth ||
                    expenses.some((e) => e.id === `rec_${rec.id}_${thisMonth}`);
                  return (
                    <div
                      key={rec.id}
                      className="flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card2)]/70 px-3 py-2 text-xs"
                    >
                      <span>{CAT_ICONS[rec.category] || '🔁'}</span>
                      <span className="font-semibold">{rec.title}</span>
                      <span className="tabular-nums font-bold text-[var(--primary-light)]">
                        {formatCurrency(rec.amount, currency)}
                      </span>
                      {logged ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <button
                          type="button"
                          onClick={() => onLogRecurringNow(rec)}
                          className="rounded-lg bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white"
                        >
                          Log
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
            <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
              <span>
                Total fixed:{' '}
                <strong className="tabular-nums text-[var(--text)]">
                  {formatCurrency(
                    recurring
                      .filter((r) => r.active)
                      .reduce((s, r) => s + (Number(r.amount) || 0), 0),
                    currency
                  )}
                  /mo
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('bills')}
                className="text-[var(--primary-light)] hover:underline"
              >
                Manage in Activity →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Category Budgets Card */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-semibold">Category Budgets</h3>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="text-xs font-semibold text-[var(--primary-light)] hover:underline"
          >
            {categoryBudgetList.length > 0 ? 'Edit Limits' : '+ Set Limits'}
          </button>
        </div>

        {categoryBudgetList.length === 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg2)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
            <span>Set monthly caps per category (Groceries, Dining, Transport...)</span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="shrink-0 rounded-xl border border-[var(--border-light)] bg-[var(--card2)] px-3 py-1.5 font-semibold text-[var(--text)] hover:border-indigo-500"
            >
              Configure
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {categoryBudgetList.map(([cat, cap]) => {
              const spent = monthCatTotals[cat] || 0;
              const pct = Math.min((spent / cap) * 100, 100);
              const over = spent > cap;
              const barColor =
                over || pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500';
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">
                      {CAT_ICONS[cat] || '📦'} {cat}
                    </span>
                    <span className="tabular-nums">
                      <strong className={over ? 'text-rose-400' : 'text-[var(--text)]'}>
                        {formatCurrency(spent, currency)}
                      </strong>{' '}
                      <span className="text-[var(--text-muted)]">
                        / {formatCurrency(cap, currency)}
                      </span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--card2)]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Spending This Week</h3>
            <span className="text-[10px] font-medium text-[var(--text-muted)]">Last 7 days</span>
          </div>
          <WeeklyBarChart
            labels={weeklyLabels}
            amounts={weeklyAmounts}
            currency={currency}
            theme={theme}
          />
        </div>
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Category Breakdown</h3>
            <span className="text-[10px] font-medium text-[var(--text-muted)]">Top 6</span>
          </div>
          <CategoryDoughnutChart entries={categoryEntries} currency={currency} theme={theme} />
        </div>
      </div>

      {/* Most Bought Items */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">🔥 Most Bought Items</h3>
          {topItems.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('items')}
              className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--primary-light)] hover:underline"
            >
              All items <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {topItems.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Scan grocery receipts to start tracking frequent items.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {topItems.map((item) => (
              <button
                key={item.name.toLowerCase()}
                type="button"
                onClick={() => onSelectTopItem(item.name)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card2)] px-3 py-1.5 text-xs font-medium transition hover:border-indigo-500/60 hover:bg-indigo-500/15 active:scale-95"
              >
                <span>{CAT_ICONS[item.category] || '📦'}</span>
                <span>{item.name}</span>
                <span className="tabular-nums rounded-full bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--primary-light)]">
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Recent Bills */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">🧾 Recent Bills</h3>
          {bills.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('bills')}
              className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--primary-light)] hover:underline"
            >
              See all <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {recentBills.length === 0 ? (
          <div className="py-6 text-center">
            <div className="mb-2 text-3xl">🧾</div>
            <p className="text-sm font-semibold">No bills yet</p>
            <p className="mb-3 text-xs text-[var(--text-muted)]">
              Snap a grocery receipt to extract items automatically
            </p>
            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Camera className="h-3.5 w-3.5" /> Scan First Bill
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentBills.map((bill) => (
              <button
                key={bill.id}
                type="button"
                onClick={() => onSelectBill(bill)}
                className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card2)]/70 p-3 text-left transition hover:border-indigo-500/50 active:scale-[0.99]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--bg2)] text-xl">
                  {bill.photo ? (
                    <img src={bill.photo} alt="Receipt" className="h-full w-full object-cover" />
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
                </div>
                <div className="tabular-nums shrink-0 text-sm font-bold text-[var(--primary-light)]">
                  {formatCurrency(bill.total, currency)}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
