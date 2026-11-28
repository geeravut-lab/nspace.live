-- NSpace.live — Phase 5: Live sync · การแจ้งเตือน + LINE · กฎอัตโนมัติ · Reverse Matching
-- ตารางภายใน (คิว LINE, ตั้งค่า, ลิงก์ LINE, กฎ) เป็น service role เท่านั้น — ไม่มี policy = client อ่านไม่ได้เลย

-- ───────────────────────── Live sync (ping ไม่มีข้อมูล) ─────────────────────────
create or replace function public.live_ping(p_topic text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'ping', p_topic, true);
exception when others then null;   -- ห้ามทำให้การเขียนล้ม / ฐานข้อมูลที่ไม่มี Realtime ก็ไม่ทำอะไร
end $$;
revoke all on function public.live_ping(text) from public, anon, authenticated;
grant execute on function public.live_ping(text) to service_role;

-- แจ้งเตือนใหม่/อ่านแล้ว → ปลุกหน้าของเจ้าของ
create or replace function public.live_notifications() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform public.live_ping('u:' || new.user_id::text); return null; end $$;

-- ข้อความแชตใหม่ → ปลุกทั้งสองฝ่าย
create or replace function public.live_messages() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  select buyer_id, owner_id into c from public.conversations where id = new.conversation_id;
  if found then
    perform public.live_ping('u:' || c.buyer_id::text);
    perform public.live_ping('u:' || c.owner_id::text);
  end if;
  return null;
end $$;

-- ───────────────────────── notifications: dedupe + ภาษา/หมวด ─────────────────────────
alter table public.notifications add column if not exists dedupe_key text check (dedupe_key is null or length(dedupe_key) <= 120);
alter table public.notifications add column if not exists category text not null default 'transactional' check (category in ('transactional', 'reminder', 'marketing'));
create unique index if not exists notifications_dedupe_uidx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

drop trigger if exists live_notifications on public.notifications;
create trigger live_notifications after insert or update of read_at on public.notifications for each row execute function public.live_notifications();
drop trigger if exists live_messages on public.messages;
create trigger live_messages after insert on public.messages for each row execute function public.live_messages();

-- ใครฟัง topic ไหนได้ ตัดสินที่ฐานข้อมูล: ของตัวเอง `u:<uid>` และ `admin` เฉพาะแอดมิน/ทีมงาน
do $$ begin
  if to_regclass('realtime.messages') is not null then
    drop policy if exists live_signals_listen on realtime.messages;
    create policy live_signals_listen on realtime.messages for select to authenticated using (
      realtime.messages.extension = 'broadcast' and (
        (select realtime.topic()) = 'u:' || (select auth.uid())::text
        or ((select realtime.topic()) = 'admin' and (select public.is_staff_me()))
      )
    );
  end if;
end $$;

-- ───────────────────────── ค่าตั้งของผู้ใช้ + คิว LINE ─────────────────────────
create table if not exists public.notification_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  line_transactional boolean not null default true,    -- ข้อความบริการ (เริ่มเปิดเมื่อผูก LINE)
  line_reminders boolean not null default false,       -- เตือน/แนะนำ (ต้องเลือกเปิดเอง)
  updated_at timestamptz not null default now()
);
alter table public.notification_prefs enable row level security;
revoke all on public.notification_prefs from anon, authenticated;
grant select on public.notification_prefs to authenticated;
grant insert (user_id, line_transactional, line_reminders), update (line_transactional, line_reminders) on public.notification_prefs to authenticated;
drop policy if exists prefs_select on public.notification_prefs;
create policy prefs_select on public.notification_prefs for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists prefs_insert on public.notification_prefs;
create policy prefs_insert on public.notification_prefs for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists prefs_update on public.notification_prefs;
create policy prefs_update on public.notification_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table if not exists public.notification_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{2,40}$'),
  title text not null check (length(title) <= 200),
  body text not null default '' check (length(body) <= 1000),
  href text check (href is null or (href ~ '^/[A-Za-z0-9/_\-?=&.%]*$' and length(href) <= 200)),
  image_url text check (image_url is null or (image_url ~ '^https://' and length(image_url) <= 400)),
  category text not null default 'transactional' check (category in ('transactional', 'reminder', 'marketing')),
  urgent boolean not null default false,
  status text not null default 'queued' check (status in ('queued', 'sent', 'skipped', 'blocked', 'failed', 'expired')),
  attempts smallint not null default 0,
  last_error text check (last_error is null or length(last_error) <= 200),
  dedupe_key text check (dedupe_key is null or length(dedupe_key) <= 120),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create unique index if not exists queue_dedupe_uidx on public.notification_queue (user_id, dedupe_key) where dedupe_key is not null;
