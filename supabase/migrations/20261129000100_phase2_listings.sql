-- NSpace.live — Phase 2: ประกาศอสังหาริมทรัพย์
-- listings · listing_private · listing_offers · listing_media · price history · versions · favorites · storage
-- หลักการ: อ่านผ่าน RLS (สาธารณะเห็นเฉพาะที่เผยแพร่แล้ว; เจ้าของเห็นของตัวเอง; ทีมงาน/แอดมินเห็นทั้งหมด)
--          เขียนผ่าน server action (service role) หลังตรวจสิทธิ์ในโค้ด — client ตรงเขียนตารางเหล่านี้ไม่ได้
--          ของที่ยังไม่ตรวจ (ใบอนุญาตเช่าระยะสั้น) ต้องมีสถานะ pending จริง และเปลี่ยนเป็น verified ได้เฉพาะทีมงาน

create extension if not exists pg_trgm with schema extensions;

-- ───────────────────────── ฟังก์ชันช่วยสิทธิ์ ─────────────────────────
create or replace function public.is_staff(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin(uid) or exists (select 1 from public.profiles p where p.id = uid and 'staff' = any (p.roles))
$$;
revoke all on function public.is_staff(uuid) from public, anon;
grant execute on function public.is_staff(uuid) to authenticated, service_role;

-- ───────────────────────── listings ─────────────────────────
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{4,80}$'),
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,

  property_type text not null check (property_type in
    ('condo','house','townhouse','twin_house','land','shophouse','office','retail','warehouse','factory','hotel','pool_villa','other')),
  source_type text not null default 'resale' check (source_type in ('new_project','resale','bank_npa','auction')),
  status text not null default 'draft' check (status in
    ('draft','pending_review','published','reserved','sold','rented','archived','rejected','expired')),
  deleted_at timestamptz,
  submitted_at timestamptz,
  published_at timestamptz,
  last_confirmed_at timestamptz,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text check (review_note is null or length(review_note) <= 500),
  legal_flags text[] not null default '{}',

  title_th text check (title_th is null or length(title_th) <= 140),
  title_en text check (title_en is null or length(title_en) <= 140),
  description_th text check (description_th is null or length(description_th) <= 6000),
  description_en text check (description_en is null or length(description_en) <= 6000),

  province text check (province is null or province ~ '^[a-z_]{2,40}$'),
  district text check (district is null or length(district) <= 80),
  subdistrict text check (subdistrict is null or length(subdistrict) <= 80),
  project_name text check (project_name is null or length(project_name) <= 120),
  lat double precision check (lat is null or lat between 5 and 21),
  lng double precision check (lng is null or lng between 97 and 106),
  location_precision text not null default 'approx' check (location_precision in ('exact', 'approx')),

  usable_area_sqm numeric(10,2) check (usable_area_sqm is null or usable_area_sqm between 1 and 10000000),
  land_area_sqw numeric(12,2) check (land_area_sqw is null or land_area_sqw between 0.1 and 100000000),
  bedrooms smallint check (bedrooms is null or bedrooms between 0 and 50),
  bathrooms smallint check (bathrooms is null or bathrooms between 0 and 50),
  floors smallint check (floors is null or floors between 1 and 200),
  floor_number smallint check (floor_number is null or floor_number between 0 and 200),
  parking smallint check (parking is null or parking between 0 and 100),
  facing_deg smallint check (facing_deg is null or facing_deg between 0 and 359),
  year_built smallint check (year_built is null or year_built between 1900 and 2100),
  year_renovated smallint check (year_renovated is null or year_renovated between 1900 and 2100),
  furnished text check (furnished is null or furnished in ('unfurnished', 'partly', 'fully')),
  tenure text check (tenure is null or tenure in ('freehold', 'leasehold', 'condo_unit', 'other')),
  foreign_quota boolean,
  amenities text[] not null default '{}' check (cardinality(amenities) <= 40),
  attributes jsonb not null default '{}' check (jsonb_typeof(attributes) = 'object' and pg_column_size(attributes) <= 4096),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_text text generated always as (
    lower(coalesce(title_th, '') || ' ' || coalesce(title_en, '') || ' ' || coalesce(province, '') || ' ' ||
          coalesce(district, '') || ' ' || coalesce(subdistrict, '') || ' ' || coalesce(project_name, ''))
  ) stored
);
create index if not exists listings_status_idx on public.listings (status, published_at desc) where deleted_at is null;
create index if not exists listings_owner_idx on public.listings (owner_id, updated_at desc);
create index if not exists listings_type_prov_idx on public.listings (property_type, province);
create index if not exists listings_search_trgm on public.listings using gin (search_text extensions.gin_trgm_ops);

