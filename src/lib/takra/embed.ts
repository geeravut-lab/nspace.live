// ตรวจ URL ฝังห้องไลฟ์ (pure): https เท่านั้น, โดเมนต้องอยู่ใน allow-list, ห้าม IP/ชื่อภายใน/พอร์ต/ข้อมูลผู้ใช้
export const DEFAULT_ALLOWED_HOSTS = ["takra.ai", "www.takra.ai", "aivora-lc.netlify.app"];

export function embedProblem(raw: string, allowed: readonly string[] = DEFAULT_ALLOWED_HOSTS): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return "err_embed_invalid"; }
  if (u.protocol !== "https:" || u.port || u.username || u.password) return "err_embed_invalid";
  const h = u.hostname.toLowerCase();
  if (/^[0-9.]+$/.test(h) || /(^|\.)(localhost|local|internal|lan|home|corp|intranet)$/.test(h)) return "err_embed_invalid";
  if (!allowed.some((a) => h === a || h.endsWith("." + a))) return "err_embed_host";
  if (raw.length > 400) return "err_embed_invalid";
  return null;
}

/** ข้อมูลทรัพย์ที่ซิงก์ให้ TAKRA แทน "ข้อมูลสินค้า" — เฉพาะข้อเท็จจริงสาธารณะ (ไม่มีที่อยู่/พิกัดจริง/เลขที่บ้าน/ข้อมูลเจ้าของ) */
export type SyncListing = { id: string; slug: string; title_th: string | null; title_en: string | null; province: string | null; district: string | null; property_type: string; status: string; bedrooms: number | null; usable_area_sqm: number | null; listing_offers: { offer_type: string; price_thb: number; price_unit: string; active: boolean }[] };
export function takraPayload(l: SyncListing, siteUrl: string) {
  return {
    type: "property.upsert", id: l.id, url: `${siteUrl}/p/${l.slug}`,
    title: { th: l.title_th, en: l.title_en }, location: { province: l.province, district: l.district }, property_type: l.property_type,
    available: ["published", "reserved"].includes(l.status) && l.status === "published", status: l.status, bedrooms: l.bedrooms, usable_sqm: l.usable_area_sqm,
    offers: (l.listing_offers ?? []).filter((o) => o.active).map((o) => ({ type: o.offer_type, price_thb: Number(o.price_thb), unit: o.price_unit })),
  };
}
