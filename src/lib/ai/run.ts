// ตรรกะเรียก + retry + fallback + log (pure: ฉีด deps) — ไม่แตะ DB/เครือข่ายเอง
import { AiError, type AiRequest, type AiResponse, type ProviderId, type TaskKind } from "./types";
import { resolveRoute, shouldRetrySame, shouldTryFallback, type AiSettings } from "./route";

export type RunDeps = {
  settings: () => Promise<AiSettings>;
  hasKey: (p: ProviderId) => boolean;
  call: (p: ProviderId, req: AiRequest, model: string) => Promise<AiResponse>;
  log: (e: { provider: ProviderId; task: TaskKind; status: "fallback" | "error"; code: string; message: string }) => Promise<void>;
  sleep: (ms: number) => Promise<void>;
};

const statusOf = (e: unknown) => (e instanceof AiError ? e.status : 0);
const codeOf = (e: unknown) => (e instanceof AiError ? `${e.code}${e.status ? `_${e.status}` : ""}` : "network").slice(0, 60);

export async function runAiWith(d: RunDeps, task: TaskKind, req: AiRequest): Promise<AiResponse> {
  const settings = await d.settings().catch(() => ({ routes: {}, models: {}, dailyLimit: 30 }) as AiSettings);
  const route = resolveRoute(task, settings, d.hasKey, Boolean(req.images?.length));
  if (!route) throw new AiError("not_configured");
  const attempt = async (p: ProviderId, model: string): Promise<AiResponse> => {
    try { return await d.call(p, req, model); }
    catch (e) {
      if (e instanceof AiError && shouldRetrySame(e.status)) { await d.sleep(1200); return d.call(p, req, model); } // retry เจ้าเดิม 1 ครั้ง
      throw e;
    }
  };
  try {
    return await attempt(route.primary.provider, route.primary.model);
  } catch (e) {
    const st = statusOf(e);
    // bad_output/unsupported/unsafe ไม่ใช่ปัญหาเครือข่าย — ไม่ fallback เว้นแต่ผู้ให้บริการล้ม
    const worth = e instanceof AiError ? (e.code === "provider_failed" && shouldTryFallback(st)) : true;
    if (!route.fallback || !worth) {
      await d.log({ provider: route.primary.provider, task, status: "error", code: codeOf(e), message: String((e as Error)?.message).slice(0, 280) }).catch(() => undefined);
      throw e instanceof AiError ? e : new AiError("provider_failed", "network");
    }
    await d.log({ provider: route.primary.provider, task, status: "fallback", code: codeOf(e), message: String((e as Error)?.message).slice(0, 280) }).catch(() => undefined);
    try { return await attempt(route.fallback.provider, route.fallback.model); }
    catch (e2) {
      await d.log({ provider: route.fallback.provider, task, status: "error", code: codeOf(e2), message: String((e2 as Error)?.message).slice(0, 280) }).catch(() => undefined);
      throw e2 instanceof AiError ? e2 : new AiError("provider_failed", "network");
    }
  }
}
