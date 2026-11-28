-- เฟส 8: รายได้ขั้นสูง & บริหารทรัพย์
-- ราคา · การชำระเงิน (PromptPay + สลิป สถานะ "รอตรวจ" จริง) · Boost · แพ็กเกจนายหน้า · รายงานฮวงจุ้ยเสียเงิน
-- สัญญาเช่า/e-sign · ใบแจ้งหนี้ค่าเช่า · แจ้งซ่อม · ซินแส (Expert) · ข้อเสนอรูปแบบใหม่ · Off-market
-- ทุกตารางเปิด RLS; การเขียนทำผ่าน server (service role) เท่านั้น

-- ───────────── ข้อเสนอรูปแบบใหม่ ─────────────
alter table public.listing_offers drop constraint if exists listing_offers_offer_type_check;
alter table public.listing_offers add constraint listing_offers_offer_type_check check (offer_type in (
  'sale', 'rent', 'rent_short', 'leasehold', 'rent_to_own', 'down_transfer',
  'coliving', 'space_hourly', 'parking', 'land_lease', 'sale_leaseback', 'best_offer', 'investor_wanted'));
alter table public.listing_offers drop constraint if exists listing_offers_price_unit_check;
alter table public.listing_offers add constraint listing_offers_price_unit_check check (price_unit in ('total', 'month', 'week', 'night', 'year', 'hour', 'day'));

alter table public.listings add column if not exists boost_until timestamptz;
alter table public.listings add column if not exists off_market boolean not null default false;
create index if not exists listings_boost_idx on public.listings (boost_until desc) where boost_until is not null;

-- ───────────── ราคา (แอดมินตั้งได้) ─────────────
create table if not exists public.price_list (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{2,39}$'),
  label_th text not null, label_en text not null,
  amount_thb numeric(12, 2) not null check (amount_thb >= 0 and amount_thb <= 10000000),
  unit text not null default 'once' check (unit in ('once', 'month', 'day')),
  active boolean not null default true,
  updated_at timestamptz not null default now(), updated_by uuid
);
insert into public.price_list (code, label_th, label_en, amount_thb, unit, active) values
  ('boost_7d', 'โปรโมตประกาศ 7 วัน', 'Boost a listing — 7 days', 299, 'once', true),
  ('boost_30d', 'โปรโมตประกาศ 30 วัน', 'Boost a listing — 30 days', 990, 'once', true),
  ('plan_agent_basic', 'แพ็กเกจนายหน้า Basic (รายเดือน)', 'Agent plan Basic (monthly)', 990, 'month', true),
  ('plan_agent_pro', 'แพ็กเกจนายหน้า Pro (รายเดือน)', 'Agent plan Pro (monthly)', 2990, 'month', true),
  ('fs_report', 'รายงานฮวงจุ้ยฉบับเต็ม (ต่อหลัง)', 'Full feng shui report (per property)', 149, 'once', false),
  ('fs_pack5', 'รายงานฮวงจุ้ย 5 หลัง (แพ็ก)', 'Feng shui reports — pack of 5', 299, 'once', false),
  ('fs_family', 'วิเคราะห์ฮวงจุ้ยทั้งครอบครัว', 'Family feng shui analysis', 499, 'once', false),
  ('deed_check', 'ตรวจโฉนดโดยทนาย', 'Title-deed check by a lawyer', 1500, 'once', true)
on conflict (code) do nothing;

-- ───────────── การชำระเงิน ─────────────
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('boost', 'plan', 'fs_report', 'fs_pack', 'expert', 'rent')),
  ref_type text check (ref_type is null or ref_type ~ '^[a-z_]{2,30}$'),
  ref_id uuid,
  amount_thb numeric(12, 2) not null check (amount_thb > 0 and amount_thb <= 10000000),
  status text not null default 'awaiting_payment' check (status in ('awaiting_payment', 'awaiting_review', 'approved', 'rejected', 'cancelled', 'refunded')),
  ref_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  meta jsonb not null default '{}'::jsonb check (jsonb_typeof(meta) = 'object' and pg_column_size(meta) <= 2048),
  slip_path text,
  slip_uploaded_at timestamptz,
  reviewed_by uuid, reviewed_at timestamptz, review_note text check (review_note is null or length(review_note) <= 300),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  -- ของที่ยังไม่ตรวจต้องเป็น "รอตรวจ" จริง: อนุมัติ/ปฏิเสธต้องมีผู้ตรวจ+เวลา; อนุมัติต้องมีสลิป
  constraint payments_review_ck check (status not in ('approved', 'rejected') or (reviewed_by is not null and reviewed_at is not null)),
  constraint payments_slip_ck check (status not in ('awaiting_review', 'approved') or slip_path is not null)
);
create index if not exists payments_user_idx on public.payments (user_id, created_at desc);
create index if not exists payments_status_idx on public.payments (status, created_at);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-slips', 'payment-slips', false, 6291456, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Boost
create table if not exists public.boosts (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  payment_id uuid references public.payments (id) on delete set null,
  via text not null default 'payment' check (via in ('payment', 'plan_credit')),
  days integer not null check (days between 1 and 90),
  starts_at timestamptz not null default now(), ends_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists boosts_listing_idx on public.boosts (listing_id, ends_at desc);

-- แพ็กเกจนายหน้า
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null check (plan in ('agent_basic', 'agent_pro')),
  status text not null default 'pending' check (status in ('pending', 'active', 'expired', 'cancelled')),
  boost_credits integer not null default 0 check (boost_credits >= 0),
  off_market_allowed boolean not null default false,
  payment_id uuid references public.payments (id) on delete set null,
  starts_at timestamptz, ends_at timestamptz,
  created_at timestamptz not null default now(),
  constraint subs_active_ck check (status <> 'active' or (starts_at is not null and ends_at is not null))
);
create index if not exists subs_user_idx on public.subscriptions (user_id, created_at desc);