-- ข้อมูลส่วนตัวของประกาศ (ที่อยู่เต็ม พิกัดจริง เลขที่บ้าน) — เห็นเฉพาะเจ้าของ/ทีมงาน
create table if not exists public.listing_private (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  address_line text check (address_line is null or length(address_line) <= 200),
  house_number text check (house_number is null or length(house_number) <= 40),
  lat_exact double precision check (lat_exact is null or lat_exact between 5 and 21),
  lng_exact double precision check (lng_exact is null or lng_exact between 97 and 106),
  internal_note text check (internal_note is null or length(internal_note) <= 1000)
);

-- ───────────────────────── listing_offers (รูปแบบข้อเสนอ: ซื้อ/เช่า/อื่น ๆ) ─────────────────────────
create table if not exists public.listing_offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  offer_type text not null check (offer_type in ('sale', 'rent', 'rent_short', 'leasehold', 'rent_to_own', 'down_transfer')),
  price_thb numeric(14,2) not null check (price_thb > 0 and price_thb < 100000000000),
  price_unit text not null check (price_unit in ('total', 'month', 'week', 'night', 'year')),
  negotiable boolean not null default false,
  deposit_months numeric(4,1) check (deposit_months is null or deposit_months between 0 and 24),
  advance_months numeric(4,1) check (advance_months is null or advance_months between 0 and 24),
  min_term_months smallint check (min_term_months is null or min_term_months between 1 and 600),
  min_term_days smallint check (min_term_days is null or min_term_days between 1 and 400),
  lease_years smallint check (lease_years is null or lease_years between 1 and 99),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 2048),
  license_kind text check (license_kind is null or license_kind in ('hotel_license', 'notification')),
  license_no text check (license_no is null or license_no ~ '^[A-Za-z0-9ก-๙./\-]{3,40}$'),
  license_status text not null default 'none' check (license_status in ('none', 'pending', 'verified', 'rejected')),
  license_checked_by uuid,
  license_checked_at timestamptz,
  legal_flags text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, offer_type),
  -- เช่าระยะสั้น (< 30 วัน) ต้องมีเลขใบอนุญาต/เลขรับแจ้งเสมอ และสถานะ "ผ่านแล้ว" ต้องมีผู้ตรวจ+เวลา
  constraint offers_short_needs_license check (offer_type <> 'rent_short' or (license_no is not null and license_kind is not null)),
  constraint offers_verified_has_checker check (license_status <> 'verified' or (license_checked_by is not null and license_checked_at is not null)),
  constraint offers_short_days check (offer_type <> 'rent_short' or (min_term_days is not null and min_term_days < 30))
);
create index if not exists offers_listing_idx on public.listing_offers (listing_id);
create index if not exists offers_type_price_idx on public.listing_offers (offer_type, price_thb) where active;

create table if not exists public.listing_price_history (
  id bigint generated always as identity primary key,
  listing_id uuid not null references public.listings (id) on delete cascade,
  offer_type text not null,
  price_thb numeric(14,2) not null,
  at timestamptz not null default now()
);
create index if not exists price_hist_idx on public.listing_price_history (listing_id, offer_type, at desc);

