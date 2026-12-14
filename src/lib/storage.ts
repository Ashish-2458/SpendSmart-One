import type { AppSettings, Bill, Expense, RecurringExpense, SpendSmartState } from '@/types/expense';

const DB_NAME = 'spendsmart_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

const LEGACY_KEYS = {
  bills: 'spendsmart_bills',
  expenses: 'spendsmart_expenses',
  settings: 'spendsmart_settings',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  name: '',
  budget: 0,
  monthlyIncome: 0,
  categoryBudgets: {},
  apiKey: '',
  currency: '€',
  theme: 'obsidian',
};

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function readLegacyLocalStorage(): Partial<SpendSmartState> {
  try {
    const billsRaw = localStorage.getItem(LEGACY_KEYS.bills);
    const expensesRaw = localStorage.getItem(LEGACY_KEYS.expenses);
    const settingsRaw = localStorage.getItem(LEGACY_KEYS.settings);
    const parsedSettings = settingsRaw ? (JSON.parse(settingsRaw) as Partial<AppSettings>) : undefined;
    return {
      bills: billsRaw ? (JSON.parse(billsRaw) as Bill[]) : undefined,
      expenses: expensesRaw ? (JSON.parse(expensesRaw) as Expense[]) : undefined,
      settings: parsedSettings
        ? {
            ...DEFAULT_SETTINGS,
            ...parsedSettings,
            // Do not carry over the old hardcoded client key into user override
            apiKey: '',
          }
        : undefined,
    };
  } catch {
    return {};
  }
}

export async function loadAppState(): Promise<SpendSmartState> {
  if (typeof window === 'undefined') {
    return { bills: [], expenses: [], recurring: [], settings: DEFAULT_SETTINGS };
  }

  try {
    const [idbBills, idbExpenses, idbRecurring, idbSettings] = await Promise.all([
      idbGet<Bill[]>('bills'),
      idbGet<Expense[]>('expenses'),
      idbGet<RecurringExpense[]>('recurring'),
      idbGet<AppSettings>('settings'),
    ]);

    if (
      idbBills !== undefined ||
      idbExpenses !== undefined ||
      idbRecurring !== undefined ||
      idbSettings !== undefined
    ) {
      return {
        bills: Array.isArray(idbBills) ? idbBills : [],
        expenses: Array.isArray(idbExpenses) ? idbExpenses : [],
        recurring: Array.isArray(idbRecurring) ? idbRecurring : [],
        settings: { ...DEFAULT_SETTINGS, ...(idbSettings ?? {}) },
      };
    }

    // Migrate one-time from legacy localStorage if present
    const legacy = readLegacyLocalStorage();
    const initial: SpendSmartState = {
      bills: legacy.bills ?? [],
      expenses: legacy.expenses ?? [],
      recurring: [],
      settings: legacy.settings ?? DEFAULT_SETTINGS,
    };

    if (legacy.bills || legacy.expenses || legacy.settings) {
      await saveAppState(initial);
    }

    return initial;
  } catch (err) {
    console.warn('IndexedDB unavailable, falling back to localStorage:', err);
    const legacy = readLegacyLocalStorage();
    return {
      bills: legacy.bills ?? [],
      expenses: legacy.expenses ?? [],
      recurring: [],
      settings: legacy.settings ?? DEFAULT_SETTINGS,
    };
  }
}

export async function saveAppState(state: SpendSmartState): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await Promise.all([
      idbSet('bills', state.bills),
      idbSet('expenses', state.expenses),
      idbSet('recurring', state.recurring),
      idbSet('settings', state.settings),
    ]);
  } catch (err) {
    console.warn('IndexedDB save failed, trying localStorage:', err);
    try {
      localStorage.setItem(LEGACY_KEYS.bills, JSON.stringify(state.bills));
      localStorage.setItem(LEGACY_KEYS.expenses, JSON.stringify(state.expenses));
      localStorage.setItem(LEGACY_KEYS.settings, JSON.stringify(state.settings));
    } catch (lsErr) {
      console.warn('localStorage save also failed:', lsErr);
    }
  }
}
