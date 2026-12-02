-- ผู้ลงประกาศเลือกได้ว่าจะแสดงส่วนใดในหน้าทรัพย์: รายงานฮวงจุ้ย · ตรวจทิศด้วยเข็มทิศมือถือ · บทวิเคราะห์ AI · อวตาร AI พาชม
-- ค่าเริ่มต้น = แสดง (ทรัพย์เดิมไม่เปลี่ยนพฤติกรรม) · ทนช่วง migration: โค้ดอ่านว่าไม่มีคอลัมน์ = แสดง
alter table public.listings add column if not exists show_fengshui boolean not null default true;
alter table public.listings add column if not exists show_compass boolean not null default true;
alter table public.listings add column if not exists show_ai_analysis boolean not null default true;
alter table public.listings add column if not exists show_avatar boolean not null default true;