-- รายงานฮวงจุ้ยเสียเงิน: เครดิตแพ็ก + รายการปลดล็อกต่อหลัง
create table if not exists public.report_credits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  credits integer not null default 0 check (credits >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.report_unlocks (
  user_id uuid not null references auth.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  kind text not null default 'report' check (kind in ('report', 'family')),
  via text not null check (via in ('payment', 'credit', 'staff')),
  payment_id uuid references public.payments (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id, kind)
);
create or replace function public.consume_report_credit(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.report_credits set credits = credits - 1, updated_at = now() where user_id = p_user and credits > 0 returning credits into n;
  return n is not null;
end $$;
revoke all on function public.consume_report_credit(uuid) from public, anon, authenticated;
grant execute on function public.consume_report_credit(uuid) to service_role;

-- ───────────── สัญญาเช่า / ใบแจ้งหนี้ / แจ้งซ่อม ─────────────
create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete restrict,
  owner_id uuid not null references auth.users (id) on delete restrict,
  tenant_id uuid not null references auth.users (id) on delete restrict,
  kind text not null default 'lease' check (kind in ('lease')),
  template_version text not null default 'lease-th-2026-12',
  rent_thb numeric(12, 2) not null check (rent_thb > 0),
  deposit_thb numeric(12, 2) not null default 0 check (deposit_thb >= 0),
  start_date date not null, end_date date not null,
  due_day integer not null default 5 check (due_day between 1 and 28),
  terms_hash text,
  status text not null default 'draft' check (status in ('draft', 'sent', 'signed', 'cancelled', 'ended')),
  owner_signed_at timestamptz, owner_signed_name text check (owner_signed_name is null or length(owner_signed_name) <= 120),
  tenant_signed_at timestamptz, tenant_signed_name text check (tenant_signed_name is null or length(tenant_signed_name) <= 120),
  legal_review text not null default 'pending' check (legal_review in ('pending', 'reviewed')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint contract_dates_ck check (end_date > start_date),
  constraint contract_parties_ck check (owner_id <> tenant_id),
  constraint contract_signed_ck check (status <> 'signed' or (owner_signed_at is not null and tenant_signed_at is not null and terms_hash is not null))
);
create index if not exists contracts_owner_idx on public.contracts (owner_id, created_at desc);
create index if not exists contracts_tenant_idx on public.contracts (tenant_id, created_at desc);

create table if not exists public.rent_invoices (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete cascade,
  period date not null,           -- วันที่ 1 ของเดือนที่เรียกเก็บ
  due_date date not null,
  amount_thb numeric(12, 2) not null check (amount_thb > 0),
  status text not null default 'issued' check (status in ('issued', 'awaiting_review', 'paid', 'void')),
  payment_id uuid references public.payments (id) on delete set null,
  paid_at timestamptz,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (contract_id, period),
  constraint invoice_paid_ck check (status <> 'paid' or paid_at is not null)
);

create table if not exists public.maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  tenant_id uuid not null references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(title) between 3 and 120),
  detail text check (detail is null or length(detail) <= 1000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'cancelled')),
  cost_thb numeric(12, 2) check (cost_thb is null or cost_thb >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), resolved_at timestamptz
);
create index if not exists maint_contract_idx on public.maintenance_requests (contract_id, created_at desc);

-- ───────────── ซินแส / ผู้เชี่ยวชาญ ─────────────
create table if not exists public.experts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  headline text not null check (length(headline) between 3 and 120),
  bio text check (bio is null or length(bio) <= 1500),
  specialties text[] not null default '{}' check (cardinality(specialties) <= 8),
  fee_thb numeric(12, 2) not null check (fee_thb >= 0 and fee_thb <= 100000),
  mode text not null default 'both' check (mode in ('online', 'onsite', 'both')),
  province text,
  commission_pct numeric(5, 2) not null default 20 check (commission_pct between 0 and 60),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid, reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint expert_review_ck check (status = 'pending' or (reviewed_by is not null and reviewed_at is not null))
);
create table if not exists public.consultations (
  id uuid primary key default gen_random_uuid(),
  expert_id uuid not null references public.experts (user_id) on delete restrict,
  client_id uuid not null references auth.users (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  mode text not null check (mode in ('online', 'onsite')),
  starts_at timestamptz not null,
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'completed', 'cancelled')),
  fee_thb numeric(12, 2) not null check (fee_thb >= 0),
  platform_fee_thb numeric(12, 2) not null default 0 check (platform_fee_thb >= 0),
  payment_id uuid references public.payments (id) on delete set null,
  rating integer check (rating between 1 and 5),
  comment text check (comment is null or length(comment) <= 600),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint consult_not_self_ck check (expert_id <> client_id)
);
create index if not exists consult_expert_idx on public.consultations (expert_id, starts_at);
create index if not exists consult_client_idx on public.consultations (client_id, starts_at);

