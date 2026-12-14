import type { CurrencySymbol } from '@/types/expense';

export function formatCurrency(amount: number | string | undefined, currency: CurrencySymbol = '€'): string {
  const num = typeof amount === 'number' ? amount : parseFloat(String(amount ?? 0));
  const safe = Number.isFinite(num) ? num : 0;
  return `${currency}${safe.toFixed(2)}`;
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  const d =
    parts.length === 3
      ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
      : new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-DE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getMonthKey(dateStr?: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length >= 2) {
    return `${parts[0]}-${parts[1].padStart(2, '0')}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthLabel(key?: string): string {
  if (!key) return '';
  const [y, m] = key.split('-');
  const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
  if (Number.isNaN(d.getTime())) return key;
  return d.toLocaleDateString('en-DE', { month: 'long', year: 'numeric' });
}

export function todayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getMonthKey(todayStr());
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}
