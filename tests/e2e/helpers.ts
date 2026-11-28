import { createClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";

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
