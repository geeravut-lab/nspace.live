// การตัดสินเส้นทาง (pure): ตั้งค่า admin → ค่าเริ่มต้นในโค้ด; ทุกช่องทนแถวเสีย
import { MODEL_RE, PROVIDERS, TASK_ROUTES } from "./registry";
import { PROVIDER_IDS, TASK_KINDS, type ProviderId, type TaskKind } from "./types";

export type AiSettings = {
  routes: Partial<Record<TaskKind, { primary?: ProviderId; fallback?: ProviderId | "none" }>>;
  models: Partial<Record<ProviderId, Partial<Record<TaskKind, string>>>>;
  dailyLimit: number;
};
const isProvider = (v: unknown): v is ProviderId => typeof v === "string" && (PROVIDER_IDS as readonly string[]).includes(v);
const isTask = (v: unknown): v is TaskKind => typeof v === "string" && (TASK_KINDS as readonly string[]).includes(v);

export function parseAiSettings(row: { route_overrides?: unknown; model_overrides?: unknown; daily_limit_per_user?: unknown } | null | undefined): AiSettings {
  const out: AiSettings = { routes: {}, models: {}, dailyLimit: 30 };
  const ro = row?.route_overrides;
  if (ro && typeof ro === "object" && !Array.isArray(ro)) {
    for (const [t, v] of Object.entries(ro as Record<string, unknown>)) {
      if (!isTask(t) || !v || typeof v !== "object") continue;
      const o = v as { primary?: unknown; fallback?: unknown };
      out.routes[t] = { ...(isProvider(o.primary) ? { primary: o.primary } : {}), ...(isProvider(o.fallback) || o.fallback === "none" ? { fallback: o.fallback as ProviderId | "none" } : {}) };
    }
  }
  const mo = row?.model_overrides;
  if (mo && typeof mo === "object" && !Array.isArray(mo)) {
    for (const [p, v] of Object.entries(mo as Record<string, unknown>)) {
      if (!isProvider(p) || !v || typeof v !== "object") continue;
      const m: Partial<Record<TaskKind, string>> = {};
      for (const [t, id] of Object.entries(v as Record<string, unknown>)) if (isTask(t) && typeof id === "string" && MODEL_RE.test(id)) m[t] = id;
      out.models[p] = m;
    }
  }
  const n = Number(row?.daily_limit_per_user);
  if (Number.isFinite(n) && n >= 0 && n <= 1000) out.dailyLimit = Math.trunc(n);
  return out;
}

export type Route = { task: TaskKind; primary: { provider: ProviderId; model: string }; fallback: { provider: ProviderId; model: string } | null; primarySkipped: ProviderId | null };

export function resolveRoute(task: TaskKind, s: AiSettings, hasKey: (p: ProviderId) => boolean, needImages = false): Route | null {
  const base = TASK_ROUTES[task];
  const o = s.routes[task];
  const model = (p: ProviderId) => s.models[p]?.[task] ?? PROVIDERS[p].models[task];
  const capable = (p: ProviderId) => !needImages || PROVIDERS[p].images;
  let primary = o?.primary ?? base.primary;
  const fb = o?.fallback === "none" ? null : (o?.fallback ?? base.fallback);
  let fallback: ProviderId | null = fb && fb !== primary && capable(fb) ? fb : null;
  let primarySkipped: ProviderId | null = null;
  if (!hasKey(primary) || !capable(primary)) {
    primarySkipped = primary;
    if (fallback && hasKey(fallback)) { primary = fallback; fallback = null; }
    else {
      // งานที่ตั้งว่า "ไม่มี fallback" (เช่นด่านความปลอดภัย) ไม่ไปใช้เจ้าอื่นเอง — ไม่มี key = not_configured
      if (fb === null) return null;
      const other = PROVIDER_IDS.find((p) => p !== primary && hasKey(p) && capable(p));
      if (!other) return null;
      primary = other;
      fallback = null;
    }
  } else if (fallback && !hasKey(fallback)) fallback = null;
  return { task, primary: { provider: primary, model: model(primary) }, fallback: fallback ? { provider: fallback, model: model(fallback) } : null, primarySkipped };
}

/** fallback เฉพาะ error ที่คุ้ม: 429, 5xx, 401/403 (key ของเจ้าหลักตาย), เครือข่าย — 4xx อื่นคือคำขอ/ชื่อรุ่นเราผิด พังเหมือนกันทุกเจ้า */
export const shouldTryFallback = (status: number) => status === 0 || status === 429 || status >= 500 || status === 401 || status === 403;
export const shouldRetrySame = (status: number) => status === 503 || status === 429;
