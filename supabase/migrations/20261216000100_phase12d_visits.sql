-- เฟส 12-D/E: โฟลว์ "นัดเข้าทำ" (report/once/recurring) + รายงานตรวจ (findings) + จ่ายผู้ให้บริการ (payouts) + แม่แบบ W2/W3
-- สร้างจาก scripts/gen-services-d-migration.py (อย่าแก้ไฟล์ migration ตรงๆ) · idempotent · ทนช่วง migration

-- 1) ทรานซิชันเพิ่ม: matched→awaiting_deposit (ผู้ให้บริการรับนัดราคาตายตัว), accepted→closed (ไม่มีประกัน)
create or replace function public.service_order_transition_ok(a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select a = b or exists (select 1 from (values
    ('requested','matched'), ('requested','cancelled'),
    ('matched','survey'), ('matched','requested'), ('matched','cancelled'), ('matched','awaiting_deposit'),
    ('survey','quoted'), ('survey','cancelled'),
    ('quoted','survey'), ('quoted','awaiting_deposit'), ('quoted','cancelled'),
    ('awaiting_deposit','scheduled'), ('awaiting_deposit','cancelled'),
    ('scheduled','in_progress'), ('scheduled','cancelled'),
    ('in_progress','ready_for_inspection'), ('in_progress','paused'), ('in_progress','disputed'), ('in_progress','cancelled'),
    ('paused','in_progress'), ('paused','cancelled'),
    ('ready_for_inspection','rework'), ('ready_for_inspection','accepted'), ('ready_for_inspection','disputed'),
    ('rework','ready_for_inspection'), ('rework','disputed'),
    ('accepted','awaiting_retention'), ('accepted','warranty'), ('accepted','closed'),
    ('awaiting_retention','warranty'),
    ('warranty','closed'), ('warranty','disputed'),
    ('disputed','in_progress'), ('disputed','ready_for_inspection'), ('disputed','rework'), ('disputed','warranty'), ('disputed','cancelled'), ('disputed','closed')
  ) as t(x, y) where t.x = a and t.y = b)
$$;

-- 2) แค็ตตาล็อก: จำนวนครั้งเข้าทำ/ช่วงห่าง (บริการต่อเนื่อง)
alter table public.service_types add column if not exists visits smallint not null default 1 check (visits between 1 and 52);
alter table public.service_types add column if not exists visit_every_days smallint not null default 7 check (visit_every_days between 1 and 90);

-- 3) รูปประเภท finding (หลักฐานในรายงานตรวจ)
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid = 'public.service_media'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%''inspection''%' and pg_get_constraintdef(oid) ilike '%kind%' loop
    execute format('alter table public.service_media drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.service_media add constraint service_media_kind_check check (kind in ('request', 'log', 'inspection', 'defect', 'fix', 'claim', 'finding'));

-- 4) รายงานตรวจ: ข้อพบ + สรุป
create table if not exists public.service_findings (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  seq smallint not null default 1,
  section text not null check (length(section) between 1 and 120),
  severity text not null check (severity in ('ok', 'minor', 'major', 'critical')),
  title text not null check (length(title) between 3 and 160),
  detail text check (detail is null or length(detail) <= 1000),
  cost_min numeric(12, 2) check (cost_min is null or cost_min >= 0),
  cost_max numeric(12, 2) check (cost_max is null or cost_max >= 0),
  created_at timestamptz not null default now(),
  constraint service_findings_cost_ck check (cost_min is null or cost_max is null or cost_max >= cost_min)
);
create index if not exists service_findings_order_idx on public.service_findings (order_id, seq);

create table if not exists public.service_reports (
  order_id uuid primary key references public.service_orders (id) on delete cascade,
  summary text not null check (length(summary) between 10 and 2000),
  score smallint not null check (score between 0 and 100),
  repair_min numeric(12, 2) not null default 0 check (repair_min >= 0),
  repair_max numeric(12, 2) not null default 0 check (repair_max >= 0),
  created_by uuid not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- 5) จ่ายผู้ให้บริการ (12-E): หนึ่งใบงานหนึ่งรายการ สร้างตอนลูกค้ารับมอบงาน; ลูกค้าไม่เห็น (มีค่าธรรมเนียมแพลตฟอร์ม)
