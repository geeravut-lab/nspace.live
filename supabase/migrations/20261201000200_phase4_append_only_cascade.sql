-- doc_access_log แก้ไม่ได้ และลบตรง ๆ ไม่ได้ — แต่ต้องปล่อยให้ลบตามคำขอยืนยัน/ผู้ใช้ (cascade) เพื่อให้ลบบัญชีตาม PDPA ได้
-- (ลบแบบ cascade ทำงานซ้อนในทริกเกอร์ของ FK → pg_trigger_depth() > 1; ลบตรงอยู่ที่ระดับ 1)
create or replace function public.append_only() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end $$;
