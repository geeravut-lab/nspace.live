-- เฟส 12-F: โหมดทดลอง (pilot) · ตัวเลือกเสริม · หน่วยราคา · ส่งมอบไฟล์ · ตรวจซ้ำ · ส่งต่อพันธมิตร (สินเชื่อ/ประกัน)
-- สร้างจาก scripts/gen-services-f-migration.py (อย่าแก้ไฟล์ migration ตรงๆ) · idempotent

-- 1) แค็ตตาล็อก
alter table public.service_types add column if not exists audience text not null default 'public' check (audience in ('public', 'pilot'));
alter table public.service_types add column if not exists options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 12 and pg_column_size(options) <= 4000);
alter table public.service_types add column if not exists report_mode text not null default 'findings' check (report_mode in ('findings', 'files', 'both'));
alter table public.service_types add column if not exists recheck boolean not null default false;
alter table public.service_types add column if not exists unit_th text check (unit_th is null or length(unit_th) <= 30);
alter table public.service_types add column if not exists unit_en text check (unit_en is null or length(unit_en) <= 30);
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid = 'public.service_types'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%per_sqm%' loop
    execute format('alter table public.service_types drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.service_types add constraint service_types_price_mode_check check (price_mode in ('fixed', 'per_sqm', 'per_unit', 'quote'));

-- 2) ใบงาน: จำนวนหน่วย + ตัวเลือกเสริมที่เลือก (ราคาล็อกตอนขอ)
alter table public.service_orders add column if not exists units numeric(10, 2) check (units is null or (units > 0 and units < 1000000));
alter table public.service_orders add column if not exists options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 12);

-- 3) ผู้ทดลอง (โหมด pilot): เห็น/ขอบริการที่ตั้งเป็น "เฉพาะผู้ทดลอง" ได้ (เจ้าหน้าที่/แอดมินเห็นเสมอ)
create table if not exists public.service_pilot_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_by uuid, created_at timestamptz not null default now()
);

-- 4) ไฟล์ส่งมอบ + ตรวจซ้ำ
create table if not exists public.service_deliverables (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  kind text not null check (kind in ('file', 'link')),
  label text check (label is null or length(label) <= 160),
  storage_path text, url text check (url is null or length(url) <= 600),
  mime text, size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  uploaded_by uuid not null, created_at timestamptz not null default now(),
  constraint service_deliverables_kind_ck check ((kind = 'file' and storage_path is not null) or (kind = 'link' and url is not null))
);
create index if not exists service_deliverables_order_idx on public.service_deliverables (order_id, created_at);
alter table public.service_findings add column if not exists fix_status text check (fix_status is null or fix_status in ('fixed', 'not_fixed'));
alter table public.service_findings add column if not exists fix_note text check (fix_note is null or length(fix_note) <= 600);
alter table public.service_findings add column if not exists rechecked_at timestamptz;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('service-deliverables', 'service-deliverables', false, 26214400, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip'])
on conflict (id) do nothing;

-- 5) ส่งต่อพันธมิตร (สินเชื่อ/ประกัน): ข้อมูลที่ส่งเข้ารหัส + ความยินยอมระบุชื่อพันธมิตร
create table if not exists public.referral_partners (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('loan', 'insurance')),
  name text not null check (length(name) between 2 and 120),
  contact_email text check (contact_email is null or length(contact_email) <= 160),
  terms_note text check (terms_note is null or length(terms_note) <= 600),
  commission_pct numeric(5, 2) check (commission_pct is null or commission_pct between 0 and 100),
  active boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.service_referrals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  partner_id uuid not null references public.referral_partners (id) on delete restrict,
  kind text not null check (kind in ('loan', 'insurance')),
  listing_id uuid references public.listings (id) on delete set null,
  payload_enc text,
  consent_at timestamptz not null, consent_text text not null check (length(consent_text) between 10 and 1200),
  status text not null default 'new' check (status in ('new', 'sent', 'contacted', 'approved', 'declined', 'closed', 'withdrawn')),
  partner_ref text check (partner_ref is null or length(partner_ref) <= 120),
  commission_status text not null default 'none' check (commission_status in ('none', 'expected', 'invoiced', 'received')),
  commission_thb numeric(12, 2) check (commission_thb is null or commission_thb >= 0),
  token_hash text, token_expires_at timestamptz, sent_at timestamptz,
  note text check (note is null or length(note) <= 600),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint service_referrals_withdrawn_ck check (status <> 'withdrawn' or payload_enc is null)
);
create index if not exists service_referrals_user_idx on public.service_referrals (user_id, created_at desc);
create index if not exists service_referrals_status_idx on public.service_referrals (status, created_at);
create unique index if not exists service_referrals_token_idx on public.service_referrals (token_hash) where token_hash is not null;
create or replace function public.service_referrals_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
revoke all on function public.service_referrals_touch() from public, anon, authenticated;
grant execute on function public.service_referrals_touch() to service_role;
drop trigger if exists service_referrals_touch on public.service_referrals;
create trigger service_referrals_touch before update on public.service_referrals for each row execute function public.service_referrals_touch();
drop trigger if exists audit_service_referrals on public.service_referrals;
create trigger audit_service_referrals after update on public.service_referrals
  for each row execute function public.audit_row_change('status,commission_status', 'updated_at,payload_enc,token_hash,token_expires_at');

