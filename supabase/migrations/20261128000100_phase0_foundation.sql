-- NSpace.live — Phase 0 foundation
-- profiles · admins · platform_settings · audit_log (append-only + switches gate) · brand-assets bucket
-- ทุกตารางเปิด RLS; ตารางที่ client ไม่ควรแตะ = revoke ทั้งหมด (service role เท่านั้น)

-- ───────────────────────── profiles ─────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or length(display_name) <= 80),
  avatar_url text check (avatar_url is null or length(avatar_url) <= 500),
  lang text not null default 'th' check (lang in ('th', 'en')),
  roles text[] not null default '{}',
  active_role text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_roles_valid check (roles <@ array['customer','owner','agent','staff']::text[]),
  constraint profiles_active_role_valid check (active_role is null or active_role = any (roles))
);

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ผู้ใช้แก้ได้เฉพาะคอลัมน์ทั่วไป — roles/active_role ผ่าน RPC (เฟส 1) เท่านั้น
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url, lang) on public.profiles to authenticated;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- สร้างโปรไฟล์อัตโนมัติเมื่อมีผู้ใช้ใหม่ (ทุกเส้นทาง: อีเมล, Google, SSO)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 80),
    left(coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'), 500)
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── admins ─────────────────────────
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  granted_by uuid,
  granted_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = uid)
$$;
revoke all on function public.is_admin(uuid) from public, anon;
grant execute on function public.is_admin(uuid) to authenticated, service_role;

-- ───────────────────────── platform_settings ─────────────────────────
create table if not exists public.platform_settings (
  id smallint primary key default 1 check (id = 1),
  brand jsonb not null default '{}' check (jsonb_typeof(brand) = 'object'),
  flags jsonb not null default '{}' check (jsonb_typeof(flags) = 'object'),
  audit_enabled boolean not null default true,
  audit_off_groups text not null default '' check (audit_off_groups ~ '^([a-z][a-z0-9_]*(,[a-z][a-z0-9_]*)*)?$'),
  owner_emails text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.platform_settings (id) values (1) on conflict (id) do nothing;
alter table public.platform_settings enable row level security;
revoke all on public.platform_settings from anon, authenticated;

drop trigger if exists platform_settings_touch on public.platform_settings;
create trigger platform_settings_touch before update on public.platform_settings
  for each row execute function public.touch_updated_at();

-- ───────────────────────── audit_log ─────────────────────────
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  source text not null default 'app' check (source in ('app', 'db')),
  actor_id uuid,
  actor_role text check (actor_role in ('admin', 'staff', 'agent', 'owner', 'customer', 'system')),
  action text not null check (length(action) between 3 and 120 and action ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$'),
  entity text not null check (length(entity) between 1 and 80),
  entity_id text check (entity_id is null or length(entity_id) <= 120),
  detail jsonb not null default '{}' check (jsonb_typeof(detail) = 'object' and pg_column_size(detail) <= 4096)
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);
create index if not exists audit_log_actor_idx on public.audit_log (actor_id, at desc);
create index if not exists audit_log_entity_idx on public.audit_log (entity, entity_id, at desc);
create index if not exists audit_log_action_idx on public.audit_log (action text_pattern_ops, at desc);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;

create table if not exists public.audit_purges (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid not null,
  before_at timestamptz not null,
  rows_deleted bigint not null
);
alter table public.audit_purges enable row level security;
revoke all on public.audit_purges from anon, authenticated;

-- append-only: ห้าม UPDATE / DELETE / TRUNCATE (DELETE ได้เฉพาะภายใน admin_purge_audit)
create or replace function public.audit_log_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and current_setting('nspace.audit_purge', true) = 'on' then
    return old;
  end if;
  raise exception 'audit_log is append-only' using errcode = '42501';
end $$;

drop trigger if exists audit_log_no_update on public.audit_log;
create trigger audit_log_no_update before update on public.audit_log
  for each row execute function public.audit_log_immutable();
drop trigger if exists audit_log_no_delete on public.audit_log;
create trigger audit_log_no_delete before delete on public.audit_log
  for each row execute function public.audit_log_immutable();
drop trigger if exists audit_log_no_truncate on public.audit_log;
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function public.audit_log_immutable();

drop trigger if exists audit_purges_no_update on public.audit_purges;
create trigger audit_purges_no_update before update or delete on public.audit_purges
  for each row execute function public.audit_log_immutable();

-- ประตูเดียวของสวิตช์บันทึก (ใช้กับทั้ง app และ trigger) — กลุ่ม 'audit' บันทึกเสมอ
create or replace function public.audit_log_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  grp text;
begin
  grp := case when new.source = 'db' then 'db' else split_part(new.action, '.', 1) end;
  if grp = 'audit' then return new; end if;
  select audit_enabled, audit_off_groups into s from public.platform_settings where id = 1;
  if not found then return new; end if;               -- อ่านตั้งค่าไม่ได้ = บันทึกต่อ
  if not s.audit_enabled then return null; end if;
  if grp = any (string_to_array(s.audit_off_groups, ',')) then return null; end if;
  return new;
end $$;

drop trigger if exists audit_log_gate on public.audit_log;
create trigger audit_log_gate before insert on public.audit_log
  for each row execute function public.audit_log_gate();

-- trigger ฝั่งฐานข้อมูล: tg_argv[0] = คอลัมน์ที่คัดลอกค่าได้ (comma), tg_argv[1] = คอลัมน์ที่ข้าม
create or replace function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  allowed text[] := string_to_array(coalesce(tg_argv[0], ''), ',');
  ignored text[] := string_to_array(coalesce(tg_argv[1], ''), ',');
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}'::jsonb end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}'::jsonb end;
  changed text[] := '{}';
  before jsonb := '{}';
  after jsonb := '{}';
  k text;
  rid text;
