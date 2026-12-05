import { createClient } from "@supabase/supabase-js";
import type { Locator, Page } from "@playwright/test";

/** สร้างผู้ใช้ทดสอบชั่วคราว (service role) — ลบทิ้งหลังทดสอบ; ไม่มีรหัสผ่านถาวรที่ไหน */
export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SECRET_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function createTempUser(opts: { admin: boolean; roles?: string[] | null; email?: string }) {
  const sb = adminClient();
  const email = opts.email ?? `qa+${Date.now()}${Math.floor(Math.random() * 1e4)}@nspace.live`;
  const password = `Qa!${crypto.randomUUID()}`;
  const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw error ?? new Error("createUser failed");
  // ค่าเริ่มต้น: มีบทบาท customer แล้ว (ไม่ถูกพาไปหน้า /welcome) — ส่ง roles: null เพื่อทดสอบการเลือกบทบาทครั้งแรก
  const roles = opts.roles === undefined ? ["customer"] : opts.roles;
  if (roles && roles.length) {
    const p = await sb.from("profiles").update({ roles, active_role: roles[0] }).eq("id", data.user.id).select("id");
    if (p.error || p.data.length !== 1) throw p.error ?? new Error("profile roles failed");
  }
  if (opts.admin) {
    const r = await sb.from("admins").insert({ user_id: data.user.id }).select("user_id");
    if (r.error || r.data.length !== 1) throw r.error ?? new Error("grant failed");
  }
  return {
    id: data.user.id,
    email,
    password,
    cleanup: async () => {
      await purgeRevenue(data.user!.id);
      await purgeOwnerListings(data.user!.id);
      await sb.from("admins").delete().eq("user_id", data.user!.id);
      await sb.auth.admin.deleteUser(data.user!.id);
    },
  };
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
  await page.getByTestId("login-submit").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
}

export async function noHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

/** client ของผู้ใช้จริง (publishable key + JWT ของผู้ใช้) — จำลองคนยิง request ตรงโดยไม่ผ่านหน้าจอ */
export async function userClient(email: string, password: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const r = await sb.auth.signInWithPassword({ email, password });
  if (r.error) throw r.error;
  return sb;
}

export function anonClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
}

export const isLocal = () => /localhost|127\.0\.0\.1/.test(process.env.E2E_BASE_URL ?? "http://localhost:3100");

/** ลบไฟล์รูปใน storage ของประกาศทั้งหมดของผู้ใช้ (แถวประกาศลบตามผู้ใช้ด้วย cascade แต่ไฟล์ไม่ลบเอง) */
/** สัญญา/นัดซินแสเป็น on delete restrict (กันลบหลักฐานเงิน) — ทดสอบต้องล้างก่อนลบผู้ใช้/ประกาศ */
export async function purgeServices(userId: string) {
  const sb = adminClient();
  const { data: orders } = await sb.from("service_orders").select("id").eq("customer_id", userId);
  const { data: prov } = await sb.from("service_providers").select("id").eq("owner_user", userId);
  const { data: porders } = prov?.length ? await sb.from("service_orders").select("id").in("provider_id", prov.map((p) => p.id)) : { data: [] };
  const ids = [...new Set([...(orders ?? []), ...(porders ?? [])].map((o) => o.id as string))];
  for (const id of ids) {
    for (const b of ["service-media", "service-deliverables"]) {
      const { data: files } = await sb.storage.from(b).list(id, { limit: 1000 });
      if (files?.length) await sb.storage.from(b).remove(files.map((f) => `${id}/${f.name}`));
    }
  }
  if (ids.length) await sb.from("service_payouts").delete().in("order_id", ids);
  if (ids.length) await sb.from("service_orders").delete().in("id", ids);
  for (const p of prov ?? []) {
    const { data: files } = await sb.storage.from("provider-docs").list(p.id, { limit: 100 });
    if (files?.length) await sb.storage.from("provider-docs").remove(files.map((f) => `${p.id}/${f.name}`));
  }
  if (prov?.length) await sb.from("service_providers").delete().in("id", prov.map((p) => p.id));
}
/** ลบดีล (13-F) ของผู้ใช้ + ไฟล์หลักฐาน + ใบแจ้งค่านายหน้า — ต้องทำก่อนลบผู้ใช้/ประกาศ (FK restrict) */
export async function purgeDeals(where: { userId?: string; listingIds?: string[] }) {
  const sb = adminClient();
  let q = sb.from("deals").select("id, payment_id");
  if (where.userId) q = q.or(`owner_id.eq.${where.userId},buyer_id.eq.${where.userId}`);
  else if (where.listingIds?.length) q = q.in("listing_id", where.listingIds);
  else return;
  const { data } = await q;
  for (const d of data ?? []) {
    const { data: files } = await sb.storage.from("deal-evidence").list(d.id, { limit: 100 });
    if (files?.length) await sb.storage.from("deal-evidence").remove(files.map((f) => `${d.id}/${f.name}`));
    await sb.from("deals").delete().eq("id", d.id);
    if (d.payment_id) await sb.from("payments").delete().eq("id", d.payment_id);
  }
  if (where.userId) await sb.from("listing_commissions").delete().eq("owner_id", where.userId);
}
export async function purgeRevenue(userId: string) {
  const sb = adminClient();
  await purgeDeals({ userId });
  await purgeServices(userId);
  await sb.from("contracts").delete().or(`owner_id.eq.${userId},tenant_id.eq.${userId}`);
  await sb.from("consultations").delete().or(`expert_id.eq.${userId},client_id.eq.${userId}`);
}