-- 6) RLS
do $$ declare t text; begin
  foreach t in array array['service_pilot_users', 'service_deliverables', 'referral_partners', 'service_referrals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
drop policy if exists service_pilot_users_select on public.service_pilot_users;
create policy service_pilot_users_select on public.service_pilot_users for select to authenticated using ((select public.is_staff_me()));
drop policy if exists service_deliverables_select on public.service_deliverables;
create policy service_deliverables_select on public.service_deliverables for select to authenticated using (public.can_see_service_report(order_id));
drop policy if exists referral_partners_select on public.referral_partners;
create policy referral_partners_select on public.referral_partners for select to authenticated using ((select public.is_staff_me()));
drop policy if exists service_referrals_select on public.service_referrals;
create policy service_referrals_select on public.service_referrals for select to authenticated using (user_id = (select auth.uid()) or (select public.is_staff_me()));

-- 7) โหมดส่งมอบ/ตรวจซ้ำ + คำอธิบายของบริการที่ส่งมอบเป็นไฟล์ (ตั้งเฉพาะแถวที่ยังว่าง)
update public.service_types set report_mode = 'files' where code = 'photo_drone';
update public.service_types set report_mode = 'files' where code = 'appraisal';
update public.service_types set report_mode = 'files' where code = 'land_survey';
update public.service_types set report_mode = 'files' where code = 'contract_review';
update public.service_types set report_mode = 'files' where code = 'translation';
update public.service_types set report_mode = 'files' where code = 'tax_advice';
update public.service_types set report_mode = 'both' where code = 'proxy_visit';
update public.service_types set report_mode = 'both' where code = 'repair_estimate';
update public.service_types set desc_th = 'ถ่ายภาพมืออาชีพ/โดรน/ทัวร์ 360°/วิดีโอสำหรับประกาศขาย-เช่า ส่งมอบเป็นไฟล์ภาพต้นฉบับและลิงก์วิดีโอ', desc_en = 'Professional photo, drone, 360° tour and video for your listing — delivered as original image files and video links' where code = 'photo_drone' and desc_th is null;
update public.service_types set desc_th = 'ประเมินราคาอิสระโดยผู้ประเมินที่มีใบอนุญาต ส่งมอบรายงานประเมินเป็นไฟล์ PDF', desc_en = 'Independent appraisal by a licensed appraiser, delivered as a PDF report' where code = 'appraisal' and desc_th is null;
update public.service_types set desc_th = 'รังวัด/ตรวจแนวเขต/ระดับดิน/ทดสอบดิน ส่งมอบผลรังวัดเป็นไฟล์', desc_en = 'Land survey, boundary, levels and soil test, delivered as files' where code = 'land_survey' and desc_th is null;
update public.service_types set desc_th = 'ทนายความที่มีใบอนุญาตร่าง/ตรวจสัญญา ส่งมอบความเห็นและไฟล์สัญญาที่แก้ไข (NSpace ไม่ให้คำปรึกษากฎหมายเอง)', desc_en = 'A licensed lawyer drafts or reviews your contract and returns comments and a marked-up file (NSpace itself gives no legal advice)' where code = 'contract_review' and desc_th is null;
update public.service_types set desc_th = 'แปลเอกสารรับรอง ไทย/อังกฤษ/จีน ราคาต่อหน้า ส่งมอบคำแปลเป็นไฟล์', desc_en = 'Certified translation Thai/English/Chinese, priced per page, delivered as files' where code = 'translation' and desc_th is null;
update public.service_types set desc_th = 'ที่ปรึกษาภาษีโอน/รายได้ค่าเช่า ส่งมอบบันทึกคำแนะนำและตัวเลขคำนวณเป็นไฟล์ (เป็นความเห็นของผู้ให้บริการ ไม่ใช่ NSpace)', desc_en = 'Transfer and rental-income tax adviser; a memo and calculations are delivered as files (the provider''s opinion, not NSpace''s)' where code = 'tax_advice' and desc_th is null;
update public.service_types set desc_th = 'ตัวแทนไปดูทรัพย์แทนคุณ ทั้งกลางวัน/กลางคืน เสียง น้ำท่วม จราจร พร้อมรายงานและวิดีโอ', desc_en = 'A representative visits the property for you — day and night, noise, flooding, traffic — with a report and video' where code = 'proxy_visit' and desc_th is null;
update public.service_types set desc_th = 'ประเมินค่าซ่อม/รีโนเวตก่อนซื้อ แยกตามงาน พร้อมช่วงราคาและไฟล์ BOQ เบื้องต้น', desc_en = 'Pre-purchase repair estimate by trade, with price ranges and an initial BOQ file' where code = 'repair_estimate' and desc_th is null;
update public.service_types set recheck = true where code = 'inspect_handover';
update public.service_types set unit_th = 'หน้า', unit_en = 'page' where code = 'translation';

