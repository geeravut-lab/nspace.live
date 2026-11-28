import { NextResponse } from "next/server";
import { DICTS } from "@/lib/i18n/dict";
import { bindLine, bindRateLimited, lineUnfollowed, loadLineConfig, replyToLine, userLang } from "@/lib/line/server";
import { parseLinkCode, verifyLineSignature } from "@/lib/line/signature";

export const dynamic = "force-dynamic";
const MAX_BODY = 200 * 1024;

type LineEvent = { type?: string; replyToken?: string; source?: { userId?: string }; message?: { type?: string; text?: string } };

/** Webhook ของ LINE: ตรวจลายเซ็นจากไบต์ดิบก่อนทำอะไร → ตอบ 200 เสมอเมื่อลายเซ็นถูก (LINE จะ retry/ปิด webhook ถ้าตอบ error บ่อย) */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ error: "too_large" }, { status: 413 });
  const cfg = await loadLineConfig();
  if (!cfg.secret) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  if (!verifyLineSignature(cfg.secret, raw, req.headers.get("x-line-signature"))) return NextResponse.json({ error: "bad_signature" }, { status: 401 });
  let body: { events?: LineEvent[] };
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "bad_json" }, { status: 400 }); }
  const events = Array.isArray(body.events) ? body.events.slice(0, 20) : [];
  for (const ev of events) {
    const uid = ev.source?.userId;
    if (!uid) continue;
    try {
      if (ev.type === "unfollow") { await lineUnfollowed(uid); continue; }
      if (ev.type !== "message" || ev.message?.type !== "text" || !ev.replyToken || !cfg.token) continue;
      if (await bindRateLimited(uid)) continue; // เกิน 10 ครั้ง/10 นาที: เงียบ (ชะลอการเดารหัส)
      const code = parseLinkCode(ev.message.text ?? "");
      if (!code) { await replyToLine(cfg.token, ev.replyToken, `${DICTS.th.line_help}\n\n${DICTS.en.line_help}`); continue; }
      const r = await bindLine(code, uid);
      if (r.ok) { const d = DICTS[await userLang(r.userId)]; await replyToLine(cfg.token, ev.replyToken, d.line_bound); }
      else await replyToLine(cfg.token, ev.replyToken, `${DICTS.th[r.reason === "taken" ? "line_taken" : "line_bad_code"]}\n\n${DICTS.en[r.reason === "taken" ? "line_taken" : "line_bad_code"]}`);
    } catch (e) {
      console.error("[line webhook] event failed:", (e as Error)?.message);
    }
  }
  return NextResponse.json({ ok: true });
}
