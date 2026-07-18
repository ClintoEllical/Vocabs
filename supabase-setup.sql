-- Run this once in the Supabase SQL editor.
create table if not exists public.user_marks (
    user_id uuid primary key references auth.users(id) on delete cascade,
    marks jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

alter table public.user_marks enable row level security;
grant select, insert, update on table public.user_marks to authenticated;

drop policy if exists "Users can read their own marks" on public.user_marks;
create policy "Users can read their own marks"
on public.user_marks for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own marks" on public.user_marks;
create policy "Users can insert their own marks"
on public.user_marks for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own marks" on public.user_marks;
create policy "Users can update their own marks"
on public.user_marks for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
