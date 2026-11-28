import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** client ของผู้ใช้ (ติด RLS) สำหรับ Server Components / Actions / Route Handlers */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // เรียกจาก Server Component — proxy เป็นคนรีเฟรช cookie ให้แล้ว
        }
      },
    },
  });
}
