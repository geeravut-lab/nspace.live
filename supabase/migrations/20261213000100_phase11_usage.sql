-- เฟส 11: สถิติพฤติกรรมผู้ใช้สำหรับแอดมิน (ไม่ระบุตัวตนสำหรับผู้เยี่ยมชม · เก็บ 13 เดือน)
-- first-party: ไม่มี IP/คุกกี้/เนื้อหาที่พิมพ์ · ตารางเปิด RLS เขียน/อ่านด้วย service role เท่านั้น

create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  day date not null default public.bangkok_today(),
  kind text not null check (kind in ('nav', 'tool', 'search')),
  key text not null check (key ~ '^[a-z0-9_]{1,40}$'),     -- nav: คีย์เมนู · tool: คีย์เครื่องมือ · search: ประเภททรัพย์ (หรือ any)
  key2 text check (key2 is null or key2 ~ '^[a-z0-9_]{1,40}$'),  -- search: โหมด buy/rent/invest/any
  key3 text check (key3 is null or key3 ~ '^[a-z0-9_]{1,40}$'),  -- search: จังหวัด (หรือ any)
  band text check (band is null or band ~ '^[a-z0-9_]{1,10}$'),  -- search: ช่วงราคา
  n_results integer check (n_results is null or n_results >= 0),  -- search: จำนวนผลลัพธ์ (0 = ค้นแล้วไม่พบ)
  user_id uuid references auth.users (id) on delete set null,     -- null = ผู้เยี่ยมชม/บัญชีที่ลบแล้ว (ไม่ระบุตัวตน)
  created_at timestamptz not null default now()
);
create index if not exists usage_events_kind_day_idx on public.usage_events (kind, day, key);
create index if not exists usage_events_day_idx on public.usage_events (day);
alter table public.usage_events enable row level security;
revoke all on public.usage_events from anon, authenticated;
grant all on public.usage_events to service_role;
grant usage, select on all sequences in schema public to service_role;

