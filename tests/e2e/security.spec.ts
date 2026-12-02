import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { adminClient, createTempUser, deleteListings, seedListing, signIn, userClient } from "./helpers";

test.setTimeout(240_000);
const URL_ = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = () => createClient(URL_(), process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });

// ตารางที่ anon อ่านได้โดยตั้งใจ (ทุกตัวมี policy จำกัดแถว) — เพิ่มตารางใหม่ที่เปิดสาธารณะต้องมาแก้ที่นี่โดยตั้งใจ
const PUBLIC_READ = ["experts", "listing_media", "listing_offers", "listing_price_history", "listing_reviews", "listing_surroundings", "listings", "live_sessions", "price_list", "service_types"];
const AUTH_WRITE = ["favorites"];
const AUTH_UPDATE_COLS = ["notification_prefs.line_reminders", "notification_prefs.line_transactional", "notifications.read_at", "profiles.avatar_url", "profiles.display_name", "profiles.lang"];

test("database: every table has RLS; anon cannot write; only intended tables are readable/writable", async ({}, info) => {
  test.skip(info.project.name !== "desktop");
  const sb = adminClient();
  const { data, error } = await sb.rpc("security_audit");
  expect(error).toBeNull();
  const a = data as Record<string, unknown>;
  expect(a.no_rls).toEqual([]);
  expect(a.anon_write).toEqual([]);
  expect(a.anon_select).toEqual(PUBLIC_READ);
  expect(a.auth_write).toEqual(AUTH_WRITE);
  expect(a.auth_update_cols).toEqual(AUTH_UPDATE_COLS);
  expect(a.definer_without_search_path).toEqual([]);
  expect(a.anon_exec_functions).toEqual(["bangkok_today", "is_staff_me", "listing_is_mine", "listing_is_public"]);
  expect(a.public_buckets).toEqual(["listing-media"]);
  expect(a.storage_policies).toBe(0); // ไม่มี policy บน storage.objects = เขียน/อ่านไฟล์ส่วนตัวผ่าน server เท่านั้น
  expect(Number(a.tables)).toBeGreaterThan(60);
});

test("anon direct access: private tables return nothing, public tables hide non-public rows, writes are refused", async ({}, info) => {
  test.skip(info.project.name !== "desktop");
  const sb = adminClient();
  const names = ((await sb.rpc("security_audit")).data as { table_names: string[] }).table_names;
  const a = anon();
  for (const t of names) {
    const r = await a.from(t).select("*").limit(5);
    if (!PUBLIC_READ.includes(t)) expect(r.data ?? [], `anon เห็นข้อมูลจาก ${t}`).toEqual([]);
    const w = await a.from(t).insert({}).select();
    expect(w.error, `anon เขียน ${t} ได้`).toBeTruthy();
    const u = await a.from(t).update({}).not("created_at", "is", null).select();
    expect(u.data ?? [], `anon แก้ ${t} ได้`).toEqual([]);
    const d = await a.from(t).delete().not("created_at", "is", null).select();
    expect(d.data ?? [], `anon ลบ ${t} ได้`).toEqual([]);
  }
  // ตารางสาธารณะ: ประกาศที่ไม่เผยแพร่ (ร่าง/ถูกปฏิเสธ/รอตรวจ/ถังขยะ) ไม่เห็น; ผู้เชี่ยวชาญเฉพาะที่อนุมัติ
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const ids: string[] = [];
  try {
    for (const status of ["draft", "pending_review", "rejected", "archived"]) ids.push((await seedListing({ ownerId: owner.id, title: `QASEC ${status}`, status })).id);
    const del = await seedListing({ ownerId: owner.id, title: "QASEC trash" }); ids.push(del.id);
    await sb.from("listings").update({ deleted_at: new Date().toISOString() }).eq("id", del.id);
    const seen = (await a.from("listings").select("title_th, status").like("title_th", "QASEC%")).data ?? [];
    expect(seen).toEqual([]);
    expect((await a.from("experts").select("status")).data?.every((e) => e.status === "approved")).toBe(true);
    expect((await a.from("listing_private").select("*")).data ?? []).toEqual([]);
    expect((await a.from("profiles").select("*")).data ?? []).toEqual([]);
  } finally { await deleteListings(ids); await owner.cleanup(); }
});

