-- NSpace.live — Phase 4: Trust · Leads · Practical Living Score
-- หลักการเดียวกับเฟส 2: อ่านผ่าน RLS ตามสิทธิ์ · เขียนผ่าน server action (service role) หลังตรวจสิทธิ์ในโค้ด
-- ของที่ยังไม่ตรวจ (ตัวตน นายหน้า โฉนด) มีสถานะ pending จริง และเปลี่ยนเป็น verified ได้เฉพาะเจ้าหน้าที่ (มีผู้ตรวจ+เวลาบังคับที่ฐานข้อมูล)

-- ───────────────────────── คอลัมน์เพิ่มบน profiles / listings ─────────────────────────
alter table public.profiles
  add column if not exists identity_verified_at timestamptz,
  add column if not exists agent_verified_at timestamptz;

alter table public.listings
  add column if not exists title_verified_at timestamptz,
  add column if not exists flood_risk text check (flood_risk is null or flood_risk in ('none', 'minor', 'major', 'unknown')),
  add column if not exists noise_level text check (noise_level is null or noise_level in ('quiet', 'moderate', 'loud')),
  add column if not exists building_condition text check (building_condition is null or building_condition in ('new', 'good', 'fair', 'needs_repair')),
  add column if not exists monthly_fee_thb numeric(10,2) check (monthly_fee_thb is null or monthly_fee_thb between 0 and 10000000);

-- อัตราสำหรับตัวคำนวณ (แอดมินแก้ได้)
alter table public.platform_settings add column if not exists rates jsonb not null default '{}' check (jsonb_typeof(rates) = 'object');

-- ───────────────────────── private-docs bucket ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('private-docs', 'private-docs', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ───────────────────────── verifications ─────────────────────────
create table if not exists public.verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject text not null check (subject in ('identity', 'agent', 'title_deed')),
  listing_id uuid references public.listings (id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'pending', 'verified', 'rejected')),
  reference_no text check (reference_no is null or length(reference_no) <= 60),
  doc_paths text[] not null default '{}' check (cardinality(doc_paths) <= 6),
  submitted_at timestamptz,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text check (review_note is null or length(review_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint verif_title_needs_listing check ((subject = 'title_deed') = (listing_id is not null)),
  constraint verif_decided_has_checker check (status not in ('verified', 'rejected') or (reviewed_by is not null and reviewed_at is not null)),
  constraint verif_pending_has_docs check (status <> 'pending' or cardinality(doc_paths) >= 1)
);
create index if not exists verifications_status_idx on public.verifications (status, submitted_at);
create index if not exists verifications_user_idx on public.verifications (user_id, created_at desc);

-- บันทึกการเปิดดูเอกสาร (ใครเปิดไฟล์ไหนเมื่อไร) — append-only
create table if not exists public.doc_access_log (
  id bigint generated always as identity primary key,
  verification_id uuid not null references public.verifications (id) on delete cascade,
  actor_id uuid not null,
  action text not null check (action in ('upload', 'view', 'delete')),
  doc_path text not null check (length(doc_path) <= 200),
  at timestamptz not null default now()
);
create index if not exists doc_access_vid_idx on public.doc_access_log (verification_id, at desc);

-- ───────────────────────── viewings (นัดชม) ─────────────────────────
create table if not exists public.viewings (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  requester_id uuid not null references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('onsite', 'video')),
  starts_at timestamptz not null,
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'declined', 'cancelled', 'completed', 'no_show')),
  note text check (note is null or length(note) <= 300),
  video_url text check (video_url is null or (video_url ~ '^https://' and length(video_url) <= 300)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists viewings_owner_idx on public.viewings (owner_id, starts_at);
create index if not exists viewings_req_idx on public.viewings (requester_id, starts_at);
create index if not exists viewings_listing_idx on public.viewings (listing_id, starts_at);

-- ───────────────────────── notifications (ในแอป) ─────────────────────────
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{2,40}$'),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 1024),
  href text check (href is null or (href ~ '^/[A-Za-z0-9/_\-?=&.%]*$' and length(href) <= 200)),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

-- ───────────────────────── chat ─────────────────────────
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  unique (listing_id, buyer_id),
  constraint conv_not_self check (buyer_id <> owner_id)
);
create index if not exists conversations_buyer_idx on public.conversations (buyer_id, last_message_at desc);
create index if not exists conversations_owner_idx on public.conversations (owner_id, last_message_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (length(body) between 1 and 2000),
  flagged boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists messages_conv_idx on public.messages (conversation_id, created_at);

-- ───────────────────────── ข้อเสนอราคา ─────────────────────────
create table if not exists public.price_offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  offer_type text not null check (offer_type in ('sale', 'rent', 'leasehold', 'rent_to_own', 'down_transfer')),
  amount_thb numeric(14,2) not null check (amount_thb > 0 and amount_thb < 100000000000),
  message text check (message is null or length(message) <= 500),
  status text not null default 'submitted' check (status in ('submitted', 'accepted', 'rejected', 'countered', 'withdrawn')),
  counter_thb numeric(14,2) check (counter_thb is null or (counter_thb > 0 and counter_thb < 100000000000)),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint offer_counter_consistent check ((status = 'countered') = (counter_thb is not null))
);
create index if not exists price_offers_listing_idx on public.price_offers (listing_id, created_at desc);
create index if not exists price_offers_buyer_idx on public.price_offers (buyer_id, created_at desc);

