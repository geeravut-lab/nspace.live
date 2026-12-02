#!/usr/bin/env python3
# supabase/migrations/20261218000100_phase12g.sql — ส่วนที่ขาดของบริการ: เชื่อมแจ้งซ่อม (5.8) · ฤกษ์ (4.5) · บริหารทรัพย์เช่า (6.4) + ป้ายข้อมูลเดโม
import json, pathlib
def q(s): return "'" + str(s).replace("'", "''") + "'"
SECTIONS = [("สภาพห้องโดยรวม ผนัง พื้น เพดาน", "Overall room condition: walls, floor, ceiling"), ("มิเตอร์น้ำ-ไฟและค่าใช้จ่ายค้าง", "Water/electric meters and outstanding bills"), ("กุญแจ คีย์การ์ด รีโมท", "Keys, key cards and remotes"), ("เฟอร์นิเจอร์และเครื่องใช้ไฟฟ้า", "Furniture and appliances"), ("ห้องน้ำ ครัว และสุขภัณฑ์", "Bathroom, kitchen and fixtures"), ("แอร์ น้ำร้อน และระบบน้ำ-ไฟ", "Air-con, water heater and plumbing/electrics")]
ck = json.dumps([{"th": a, "en": b} for a, b in SECTIONS], ensure_ascii=False)
sql = f"""-- เฟส 12-G: เชื่อมแจ้งซ่อม (5.8) · ฤกษ์ (4.5) · บริหารทรัพย์เช่า (6.4) · ป้ายข้อมูลเดโม (is_demo)
-- สร้างจาก scripts/gen-services-g-migration.py (อย่าแก้ไฟล์ migration ตรงๆ) · idempotent

-- ใบงานผูกกับคำขอแจ้งซ่อมของผู้เช่า (ช่างด่วน): ปิดงาน → คำขอแจ้งซ่อมปิดพร้อมค่าใช้จ่าย
alter table public.service_orders add column if not exists repair_id uuid references public.maintenance_requests (id) on delete set null;
create index if not exists service_orders_repair_idx on public.service_orders (repair_id) where repair_id is not null;

-- แถวแค็ตตาล็อกที่เป็น "ข้อมูลเดโม" (สคริปต์ลบคืนค่าเฉพาะแถวนี้; แอดมินแก้ในหน้าแค็ตตาล็อกแล้ว = ไม่ใช่เดโมอีก)
alter table public.service_types add column if not exists is_demo boolean not null default false;

-- บริหารทรัพย์เช่า: ตรวจเข้า-ออก/รายเดือน (รายงานตรวจ + ไฟล์สรุปรายเดือน) · 1 รอบ/30 วัน
update public.service_types set report_mode = 'both', visits = 1, visit_every_days = 30,
  desc_th = 'ผู้จัดการดูแลห้องเช่าแทนเจ้าของ: ตรวจเข้า-ออก รายงานสภาพรายเดือนพร้อมรูป ดูสถานะค่าเช่า/ใบแจ้งหนี้และแจ้งซ่อมของสัญญาเช่าในระบบ (หาผู้เช่าใหม่เป็นตัวเลือกเสริม)',
  desc_en = 'A manager looks after your rental on your behalf: check-in/out inspections, a monthly condition report with photos, and a live view of rent, invoices and repair requests from your lease in NSpace (finding a new tenant is an add-on)'
 where code = 'rental_mgmt' and checklist = '[]'::jsonb;
update public.service_types set checklist = {q(ck)}::jsonb where code = 'rental_mgmt' and checklist = '[]'::jsonb;
update public.service_types set desc_th = 'ฤกษ์ขึ้นบ้านใหม่ + พิธี + ศาลพระภูมิ — เลือกวันจากระบบฤกษ์ของ NSpace แล้วจองพิธีได้ทันที', desc_en = 'Housewarming auspicious date, ceremony and spirit house — pick a date from NSpace''s auspicious calendar and book the ceremony straight away'
 where code = 'housewarming' and (desc_th is null or desc_th not like '%ระบบฤกษ์%');
update public.service_types set desc_th = 'ช่างด่วน ไฟ น้ำ แอร์ — กดเรียกจากรายการแจ้งซ่อมของผู้เช่า/เจ้าของได้เลย ปิดงานแล้วรายการแจ้งซ่อมปิดตามพร้อมค่าใช้จ่าย', desc_en = 'Urgent handyman for electrics, plumbing and air-con — call one straight from a repair request; when the job is accepted the repair request closes with its cost'
 where code = 'handyman' and (desc_th is null or desc_th not like '%แจ้งซ่อม%');
"""
pathlib.Path("supabase/migrations/20261218000100_phase12g.sql").write_text(sql, encoding="utf-8")
print("ok")