begin
  for k in select jsonb_object_keys(o || n) loop
    if k = any (ignored) then continue; end if;
    if (o -> k) is distinct from (n -> k) then
      changed := changed || k;
      if k = any (allowed) then
        before := before || jsonb_build_object(k, o -> k);
        after := after || jsonb_build_object(k, n -> k);
      end if;
    end if;
  end loop;
  if tg_op = 'UPDATE' and cardinality(changed) = 0 then return null; end if;
  rid := coalesce(n ->> 'id', o ->> 'id', n ->> 'user_id', o ->> 'user_id');
  insert into public.audit_log (source, actor_id, actor_role, action, entity, entity_id, detail)
  values ('db', (select auth.uid()), null, 'db.' || tg_table_name || '.' || lower(tg_op), tg_table_name, rid,
          jsonb_build_object('changed', to_jsonb(changed[1:30]), 'before', before, 'after', after));
  return null;
exception when others then
  raise warning 'audit_row_change failed: %', sqlerrm;   -- ห้ามทำให้งานหลักล้ม
  return null;
end $$;

drop trigger if exists audit_admins on public.admins;
create trigger audit_admins after insert or update or delete on public.admins
  for each row execute function public.audit_row_change('user_id,granted_by', '');

drop trigger if exists audit_platform_settings on public.platform_settings;
create trigger audit_platform_settings after update on public.platform_settings
  for each row execute function public.audit_row_change('audit_enabled,audit_off_groups', 'updated_at');

-- ลบบันทึกเก่ากว่า 4 ปีเท่านั้น (คนทำต้องเป็นแอดมิน) + บันทึกการลบไว้ตลอดไป
create or replace function public.admin_purge_audit(actor uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare cutoff timestamptz := now() - interval '4 years'; n bigint;
begin
  if not public.is_admin(actor) then raise exception 'not admin' using errcode = '42501'; end if;
  perform set_config('nspace.audit_purge', 'on', true);
  delete from public.audit_log where at < cutoff;
  get diagnostics n = row_count;
  perform set_config('nspace.audit_purge', 'off', true);
  insert into public.audit_purges (actor_id, before_at, rows_deleted) values (actor, cutoff, n);
  insert into public.audit_log (actor_id, actor_role, action, entity, detail)
  values (actor, 'admin', 'audit.purge', 'audit_log', jsonb_build_object('rows', n, 'before', cutoff));
  return n;
end $$;
revoke all on function public.admin_purge_audit(uuid) from public, anon, authenticated;

-- ───────────────────────── admin grant / revoke ─────────────────────────
create or replace function public.grant_admin(actor uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin(actor) then raise exception 'not admin' using errcode = '42501'; end if;
  insert into public.admins (user_id, granted_by) values (target, actor) on conflict (user_id) do nothing;
end $$;

create or replace function public.revoke_admin(actor uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare target_email text; owners text[];
begin
  if not public.is_admin(actor) then raise exception 'not admin' using errcode = '42501'; end if;
  if actor = target then raise exception 'cannot revoke self' using errcode = '42501'; end if;
  select lower(email) into target_email from auth.users where id = target;
  select owner_emails into owners from public.platform_settings where id = 1;
  if target_email = any (select lower(x) from unnest(coalesce(owners, '{}')) x) then
    raise exception 'owner account is protected' using errcode = '42501';
  end if;
  if (select count(*) from public.admins) <= 1 then raise exception 'last admin' using errcode = '42501'; end if;
  delete from public.admins where user_id = target;
end $$;
revoke all on function public.grant_admin(uuid, uuid) from public, anon, authenticated;
revoke all on function public.revoke_admin(uuid, uuid) from public, anon, authenticated;

-- ───────────────────────── storage: brand-assets (private) ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-assets', 'brand-assets', false, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ───────────────────────── grants ─────────────────────────
-- โปรเจกต์ใหม่ของ Supabase ไม่ grant ตารางใน public ให้ role ใด ๆ อัตโนมัติ → ระบุชัดเจน
grant usage on schema public to anon, authenticated, service_role;
grant all on public.profiles, public.admins, public.platform_settings, public.audit_log, public.audit_purges to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.grant_admin(uuid, uuid), public.revoke_admin(uuid, uuid), public.admin_purge_audit(uuid) to service_role;