create table if not exists public.listing_versions (
  id bigint generated always as identity primary key,
  listing_id uuid not null references public.listings (id) on delete cascade,
  snapshot jsonb not null,
  changed_by uuid,
  at timestamptz not null default now()
);
create index if not exists versions_idx on public.listing_versions (listing_id, at desc);

-- ───────────────────────── listing_media ─────────────────────────
create table if not exists public.listing_media (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  kind text not null check (kind in ('image', 'video', 'tour360', 'floorplan', 'brochure')),
  storage_path text check (storage_path is null or storage_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{4,80}$'),
  thumb_path text check (thumb_path is null or thumb_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{4,80}$'),
  url text check (url is null or (url ~ '^https://' and length(url) <= 500)),
  sort_order integer not null default 0,
  is_cover boolean not null default false,
  caption_th text check (caption_th is null or length(caption_th) <= 120),
  caption_en text check (caption_en is null or length(caption_en) <= 120),
  width integer, height integer, bytes integer,
  created_at timestamptz not null default now(),
  constraint media_has_source check ((kind in ('image', 'floorplan', 'brochure') and storage_path is not null) or (kind in ('video', 'tour360') and url is not null))
);
create index if not exists media_listing_idx on public.listing_media (listing_id, sort_order);
create unique index if not exists media_one_cover on public.listing_media (listing_id) where is_cover;

-- ───────────────────────── favorites ─────────────────────────
create table if not exists public.favorites (
  user_id uuid not null references auth.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

-- ───────────────────────── triggers ─────────────────────────
drop trigger if exists listings_touch on public.listings;
create trigger listings_touch before update on public.listings for each row execute function public.touch_updated_at();
drop trigger if exists offers_touch on public.listing_offers;
create trigger offers_touch before update on public.listing_offers for each row execute function public.touch_updated_at();

-- เก็บเวอร์ชัน (ค่าก่อนแก้) เมื่อเนื้อหาสำคัญเปลี่ยน
create or replace function public.listings_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (old.title_th, old.title_en, old.description_th, old.description_en, old.property_type, old.source_type, old.province,
      old.district, old.usable_area_sqm, old.land_area_sqw, old.bedrooms, old.bathrooms, old.status)
     is distinct from
     (new.title_th, new.title_en, new.description_th, new.description_en, new.property_type, new.source_type, new.province,
      new.district, new.usable_area_sqm, new.land_area_sqw, new.bedrooms, new.bathrooms, new.status) then
    insert into public.listing_versions (listing_id, snapshot, changed_by)
    values (old.id, to_jsonb(old) - 'search_text', (select auth.uid()));
  end if;
  return new;
end $$;
drop trigger if exists listings_version on public.listings;
create trigger listings_version before update on public.listings for each row execute function public.listings_version();

-- ประวัติราคา: บันทึกเมื่อสร้างข้อเสนอหรือราคาเปลี่ยน
create or replace function public.offers_price_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.price_thb is distinct from old.price_thb then
    insert into public.listing_price_history (listing_id, offer_type, price_thb) values (new.listing_id, new.offer_type, new.price_thb);
  end if;
  return new;
end $$;
drop trigger if exists offers_price_history on public.listing_offers;
create trigger offers_price_history after insert or update on public.listing_offers for each row execute function public.offers_price_history();

-- audit ในฐานข้อมูล (ไม่มีข้อมูลส่วนบุคคล: เฉพาะสถานะ/ราคา/ใบอนุญาต)
drop trigger if exists audit_listings on public.listings;
create trigger audit_listings after insert or update or delete on public.listings
  for each row execute function public.audit_row_change('status,source_type,property_type,owner_id,deleted_at', 'updated_at,last_confirmed_at');
drop trigger if exists audit_listing_offers on public.listing_offers;
create trigger audit_listing_offers after insert or update or delete on public.listing_offers
  for each row execute function public.audit_row_change('offer_type,price_thb,license_status,active', 'updated_at');

-- ───────────────────────── RLS ─────────────────────────
alter table public.listings enable row level security;
alter table public.listing_private enable row level security;
alter table public.listing_offers enable row level security;
alter table public.listing_price_history enable row level security;
alter table public.listing_versions enable row level security;
alter table public.listing_media enable row level security;
alter table public.favorites enable row level security;

revoke all on public.listings, public.listing_private, public.listing_offers, public.listing_price_history,
  public.listing_versions, public.listing_media, public.favorites from anon, authenticated;
grant select on public.listings, public.listing_offers, public.listing_media, public.listing_price_history to anon, authenticated;
grant select on public.listing_private, public.listing_versions to authenticated;
grant select, insert, delete on public.favorites to authenticated;

-- เงื่อนไข "เผยแพร่สู่สาธารณะ"
create or replace function public.listing_is_public(lid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.listings l where l.id = lid and l.deleted_at is null and l.status in ('published', 'reserved', 'sold', 'rented'))
$$;
create or replace function public.listing_is_mine(lid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.listings l where l.id = lid and l.owner_id = (select auth.uid()))
$$;
revoke all on function public.listing_is_public(uuid), public.listing_is_mine(uuid) from public;
grant execute on function public.listing_is_public(uuid), public.listing_is_mine(uuid) to anon, authenticated, service_role;

drop policy if exists listings_select on public.listings;
create policy listings_select on public.listings for select to anon, authenticated using (
  (deleted_at is null and status in ('published', 'reserved', 'sold', 'rented'))
  or owner_id = (select auth.uid())
  or (select public.is_staff((select auth.uid())))
);

drop policy if exists private_select on public.listing_private;
create policy private_select on public.listing_private for select to authenticated using (
  public.listing_is_mine(listing_id) or (select public.is_staff((select auth.uid())))
);

-- ข้อเสนอเช่าระยะสั้น: สาธารณะเห็นเฉพาะที่ทีมงาน "ตรวจใบอนุญาตผ่านแล้ว" เท่านั้น
drop policy if exists offers_select on public.listing_offers;
create policy offers_select on public.listing_offers for select to anon, authenticated using (
  (active and public.listing_is_public(listing_id) and (offer_type <> 'rent_short' or license_status = 'verified'))
  or public.listing_is_mine(listing_id)
  or (select public.is_staff((select auth.uid())))
);

drop policy if exists media_select on public.listing_media;
create policy media_select on public.listing_media for select to anon, authenticated using (
  public.listing_is_public(listing_id) or public.listing_is_mine(listing_id) or (select public.is_staff((select auth.uid())))
);

drop policy if exists price_hist_select on public.listing_price_history;
create policy price_hist_select on public.listing_price_history for select to anon, authenticated using (
  public.listing_is_public(listing_id) or public.listing_is_mine(listing_id) or (select public.is_staff((select auth.uid())))
);

drop policy if exists versions_select on public.listing_versions;
create policy versions_select on public.listing_versions for select to authenticated using (
  public.listing_is_mine(listing_id) or (select public.is_staff((select auth.uid())))
);

drop policy if exists favorites_select on public.favorites;
create policy favorites_select on public.favorites for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists favorites_insert on public.favorites;
create policy favorites_insert on public.favorites for insert to authenticated with check (
  user_id = (select auth.uid()) and public.listing_is_public(listing_id)
);
drop policy if exists favorites_delete on public.favorites;
create policy favorites_delete on public.favorites for delete to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────── storage: รูปประกาศ (สาธารณะอ่านได้; เขียนผ่าน service role เท่านั้น) ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-media', 'listing-media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ───────────────────────── ตั้งค่ากฎหมายที่แอดมินแก้ได้ ─────────────────────────
alter table public.platform_settings add column if not exists legal jsonb not null default '{}' check (jsonb_typeof(legal) = 'object');

-- ───────────────────────── grants ─────────────────────────
grant all on public.listings, public.listing_private, public.listing_offers, public.listing_price_history,
  public.listing_versions, public.listing_media, public.favorites to service_role;
grant usage, select on all sequences in schema public to service_role;
