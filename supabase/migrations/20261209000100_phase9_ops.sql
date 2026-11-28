-- เฟส 9-C: ทะเบียนเหตุละเมิดข้อมูล (PDPA: แจ้ง สคส. ภายใน 72 ชม.) — ไม่เก็บข้อมูลส่วนบุคคลในรายละเอียด
create table if not exists public.security_incidents (
  id uuid primary key default gen_random_uuid(),
  detected_at timestamptz not null default now(),
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  title text not null check (length(title) between 3 and 120),
  summary text check (summary is null or length(summary) <= 1500),
  affected_estimate integer check (affected_estimate is null or affected_estimate >= 0),
  status text not null default 'open' check (status in ('open', 'contained', 'closed')),
  pdpc_notified_at timestamptz,
  subjects_notified_at timestamptz,
  closed_at timestamptz,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint incident_closed_ck check (status <> 'closed' or closed_at is not null)
);
alter table public.security_incidents enable row level security;
revoke all on public.security_incidents from anon, authenticated;
grant all on public.security_incidents to service_role;
drop trigger if exists security_incidents_touch on public.security_incidents;
create trigger security_incidents_touch before update on public.security_incidents for each row execute function public.touch_updated_at();
drop trigger if exists audit_security_incidents on public.security_incidents;
create trigger audit_security_incidents after insert or update on public.security_incidents
  for each row execute function public.audit_row_change('severity,status,pdpc_notified_at,subjects_notified_at,closed_at', 'updated_at');

-- กฎอัตโนมัติ: เฝ้าระวังสุขภาพระบบ (แจ้งแอดมินวันละครั้งเมื่อมีเรื่องค้าง)
insert into public.automation_rules (key, title, description, enabled, params, sort_order) values
  ('health_watch', 'เฝ้าระวังระบบ', 'แจ้งแอดมินเมื่อคิวค้าง สลิปรอตรวจเกินกำหนด เหตุละเมิดข้อมูลใกล้ครบ 72 ชม. หรือ LINE หยุดส่ง', true, '{"queue_max":200,"slip_hours":48}', 70)
on conflict (key) do nothing;
