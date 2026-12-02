#!/usr/bin/env python3
# สร้าง supabase/migrations/20261216000100_phase12d_visits.sql (เฟส 12-D/E) — โฟลว์ "นัดเข้าทำ" + รายงานตรวจ + จ่ายผู้ให้บริการ + แม่แบบ W2/W3
import json, pathlib

def q(s): return "'" + str(s).replace("'", "''") + "'"
def jq(o): return q(json.dumps(o, ensure_ascii=False)) + "::jsonb"

# หัวข้อรายงานตรวจ (ผู้ตรวจต้องลงผลครบทุกหัวข้อก่อนส่งรายงาน)
SECTIONS = {
 "inspect_property": [
  ("โครงสร้าง ผนัง พื้น เพดาน", "Structure, walls, floors and ceilings"), ("หลังคาและฝ้าเพดาน", "Roof and ceiling"), ("ระบบไฟฟ้า", "Electrical system"),
  ("ระบบประปาและสุขาภิบาล", "Plumbing and sanitary"), ("กันซึม ความชื้น รอยรั่ว", "Waterproofing, damp and leaks"), ("ประตู หน้าต่าง", "Doors and windows"),
  ("ระบบปรับอากาศ", "Air-conditioning"), ("ภายนอก รั้ว ระบายน้ำรอบบ้าน", "Exterior, fence and site drainage"), ("ปลวกและแมลง", "Termites and pests"), ("ความปลอดภัย ทางหนีไฟ", "Safety and fire exits")],
 "inspect_handover": [
  ("งานสีและผนัง", "Paint and walls"), ("พื้นและกระเบื้อง", "Floors and tiles"), ("ประตู หน้าต่าง อุปกรณ์", "Doors, windows and hardware"), ("ห้องน้ำและสุขภัณฑ์", "Bathrooms and fixtures"),
  ("ระบบไฟฟ้าและสวิตช์", "Electrical and switches"), ("ระบบน้ำและความดัน", "Water supply and pressure"), ("ครัวและตู้", "Kitchen and cabinets"), ("พื้นที่ส่วนกลาง/ภายนอก", "Common areas / exterior")],
 "legal_dd": [
  ("เอกสารสิทธิ์/โฉนดและรูปแปลง", "Title deed and plot"), ("ภาระผูกพัน จำนอง อายัด", "Encumbrances, mortgage and seizures"), ("ผังเมืองและเวนคืน", "Zoning and expropriation"),
  ("ใบอนุญาตก่อสร้างและแบบ", "Building permits and plans"), ("ทางเข้าออกและสาธารณูปโภค", "Access and utilities"), ("ภาษี ค่าส่วนกลาง หนี้ค้าง", "Taxes, common fees and arrears")],
 "home_checkup": [
  ("โครงสร้างและรอยร้าว", "Structure and cracks"), ("หลังคาและรางน้ำ", "Roof and gutters"), ("ไฟฟ้าและเบรกเกอร์", "Electrical and breakers"), ("ประปาและท่อ", "Plumbing and pipes"),
  ("แอร์และระบายอากาศ", "Air-con and ventilation"), ("ปลวกและแมลง", "Termites and pests"), ("ภายนอกและสวน", "Exterior and garden")],
 "flood_risk": [
  ("ประวัติน้ำท่วมพื้นที่", "Local flood history"), ("ระดับพื้นที่เทียบถนนและทางน้ำ", "Plot level vs road and watercourses"), ("ระบบระบายน้ำรอบพื้นที่", "Surrounding drainage"), ("มาตรการป้องกันที่ควรทำ", "Recommended protection")],
}

