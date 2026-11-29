import { AiError, errorBrief, type AiRequest, type AiResponse, type ProviderAdapter } from "../types";

// base URL ล็อกตรงไปที่ผู้ให้บริการ (กันตัวแปรแวดล้อม/ตัวกลางพาข้อมูลไปที่อื่น) — override ได้เฉพาะโหมดทดสอบ AI_TEST_MODE=1
const base = () => (process.env.AI_TEST_MODE === "1" && process.env.AI_TEST_BASE ? process.env.AI_TEST_BASE : "https://api.anthropic.com");

export const anthropic: ProviderAdapter = {
  id: "anthropic",
  async call(req: AiRequest, model: string, apiKey: string): Promise<AiResponse> {
    const content: unknown[] = [];
    for (const im of req.images ?? []) content.push({ type: "image", source: { type: "base64", media_type: im.mediaType, data: im.data } });
    content.push({ type: "text", text: req.prompt });
    const messages = [...(req.history ?? []).map((h) => ({ role: h.role, content: [{ type: "text", text: h.text }] })), { role: "user", content }];
    const body: Record<string, unknown> = { model, max_tokens: req.maxTokens ?? 1024, messages };
    if (req.system) body.system = req.system;
    // structured output = บังคับเรียก tool ที่ schema ตรงกับผลลัพธ์ แล้วอ่าน input ของ tool_use
    if (req.jsonSchema) { body.tools = [{ name: "record_result", description: "Record the result", input_schema: req.jsonSchema }]; body.tool_choice = { type: "tool", name: "record_result" }; }
    let res: Response;
    try {
      res = await fetch(`${base()}/v1/messages`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(45_000), headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" }, body: JSON.stringify(body) });
    } catch (e) { throw new AiError("provider_failed", (e as Error)?.message ?? "network", 0); }
    if (!res.ok) throw new AiError("provider_failed", `anthropic ${res.status} ${await errorBrief(res)}`, res.status);
    const j = (await res.json()) as { content?: { type: string; text?: string; input?: unknown }[]; usage?: { input_tokens?: number; output_tokens?: number } };
    const text = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
    const tool = (j.content ?? []).find((c) => c.type === "tool_use");
    if (req.jsonSchema && !tool) throw new AiError("bad_output", "no tool_use");
    return { text, json: tool?.input, provider: "anthropic", model, usage: { inputTokens: j.usage?.input_tokens ?? 0, outputTokens: j.usage?.output_tokens ?? 0 } };
  },
  async listModels(apiKey: string): Promise<string[]> {
    const res = await fetch(`${base()}/v1/models?limit=100`, { cache: "no-store", signal: AbortSignal.timeout(15_000), headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" } });
    if (!res.ok) throw new AiError("provider_failed", `anthropic ${res.status} ${await errorBrief(res)}`, res.status);
    return ((await res.json()) as { data?: { id: string }[] }).data?.map((m) => m.id) ?? [];
  },
};
