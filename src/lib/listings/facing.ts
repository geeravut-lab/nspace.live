// ข้อความเรื่อง "ทิศหน้า" ต้องตรงกับชนิดทรัพย์: บ้าน = หน้าบ้าน · คอนโด = หน้าห้อง/ระเบียง · อาคารพาณิชย์/สำนักงาน/ค้าปลีก/โรงแรม = ด้านหน้าอาคาร · โกดัง/โรงงาน · ที่ดิน = ด้านติดถนน
export type FacingKind = "house" | "condo" | "building" | "warehouse" | "land" | "other";

export function facingKind(propertyType: string | null | undefined): FacingKind {
  switch (propertyType) {
    case "house": case "townhouse": case "twin_house": case "pool_villa": return "house";
    case "condo": return "condo";
    case "shophouse": case "office": case "retail": case "hotel": return "building";
    case "warehouse": case "factory": return "warehouse";
    case "land": return "land";
    default: return "other";
  }
}

/** ส่วนที่ผู้ลงประกาศเปิด/ปิดได้ต่อทรัพย์ — ไม่มีคอลัมน์/ค่าว่าง = แสดง (ทนช่วง migration) */
export type SectionFlags = { show_fengshui?: boolean | null; show_compass?: boolean | null; show_ai_analysis?: boolean | null; show_avatar?: boolean | null };
export const sectionOn = (l: SectionFlags, k: keyof SectionFlags): boolean => l[k] !== false;