create index if not exists queue_due_idx on public.notification_queue (created_at) where status = 'queued';
create index if not exists queue_sent_idx on public.notification_queue (sent_at) where status = 'sent';
alter table public.notification_queue enable row level security;
revoke all on public.notification_queue from anon, authenticated;

create table if not exists public.notification_settings (
  id smallint primary key default 1 check (id = 1),
  line_monthly_cap integer not null default 200 check (line_monthly_cap between 0 and 1000000),
  line_reserve integer not null default 20 check (line_reserve >= 0),
  halted_until timestamptz,
  halted_reason text check (halted_reason is null or length(halted_reason) <= 200),
  updated_at timestamptz not null default now(),
  constraint reserve_le_cap check (line_reserve <= line_monthly_cap)
);
insert into public.notification_settings (id) values (1) on conflict (id) do nothing;
alter table public.notification_settings enable row level security;
revoke all on public.notification_settings from anon, authenticated;

-- ข้อมูลรับรอง LINE (เข้ารหัสด้วย PII_ENC_KEY) — ห้าม client อ่าน
create table if not exists public.line_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default false,
  basic_id text check (basic_id is null or basic_id ~ '^@?[A-Za-z0-9._-]{3,40}$'),
  channel_secret_enc text check (channel_secret_enc is null or length(channel_secret_enc) <= 2000),
  access_token_enc text check (access_token_enc is null or length(access_token_enc) <= 4000),
  updated_at timestamptz not null default now()
);
insert into public.line_settings (id) values (1) on conflict (id) do nothing;
alter table public.line_settings enable row level security;
revoke all on public.line_settings from anon, authenticated;

-- ผูกบัญชี LINE (รหัสครั้งเดียวส่งเข้า OA) — เก็บแค่ HMAC ของรหัส
create table if not exists public.line_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  line_user_id text unique check (line_user_id is null or length(line_user_id) <= 64),
  status text not null default 'pending' check (status in ('pending', 'active', 'stopped')),
  code_hash text,
  code_expires_at timestamptz,
  attempts smallint not null default 0,
  last_error text check (last_error is null or length(last_error) <= 200),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint active_has_line_id check (status <> 'active' or line_user_id is not null)
);
create index if not exists line_links_code_idx on public.line_links (code_hash) where status = 'pending';
alter table public.line_links enable row level security;
revoke all on public.line_links from anon, authenticated;

create table if not exists public.line_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete cascade,
  event text not null check (length(event) <= 40),
  detail text check (detail is null or length(detail) <= 200)
);
create index if not exists line_log_at_idx on public.line_log (at desc);
alter table public.line_log enable row level security;
revoke all on public.line_log from anon, authenticated;