test("a signed-in user cannot read or change other users' data, escalate roles, or call privileged functions", async ({}, info) => {
  test.skip(info.project.name !== "desktop");
  const u1 = await createTempUser({ admin: false, roles: ["customer"] });
  const u2 = await createTempUser({ admin: false, roles: ["customer"] });
  try {
    const c1 = await userClient(u1.email, u1.password);
    const names = ((await adminClient().rpc("security_audit")).data as { table_names: string[] }).table_names;
    // ตารางที่เจ้าของข้อมูลอ่านได้: ต้องเห็นเฉพาะของตัวเอง — ตรวจว่าไม่มีแถวของ u2 รั่ว
    for (const t of names) {
      const r = await c1.from(t).select("*").limit(200);
      const rows = (r.data ?? []) as Record<string, unknown>[];
      for (const row of rows) for (const col of ["user_id", "buyer_id", "client_id", "requester_id", "reporter_id", "reviewer_id", "tenant_id"]) if (row[col] === u2.id) throw new Error(`รั่ว: ${t}.${col} ของผู้ใช้อื่น`);
    }
    // ยกระดับสิทธิ์ตรง ๆ ไม่ได้
    expect((await c1.from("profiles").update({ roles: ["staff"] }).eq("id", u1.id).select("id")).data ?? []).toEqual([]);
    expect((await c1.from("admins").insert({ user_id: u1.id })).error).toBeTruthy();
    expect((await c1.rpc("grant_admin", { actor: u1.id, target: u1.id })).error).toBeTruthy();
    expect((await c1.rpc("admin_set_staff", { actor: u1.id, target: u1.id, p_on: true })).error).toBeTruthy();
    expect((await c1.rpc("admin_set_suspended", { actor: u1.id, target: u2.id, p_on: true })).error).toBeTruthy();
    expect((await c1.rpc("security_audit")).error).toBeTruthy();
    expect((await c1.rpc("admin_purge_audit", { actor: u1.id })).error).toBeTruthy();
    expect((await c1.rpc("admin_analytics", { p_days: 7 })).error).toBeTruthy();
    expect((await c1.from("price_list").update({ amount_thb: 1 }).eq("code", "boost_7d").select("code")).data ?? []).toEqual([]);
    expect((await c1.from("profiles").update({ display_name: "x" }).eq("id", u2.id).select("id")).data ?? []).toEqual([]);
    expect((await c1.from("audit_log").select("*")).data ?? []).toEqual([]);
    const sp = await c1.storage.from("private-docs").list(u2.id);
    expect(sp.data ?? []).toEqual([]);
    expect((await c1.storage.from("payment-slips").upload(`${u1.id}/x.png`, new Blob(["x"]), { contentType: "image/png" })).error).toBeTruthy();
  } finally { await u1.cleanup(); await u2.cleanup(); }
});

test("security headers and CSP: present on every page type and nothing on key pages violates the policy", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop");
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("default-src 'self'");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(h["content-security-policy"]).toContain("object-src 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["strict-transport-security"]).toContain("max-age=");
  expect(h["x-powered-by"]).toBeUndefined();
  const html = await res.text();
  for (const bad of ["service_role", "SUPABASE_SECRET", "sb_secret_", "PII_ENC_KEY", "CRON_SECRET"]) expect(html).not.toContain(bad);

  const violations: string[] = [];
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const u = await createTempUser({ admin: true, roles: ["customer", "owner"] });
  const l = await seedListing({ ownerId: u.id, title: "QASEC csp", images: 1, extra: { facing_deg: 180 } });
  try {
    await signIn(page, u.email, u.password);
    for (const path of ["/", "/search", "/search?view=map", `/p/${l.slug}`, `/p/${l.slug}/fengshui`, "/calculators", "/auspicious", "/match", "/assistant", "/account", "/owner", "/admin", "/admin/audit", "/plans", "/live"]) {
      await page.goto(path, { waitUntil: "load" });
      await page.waitForTimeout(1200);
      const v = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
      for (const x of v) violations.push(`${path}: ${x}`);
    }
  } finally { await deleteListings([l.id]); await u.cleanup(); }
  expect(violations).toEqual([]);
});