# แม่แบบบริการแบบโปรเจกต์ (phase รวม 100) + หัวข้อตรวจรับ — ยังคง "ปิด" จนแอดมินตั้งราคา/เปิดเอง
PROJECTS = {
 "interior_design": ([("สำรวจพื้นที่และรับโจทย์", "Site survey and brief", 10), ("ออกแบบและแบบ 3D", "Design and 3D visuals", 25), ("งานรื้อ/ช่าง/ไฟ-น้ำ", "Demolition, trades, electrical and plumbing", 20), ("งานบิลต์อิน/เฟอร์นิเจอร์", "Built-ins and furniture", 30), ("ตกแต่งและส่งมอบ", "Styling and handover", 15)],
   [("ตรงตามแบบ 3D ที่อนุมัติ", "Matches the approved 3D design"), ("งานบิลต์อินแน่น เรียบ ไม่มีรอยขีดข่วน", "Built-ins solid, smooth and unscratched"), ("ไฟ/สวิตช์ใช้งานได้ครบ", "Lights and switches all work"), ("ความสะอาดก่อนส่งมอบ", "Clean at handover")]),
 "extension_build": ([("ออกแบบ/ขออนุญาต", "Design and permits", 15), ("ฐานราก", "Foundation", 20), ("โครงสร้าง", "Structure", 30), ("งานระบบและหลังคา", "MEP and roof", 20), ("งานสถาปัตย์และส่งมอบ", "Finishes and handover", 15)],
   [("ตรงตามแบบและใบอนุญาต", "Matches approved plans and permit"), ("โครงสร้างแน่นหนา ไม่มีรอยร้าว", "Structure solid, no cracks"), ("ระบบไฟ-น้ำผ่านการทดสอบ", "Electrical and plumbing tested"), ("งานกันซึมหลังคา/ผนังเรียบร้อย", "Roof and wall waterproofing done")]),
 "roof_waterproof": ([("ตรวจจุดรั่วและเตรียมพื้นผิว", "Leak inspection and surface prep", 25), ("ซ่อม/เปลี่ยนวัสดุ", "Repair or replace materials", 40), ("ทาวัสดุกันซึม", "Waterproof coating", 25), ("ทดสอบขังน้ำ/ฉีดน้ำ", "Water test", 10)],
   [("ผ่านการทดสอบขังน้ำ/ฉีดน้ำ ไม่รั่วซึม", "Passed water test, no leaks"), ("วัสดุตรงตามที่ตกลง", "Materials as agreed"), ("รอยต่อและขอบเรียบร้อย", "Joints and edges neat"), ("เก็บกวาดพื้นที่", "Site cleaned up")]),
 "paint_floor": ([("ป้องกันและเตรียมผิว", "Protection and surface prep", 25), ("ทา/ปู/ติดตั้ง", "Painting, laying or installing", 55), ("แก้จุดบกพร่อง", "Touch-ups", 10), ("ทำความสะอาดส่งมอบ", "Cleaning and handover", 10)],
   [("สี/พื้นเรียบ สม่ำเสมอ ไม่มีรอยแปรง", "Even finish, no brush marks"), ("รอยต่อและขอบสวย", "Joints and edges neat"), ("ไม่มีรอยด่าง/ฟองอากาศ", "No stains or bubbles"), ("เฟอร์นิเจอร์และพื้นที่ใกล้เคียงไม่เสียหาย", "No damage to nearby items")]),
 "mep_upgrade": ([("สำรวจและวางแผนระบบ", "Survey and system plan", 15), ("เดินท่อ/สายไฟ", "Pipes and wiring", 45), ("ติดตั้งอุปกรณ์", "Fixtures and equipment", 25), ("ทดสอบและส่งมอบ", "Testing and handover", 15)],
   [("ทดสอบแรงดันน้ำ/ไม่รั่ว", "Water pressure OK, no leaks"), ("เบรกเกอร์และสายดินถูกต้อง", "Breakers and earthing correct"), ("มีแบบ/แผนผังหลังงานจริง", "As-built diagram provided"), ("อุปกรณ์ใช้งานได้ครบ", "All fixtures work")]),
 "solar": ([("สำรวจหลังคาและออกแบบ", "Roof survey and design", 15), ("ขออนุญาต/เชื่อมระบบ", "Permits and grid application", 15), ("ติดตั้งแผงและอินเวอร์เตอร์", "Panels and inverter install", 50), ("ทดสอบและเดินระบบ", "Commissioning", 20)],
   [("กำลังผลิตตามสเปก", "Output matches spec"), ("แผงยึดแน่นและกันน้ำรอบจุดเจาะ", "Panels secure, penetrations sealed"), ("อินเวอร์เตอร์/แอปมอนิเตอร์ใช้งานได้", "Inverter and monitoring app work"), ("เอกสารรับประกันครบ", "Warranty documents provided")]),
 "ev_charger": ([("สำรวจและเลือกตำแหน่ง", "Survey and location", 20), ("เดินสาย/ติดตั้ง", "Cabling and install", 55), ("ทดสอบและส่งมอบ", "Testing and handover", 25)],
   [("สายและเบรกเกอร์ขนาดถูกต้อง", "Cable and breaker correctly rated"), ("ชาร์จรถได้จริง", "Charges a car successfully"), ("ติดตั้งแน่นหนา กันน้ำ", "Mounted securely, weatherproof"), ("สอนใช้งาน/ส่งคู่มือ", "Usage demo and manual")]),
 "cctv_smart": ([("สำรวจและวางตำแหน่งกล้อง", "Survey and camera placement", 20), ("เดินสายและติดตั้ง", "Cabling and install", 50), ("ตั้งค่าแอป/ระบบ", "App and system setup", 20), ("สอนใช้งานและส่งมอบ", "Training and handover", 10)],
   [("กล้องครอบคลุมจุดที่ตกลง", "Camera coverage as agreed"), ("ภาพชัดทั้งกลางวัน/กลางคืน", "Clear day and night"), ("ดูผ่านมือถือได้", "Viewable on phone"), ("เปลี่ยนรหัสผ่านเริ่มต้นแล้ว", "Default passwords changed")]),
 "pool_build": ([("ออกแบบและขุด", "Design and excavation", 20), ("โครงสร้างและเหล็ก/คอนกรีต", "Structure and concrete", 30), ("ระบบกรองและท่อ", "Filtration and plumbing", 20), ("ปูผิวและกันซึม", "Finishing and waterproofing", 20), ("เติมน้ำ ทดสอบ ส่งมอบ", "Fill, test and handover", 10)],
   [("ไม่รั่วซึม (ทดสอบระดับน้ำ)", "No leakage (water-level test)"), ("ปั๊ม/ระบบกรองทำงานปกติ", "Pump and filter work"), ("ไฟใต้น้ำและระบบไฟปลอดภัย", "Underwater lights and electrical safe"), ("สอนดูแลสระ", "Pool care handover")]),
 "fence_gate": ([("วางแนวและเตรียมพื้นที่", "Layout and site prep", 20), ("ฐานและเสา", "Footings and posts", 35), ("ติดตั้งรั้ว/ประตู/หลังคา", "Fence, gate or roof install", 35), ("ทาสี/เก็บงาน", "Paint and finishing", 10)],
   [("แนวตรง ได้ระดับ", "Straight and level"), ("ประตูเปิด-ปิดสนิท", "Gate opens and closes properly"), ("กันสนิม/ทาสีเรียบร้อย", "Rust-proofed and painted"), ("ฐานแน่น ไม่โยก", "Footings firm")]),
 "demolition": ([("ตรวจสอบและป้องกันพื้นที่", "Inspection and protection", 20), ("รื้อถอน", "Demolition", 50), ("ขนย้ายเศษวัสดุ", "Debris removal", 25), ("ทำความสะอาดพื้นที่", "Site cleanup", 5)],
   [("รื้อตามขอบเขตที่ตกลงเท่านั้น", "Demolished only the agreed scope"), ("ไม่เสียหายต่อโครงสร้าง/ระบบที่ต้องคงไว้", "No damage to retained structure or systems"), ("ขนเศษออกหมด", "All debris removed"), ("มีใบกำกับ/ที่ทิ้งเศษถูกต้อง", "Proper disposal documentation")]),
 "presale_makeover": ([("ประเมินและวางแผนงบ", "Assessment and budget plan", 15), ("ซ่อม/ทาสี/ปรับปรุงจุดขาย", "Repairs, paint and key upgrades", 50), ("จัดแต่งและทำความสะอาด", "Styling and cleaning", 25), ("ถ่ายภาพก่อน-หลัง", "Before/after photos", 10)],
   [("จุดบกพร่องที่ตกลงซ่อมครบ", "Agreed defects fixed"), ("ทาสี/ตกแต่งสวยเรียบร้อย", "Paint and styling neat"), ("พร้อมถ่ายภาพประกาศขาย", "Ready for listing photos"), ("ค่าใช้จ่ายตรงตามงบ", "Cost within budget")]),
 "furnish_to_rent": ([("วางแผนชุดเฟอร์นิเจอร์", "Furniture pack planning", 15), ("จัดซื้อ/จัดส่ง", "Purchase and delivery", 35), ("ประกอบและจัดวาง", "Assembly and placement", 35), ("ตรวจนับและส่งมอบ", "Inventory check and handover", 15)],
   [("เฟอร์นิเจอร์ครบตามรายการ", "Furniture matches inventory list"), ("ประกอบแน่น ใช้งานได้", "Assembled firmly, working"), ("ไม่มีรอยชำรุดแรกรับ", "No defects on arrival"), ("มีรายการทรัพย์สินให้ผู้เช่าเซ็นรับ", "Inventory sheet for tenant sign-off")]),
}
# บริการที่เป็น "ต่อเนื่อง": จำนวนครั้ง/ช่วงห่าง (ปรับได้ในแค็ตตาล็อกแอดมิน)
VISITS = {"pool_care": (4, 7), "garden_care": (4, 7), "housekeeping": (4, 7), "vacant_watch": (4, 7), "aircon_care": (1, 1), "pest_control": (1, 1)}