create table if not exists public.service_payouts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.service_orders (id) on delete restrict,
  provider_id uuid not null references public.service_providers (id) on delete restrict,
  gross_thb numeric(12, 2) not null check (gross_thb >= 0),
  fee_thb numeric(12, 2) not null check (fee_thb >= 0),
  net_thb numeric(12, 2) not null check (net_thb >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid')),
  reference text check (reference is null or length(reference) <= 120),
  note text check (note is null or length(note) <= 300),
  paid_by uuid, paid_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint service_payouts_paid_ck check (status = 'pending' or (paid_by is not null and paid_at is not null and reference is not null)),
  constraint service_payouts_sum_ck check (net_thb = gross_thb - fee_thb)
);
create index if not exists service_payouts_status_idx on public.service_payouts (status, created_at);
create index if not exists service_payouts_provider_idx on public.service_payouts (provider_id);

create or replace function public.service_payouts_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'paid' and (new.status is distinct from old.status or new.net_thb is distinct from old.net_thb or new.reference is distinct from old.reference) then
    raise exception 'paid payout is locked' using errcode = '23514';
  end if;
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists service_payouts_guard on public.service_payouts;
create trigger service_payouts_guard before update on public.service_payouts for each row execute function public.service_payouts_guard();
drop trigger if exists audit_service_payouts on public.service_payouts;
create trigger audit_service_payouts after update on public.service_payouts
  for each row execute function public.audit_row_change('status,reference', 'updated_at');

-- ลูกค้าเห็นรายงานตรวจ "หลังส่งมอบ" เท่านั้น (ฉบับร่างของผู้ตรวจยังไม่เห็น); ผู้ให้บริการของใบงาน/เจ้าหน้าที่เห็นตลอด
create or replace function public.can_see_service_report(oid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.service_orders o
    where o.id = oid and (
      (o.customer_id = (select auth.uid()) and o.status in ('ready_for_inspection', 'accepted', 'awaiting_retention', 'warranty', 'closed', 'disputed'))
      or exists (select 1 from public.service_providers p where p.id = o.provider_id and p.owner_user = (select auth.uid()))
      or (select public.is_staff_me())
    )
  )
$$;
revoke all on function public.can_see_service_report(uuid) from public, anon;
grant execute on function public.can_see_service_report(uuid) to authenticated, service_role;

