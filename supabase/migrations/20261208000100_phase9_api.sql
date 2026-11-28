-- เฟส 9-B: Feng Shui as a Service — พาร์ตเนอร์ · API key (เก็บแค่ hash) · โควตา/การใช้งาน · ใบแจ้งหนี้รายเดือน
-- ทุกตารางเปิด RLS และไม่เปิดสิทธิ์ให้ anon/authenticated (service role ผ่านเซิร์ฟเวอร์เท่านั้น)

create table if not exists public.api_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 80),
  note text check (note is null or length(note) <= 300),
  status text not null default 'active' check (status in ('active', 'suspended')),
  monthly_quota integer not null default 1000 check (monthly_quota between 0 and 100000000),
  hard_limit integer not null default 2000 check (hard_limit >= 0 and hard_limit <= 100000000),
  base_fee_thb numeric(12, 2) not null default 0 check (base_fee_thb >= 0),
  overage_thb numeric(10, 4) not null default 0 check (overage_thb >= 0),
  rate_per_min integer not null default 60 check (rate_per_min between 1 and 6000),
  allowed_origins text[] not null default '{}' check (cardinality(allowed_origins) <= 20),
  widget_token text not null unique default encode(gen_random_bytes(18), 'hex'),
  brand jsonb not null default '{}'::jsonb check (jsonb_typeof(brand) = 'object' and pg_column_size(brand) <= 2048),
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint partner_limits_ck check (hard_limit >= monthly_quota)
);

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.api_partners (id) on delete cascade,
  label text not null check (length(label) between 1 and 60),
  prefix text not null check (length(prefix) between 8 and 16),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_by uuid, created_at timestamptz not null default now()
);
create index if not exists api_keys_partner_idx on public.api_keys (partner_id);

create table if not exists public.api_usage (
  partner_id uuid not null references public.api_partners (id) on delete cascade,
  month date not null,
  endpoint text not null check (endpoint ~ '^[a-z_]{3,30}$'),
  calls integer not null default 0 check (calls >= 0),
  primary key (partner_id, month, endpoint)
);

create table if not exists public.api_invoices (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.api_partners (id) on delete restrict,
  period date not null,
  calls integer not null check (calls >= 0),
  included integer not null check (included >= 0),
  overage_calls integer not null check (overage_calls >= 0),
  amount_thb numeric(12, 2) not null check (amount_thb >= 0),
  status text not null default 'draft' check (status in ('draft', 'issued', 'paid', 'void')),
  issued_at timestamptz, paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (partner_id, period),
  constraint api_invoice_paid_ck check (status <> 'paid' or paid_at is not null),
  constraint api_invoice_issued_ck check (status not in ('issued', 'paid') or issued_at is not null)
);

-- เพิ่มจำนวนเรียกใช้แบบ atomic และคืนยอดรวมของเดือน; เกิน hard_limit = ไม่นับและคืน allowed=false
create or replace function public.api_bump_usage(p_partner uuid, p_endpoint text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare lim integer; m date := date_trunc('month', (now() at time zone 'Asia/Bangkok'))::date; total integer; mine integer;
begin
  select hard_limit into lim from public.api_partners where id = p_partner and status = 'active';
  if lim is null then return jsonb_build_object('allowed', false, 'reason', 'inactive'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_partner::text, 0));
  select coalesce(sum(calls), 0) into total from public.api_usage where partner_id = p_partner and month = m;
  if total >= lim then return jsonb_build_object('allowed', false, 'reason', 'hard_limit', 'used', total, 'limit', lim); end if;
  insert into public.api_usage (partner_id, month, endpoint, calls) values (p_partner, m, p_endpoint, 1)
    on conflict (partner_id, month, endpoint) do update set calls = public.api_usage.calls + 1 returning calls into mine;
  return jsonb_build_object('allowed', true, 'used', total + 1, 'limit', lim);
end $$;
revoke all on function public.api_bump_usage(uuid, text) from public, anon, authenticated;
grant execute on function public.api_bump_usage(uuid, text) to service_role;

do $$ declare t text; begin
  foreach t in array array['api_partners', 'api_keys', 'api_usage', 'api_invoices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
drop trigger if exists api_partners_touch on public.api_partners;
create trigger api_partners_touch before update on public.api_partners for each row execute function public.touch_updated_at();
drop trigger if exists audit_api_partners on public.api_partners;
create trigger audit_api_partners after insert or update on public.api_partners
  for each row execute function public.audit_row_change('status,monthly_quota,hard_limit,base_fee_thb,overage_thb', 'updated_at,widget_token');
drop trigger if exists audit_api_keys on public.api_keys;
create trigger audit_api_keys after insert or update on public.api_keys
  for each row execute function public.audit_row_change('partner_id,revoked_at', 'last_used_at');
drop trigger if exists audit_api_invoices on public.api_invoices;
create trigger audit_api_invoices after insert or update on public.api_invoices
  for each row execute function public.audit_row_change('partner_id,period,calls,amount_thb,status', '');
