import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// service role (secret key) — ข้าม RLS ทั้งหมด ใช้ได้เฉพาะฝั่ง server
// ห้ามตั้งชื่อ env ด้วย prefix NEXT_PUBLIC_
let cached: SupabaseClient | null = null;

export function supabaseAdmin(): SupabaseClient {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("supabase_admin_env_missing");
  cached = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cached;
}

export function hasAdminEnv(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}
