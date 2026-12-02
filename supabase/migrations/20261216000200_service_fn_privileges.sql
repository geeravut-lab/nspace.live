-- ฟังก์ชันของบริการ (guard/ตัวช่วยตารางสถานะ) ไม่ควรเรียกจาก anon/authenticated — trigger ทำงานผ่าน service role เท่านั้น
revoke all on function public.service_order_transition_ok(text, text) from public, anon, authenticated;
revoke all on function public.service_orders_guard() from public, anon, authenticated;
revoke all on function public.service_providers_guard() from public, anon, authenticated;
revoke all on function public.service_payouts_guard() from public, anon, authenticated;
grant execute on function public.service_order_transition_ok(text, text) to service_role;
grant execute on function public.service_orders_guard() to service_role;
grant execute on function public.service_providers_guard() to service_role;
grant execute on function public.service_payouts_guard() to service_role;
