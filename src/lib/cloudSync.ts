import type {
  AppSettings,
  Bill,
  BillItem,
  CurrencySymbol,
  Expense,
  RecurringExpense,
  SpendSmartState,
  ThemeId,
} from '@/types/expense';
import { getSupabaseClient } from './supabase';
import { DEFAULT_SETTINGS } from './storage';

const RECEIPTS_BUCKET = 'receipts';
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24; // 24 hours

interface DbBillRow {
  id: string;
  user_id: string;
  store: string;
  date: string;
  photo_path: string | null;
  items: BillItem[] | null;
  total: number | string;
  notes: string | null;
  created_at: string;
}

interface DbExpenseRow {
  id: string;
  user_id: string;
  description: string;
  amount: number | string;
  category: string;
  date: string;
  store: string | null;
  notes: string | null;
  created_at: string;
}

interface DbSettingsRow {
  user_id: string;
  name: string | null;
  budget: number | string | null;
  monthly_income?: number | string | null;
  category_budgets?: Record<string, number> | null;
  currency: string | null;
  theme: string | null;
}

interface DbRecurringRow {
  id: string;
  user_id: string;
  title: string;
  amount: number | string;
  category: string;
  day_of_month: number;
  auto_log: boolean;
  active: boolean;
  last_logged_month: string | null;
  notes: string | null;
  created_at: string;
}

function isMissingRecurringTable(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.toLowerCase().includes('recurring_expenses'))
  );
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string } {
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:(.*?);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
  const binary = atob(b64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: mime }), ext };
}

