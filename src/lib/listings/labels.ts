import type { Dict } from "@/lib/i18n/dict";

/** ป้ายของค่า enum จากพจนานุกรม เช่น lbl(t, "type_", "condo") — ไม่พบ = คืนค่าเดิม */
export function lbl(t: Dict, prefix: string, key: string | null | undefined): string {
  if (!key) return "";
  return (t as Record<string, string>)[`${prefix}${key}`] ?? key;
}

export function units(t: Dict) {
  return { total: t.unit_total, month: t.unit_month, week: t.unit_week, night: t.unit_night, year: t.unit_year, hour: t.unit_hour, day: t.unit_day } as const;
}
