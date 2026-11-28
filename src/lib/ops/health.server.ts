import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { incidentUrgency, levelOf, type Metric, type Raw, type Thresholds } from "./health";

export async function collectHealth(th?: Thresholds): Promise<{ metrics: Metric[]; raw: Raw }> {
  const sb = supabaseAdmin();
  const t0 = Date.now();
  const ping = await sb.from("platform_settings").select("id").eq("id", 1).maybeSingle();
  const dbMs = ping.error ? 99_999 : Date.now() - t0;
  const now = Date.now();
  const slipCut = new Date(now - (th?.slipHours ?? 48) * 3600_000).toISOString();
  const [tick, queue, line, slips, ai, incs, verif, reps] = await Promise.all([
    sb.from("cron_ticks").select("finished_at").not("finished_at", "is", null).order("started_at", { ascending: false }).limit(1),
    sb.from("notification_queue").select("id", { count: "exact", head: true }).eq("status", "queued"),
    sb.from("notification_settings").select("halted_until").eq("id", 1).maybeSingle(),
    sb.from("payments").select("id", { count: "exact", head: true }).eq("status", "awaiting_review").lt("slip_uploaded_at", slipCut),
    sb.from("ai_events").select("id", { count: "exact", head: true }).eq("status", "error").gte("created_at", new Date(now - 86_400_000).toISOString()),
    sb.from("security_incidents").select("detected_at, pdpc_notified_at, status").neq("status", "closed"),
    sb.from("verifications").select("id", { count: "exact", head: true }).eq("status", "pending"),
    sb.from("listing_reports").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  const last = tick.data?.[0]?.finished_at;
  const urg = (incs.data ?? []).map((i) => incidentUrgency(i as { detected_at: string; pdpc_notified_at: string | null; status: string }, now));
  const raw: Raw = {
    cronAgeMin: last ? Math.round((now - new Date(last).getTime()) / 60_000) : null,
    queueQueued: queue.count ?? 0,
    lineHalted: Boolean(line.data?.halted_until && new Date(line.data.halted_until).getTime() > now),
    slipsWaiting: slips.count ?? 0, aiErrors24h: ai.count ?? 0,
    incidentsOverdue: urg.filter((u) => u === "overdue").length, incidentsDueSoon: urg.filter((u) => u === "soon").length,
    verifPending: verif.count ?? 0, reportsOpen: reps.count ?? 0, dbMs,
  };
  return { metrics: levelOf(raw, th), raw };
}
