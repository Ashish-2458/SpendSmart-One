'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearCloudUserData,
  deleteCloudBill,
  deleteCloudExpense,
  deleteCloudRecurring,
  fetchCloudState,
  pushLocalStateToCloud,
  upsertCloudBill,
  upsertCloudExpense,
  upsertCloudRecurring,
  upsertCloudSettings,
} from './cloudSync';
import { formatCurrency, generateId, getCurrentMonthKey, todayStr } from './format';
import { DEFAULT_SETTINGS, loadAppState, saveAppState } from './storage';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';
import type {
  AppSettings,
  Bill,
  Expense,
  RecurringExpense,
  SpendSmartState,
  ThemeId,
} from '@/types/expense';

const THEME_CYCLE: ThemeId[] = ['obsidian', 'midnight', 'light'];

function buildRecurringExpenseForMonth(
  rec: RecurringExpense,
  monthKey: string
): Expense {
  const [y, m] = monthKey.split('-').map(Number);
  const maxDay = new Date(y, m, 0).getDate();
  const clampedDay = Math.min(Math.max(rec.dayOfMonth, 1), maxDay);
  const dateStr = `${monthKey}-${String(clampedDay).padStart(2, '0')}`;

  return {
    id: `rec_${rec.id}_${monthKey}`,
    desc: rec.title,
    amount: parseFloat(Number(rec.amount).toFixed(2)),
    category: rec.category,
    date: dateStr,
    store: 'Recurring',
    notes: rec.notes || 'Auto-logged monthly recurring bill',
    recurringId: rec.id,
    createdAt: new Date().toISOString(),
  };
}

function applyDueRecurring(input: SpendSmartState): {
  nextState: SpendSmartState;
  addedExpenses: Expense[];
  updatedRecurring: RecurringExpense[];
} {
  const today = todayStr();
  const currentMonth = getCurrentMonthKey();
  const todayDay = Number(today.split('-')[2]);

  const existingIds = new Set(input.expenses.map((e) => e.id));
  const addedExpenses: Expense[] = [];
  const updatedRecurring: RecurringExpense[] = [];

  const nextRecurring = (input.recurring || []).map((rec) => {
    if (!rec.active || !rec.autoLog || rec.dayOfMonth > todayDay) {
      return rec;
    }
    const expId = `rec_${rec.id}_${currentMonth}`;
    if (rec.lastLoggedMonth === currentMonth || existingIds.has(expId)) {
      return rec;
    }
    const created = buildRecurringExpenseForMonth(rec, currentMonth);
    addedExpenses.push(created);
    const updatedRec = { ...rec, lastLoggedMonth: currentMonth };
    updatedRecurring.push(updatedRec);
    return updatedRec;
  });

  if (addedExpenses.length === 0) {
    return { nextState: input, addedExpenses: [], updatedRecurring: [] };
  }

  return {
    nextState: {
      ...input,
      expenses: [...addedExpenses, ...input.expenses].sort((a, b) =>
        b.date.localeCompare(a.date)
      ),
      recurring: nextRecurring,
    },
    addedExpenses,
    updatedRecurring,
  };
}