-- ───────────────────────── leads pipeline ─────────────────────────
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('chat', 'viewing', 'offer')),
  stage text not null default 'new' check (stage in ('new', 'contacted', 'viewing', 'offer', 'won', 'lost')),
  note text check (note is null or length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, buyer_id)
);
create index if not exists leads_owner_idx on public.leads (owner_id, stage, updated_at desc);

-- ───────────────────────── reports (แจ้งประกาศ) ─────────────────────────
create table if not exists public.listing_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('fraud', 'wrong_info', 'already_sold', 'duplicate', 'inappropriate', 'other')),
  detail text check (detail is null or length(detail) <= 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  resolution_note text check (resolution_note is null or length(resolution_note) <= 500),
  created_at timestamptz not null default now(),
  unique (listing_id, reporter_id),
  constraint report_decided_has_checker check (status = 'open' or (reviewed_by is not null and reviewed_at is not null))
);
create index if not exists reports_status_idx on public.listing_reports (status, created_at);

-- ───────────────────────── reviews (หลังนัดชมที่เสร็จสิ้นเท่านั้น) ─────────────────────────
create table if not exists public.listing_reviews (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  reviewer_id uuid not null references auth.users (id) on delete cascade,
  viewing_id uuid not null unique references public.viewings (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or length(comment) <= 500),
  status text not null default 'published' check (status in ('published', 'hidden')),
  created_at timestamptz not null default now()
);
create index if not exists reviews_listing_idx on public.listing_reviews (listing_id, created_at desc);

-- ───────────────────────── Practical Living Score: ข้อมูลรอบที่ตั้ง (แคชจาก OSM) + สถิติรายวัน ─────────────────────────
create table if not exists public.listing_surroundings (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 8192),
  source text not null default 'osm',
  fetched_at timestamptz not null default now()
);

create table if not exists public.listing_stats_daily (
  listing_id uuid not null references public.listings (id) on delete cascade,
  day date not null default current_date,
  views integer not null default 0,
  primary key (listing_id, day)
);

