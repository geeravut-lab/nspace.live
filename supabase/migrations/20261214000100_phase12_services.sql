-- เฟส 12 (12-A/B/C): NSpace Services — ตลาดบริการสำหรับทรัพย์ + ติดตามงานรายวัน + ตรวจรับ/ประกัน
-- สร้างจาก scripts/gen-services-migration.py + scripts/services-schema.sql (อย่าแก้ไฟล์ migration ตรงๆ)
-- ทุกตารางเปิด RLS · อ่านผ่านนโยบาย (ลูกค้า/ผู้ให้บริการของใบงาน/เจ้าหน้าที่) · เขียนด้วย service role (server) เท่านั้น
-- ทนช่วง migration: idempotent

-- ───────────────────────── บทบาท provider + ชนิดการชำระ "service" ─────────────────────────
alter table public.profiles drop constraint if exists profiles_roles_valid;
alter table public.profiles add constraint profiles_roles_valid
  check (roles <@ array['customer','owner','investor','agent','expert','provider','staff']::text[]);

do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid = 'public.payments'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%''boost''%' and pg_get_constraintdef(oid) ilike '%kind%' loop
    execute format('alter table public.payments drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.payments add constraint payments_kind_check
  check (kind in ('boost', 'plan', 'fs_report', 'fs_pack', 'expert', 'rent', 'service'));

-- ───────────────────────── แคตตาล็อก ─────────────────────────
create table if not exists public.service_types (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{2,40}$'),
  group_no smallint not null check (group_no between 1 and 6),
  num text not null check (num ~ '^[1-6]\.[0-9]{1,2}$'),
  flow text not null check (flow in ('report', 'project', 'recurring', 'once', 'referral')),
  wave smallint not null check (wave between 1 and 3),
  active boolean not null default false,
  sort integer not null default 0,
  name_th text not null check (length(name_th) between 2 and 160),
  name_en text not null check (length(name_en) between 2 and 160),
  name_zh text check (name_zh is null or length(name_zh) <= 160),
  desc_th text check (desc_th is null or length(desc_th) <= 600),
  desc_en text check (desc_en is null or length(desc_en) <= 600),
  price_mode text not null default 'quote' check (price_mode in ('fixed', 'per_sqm', 'quote')),
  base_price numeric(12, 2) check (base_price is null or base_price >= 0),
  fee_pct numeric(5, 2) not null default 12 check (fee_pct between 0 and 60),
  deposit_pct numeric(5, 2) not null default 30 check (deposit_pct between 0 and 100),
  progress_pct numeric(5, 2) not null default 40 check (progress_pct between 0 and 100),
  handover_pct numeric(5, 2) not null default 20 check (handover_pct between 0 and 100),
  retention_pct numeric(5, 2) not null default 10 check (retention_pct between 0 and 100),
  warranty_days integer not null default 90 check (warranty_days between 0 and 1825),
  min_photos smallint not null default 3 check (min_photos between 0 and 20),
  requires_license boolean not null default false,
  license_note text check (license_note is null or length(license_note) <= 300),
  phases jsonb not null default '[]'::jsonb check (jsonb_typeof(phases) = 'array' and pg_column_size(phases) <= 6000),
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array' and pg_column_size(checklist) <= 12000),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint service_types_pct_sum_ck check (deposit_pct + progress_pct + handover_pct + retention_pct = 100)
);

insert into public.service_types (code, group_no, num, flow, wave, active, sort, name_th, name_en, desc_th, desc_en, fee_pct, warranty_days, requires_license, phases, checklist) values
('inspect_property',1,'1.1','report',1,false,10,'ตรวจสภาพทรัพย์ก่อนตัดสินใจ (มือสอง) + ตัวเลือก: วิศวกรโครงสร้าง/รอยร้าว, ปลวก, กล้องความร้อน, ระบบไฟ-น้ำ','Pre-purchase property inspection',null,null,20,90,true,'[]'::jsonb,'[]'::jsonb),
('inspect_handover',1,'1.2','report',1,false,20,'ตรวจรับบ้าน/คอนโดใหม่ก่อนโอน + ตามแก้ข้อบกพร่องจนครบ','New home/condo handover inspection + follow-up fixes',null,null,20,90,true,'[]'::jsonb,'[]'::jsonb),
('legal_dd',1,'1.3','report',1,false,30,'ตรวจสอบกฎหมายทรัพย์ (โฉนด ภาระ ผังเมือง ใบอนุญาต หนี้นิติบุคคล) โดยทนาย','Legal due diligence on the property',null,null,20,90,true,'[]'::jsonb,'[]'::jsonb),
('proxy_visit',1,'1.4','report',2,false,40,'ตัวแทนไปดูทรัพย์แทน (กลางวัน/คืน เสียง น้ำท่วม จราจร + วิดีโอ) — เหมาะผู้ซื้อต่างชาติ/ต่างจังหวัด','Site visit on your behalf',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('repair_estimate',1,'1.5','report',2,false,50,'ประเมินค่าซ่อม/รีโนเวตก่อนซื้อ (BOQ เบื้องต้นต่อจากผลตรวจ)','Pre-purchase repair/renovation estimate',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('appraisal',1,'1.6','report',3,false,60,'ประเมินราคาอิสระ (appraisal)','Independent appraisal',null,null,20,90,true,'[]'::jsonb,'[]'::jsonb),
('land_survey',1,'1.7','report',3,false,70,'รังวัด/แนวเขต/ระดับดิน/ทดสอบดิน','Land survey / boundary / soil test',null,null,20,90,true,'[]'::jsonb,'[]'::jsonb),
('flood_risk',1,'1.8','report',3,false,80,'รายงานความเสี่ยงน้ำท่วม/สิ่งแวดล้อมแบบลงพื้นที่','Flood and environment risk report',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('contract_review',2,'2.1','report',3,false,90,'ทนายร่าง/ตรวจสัญญาจะซื้อจะขาย-เช่า','Sale/lease contract drafting and review',null,null,20,90,true,'[]'::jsonb,'[]'::jsonb),
('transfer_agent',2,'2.2','once',3,false,100,'ตัวแทนดำเนินการโอนที่สำนักงานที่ดิน (มอบอำนาจ)','Transfer agent at the Land Office',null,null,20,90,true,'[]'::jsonb,'[]'::jsonb),
('foreign_buyer_pack',2,'2.3','project',3,false,110,'แพ็กเกจผู้ซื้อต่างชาติ (ทนาย+FET+แปล+ล่าม)','Foreign buyer package',null,null,12,90,false,'[]'::jsonb,'[]'::jsonb),
('translation',2,'2.4','report',3,false,120,'แปลเอกสารรับรอง ไทย/อังกฤษ/จีน','Certified translation (TH/EN/ZH)',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('loan_referral',2,'2.5','referral',3,false,130,'สินเชื่อ/รีไฟแนนซ์ (ส่งต่อธนาคารพันธมิตร)','Home loan / refinance (referral)',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('insurance_referral',2,'2.6','referral',3,false,140,'ประกันภัยบ้าน/ประกันสินเชื่อ (ส่งต่อ)','Home insurance (referral)',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('tax_advice',2,'2.7','report',3,false,150,'ที่ปรึกษาภาษีโอน/รายได้ค่าเช่า','Property tax advice',null,null,20,90,true,'[]'::jsonb,'[]'::jsonb),
('renovation',3,'3.1','project',1,true,160,'รีโนเวตบ้าน/คอนโด','Home / condo renovation','รีโนเวตบ้านหรือคอนโด: ทีมสำรวจหน้างาน ประเมินราคาแยกรายการ แล้วทำงานพร้อมรายงานรายวันและตรวจรับในระบบ','Renovate a house or condo: a team surveys, quotes line by line, then works with daily photo reports and in-app acceptance',12,365,false,'[{"th": "สำรวจและเตรียมพื้นที่", "en": "Survey and site preparation", "weight": 10}, {"th": "รื้อถอน/งานโครงสร้างย่อย", "en": "Demolition / minor structure", "weight": 20}, {"th": "งานระบบไฟฟ้า-ประปา", "en": "Electrical and plumbing", "weight": 15}, {"th": "งานพื้น ผนัง และกันซึม", "en": "Flooring, walls and waterproofing", "weight": 25}, {"th": "งานสีและติดตั้ง", "en": "Painting and fittings", "weight": 20}, {"th": "ทำความสะอาดและส่งมอบ", "en": "Cleaning and handover", "weight": 10}]'::jsonb,'[{"th": "ผนังและสี: ไม่มีรอยแตก คราบ รอยแปรง", "en": "Walls and paint: no cracks, stains or brush marks"}, {"th": "พื้น/กระเบื้อง: เคาะแล้วไม่มีเสียงโพรง รอยต่อเรียบ", "en": "Floor / tiles: no hollow sound, joints even"}, {"th": "ประตู-หน้าต่าง: เปิดปิดล็อกได้ ซีลกันน้ำครบ", "en": "Doors and windows: open, close and lock; seals complete"}, {"th": "ไฟฟ้า: สวิตช์/ปลั๊กครบ ทดสอบเบรกเกอร์ ELCB และสายดิน", "en": "Electrical: switches and sockets complete; breaker, ELCB and earthing tested"}, {"th": "ประปา: ไม่รั่วซึม แรงดันดี ท่อระบายน้ำไหลดี", "en": "Plumbing: no leaks, good pressure, drains flow"}, {"th": "ห้องน้ำ: ทดสอบกันซึมขังน้ำ 24 ชั่วโมง", "en": "Bathroom: 24-hour waterproofing flood test"}, {"th": "แอร์/เครื่องใช้ที่ติดตั้ง ใช้งานได้", "en": "Installed air-con and appliances work"}, {"th": "งานเก็บรายละเอียดและซิลิโคนเรียบร้อย", "en": "Finishing details and silicone neat"}, {"th": "ความสะอาดและเก็บเศษวัสดุ", "en": "Cleanliness and debris removed"}, {"th": "ส่งมอบแบบ as-built ใบรับประกัน และคู่มือ", "en": "As-built drawings, warranty and manuals handed over"}]'::jsonb),
('interior_design',3,'3.2','project',2,false,170,'ออกแบบตกแต่งภายใน + จัดหาเฟอร์นิเจอร์ (Design & Build)','Interior design + furnishing (design & build)',null,null,12,90,false,'[]'::jsonb,'[]'::jsonb),
('landscape',3,'3.3','project',1,true,180,'ออกแบบ/ก่อสร้างภูมิทัศน์ + จัดสวน/ตกแต่งสวน','Landscape design, build and garden decoration','ออกแบบและจัดสวน ปรับภูมิทัศน์ ระบบรดน้ำ ไฟสวน พร้อมติดตามงานรายวันและตรวจรับ','Garden design and landscaping, irrigation and lighting, with daily progress and acceptance',12,365,false,'[{"th": "สำรวจและปรับระดับพื้นที่", "en": "Survey and levelling", "weight": 15}, {"th": "ระบบระบายน้ำ รดน้ำ และไฟสวน", "en": "Drainage, irrigation and lighting", "weight": 20}, {"th": "ปูพื้น ขอบ และโครงสร้างสวน", "en": "Paving, edging and garden structures", "weight": 25}, {"th": "ปลูกต้นไม้และจัดสวน", "en": "Planting and styling", "weight": 30}, {"th": "ทำความสะอาดและส่งมอบ", "en": "Cleaning and handover", "weight": 10}]'::jsonb,'[{"th": "ระดับและความลาดเอียง ไม่มีน้ำขัง", "en": "Levels and slopes — no standing water"}, {"th": "ต้นไม้ตรงตามแบบ ขนาด และสภาพ", "en": "Plants match the design in species, size and condition"}, {"th": "ระบบรดน้ำทำงานครบทุกโซน", "en": "Irrigation works in every zone"}, {"th": "ไฟสวน/ปั๊มทำงานปกติ", "en": "Garden lights and pumps work"}, {"th": "วัสดุปูพื้นและขอบเรียบ แน่น", "en": "Paving and edging even and firm"}, {"th": "ความสะอาดและเก็บเศษวัสดุ", "en": "Cleanliness and debris removed"}]'::jsonb),
('land_fill',3,'3.4','project',1,true,190,'ถมที่/ปรับระดับ/ปรับหน้าดิน (+ขั้นตอนขออนุญาตถ้าเข้าเกณฑ์)','Land filling / grading (with permit steps)','ถมที่และปรับระดับ ระบายน้ำ — ตรวจขั้นตอนขออนุญาตถ้าเข้าเกณฑ์ พร้อมรายงานรายวัน','Land filling and grading with drainage — permit steps checked when required — plus daily reports',12,90,false,'[{"th": "สำรวจและปักระดับ", "en": "Survey and level marking", "weight": 10}, {"th": "ขนดินและถม", "en": "Hauling and filling", "weight": 45}, {"th": "บดอัดและปรับระดับ", "en": "Compaction and grading", "weight": 30}, {"th": "ระบบระบายน้ำ", "en": "Drainage", "weight": 10}, {"th": "เก็บกวาดและส่งมอบ", "en": "Clean-up and handover", "weight": 5}]'::jsonb,'[{"th": "ระดับดินตามที่ตกลง (มีรูปไม้วัด/เลเซอร์)", "en": "Fill level as agreed (photo with staff gauge / laser)"}, {"th": "ดินที่ใช้ตามสเปก ไม่ปนขยะ", "en": "Fill material to spec, no rubbish"}, {"th": "บดอัดแน่น ไม่ทรุดตัว", "en": "Compacted firmly, no settlement"}, {"th": "ระบายน้ำดี ไม่กระทบที่ดินข้างเคียง", "en": "Drainage good, neighbours not affected"}, {"th": "เอกสารขออนุญาตครบ (ถ้าเข้าเกณฑ์)", "en": "Permit documents complete (if required)"}, {"th": "เก็บกวาดพื้นที่เรียบร้อย", "en": "Site cleaned up"}]'::jsonb),
('extension_build',3,'3.5','project',2,false,200,'ต่อเติม/ก่อสร้างบ้านใหม่ (สถาปนิก/วิศวกร/ขออนุญาต)','Extension / new build',null,null,12,90,true,'[]'::jsonb,'[]'::jsonb),
('roof_waterproof',3,'3.6','project',2,false,210,'หลังคา/กันซึม/ซ่อมรั่ว','Roof / waterproofing / leak repair',null,null,12,90,false,'[]'::jsonb,'[]'::jsonb),
('paint_floor',3,'3.7','project',2,false,220,'ทาสี/ฝ้า/พื้น (งานย่อย)','Painting / ceiling / flooring',null,null,12,90,false,'[]'::jsonb,'[]'::jsonb),
('mep_upgrade',3,'3.8','project',2,false,230,'ปรับปรุงระบบไฟ/ประปา/เดินท่อ','Electrical / plumbing upgrade',null,null,12,90,true,'[]'::jsonb,'[]'::jsonb),
('solar',3,'3.9','project',2,false,240,'โซลาร์รูฟท็อป (สำรวจ ออกแบบ ขออนุญาต ติดตั้ง)','Rooftop solar',null,null,12,90,true,'[]'::jsonb,'[]'::jsonb),
('ev_charger',3,'3.10','project',2,false,250,'ติดตั้งเครื่องชาร์จ EV','EV charger installation',null,null,12,90,true,'[]'::jsonb,'[]'::jsonb),
('cctv_smart',3,'3.11','project',2,false,260,'CCTV/สมาร์ทโฮม/ระบบรักษาความปลอดภัย','CCTV / smart home / security',null,null,12,90,false,'[]'::jsonb,'[]'::jsonb),
('pool_build',3,'3.12','project',3,false,270,'สร้าง/ซ่อมสระว่ายน้ำ','Swimming pool build / repair',null,null,12,90,true,'[]'::jsonb,'[]'::jsonb),
('fence_gate',3,'3.13','project',2,false,280,'รั้ว/ประตู/โรงจอดรถ/ศาลา','Fence / gate / carport / pavilion',null,null,12,90,false,'[]'::jsonb,'[]'::jsonb),
('demolition',3,'3.14','project',3,false,290,'รื้อถอน/กำจัดเศษวัสดุ','Demolition / debris removal',null,null,12,90,false,'[]'::jsonb,'[]'::jsonb),
('move_in_clean',4,'4.1','once',1,false,300,'ทำความสะอาดหลังรีโนเวต/ก่อนเข้าอยู่ (deep clean)','Post-renovation / move-in deep clean',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('moving',4,'4.2','once',1,false,310,'ย้ายบ้าน/แพ็ก/เก็บของ','Moving / packing / storage',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('assembly',4,'4.3','once',2,false,320,'ประกอบเฟอร์นิเจอร์/ติดตั้งเครื่องใช้ไฟฟ้า/ม่าน','Furniture assembly / appliance / curtain installation',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('move_in_concierge',4,'4.4','once',3,false,330,'Concierge ตั้งต้นอยู่อาศัย (ไฟ-น้ำ-เน็ต ที่อยู่ ทะเบียนบ้าน)','Move-in concierge (utilities, address)',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('housewarming',4,'4.5','once',2,false,340,'ฤกษ์ขึ้นบ้านใหม่ + พิธี + ศาลพระภูมิ (เชื่อมระบบฤกษ์ที่มี)','Housewarming date + ceremony + spirit house',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('fengshui_adjust',4,'4.6','project',2,false,350,'ปรับฮวงจุ้ยตามรายงาน (จัดผัง/ติดตั้ง) (เชื่อมระบบฮวงจุ้ยที่มี)','Feng shui adjustment from your report',null,null,12,90,false,'[]'::jsonb,'[]'::jsonb),
('pool_care',5,'5.1','recurring',1,false,360,'ล้างและดูแลสระว่ายน้ำ (รายครั้ง/รายเดือน/รายปี)','Pool cleaning and care',null,null,15,90,false,'[]'::jsonb,'[]'::jsonb),
('garden_care',5,'5.2','recurring',1,false,370,'ดูแลสวน ตัดหญ้า ตัดแต่งต้นไม้','Garden care / lawn / pruning',null,null,15,90,false,'[]'::jsonb,'[]'::jsonb),
('aircon_care',5,'5.3','recurring',2,false,380,'ล้าง/ซ่อมบำรุงแอร์','Air-con cleaning / maintenance',null,null,15,90,false,'[]'::jsonb,'[]'::jsonb),
('pest_control',5,'5.4','recurring',2,false,390,'กำจัดปลวก/แมลง รอบปี + รับประกัน','Termite / pest control',null,null,15,90,true,'[]'::jsonb,'[]'::jsonb),
('housekeeping',5,'5.5','recurring',2,false,400,'แม่บ้านรายครั้ง/รายเดือน','Housekeeping',null,null,15,90,false,'[]'::jsonb,'[]'::jsonb),
('home_checkup',5,'5.6','recurring',2,false,410,'ตรวจสุขภาพบ้านประจำปี','Annual home health check',null,null,15,90,false,'[]'::jsonb,'[]'::jsonb),
('vacant_watch',5,'5.7','recurring',3,false,420,'ดูแล/เฝ้าบ้านว่าง (เจ้าของอยู่ต่างประเทศ)','Vacant-home watch',null,null,15,90,false,'[]'::jsonb,'[]'::jsonb),
('handyman',5,'5.8','once',2,false,430,'ช่างด่วน (ไฟ น้ำ แอร์) — ต่อจาก "แจ้งซ่อม" ของผู้เช่าที่มีแล้ว','Urgent handyman',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('photo_drone',6,'6.1','report',1,false,440,'ถ่ายภาพมืออาชีพ/โดรน/ทัวร์ 360°/วิดีโอ','Professional photo / drone / 360° tour / video',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('staging',6,'6.2','once',2,false,450,'จัดบ้านขาย (home staging)','Home staging',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('presale_makeover',6,'6.3','project',3,false,460,'ปรับปรุงก่อนขาย (pre-sale makeover)','Pre-sale makeover',null,null,12,90,false,'[]'::jsonb,'[]'::jsonb),
('rental_mgmt',6,'6.4','recurring',3,false,470,'บริหารทรัพย์เช่า (หาผู้เช่า เก็บค่าเช่า ตรวจเข้า-ออก)','Rental property management',null,null,15,90,false,'[]'::jsonb,'[]'::jsonb),
('tenant_screening',6,'6.5','once',3,false,480,'ตรวจสอบผู้เช่า (tenant screening)','Tenant screening',null,null,20,90,false,'[]'::jsonb,'[]'::jsonb),
('furnish_to_rent',6,'6.6','project',3,false,490,'แพ็กตกแต่งให้เช่า (furnish-to-rent)','Furnish-to-rent pack',null,null,12,90,false,'[]'::jsonb,'[]'::jsonb)
on conflict (code) do nothing;

-- ───────────────────────── ผู้ให้บริการ ─────────────────────────
create table if not exists public.service_providers (
  id uuid primary key default gen_random_uuid(),
  owner_user uuid not null references auth.users (id) on delete restrict,
  name text not null check (length(name) between 2 and 120),
  kind text not null default 'company' check (kind in ('company', 'team', 'individual')),
  is_house boolean not null default false,                       -- ทีมของ NSpace เอง
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  provinces text[] not null default '{}' check (cardinality(provinces) <= 20),
  service_codes text[] not null default '{}' check (cardinality(service_codes) <= 60),
  bio text check (bio is null or length(bio) <= 800),
  rating_avg numeric(3, 2) not null default 0,
  rating_count integer not null default 0,
  review_note text check (review_note is null or length(review_note) <= 300),
  reviewed_by uuid, reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  -- ของที่ยังไม่ตรวจต้องเป็น "รอตรวจ" จริง: อนุมัติ/ปฏิเสธต้องมีผู้ตรวจ+เวลา
  constraint service_providers_review_ck check (status not in ('approved', 'rejected') or (reviewed_by is not null and reviewed_at is not null))
);
create unique index if not exists service_providers_owner_uq on public.service_providers (owner_user);

create table if not exists public.provider_credentials (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers (id) on delete cascade,
  kind text not null check (kind in ('id_card', 'company_reg', 'license', 'insurance', 'other')),
  label text check (label is null or length(label) <= 120),
  storage_path text not null,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  expires_on date,
  reviewed_by uuid, reviewed_at timestamptz, review_note text check (review_note is null or length(review_note) <= 300),
  created_at timestamptz not null default now(),
  constraint provider_cred_review_ck check (status = 'pending' or (reviewed_by is not null and reviewed_at is not null))
);
create index if not exists provider_cred_idx on public.provider_credentials (provider_id);

-- ───────────────────────── ใบงาน ─────────────────────────
create table if not exists public.service_orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete restrict,
  service_code text not null references public.service_types (code),
  listing_id uuid references public.listings (id) on delete set null,
  title text not null check (length(title) between 3 and 140),
  address text check (address is null or length(address) <= 240),
  province text check (province is null or province ~ '^[a-z_]{2,40}$'),
  description text check (description is null or length(description) <= 2000),
  area_sqm numeric(10, 2) check (area_sqm is null or (area_sqm > 0 and area_sqm < 10000000)),
  budget_min numeric(12, 2) check (budget_min is null or budget_min >= 0),
  budget_max numeric(12, 2) check (budget_max is null or budget_max >= 0),
  desired_date date,
  status text not null default 'requested' check (status in ('requested', 'matched', 'survey', 'quoted', 'awaiting_deposit', 'scheduled', 'in_progress', 'paused', 'ready_for_inspection', 'rework', 'accepted', 'awaiting_retention', 'warranty', 'closed', 'cancelled', 'disputed')),
  disputed_from text,
  provider_id uuid references public.service_providers (id) on delete restrict,
  matched_by uuid, matched_at timestamptz,
  survey_at timestamptz,
  total_thb numeric(12, 2) check (total_thb is null or total_thb >= 0),
  fee_pct numeric(5, 2), fee_thb numeric(12, 2),
  deposit_pct numeric(5, 2), progress_pct numeric(5, 2), handover_pct numeric(5, 2), retention_pct numeric(5, 2),
  warranty_days integer,
  min_photos smallint,
  contract_body text, contract_sha256 text check (contract_sha256 is null or contract_sha256 ~ '^[0-9a-f]{64}$'),
  signed_name text check (signed_name is null or length(signed_name) between 2 and 120), signed_at timestamptz,
  start_date date, end_date date,
  started_at timestamptz, ready_at timestamptz,
  accepted_at timestamptz, accepted_name text check (accepted_name is null or length(accepted_name) between 2 and 120), accept_remarks text check (accept_remarks is null or length(accept_remarks) <= 1000),
  warranty_until date, closed_at timestamptz,
  cancelled_reason text check (cancelled_reason is null or length(cancelled_reason) <= 300),
  needs_coordinator boolean not null default false,
  progress smallint not null default 0 check (progress between 0 and 100),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint service_orders_sign_ck check (signed_at is null or (contract_body is not null and contract_sha256 is not null and signed_name is not null)),
  constraint service_orders_provider_ck check (status in ('requested', 'cancelled') or provider_id is not null)
);
create index if not exists service_orders_customer_idx on public.service_orders (customer_id, created_at desc);
create index if not exists service_orders_provider_idx on public.service_orders (provider_id, status);
create index if not exists service_orders_status_idx on public.service_orders (status, updated_at);

-- ตารางเปลี่ยนสถานะที่อนุญาต (บังคับที่ฐานข้อมูล ไม่ใช่แค่ปุ่ม)
create or replace function public.service_order_transition_ok(a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select a = b or exists (select 1 from (values
    ('requested','matched'), ('requested','cancelled'),
    ('matched','survey'), ('matched','requested'), ('matched','cancelled'),
    ('survey','quoted'), ('survey','cancelled'),
    ('quoted','survey'), ('quoted','awaiting_deposit'), ('quoted','cancelled'),
    ('awaiting_deposit','scheduled'), ('awaiting_deposit','cancelled'),
    ('scheduled','in_progress'), ('scheduled','cancelled'),
    ('in_progress','ready_for_inspection'), ('in_progress','paused'), ('in_progress','disputed'), ('in_progress','cancelled'),
    ('paused','in_progress'), ('paused','cancelled'),
    ('ready_for_inspection','rework'), ('ready_for_inspection','accepted'), ('ready_for_inspection','disputed'),
    ('rework','ready_for_inspection'), ('rework','disputed'),
    ('accepted','awaiting_retention'), ('accepted','warranty'),
    ('awaiting_retention','warranty'),
    ('warranty','closed'), ('warranty','disputed'),
    ('disputed','in_progress'), ('disputed','ready_for_inspection'), ('disputed','rework'), ('disputed','warranty'), ('disputed','cancelled'), ('disputed','closed')
  ) as t(x, y) where t.x = a and t.y = b)
$$;

create or replace function public.service_orders_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status and not public.service_order_transition_ok(old.status, new.status) then
    raise exception 'invalid service order transition % -> %', old.status, new.status using errcode = '23514';
  end if;
  -- สัญญาที่เซ็นแล้วล็อกเนื้อหา (SHA-256)
  if old.signed_at is not null and (new.contract_body is distinct from old.contract_body or new.contract_sha256 is distinct from old.contract_sha256 or new.signed_at is distinct from old.signed_at or new.signed_name is distinct from old.signed_name) then
    raise exception 'signed contract is locked' using errcode = '23514';
  end if;
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists service_orders_guard on public.service_orders;
create trigger service_orders_guard before update on public.service_orders for each row execute function public.service_orders_guard();

drop trigger if exists audit_service_orders on public.service_orders;
create trigger audit_service_orders after update on public.service_orders
  for each row execute function public.audit_row_change('status,provider_id,total_thb', 'updated_at,progress,needs_coordinator');

create or replace function public.can_see_service_order(oid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.service_orders o
    where o.id = oid and (
      o.customer_id = (select auth.uid())
      or exists (select 1 from public.service_providers p where p.id = o.provider_id and p.owner_user = (select auth.uid()))
      or (select public.is_staff_me())
    )
  )
$$;
revoke all on function public.can_see_service_order(uuid) from public, anon;
grant execute on function public.can_see_service_order(uuid) to authenticated, service_role;

-- ───────────────────────── ใบเสนอราคา ─────────────────────────
create table if not exists public.service_quotes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  provider_id uuid not null references public.service_providers (id) on delete restrict,
  version integer not null default 1,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 60 and pg_column_size(items) <= 20000),
  subtotal numeric(12, 2) not null check (subtotal > 0 and subtotal <= 100000000),
  duration_days integer not null check (duration_days between 1 and 365),
  proposed_start date,
  deposit_pct numeric(5, 2) not null, progress_pct numeric(5, 2) not null, handover_pct numeric(5, 2) not null, retention_pct numeric(5, 2) not null,
  phases jsonb not null check (jsonb_typeof(phases) = 'array' and jsonb_array_length(phases) between 1 and 20),
  note text check (note is null or length(note) <= 1000),
  status text not null default 'submitted' check (status in ('submitted', 'accepted', 'rejected', 'superseded')),
  created_at timestamptz not null default now(),
  constraint service_quotes_pct_ck check (deposit_pct + progress_pct + handover_pct + retention_pct = 100),
  unique (order_id, version)
);

-- ───────────────────────── งวดเงิน (ชำระผ่าน payments เดิม kind=service) ─────────────────────────
create table if not exists public.service_milestones (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  seq smallint not null,
  kind text not null check (kind in ('deposit', 'progress', 'handover', 'retention', 'extra')),
  label text not null check (length(label) between 1 and 120),
  pct numeric(5, 2),
  amount_thb numeric(12, 2) not null check (amount_thb >= 0),
  status text not null default 'planned' check (status in ('planned', 'due', 'paid', 'cancelled')),
  payment_id uuid references public.payments (id) on delete set null,
  due_at timestamptz, paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_id, seq)
);

-- ───────────────────────── แผนงาน + รายงานรายวัน + รูป + คอมเมนต์ ─────────────────────────
create table if not exists public.service_phases (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  seq smallint not null,
  title text not null check (length(title) between 1 and 120),
  weight smallint not null check (weight between 1 and 100),
  planned_start date, planned_end date,
  status text not null default 'pending' check (status in ('pending', 'doing', 'done')),
  done_at timestamptz,
  unique (order_id, seq)
);

create table if not exists public.service_logs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  log_date date not null,
  author_id uuid not null,
  summary text not null check (length(summary) between 3 and 1500),
  progress_pct smallint not null check (progress_pct between 0 and 100),
  tasks jsonb not null default '[]'::jsonb check (jsonb_typeof(tasks) = 'array' and jsonb_array_length(tasks) <= 30 and pg_column_size(tasks) <= 6000),
  delay_reason text check (delay_reason is null or delay_reason in ('weather', 'material', 'customer', 'extra', 'other')),
  delay_days smallint check (delay_days is null or delay_days between 0 and 60),
  issues text check (issues is null or length(issues) <= 800),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (order_id, log_date)
);
create index if not exists service_logs_order_idx on public.service_logs (order_id, log_date desc);

create table if not exists public.service_media (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  kind text not null check (kind in ('request', 'log', 'inspection', 'defect', 'fix', 'claim')),
  log_id uuid references public.service_logs (id) on delete set null,
  ref_id uuid,                                       -- รายการตรวจรับ/งานแก้/เคลมที่รูปนี้เป็นหลักฐาน
  stage text check (stage is null or stage in ('before', 'during', 'after')),
  storage_path text not null,
  caption text check (caption is null or length(caption) <= 200),
  uploaded_by uuid not null,
  taken_at timestamptz not null default now(),       -- เวลาจากเซิร์ฟเวอร์ (กันย้อนเวลา)
  created_at timestamptz not null default now()
);
create index if not exists service_media_order_idx on public.service_media (order_id, created_at);

create table if not exists public.service_comments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  author_id uuid not null,
  author_role text not null check (author_role in ('customer', 'provider', 'staff')),
  body text not null check (length(body) between 1 and 1500),
  media_id uuid references public.service_media (id) on delete set null,
  log_id uuid references public.service_logs (id) on delete set null,
  masked boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists service_comments_order_idx on public.service_comments (order_id, created_at);

-- งานเพิ่ม-ลด (ต้องลูกค้าอนุมัติก่อนมีผล)
create table if not exists public.service_changes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  proposed_by uuid not null,
  title text not null check (length(title) between 3 and 140),
  detail text check (detail is null or length(detail) <= 1000),
  amount_thb numeric(12, 2) not null,
  days_delta smallint not null default 0 check (days_delta between -60 and 60),
  status text not null default 'proposed' check (status in ('proposed', 'approved', 'rejected', 'cancelled')),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.service_changes drop constraint if exists service_changes_amount_thb_check;
alter table public.service_changes drop constraint if exists service_changes_nonzero_ck;
alter table public.service_changes add constraint service_changes_nonzero_ck check ((amount_thb <> 0 or days_delta <> 0) and abs(amount_thb) <= 100000000);

-- ───────────────────────── ตรวจรับ + งานแก้ ─────────────────────────
create table if not exists public.service_inspections (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  round smallint not null,
  status text not null default 'open' check (status in ('open', 'submitted', 'passed')),
  created_at timestamptz not null default now(), submitted_at timestamptz,
  unique (order_id, round)
);
create table if not exists public.service_inspection_items (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.service_inspections (id) on delete cascade,
  order_id uuid not null references public.service_orders (id) on delete cascade,
  seq smallint not null,
  title text not null check (length(title) between 1 and 200),
  custom boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'pass', 'fail', 'waived')),
  note text check (note is null or length(note) <= 600),
  unique (inspection_id, seq)
);
create table if not exists public.service_defects (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  item_id uuid references public.service_inspection_items (id) on delete set null,
  round smallint not null,
  title text not null check (length(title) between 1 and 200),
  detail text check (detail is null or length(detail) <= 600),
  status text not null default 'open' check (status in ('open', 'fixed', 'verified')),
  due_on date,
  fixed_note text check (fixed_note is null or length(fixed_note) <= 600),
  fixed_at timestamptz, verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists service_defects_order_idx on public.service_defects (order_id, status);

-- ───────────────────────── ประกัน · รีวิว · ข้อพิพาท ─────────────────────────
create table if not exists public.service_warranty_claims (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  opened_by uuid not null,
  title text not null check (length(title) between 3 and 140),
  detail text check (detail is null or length(detail) <= 1000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'rejected')),
  resolution text check (resolution is null or length(resolution) <= 600),
  created_at timestamptz not null default now(), resolved_at timestamptz
);
create table if not exists public.service_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.service_orders (id) on delete cascade,
  customer_id uuid not null,
  provider_id uuid not null references public.service_providers (id) on delete restrict,
  ratings jsonb not null check (jsonb_typeof(ratings) = 'object'),
  rating integer not null check (rating between 1 and 5),
  comment text check (comment is null or length(comment) <= 800),
  created_at timestamptz not null default now()
);
create table if not exists public.service_disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  opened_by uuid not null,
  reason text not null check (length(reason) between 5 and 1000),
  from_status text,
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolution text check (resolution is null or length(resolution) <= 800),
  resolved_by uuid, resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint service_disputes_resolved_ck check (status = 'open' or (resolved_by is not null and resolved_at is not null))
);

-- ───────────────────────── ที่เก็บไฟล์ (ส่วนตัว) ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('service-media', 'service-media', false, 6291456, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('provider-docs', 'provider-docs', false, 6291456, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- ───────────────────────── RLS ─────────────────────────
do $$ declare t text; begin
  foreach t in array array['service_types','service_providers','provider_credentials','service_orders','service_quotes','service_milestones','service_phases','service_logs','service_media','service_comments','service_changes','service_inspections','service_inspection_items','service_defects','service_warranty_claims','service_reviews','service_disputes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant select on public.service_types to anon;

drop policy if exists service_types_select on public.service_types;
create policy service_types_select on public.service_types for select to anon, authenticated using (true);

drop policy if exists service_providers_select on public.service_providers;
create policy service_providers_select on public.service_providers for select to authenticated using (
  status = 'approved' or owner_user = (select auth.uid()) or (select public.is_staff_me())
);
drop policy if exists provider_cred_select on public.provider_credentials;
create policy provider_cred_select on public.provider_credentials for select to authenticated using (
  exists (select 1 from public.service_providers p where p.id = provider_id and p.owner_user = (select auth.uid())) or (select public.is_staff_me())
);
drop policy if exists service_orders_select on public.service_orders;
create policy service_orders_select on public.service_orders for select to authenticated using (public.can_see_service_order(id));

do $$ declare t text; begin
  foreach t in array array['service_quotes','service_milestones','service_phases','service_logs','service_media','service_comments','service_changes','service_inspections','service_inspection_items','service_defects','service_warranty_claims','service_reviews','service_disputes'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.can_see_service_order(order_id))', t || '_select', t);
  end loop;
end $$;
-- รีวิวผู้ให้บริการอ่านได้สาธารณะแบบไม่ระบุตัวตนผ่านหน้าเว็บ (server) — ตารางนี้ให้เฉพาะคู่สัญญา/เจ้าหน้าที่ผ่าน can_see_service_order

-- ───────────────────────── ใบสมัครผู้ให้บริการ: กันสมัครซ้ำ/ตั้งสถานะเอง ─────────────────────────
create or replace function public.service_providers_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists service_providers_guard on public.service_providers;
create trigger service_providers_guard before update on public.service_providers for each row execute function public.service_providers_guard();
drop trigger if exists audit_service_providers on public.service_providers;
create trigger audit_service_providers after update on public.service_providers
  for each row execute function public.audit_row_change('status', 'updated_at,rating_avg,rating_count');

-- กฎอัตโนมัติ: ตามงานบริการ (เตือนรายงานรายวัน · ลูกค้าเงียบหลังงานเสร็จ · ปิดใบงานหมดประกัน)
insert into public.automation_rules (key, title, description, enabled, params, sort_order) values
  ('service_followup', 'ตามงานบริการ', 'เตือนผู้ให้บริการลงรายงานรายวัน (ชั่วโมงเวลาไทย) · เตือนลูกค้าที่ยังไม่ตรวจรับ แล้วส่งผู้ประสานงานเมื่อเงียบครบกี่วัน · ปิดใบงานเมื่อหมดประกัน', true, '{"reminder_hour": 17, "silent_days": 7}', 87)
on conflict (key) do nothing;
