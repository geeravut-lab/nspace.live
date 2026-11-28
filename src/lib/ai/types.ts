export const PROVIDER_IDS = ["anthropic", "google"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];
export const TASK_KINDS = ["assistant_plan", "assistant_answer", "analysis", "write_desc", "translate", "nl_search", "screening", "vision_screen", "floorplan", "prompt_review"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export type AiRequest = {
  system?: string;
  history?: { role: "user" | "assistant"; text: string }[];
  prompt: string;
  images?: { mediaType: string; data: string }[]; // base64 ไม่มี data:
  jsonSchema?: Record<string, unknown>;
  maxTokens?: number;
};
export type AiResponse = { text: string; json?: unknown; provider: ProviderId; model: string; usage: { inputTokens: number; outputTokens: number } };

export class AiError extends Error {
  constructor(public code: "not_configured" | "provider_failed" | "bad_output" | "unsupported" | "quota" | "unsafe", message: string = code, public status = 0) {
    super(message);
  }
}
export type ProviderAdapter = {
  id: ProviderId;
  call(req: AiRequest, model: string, apiKey: string): Promise<AiResponse>;
  listModels(apiKey: string): Promise<string[]>;
};
