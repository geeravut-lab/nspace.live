export type AuthMethod = "email" | "google" | "aivora";

/** วิธีเข้าสู่ระบบของบัญชีนี้ (ใช้ตัดสินว่าแสดง "เปลี่ยนรหัสผ่าน" ไหม) */
export function authMethods(user: { app_metadata?: Record<string, unknown>; identities?: { provider: string }[] | null }): AuthMethod[] {
  if (user.app_metadata?.sso_provider === "aivora") return ["aivora"];
  const out: AuthMethod[] = [];
  for (const i of user.identities ?? []) {
    if (i.provider === "email") out.push("email");
    else if (i.provider === "google") out.push("google");
  }
  return out.length ? out : ["email"];
}