export async function purgeOwnerListings(ownerId: string) {
  const sb = adminClient();
  await purgeRevenue(ownerId);
  const { data } = await sb.from("listings").select("id").eq("owner_id", ownerId);
  for (const l of data ?? []) {
    const { data: files } = await sb.storage.from("listing-media").list(l.id);
    if (files?.length) await sb.storage.from("listing-media").remove(files.map((f) => `${l.id}/${f.name}`));
  }
}

export type SeedOffer = { type: "sale" | "rent" | "leasehold" | "rent_to_own" | "down_transfer" | "rent_short" | "coliving" | "space_hourly" | "parking" | "land_lease" | "sale_leaseback" | "best_offer" | "investor_wanted"; price: number; unit?: string; extra?: Record<string, unknown> };

/** สร้างประกาศตรงผ่าน service role (ใช้เตรียมข้อมูลทดสอบค้นหา/หน้าทรัพย์ ไม่ผ่านหน้าจอ) */
export async function seedListing(o: {
  ownerId: string; title: string; status?: string; type?: string; source?: string; province?: string; district?: string;
  offers?: SeedOffer[]; beds?: number; area?: number; lat?: number; lng?: number; images?: number; description?: string; extra?: Record<string, unknown>;
}) {
  const sb = adminClient();
  const slug = `qa-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36)}`.slice(0, 40);
  const row = {
    slug, owner_id: o.ownerId, created_by: o.ownerId, property_type: o.type ?? "house", source_type: o.source ?? "resale", status: o.status ?? "published",
    title_th: o.title, title_en: o.title + " EN", description_th: o.description ?? "รายละเอียดทรัพย์สำหรับทดสอบระบบ ความยาวเกินสี่สิบตัวอักษรเพื่อผ่านเกณฑ์ตรวจ",
    province: o.province ?? "nonthaburi", district: o.district ?? "เมือง", lat: o.lat ?? 13.86, lng: o.lng ?? 100.51,
    usable_area_sqm: o.area ?? 150, bedrooms: o.beds ?? 3, bathrooms: 2,
    published_at: o.status === "draft" || o.status === "pending_review" ? null : new Date().toISOString(), last_confirmed_at: new Date().toISOString(),
    ...(o.extra ?? {}),
  };
  const ins = await sb.from("listings").insert(row).select("id, slug");
  if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("seed listing failed");
  const id = ins.data[0].id as string;
  for (const of of o.offers ?? [{ type: "sale", price: 3_000_000 }]) {
    const unit = of.unit ?? (of.type === "sale" || of.type === "sale_leaseback" || of.type === "best_offer" || of.type === "investor_wanted" || of.type === "leasehold" || of.type === "down_transfer" ? "total" : of.type === "rent_short" ? "week" : of.type === "space_hourly" ? "hour" : of.type === "land_lease" ? "year" : "month");
    const r = await sb.from("listing_offers").insert({ listing_id: id, offer_type: of.type, price_thb: of.price, price_unit: unit, ...(of.extra ?? {}) }).select("id");
    if (r.error) throw r.error;
  }
  for (let i = 0; i < (o.images ?? 0); i++) {
    const r = await sb.from("listing_media").insert({ listing_id: id, kind: "image", storage_path: `${id}/seed${i}.webp`, thumb_path: `${id}/seed${i}-t.webp`, sort_order: i, is_cover: i === 0 }).select("id");
    if (r.error) throw r.error;
  }
  return { id, slug: ins.data[0].slug as string };
}

