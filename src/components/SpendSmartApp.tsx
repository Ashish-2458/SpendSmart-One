'use client';

import { useEffect, useState } from 'react';
import { Settings, Sun, Moon, Sparkles, Cloud, CloudOff } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useSpendSmartStore } from '@/lib/useSpendSmartStore';
import type {
  AppSettings,
  Bill,
  Expense,
  FullTranslation,
  NavTab,
  RecurringExpense,
  TrackedItem,
} from '@/types/expense';
import { AddExpenseView } from './AddExpenseView';
import { AuthModal } from './AuthModal';
import { BillsView } from './BillsView';
import { BottomNav } from './BottomNav';
import { CalendarView } from './CalendarView';
import { DashboardView } from './DashboardView';
import { ItemsView } from './ItemsView';
import {
  BillDetailModal,
  ExpenseEditModal,
  ItemDetailModal,
  SettingsModal,
  TranslationModal,
} from './Modals';
import { RecurringModal } from './RecurringModal';
import { ScanView } from './ScanView';

export function SpendSmartApp() {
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
    saveBill,
    updateBill,
    deleteBill,
    addExpense,
    updateExpense,
    deleteExpense,
    saveRecurring,
    updateRecurring,
    deleteRecurring,
    logRecurringNow,
    saveSettings,
    clearAll,
    importBackup,
    syncNow,
    uploadLocalToCloud,
  } = useSpendSmartStore();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [itemsSearchSeed, setItemsSearchSeed] = useState('');
  const [prefillDate, setPrefillDate] = useState<string | undefined>(undefined);

  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [recurringModalState, setRecurringModalState] = useState<{
    open: boolean;
    editing: RecurringExpense | null;
  }>({ open: false, editing: null });
  const [selectedItem, setSelectedItem] = useState<TrackedItem | null>(null);
  const [translationData, setTranslationData] = useState<FullTranslation | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as NavTab | null;
    const dateParam = params.get('date');
    if (tabParam && ['dashboard', 'calendar', 'scan', 'add', 'bills', 'items'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      setPrefillDate(dateParam);
    }
  }, []);

  function switchTab(tab: NavTab) {
    if (tab === 'items' && activeTab !== 'items') {
      setItemsSearchSeed('');
    }
    setPrefillDate(undefined);
    setActiveTab(tab);
  }

  function handleSaveBill(bill: Bill) {
    saveBill(bill);
    setActiveTab('bills');
  }

  function handleDeleteBill(id: string) {
    deleteBill(id);
    setSelectedBill(null);
  }

  function handleAddExpense(expense: Expense) {
    addExpense(expense);
    setActiveTab('dashboard');
  }

  function handleSaveSettings(nextSettings: AppSettings) {
    saveSettings(nextSettings);
    setSettingsOpen(false);
  }

  function handleClearAll() {
    clearAll();
    setSettingsOpen(false);
  }

  function handleExportBackup() {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        bills: state.bills,
        expenses: state.expenses,
        recurring: state.recurring,
        settings: { ...state.settings, apiKey: '' },
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spendsmart-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup downloaded', 'success');
  }

  if (!hydrated) {
    return (
      <div
        className="flex min-h-dvh flex-col items-center justify-center px-6 text-center"
        style={{ background: 'var(--splash-bg)' }}
      >
        <div className="mb-4 flex h-20 w-20 animate-bounce items-center justify-center rounded-3xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-4xl shadow-2xl shadow-indigo-500/30">
          💶
        </div>
        <h1 className="bg-gradient-to-r from-indigo-400 via-purple-400 to-emerald-400 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent">
          SpendSmart
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">Your AI-powered expense companion</p>
        <div className="mt-6 h-8 w-8 animate-spin rounded-full border-2 border-[var(--border)] border-t-indigo-500" />
      </div>
    );
  }

  const ThemeIcon =
    currentTheme === 'light' ? Sun : currentTheme === 'midnight' ? Sparkles : Moon;
  const supabaseReady = isSupabaseConfigured();

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <button
            type="button"
            onClick={() => switchTab('dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-base shadow-md shadow-indigo-500/20">
              💶
            </span>
            <div>
              <span className="block text-sm font-bold leading-tight tracking-tight">
                SpendSmart
              </span>
              <span className="block text-[10px] font-medium text-[var(--text-muted)]">
                {cloudUser ? 'Cloud Synced' : 'AI Receipt Tracker'}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className={`flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition active:scale-95 ${
                cloudUser
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-400'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] hover:border-indigo-500/50 hover:text-[var(--text)]'
              }`}
              title="Cloud Sync & Account"
            >
              {supabaseReady ? (
                <Cloud className={`h-4 w-4 ${syncing ? 'animate-pulse' : ''}`} />
              ) : (
                <CloudOff className="h-4 w-4 text-amber-400" />
              )}
              <span className="hidden sm:inline">
                {cloudUser ? 'Synced' : supabaseReady ? 'Sign In' : 'Cloud'}
              </span>
              {localUnsyncedCount > 0 && (
                <span className="h-2 w-2 rounded-full bg-indigo-400" />
              )}
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] transition hover:border-indigo-500/50 hover:text-[var(--text)] active:scale-95"
              title={`Switch theme (current: ${currentTheme})`}
            >
              <ThemeIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] transition hover:border-indigo-500/50 hover:text-[var(--text)] active:scale-95"
              title="Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        key={activeTab}
        className={`animate-page-in mx-auto px-4 pt-4 pb-28 ${
          activeTab === 'calendar' ? 'max-w-5xl' : 'max-w-3xl'
        }`}
      >
        {activeTab === 'dashboard' && (
          <DashboardView
            bills={state.bills}
            expenses={state.expenses}
            recurring={state.recurring}
            budget={state.settings.budget}
            monthlyIncome={state.settings.monthlyIncome || 0}
            categoryBudgets={state.settings.categoryBudgets || {}}
            currency={state.settings.currency}
            userName={state.settings.name}
            theme={currentTheme}
            onSelectBill={setSelectedBill}
            onSelectTopItem={(itemName) => {
              setItemsSearchSeed(itemName);
              setActiveTab('items');
            }}
            onNavigate={switchTab}
            onOpenSettings={() => setSettingsOpen(true)}
            onAddRecurring={() => setRecurringModalState({ open: true, editing: null })}
            onLogRecurringNow={logRecurringNow}
          />
        )}

        {activeTab === 'scan' && (
          <ScanView
            key={prefillDate || 'scan-default'}
            currency={state.settings.currency}
            apiKeyOverride={state.settings.apiKey}
            initialDate={prefillDate}
            onSaveBill={handleSaveBill}
            onToast={showToast}
            onLoading={setLoading}
            onOpenTranslation={setTranslationData}
          />
        )}

        {activeTab === 'add' && (
          <AddExpenseView
            key={prefillDate || 'add-default'}
            currency={state.settings.currency}
            apiKeyOverride={state.settings.apiKey}
            initialDate={prefillDate}
            onAddExpense={handleAddExpense}
            onToast={showToast}
          />
        )}

        {activeTab === 'bills' && (
          <BillsView
            bills={state.bills}
            expenses={state.expenses}
            recurring={state.recurring}
            currency={state.settings.currency}
            onSelectBill={setSelectedBill}
            onSelectExpense={setSelectedExpense}
            onDeleteBill={handleDeleteBill}
            onDeleteExpense={deleteExpense}
            onAddRecurring={() => setRecurringModalState({ open: true, editing: null })}
            onEditRecurring={(rec) => setRecurringModalState({ open: true, editing: rec })}
            onDeleteRecurring={deleteRecurring}
            onLogRecurringNow={logRecurringNow}
            onToggleRecurringActive={(rec) =>
              updateRecurring({ ...rec, active: !rec.active })
            }
            onNavigate={switchTab}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            bills={state.bills}
            expenses={state.expenses}
            recurring={state.recurring}
            budget={state.settings.budget}
            currency={state.settings.currency}
            onSelectBill={setSelectedBill}
            onSelectExpense={setSelectedExpense}
            onDeleteBill={handleDeleteBill}
            onDeleteExpense={deleteExpense}
            onScanForDate={(dateStr) => {
              setPrefillDate(dateStr);
              setActiveTab('scan');
            }}
            onAddForDate={(dateStr) => {
              setPrefillDate(dateStr);
              setActiveTab('add');
            }}
          />
        )}

        {activeTab === 'items' && (
          <ItemsView
            key={itemsSearchSeed || 'items-all'}
            bills={state.bills}
            currency={state.settings.currency}
            initialSearch={itemsSearchSeed}
            onSelectItem={setSelectedItem}
            onNavigate={switchTab}
          />
        )}
      </main>

      {/* Bottom Navigation */}
      <BottomNav activeTab={activeTab} onSelectTab={switchTab} />

      {/* Modals */}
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
          onDelete={handleDeleteBill}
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

      {selectedItem && (
        <ItemDetailModal
          item={selectedItem}
          currency={state.settings.currency}
          theme={currentTheme}
          onClose={() => setSelectedItem(null)}
        />
      )}

      {translationData && (
        <TranslationModal
          data={translationData}
          currency={state.settings.currency}
          onClose={() => setTranslationData(null)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={state.settings}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveSettings}
          onExportBackup={handleExportBackup}
          onImportBackup={async (jsonText) => {
            await importBackup(jsonText);
          }}
          onClearAll={handleClearAll}
        />
      )}

      {recurringModalState.open && (
        <RecurringModal
          initial={recurringModalState.editing}
          currency={state.settings.currency}
          onClose={() => setRecurringModalState({ open: false, editing: null })}
          onSave={(rec) => {
            if (recurringModalState.editing) {
              updateRecurring(rec);
            } else {
              saveRecurring(rec);
            }
            setRecurringModalState({ open: false, editing: null });
          }}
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

      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-full border px-4 py-2 text-xs font-semibold shadow-2xl backdrop-blur-md transition ${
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

      {/* Loading Overlay */}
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
              className="mt-3 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--card2)] hover:text-[var(--text)]"
            >
              ✕ Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
