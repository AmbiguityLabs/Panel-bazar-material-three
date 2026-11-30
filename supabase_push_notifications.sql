-- Panel Bazaar BD: Serverless Push Notification Tables & RLS Policies
-- Run this once in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text not null default '',
  platform text not null check (platform in ('android', 'web')),
  token text,
  endpoint text,
  p256dh text,
  auth_key text,
  app_version text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create unique index if not exists push_devices_token_uidx
  on public.push_devices (token)
  where token is not null;

create unique index if not exists push_devices_endpoint_uidx
  on public.push_devices (endpoint)
  where endpoint is not null;

create index if not exists push_devices_user_id_idx
  on public.push_devices (user_id);

create table if not exists public.push_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  channel text not null default 'pb_announcements',
  target_path text not null default '/',
  audience text not null default 'all',
  fcm_topic_sent boolean not null default false,
  fcm_direct_sent integer not null default 0,
  fcm_failed integer not null default 0,
  web_push_sent integer not null default 0,
  web_push_failed integer not null default 0,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists push_delivery_logs_created_at_idx
  on public.push_delivery_logs (created_at desc);

alter table public.push_devices enable row level security;
alter table public.push_delivery_logs enable row level security;

drop policy if exists "Users can view own push devices" on public.push_devices;
create policy "Users can view own push devices"
  on public.push_devices
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own push devices" on public.push_devices;
create policy "Users can insert own push devices"
  on public.push_devices
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own push devices" on public.push_devices;
create policy "Users can update own push devices"
  on public.push_devices
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own push devices" on public.push_devices;
create policy "Users can delete own push devices"
  on public.push_devices
  for delete
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Admins can view all push devices" on public.push_devices;
create policy "Admins can view all push devices"
  on public.push_devices
  for select
  to authenticated
  using (
    exists (
      select 1 from public.users u
      where u.id = auth.uid() and u.role = 'admin'
    )
  );

drop policy if exists "Admins can view push delivery logs" on public.push_delivery_logs;
create policy "Admins can view push delivery logs"
  on public.push_delivery_logs
  for select
  to authenticated
  using (
    exists (
      select 1 from public.users u
      where u.id = auth.uid() and u.role = 'admin'
    )
  );
