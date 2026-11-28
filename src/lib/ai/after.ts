import "server-only";
import { after } from "next/server";
import { screenListing } from "./features";

/** เรียกหลังส่งตรวจ (หลังตอบ response) — พลาดต้องไม่กระทบการส่งตรวจ; ไม่ใช่ server action (client เรียกตรงไม่ได้) */
export async function screenAfterSubmit(listingId: string): Promise<void> {
  try { after(async () => { try { await screenListing(listingId); } catch (e) { console.error("[screen] failed:", (e as Error)?.message); } }); } catch { /* ไม่มี request context */ }
}
