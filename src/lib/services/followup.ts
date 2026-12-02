import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { notifyUser } from "@/lib/notify/server";
import { audit } from "@/lib/audit/server";
import { bangkokHourOf, bangkokToday, missingLogDates, silentStage } from "./rules";
import { notifyStaff, providerUser, transition } from "./server";

/** งานเบื้องหลังของบริการ (เรียกจาก cron tick): เตือนรายงานรายวัน · ตามลูกค้าที่เงียบหลังงานเสร็จ · ปิดใบงานเมื่อหมดประกัน — ทุกการแจ้งมี dedupe key */
export async function runServiceFollowup(o: { now: number; reminderHour: number; silentDays: number }): Promise<number> {
  const admin = supabaseAdmin();
  const today = bangkokToday(o.now), hour = bangkokHourOf(o.now);
  let n = 0;

  // 1) รายงานรายวัน: ถึงเวลาเตือน (เช่น 17:00) แล้วยังไม่มีของวันนี้ → เตือนผู้ให้บริการ; เมื่อวานและก่อนหน้ายังขาด → แจ้งผู้ประสานงาน
  const { data: live } = await admin.from("service_orders").select("id, provider_id, title, start_date, status, service_code").eq("status", "in_progress").limit(300);
  const { data: flows } = await admin.from("service_types").select("code, flow");
  const projectCodes = new Set((flows ?? []).filter((f) => f.flow === "project").map((f) => f.code as string));
  for (const ord of live ?? []) {
    if (!ord.start_date || !projectCodes.has(ord.service_code as string)) continue; // งานนัดเข้าทำ: รายงานตามรอบเข้าทำ ไม่ใช่รายวัน
    const { data: logs } = await admin.from("service_logs").select("log_date").eq("order_id", ord.id).gte("log_date", ord.start_date);
    const have = (logs ?? []).map((l) => l.log_date as string);
    const miss = missingLogDates({ start: ord.start_date as string, today, hourNow: hour, reminderHour: o.reminderHour, logDates: have });
    if (miss.includes(today)) {
      const pu = await providerUser(ord.provider_id);
      if (pu && (await notifyUser(pu, { kind: "svc_log_missing", href: `/provider/${ord.id}`, dedupeKey: `svclm:${ord.id}:${today}`, data: { title: ord.title } }))) n++;
    }
    const past = miss.filter((d) => d < today);
    if (past.length) {
      await notifyStaff("svc_log_missing_staff", `/admin/services/${ord.id}`, `svclms:${ord.id}:${past[past.length - 1]}`, { title: ord.title });
      n++;
    }
  }

  // 2) ลูกค้าเงียบหลังแจ้งงานเสร็จ: เตือน 2 ครั้ง แล้วส่งผู้ประสานงาน (ไม่ยอมรับอัตโนมัติ)
  const { data: waiting } = await admin.from("service_orders").select("id, customer_id, title, ready_at, needs_coordinator").eq("status", "ready_for_inspection").not("ready_at", "is", null).limit(300);
  for (const ord of waiting ?? []) {
    const stage = silentStage(new Date(ord.ready_at as string).getTime(), o.now, o.silentDays);
    if (stage === "remind1" || stage === "remind2") {
      if (await notifyUser(ord.customer_id, { kind: "svc_silent_remind", href: `/my-services/${ord.id}`, dedupeKey: `svcsr:${ord.id}:${stage}:${(ord.ready_at as string).slice(0, 10)}`, data: { title: ord.title } })) n++;
    } else if (stage === "escalate" && !ord.needs_coordinator) {
      const up = await admin.from("service_orders").update({ needs_coordinator: true }).eq("id", ord.id).eq("needs_coordinator", false).select("id");
      if (!up.error && up.data?.length === 1) {
        await notifyStaff("svc_silent_escalate", `/admin/services/${ord.id}`, `svcse:${ord.id}:${(ord.ready_at as string).slice(0, 10)}`, { title: ord.title });
        await audit({ by: null, role: "system", action: "service.silent_escalate", entity: "service_orders", entityId: ord.id });
        n++;
      }
    }
  }

  // 3) หมดช่วงประกัน (และไม่มีเคลมค้าง) → ปิดใบงาน
  const { data: expired } = await admin.from("service_orders").select("id, customer_id, title").eq("status", "warranty").lt("warranty_until", today).limit(100);
  for (const ord of expired ?? []) {
    const { count } = await admin.from("service_warranty_claims").select("id", { count: "exact", head: true }).eq("order_id", ord.id).in("status", ["open", "in_progress"]);
    if ((count ?? 0) > 0) continue;
    try {
      await transition(ord.id, ["warranty"], "closed", { closed_at: new Date(o.now).toISOString() });
      await notifyUser(ord.customer_id, { kind: "svc_closed", href: `/my-services/${ord.id}`, dedupeKey: `svccl:${ord.id}`, data: { title: ord.title } });
      n++;
    } catch { /* สถานะเปลี่ยนไปแล้ว */ }
  }
  return n;
}
