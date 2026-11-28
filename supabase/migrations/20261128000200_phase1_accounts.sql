-- NSpace.live — Phase 1: บัญชีผู้ใช้
-- consents (PDPA) · aivora_links (SSO) · RPC บทบาท (บังคับที่ฐานข้อมูล ไม่ใช่แค่หน้าจอ) · user_id_by_email

-- ───────────────────────── consents (append-only: สถานะปัจจุบัน = แถวล่าสุดต่อ purpose) ─────────────────────────
create table if not exists public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  purpose text not null check (purpose in ('terms', 'privacy', 'marketing', 'feng_shui_profile', 'line_notify')),
  version text not null check (length(version) between 1 and 20),
  granted boolean not null,
  at timestamptz not null default now()
);
create index if not exists consents_user_idx on public.consents (user_id, purpose, at desc);
alter table public.consents enable row level security;
revoke all on public.consents from anon, authenticated;
grant select on public.consents to authenticated;

drop policy if exists consents_select_own on public.consents;
create policy consents_select_own on public.consents
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.consents_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- ลบได้เฉพาะตอนลบบัญชี (cascade จาก auth.users)
  if tg_op = 'DELETE' then return old; end if;
  raise exception 'consents are append-only' using errcode = '42501';
end $$;
drop trigger if exists consents_no_update on public.consents;
create trigger consents_no_update before update on public.consents
  for each row execute function public.consents_immutable();

create or replace function public.record_consent(p_purpose text, p_version text, p_granted boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_purpose not in ('terms', 'privacy', 'marketing', 'feng_shui_profile', 'line_notify') then
    raise exception 'bad purpose' using errcode = '22023';
  end if;
  if p_purpose in ('terms', 'privacy') and not p_granted then
    raise exception 'terms and privacy cannot be withdrawn (delete the account instead)' using errcode = '22023';
  end if;
  insert into public.consents (user_id, purpose, version, granted) values (uid, p_purpose, left(p_version, 20), p_granted);
end $$;
revoke all on function public.record_consent(text, text, boolean) from public, anon;
grant execute on function public.record_consent(text, text, boolean) to authenticated;

-- ───────────────────────── aivora_links ─────────────────────────
create table if not exists public.aivora_links (
  aivora_user_id text primary key check (length(aivora_user_id) between 1 and 200),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.aivora_links enable row level security;
revoke all on public.aivora_links from anon, authenticated;

-- ───────────────────────── บทบาท: เปลี่ยนได้ทาง RPC เท่านั้น ─────────────────────────
-- ชั้นที่ 1: column grant (สิทธิ์ update ของ authenticated ไม่รวม roles/active_role — ทำไว้แล้วใน phase 0)
-- ชั้นที่ 2: trigger กันซ้ำ แม้มีใครเผลอ grant เพิ่มภายหลัง
create or replace function public.profiles_guard_roles() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.roles is distinct from old.roles or new.active_role is distinct from old.active_role)
     and current_user in ('authenticated', 'anon') then
    raise exception 'roles can only be changed through the role functions' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_roles on public.profiles;
create trigger profiles_guard_roles before update on public.profiles
  for each row execute function public.profiles_guard_roles();

-- เลือกบทบาทครั้งแรก (ครั้งเดียว) — เฉพาะบทบาทที่ไม่ให้สิทธิ์เหนือผู้อื่น
create or replace function public.set_my_roles(p_roles text[], p_active text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  cur text[];
  clean text[];
  act text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select roles into cur from public.profiles where id = uid for update;
  if not found then raise exception 'no profile' using errcode = 'P0002'; end if;
  if cardinality(cur) > 0 then raise exception 'roles already set' using errcode = '42501'; end if;
  select coalesce(array_agg(distinct r order by r), '{}') into clean from unnest(coalesce(p_roles, '{}')) r;
  if cardinality(clean) = 0 or not (clean <@ array['customer', 'owner']::text[]) then
    raise exception 'role not allowed' using errcode = '42501';
  end if;
  act := coalesce(p_active, clean[1]);
  if not (act = any (clean)) then raise exception 'active role not in roles' using errcode = '22023'; end if;
  update public.profiles set roles = clean, active_role = act where id = uid;
end $$;

-- เพิ่มบทบาทที่เลือกเองได้ภายหลัง (เช่น ลูกค้าอยากลงประกาศ → เจ้าของ) — ห้ามเพิ่ม agent/staff
create or replace function public.add_my_role(p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); cur text[];
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_role not in ('customer', 'owner') then raise exception 'role not allowed' using errcode = '42501'; end if;
  select roles into cur from public.profiles where id = uid for update;
  if not found then raise exception 'no profile' using errcode = 'P0002'; end if;
  if cardinality(cur) = 0 then raise exception 'choose roles first' using errcode = '42501'; end if;
  if p_role = any (cur) then return; end if;
  update public.profiles set roles = array_append(roles, p_role) where id = uid;
end $$;

-- สลับบทบาทที่ใช้งานอยู่ (ต้องเป็นบทบาทที่ตัวเองมีแล้ว)
create or replace function public.switch_my_active_role(p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); n int;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  update public.profiles set active_role = p_role where id = uid and p_role = any (roles);
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'role not held' using errcode = '42501'; end if;
end $$;

revoke all on function public.set_my_roles(text[], text), public.add_my_role(text), public.switch_my_active_role(text) from public, anon;
grant execute on function public.set_my_roles(text[], text), public.add_my_role(text), public.switch_my_active_role(text) to authenticated;

-- ───────────────────────── ช่วยแอดมิน ─────────────────────────
create or replace function public.user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1
$$;
revoke all on function public.user_id_by_email(text) from public, anon, authenticated;

-- ───────────────────────── trigger audit บนตารางใหม่ ─────────────────────────
drop trigger if exists audit_profiles_roles on public.profiles;
create trigger audit_profiles_roles after update on public.profiles
  for each row execute function public.audit_row_change('roles,active_role', 'updated_at,display_name,avatar_url,lang');

-- ───────────────────────── grants (โปรเจกต์ใหม่ไม่ grant ให้อัตโนมัติ) ─────────────────────────
grant all on public.consents, public.aivora_links to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.record_consent(text, text, boolean), public.set_my_roles(text[], text),
  public.add_my_role(text), public.switch_my_active_role(text), public.user_id_by_email(text) to service_role;

-- ตั้งค่ารหัสผ่านขั้นต่ำให้ตรงกับหน้าเว็บ (8 ตัวอักษร) ทำที่ Auth config ไม่ใช่ SQL
