'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Sun, Moon, Sparkles, Cloud, CloudOff } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useSpendSmartStore } from '@/lib/useSpendSmartStore';
import type { Bill, Expense, FullTranslation } from '@/types/expense';
import { AuthModal } from './AuthModal';
import { BottomNav } from './BottomNav';
import { CalendarView } from './CalendarView';
import { BillDetailModal, ExpenseEditModal, TranslationModal } from './Modals';

export function CalendarPageClient() {
  const router = useRouter();
  const {
    state,
    hydrated,
    currentTheme,
    cloudUser,
    syncing,
    localUnsyncedCount,
    loadingText,
    abortRef,
    toast,
    showToast,
    setLoading,
    cycleTheme,
    updateBill,
    deleteBill,
    updateExpense,
    deleteExpense,
    syncNow,
    uploadLocalToCloud,
  } = useSpendSmartStore();

  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [translationData, setTranslationData] = useState<FullTranslation | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const ThemeIcon =
    currentTheme === 'light' ? Sun : currentTheme === 'midnight' ? Sparkles : Moon;
  const supabaseReady = isSupabaseConfigured();

  if (!hydrated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--border)] border-t-indigo-500" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      {/* Dedicated Page Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-semibold transition hover:border-indigo-500/50 active:scale-95"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              SpendSmart
            </Link>
            <span className="text-xs font-medium text-[var(--text-muted)]">Calendar View</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className={`flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition active:scale-95 ${
                cloudUser
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-400'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] hover:border-indigo-500/50'
              }`}
              title="Cloud Sync & Account"
            >
              {supabaseReady ? (
                <Cloud className={`h-4 w-4 ${syncing ? 'animate-pulse' : ''}`} />
              ) : (
                <CloudOff className="h-4 w-4 text-amber-400" />
              )}
              <span className="hidden sm:inline">{cloudUser ? 'Synced' : 'Cloud'}</span>
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] transition hover:border-indigo-500/50 hover:text-[var(--text)] active:scale-95"
              title={`Switch theme (current: ${currentTheme})`}
            >
              <ThemeIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="animate-page-in mx-auto max-w-5xl px-4 py-6 pb-28">
        <CalendarView
          bills={state.bills}
          expenses={state.expenses}
          recurring={state.recurring}
          budget={state.settings.budget}
          currency={state.settings.currency}
          onSelectBill={setSelectedBill}
          onSelectExpense={setSelectedExpense}
          onDeleteBill={(id) => {
            deleteBill(id);
            setSelectedBill(null);
          }}
          onDeleteExpense={deleteExpense}
        />
      </main>

      <BottomNav
        activeTab="calendar"
        onSelectTab={(tab) => {
          if (tab !== 'calendar') {
            router.push(tab === 'dashboard' ? '/' : `/?tab=${tab}`);
          }
        }}
      />

      {selectedBill && (
        <BillDetailModal
          bill={selectedBill}
          currency={state.settings.currency}
          apiKeyOverride={state.settings.apiKey}
          onClose={() => setSelectedBill(null)}
          onUpdate={(updated) => {
            updateBill(updated);
            setSelectedBill(updated);
          }}
          onDelete={(id) => {
            deleteBill(id);
            setSelectedBill(null);
          }}
          onLoading={setLoading}
          onOpenTranslation={setTranslationData}
          onToast={showToast}
        />
      )}

      {selectedExpense && (
        <ExpenseEditModal
          expense={selectedExpense}
          currency={state.settings.currency}
          onClose={() => setSelectedExpense(null)}
          onSave={(updated) => {
            updateExpense(updated);
            setSelectedExpense(null);
          }}
        />
      )}

      {translationData && (
        <TranslationModal
          data={translationData}
          currency={state.settings.currency}
          onClose={() => setTranslationData(null)}
        />
      )}

      {authOpen && (
        <AuthModal
          userEmail={cloudUser?.email ?? null}
          syncing={syncing}
          localUnsyncedCount={localUnsyncedCount}
          onClose={() => setAuthOpen(false)}
          onSyncNow={syncNow}
          onUploadLocalToCloud={uploadLocalToCloud}
          onToast={showToast}
        />
      )}

      {toast && (
        <div
          className={`fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-full border px-4 py-2 text-xs font-semibold shadow-2xl backdrop-blur-md ${
            toast.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
              : toast.type === 'error'
              ? 'border-red-500/40 bg-red-950/90 text-red-200'
              : 'border-[var(--border-light)] bg-[var(--card)]/95 text-[var(--text)]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {loadingText && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-6 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-[var(--border)] border-t-indigo-500" />
            <p className="text-sm font-medium">{loadingText}</p>
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                setLoading(null, null);
                showToast('Cancelled', '');
              }}
              className="mt-3 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--card2)]"
            >
              ✕ Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