-- ───────────────────────── กฎอัตโนมัติ + รอบ tick ─────────────────────────
create table if not exists public.automation_rules (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  title text not null,
  description text not null default '',
  enabled boolean not null default true,
  params jsonb not null default '{}' check (jsonb_typeof(params) = 'object'),
  sort_order integer not null default 100,
  last_run_at timestamptz,
  last_count integer,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.automation_rules enable row level security;
revoke all on public.automation_rules from anon, authenticated;
insert into public.automation_rules (key, title, description, enabled, params, sort_order) values
  ('listing_freshness', 'ความสดของประกาศ', 'เตือนเจ้าของยืนยันว่าประกาศยังว่าง เมื่อไม่ได้ยืนยันเกินกี่วัน และตั้งหมดอายุเมื่อเกินกี่วัน', true, '{"remind_days": 75, "expire_days": 120}', 10),
  ('viewing_reminder', 'เตือนนัดชม', 'เตือนผู้ขอและเจ้าของก่อนนัดชมที่ยืนยันแล้วล่วงหน้ากี่ชั่วโมง', true, '{"hours_before": 24}', 20),
  ('new_listing_match', 'ทรัพย์ใหม่ตรงความต้องการ', 'แจ้งผู้ซื้อที่เปิด Reverse Matching เมื่อมีทรัพย์ใหม่ที่ตรงเงื่อนไข (ไม่เกินกี่ชิ้นต่อคนต่อรอบ)', true, '{"max_per_user": 3, "lookback_hours": 24}', 30),
  ('price_drop', 'ราคาลด', 'แจ้งผู้ที่บันทึกทรัพย์ไว้เมื่อราคาลดตั้งแต่กี่เปอร์เซ็นต์ขึ้นไปภายในกี่ชั่วโมง', true, '{"min_pct": 3, "lookback_hours": 24}', 40),
  ('lead_stale', 'ลีดค้าง', 'เตือนเจ้าของเมื่อลีดสถานะใหม่/ติดต่อแล้วไม่ถูกอัปเดตเกินกี่วัน', true, '{"days": 3}', 50),
  ('queue_expire', 'หมดอายุข้อความ LINE ที่ค้างคิว', 'ข้อความที่ค้างคิวเกินกี่ชั่วโมงถือว่าเลยเวลา ไม่ส่ง', true, '{"hours": 24}', 90),
  ('cleanup_old', 'ล้างข้อมูลเก่า', 'ลบแจ้งเตือนที่อ่านแล้วและคิวที่ส่งแล้วเมื่อเก่าเกินกี่วัน', true, '{"days": 90}', 95)
on conflict (key) do nothing;

create table if not exists public.cron_ticks (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  summary jsonb not null default '{}'
);
create index if not exists cron_ticks_started_idx on public.cron_ticks (started_at desc);
alter table public.cron_ticks enable row level security;
revoke all on public.cron_ticks from anon, authenticated;

-- ───────────────────────── Reverse Matching ─────────────────────────
create table if not exists public.buyer_wishes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  mode text not null default 'buy' check (mode in ('buy', 'rent')),
  provinces text[] not null default '{}' check (cardinality(provinces) <= 10),
  property_types text[] not null default '{}' check (cardinality(property_types) <= 13),
  max_price_thb numeric(14,2) check (max_price_thb is null or (max_price_thb > 0 and max_price_thb < 100000000000)),
  min_bedrooms smallint check (min_bedrooms is null or min_bedrooms between 0 and 20),
  min_match smallint check (min_match is null or min_match between 0 and 100),
  consented_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.buyer_wishes enable row level security;
revoke all on public.buyer_wishes from anon, authenticated;
grant select on public.buyer_wishes to authenticated;
drop policy if exists wishes_select on public.buyer_wishes;
create policy wishes_select on public.buyer_wishes for select to authenticated using (user_id = (select auth.uid()));

create table if not exists public.reverse_offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'sent' check (status in ('sent', 'dismissed', 'blocked')),
  created_at timestamptz not null default now(),
  unique (listing_id, buyer_id)
);
create index if not exists reverse_offers_buyer_idx on public.reverse_offers (buyer_id, created_at desc);
create index if not exists reverse_offers_owner_idx on public.reverse_offers (owner_id, created_at desc);
alter table public.reverse_offers enable row level security;
revoke all on public.reverse_offers from anon, authenticated;
grant select on public.reverse_offers to authenticated;
-- ผู้ซื้อเห็นข้อเสนอที่ส่งถึงตัวเอง; เจ้าของเห็น "จำนวน" ผ่าน server เท่านั้น (ไม่เปิดแถวให้เจ้าของ → ไม่รู้ว่าผู้ซื้อคือใคร)
drop policy if exists reverse_select on public.reverse_offers;
create policy reverse_select on public.reverse_offers for select to authenticated using (buyer_id = (select auth.uid()));

-- ───────────────────────── triggers / grants ─────────────────────────
do $$ declare t text; begin
  foreach t in array array['notification_prefs', 'notification_settings', 'line_settings', 'automation_rules', 'buyer_wishes'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

drop trigger if exists audit_automation_rules on public.automation_rules;
create trigger audit_automation_rules after update on public.automation_rules for each row execute function public.audit_row_change('enabled,params', 'updated_at,last_run_at,last_count,updated_by');

grant all on public.notification_prefs, public.notification_queue, public.notification_settings, public.line_settings, public.line_links, public.line_log,
  public.automation_rules, public.cron_ticks, public.buyer_wishes, public.reverse_offers to service_role;
grant usage, select on all sequences in schema public to service_role;