export async function deleteListings(ids: string[]) {
  if (!ids.length) return;
  const sb = adminClient();
  await purgeDeals({ listingIds: ids });
  await sb.from("contracts").delete().in("listing_id", ids);
  for (const id of ids) {
    const { data: files } = await sb.storage.from("listing-media").list(id);
    if (files?.length) await sb.storage.from("listing-media").remove(files.map((f) => `${id}/${f.name}`));
  }
  await sb.from("listings").delete().in("id", ids);
}

/** แถวในคิว/รายการที่เป็นของผู้ใช้ทดสอบคนนี้เท่านั้น (ข้อมูลเดโมในฐานข้อมูลเดียวกันต้องไม่ทำให้นับผิด) — คิวแสดงชื่อที่แสดง (ขึ้นต้น qa+…) หรือรหัสผู้ใช้ 8 ตัวแรก */
export function mine(page: Page, testid: string, u: { id: string; email: string }): Locator {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return page.locator(`[data-testid="${testid}"]`).filter({ hasText: new RegExp(`${esc(u.email.split("@")[0])}|${u.id.slice(0, 8)}`) });
}

/** รายงานฮวงจุ้ย/แพ็ก/ครอบครัวเป็นของเสียเงินเมื่อแอดมินเปิดราคา (เฟส 8) — เทสต์ที่ตรวจเนื้อหารายงานต้องปิดราคาชั่วคราวแล้วคืนค่าเดิมเสมอ */
export async function freeReports(): Promise<() => Promise<void>> {
  const sb = adminClient();
  const codes = ["fs_report", "fs_pack5", "fs_family"];
  const before = (await sb.from("price_list").select("code, active").in("code", codes)).data ?? [];
  await sb.from("price_list").update({ active: false }).in("code", codes);
  return async () => { for (const r of before) await sb.from("price_list").update({ active: r.active }).eq("code", r.code); };
}

/** ผู้ให้บริการที่อนุมัติแล้ว (ตั้งตรงผ่าน service role — เส้นทางสมัคร/อนุมัติจริงทดสอบแยกใน phase12-provider) */
export async function seedProvider(ownerId: string, o: { name?: string; codes?: string[]; provinces?: string[] } = {}) {
  const sb = adminClient();
  const r = await sb.from("service_providers").insert({ owner_user: ownerId, name: o.name ?? "QA ทีมช่าง", kind: "team", status: "approved", provinces: o.provinces ?? ["nonthaburi"], service_codes: o.codes ?? ["renovation"], reviewed_by: ownerId, reviewed_at: new Date().toISOString() }).select("id");
  if (r.error || r.data?.length !== 1) throw r.error ?? new Error("seed provider failed");
  await sb.from("profiles").update({ roles: ["customer", "provider"], active_role: "customer" }).eq("id", ownerId).select("id");
  return r.data[0].id as string;
}

/** ใบงานบริการที่อยู่ในสถานะที่ต้องการ (ข้ามขั้นตอนด้วย service role เพื่อทดสอบเฉพาะเรื่อง) */
export async function seedServiceOrder(o: { customerId: string; providerId: string | null; status: string; code?: string; title?: string; over?: Record<string, unknown> }) {
  const sb = adminClient();
  const r = await sb.from("service_orders").insert({ customer_id: o.customerId, provider_id: o.providerId, service_code: o.code ?? "renovation", title: o.title ?? "QA ใบงานทดสอบ", province: "nonthaburi", status: o.status, min_photos: 3, warranty_days: 90, total_thb: 40000, fee_pct: 12, fee_thb: 4800, ...(o.over ?? {}) }).select("id");
  if (r.error || r.data?.length !== 1) throw r.error ?? new Error("seed order failed");
  return r.data[0].id as string;
}
