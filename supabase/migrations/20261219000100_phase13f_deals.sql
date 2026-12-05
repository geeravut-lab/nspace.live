-- เฟส 13-F: Deals & Commission — ค่านายหน้าสำเร็จรูป (success fee) + ตารางดีล + ใบแจ้งค่านายหน้า
-- หลักการ: เจ้าของตั้งข้อเสนอค่านายหน้าต่อประกัน + เซ็นรับ (แฮช) → เปิดดีลจากลีด → ปิดดีลต้องมีหลักฐาน "รอตรวจ" จริง
--          → เจ้าหน้าที่ตรวจแล้วออกใบแจ้ง (payments kind 'commission') → ชำระ+อนุมัติสลิป → ดีลปิดสมบูรณ์
-- ทุกตารางเปิด RLS · เขียนด้วย service role (server) เท่านั้น · idempotent · ปิดฟีเจอร์เป็นค่าเริ่มต้น (flag deals = false)

-- ───────────────────────── ชนิดการชำระ commission + เพดานยอดเงิน ─────────────────────────
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid = 'public.payments'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%kind%' and pg_get_constraintdef(oid) ilike '%''boost''%' loop
    execute format('alter table public.payments drop constraint %I', c.conname);
  end loop;
  for c in select conname from pg_constraint where conrelid = 'public.payments'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%amount_thb%' and pg_get_constraintdef(oid) ilike '%10000000%' loop
    execute format('alter table public.payments drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.payments drop constraint if exists payments_kind_check;
alter table public.payments drop constraint if exists payments_amount_range_ck;
alter table public.payments add constraint payments_kind_check
  check (kind in ('boost', 'plan', 'fs_report', 'fs_pack', 'expert', 'rent', 'service', 'commission'));
alter table public.payments add constraint payments_amount_range_ck
  check (amount_thb > 0 and amount_thb <= 100000000);

-- ───────────────────────── ค่าตั้งต้น/เพดาน (แอดมินปรับได้) ─────────────────────────
create table if not exists public.deal_settings (
  id smallint primary key default 1 check (id = 1),
  sale_pct_default numeric(5, 2) not null default 3 check (sale_pct_default between 0.1 and 10),
  sale_pct_min numeric(5, 2) not null default 1 check (sale_pct_min between 0 and 10),
  sale_pct_max numeric(5, 2) not null default 3 check (sale_pct_max between 0.1 and 10),
  rent_months_default numeric(4, 2) not null default 1 check (rent_months_default between 0.1 and 3),
  rent_months_min numeric(4, 2) not null default 0.5 check (rent_months_min between 0 and 3),
  rent_months_max numeric(4, 2) not null default 1 check (rent_months_max between 0.1 and 3),
  tail_days_default integer not null default 180 check (tail_days_default between 30 and 730),
  tail_days_max integer not null default 365 check (tail_days_max between 30 and 730),
  agent_platform_share_pct numeric(5, 2) not null default 25 check (agent_platform_share_pct between 0 and 100),
  vat_pct numeric(5, 2) not null default 7 check (vat_pct between 0 and 20),
  leak_estimate_pct numeric(5, 2) not null default 10 check (leak_estimate_pct between 0 and 100),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  constraint deal_settings_range_ck check (sale_pct_min <= sale_pct_default and sale_pct_default <= sale_pct_max
    and rent_months_min <= rent_months_default and rent_months_default <= rent_months_max and tail_days_default <= tail_days_max)
);
insert into public.deal_settings (id) values (1) on conflict (id) do nothing;

-- ───────────────────────── ข้อเสนอค่านายหน้าต่อประกาศ (เจ้าของเซ็นรับ) ─────────────────────────
create table if not exists public.listing_commissions (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('pct', 'fixed', 'rent_months')),
  value numeric(12, 2) not null check (value > 0 and value <= 100000000),
  tail_days integer not null check (tail_days between 30 and 730),
  status text not null default 'active' check (status in ('active', 'withdrawn')),
  terms_hash text not null check (terms_hash ~ '^[0-9a-f]{64}$'),
  signed_name text not null check (length(signed_name) between 4 and 120),
  signed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists listing_commissions_owner_idx on public.listing_commissions (owner_id);

-- ───────────────────────── ดีล ─────────────────────────
create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete restrict,
  lead_id uuid references public.leads (id) on delete set null,
  owner_id uuid not null references auth.users (id) on delete restrict,
  buyer_id uuid not null references auth.users (id) on delete restrict,
  kind text not null check (kind in ('sale', 'rent')),
  -- open = เปิดดีลแล้ว · review = เจ้าของส่งปิดดีล+หลักฐาน (รอตรวจ) · invoiced = ตรวจแล้ว ออกใบแจ้ง · paid = ชำระและอนุมัติแล้ว · cancelled
  status text not null default 'open' check (status in ('open', 'review', 'invoiced', 'paid', 'cancelled')),
  -- ข้อตกลง ณ วันเปิดดีล (snapshot — แก้ภายหลังไม่กระทบดีลนี้)
  terms_kind text not null check (terms_kind in ('pct', 'fixed', 'rent_months')),
  terms_value numeric(12, 2) not null check (terms_value > 0),
  terms_hash text not null check (terms_hash ~ '^[0-9a-f]{64}$'),
  tail_until date not null,
  platform_share_pct numeric(5, 2) not null default 100 check (platform_share_pct between 0 and 100),
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object' and pg_column_size(evidence) <= 4096),
  -- ตอนปิดดีล
  deal_price_thb numeric(14, 2) check (deal_price_thb is null or (deal_price_thb > 0 and deal_price_thb <= 100000000000)),
  completed_on date,
  evidence_paths text[] not null default '{}' check (cardinality(evidence_paths) <= 6),
  closing_note text check (closing_note is null or length(closing_note) <= 500),
  buyer_confirmed_at timestamptz,
  -- ตอนตรวจ/ออกใบแจ้ง
  commission_thb numeric(14, 2) check (commission_thb is null or commission_thb >= 0),
  vat_thb numeric(14, 2) check (vat_thb is null or vat_thb >= 0),
  platform_thb numeric(14, 2) check (platform_thb is null or platform_thb >= 0),
  agent_share_thb numeric(14, 2) check (agent_share_thb is null or agent_share_thb >= 0),
  payment_id uuid references public.payments (id) on delete set null,
  reviewed_by uuid, reviewed_at timestamptz,
  review_note text check (review_note is null or length(review_note) <= 300),
  cancel_reason text check (cancel_reason is null or length(cancel_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint deals_not_self_ck check (owner_id <> buyer_id),
  -- ของที่ยังไม่ตรวจต้องเป็น "รอตรวจ" จริง: ออกใบแจ้ง/ชำระได้ต่อเมื่อมีผู้ตรวจ + เวลา + หลักฐาน
  constraint deals_invoiced_ck check (status not in ('invoiced', 'paid') or (reviewed_by is not null and reviewed_at is not null and commission_thb is not null and cardinality(evidence_paths) >= 1 and completed_on is not null and deal_price_thb is not null)),
  constraint deals_review_ck check (status <> 'review' or (cardinality(evidence_paths) >= 1 and completed_on is not null and deal_price_thb is not null))
);
create index if not exists deals_owner_idx on public.deals (owner_id, status, created_at desc);
create index if not exists deals_buyer_idx on public.deals (buyer_id, created_at desc);
create index if not exists deals_status_idx on public.deals (status, created_at);
-- หนึ่งประกาศ/ผู้ซื้อ มีดีลที่ยังเปิดอยู่ได้ครั้งละหนึ่ง
create unique index if not exists deals_one_active_idx on public.deals (listing_id, buyer_id) where status in ('open', 'review', 'invoiced');

-- ───────────────────────── หลักฐานดีล (bucket ส่วนตัว — เข้าถึงผ่าน server เท่านั้น) ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('deal-evidence', 'deal-evidence', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ───────────────────────── RLS ─────────────────────────
do $$ declare t text; begin
  foreach t in array array['deal_settings', 'listing_commissions', 'deals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant select on public.listing_commissions, public.deals to authenticated;
grant select on public.deal_settings to authenticated;

drop policy if exists listing_commissions_select on public.listing_commissions;
create policy listing_commissions_select on public.listing_commissions for select to authenticated
  using (owner_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists deals_select on public.deals;
create policy deals_select on public.deals for select to authenticated
  using (owner_id = (select auth.uid()) or buyer_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists deal_settings_select on public.deal_settings;
create policy deal_settings_select on public.deal_settings for select to authenticated using (true);

-- ───────────────────────── trigger: updated_at + audit ─────────────────────────
do $$ declare t text; begin
  foreach t in array array['deal_settings', 'listing_commissions', 'deals'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;
drop trigger if exists deals_audit on public.deals;
create trigger deals_audit after insert or update on public.deals
  for each row execute function public.audit_row_change('status,commission_thb,deal_price_thb,reviewed_by,payment_id', 'updated_at');
drop trigger if exists listing_commissions_audit on public.listing_commissions;
create trigger listing_commissions_audit after insert or update on public.listing_commissions
  for each row execute function public.audit_row_change('kind,value,tail_days,status', 'updated_at');
drop trigger if exists deal_settings_audit on public.deal_settings;
create trigger deal_settings_audit after update on public.deal_settings
  for each row execute function public.audit_row_change('sale_pct_max,rent_months_max,tail_days_default,agent_platform_share_pct,vat_pct', 'updated_at,updated_by');

-- ───────────────────────── flag: deals ปิดเป็นค่าเริ่มต้น (parseFlags ถือว่าไม่มี = เปิด จึงต้องเขียน false) ─────────────────────────
update public.platform_settings set flags = flags || '{"deals": false}'::jsonb where id = 1 and not (flags ? 'deals');
