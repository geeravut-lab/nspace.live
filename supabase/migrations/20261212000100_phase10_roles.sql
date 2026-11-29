-- เฟส 10: บทบาท "ผู้ลงทุน" (เลือกเองได้) และ "ซินแส" (ต้องให้แอดมินอนุมัติใบสมัคร) + เมนูตามบทบาทที่เลือกอยู่
-- ทนช่วง migration: แถวเดิมไม่กระทบ (บทบาทเดิมยังอยู่ใน allow-list)

alter table public.profiles drop constraint if exists profiles_roles_valid;
alter table public.profiles add constraint profiles_roles_valid
  check (roles <@ array['customer','owner','investor','agent','expert','staff']::text[]);

-- ตั้งบทบาทครั้งแรก: เลือกเองได้เฉพาะ customer / owner / investor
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
  if cardinality(clean) = 0 or not (clean <@ array['customer', 'owner', 'investor']::text[]) then
    raise exception 'role not allowed' using errcode = '42501';
  end if;
  act := coalesce(p_active, clean[1]);
  if not (act = any (clean)) then raise exception 'active role not in roles' using errcode = '22023'; end if;
  update public.profiles set roles = clean, active_role = act where id = uid;
end $$;

create or replace function public.add_my_role(p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); cur text[];
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_role not in ('customer', 'owner', 'investor') then raise exception 'role not allowed' using errcode = '42501'; end if;
  select roles into cur from public.profiles where id = uid for update;
  if not found then raise exception 'no profile' using errcode = 'P0002'; end if;
  if cardinality(cur) = 0 then raise exception 'choose roles first' using errcode = '42501'; end if;
  if p_role = any (cur) then return; end if;
  update public.profiles set roles = array_append(roles, p_role) where id = uid;
end $$;

revoke all on function public.set_my_roles(text[], text), public.add_my_role(text) from public, anon;
grant execute on function public.set_my_roles(text[], text), public.add_my_role(text) to authenticated, service_role;

-- ซินแสที่อนุมัติแล้วอยู่ก่อนหน้านี้ → ได้บทบาท expert (การอนุมัติครั้งต่อไปทำที่แอป)
update public.profiles p
   set roles = array_append(p.roles, 'expert')
 where exists (select 1 from public.experts e where e.user_id = p.id and e.status = 'approved')
   and not ('expert' = any (p.roles))
   and cardinality(p.roles) > 0;
