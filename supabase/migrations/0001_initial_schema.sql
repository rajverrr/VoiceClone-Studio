-- VoiceClone Studio SaaS Schema, RLS, Credit Ledger & Storage Policies

create schema if not exists private;

-- 1. User Profiles & Credit Balance (new signups receive 60s free trial)
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  credits_seconds integer not null default 60 check (credits_seconds >= 0),
  created_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

create policy "user_profiles_select_own"
  on public.user_profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

grant select on public.user_profiles to authenticated;
grant all on public.user_profiles to service_role;

-- Auto-provision profile on signup
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (id, email, credits_seconds)
  values (new.id, new.email, 60)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- 2. Saved Reusable Voice Profiles
create table if not exists public.voice_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  ref_storage_path text not null,
  ref_text text not null default '',
  consent_attested boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists voice_profiles_user_id_idx on public.voice_profiles (user_id);
alter table public.voice_profiles enable row level security;

create policy "voice_profiles_select_own"
  on public.voice_profiles for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "voice_profiles_insert_own"
  on public.voice_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id and consent_attested = true);

create policy "voice_profiles_delete_own"
  on public.voice_profiles for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, delete on public.voice_profiles to authenticated;
grant all on public.voice_profiles to service_role;

-- 3. Voice Clone Jobs
create table if not exists public.clone_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('queued', 'processing', 'completed', 'failed')),
  script text not null,
  ref_storage_path text not null,
  ref_text text,
  language text not null default 'English',
  credits_reserved integer not null check (credits_reserved > 0),
  credits_charged integer not null default 0 check (credits_charged >= 0),
  output_wav_path text,
  output_mp3_path text,
  duration_sec numeric(8,2),
  consent_attested boolean not null,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists clone_jobs_user_id_created_idx on public.clone_jobs (user_id, created_at desc);
alter table public.clone_jobs enable row level security;

create policy "clone_jobs_select_own"
  on public.clone_jobs for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.clone_jobs to authenticated;
grant all on public.clone_jobs to service_role;

-- 4. Razorpay Payment Orders
create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  pack_id text not null,
  amount_inr_paise integer not null check (amount_inr_paise > 0),
  credits_seconds integer not null check (credits_seconds > 0),
  status text not null check (status in ('created', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists payment_orders_user_id_idx on public.payment_orders (user_id, created_at desc);
alter table public.payment_orders enable row level security;

create policy "payment_orders_select_own"
  on public.payment_orders for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.payment_orders to authenticated;
grant all on public.payment_orders to service_role;

-- 5. Atomic Credit Ledger Functions (service_role only — never client-callable)
create or replace function private.reserve_credits(p_user_id uuid, p_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
begin
  update public.user_profiles
     set credits_seconds = credits_seconds - p_seconds
   where id = p_user_id
     and credits_seconds >= p_seconds;
  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

create or replace function private.adjust_credits(p_user_id uuid, p_delta_seconds integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_profiles
     set credits_seconds = greatest(0, credits_seconds + p_delta_seconds)
   where id = p_user_id;
end;
$$;

create or replace function private.complete_paid_order(
  p_order_id text,
  p_payment_id text,
  p_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_credits integer;
begin
  update public.payment_orders
     set status = 'paid',
         razorpay_payment_id = p_payment_id,
         paid_at = now()
   where razorpay_order_id = p_order_id
     and user_id = p_user_id
     and status = 'created'
  returning credits_seconds into v_credits;

  if v_credits is null then
    return false;
  end if;

  update public.user_profiles
     set credits_seconds = credits_seconds + v_credits
   where id = p_user_id;

  return true;
end;
$$;

revoke all on function private.reserve_credits(uuid, integer) from PUBLIC, anon, authenticated;
revoke all on function private.adjust_credits(uuid, integer) from PUBLIC, anon, authenticated;
revoke all on function private.complete_paid_order(text, text, uuid) from PUBLIC, anon, authenticated;
grant execute on function private.reserve_credits(uuid, integer) to service_role;
grant execute on function private.adjust_credits(uuid, integer) to service_role;
grant execute on function private.complete_paid_order(text, text, uuid) to service_role;

-- Public-schema thin wrappers restricted strictly to service_role (Edge Functions via supabase.rpc)
create or replace function public.rpc_reserve_credits(p_user_id uuid, p_seconds integer)
returns boolean
language sql
security definer
set search_path = ''
as $$ select private.reserve_credits(p_user_id, p_seconds); $$;

create or replace function public.rpc_adjust_credits(p_user_id uuid, p_delta_seconds integer)
returns void
language sql
security definer
set search_path = ''
as $$ select private.adjust_credits(p_user_id, p_delta_seconds); $$;

create or replace function public.rpc_complete_paid_order(p_order_id text, p_payment_id text, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$ select private.complete_paid_order(p_order_id, p_payment_id, p_user_id); $$;

revoke all on function public.rpc_reserve_credits(uuid, integer) from PUBLIC, anon, authenticated;
revoke all on function public.rpc_adjust_credits(uuid, integer) from PUBLIC, anon, authenticated;
revoke all on function public.rpc_complete_paid_order(text, text, uuid) from PUBLIC, anon, authenticated;
grant execute on function public.rpc_reserve_credits(uuid, integer) to service_role;
grant execute on function public.rpc_adjust_credits(uuid, integer) to service_role;
grant execute on function public.rpc_complete_paid_order(text, text, uuid) to service_role;

-- 6. Storage Buckets (private; scoped by user_id prefix `<uid>/...`)
insert into storage.buckets (id, name, public, file_size_limit)
values
  ('voice-uploads', 'voice-uploads', false, 104857600),  -- 100 MB max upload
  ('voice-outputs', 'voice-outputs', false, 104857600)
on conflict (id) do nothing;

create policy "voice_uploads_user_select"
  on storage.objects for select to authenticated
  using (bucket_id = 'voice-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "voice_uploads_user_insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'voice-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "voice_uploads_user_update"
  on storage.objects for update to authenticated
  using (bucket_id = 'voice-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'voice-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "voice_uploads_user_delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'voice-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "voice_outputs_user_select"
  on storage.objects for select to authenticated
  using (bucket_id = 'voice-outputs' and (storage.foldername(name))[1] = (select auth.uid())::text);