do $$ declare t text; begin
  foreach t in array array['service_findings', 'service_reports', 'service_payouts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
drop policy if exists service_findings_select on public.service_findings;
create policy service_findings_select on public.service_findings for select to authenticated using (public.can_see_service_report(order_id));
drop policy if exists service_reports_select on public.service_reports;
create policy service_reports_select on public.service_reports for select to authenticated using (public.can_see_service_report(order_id));
drop policy if exists service_payouts_select on public.service_payouts;
create policy service_payouts_select on public.service_payouts for select to authenticated using (
  (select public.is_staff_me()) or exists (select 1 from public.service_providers p where p.id = provider_id and p.owner_user = (select auth.uid()))
);

-- 6) แม่แบบหัวข้อรายงานตรวจ (ตั้งเฉพาะแถวที่ยังว่าง — ไม่ทับที่แอดมินแก้แล้ว)
update public.service_types set checklist = '[{"th": "โครงสร้าง ผนัง พื้น เพดาน", "en": "Structure, walls, floors and ceilings"}, {"th": "หลังคาและฝ้าเพดาน", "en": "Roof and ceiling"}, {"th": "ระบบไฟฟ้า", "en": "Electrical system"}, {"th": "ระบบประปาและสุขาภิบาล", "en": "Plumbing and sanitary"}, {"th": "กันซึม ความชื้น รอยรั่ว", "en": "Waterproofing, damp and leaks"}, {"th": "ประตู หน้าต่าง", "en": "Doors and windows"}, {"th": "ระบบปรับอากาศ", "en": "Air-conditioning"}, {"th": "ภายนอก รั้ว ระบายน้ำรอบบ้าน", "en": "Exterior, fence and site drainage"}, {"th": "ปลวกและแมลง", "en": "Termites and pests"}, {"th": "ความปลอดภัย ทางหนีไฟ", "en": "Safety and fire exits"}]'::jsonb where code = 'inspect_property' and checklist = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "งานสีและผนัง", "en": "Paint and walls"}, {"th": "พื้นและกระเบื้อง", "en": "Floors and tiles"}, {"th": "ประตู หน้าต่าง อุปกรณ์", "en": "Doors, windows and hardware"}, {"th": "ห้องน้ำและสุขภัณฑ์", "en": "Bathrooms and fixtures"}, {"th": "ระบบไฟฟ้าและสวิตช์", "en": "Electrical and switches"}, {"th": "ระบบน้ำและความดัน", "en": "Water supply and pressure"}, {"th": "ครัวและตู้", "en": "Kitchen and cabinets"}, {"th": "พื้นที่ส่วนกลาง/ภายนอก", "en": "Common areas / exterior"}]'::jsonb where code = 'inspect_handover' and checklist = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "เอกสารสิทธิ์/โฉนดและรูปแปลง", "en": "Title deed and plot"}, {"th": "ภาระผูกพัน จำนอง อายัด", "en": "Encumbrances, mortgage and seizures"}, {"th": "ผังเมืองและเวนคืน", "en": "Zoning and expropriation"}, {"th": "ใบอนุญาตก่อสร้างและแบบ", "en": "Building permits and plans"}, {"th": "ทางเข้าออกและสาธารณูปโภค", "en": "Access and utilities"}, {"th": "ภาษี ค่าส่วนกลาง หนี้ค้าง", "en": "Taxes, common fees and arrears"}]'::jsonb where code = 'legal_dd' and checklist = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "โครงสร้างและรอยร้าว", "en": "Structure and cracks"}, {"th": "หลังคาและรางน้ำ", "en": "Roof and gutters"}, {"th": "ไฟฟ้าและเบรกเกอร์", "en": "Electrical and breakers"}, {"th": "ประปาและท่อ", "en": "Plumbing and pipes"}, {"th": "แอร์และระบายอากาศ", "en": "Air-con and ventilation"}, {"th": "ปลวกและแมลง", "en": "Termites and pests"}, {"th": "ภายนอกและสวน", "en": "Exterior and garden"}]'::jsonb where code = 'home_checkup' and checklist = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "ประวัติน้ำท่วมพื้นที่", "en": "Local flood history"}, {"th": "ระดับพื้นที่เทียบถนนและทางน้ำ", "en": "Plot level vs road and watercourses"}, {"th": "ระบบระบายน้ำรอบพื้นที่", "en": "Surrounding drainage"}, {"th": "มาตรการป้องกันที่ควรทำ", "en": "Recommended protection"}]'::jsonb where code = 'flood_risk' and checklist = '[]'::jsonb;