create or replace function public.bump_listing_view(p_listing uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.listing_stats_daily (listing_id, day, views) values (p_listing, current_date, 1)
  on conflict (listing_id, day) do update set views = public.listing_stats_daily.views + 1
$$;
revoke all on function public.bump_listing_view(uuid) from public, anon, authenticated;
grant execute on function public.bump_listing_view(uuid) to service_role;

-- ───────────────────────── triggers ─────────────────────────
do $$ declare t text; begin
  foreach t in array array['verifications', 'viewings', 'leads'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- doc_access_log / consent-like ตารางบันทึก: ห้ามแก้/ลบ
create or replace function public.append_only() returns trigger
language plpgsql as $$ begin raise exception '% is append-only', tg_table_name using errcode = '42501'; end $$;
drop trigger if exists doc_access_no_update on public.doc_access_log;
create trigger doc_access_no_update before update or delete on public.doc_access_log for each row execute function public.append_only();

-- เฉพาะ staff เท่านั้นที่ตั้งสถานะ verified/rejected ได้ — กันโค้ดผิดพลาดที่ผู้ใช้เปลี่ยนสถานะตัวเอง (ผ่านบริการเท่านั้นอยู่แล้ว; ชั้นที่ 2)
create or replace function public.verif_guard() returns trigger
language plpgsql as $$
begin
  if new.status in ('verified', 'rejected') and (old.status is distinct from new.status) and new.reviewed_by is null then
    raise exception 'verification decision needs a reviewer' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists verif_guard on public.verifications;
create trigger verif_guard before update on public.verifications for each row execute function public.verif_guard();

drop trigger if exists audit_verifications on public.verifications;
create trigger audit_verifications after insert or update or delete on public.verifications
  for each row execute function public.audit_row_change('status,subject,user_id,listing_id', 'updated_at,doc_paths');
drop trigger if exists audit_reports on public.listing_reports;
create trigger audit_reports after insert or update on public.listing_reports
  for each row execute function public.audit_row_change('status,listing_id,reason', '');
drop trigger if exists audit_price_offers on public.price_offers;
create trigger audit_price_offers after insert or update on public.price_offers
  for each row execute function public.audit_row_change('status,listing_id,amount_thb', '');

-- ───────────────────────── RLS ─────────────────────────
alter table public.verifications enable row level security;
alter table public.doc_access_log enable row level security;
alter table public.viewings enable row level security;
alter table public.notifications enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.price_offers enable row level security;
alter table public.leads enable row level security;
alter table public.listing_reports enable row level security;
alter table public.listing_reviews enable row level security;
alter table public.listing_surroundings enable row level security;
alter table public.listing_stats_daily enable row level security;

revoke all on public.verifications, public.doc_access_log, public.viewings, public.notifications, public.conversations, public.messages,
  public.price_offers, public.leads, public.listing_reports, public.listing_reviews, public.listing_surroundings, public.listing_stats_daily from anon, authenticated;
grant select on public.verifications, public.viewings, public.conversations, public.messages, public.price_offers, public.leads, public.listing_reports to authenticated;
grant select on public.doc_access_log to authenticated;
grant select on public.listing_reviews, public.listing_surroundings to anon, authenticated;
grant select on public.listing_stats_daily to authenticated;
grant select, update (read_at) on public.notifications to authenticated;

drop policy if exists verif_select on public.verifications;
create policy verif_select on public.verifications for select to authenticated using (user_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists docaccess_select on public.doc_access_log;
create policy docaccess_select on public.doc_access_log for select to authenticated using ((select public.is_staff_me()));

drop policy if exists viewings_select on public.viewings;
create policy viewings_select on public.viewings for select to authenticated using (
  requester_id = (select auth.uid()) or owner_id = (select auth.uid()) or (select public.is_staff_me())
);

drop policy if exists notif_select on public.notifications;
create policy notif_select on public.notifications for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists notif_update on public.notifications;
create policy notif_update on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists conv_select on public.conversations;
create policy conv_select on public.conversations for select to authenticated using (buyer_id = (select auth.uid()) or owner_id = (select auth.uid()));
drop policy if exists msg_select on public.messages;
create policy msg_select on public.messages for select to authenticated using (
  exists (select 1 from public.conversations c where c.id = conversation_id and ((select auth.uid()) in (c.buyer_id, c.owner_id)))
);

drop policy if exists offers_select2 on public.price_offers;
create policy offers_select2 on public.price_offers for select to authenticated using (
  buyer_id = (select auth.uid()) or owner_id = (select auth.uid()) or (select public.is_staff_me())
);
drop policy if exists leads_select on public.leads;
create policy leads_select on public.leads for select to authenticated using (owner_id = (select auth.uid()) or (select public.is_staff_me()));
drop policy if exists reports_select on public.listing_reports;
create policy reports_select on public.listing_reports for select to authenticated using (reporter_id = (select auth.uid()) or (select public.is_staff_me()));

drop policy if exists reviews_select on public.listing_reviews;
create policy reviews_select on public.listing_reviews for select to anon, authenticated using (
  (status = 'published' and public.listing_is_public(listing_id)) or reviewer_id = (select auth.uid()) or (select public.is_staff_me())
);
drop policy if exists surroundings_select on public.listing_surroundings;
create policy surroundings_select on public.listing_surroundings for select to anon, authenticated using (public.listing_is_public(listing_id) or public.listing_is_mine(listing_id));
drop policy if exists stats_select on public.listing_stats_daily;
create policy stats_select on public.listing_stats_daily for select to authenticated using (public.listing_is_mine(listing_id) or (select public.is_staff_me()));

grant all on public.verifications, public.doc_access_log, public.viewings, public.notifications, public.conversations, public.messages,
  public.price_offers, public.leads, public.listing_reports, public.listing_reviews, public.listing_surroundings, public.listing_stats_daily to service_role;
grant usage, select on all sequences in schema public to service_role;