-- การแสดงทรัพย์ในผลค้นหา (impressions) — นับรวมต่อทรัพย์ต่อวัน
alter table public.listing_stats_daily add column if not exists impressions integer not null default 0;
create or replace function public.bump_listing_impressions(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.listing_stats_daily (listing_id, day, views, impressions)
  select distinct x, public.bangkok_today(), 0, 1 from unnest(p_ids) x where x is not null
  on conflict (listing_id, day) do update set impressions = public.listing_stats_daily.impressions + 1
$$;
revoke all on function public.bump_listing_impressions(uuid[]) from public, anon, authenticated;
grant execute on function public.bump_listing_impressions(uuid[]) to service_role;

-- ช่วงราคาของการค้นหา (ซื้อ/ลงทุน = ราคาขาย · เช่า = ค่าเช่าต่อเดือน)
create or replace function public.usage_band(p_mode text, p_price numeric) returns text
language sql immutable set search_path = '' as $$
  select case when p_price is null then 'any'
    when p_mode = 'rent' then case when p_price < 10000 then 'r0' when p_price < 20000 then 'r1' when p_price < 40000 then 'r2' when p_price < 80000 then 'r3' else 'r4' end
    else case when p_price < 1000000 then 'b0' when p_price < 2000000 then 'b1' when p_price < 3000000 then 'b2' when p_price < 5000000 then 'b3' when p_price < 10000000 then 'b4' else 'b5' end end
$$;

-- ───────── A / E: จัดอันดับการใช้เมนู/เครื่องมือ (kind = nav | tool) ─────────
create or replace function public.admin_usage_rank(p_kind text, p_days integer, p_dir text, p_limit integer default 60)
returns table (key text, hits bigint, users bigint, guests bigint)
language sql stable security definer set search_path = '' as $$
  with e as (
    select ue.key, ue.user_id from public.usage_events ue
    where ue.kind = p_kind and ue.day >= public.bangkok_today() - (least(greatest(coalesce(p_days, 30), 1), 400) - 1)
  ), g as (
    select e.key, count(*) as hits, count(distinct e.user_id) as users, count(*) filter (where e.user_id is null) as guests from e group by e.key
  )
  select g.key, g.hits, g.users, g.guests from g
  order by case when p_dir = 'asc' then g.hits end asc, case when p_dir <> 'asc' then g.hits end desc, g.key
  limit least(greatest(coalesce(p_limit, 60), 1), 200)
$$;

-- ───────── B: จัดอันดับทรัพย์ที่ถูกเปิดดู ─────────
create or replace function public.admin_listing_rank(p_days integer, p_dir text, p_limit integer default 50)
returns table (listing_id uuid, slug text, title text, property_type text, province text, status text,
  views bigint, impressions bigint, ctr numeric, saves bigint, saves_7d bigint, chats bigint, viewings bigint, offers bigint)
language sql stable security definer set search_path = '' as $$
  with w as (select public.bangkok_today() - (least(greatest(coalesce(p_days, 30), 1), 400) - 1) as d0),
  st as (select s.listing_id, sum(s.views) as views, sum(s.impressions) as imp from public.listing_stats_daily s, w where s.day >= w.d0 group by 1),
  fv as (select f.listing_id, count(*) as saves, count(*) filter (where f.created_at >= now() - interval '7 days') as saves7 from public.favorites f, w where f.created_at >= w.d0 group by 1),
  cv as (select c.listing_id, count(*) as n from public.conversations c, w where c.created_at >= w.d0 group by 1),
  vw as (select v.listing_id, count(*) as n from public.viewings v, w where v.created_at >= w.d0 group by 1),
  po as (select o.listing_id, count(*) as n from public.price_offers o, w where o.created_at >= w.d0 group by 1)
  select l.id, l.slug, coalesce(l.title_th, l.title_en, l.slug), l.property_type, l.province, l.status,
    coalesce(st.views, 0)::bigint, coalesce(st.imp, 0)::bigint,
    case when coalesce(st.imp, 0) > 0 then round(coalesce(st.views, 0)::numeric / st.imp * 100, 1) end,
    coalesce(fv.saves, 0)::bigint, coalesce(fv.saves7, 0)::bigint, coalesce(cv.n, 0)::bigint, coalesce(vw.n, 0)::bigint, coalesce(po.n, 0)::bigint
  from public.listings l
  left join st on st.listing_id = l.id left join fv on fv.listing_id = l.id left join cv on cv.listing_id = l.id
  left join vw on vw.listing_id = l.id left join po on po.listing_id = l.id
  where l.published_at is not null and l.deleted_at is null
  order by case when p_dir = 'asc' then coalesce(st.views, 0) end asc, case when p_dir <> 'asc' then coalesce(st.views, 0) end desc, l.slug
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;

-- ───────── C: ประเภททรัพย์ที่คนสนใจ (คะแนน = ดู + บันทึก×3 + แชต×5 + นัดชม×8 + เสนอราคา×10) ─────────
create or replace function public.admin_type_interest(p_days integer, p_dir text)
returns table (property_type text, supply bigint, views bigint, impressions bigint, saves bigint, chats bigint, viewings bigint, offers bigint, searches bigint, score bigint)
language sql stable security definer set search_path = '' as $$
  with w as (select public.bangkok_today() - (least(greatest(coalesce(p_days, 30), 1), 400) - 1) as d0),
  base as (
    select l.property_type pt,
      count(*) filter (where l.status = 'published') as supply,
      coalesce(sum((select sum(s.views) from public.listing_stats_daily s, w where s.listing_id = l.id and s.day >= w.d0)), 0) as views,
      coalesce(sum((select sum(s.impressions) from public.listing_stats_daily s, w where s.listing_id = l.id and s.day >= w.d0)), 0) as imp,
      coalesce(sum((select count(*) from public.favorites f, w where f.listing_id = l.id and f.created_at >= w.d0)), 0) as saves,
      coalesce(sum((select count(*) from public.conversations c, w where c.listing_id = l.id and c.created_at >= w.d0)), 0) as chats,
      coalesce(sum((select count(*) from public.viewings v, w where v.listing_id = l.id and v.created_at >= w.d0)), 0) as vws,
      coalesce(sum((select count(*) from public.price_offers o, w where o.listing_id = l.id and o.created_at >= w.d0)), 0) as offs
    from public.listings l where l.published_at is not null and l.deleted_at is null group by 1
  ), sr as (select ue.key pt, count(*) n from public.usage_events ue, w where ue.kind = 'search' and ue.day >= w.d0 and ue.key <> 'any' group by 1)
  select b.pt, b.supply, b.views::bigint, b.imp::bigint, b.saves::bigint, b.chats::bigint, b.vws::bigint, b.offs::bigint, coalesce(sr.n, 0)::bigint,
    (b.views + b.saves * 3 + b.chats * 5 + b.vws * 8 + b.offs * 10)::bigint as score
  from base b left join sr on sr.pt = b.pt
  order by case when p_dir = 'asc' then (b.views + b.saves * 3 + b.chats * 5 + b.vws * 8 + b.offs * 10) end asc,
           case when p_dir <> 'asc' then (b.views + b.saves * 3 + b.chats * 5 + b.vws * 8 + b.offs * 10) end desc, b.pt
$$;

-- ───────── D: รูปแบบข้อเสนอที่คนสนใจ (ทรัพย์ที่มีหลายรูปแบบนับครบทุกรูปแบบ = ค่าประมาณ) ─────────
create or replace function public.admin_offer_interest(p_days integer, p_dir text)
returns table (offer_type text, supply bigint, views bigint, saves bigint, chats bigint, viewings bigint, offers bigint, score bigint)
language sql stable security definer set search_path = '' as $$
  with w as (select public.bangkok_today() - (least(greatest(coalesce(p_days, 30), 1), 400) - 1) as d0),
  lo as (select distinct o.listing_id, o.offer_type from public.listing_offers o join public.listings l on l.id = o.listing_id
         where o.active and l.published_at is not null and l.deleted_at is null),
  agg as (
    select lo.offer_type ot,
      count(*) filter (where (select status from public.listings x where x.id = lo.listing_id) = 'published') as supply,
      coalesce(sum((select sum(s.views) from public.listing_stats_daily s, w where s.listing_id = lo.listing_id and s.day >= w.d0)), 0) as views,
      coalesce(sum((select count(*) from public.favorites f, w where f.listing_id = lo.listing_id and f.created_at >= w.d0)), 0) as saves,
      coalesce(sum((select count(*) from public.conversations c, w where c.listing_id = lo.listing_id and c.created_at >= w.d0)), 0) as chats,
      coalesce(sum((select count(*) from public.viewings v, w where v.listing_id = lo.listing_id and v.created_at >= w.d0)), 0) as vws
    from lo group by 1
  ), po as (select o.offer_type ot, count(*) n from public.price_offers o, w where o.created_at >= w.d0 group by 1)
  select a.ot, a.supply, a.views::bigint, a.saves::bigint, a.chats::bigint, a.vws::bigint, coalesce(po.n, 0)::bigint,
    (a.views + a.saves * 3 + a.chats * 5 + a.vws * 8 + coalesce(po.n, 0) * 10)::bigint
  from agg a left join po on po.ot = a.ot
  order by case when p_dir = 'asc' then (a.views + a.saves * 3 + a.chats * 5 + a.vws * 8 + coalesce(po.n, 0) * 10) end asc,
           case when p_dir <> 'asc' then (a.views + a.saves * 3 + a.chats * 5 + a.vws * 8 + coalesce(po.n, 0) * 10) end desc, a.ot
$$;

-- ───────── F1: ค้นแล้วไม่พบ + ช่องว่างอุปทาน-อุปสงค์ (ประเภท × โหมด × จังหวัด × ช่วงราคา) ─────────
create or replace function public.admin_search_gap(p_days integer, p_dir text, p_limit integer default 60)
returns table (ptype text, mode text, province text, band text, searches bigint, zero_results bigint, supply bigint, demand_per_listing numeric)
language sql stable security definer set search_path = '' as $$
  with w as (select public.bangkok_today() - (least(greatest(coalesce(p_days, 30), 1), 400) - 1) as d0),
  s as (
    select ue.key pt, coalesce(ue.key2, 'any') md, coalesce(ue.key3, 'any') pv, coalesce(ue.band, 'any') bd,
      count(*) n, count(*) filter (where ue.n_results = 0) z
    from public.usage_events ue, w where ue.kind = 'search' and ue.day >= w.d0 group by 1, 2, 3, 4
  )
  select s.pt, s.md, s.pv, s.bd, s.n::bigint, s.z::bigint,
    (select count(*) from public.listings l where l.status = 'published' and l.deleted_at is null
       and (s.pt = 'any' or l.property_type = s.pt) and (s.pv = 'any' or l.province = s.pv)
       and (s.bd = 'any' or case
              when s.md = 'rent' then public.usage_band('rent', l.min_rent_thb) = s.bd
              else public.usage_band('buy', l.min_sale_thb) = s.bd end))::bigint as supply,
    round(s.n::numeric / greatest(1, (select count(*) from public.listings l where l.status = 'published' and l.deleted_at is null
       and (s.pt = 'any' or l.property_type = s.pt) and (s.pv = 'any' or l.province = s.pv)
       and (s.bd = 'any' or case when s.md = 'rent' then public.usage_band('rent', l.min_rent_thb) = s.bd else public.usage_band('buy', l.min_sale_thb) = s.bd end))), 2)
  from s
  order by case when p_dir = 'asc' then s.n end asc, case when p_dir <> 'asc' then s.n end desc, s.pt, s.md, s.pv, s.bd
  limit least(greatest(coalesce(p_limit, 60), 1), 200)
$$;

-- ───────── F4: funnel ต่อมิติ (ประเภท | จังหวัด) ─────────
create or replace function public.admin_funnel_by(p_days integer, p_by text, p_dir text, p_limit integer default 40)
returns table (dim text, views bigint, saves bigint, chats bigint, viewings bigint, offers bigint, closed bigint)
language sql stable security definer set search_path = '' as $$
  with w as (select public.bangkok_today() - (least(greatest(coalesce(p_days, 30), 1), 400) - 1) as d0),
  l as (select id, case when p_by = 'province' then coalesce(province, 'unknown') else property_type end dim, status, updated_at
        from public.listings where published_at is not null and deleted_at is null)
  select l.dim,
    coalesce(sum((select sum(s.views) from public.listing_stats_daily s, w where s.listing_id = l.id and s.day >= w.d0)), 0)::bigint,
    coalesce(sum((select count(*) from public.favorites f, w where f.listing_id = l.id and f.created_at >= w.d0)), 0)::bigint,
    coalesce(sum((select count(*) from public.conversations c, w where c.listing_id = l.id and c.created_at >= w.d0)), 0)::bigint,
    coalesce(sum((select count(*) from public.viewings v, w where v.listing_id = l.id and v.created_at >= w.d0)), 0)::bigint,
    coalesce(sum((select count(*) from public.price_offers o, w where o.listing_id = l.id and o.created_at >= w.d0)), 0)::bigint,
    count(*) filter (where l.status in ('sold', 'rented') and l.updated_at >= (select d0 from w))::bigint
  from l group by l.dim
  order by case when p_dir = 'asc' then 1 end, 2 desc nulls last
  limit least(greatest(coalesce(p_limit, 40), 1), 200)
$$;

-- ───────── F5: คุณภาพการตอบของเจ้าของ + ความเร็วของตลาด ─────────
create or replace function public.admin_response_stats(p_days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d0 date := public.bangkok_today() - (least(greatest(coalesce(p_days, 30), 1), 400) - 1);
  r jsonb;
begin
  with c as (
    select cv.id, cv.created_at, cv.owner_id,
      (select min(m.created_at) from public.messages m where m.conversation_id = cv.id and m.sender_id = cv.owner_id and m.created_at >= cv.created_at) as first_reply
    from public.conversations cv where cv.created_at >= d0
  ), pub as (
    select l.id, l.published_at, l.status, l.updated_at,
      (select min(x) from (select min(cv.created_at) x from public.conversations cv where cv.listing_id = l.id
                           union all select min(v.created_at) from public.viewings v where v.listing_id = l.id) q) as first_lead
    from public.listings l where l.published_at is not null and l.deleted_at is null and l.published_at >= d0
  )
  select jsonb_build_object(
    'chats', (select count(*) from c),
    'replied', (select count(*) from c where first_reply is not null),
    'reply_rate_pct', (select round(100.0 * count(*) filter (where first_reply is not null) / nullif(count(*), 0), 1) from c),
    'median_reply_min', (select round((percentile_cont(0.5) within group (order by extract(epoch from (first_reply - created_at)) / 60))::numeric, 0) from c where first_reply is not null),
    'within_1h', (select count(*) from c where first_reply is not null and first_reply - created_at <= interval '1 hour'),
    'within_24h', (select count(*) from c where first_reply is not null and first_reply - created_at <= interval '24 hours'),
    'listings_published', (select count(*) from pub),
    'with_lead', (select count(*) from pub where first_lead is not null),
    'lead_within_7d', (select count(*) from pub where first_lead is not null and first_lead >= published_at and first_lead - published_at <= interval '7 days'),
    'avg_days_to_first_lead', (select round(avg(extract(epoch from (first_lead - published_at)) / 86400)::numeric, 1) from pub where first_lead is not null and first_lead >= published_at),
    'closed', (select count(*) from pub where status in ('sold', 'rented')),
    'avg_days_to_close', (select round(avg(extract(epoch from (updated_at - published_at)) / 86400)::numeric, 1) from pub where status in ('sold', 'rented') and updated_at >= published_at)
  ) into r;
  return r;
end $$;

-- ───────── F6: ป้ายยืนยัน/จำนวนรูป ส่งผลต่อการติดต่ออย่างไร ─────────
create or replace function public.admin_quality_effect(p_days integer)
returns table (dimension text, bucket text, listings bigint, avg_views numeric, leads bigint, leads_per_100_views numeric)
language sql stable security definer set search_path = '' as $$
  with w as (select public.bangkok_today() - (least(greatest(coalesce(p_days, 30), 1), 400) - 1) as d0),
  l as (
    select x.id,
      case when x.title_verified_at is not null then 'verified' else 'unverified' end as ver,
      case when pc.n <= 3 then 'p0_3' when pc.n <= 9 then 'p4_9' else 'p10_plus' end as photos,
      coalesce((select sum(s.views) from public.listing_stats_daily s, w where s.listing_id = x.id and s.day >= w.d0), 0) as views,
      (select count(*) from public.conversations c, w where c.listing_id = x.id and c.created_at >= w.d0)
        + (select count(*) from public.viewings v, w where v.listing_id = x.id and v.created_at >= w.d0) as leads
    from public.listings x
    cross join lateral (select count(*) n from public.listing_media m where m.listing_id = x.id and m.kind = 'image') pc
    where x.status = 'published' and x.deleted_at is null
  )
  select 'verified', l.ver, count(*)::bigint, round(avg(l.views), 1), sum(l.leads)::bigint, round(100.0 * sum(l.leads) / nullif(sum(l.views), 0), 2) from l group by l.ver
  union all
  select 'photos', l.photos, count(*)::bigint, round(avg(l.views), 1), sum(l.leads)::bigint, round(100.0 * sum(l.leads) / nullif(sum(l.views), 0), 2) from l group by l.photos
$$;

do $$ declare f text; begin
  foreach f in array array[
    'admin_usage_rank(text,integer,text,integer)', 'admin_listing_rank(integer,text,integer)', 'admin_type_interest(integer,text)',
    'admin_offer_interest(integer,text)', 'admin_search_gap(integer,text,integer)', 'admin_funnel_by(integer,text,text,integer)',
    'admin_response_stats(integer)', 'admin_quality_effect(integer)', 'usage_band(text,numeric)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