export async function uploadReceiptPhoto(
  userId: string,
  billId: string,
  photoDataUrl: string
): Promise<{ photoPath: string; signedUrl: string | null }> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { blob, ext } = dataUrlToBlob(photoDataUrl);
  const path = `${userId}/${billId}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .upload(path, blob, { upsert: true, contentType: blob.type });

  if (uploadErr) throw new Error(uploadErr.message);

  const { data: signed } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

  return { photoPath: path, signedUrl: signed?.signedUrl ?? null };
}

export async function fetchCloudState(
  userId: string,
  localApiKey = ''
): Promise<SpendSmartState> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const [billsRes, expensesRes, settingsRes, recurringRes] = await Promise.all([
    supabase
      .from('bills')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('expenses')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('recurring_expenses')
      .select('*')
      .eq('user_id', userId)
      .order('day_of_month', { ascending: true }),
  ]);

  if (billsRes.error) throw new Error(billsRes.error.message);
  if (expensesRes.error) throw new Error(expensesRes.error.message);
  if (settingsRes.error) throw new Error(settingsRes.error.message);
  if (recurringRes.error && !isMissingRecurringTable(recurringRes.error)) {
    throw new Error(recurringRes.error.message);
  }

  const rawBills = (billsRes.data || []) as DbBillRow[];
  const photoPaths = rawBills
    .map((b) => b.photo_path)
    .filter((p): p is string => Boolean(p));

  const signedUrlMap: Record<string, string> = {};
  if (photoPaths.length > 0) {
    const { data: signedList } = await supabase.storage
      .from(RECEIPTS_BUCKET)
      .createSignedUrls(photoPaths, SIGNED_URL_TTL_SECONDS);

    (signedList || []).forEach((item) => {
      if (item.path && item.signedUrl) {
        signedUrlMap[item.path] = item.signedUrl;
      }
    });
  }

  const bills: Bill[] = rawBills.map((row) => ({
    id: row.id,
    store: row.store,
    date: row.date,
    photoPath: row.photo_path,
    photo: row.photo_path ? signedUrlMap[row.photo_path] || null : null,
    items: Array.isArray(row.items) ? row.items : [],
    total: Number(row.total) || 0,
    notes: row.notes || '',
    createdAt: row.created_at,
  }));

  const expenses: Expense[] = ((expensesRes.data || []) as DbExpenseRow[]).map((row) => ({
    id: row.id,
    desc: row.description,
    amount: Number(row.amount) || 0,
    category: row.category,
    date: row.date,
    store: row.store || '',
    notes: row.notes || '',
    createdAt: row.created_at,
  }));

  const recurring: RecurringExpense[] = (
    (recurringRes.data || []) as DbRecurringRow[]
  ).map((row) => ({
    id: row.id,
    title: row.title,
    amount: Number(row.amount) || 0,
    category: row.category,
    dayOfMonth: Number(row.day_of_month) || 1,
    autoLog: Boolean(row.auto_log),
    active: Boolean(row.active),
    lastLoggedMonth: row.last_logged_month || undefined,
    notes: row.notes || '',
    createdAt: row.created_at,
  }));

  const sRow = settingsRes.data as DbSettingsRow | null;
  const settings: AppSettings = {
    name: sRow?.name ?? DEFAULT_SETTINGS.name,
    budget: Number(sRow?.budget ?? 0) || 0,
    monthlyIncome: Number(sRow?.monthly_income ?? 0) || 0,
    categoryBudgets:
      sRow?.category_budgets && typeof sRow.category_budgets === 'object'
        ? sRow.category_budgets
        : {},
    currency: (sRow?.currency as CurrencySymbol) || DEFAULT_SETTINGS.currency,
    theme: (sRow?.theme as ThemeId) || DEFAULT_SETTINGS.theme,
    apiKey: localApiKey,
  };

  return { bills, expenses, recurring, settings };
}

export async function upsertCloudBill(userId: string, bill: Bill): Promise<Bill> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  let photoPath = bill.photoPath ?? null;
  let displayPhoto = bill.photo;

  if (bill.photo && bill.photo.startsWith('data:')) {
    const uploaded = await uploadReceiptPhoto(userId, bill.id, bill.photo);
    photoPath = uploaded.photoPath;
    if (uploaded.signedUrl) {
      displayPhoto = uploaded.signedUrl;
    }
  }

  const { error } = await supabase.from('bills').upsert({
    id: bill.id,
    user_id: userId,
    store: bill.store,
    date: bill.date,
    photo_path: photoPath,
    items: bill.items,
    total: bill.total,
    notes: bill.notes || '',
    created_at: bill.createdAt,
  });

  if (error) throw new Error(error.message);

  return {
    ...bill,
    photoPath,
    photo: displayPhoto,
  };
}

export async function deleteCloudBill(userId: string, bill: Bill): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { error } = await supabase
    .from('bills')
    .delete()
    .eq('id', bill.id)
    .eq('user_id', userId);

  if (error) throw new Error(error.message);

  if (bill.photoPath) {
    await supabase.storage.from(RECEIPTS_BUCKET).remove([bill.photoPath]);
  }
}

export async function upsertCloudExpense(userId: string, expense: Expense): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { error } = await supabase.from('expenses').upsert({
    id: expense.id,
    user_id: userId,
    description: expense.desc,
    amount: expense.amount,
    category: expense.category,
    date: expense.date,
    store: expense.store || '',
    notes: expense.notes || '',
    created_at: expense.createdAt,
  });

  if (error) throw new Error(error.message);
}

export async function deleteCloudExpense(userId: string, expenseId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { error } = await supabase
    .from('expenses')
    .delete()
    .eq('id', expenseId)
    .eq('user_id', userId);

  if (error) throw new Error(error.message);
}

export async function upsertCloudSettings(userId: string, settings: AppSettings): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const basePayload = {
    user_id: userId,
    name: settings.name,
    budget: settings.budget,
    currency: settings.currency,
    theme: settings.theme || 'obsidian',
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase.from('user_settings').upsert({
    ...basePayload,
    monthly_income: settings.monthlyIncome || 0,
    category_budgets: settings.categoryBudgets || {},
  });

  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (
      error.code === '42703' ||
      error.code === 'PGRST204' ||
      msg.includes('monthly_income') ||
      msg.includes('category_budgets')
    ) {
      const retry = await supabase.from('user_settings').upsert(basePayload);
      if (retry.error) throw new Error(retry.error.message);
      return;
    }
    throw new Error(error.message);
  }
}

export async function upsertCloudRecurring(
  userId: string,
  rec: RecurringExpense
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { error } = await supabase.from('recurring_expenses').upsert({
    id: rec.id,
    user_id: userId,
    title: rec.title,
    amount: rec.amount,
    category: rec.category,
    day_of_month: rec.dayOfMonth,
    auto_log: rec.autoLog,
    active: rec.active,
    last_logged_month: rec.lastLoggedMonth || null,
    notes: rec.notes || '',
    created_at: rec.createdAt,
  });

  if (error && !isMissingRecurringTable(error)) {
    throw new Error(error.message);
  }
}

export async function deleteCloudRecurring(userId: string, recurringId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { error } = await supabase
    .from('recurring_expenses')
    .delete()
    .eq('id', recurringId)
    .eq('user_id', userId);

  if (error && !isMissingRecurringTable(error)) {
    throw new Error(error.message);
  }
}

export async function clearCloudUserData(userId: string, bills: Bill[]): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const [bDel, eDel, rDel] = await Promise.all([
    supabase.from('bills').delete().eq('user_id', userId),
    supabase.from('expenses').delete().eq('user_id', userId),
    supabase.from('recurring_expenses').delete().eq('user_id', userId),
  ]);

  if (bDel.error) throw new Error(bDel.error.message);
  if (eDel.error) throw new Error(eDel.error.message);
  if (rDel.error && !isMissingRecurringTable(rDel.error)) throw new Error(rDel.error.message);

  const paths = bills.map((b) => b.photoPath).filter((p): p is string => Boolean(p));
  if (paths.length > 0) {
    await supabase.storage.from(RECEIPTS_BUCKET).remove(paths);
  }
}

export async function pushLocalStateToCloud(
  userId: string,
  localState: SpendSmartState
): Promise<void> {
  for (const bill of localState.bills) {
    await upsertCloudBill(userId, bill);
  }
  for (const exp of localState.expenses) {
    await upsertCloudExpense(userId, exp);
  }
  for (const rec of localState.recurring || []) {
    await upsertCloudRecurring(userId, rec);
  }
  await upsertCloudSettings(userId, localState.settings);
}
