// เลือกข้อความเนื้อหาประกาศตามภาษา UI (pure): จีน → จีน, อังกฤษ, ไทย · อังกฤษ → อังกฤษ, ไทย · ไทย → ไทย, อังกฤษ
// ช่องที่ว่างจะตกไปใช้ภาษาถัดไปเสมอ (ไม่แสดงช่องว่าง/ไม่แสดงคีย์ดิบ)
export type TextLang = "th" | "en" | "zh";
export function pickText(v: { th?: string | null; en?: string | null; zh?: string | null }, lang: TextLang): string {
  const order = lang === "zh" ? [v.zh, v.en, v.th] : lang === "en" ? [v.en, v.th] : [v.th, v.en];
  return order.find((x) => typeof x === "string" && x.trim() !== "") ?? "";
}
