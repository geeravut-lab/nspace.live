import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { readAuditForCsv } from "@/lib/audit/read.server";
import { readAuditFilter, toCsv } from "@/lib/audit/query";

export const dynamic = "force-dynamic";

/** ส่งออก CSV ด้วยตัวกรองเดียวกับหน้าจอ — การส่งออกถูกบันทึกเสมอ */
export async function GET(req: NextRequest) {
  const { user, isAdmin } = await getViewer();
  if (!user || !isAdmin) return new NextResponse("Not found", { status: 404 });
  const filter = readAuditFilter(Object.fromEntries(req.nextUrl.searchParams));
  const rows = await readAuditForCsv(filter);
  await audit({ by: user.id, role: "admin", action: "audit.export", entity: "audit_log", detail: { rows: rows.length, group: filter.group ?? null } });
  const csv = toCsv(rows.map((r) => ({ ...r, detail: r.detail })), ["id", "at", "source", "actor_id", "actor_role", "action", "entity", "entity_id", "detail"]);
  return new NextResponse(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="audit-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
}
