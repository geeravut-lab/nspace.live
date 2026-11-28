-- เฟส 7: Admin Suite — สถิติการใช้งาน (product_events + admin_analytics) · ระงับผู้ใช้ · ให้/ถอนสิทธิ์ staff
-- ทุกตารางเปิด RLS; เขียน/อ่านด้วย service role เท่านั้น

create or replace function public.bangkok_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Bangkok')::date $$;

create table if not exists public.product_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  event text not null check (event ~ '^[a-z][a-z0-9_]{2,39}$'),
  day date not null default public.bangkok_today(),
  detail text check (detail is null or length(detail) <= 40),
  created_at timestamptz not null default now()
);
create index if not exists product_events_day_event_idx on public.product_events (day, event);
create index if not exists product_events_user_idx on public.product_events (user_id, day) where user_id is not null;
create unique index if not exists product_events_active_uniq on public.product_events (user_id, day) where event = 'active';
create unique index if not exists product_events_signup_uniq on public.product_events (user_id) where event = 'signup';
alter table public.product_events enable row level security;
revoke all on public.product_events from anon, authenticated;
grant all on public.product_events to service_role;
grant usage, select on sequence public.product_events_id_seq to service_role;

-- ตัวเลขทั้งหน้าแดชบอร์ดในการเรียกเดียว
create or replace function public.admin_analytics(p_days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d integer := least(greatest(coalesce(p_days, 30), 1), 365);
  today date := public.bangkok_today();
begin
  return jsonb_build_object(
    'days', d,
    'dau', (select count(distinct user_id) from public.product_events where event = 'active' and day = today),
    'wau', (select count(distinct user_id) from public.product_events where event = 'active' and day > today - 7),
    'mau', (select count(distinct user_id) from public.product_events where event = 'active' and day > today - 30),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', g.day, 'n', coalesce(c.n, 0)) order by g.day), '[]'::jsonb)
      from (select (generate_series(today - (d - 1), today, interval '1 day'))::date as day) g
      left join (select day, count(distinct user_id) n from public.product_events where event = 'active' and day > today - d group by day) c on c.day = g.day
    ),
    'events', (
      select coalesce(jsonb_agg(jsonb_build_object('event', event, 'n', n, 'users', u) order by n desc), '[]'::jsonb)
      from (select event, count(*) n, count(distinct user_id) u from public.product_events where day > today - d and event <> 'active' group by event) e
    ),
    'retention', (
      with s as (select user_id, day from public.product_events where event = 'signup' and user_id is not null and day > today - d)
      select jsonb_build_object(
        'cohort', (select count(*) from s),
        'd1_eligible', (select count(*) from s where day + 1 <= today),
        'd1', (select count(*) from s where day + 1 <= today and exists (select 1 from public.product_events a where a.event = 'active' and a.user_id = s.user_id and a.day = s.day + 1)),
        'd7_eligible', (select count(*) from s where day + 7 <= today),
        'd7', (select count(*) from s where day + 7 <= today and exists (select 1 from public.product_events a where a.event = 'active' and a.user_id = s.user_id and a.day = s.day + 7))
      )
    )
  );
end $$;
revoke all on function public.admin_analytics(integer) from public, anon, authenticated;
grant execute on function public.admin_analytics(integer) to service_role;

-- ───────────── ระงับ/คืนสิทธิ์ผู้ใช้ ─────────────
alter table public.profiles add column if not exists suspended_at timestamptz;
alter table public.profiles add column if not exists suspended_reason text check (suspended_reason is null or length(suspended_reason) <= 200);

create or replace function public.admin_set_suspended(actor uuid, target uuid, p_on boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin(actor) then raise exception 'not admin' using errcode = '42501'; end if;
  if actor = target then raise exception 'cannot suspend self' using errcode = '42501'; end if;
  if public.is_admin(target) then raise exception 'cannot suspend admin' using errcode = '42501'; end if;
  update public.profiles set suspended_at = case when p_on then now() else null end,
    suspended_reason = case when p_on then left(p_reason, 200) else null end where id = target;
  if not found then raise exception 'no such user' using errcode = 'P0002'; end if;
  if p_on then delete from auth.sessions where user_id = target; end if;   -- ตัด refresh token ทันที
end $$;
revoke all on function public.admin_set_suspended(uuid, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_set_suspended(uuid, uuid, boolean, text) to service_role;

-- ให้/ถอน 'staff' (เจ้าหน้าที่) — role ผ่าน RPC เท่านั้น
create or replace function public.admin_set_staff(actor uuid, target uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare cur text[];
begin
  if not public.is_admin(actor) then raise exception 'not admin' using errcode = '42501'; end if;
  select roles into cur from public.profiles where id = target for update;
  if not found then raise exception 'no such user' using errcode = 'P0002'; end if;
  if p_on then
    if not ('staff' = any (cur)) then update public.profiles set roles = array_append(roles, 'staff'), active_role = coalesce(active_role, 'staff') where id = target; end if;
  else
    update public.profiles set roles = array_remove(roles, 'staff'),
      active_role = case when active_role = 'staff' then (array_remove(roles, 'staff'))[1] else active_role end where id = target;
  end if;
end $$;
revoke all on function public.admin_set_staff(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_set_staff(uuid, uuid, boolean) to service_role;