-- 8) หัวข้อรายงานตรวจของบริการที่เหลือ + แม่แบบปรับฮวงจุ้ย
update public.service_types set checklist = '[{"th": "ย่านและสภาพแวดล้อมรอบทรัพย์ (กลางวัน)", "en": "Neighbourhood and surroundings (daytime)"}, {"th": "ย่านช่วงเย็น/กลางคืน (เสียง แสง ความปลอดภัย)", "en": "Neighbourhood in the evening / at night (noise, light, safety)"}, {"th": "การจราจรและการเดินทาง", "en": "Traffic and commute"}, {"th": "น้ำท่วมและการระบายน้ำ", "en": "Flooding and drainage"}, {"th": "สภาพภายนอกทรัพย์", "en": "Exterior condition"}, {"th": "สภาพภายใน (ถ้าเข้าได้)", "en": "Interior condition (if accessible)"}, {"th": "เพื่อนบ้าน/นิติบุคคล/ส่วนกลาง", "en": "Neighbours, juristic person and common areas"}]'::jsonb where code = 'proxy_visit' and checklist = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "โครงสร้างและผนัง", "en": "Structure and walls"}, {"th": "พื้น ฝ้า และสี", "en": "Floors, ceilings and paint"}, {"th": "ระบบไฟฟ้า", "en": "Electrical"}, {"th": "ระบบน้ำและสุขาภิบาล", "en": "Plumbing and sanitary"}, {"th": "หลังคาและกันซึม", "en": "Roof and waterproofing"}, {"th": "ประตู หน้าต่าง ครัว", "en": "Doors, windows and kitchen"}, {"th": "งานภายนอกและภูมิทัศน์", "en": "Exterior and landscape"}]'::jsonb where code = 'repair_estimate' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "ตรวจรายงานและหน้างาน", "en": "Review the report and the site", "weight": 20}, {"th": "วางแผนจัดผัง", "en": "Plan the layout changes", "weight": 20}, {"th": "ปรับ/ย้าย/ติดตั้ง", "en": "Adjust, move and install", "weight": 45}, {"th": "ตรวจซ้ำและส่งมอบ", "en": "Re-check and hand over", "weight": 15}]'::jsonb where code = 'fengshui_adjust' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "ปรับตามรายงานฮวงจุ้ยครบทุกข้อที่ตกลง", "en": "Every agreed feng shui item adjusted"}, {"th": "ไม่กระทบโครงสร้างและระบบไฟ-น้ำ", "en": "No impact on structure, electrical or plumbing"}, {"th": "ถ่ายภาพก่อน-หลังครบ", "en": "Before and after photos complete"}, {"th": "อธิบายวิธีดูแลต่อให้เจ้าของ", "en": "Upkeep explained to the owner"}]'::jsonb where code = 'fengshui_adjust' and checklist = '[]'::jsonb;
