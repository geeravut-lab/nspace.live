import { createClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";

/** สร้างผู้ใช้ทดสอบชั่วคราว (service role) — ลบทิ้งหลังทดสอบ; ไม่มีรหัสผ่านถาวรที่ไหน */
export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SECRET_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function createTempUser(opts: { admin: boolean }) {
  const sb = adminClient();
  const email = `qa+${Date.now()}${Math.floor(Math.random() * 1e4)}@nspace.live`;
  const password = `Qa!${crypto.randomUUID()}`;
  const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw error ?? new Error("createUser failed");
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
