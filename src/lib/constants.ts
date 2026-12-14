export const CAT_ICONS: Record<string, string> = {
  Vegetables: '🥦',
  Fruits: '🍎',
  Dairy: '🥛',
  Meat: '🥩',
  Bakery: '🍞',
  Beverages: '🥤',
  Snacks: '🍫',
  Frozen: '🧊',
  Household: '🧹',
  Groceries: '🛒',
  Rent: '🏠',
  Utilities: '💡',
  Subscriptions: '📱',
  Transport: '🚌',
  Dining: '🍽️',
  Health: '💊',
  Education: '📚',
  Entertainment: '🎮',
  Clothing: '👕',
  Discount: '🏷️',
  Deposit: '♻️',
  Other: '📦',
};

export const GROCERY_CATEGORIES = [
  'Vegetables',
  'Fruits',
  'Dairy',
  'Meat',
  'Bakery',
  'Beverages',
  'Snacks',
  'Frozen',
  'Household',
  'Other',
] as const;

export const EXPENSE_CATEGORIES = [
  'Groceries',
  'Rent',
  'Subscriptions',
  'Utilities',
  'Vegetables',
  'Fruits',
  'Dairy',
  'Meat',
  'Bakery',
  'Transport',
  'Dining',
  'Health',
  'Education',
  'Entertainment',
  'Clothing',
  'Household',
  'Other',
] as const;

export const RECURRING_PRESETS = [
  { title: 'Rent', amount: 310, category: 'Rent', dayOfMonth: 1 },
  { title: 'Mobile Plan', amount: 10, category: 'Subscriptions', dayOfMonth: 1 },
  { title: 'Deutschlandticket', amount: 58, category: 'Transport', dayOfMonth: 1 },
  { title: 'Internet / WiFi', amount: 30, category: 'Utilities', dayOfMonth: 1 },
  { title: 'Gym Membership', amount: 25, category: 'Health', dayOfMonth: 1 },
  { title: 'Spotify / Streaming', amount: 11, category: 'Subscriptions', dayOfMonth: 1 },
] as const;

export const TRANSLATION_CAT_COLORS: Record<string, string> = {
  Vegetables: '#22c55e',
  Fruits: '#f97316',
  Dairy: '#60a5fa',
  Meat: '#f43f5e',
  Bakery: '#a78bfa',
  Beverages: '#38bdf8',
  Snacks: '#fb923c',
  Frozen: '#67e8f9',
  Household: '#94a3b8',
  Discount: '#facc15',
  Deposit: '#6b7280',
  Other: '#8888a8',
};

export const THEME_OPTIONS = [
  { id: 'obsidian', label: 'Obsidian', desc: 'Sleek charcoal fintech', swatch: '#09090b' },
  { id: 'midnight', label: 'Midnight', desc: 'Deep navy & indigo', swatch: '#070b14' },
  { id: 'light', label: 'Daylight', desc: 'Crisp high-contrast light', swatch: '#f4f6fb' },
] as const;
