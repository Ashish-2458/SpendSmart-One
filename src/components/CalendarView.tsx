'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Camera,
  Plus,
  Trash2,
  X,
  Flame,
  Sparkles,
  Calendar as CalendarIcon,
  Download,
  Store,
  TrendingDown,
  TrendingUp,
  Pencil,
  Repeat,
} from 'lucide-react';
import { CAT_ICONS } from '@/lib/constants';
import { formatCurrency, formatDate, todayStr } from '@/lib/format';
import type { Bill, CurrencySymbol, Expense, RecurringExpense } from '@/types/expense';

interface CalendarViewProps {
  bills: Bill[];
  expenses: Expense[];
  recurring?: RecurringExpense[];
  budget: number;
  currency: CurrencySymbol;
  onSelectBill: (bill: Bill) => void;
  onSelectExpense: (expense: Expense) => void;
  onDeleteBill: (id: string) => void;
  onDeleteExpense: (id: string) => void;
  onScanForDate?: (dateStr: string) => void;
  onAddForDate?: (dateStr: string) => void;
}

interface DaySummary {
  dateStr: string;
  day: number;
  total: number;
  bills: Bill[];
  expenses: Expense[];
}

type TypeFilter = 'all' | 'bills' | 'expenses';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function compactAmount(amount: number, currency: CurrencySymbol): string {
  if (amount <= 0) return '';
  if (amount >= 100) return `${currency}${Math.round(amount)}`;
  if (Number.isInteger(amount)) return `${currency}${amount}`;
  return `${currency}${amount.toFixed(1).replace(/\.0$/, '')}`;
}

function formatLongDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function csvCell(val: string | number): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function CalendarView({
  bills,
  expenses,
  recurring = [],
  budget,
  currency,
  onSelectBill,
  onSelectExpense,
  onDeleteBill,
  onDeleteExpense,
  onScanForDate,
  onAddForDate,
}: CalendarViewProps) {
  const today = todayStr();
  const [todayYear, todayMonth] = today.split('-').map(Number);

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonthIdx, setViewMonthIdx] = useState(todayMonth - 1);
  const [selectedDate, setSelectedDate] = useState(today);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [storeFilter, setStoreFilter] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isCurrentMonth = viewYear === todayYear && viewMonthIdx === todayMonth - 1;
  const monthPrefix = `${viewYear}-${String(viewMonthIdx + 1).padStart(2, '0')}`;
  const daysInMonth = new Date(viewYear, viewMonthIdx + 1, 0).getDate();
  const monthTitle = new Date(viewYear, viewMonthIdx, 1).toLocaleDateString('en-DE', {
    month: 'long',
    year: 'numeric',
  });

  // Previous month prefix for comparison
  const prevDate = new Date(viewYear, viewMonthIdx - 1, 1);
  const prevPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const prevMonthShort = prevDate.toLocaleDateString('en-DE', { month: 'short' });

  const firstDayOfWeek = new Date(viewYear, viewMonthIdx, 1).getDay();
  const leadingBlanks = (firstDayOfWeek + 6) % 7;

  const {
    dayMap,
    monthTotal,
    prevMonthTotal,
    dailyAvg,
    peakDay,
    noSpendDays,
    maxDayTotal,
    weeklyTotals,
    dailyTarget,
    topStores,
    monthBillsForExport,
    monthExpensesForExport,
  } = useMemo(() => {
    const map: Record<string, DaySummary> = {};
    for (let d = 1; d <= daysInMonth; d++) {
      const key = toDateKey(viewYear, viewMonthIdx, d);
      map[key] = { dateStr: key, day: d, total: 0, bills: [], expenses: [] };
    }

    const storeTotals: Record<string, { name: string; total: number; count: number }> = {};
    const filteredBillsMonth: Bill[] = [];
    const filteredExpensesMonth: Expense[] = [];

    let prevTotal = 0;

    bills.forEach((b) => {
      const matchesStore = !storeFilter || b.store.toLowerCase() === storeFilter.toLowerCase();
      if (b.date.startsWith(prevPrefix) && typeFilter !== 'expenses' && matchesStore) {
        prevTotal += Number(b.total) || 0;
      }
      if (!b.date.startsWith(monthPrefix)) return;

      if (typeFilter !== 'expenses') {
        const sKey = (b.store || 'Unknown Store').trim().toLowerCase();
        if (!storeTotals[sKey]) {
          storeTotals[sKey] = { name: b.store || 'Unknown Store', total: 0, count: 0 };
        }
        storeTotals[sKey].total += Number(b.total) || 0;
        storeTotals[sKey].count += 1;
      }

      if (typeFilter !== 'expenses' && matchesStore && map[b.date]) {
        map[b.date].bills.push(b);
        map[b.date].total += Number(b.total) || 0;
        filteredBillsMonth.push(b);
      }
    });

    expenses.forEach((e) => {
      const matchesStore = !storeFilter || (e.store || '').toLowerCase() === storeFilter.toLowerCase();
      if (e.date.startsWith(prevPrefix) && typeFilter !== 'bills' && matchesStore) {
        prevTotal += Number(e.amount) || 0;
      }
      if (!e.date.startsWith(monthPrefix)) return;

      if (typeFilter !== 'bills' && e.store.trim()) {
        const sKey = e.store.trim().toLowerCase();
        if (!storeTotals[sKey]) {
          storeTotals[sKey] = { name: e.store.trim(), total: 0, count: 0 };
        }
        storeTotals[sKey].total += Number(e.amount) || 0;
        storeTotals[sKey].count += 1;
      }

      if (typeFilter !== 'bills' && matchesStore && map[e.date]) {
        map[e.date].expenses.push(e);
        map[e.date].total += Number(e.amount) || 0;
        filteredExpensesMonth.push(e);
      }
    });

    let total = 0;
    let peak: DaySummary | null = null;
    let maxVal = 0;

    const allDays = Object.values(map);
    allDays.forEach((ds) => {
      ds.total = parseFloat(ds.total.toFixed(2));
      total += ds.total;
      if (ds.total > maxVal) {
        maxVal = ds.total;
        peak = ds;
      }
    });

    const todayDayNum = Number(today.split('-')[2]);
    const elapsedDays = isCurrentMonth
      ? todayDayNum
      : viewYear < todayYear || (viewYear === todayYear && viewMonthIdx < todayMonth - 1)
      ? daysInMonth
      : 0;

    const noSpend =
      elapsedDays > 0
        ? allDays.filter((d) => d.day <= elapsedDays && d.total === 0).length
        : 0;

    const avgDivisor = Math.max(elapsedDays || daysInMonth, 1);
    const avg = total / avgDivisor;

    const weeks: { label: string; range: string; total: number }[] = [];
    let currentWeekTotal = 0;
    let weekStartDay = 1;

    for (let d = 1; d <= daysInMonth; d++) {
      const key = toDateKey(viewYear, viewMonthIdx, d);
      currentWeekTotal += map[key]?.total || 0;
      const cellPos = (leadingBlanks + d - 1) % 7;
      if (cellPos === 6 || d === daysInMonth) {
        weeks.push({
          label: `Week ${weeks.length + 1}`,
          range: weekStartDay === d ? `${d}` : `${weekStartDay}–${d}`,
          total: parseFloat(currentWeekTotal.toFixed(2)),
        });
        currentWeekTotal = 0;
        weekStartDay = d + 1;
      }
    }

    const sortedStores = Object.values(storeTotals)
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    return {
      dayMap: map,
      monthTotal: parseFloat(total.toFixed(2)),
      prevMonthTotal: parseFloat(prevTotal.toFixed(2)),
      dailyAvg: avg,
      peakDay: peak as DaySummary | null,
      noSpendDays: noSpend,
      maxDayTotal: maxVal,
      weeklyTotals: weeks,
      dailyTarget: budget > 0 ? budget / daysInMonth : 0,
      topStores: sortedStores,
      monthBillsForExport: filteredBillsMonth,
      monthExpensesForExport: filteredExpensesMonth,
    };
  }, [
    bills,
    expenses,
    budget,
    daysInMonth,
    isCurrentMonth,
    leadingBlanks,
    monthPrefix,
    prevPrefix,
    storeFilter,
    today,
    todayMonth,
    todayYear,
    typeFilter,
    viewMonthIdx,
    viewYear,
  ]);

  function changeMonth(delta: number) {
    let nextM = viewMonthIdx + delta;
    let nextY = viewYear;
    if (nextM < 0) {
      nextM = 11;
      nextY -= 1;
    } else if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    }
    setViewYear(nextY);
    setViewMonthIdx(nextM);
    setConfirmDeleteId(null);
    setStoreFilter('');

    if (nextY === todayYear && nextM === todayMonth - 1) {
      setSelectedDate(today);
    } else {
      setSelectedDate(toDateKey(nextY, nextM, 1));
    }
  }

  function jumpToToday() {
    setViewYear(todayYear);
    setViewMonthIdx(todayMonth - 1);
    setSelectedDate(today);
    setConfirmDeleteId(null);
  }

  function handleExportMonthCSV() {
    const rows: string[] = [
      ['Date', 'Type', 'Store / Description', 'Category / Items', 'Amount'].map(csvCell).join(','),
    ];

    monthBillsForExport.forEach((b) => {
      rows.push(
        [
          b.date,
          'Bill',
          b.store,
          `${b.items.length} items: ${b.items.map((i) => i.name).join('; ')}`,
          b.total.toFixed(2),
        ]
          .map(csvCell)
          .join(',')
      );
    });

    monthExpensesForExport.forEach((e) => {
      rows.push(
        [e.date, 'Expense', `${e.desc}${e.store ? ` (${e.store})` : ''}`, e.category, e.amount.toFixed(2)]
          .map(csvCell)
          .join(',')
      );
    });

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spendsmart-${monthPrefix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const activeSelectedDate = selectedDate.startsWith(monthPrefix)
    ? selectedDate
    : toDateKey(viewYear, viewMonthIdx, 1);
  const selectedDay = dayMap[activeSelectedDate] || {
    dateStr: activeSelectedDate,
    day: 1,
    total: 0,
    bills: [],
    expenses: [],
  };

  const selectedDayCategories = useMemo(() => {
    const cats: Record<string, number> = {};
    selectedDay.bills.forEach((b) => {
      b.items.forEach((it) => {
        const c = it.category || 'Other';
        cats[c] = (cats[c] || 0) + (Number(it.price) || 0);
      });
    });
    selectedDay.expenses.forEach((e) => {
      const c = e.category || 'Other';
      cats[c] = (cats[c] || 0) + (Number(e.amount) || 0);
    });
    return Object.entries(cats).sort((a, b) => b[1] - a[1]);
  }, [selectedDay]);

  const maxWeekTotal = Math.max(...weeklyTotals.map((w) => w.total), 1);

  // Upcoming / scheduled recurring bills on each day of viewed month (not yet logged this month)
  const scheduledByDate = useMemo(() => {
    const map: Record<string, RecurringExpense[]> = {};
    const loggedIds = new Set(expenses.map((e) => e.id));
    recurring
      .filter((r) => r.active)
      .forEach((r) => {
        if (r.lastLoggedMonth === monthPrefix || loggedIds.has(`rec_${r.id}_${monthPrefix}`)) {
          return;
        }
        const clampedDay = Math.min(Math.max(r.dayOfMonth, 1), daysInMonth);
        const key = toDateKey(viewYear, viewMonthIdx, clampedDay);
        if (!map[key]) map[key] = [];
        map[key].push(r);
      });
    return map;
  }, [daysInMonth, expenses, monthPrefix, recurring, viewMonthIdx, viewYear]);

  const selectedDayScheduled = scheduledByDate[selectedDay.dateStr] || [];

  const monthDeltaPct =
    prevMonthTotal > 0 ? ((monthTotal - prevMonthTotal) / prevMonthTotal) * 100 : null;

  function getHeatClasses(amount: number, isSelected: boolean): string {
    if (isSelected) {
      return 'border-indigo-500 bg-indigo-600 text-white shadow-md shadow-indigo-600/25';
    }
    if (amount <= 0) {
      return 'border-[var(--border)] bg-[var(--card2)]/40 text-[var(--text-muted)] hover:border-[var(--border-light)]';
    }
    const refMax = dailyTarget > 0 ? dailyTarget * 1.5 : Math.max(maxDayTotal, 1);
    const ratio = amount / refMax;
    if (ratio >= 0.75) {
      return 'border-rose-500/40 bg-rose-500/15 text-[var(--text)] hover:border-rose-400';
    }
    if (ratio >= 0.35) {
      return 'border-indigo-500/40 bg-indigo-500/15 text-[var(--text)] hover:border-indigo-400';
    }
    return 'border-emerald-500/35 bg-emerald-500/12 text-[var(--text)] hover:border-emerald-400';
  }

  return (
    <div className="space-y-4">
      {/* Page Intro + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Spending Calendar</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Daily heat map, store breakdown, and receipt timeline
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={jumpToToday}
              className="rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-[var(--primary-light)] transition hover:bg-indigo-500/25 active:scale-95"
            >
              Today
            </button>
          )}
          <button
            type="button"
            onClick={handleExportMonthCSV}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-semibold transition hover:border-indigo-500/50 active:scale-95"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filter Bar (Type + Active Store chip) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1 text-xs">
          {(
            [
              { id: 'all', label: 'All Spend' },
              { id: 'bills', label: 'Bills Only' },
              { id: 'expenses', label: 'Quick Expenses' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`rounded-xl px-3 py-1.5 font-semibold transition ${
                typeFilter === t.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {storeFilter && (
          <button
            type="button"
            onClick={() => setStoreFilter('')}
            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/40 bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-[var(--primary-light)]"
          >
            <Store className="h-3.5 w-3.5" />
            {storeFilter}
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Month KPIs Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="text-[10px] font-medium text-[var(--text-muted)]">Month Total</div>
          <div className="tabular-nums mt-0.5 text-lg font-extrabold text-[var(--primary-light)]">
            {formatCurrency(monthTotal, currency)}
          </div>
          {monthDeltaPct !== null && (
            <div
              className={`mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold ${
                monthDeltaPct > 0 ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {monthDeltaPct > 0 ? (
                <TrendingUp className="h-3 w-3" />
              ) : (
                <TrendingDown className="h-3 w-3" />
              )}
              {Math.abs(monthDeltaPct).toFixed(0)}% vs {prevMonthShort}
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="text-[10px] font-medium text-[var(--text-muted)]">Daily Avg</div>
          <div className="tabular-nums mt-0.5 text-lg font-extrabold">
            {formatCurrency(dailyAvg, currency)}
          </div>
          {dailyTarget > 0 && (
            <div className="tabular-nums mt-0.5 text-[10px] text-[var(--text-muted)]">
              Target {formatCurrency(dailyTarget, currency)}/d
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            if (peakDay && peakDay.total > 0) setSelectedDate(peakDay.dateStr);
          }}
          className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 text-left transition hover:border-rose-500/40 active:scale-[0.98]"
        >
          <div className="flex items-center gap-1 text-[10px] font-medium text-[var(--text-muted)]">
            <Flame className="h-3 w-3 text-rose-400" /> Peak Day
          </div>
          <div className="tabular-nums mt-0.5 truncate text-lg font-extrabold text-rose-400">
            {peakDay && peakDay.total > 0
              ? `${peakDay.day} · ${compactAmount(peakDay.total, currency)}`
              : '—'}
          </div>
          {peakDay && peakDay.total > 0 && (
            <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">Tap to jump</div>
          )}
        </button>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="flex items-center gap-1 text-[10px] font-medium text-[var(--text-muted)]">
            <Sparkles className="h-3 w-3 text-emerald-400" /> No-Spend Days
          </div>
          <div className="tabular-nums mt-0.5 text-lg font-extrabold text-emerald-400">
            {noSpendDays}
          </div>
          <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">Zero-spend days</div>
        </div>
      </div>

      {/* Main Split Grid: Calendar (left) + Selected Day Ledger (right on lg) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Calendar Grid + Weekly Pace */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
            {/* Month Switcher Bar */}
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => changeMonth(-1)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--card2)] text-[var(--text-muted)] transition hover:text-[var(--text)] active:scale-95"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="text-center">
                <div className="text-base font-bold">{monthTitle}</div>
                {dailyTarget > 0 && (
                  <div className="tabular-nums text-[10px] text-[var(--text-muted)]">
                    Daily budget target: {formatCurrency(dailyTarget, currency)}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => changeMonth(1)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--card2)] text-[var(--text-muted)] transition hover:text-[var(--text)] active:scale-95"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Weekday Headers */}
            <div className="mb-1.5 grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAYS.map((w) => (
                <div
                  key={w}
                  className="text-[10px] font-semibold uppercase text-[var(--text-dim)]"
                >
                  {w}
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: leadingBlanks }).map((_, i) => (
                <div key={`blank-${i}`} className="h-14 sm:h-16" />
              ))}

              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const dateKey = toDateKey(viewYear, viewMonthIdx, dayNum);
                const info = dayMap[dateKey];
                const isSelected = dateKey === activeSelectedDate;
                const isToday = dateKey === today;
                const scheduledCount = scheduledByDate[dateKey]?.length || 0;
                const hasEntries =
                  (info?.bills.length || 0) + (info?.expenses.length || 0) + scheduledCount > 0;

                return (
                  <button
                    key={dateKey}
                    type="button"
                    onClick={() => {
                      setSelectedDate(dateKey);
                      setConfirmDeleteId(null);
                    }}
                    className={`relative flex h-14 flex-col items-center justify-between rounded-2xl border p-1.5 transition active:scale-95 sm:h-16 sm:p-2 ${getHeatClasses(
                      info?.total || 0,
                      isSelected
                    )} ${isToday && !isSelected ? 'ring-2 ring-indigo-400/70' : ''}`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`text-[11px] font-bold leading-none ${
                          isToday && !isSelected ? 'text-[var(--primary-light)]' : ''
                        }`}
                      >
                        {dayNum}
                      </span>
                      {hasEntries && (
                        <span className="flex gap-0.5">
                          {(info?.bills.length || 0) > 0 && (
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isSelected ? 'bg-white' : 'bg-indigo-400'
                              }`}
                            />
                          )}
                          {(info?.expenses.length || 0) > 0 && (
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isSelected ? 'bg-emerald-200' : 'bg-emerald-400'
                              }`}
                            />
                          )}
                          {scheduledCount > 0 && (
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isSelected ? 'bg-amber-200' : 'bg-amber-400'
                              }`}
                            />
                          )}
                        </span>
                      )}
                    </div>

                    <div
                      className={`tabular-nums w-full truncate text-center text-[10px] font-bold leading-tight ${
                        isSelected
                          ? 'text-white'
                          : (info?.total || 0) > 0
                          ? 'text-[var(--text)]'
                          : 'text-[var(--text-dim)]'
                      }`}
                    >
                      {(info?.total || 0) > 0 ? compactAmount(info.total, currency) : '·'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Heat Legend */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-[10px] text-[var(--text-muted)]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm border border-[var(--border)] bg-[var(--card2)]" />
                  No spend
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/40" /> Low
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500/45" /> Med
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/45" /> High
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" /> Bill
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Expense
                </span>
              </div>
            </div>
          </div>

          {/* Weekly Breakdown Bars */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Weekly Pace</h3>
              <span className="text-[11px] text-[var(--text-muted)]">{monthTitle}</span>
            </div>
            <div className="space-y-2.5">
              {weeklyTotals.map((w) => {
                const pct = w.total > 0 ? Math.max((w.total / maxWeekTotal) * 100, 4) : 0;
                return (
                  <div key={w.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">
                        {w.label}{' '}
                        <span className="text-[11px] text-[var(--text-muted)]">
                          (Days {w.range})
                        </span>
                      </span>
                      <span className="tabular-nums font-semibold text-[var(--primary-light)]">
                        {formatCurrency(w.total, currency)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--card2)]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Selected Day Ledger + Top Stores */}
        <div className="space-y-4 lg:col-span-5">
          {/* Selected Day Ledger */}
          <div className="space-y-3 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-light)]">
                  <CalendarIcon className="h-3.5 w-3.5" />
                  {selectedDay.dateStr === today ? 'Today' : 'Selected Day'}
                </div>
                <h3 className="text-base font-bold">{formatLongDate(selectedDay.dateStr)}</h3>
              </div>
              <div className="text-right">
                <div className="tabular-nums text-xl font-extrabold text-[var(--primary-light)]">
                  {formatCurrency(selectedDay.total, currency)}
                </div>
                {dailyTarget > 0 && selectedDay.total > 0 && (
                  <div
                    className={`text-[10px] font-semibold ${
                      selectedDay.total > dailyTarget ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {selectedDay.total > dailyTarget
                      ? `${formatCurrency(selectedDay.total - dailyTarget, currency)} over target`
                      : `${formatCurrency(dailyTarget - selectedDay.total, currency)} under target`}
                  </div>
                )}
              </div>
            </div>

            {selectedDayCategories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedDayCategories.map(([cat, amt]) => (
                  <span
                    key={cat}
                    className="tabular-nums inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card2)] px-2.5 py-1 text-[11px] font-medium"
                  >
                    <span>{CAT_ICONS[cat] || '📦'}</span>
                    <span>{cat}</span>
                    <span className="font-semibold text-[var(--primary-light)]">
                      {formatCurrency(amt, currency)}
                    </span>
                  </span>
                ))}
              </div>
            )}

            {/* Quick actions pre-filled for this day */}
            <div className="grid grid-cols-2 gap-2">
              {onScanForDate ? (
                <button
                  type="button"
                  onClick={() => onScanForDate(selectedDay.dateStr)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 active:scale-95"
                >
                  <Camera className="h-3.5 w-3.5" /> Scan for {selectedDay.day}
                </button>
              ) : (
                <Link
                  href={`/?tab=scan&date=${selectedDay.dateStr}`}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 active:scale-95"
                >
                  <Camera className="h-3.5 w-3.5" /> Scan for {selectedDay.day}
                </Link>
              )}

              {onAddForDate ? (
                <button
                  type="button"
                  onClick={() => onAddForDate(selectedDay.dateStr)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-light)] bg-[var(--card2)] px-3 py-2 text-xs font-semibold transition hover:border-indigo-500 active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5 text-emerald-400" /> Add for {selectedDay.day}
                </button>
              ) : (
                <Link
                  href={`/?tab=add&date=${selectedDay.dateStr}`}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-light)] bg-[var(--card2)] px-3 py-2 text-xs font-semibold transition hover:border-indigo-500 active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5 text-emerald-400" /> Add for {selectedDay.day}
                </Link>
              )}
            </div>

            {/* Day Bills & Expenses List */}
            {selectedDay.bills.length === 0 &&
            selectedDay.expenses.length === 0 &&
            selectedDayScheduled.length === 0 ? (
              <div className="rounded-2xl bg-[var(--bg2)] py-6 text-center">
                <p className="text-sm font-medium">No spending recorded on this day</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Log a missed receipt or expense for {formatDate(selectedDay.dateStr)}.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {selectedDayScheduled.map((rec) => (
                  <div
                    key={`sched-${rec.id}`}
                    className="flex items-center gap-3 rounded-2xl border border-dashed border-amber-500/40 bg-amber-500/10 p-3"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg2)] text-lg">
                      {CAT_ICONS[rec.category] || '🔁'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold">{rec.title}</span>
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                          <Repeat className="h-2.5 w-2.5" /> Scheduled
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {rec.category} · {rec.autoLog ? 'Auto-logs on due date' : 'Manual'}
                      </div>
                    </div>
                    <div className="tabular-nums text-sm font-bold text-amber-400">
                      {formatCurrency(rec.amount, currency)}
                    </div>
                  </div>
                ))}
                {selectedDay.bills.map((bill) => {
                  const isConfirming = confirmDeleteId === bill.id;
                  return (
                    <div
                      key={bill.id}
                      className="flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card2)]/70 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectBill(bill)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--bg2)] text-lg">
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
                          <div className="text-[11px] text-[var(--text-muted)]">
                            🧾 Bill · {bill.items.length} item{bill.items.length !== 1 ? 's' : ''}
                          </div>
                        </div>
                        <div className="tabular-nums text-sm font-bold text-[var(--primary-light)]">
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
                            className="rounded-xl bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-xl bg-[var(--bg2)] p-1 text-[var(--text-muted)]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(bill.id)}
                          className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-400"
                          title="Delete bill"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {selectedDay.expenses.map((exp) => {
                  const isConfirming = confirmDeleteId === exp.id;
                  return (
                    <div
                      key={exp.id}
                      className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card2)]/70 p-3"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg2)] text-lg">
                        {CAT_ICONS[exp.category] || '📦'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{exp.desc}</div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {exp.category}
                          {exp.store ? ` · ${exp.store}` : ''}
                        </div>
                      </div>
                      <div className="tabular-nums text-sm font-bold text-emerald-400">
                        {formatCurrency(exp.amount, currency)}
                      </div>

                      {isConfirming ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteExpense(exp.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-xl bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-xl bg-[var(--bg2)] p-1 text-[var(--text-muted)]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => onSelectExpense(exp)}
                            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg2)] hover:text-[var(--text)]"
                            title="Edit expense"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(exp.id)}
                            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-400"
                            title="Delete expense"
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

          {/* Top Stores This Month (Click to filter calendar!) */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">🏪 Top Places in {monthTitle}</h3>
              <span className="text-[10px] text-[var(--text-muted)]">Tap to filter</span>
            </div>
            {topStores.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No store data for this month yet.</p>
            ) : (
              <div className="space-y-2">
                {topStores.map((st) => {
                  const active = storeFilter.toLowerCase() === st.name.toLowerCase();
                  return (
                    <button
                      key={st.name.toLowerCase()}
                      type="button"
                      onClick={() => setStoreFilter(active ? '' : st.name)}
                      className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-left text-xs transition ${
                        active
                          ? 'border-indigo-500 bg-indigo-500/15'
                          : 'border-[var(--border)] bg-[var(--card2)]/60 hover:border-[var(--border-light)]'
                      }`}
                    >
                      <div>
                        <div className="font-semibold">{st.name}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {st.count} visit{st.count !== 1 ? 's' : ''}
                        </div>
                      </div>
                      <span className="tabular-nums text-sm font-bold text-[var(--primary-light)]">
                        {formatCurrency(st.total, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
