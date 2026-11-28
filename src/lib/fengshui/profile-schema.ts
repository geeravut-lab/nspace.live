// โครงสร้างโปรไฟล์ผู้ซื้อ (ก่อนเข้ารหัส) — ฟังก์ชันบริสุทธิ์ ใช้ทั้ง server/test
import { z } from "zod";

// CSP ไม่อนุญาต eval: ปิดการคอมไพล์ schema ด้วย new Function (ไม่ได้ลดความถูกต้อง แค่ช้าลงเล็กน้อย)
z.config({ jitless: true });

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => {
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 1900 && d.getTime() <= Date.now();
});
const clean = (max: number) => z.string().trim().min(1).max(max).refine((s) => !/[<>]/.test(s));

export const RELATIONS = ["spouse", "child", "parent", "sibling", "other"] as const;
export const memberSchema = z.object({
  nickname: clean(30),
  relation: z.enum(RELATIONS),
  birth_date: date,
  gender: z.enum(["male", "female"]),
}).strict();

export const profileSchema = z.object({
  birth_date: date,
  birth_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  gender: z.enum(["male", "female"]),
  members: z.array(memberSchema).max(8),
  purpose: z.enum(["live", "invest"]).default("live"),
}).strict();
export type BuyerProfile = z.infer<typeof profileSchema>;
export type Member = z.infer<typeof memberSchema>;
