-- NSpace.live — Phase 3: ฮวงจุ้ย + Match Score
-- ข้อมูลฮวงจุ้ยของทรัพย์เก็บในตาราง listings (อ่านตามสิทธิ์เดียวกับประกาศ)
-- ข้อมูลส่วนบุคคลของผู้ซื้อ (วันเกิด/ครอบครัว) เข้ารหัส AES-256-GCM ที่ฝั่งเซิร์ฟเวอร์ (PII_ENC_KEY) — client อ่านตรงไม่ได้เลย

alter table public.listings
  add column if not exists land_shape text check (land_shape is null or land_shape in
    ('square','rectangle','rectangle_wide','money_bag','cut_tail','triangle','l_shape','irregular','flag','round_oval')),
  add column if not exists fs_flags text[] not null default '{}' check (cardinality(fs_flags) <= 100),
  add column if not exists fs_flags_remedied text[] not null default '{}' check (cardinality(fs_flags_remedied) <= 100),
  add column if not exists facing_source text check (facing_source is null or facing_source in ('door','balcony','road','user','compass'));

-- โปรไฟล์ผู้ซื้อ (ทั้งก้อนเข้ารหัส: วันเกิด เพศ สมาชิกครอบครัว ความต้องการ)
create table if not exists public.buyer_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload_enc text not null check (length(payload_enc) <= 20000),
  key_version smallint not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.buyer_profiles enable row level security;
revoke all on public.buyer_profiles from anon, authenticated;
drop trigger if exists buyer_profiles_touch on public.buyer_profiles;
create trigger buyer_profiles_touch before update on public.buyer_profiles for each row execute function public.touch_updated_at();

-- ตั้งค่าผู้ให้บริการฮวงจุ้ยภายนอก (แถวเดียว) — API key เก็บแบบเข้ารหัส ห้าม client อ่าน
create table if not exists public.feng_shui_provider (
  id smallint primary key default 1 check (id = 1),
  provider text not null default 'builtin' check (provider in ('builtin', 'roxyapi', 'generic')),
  mode text not null default 'off' check (mode in ('off', 'primary', 'compare')),
  endpoint text check (endpoint is null or (endpoint ~ '^https://[a-z0-9.-]+(/[^ ]*)?$' and length(endpoint) <= 300)),
  key_enc text check (key_enc is null or length(key_enc) <= 2000),
  daily_quota_per_user smallint not null default 20 check (daily_quota_per_user between 0 and 1000),
  cache_hours smallint not null default 168 check (cache_hours between 1 and 8760),
  updated_at timestamptz not null default now()
);
insert into public.feng_shui_provider (id) values (1) on conflict (id) do nothing;
alter table public.feng_shui_provider enable row level security;
revoke all on public.feng_shui_provider from anon, authenticated;
drop trigger if exists feng_shui_provider_touch on public.feng_shui_provider;
create trigger feng_shui_provider_touch before update on public.feng_shui_provider for each row execute function public.touch_updated_at();

-- แคชผลจากผู้ให้บริการภายนอก
create table if not exists public.feng_shui_cache (
  listing_id uuid not null references public.listings (id) on delete cascade,
  subject_key text not null check (length(subject_key) <= 64),
  provider text not null,
  input_hash text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (listing_id, subject_key, provider)
);
alter table public.feng_shui_cache enable row level security;
revoke all on public.feng_shui_cache from anon, authenticated;

-- โควตาเรียก API ภายนอกต่อผู้ใช้ต่อวัน
create table if not exists public.feng_shui_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  n integer not null default 0,
  primary key (user_id, day)
);
alter table public.feng_shui_usage enable row level security;
revoke all on public.feng_shui_usage from anon, authenticated;

create or replace function public.feng_shui_bump_usage(p_user uuid, p_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare cur integer;
begin
  insert into public.feng_shui_usage (user_id, day, n) values (p_user, current_date, 0) on conflict (user_id, day) do nothing;
  update public.feng_shui_usage set n = n + 1 where user_id = p_user and day = current_date and n < p_limit returning n into cur;
  return cur is not null;
end $$;
revoke all on function public.feng_shui_bump_usage(uuid, integer) from public, anon, authenticated;
grant execute on function public.feng_shui_bump_usage(uuid, integer) to service_role;

grant all on public.buyer_profiles, public.feng_shui_provider, public.feng_shui_cache, public.feng_shui_usage to service_role;
