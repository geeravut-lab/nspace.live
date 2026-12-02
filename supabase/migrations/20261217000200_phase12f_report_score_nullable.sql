-- รายงานแบบ "ไฟล์" (ไม่มีข้อพบ) ไม่มีคะแนน — เก็บเฉพาะสรุป
alter table public.service_reports alter column score drop not null;