export function useSpendSmartStore() {
  const [state, setState] = useState<SpendSmartState>({
    bills: [],
    expenses: [],
    recurring: [],
    settings: DEFAULT_SETTINGS,
  });
  const [hydrated, setHydrated] = useState(false);

  const [cloudUser, setCloudUser] = useState<{ id: string; email: string | null } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [unsyncedLocal, setUnsyncedLocal] = useState<SpendSmartState | null>(null);

  const [loadingText, setLoadingText] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | '' } | null>(
    null
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const currentTheme: ThemeId = state.settings.theme || 'obsidian';

  const showToast = useCallback((msg: string, type: 'success' | 'error' | '' = '') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ msg, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const setLoading = useCallback((text: string | null, controller?: AbortController | null) => {
    setLoadingText(text);
    abortRef.current = controller ?? null;
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme);
  }, [currentTheme]);

  const persistLocal = useCallback((updater: (prev: SpendSmartState) => SpendSmartState) => {
    setState((prev) => {
      const next = updater(prev);
      saveAppState(next);
      return next;
    });
  }, []);

  const syncFromCloud = useCallback(
    async (userId: string, localBaseline?: SpendSmartState) => {
      setSyncing(true);
      try {
        const baseline = localBaseline ?? stateRef.current;
        const cloud = await fetchCloudState(userId, baseline.settings.apiKey || '');

        const cloudBillIds = new Set(cloud.bills.map((b) => b.id));
        const cloudExpIds = new Set(cloud.expenses.map((e) => e.id));
        const cloudRecIds = new Set((cloud.recurring || []).map((r) => r.id));
        const extraBills = baseline.bills.filter((b) => !cloudBillIds.has(b.id));
        const extraExpenses = baseline.expenses.filter((e) => !cloudExpIds.has(e.id));
        const extraRecurring = (baseline.recurring || []).filter((r) => !cloudRecIds.has(r.id));

        if (extraBills.length > 0 || extraExpenses.length > 0 || extraRecurring.length > 0) {
          setUnsyncedLocal({
            bills: extraBills,
            expenses: extraExpenses,
            recurring: extraRecurring,
            settings: baseline.settings,
          });
        } else {
          setUnsyncedLocal(null);
        }

        // If cloud is empty on a brand-new account but local has data, keep local visible until uploaded
        if (
          cloud.bills.length === 0 &&
          cloud.expenses.length === 0 &&
          (cloud.recurring || []).length === 0 &&
          (extraBills.length > 0 || extraExpenses.length > 0 || extraRecurring.length > 0)
        ) {
          showToast(
            `Signed in! Open Cloud Sync to upload ${extraBills.length + extraExpenses.length + extraRecurring.length} local items.`,
            ''
          );
        } else {
          const reconciled = applyDueRecurring(cloud);
          setState(reconciled.nextState);
          await saveAppState(reconciled.nextState);
          for (const exp of reconciled.addedExpenses) {
            await upsertCloudExpense(userId, exp);
          }
          for (const rec of reconciled.updatedRecurring) {
            await upsertCloudRecurring(userId, rec);
          }
          if (reconciled.addedExpenses.length > 0) {
            showToast(
              `Auto-logged ${reconciled.addedExpenses.length} due recurring bill${reconciled.addedExpenses.length > 1 ? 's' : ''} ✅`,
              'success'
            );
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cloud sync failed';
        showToast(`Sync error: ${msg}`, 'error');
      } finally {
        setSyncing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    let mounted = true;
    const supabase = isSupabaseConfigured() ? getSupabaseClient() : null;
    let subscription: { unsubscribe: () => void } | null = null;

    loadAppState().then(async (loaded) => {
      if (!mounted) return;
      const reconciled = applyDueRecurring(loaded);
      setState(reconciled.nextState);
      if (reconciled.addedExpenses.length > 0) {
        await saveAppState(reconciled.nextState);
      }
      setHydrated(true);

      if (!supabase) return;

      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      if (data.session?.user) {
        const u = data.session.user;
        setCloudUser({ id: u.id, email: u.email ?? null });
        await syncFromCloud(u.id, reconciled.nextState);
      }

      const authSub = supabase.auth.onAuthStateChange((_event, session) => {
        if (!mounted) return;
        if (session?.user) {
          const u = session.user;
          setCloudUser({ id: u.id, email: u.email ?? null });
          syncFromCloud(u.id);
        } else {
          setCloudUser(null);
          setUnsyncedLocal(null);
        }
      });
      subscription = authSub.data.subscription;
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, [syncFromCloud]);

  const syncNow = useCallback(async () => {
    if (!cloudUser) return;
    await syncFromCloud(cloudUser.id);
    showToast('Cloud data synced ✅', 'success');
  }, [cloudUser, showToast, syncFromCloud]);

  const uploadLocalToCloud = useCallback(async () => {
    if (!cloudUser || !unsyncedLocal) return;
    setSyncing(true);
    try {
      await pushLocalStateToCloud(cloudUser.id, unsyncedLocal);
      setUnsyncedLocal(null);
      await syncFromCloud(cloudUser.id, {
        ...stateRef.current,
        bills: [],
        expenses: [],
        recurring: [],
      });
      showToast('Local data uploaded to cloud ✅', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setSyncing(false);
    }
  }, [cloudUser, showToast, syncFromCloud, unsyncedLocal]);

  const cycleTheme = useCallback(() => {
    const idx = THEME_CYCLE.indexOf(currentTheme);
    const nextTheme = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    const nextSettings: AppSettings = { ...stateRef.current.settings, theme: nextTheme };
    persistLocal((prev) => ({ ...prev, settings: nextSettings }));
    if (cloudUser) {
      upsertCloudSettings(cloudUser.id, nextSettings).catch((err) =>
        console.warn('Cloud settings sync failed:', err)
      );
    }
    const label =
      nextTheme === 'obsidian' ? 'Obsidian' : nextTheme === 'midnight' ? 'Midnight' : 'Daylight';
    showToast(`Theme: ${label}`, '');
  }, [cloudUser, currentTheme, persistLocal, showToast]);

  const saveBill = useCallback(
    async (bill: Bill) => {
      persistLocal((prev) => ({ ...prev, bills: [bill, ...prev.bills] }));
      showToast(
        `✅ Bill saved! ${formatCurrency(bill.total, stateRef.current.settings.currency)}`,
        'success'
      );
      if (cloudUser) {
        try {
          const syncedBill = await upsertCloudBill(cloudUser.id, bill);
          persistLocal((prev) => ({
            ...prev,
            bills: prev.bills.map((b) => (b.id === bill.id ? syncedBill : b)),
          }));
        } catch (err) {
          showToast(
            `Saved locally, cloud sync failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const updateBill = useCallback(
    async (updated: Bill) => {
      persistLocal((prev) => ({
        ...prev,
        bills: prev.bills.map((b) => (b.id === updated.id ? updated : b)),
      }));
      showToast('✅ Bill updated!', 'success');
      if (cloudUser) {
        try {
          const syncedBill = await upsertCloudBill(cloudUser.id, updated);
          persistLocal((prev) => ({
            ...prev,
            bills: prev.bills.map((b) => (b.id === updated.id ? syncedBill : b)),
          }));
        } catch (err) {
          showToast(
            `Updated locally, cloud sync failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const deleteBill = useCallback(
    async (id: string) => {
      const target = stateRef.current.bills.find((b) => b.id === id);
      persistLocal((prev) => ({
        ...prev,
        bills: prev.bills.filter((b) => b.id !== id),
      }));
      showToast('Bill deleted', 'error');
      if (cloudUser && target) {
        try {
          await deleteCloudBill(cloudUser.id, target);
        } catch (err) {
          showToast(
            `Deleted locally, cloud delete failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const addExpense = useCallback(
    async (expense: Expense) => {
      persistLocal((prev) => ({ ...prev, expenses: [expense, ...prev.expenses] }));
      showToast(
        `✅ ${formatCurrency(expense.amount, stateRef.current.settings.currency)} added!`,
        'success'
      );
      if (cloudUser) {
        try {
          await upsertCloudExpense(cloudUser.id, expense);
        } catch (err) {
          showToast(
            `Saved locally, cloud sync failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const updateExpense = useCallback(
    async (updated: Expense) => {
      persistLocal((prev) => ({
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === updated.id ? updated : e)),
      }));
      showToast('✅ Expense updated!', 'success');
      if (cloudUser) {
        try {
          await upsertCloudExpense(cloudUser.id, updated);
        } catch (err) {
          showToast(
            `Updated locally, cloud sync failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      persistLocal((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== id),
      }));
      showToast('Expense deleted', 'error');
      if (cloudUser) {
        try {
          await deleteCloudExpense(cloudUser.id, id);
        } catch (err) {
          showToast(
            `Deleted locally, cloud delete failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const saveSettings = useCallback(
    async (nextSettings: AppSettings) => {
      persistLocal((prev) => ({ ...prev, settings: nextSettings }));
      showToast('Settings saved ✅', 'success');
      if (cloudUser) {
        try {
          await upsertCloudSettings(cloudUser.id, nextSettings);
        } catch (err) {
          showToast(
            `Saved locally, cloud sync failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const clearAll = useCallback(async () => {
    const prevBills = stateRef.current.bills;
    persistLocal((prev) => ({ ...prev, bills: [], expenses: [], recurring: [] }));
    showToast('All data cleared', 'error');
    if (cloudUser) {
      try {
        await clearCloudUserData(cloudUser.id, prevBills);
      } catch (err) {
        showToast(
          `Cleared locally, cloud clear failed: ${err instanceof Error ? err.message : 'error'}`,
          'error'
        );
      }
    }
  }, [cloudUser, persistLocal, showToast]);

  const importBackup = useCallback(
    async (rawJsonText: string): Promise<{ addedBills: number; addedExpenses: number }> => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJsonText);
      } catch {
        throw new Error('Invalid JSON file');
      }

      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Backup file format not recognized');
      }

      const data = parsed as {
        bills?: unknown[];
        expenses?: unknown[];
        recurring?: unknown[];
        settings?: Partial<AppSettings>;
      };

      if (!Array.isArray(data.bills) && !Array.isArray(data.expenses) && !Array.isArray(data.recurring)) {
        throw new Error('Backup contains no bills, expenses, or recurring items');
      }

      const current = stateRef.current;
      const existingBillIds = new Set(current.bills.map((b) => b.id));
      const existingExpIds = new Set(current.expenses.map((e) => e.id));
      const existingRecIds = new Set((current.recurring || []).map((r) => r.id));

      const incomingBills: Bill[] = (Array.isArray(data.bills) ? data.bills : [])
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .map((b) => {
          const items = Array.isArray(b.items)
            ? b.items.map((it) => {
                const row = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
                return {
                  name: String(row.name || 'Item').trim(),
                  nameOriginal: row.nameOriginal ? String(row.nameOriginal) : undefined,
                  price: Math.max(0, Number(row.price) || 0),
                  qty: Math.max(1, parseInt(String(row.qty ?? 1), 10) || 1),
                  category: String(row.category || 'Other'),
                };
              })
            : [];
          const computedTotal = items.reduce((s, i) => s + i.price, 0);
          return {
            id: String(b.id || generateId()),
            store: String(b.store || 'Unknown Store').trim(),
            date: String(b.date || todayStr()),
            photo: typeof b.photo === 'string' && b.photo.startsWith('data:') ? b.photo : null,
            photoPath: null,
            items,
            total: parseFloat((Number(b.total) || computedTotal).toFixed(2)),
            notes: String(b.notes || ''),
            createdAt: String(b.createdAt || new Date().toISOString()),
          };
        })
        .filter((b) => !existingBillIds.has(b.id));

      const incomingExpenses: Expense[] = (Array.isArray(data.expenses) ? data.expenses : [])
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .map((e) => ({
          id: String(e.id || generateId()),
          desc: String(e.desc || 'Expense').trim(),
          amount: Math.max(0, Number(e.amount) || 0),
          category: String(e.category || 'Other'),
          date: String(e.date || todayStr()),
          store: String(e.store || ''),
          notes: String(e.notes || ''),
          createdAt: String(e.createdAt || new Date().toISOString()),
        }))
        .filter((e) => !existingExpIds.has(e.id));

      const incomingRecurring: RecurringExpense[] = (
        Array.isArray(data.recurring) ? data.recurring : []
      )
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          id: String(r.id || generateId()),
          title: String(r.title || 'Recurring Bill').trim(),
          amount: Math.max(0, Number(r.amount) || 0),
          category: String(r.category || 'Subscriptions'),
          dayOfMonth: Math.min(31, Math.max(1, parseInt(String(r.dayOfMonth ?? 1), 10) || 1)),
          autoLog: r.autoLog !== false,
          active: r.active !== false,
          lastLoggedMonth: r.lastLoggedMonth ? String(r.lastLoggedMonth) : undefined,
          notes: String(r.notes || ''),
          createdAt: String(r.createdAt || new Date().toISOString()),
        }))
        .filter((r) => !existingRecIds.has(r.id));

      const nextSettings: AppSettings = data.settings
        ? {
            ...current.settings,
            name: data.settings.name ?? current.settings.name,
            budget:
              data.settings.budget !== undefined
                ? Number(data.settings.budget) || 0
                : current.settings.budget,
            monthlyIncome:
              data.settings.monthlyIncome !== undefined
                ? Number(data.settings.monthlyIncome) || 0
                : current.settings.monthlyIncome,
            categoryBudgets:
              data.settings.categoryBudgets && typeof data.settings.categoryBudgets === 'object'
                ? data.settings.categoryBudgets
                : current.settings.categoryBudgets,
            currency: data.settings.currency ?? current.settings.currency,
            theme: data.settings.theme ?? current.settings.theme,
            apiKey: current.settings.apiKey,
          }
        : current.settings;

      persistLocal((prev) => ({
        bills: [...incomingBills, ...prev.bills].sort((a, b) => b.date.localeCompare(a.date)),
        expenses: [...incomingExpenses, ...prev.expenses].sort((a, b) =>
          b.date.localeCompare(a.date)
        ),
        recurring: [...incomingRecurring, ...(prev.recurring || [])],
        settings: nextSettings,
      }));

      if (
        cloudUser &&
        (incomingBills.length > 0 || incomingExpenses.length > 0 || incomingRecurring.length > 0)
      ) {
        try {
          await pushLocalStateToCloud(cloudUser.id, {
            bills: incomingBills,
            expenses: incomingExpenses,
            recurring: incomingRecurring,
            settings: nextSettings,
          });
          await syncFromCloud(cloudUser.id, {
            bills: [],
            expenses: [],
            recurring: [],
            settings: nextSettings,
          });
        } catch (err) {
          showToast(
            `Restored locally, cloud sync failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }

      showToast(
        `Restored ${incomingBills.length} bill${incomingBills.length !== 1 ? 's' : ''} & ${incomingExpenses.length} expense${incomingExpenses.length !== 1 ? 's' : ''} ✅`,
        'success'
      );

      return {
        addedBills: incomingBills.length,
        addedExpenses: incomingExpenses.length,
      };
    },
    [cloudUser, persistLocal, showToast, syncFromCloud]
  );

  const saveRecurring = useCallback(
    async (rec: RecurringExpense) => {
      const baseState: SpendSmartState = {
        ...stateRef.current,
        recurring: [...(stateRef.current.recurring || []), rec],
      };
      const reconciled = applyDueRecurring(baseState);
      persistLocal(() => reconciled.nextState);
      showToast(
        reconciled.addedExpenses.length > 0
          ? `✅ ${rec.title} added & logged for this month!`
          : `✅ ${rec.title} saved!`,
        'success'
      );

      if (cloudUser) {
        try {
          const finalRec =
            reconciled.updatedRecurring.find((r) => r.id === rec.id) || rec;
          await upsertCloudRecurring(cloudUser.id, finalRec);
          for (const exp of reconciled.addedExpenses) {
            await upsertCloudExpense(cloudUser.id, exp);
          }
        } catch (err) {
          showToast(
            `Saved locally, cloud sync failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const updateRecurring = useCallback(
    async (updated: RecurringExpense) => {
      const baseState: SpendSmartState = {
        ...stateRef.current,
        recurring: (stateRef.current.recurring || []).map((r) =>
          r.id === updated.id ? updated : r
        ),
      };
      const reconciled = applyDueRecurring(baseState);
      persistLocal(() => reconciled.nextState);
      showToast('✅ Recurring bill updated!', 'success');

      if (cloudUser) {
        try {
          const finalRec =
            reconciled.updatedRecurring.find((r) => r.id === updated.id) || updated;
          await upsertCloudRecurring(cloudUser.id, finalRec);
          for (const exp of reconciled.addedExpenses) {
            await upsertCloudExpense(cloudUser.id, exp);
          }
        } catch (err) {
          showToast(
            `Updated locally, cloud sync failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const deleteRecurring = useCallback(
    async (id: string) => {
      persistLocal((prev) => ({
        ...prev,
        recurring: (prev.recurring || []).filter((r) => r.id !== id),
      }));
      showToast('Recurring bill removed', 'error');
      if (cloudUser) {
        try {
          await deleteCloudRecurring(cloudUser.id, id);
        } catch (err) {
          showToast(
            `Removed locally, cloud delete failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const logRecurringNow = useCallback(
    async (rec: RecurringExpense) => {
      const currentMonth = getCurrentMonthKey();
      const exp = buildRecurringExpenseForMonth(rec, currentMonth);
      const updatedRec: RecurringExpense = { ...rec, lastLoggedMonth: currentMonth };

      persistLocal((prev) => {
        const exists = prev.expenses.some((e) => e.id === exp.id);
        return {
          ...prev,
          expenses: exists
            ? prev.expenses.map((e) => (e.id === exp.id ? exp : e))
            : [exp, ...prev.expenses].sort((a, b) => b.date.localeCompare(a.date)),
          recurring: (prev.recurring || []).map((r) =>
            r.id === rec.id ? updatedRec : r
          ),
        };
      });

      showToast(
        `✅ Logged ${rec.title} (${formatCurrency(rec.amount, stateRef.current.settings.currency)})`,
        'success'
      );

      if (cloudUser) {
        try {
          await upsertCloudExpense(cloudUser.id, exp);
          await upsertCloudRecurring(cloudUser.id, updatedRec);
        } catch (err) {
          showToast(
            `Logged locally, cloud sync failed: ${err instanceof Error ? err.message : 'error'}`,
            'error'
          );
        }
      }
    },
    [cloudUser, persistLocal, showToast]
  );

  const localUnsyncedCount = unsyncedLocal
    ? unsyncedLocal.bills.length +
      unsyncedLocal.expenses.length +
      (unsyncedLocal.recurring?.length || 0)
    : 0;

  return {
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
  };
}
