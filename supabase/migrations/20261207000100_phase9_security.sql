-- เฟส 9-A: ความปลอดภัย — ปิดสิทธิ์เรียกฟังก์ชัน trigger จากภายนอก · search_path ของฟังก์ชันที่ยังไม่ตั้ง ·
-- ฟังก์ชันตรวจสอบสถานะความปลอดภัย (ใช้เป็น regression test) · ค่าเริ่มต้นของฟังก์ชันใหม่ = ไม่เปิดให้ใครเรียก

-- 1) ฟังก์ชัน trigger เรียกตรงจากภายนอกไม่ได้และไม่ควรมีสิทธิ์ (สิทธิ์ตรวจตอนสร้าง trigger ไม่ใช่ตอนยิง)
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prorettype = 'trigger'::regtype loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- 2) search_path ว่าง (กันการ shadow ชื่อ)
alter function public.append_only() set search_path = '';
alter function public.verif_guard() set search_path = '';

-- 3) ฟังก์ชันใหม่ใน schema public ไม่เปิดสิทธิ์ให้ใครโดยอัตโนมัติ (ต้อง grant ชัดเจนใน migration)
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

-- 4) รายงานความปลอดภัย (service role เท่านั้น) — ใช้ใน e2e: RLS ครบ, anon เขียนไม่ได้, authenticated เขียนได้เฉพาะที่ตั้งใจ
create or replace function public.security_audit() returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (
    select c.oid, c.relname, c.relrowsecurity rls
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  )
  select jsonb_build_object(
    'tables', (select count(*) from t),
    'table_names', (select coalesce(jsonb_agg(relname order by relname), '[]') from t),
    'no_rls', (select coalesce(jsonb_agg(relname order by relname), '[]') from t where not rls),
    'anon_select', (select coalesce(jsonb_agg(relname order by relname), '[]') from t where has_table_privilege('anon', oid, 'select')),
    'anon_write', (select coalesce(jsonb_agg(relname order by relname), '[]') from t where has_table_privilege('anon', oid, 'insert') or has_table_privilege('anon', oid, 'update') or has_table_privilege('anon', oid, 'delete') or has_table_privilege('anon', oid, 'truncate')),
    'auth_write', (select coalesce(jsonb_agg(relname order by relname), '[]') from t where has_table_privilege('authenticated', oid, 'insert') or has_table_privilege('authenticated', oid, 'delete') or has_table_privilege('authenticated', oid, 'truncate')),
    'auth_update_cols', (
      select coalesce(jsonb_agg(x order by x), '[]') from (
        select t.relname || '.' || a.attname x from t join pg_attribute a on a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped
        where has_column_privilege('authenticated', t.oid, a.attnum, 'update')) q),
    'definer_without_search_path', (
      select coalesce(jsonb_agg(p.proname order by p.proname), '[]') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
    'anon_exec_functions', (
      select coalesce(jsonb_agg(p.proname order by p.proname), '[]') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prokind = 'f' and has_function_privilege('anon', p.oid, 'execute')),
    'public_buckets', (select coalesce(jsonb_agg(id order by id), '[]') from storage.buckets where public),
    'storage_policies', (select count(*) from pg_policies where schemaname = 'storage')
  );
$$;
revoke all on function public.security_audit() from public, anon, authenticated;
grant execute on function public.security_audit() to service_role;
