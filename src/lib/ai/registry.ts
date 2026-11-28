import type { ProviderId, TaskKind } from "./types";

export const PROVIDERS: Record<ProviderId, { name: string; images: boolean; envKey: string; models: Record<TaskKind, string> }> = {
  anthropic: {
    name: "Anthropic Claude", images: true, envKey: "ANTHROPIC_API_KEY",
    models: {
      assistant_plan: "claude-haiku-5-5", assistant_answer: "claude-sonnet-5-5", analysis: "claude-sonnet-5-5", write_desc: "claude-sonnet-5-5", translate: "claude-haiku-5-5",
      nl_search: "claude-haiku-5-5", screening: "claude-haiku-5-5", vision_screen: "claude-sonnet-5-5", floorplan: "claude-sonnet-5-5", prompt_review: "claude-haiku-5-5",
    },
  },
  google: {
    name: "Google Gemini", images: true, envKey: "GOOGLE_AI_API_KEY",
    models: {
      assistant_plan: "gemini-flash-lite-latest", assistant_answer: "gemini-3-flash-preview", analysis: "gemini-3-flash-preview", write_desc: "gemini-3-flash-preview", translate: "gemini-flash-lite-latest",
      nl_search: "gemini-flash-lite-latest", screening: "gemini-flash-lite-latest", vision_screen: "gemini-3-flash-preview", floorplan: "gemini-3-flash-preview", prompt_review: "gemini-flash-lite-latest",
    },
  },
};

/** เส้นทางเริ่มต้นต่อ "ชนิดงาน" (ไม่ใช่ต่อฟีเจอร์): primary → fallback (null = ไม่มี fallback) — admin override ได้ทุกช่อง */
export const TASK_ROUTES: Record<TaskKind, { primary: ProviderId; fallback: ProviderId | null; label: string }> = {
  assistant_plan: { primary: "anthropic", fallback: "google", label: "ผู้ช่วย: วางแผนเรียกเครื่องมือ" },
  assistant_answer: { primary: "anthropic", fallback: "google", label: "ผู้ช่วย: ตอบจากข้อมูลจริง" },
  analysis: { primary: "anthropic", fallback: "google", label: "AI Analysis ของทรัพย์" },
  write_desc: { primary: "anthropic", fallback: "google", label: "เขียนคำบรรยายประกาศ" },
  translate: { primary: "anthropic", fallback: "google", label: "แปลไทย↔อังกฤษ" },
  nl_search: { primary: "anthropic", fallback: "google", label: "ค้นหาภาษาธรรมชาติ" },
  screening: { primary: "anthropic", fallback: null, label: "คัดกรองประกาศ (ข้อความ)" },
  vision_screen: { primary: "google", fallback: "anthropic", label: "คัดกรองรูป" },
  floorplan: { primary: "anthropic", fallback: "google", label: "วิเคราะห์ผังห้อง" },
  prompt_review: { primary: "anthropic", fallback: null, label: "ตรวจคำสั่งเพิ่มของแอดมิน" },
};
export const MODEL_RE = /^[A-Za-z0-9._:/-]{1,100}$/;
/** งานที่แอดมินเพิ่มคำสั่งได้ (ที่เหลือล็อก: เป็นด่านความปลอดภัยเอง หรือผลกระทบสูง) */
export const EDITABLE_TASKS: TaskKind[] = ["assistant_answer", "analysis", "write_desc", "translate"];