-- 7) แม่แบบ phase + หัวข้อตรวจรับของบริการโปรเจกต์ W2/W3 (ยังปิดอยู่ — แอดมินตั้งราคาแล้วเปิดเอง)
update public.service_types set phases = '[{"th": "สำรวจพื้นที่และรับโจทย์", "en": "Site survey and brief", "weight": 10}, {"th": "ออกแบบและแบบ 3D", "en": "Design and 3D visuals", "weight": 25}, {"th": "งานรื้อ/ช่าง/ไฟ-น้ำ", "en": "Demolition, trades, electrical and plumbing", "weight": 20}, {"th": "งานบิลต์อิน/เฟอร์นิเจอร์", "en": "Built-ins and furniture", "weight": 30}, {"th": "ตกแต่งและส่งมอบ", "en": "Styling and handover", "weight": 15}]'::jsonb where code = 'interior_design' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "ตรงตามแบบ 3D ที่อนุมัติ", "en": "Matches the approved 3D design"}, {"th": "งานบิลต์อินแน่น เรียบ ไม่มีรอยขีดข่วน", "en": "Built-ins solid, smooth and unscratched"}, {"th": "ไฟ/สวิตช์ใช้งานได้ครบ", "en": "Lights and switches all work"}, {"th": "ความสะอาดก่อนส่งมอบ", "en": "Clean at handover"}]'::jsonb where code = 'interior_design' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "ออกแบบ/ขออนุญาต", "en": "Design and permits", "weight": 15}, {"th": "ฐานราก", "en": "Foundation", "weight": 20}, {"th": "โครงสร้าง", "en": "Structure", "weight": 30}, {"th": "งานระบบและหลังคา", "en": "MEP and roof", "weight": 20}, {"th": "งานสถาปัตย์และส่งมอบ", "en": "Finishes and handover", "weight": 15}]'::jsonb where code = 'extension_build' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "ตรงตามแบบและใบอนุญาต", "en": "Matches approved plans and permit"}, {"th": "โครงสร้างแน่นหนา ไม่มีรอยร้าว", "en": "Structure solid, no cracks"}, {"th": "ระบบไฟ-น้ำผ่านการทดสอบ", "en": "Electrical and plumbing tested"}, {"th": "งานกันซึมหลังคา/ผนังเรียบร้อย", "en": "Roof and wall waterproofing done"}]'::jsonb where code = 'extension_build' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "ตรวจจุดรั่วและเตรียมพื้นผิว", "en": "Leak inspection and surface prep", "weight": 25}, {"th": "ซ่อม/เปลี่ยนวัสดุ", "en": "Repair or replace materials", "weight": 40}, {"th": "ทาวัสดุกันซึม", "en": "Waterproof coating", "weight": 25}, {"th": "ทดสอบขังน้ำ/ฉีดน้ำ", "en": "Water test", "weight": 10}]'::jsonb where code = 'roof_waterproof' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "ผ่านการทดสอบขังน้ำ/ฉีดน้ำ ไม่รั่วซึม", "en": "Passed water test, no leaks"}, {"th": "วัสดุตรงตามที่ตกลง", "en": "Materials as agreed"}, {"th": "รอยต่อและขอบเรียบร้อย", "en": "Joints and edges neat"}, {"th": "เก็บกวาดพื้นที่", "en": "Site cleaned up"}]'::jsonb where code = 'roof_waterproof' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "ป้องกันและเตรียมผิว", "en": "Protection and surface prep", "weight": 25}, {"th": "ทา/ปู/ติดตั้ง", "en": "Painting, laying or installing", "weight": 55}, {"th": "แก้จุดบกพร่อง", "en": "Touch-ups", "weight": 10}, {"th": "ทำความสะอาดส่งมอบ", "en": "Cleaning and handover", "weight": 10}]'::jsonb where code = 'paint_floor' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "สี/พื้นเรียบ สม่ำเสมอ ไม่มีรอยแปรง", "en": "Even finish, no brush marks"}, {"th": "รอยต่อและขอบสวย", "en": "Joints and edges neat"}, {"th": "ไม่มีรอยด่าง/ฟองอากาศ", "en": "No stains or bubbles"}, {"th": "เฟอร์นิเจอร์และพื้นที่ใกล้เคียงไม่เสียหาย", "en": "No damage to nearby items"}]'::jsonb where code = 'paint_floor' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "สำรวจและวางแผนระบบ", "en": "Survey and system plan", "weight": 15}, {"th": "เดินท่อ/สายไฟ", "en": "Pipes and wiring", "weight": 45}, {"th": "ติดตั้งอุปกรณ์", "en": "Fixtures and equipment", "weight": 25}, {"th": "ทดสอบและส่งมอบ", "en": "Testing and handover", "weight": 15}]'::jsonb where code = 'mep_upgrade' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "ทดสอบแรงดันน้ำ/ไม่รั่ว", "en": "Water pressure OK, no leaks"}, {"th": "เบรกเกอร์และสายดินถูกต้อง", "en": "Breakers and earthing correct"}, {"th": "มีแบบ/แผนผังหลังงานจริง", "en": "As-built diagram provided"}, {"th": "อุปกรณ์ใช้งานได้ครบ", "en": "All fixtures work"}]'::jsonb where code = 'mep_upgrade' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "สำรวจหลังคาและออกแบบ", "en": "Roof survey and design", "weight": 15}, {"th": "ขออนุญาต/เชื่อมระบบ", "en": "Permits and grid application", "weight": 15}, {"th": "ติดตั้งแผงและอินเวอร์เตอร์", "en": "Panels and inverter install", "weight": 50}, {"th": "ทดสอบและเดินระบบ", "en": "Commissioning", "weight": 20}]'::jsonb where code = 'solar' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "กำลังผลิตตามสเปก", "en": "Output matches spec"}, {"th": "แผงยึดแน่นและกันน้ำรอบจุดเจาะ", "en": "Panels secure, penetrations sealed"}, {"th": "อินเวอร์เตอร์/แอปมอนิเตอร์ใช้งานได้", "en": "Inverter and monitoring app work"}, {"th": "เอกสารรับประกันครบ", "en": "Warranty documents provided"}]'::jsonb where code = 'solar' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "สำรวจและเลือกตำแหน่ง", "en": "Survey and location", "weight": 20}, {"th": "เดินสาย/ติดตั้ง", "en": "Cabling and install", "weight": 55}, {"th": "ทดสอบและส่งมอบ", "en": "Testing and handover", "weight": 25}]'::jsonb where code = 'ev_charger' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "สายและเบรกเกอร์ขนาดถูกต้อง", "en": "Cable and breaker correctly rated"}, {"th": "ชาร์จรถได้จริง", "en": "Charges a car successfully"}, {"th": "ติดตั้งแน่นหนา กันน้ำ", "en": "Mounted securely, weatherproof"}, {"th": "สอนใช้งาน/ส่งคู่มือ", "en": "Usage demo and manual"}]'::jsonb where code = 'ev_charger' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "สำรวจและวางตำแหน่งกล้อง", "en": "Survey and camera placement", "weight": 20}, {"th": "เดินสายและติดตั้ง", "en": "Cabling and install", "weight": 50}, {"th": "ตั้งค่าแอป/ระบบ", "en": "App and system setup", "weight": 20}, {"th": "สอนใช้งานและส่งมอบ", "en": "Training and handover", "weight": 10}]'::jsonb where code = 'cctv_smart' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "กล้องครอบคลุมจุดที่ตกลง", "en": "Camera coverage as agreed"}, {"th": "ภาพชัดทั้งกลางวัน/กลางคืน", "en": "Clear day and night"}, {"th": "ดูผ่านมือถือได้", "en": "Viewable on phone"}, {"th": "เปลี่ยนรหัสผ่านเริ่มต้นแล้ว", "en": "Default passwords changed"}]'::jsonb where code = 'cctv_smart' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "ออกแบบและขุด", "en": "Design and excavation", "weight": 20}, {"th": "โครงสร้างและเหล็ก/คอนกรีต", "en": "Structure and concrete", "weight": 30}, {"th": "ระบบกรองและท่อ", "en": "Filtration and plumbing", "weight": 20}, {"th": "ปูผิวและกันซึม", "en": "Finishing and waterproofing", "weight": 20}, {"th": "เติมน้ำ ทดสอบ ส่งมอบ", "en": "Fill, test and handover", "weight": 10}]'::jsonb where code = 'pool_build' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "ไม่รั่วซึม (ทดสอบระดับน้ำ)", "en": "No leakage (water-level test)"}, {"th": "ปั๊ม/ระบบกรองทำงานปกติ", "en": "Pump and filter work"}, {"th": "ไฟใต้น้ำและระบบไฟปลอดภัย", "en": "Underwater lights and electrical safe"}, {"th": "สอนดูแลสระ", "en": "Pool care handover"}]'::jsonb where code = 'pool_build' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "วางแนวและเตรียมพื้นที่", "en": "Layout and site prep", "weight": 20}, {"th": "ฐานและเสา", "en": "Footings and posts", "weight": 35}, {"th": "ติดตั้งรั้ว/ประตู/หลังคา", "en": "Fence, gate or roof install", "weight": 35}, {"th": "ทาสี/เก็บงาน", "en": "Paint and finishing", "weight": 10}]'::jsonb where code = 'fence_gate' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "แนวตรง ได้ระดับ", "en": "Straight and level"}, {"th": "ประตูเปิด-ปิดสนิท", "en": "Gate opens and closes properly"}, {"th": "กันสนิม/ทาสีเรียบร้อย", "en": "Rust-proofed and painted"}, {"th": "ฐานแน่น ไม่โยก", "en": "Footings firm"}]'::jsonb where code = 'fence_gate' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "ตรวจสอบและป้องกันพื้นที่", "en": "Inspection and protection", "weight": 20}, {"th": "รื้อถอน", "en": "Demolition", "weight": 50}, {"th": "ขนย้ายเศษวัสดุ", "en": "Debris removal", "weight": 25}, {"th": "ทำความสะอาดพื้นที่", "en": "Site cleanup", "weight": 5}]'::jsonb where code = 'demolition' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "รื้อตามขอบเขตที่ตกลงเท่านั้น", "en": "Demolished only the agreed scope"}, {"th": "ไม่เสียหายต่อโครงสร้าง/ระบบที่ต้องคงไว้", "en": "No damage to retained structure or systems"}, {"th": "ขนเศษออกหมด", "en": "All debris removed"}, {"th": "มีใบกำกับ/ที่ทิ้งเศษถูกต้อง", "en": "Proper disposal documentation"}]'::jsonb where code = 'demolition' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "ประเมินและวางแผนงบ", "en": "Assessment and budget plan", "weight": 15}, {"th": "ซ่อม/ทาสี/ปรับปรุงจุดขาย", "en": "Repairs, paint and key upgrades", "weight": 50}, {"th": "จัดแต่งและทำความสะอาด", "en": "Styling and cleaning", "weight": 25}, {"th": "ถ่ายภาพก่อน-หลัง", "en": "Before/after photos", "weight": 10}]'::jsonb where code = 'presale_makeover' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "จุดบกพร่องที่ตกลงซ่อมครบ", "en": "Agreed defects fixed"}, {"th": "ทาสี/ตกแต่งสวยเรียบร้อย", "en": "Paint and styling neat"}, {"th": "พร้อมถ่ายภาพประกาศขาย", "en": "Ready for listing photos"}, {"th": "ค่าใช้จ่ายตรงตามงบ", "en": "Cost within budget"}]'::jsonb where code = 'presale_makeover' and checklist = '[]'::jsonb;
update public.service_types set phases = '[{"th": "วางแผนชุดเฟอร์นิเจอร์", "en": "Furniture pack planning", "weight": 15}, {"th": "จัดซื้อ/จัดส่ง", "en": "Purchase and delivery", "weight": 35}, {"th": "ประกอบและจัดวาง", "en": "Assembly and placement", "weight": 35}, {"th": "ตรวจนับและส่งมอบ", "en": "Inventory check and handover", "weight": 15}]'::jsonb where code = 'furnish_to_rent' and phases = '[]'::jsonb;
update public.service_types set checklist = '[{"th": "เฟอร์นิเจอร์ครบตามรายการ", "en": "Furniture matches inventory list"}, {"th": "ประกอบแน่น ใช้งานได้", "en": "Assembled firmly, working"}, {"th": "ไม่มีรอยชำรุดแรกรับ", "en": "No defects on arrival"}, {"th": "มีรายการทรัพย์สินให้ผู้เช่าเซ็นรับ", "en": "Inventory sheet for tenant sign-off"}]'::jsonb where code = 'furnish_to_rent' and checklist = '[]'::jsonb;

-- 8) จำนวนครั้งเข้าทำของบริการต่อเนื่อง
update public.service_types set visits = 4, visit_every_days = 7 where code = 'pool_care';
update public.service_types set visits = 4, visit_every_days = 7 where code = 'garden_care';
update public.service_types set visits = 4, visit_every_days = 7 where code = 'housekeeping';
update public.service_types set visits = 4, visit_every_days = 7 where code = 'vacant_watch';
update public.service_types set visits = 1, visit_every_days = 1 where code = 'aircon_care';
update public.service_types set visits = 1, visit_every_days = 1 where code = 'pest_control';
