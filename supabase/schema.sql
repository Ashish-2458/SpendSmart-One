-- SpendSmart Supabase Schema & Row-Level Security Policies
-- Run this in your Supabase Dashboard -> SQL Editor

-- 1. User Settings Table
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  budget numeric not null default 0,
  monthly_income numeric not null default 0,
  category_budgets jsonb not null default '{}'::jsonb,
  currency text not null default '€',
  theme text not null default 'obsidian',
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

create policy "Users can view own settings"
  on public.user_settings for select
  using (auth.uid() = user_id);

create policy "Users can insert own settings"
  on public.user_settings for insert
  with check (auth.uid() = user_id);

create policy "Users can update own settings"
  on public.user_settings for update
  using (auth.uid() = user_id);

-- 2. Bills Table
create table if not exists public.bills (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  store text not null default 'Unknown Store',
  date date not null,
  photo_path text,
  items jsonb not null default '[]'::jsonb,
  total numeric not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists bills_user_date_idx on public.bills (user_id, date desc);

alter table public.bills enable row level security;

create policy "Users can view own bills"
  on public.bills for select
  using (auth.uid() = user_id);

create policy "Users can insert own bills"
  on public.bills for insert
  with check (auth.uid() = user_id);

create policy "Users can update own bills"
  on public.bills for update
  using (auth.uid() = user_id);

create policy "Users can delete own bills"
  on public.bills for delete
  using (auth.uid() = user_id);

-- 3. Quick Expenses Table
create table if not exists public.expenses (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null,
  amount numeric not null,
  category text not null default 'Other',
  date date not null,
  store text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists expenses_user_date_idx on public.expenses (user_id, date desc);

alter table public.expenses enable row level security;

create policy "Users can view own expenses"
  on public.expenses for select
  using (auth.uid() = user_id);

create policy "Users can insert own expenses"
  on public.expenses for insert
  with check (auth.uid() = user_id);

create policy "Users can update own expenses"
  on public.expenses for update
  using (auth.uid() = user_id);

create policy "Users can delete own expenses"
  on public.expenses for delete
  using (auth.uid() = user_id);

-- 4. Private Storage Bucket for Receipt Photos
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy "Users can upload own receipt photos"
  on storage.objects for insert
  with check (
    bucket_id = 'receipts'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can view own receipt photos"
  on storage.objects for select
  using (
    bucket_id = 'receipts'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can update own receipt photos"
  on storage.objects for update
  using (
    bucket_id = 'receipts'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can delete own receipt photos"
  on storage.objects for delete
  using (
    bucket_id = 'receipts'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- 6. Recurring Bills & Subscriptions Table
create table if not exists public.recurring_expenses (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  amount numeric not null,
  category text not null default 'Subscriptions',
  day_of_month integer not null default 1,
  auto_log boolean not null default true,
  active boolean not null default true,
  last_logged_month text,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists recurring_user_idx on public.recurring_expenses (user_id, day_of_month asc);

alter table public.recurring_expenses enable row level security;

create policy "Users can view own recurring"
  on public.recurring_expenses for select
  using (auth.uid() = user_id);

create policy "Users can insert own recurring"
  on public.recurring_expenses for insert
  with check (auth.uid() = user_id);

create policy "Users can update own recurring"
  on public.recurring_expenses for update
  using (auth.uid() = user_id);

create policy "Users can delete own recurring"
  on public.recurring_expenses for delete
  using (auth.uid() = user_id);

-- 5. Grant API access to authenticated users
grant usage on schema public to authenticated;

grant select, insert, update
  on public.user_settings
  to authenticated;

grant select, insert, update, delete
  on public.bills, public.expenses, public.recurring_expenses
  to authenticated;
