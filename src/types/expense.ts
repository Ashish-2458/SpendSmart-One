export type NavTab = 'dashboard' | 'calendar' | 'scan' | 'add' | 'bills' | 'items';

export type CurrencySymbol = '€' | '₹' | '$' | '£';

export type ThemeId = 'obsidian' | 'midnight' | 'light';

export interface BillItem {
  name: string;
  nameOriginal?: string;
  price: number;
  qty: number;
  category: string;
}

export interface Bill {
  id: string;
  store: string;
  date: string; // YYYY-MM-DD
  photo: string | null; // data URL or signed cloud URL
  photoPath?: string | null; // Supabase Storage object path
  items: BillItem[];
  total: number;
  notes: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  desc: string;
  amount: number;
  category: string;
  date: string; // YYYY-MM-DD
  store: string;
  notes: string;
  recurringId?: string;
  createdAt: string;
}

export interface RecurringExpense {
  id: string;
  title: string;
  amount: number;
  category: string;
  dayOfMonth: number; // 1..31
  autoLog: boolean;
  active: boolean;
  lastLoggedMonth?: string; // YYYY-MM
  notes?: string;
  createdAt: string;
}

export interface AppSettings {
  name: string;
  budget: number;
  monthlyIncome?: number;
  categoryBudgets?: Record<string, number>;
  apiKey: string; // Optional user override; server uses GEMINI_API_KEY env var by default
  currency: CurrencySymbol;
  theme?: ThemeId;
}

export interface SpendSmartState {
  bills: Bill[];
  expenses: Expense[];
  recurring: RecurringExpense[];
  settings: AppSettings;
}

export interface TranslatedLineItem {
  lineNumber?: number;
  nameOriginal: string;
  nameEnglish: string;
  qty: number;
  unitPrice: number;
  totalPrice: number;
  category: string;
}

export interface FullTranslation {
  storeName: string;
  date: string;
  address?: string;
  items: TranslatedLineItem[];
  subtotal?: number;
  tax?: number;
  total: number;
  paymentMethod?: string;
  notes?: string;
}

export interface TrackedItemPurchase {
  date: string;
  store: string;
  price: number;
  billId: string;
}

export interface TrackedItem {
  name: string;
  category: string;
  purchases: TrackedItemPurchase[];
}