out = []
out.append("""-- เฟส 12-D/E: โฟลว์ "นัดเข้าทำ" (report/once/recurring) + รายงานตรวจ (findings) + จ่ายผู้ให้บริการ (payouts) + แม่แบบ W2/W3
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
""")

out.append("-- 6) แม่แบบหัวข้อรายงานตรวจ (ตั้งเฉพาะแถวที่ยังว่าง — ไม่ทับที่แอดมินแก้แล้ว)")
for code, rows in SECTIONS.items():
    out.append(f"update public.service_types set checklist = {jq([{'th': a, 'en': b} for a, b in rows])} where code = {q(code)} and checklist = '[]'::jsonb;")
out.append("\n-- 7) แม่แบบ phase + หัวข้อตรวจรับของบริการโปรเจกต์ W2/W3 (ยังปิดอยู่ — แอดมินตั้งราคาแล้วเปิดเอง)")
for code, (ph, ck) in PROJECTS.items():
    assert sum(w for _, _, w in ph) == 100, code
    out.append(f"update public.service_types set phases = {jq([{'th': a, 'en': b, 'weight': w} for a, b, w in ph])} where code = {q(code)} and phases = '[]'::jsonb;")
    out.append(f"update public.service_types set checklist = {jq([{'th': a, 'en': b} for a, b in ck])} where code = {q(code)} and checklist = '[]'::jsonb;")
out.append("\n-- 8) จำนวนครั้งเข้าทำของบริการต่อเนื่อง")
for code, (n, e) in VISITS.items():
    out.append(f"update public.service_types set visits = {n}, visit_every_days = {e} where code = {q(code)};")
out.append("")
pathlib.Path("supabase/migrations/20261216000100_phase12d_visits.sql").write_text("\n".join(out), encoding="utf-8")
print("ok")
