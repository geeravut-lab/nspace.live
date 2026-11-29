import { AiError, errorBrief, type AiRequest, type AiResponse, type ProviderAdapter } from "../types";

const base = () => (process.env.AI_TEST_MODE === "1" && process.env.AI_TEST_BASE ? process.env.AI_TEST_BASE : "https://generativelanguage.googleapis.com");

export const google: ProviderAdapter = {
  id: "google",
  async call(req: AiRequest, model: string, apiKey: string): Promise<AiResponse> {
    const userParts: unknown[] = (req.images ?? []).map((im) => ({ inlineData: { mimeType: im.mediaType, data: im.data } }));
    userParts.push({ text: req.prompt });
    const contents = [...(req.history ?? []).map((h) => ({ role: h.role === "assistant" ? "model" : "user", parts: [{ text: h.text }] })), { role: "user", parts: userParts }];
    // Gemini 3/Flash "คิด" ก่อนตอบและนับ thinking token รวมใน maxOutputTokens → ตั้งระดับต่ำ + เติม headroom
    const thinking = /^gemini-(3|flash)/.test(model);
    const generationConfig: Record<string, unknown> = { maxOutputTokens: (req.maxTokens ?? 1024) + (thinking ? 2048 : 0), ...(thinking ? { thinkingConfig: { thinkingLevel: "LOW" } } : {}) };
    if (req.jsonSchema) { generationConfig.responseMimeType = "application/json"; generationConfig.responseJsonSchema = req.jsonSchema; }
    const body: Record<string, unknown> = { contents, generationConfig };
    if (req.system) body.systemInstruction = { parts: [{ text: req.system }] };
    let res: Response;
    try {
      res = await fetch(`${base()}/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(45_000), headers: { "content-type": "application/json", "x-goog-api-key": apiKey }, body: JSON.stringify(body) });
    } catch (e) { throw new AiError("provider_failed", (e as Error)?.message ?? "network", 0); }
    if (!res.ok) throw new AiError("provider_failed", `google ${res.status} ${await errorBrief(res)}`, res.status);
    const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } };
    const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    let json: unknown;
    if (req.jsonSchema) { try { json = JSON.parse(text); } catch { throw new AiError("bad_output", "json parse"); } }
    return { text, json, provider: "google", model, usage: { inputTokens: j.usageMetadata?.promptTokenCount ?? 0, outputTokens: j.usageMetadata?.candidatesTokenCount ?? 0 } };
  },
  async listModels(apiKey: string): Promise<string[]> {
    const res = await fetch(`${base()}/v1beta/models?pageSize=100`, { cache: "no-store", signal: AbortSignal.timeout(15_000), headers: { "x-goog-api-key": apiKey } });
    if (!res.ok) throw new AiError("provider_failed", `google ${res.status} ${await errorBrief(res)}`, res.status);
    const j = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    return (j.models ?? []).filter((m) => /gemini/.test(m.name) && m.supportedGenerationMethods?.includes("generateContent") && !/tts|image|embed|live|audio|robotics|computer/.test(m.name)).map((m) => m.name.replace(/^models\//, ""));
  },
};