-- ───────────── RLS ─────────────
do $$ declare t text; begin
  foreach t in array array['price_list','payments','boosts','subscriptions','report_credits','report_unlocks','contracts','rent_invoices','maintenance_requests','experts','consultations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant select on public.price_list to anon, authenticated;
grant select on public.payments, public.boosts, public.subscriptions, public.report_credits, public.report_unlocks,
  public.contracts, public.rent_invoices, public.maintenance_requests, public.consultations to authenticated;
grant select on public.experts to anon, authenticated;

drop policy if exists price_list_select on public.price_list;
create policy price_list_select on public.price_list for select to anon, authenticated using (true);
drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated using (user_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists boosts_select on public.boosts;
create policy boosts_select on public.boosts for select to authenticated using (owner_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists subs_select on public.subscriptions;
create policy subs_select on public.subscriptions for select to authenticated using (user_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists credits_select on public.report_credits;
create policy credits_select on public.report_credits for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists unlocks_select on public.report_unlocks;
create policy unlocks_select on public.report_unlocks for select to authenticated using (user_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists contracts_select on public.contracts;
create policy contracts_select on public.contracts for select to authenticated using (owner_id = (select auth.uid()) or tenant_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists invoices_select on public.rent_invoices;
create policy invoices_select on public.rent_invoices for select to authenticated using (exists (select 1 from public.contracts c where c.id = contract_id and (c.owner_id = (select auth.uid()) or c.tenant_id = (select auth.uid()))) or (select public.is_staff_me()));
drop policy if exists maint_select on public.maintenance_requests;
create policy maint_select on public.maintenance_requests for select to authenticated using (owner_id = (select auth.uid()) or tenant_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists experts_select on public.experts;
create policy experts_select on public.experts for select to anon, authenticated using (status = 'approved' or user_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists consult_select on public.consultations;
create policy consult_select on public.consultations for select to authenticated using (client_id = (select auth.uid()) or expert_id = (select auth.uid()) or (select public.is_staff_me()));

-- ───────────── touch + audit (ตารางเงิน/สัญญา) ─────────────
do $$ declare t text; begin
  foreach t in array array['price_list','payments','contracts','maintenance_requests','experts','consultations'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;
drop trigger if exists audit_payments on public.payments;
create trigger audit_payments after insert or update or delete on public.payments
  for each row execute function public.audit_row_change('kind,status,amount_thb,reviewed_by', 'updated_at,slip_uploaded_at');
drop trigger if exists audit_price_list on public.price_list;
create trigger audit_price_list after update on public.price_list
  for each row execute function public.audit_row_change('code,amount_thb,active', 'updated_at,updated_by');
drop trigger if exists audit_contracts on public.contracts;
create trigger audit_contracts after insert or update on public.contracts
  for each row execute function public.audit_row_change('status,rent_thb,legal_review', 'updated_at');
drop trigger if exists audit_experts on public.experts;
create trigger audit_experts after update on public.experts
  for each row execute function public.audit_row_change('status,commission_pct,reviewed_by', 'updated_at');
drop trigger if exists audit_subscriptions on public.subscriptions;
create trigger audit_subscriptions after insert or update on public.subscriptions
  for each row execute function public.audit_row_change('plan,status', '');

-- ปลายทาง PromptPay ที่ผู้ชำระเห็นตอนโอน (เบอร์/เลขนิติบุคคล + ชื่อบัญชี) — แอดมินตั้งที่ /admin/pricing
alter table public.platform_settings add column if not exists payment jsonb not null default '{}'::jsonb
  check (jsonb_typeof(payment) = 'object' and pg_column_size(payment) <= 1024);

-- กฎอัตโนมัติเพิ่มเติม (เฟส 8)
insert into public.automation_rules (key, title, description, enabled, params, sort_order) values
  ('boost_expire', 'Boost หมดอายุ', 'ล้างสถานะโปรโมตเมื่อครบกำหนด และแจ้งเจ้าของ', true, '{}', 65),
  ('rent_reminder', 'เตือนค่าเช่า', 'เตือนผู้เช่าก่อนครบกำหนดกี่วัน และแจ้งเจ้าของเมื่อเกินกำหนด', true, '{"days_before":3}', 66)
on conflict (key) do nothing;
