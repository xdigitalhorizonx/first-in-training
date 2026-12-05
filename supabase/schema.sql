-- F.I.T. accounts, store and admin schema.
-- Payments live in Square; this database holds who bought what, event seats, credits and profiles.
-- Customers can read their own rows. Every write that touches money, credits or roles goes through
-- the site's server routes (service role), never straight from the browser.

create extension if not exists pgcrypto;

-- ---------- Profiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text not null default '',
  avatar_path text,
  ems_status text not null default 'none'
    check (ems_status in ('none','in_training','emr','emt','aemt','paramedic')),
  ems_number text not null default '',
  ems_expires date,
  role text not null default 'customer' check (role in ('customer','admin')),
  square_customer_id text,
  first_free_used boolean not null default false,
  welcome_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));

-- ---------- Fire / EMS certifications ----------
create table public.certifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  status text not null default 'certified' check (status in ('in_progress','certified','expired')),
  number text not null default '',
  issued date,
  expires date,
  created_at timestamptz not null default now()
);
create index certifications_user_idx on public.certifications (user_id);

-- ---------- Events (owners create these in /admin) ----------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Group workout',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  place text not null,
  address text not null default '',
  price_cents integer not null default 1000 check (price_cents >= 0),
  capacity integer check (capacity is null or capacity > 0),
  status text not null default 'scheduled' check (status in ('scheduled','cancelled')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index events_starts_idx on public.events (starts_at);

-- ---------- Orders ----------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  user_id uuid references public.profiles(id) on delete set null,
  email text not null,
  status text not null default 'pending'
    check (status in ('pending','paid','failed','refunded','partially_refunded')),
  subtotal_cents integer not null,
  discount_cents integer not null default 0,
  total_cents integer not null,
  refunded_cents integer not null default 0,
  credits_used integer not null default 0,
  square_payment_id text unique,
  square_order_id text,
  receipt_url text,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id, created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  kind text not null check (kind in ('event','plan','one_on_one','membership')),
  ref text not null,            -- event uuid or product id
  name text not null,
  variant text not null default '',
  unit_cents integer not null,
  qty integer not null check (qty between 1 and 20),
  discount_cents integer not null default 0,
  line_cents integer not null,
  note text not null default ''  -- e.g. "first session free", "1 credit", "member 50% off"
);
create index order_items_order_idx on public.order_items (order_id);

-- ---------- Event seats ----------
create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  paid_with text not null check (paid_with in ('card','credit','first_free','member','admin')),
  status text not null default 'reserved' check (status in ('reserved','cancelled')),
  created_at timestamptz not null default now()
);
create index event_regs_event_idx on public.event_registrations (event_id) where status = 'reserved';
create index event_regs_user_idx on public.event_registrations (user_id);

-- ---------- Square subscriptions (monthly membership) ----------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  square_subscription_id text not null unique,
  plan text not null default 'monthly-membership',
  status text not null,          -- Square status: PENDING, ACTIVE, CANCELED, DEACTIVATED, PAUSED
  start_date date,
  charged_through_date date,
  canceled_date date,
  card_id text,
  updated_at timestamptz not null default now()
);
create index subscriptions_user_idx on public.subscriptions (user_id);

-- ---------- Session credits (ledger; balance = sum of delta) ----------
create table public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null check (delta <> 0),
  reason text not null default '',
  order_id uuid references public.orders(id) on delete set null,
  admin_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index credit_ledger_user_idx on public.credit_ledger (user_id);

create view public.credit_balances with (security_invoker = true) as
  select user_id, coalesce(sum(delta), 0)::int as balance from public.credit_ledger group by user_id;

-- ---------- Admin audit log ----------
create table public.admin_audit (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_user uuid,
  target_email text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- Triggers ----------
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- New auth user -> profile row.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', ''),
          coalesce(new.raw_user_meta_data->>'phone', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profile email in step with auth email.
create or replace function public.handle_user_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end $$;
create trigger on_auth_user_email after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.handle_user_email();

-- ---------- Row level security ----------
alter table public.profiles enable row level security;
alter table public.certifications enable row level security;
alter table public.events enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.event_registrations enable row level security;
alter table public.subscriptions enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.admin_audit enable row level security;

create policy "own profile read" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "own profile update" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Customers may only change these columns; role, credits, Square ids stay server-side.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, phone, avatar_path, ems_status, ems_number, ems_expires) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated, anon;

create policy "own certs read" on public.certifications for select to authenticated using (user_id = (select auth.uid()));
create policy "own certs insert" on public.certifications for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own certs update" on public.certifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own certs delete" on public.certifications for delete to authenticated using (user_id = (select auth.uid()));

create policy "public events read" on public.events for select to anon, authenticated using (status = 'scheduled');
revoke insert, update, delete on public.events from anon, authenticated;

create policy "own orders read" on public.orders for select to authenticated using (user_id = (select auth.uid()));
create policy "own order items read" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy "own regs read" on public.event_registrations for select to authenticated using (user_id = (select auth.uid()));
create policy "own subs read" on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "own credits read" on public.credit_ledger for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.orders, public.order_items, public.event_registrations,
  public.subscriptions, public.credit_ledger, public.admin_audit from anon, authenticated;
-- admin_audit: no policies, so only the service role can read or write it.

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_user_email() from public, anon, authenticated;

-- ---------- Avatars (private bucket; each user writes only their own folder) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "avatar read own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
