-- NSpace.live — Phase 6: AI · วิเคราะห์ผังห้อง/แผนที่ · TAKRA/ไลฟ์
-- ตารางภายใน (ตั้งค่า AI, key เข้ารหัส, เหตุการณ์, prompt) เป็น service role เท่านั้น

create table if not exists public.ai_settings (
  id smallint primary key default 1 check (id = 1),
  route_overrides jsonb not null default '{}' check (jsonb_typeof(route_overrides) = 'object'),
  model_overrides jsonb not null default '{}' check (jsonb_typeof(model_overrides) = 'object'),
  keys_enc jsonb not null default '{}' check (jsonb_typeof(keys_enc) = 'object' and pg_column_size(keys_enc) <= 8192),
  daily_limit_per_user smallint not null default 30 check (daily_limit_per_user between 0 and 1000),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.ai_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.ai_events (
  id bigint generated always as identity primary key,
  provider text not null,
  task text not null,
  status text not null check (status in ('fallback', 'error')),
  error_code text check (error_code is null or length(error_code) <= 64),
  message text check (message is null or length(message) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists ai_events_created_idx on public.ai_events (created_at desc);

-- คำสั่งเพิ่มของแอดมิน: insert-only (ข้อความปัจจุบัน = แถวล่าสุดของ task นั้น; body ว่าง = ไม่มีคำสั่งเพิ่ม)
create table if not exists public.ai_prompt_versions (
  id bigint generated always as identity primary key,
  task text not null check (task ~ '^[a-z_]{2,40}$'),
  body text not null default '' check (length(body) <= 1500),
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists ai_prompt_task_idx on public.ai_prompt_versions (task, id desc);
drop trigger if exists ai_prompt_append_only on public.ai_prompt_versions;
create trigger ai_prompt_append_only before update or delete on public.ai_prompt_versions for each row execute function public.append_only();

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  n integer not null default 0,
  primary key (user_id, day)
);
create or replace function public.ai_bump_usage(p_user uuid, p_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare cur integer;
begin
  insert into public.ai_usage (user_id, day, n) values (p_user, current_date, 0) on conflict (user_id, day) do nothing;
  update public.ai_usage set n = n + 1 where user_id = p_user and day = current_date and n < p_limit returning n into cur;
  return cur is not null;
end $$;
revoke all on function public.ai_bump_usage(uuid, integer) from public, anon, authenticated;
grant execute on function public.ai_bump_usage(uuid, integer) to service_role;

create table if not exists public.ai_cache (
  key text primary key check (length(key) <= 80),
  task text not null,
  value jsonb not null check (pg_column_size(value) <= 16384),
  created_at timestamptz not null default now()
);
create index if not exists ai_cache_created_idx on public.ai_cache (created_at);

-- ผลคัดกรอง/วิเคราะห์ผังห้องของประกาศ: เจ้าของ/ทีมงานอ่านได้; เขียนผ่าน server
create table if not exists public.listing_ai (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  screening jsonb check (screening is null or (jsonb_typeof(screening) = 'object' and pg_column_size(screening) <= 8192)),
  screened_at timestamptz,
  floorplan jsonb check (floorplan is null or (jsonb_typeof(floorplan) = 'object' and pg_column_size(floorplan) <= 8192)),
  floorplan_at timestamptz,
  updated_at timestamptz not null default now()
);
-- ข้อเสนอแนะ flag ฮวงจุ้ย (จากผังห้อง/แผนที่) — "รอยืนยัน" จริงจนกว่าเจ้าของยอมรับ
create table if not exists public.fs_suggestions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  flag_id text not null check (length(flag_id) <= 60),
  source text not null check (source in ('floorplan', 'map')),
  evidence text check (evidence is null or length(evidence) <= 200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (listing_id, flag_id, source),
  constraint decided_has_time check (status = 'pending' or decided_at is not null)
);

-- TAKRA / ห้องไลฟ์
create table if not exists public.takra_settings (
  id smallint primary key default 1 check (id = 1),
  mode text not null default 'off' check (mode in ('off', 'embed', 'api')),
  embed_url text check (embed_url is null or (embed_url ~ '^https://[a-z0-9.-]+(/[^ ]*)?$' and length(embed_url) <= 400)),
  api_base text check (api_base is null or (api_base ~ '^https://[a-z0-9.-]+(/[^ ]*)?$' and length(api_base) <= 300)),
  api_key_enc text check (api_key_enc is null or length(api_key_enc) <= 2000),
  fallback_assistant boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.takra_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  host_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(title) between 1 and 140),
  starts_at timestamptz not null,
  platform text not null default 'inapp' check (platform in ('inapp', 'tiktok', 'line', 'facebook')),
  url text check (url is null or (url ~ '^https://' and length(url) <= 300)),
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists live_sessions_start_idx on public.live_sessions (starts_at) where status in ('scheduled', 'live');

create table if not exists public.takra_sync (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts smallint not null default 0,
  last_error text check (last_error is null or length(last_error) <= 200),
  updated_at timestamptz not null default now()
);

-- RLS
alter table public.ai_settings enable row level security;
alter table public.ai_events enable row level security;
alter table public.ai_prompt_versions enable row level security;
alter table public.ai_usage enable row level security;
alter table public.ai_cache enable row level security;
alter table public.listing_ai enable row level security;
alter table public.fs_suggestions enable row level security;
alter table public.takra_settings enable row level security;
alter table public.live_sessions enable row level security;
alter table public.takra_sync enable row level security;
revoke all on public.ai_settings, public.ai_events, public.ai_prompt_versions, public.ai_usage, public.ai_cache, public.listing_ai, public.fs_suggestions,
  public.takra_settings, public.live_sessions, public.takra_sync from anon, authenticated;
grant select on public.listing_ai, public.fs_suggestions to authenticated;
grant select on public.live_sessions to anon, authenticated;

drop policy if exists listing_ai_select on public.listing_ai;
create policy listing_ai_select on public.listing_ai for select to authenticated using (public.listing_is_mine(listing_id) or (select public.is_staff_me()));
drop policy if exists fs_sugg_select on public.fs_suggestions;
create policy fs_sugg_select on public.fs_suggestions for select to authenticated using (public.listing_is_mine(listing_id) or (select public.is_staff_me()));
drop policy if exists live_select on public.live_sessions;
create policy live_select on public.live_sessions for select to anon, authenticated using (
  (status in ('scheduled', 'live') and public.listing_is_public(listing_id)) or host_id = (select auth.uid()) or (select public.is_staff_me())
);

do $$ declare t text; begin
  foreach t in array array['ai_settings', 'takra_settings', 'listing_ai', 'takra_sync'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;
drop trigger if exists audit_ai_settings on public.ai_settings;
create trigger audit_ai_settings after update on public.ai_settings for each row execute function public.audit_row_change('route_overrides,model_overrides,daily_limit_per_user', 'updated_at,updated_by,keys_enc');

grant all on public.ai_settings, public.ai_events, public.ai_prompt_versions, public.ai_usage, public.ai_cache, public.listing_ai, public.fs_suggestions,
  public.takra_settings, public.live_sessions, public.takra_sync to service_role;
grant usage, select on all sequences in schema public to service_role;

-- กฎอัตโนมัติ: ซิงก์ทรัพย์ไป TAKRA (ค่าเริ่มต้นเปิด; ไม่ทำอะไรถ้า TAKRA ไม่ได้ตั้งโหมด api)
insert into public.automation_rules (key, title, description, enabled, params, sort_order) values
  ('takra_sync', 'ซิงก์ทรัพย์ไป TAKRA', 'ส่งข้อมูลทรัพย์ที่เผยแพร่/แก้ไข/เปลี่ยนสถานะให้ TAKRA (ต่อรอบไม่เกินกี่รายการ)', true, '{"limit": 15}', 85)
on conflict (key) do nothing;
