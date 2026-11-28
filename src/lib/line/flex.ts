// การ์ด Flex ธีม NSpace: หัวเรื่องกรมท่า · เส้นทอง · ปุ่มเขียวมรกต — ฟังก์ชันบริสุทธิ์ (LINE ปฏิเสธทั้งข้อความถ้าเกินขีด จึงตัดทุกช่อง)
import { clip, parseNoticeBody, safeHref, type Notice } from "@/lib/notify/notice";

export const LINE_COLORS = { navy: "#0F2A3F", emerald: "#0F5C4A", gold: "#D4AF61", ink: "#13202B", muted: "#5B6670" } as const;

export function appOpenUrl(base: string, href: string | null): string {
  const b = base.replace(/\/+$/, "");
  const h = safeHref(href) ?? "/";
  const u = new URL(b + h);
  u.searchParams.set("openExternalBrowser", "1"); // เปิดในเบราว์เซอร์ของเครื่อง (เบราว์เซอร์ใน LINE ขอให้ล็อกอินใหม่)
  return u.toString();
}

export type LineMessage = { type: "flex"; altText: string; contents: Record<string, unknown> };

export function buildLineMessage(n: Pick<Notice, "title" | "body" | "href" | "imageUrl">, o: { base: string; appName: string; openLabel: string }): LineMessage {
  const { summary, rows } = parseNoticeBody(n.body);
  const shown = rows.slice(0, 8);
  const alt = [clip(n.title, 100), ...(summary ? [clip(summary, 120)] : []), ...shown.map(([k, v]) => `${clip(k, 24)} ${clip(v, 60)}`)].join(" · ");
  const bodyContents: Record<string, unknown>[] = [
    { type: "text", text: clip(n.title, 100), weight: "bold", size: "lg", color: LINE_COLORS.navy, wrap: true },
    { type: "separator", margin: "md", color: LINE_COLORS.gold },
  ];
  if (summary) bodyContents.push({ type: "text", text: clip(summary, 200), size: "sm", color: LINE_COLORS.ink, wrap: true, margin: "md" });
  for (const [k, v] of shown) {
    bodyContents.push({
      type: "box", layout: "baseline", spacing: "sm", margin: "sm",
      contents: [
        { type: "text", text: clip(k, 24), size: "xs", color: LINE_COLORS.muted, flex: 2, wrap: true },
        { type: "text", text: clip(v, 120), size: "sm", color: LINE_COLORS.ink, flex: 5, wrap: true },
      ],
    });
  }
  const bubble: Record<string, unknown> = {
    type: "bubble", size: "kilo",
    header: { type: "box", layout: "vertical", backgroundColor: LINE_COLORS.navy, paddingAll: "md", contents: [{ type: "text", text: clip(o.appName, 40), color: LINE_COLORS.gold, size: "sm", weight: "bold" }] },
    body: { type: "box", layout: "vertical", contents: bodyContents },
    footer: { type: "box", layout: "vertical", contents: [{ type: "button", style: "primary", color: LINE_COLORS.emerald, height: "sm", action: { type: "uri", label: clip(o.openLabel, 20), uri: appOpenUrl(o.base, n.href) } }] },
  };
  if (n.imageUrl && /^https:\/\//.test(n.imageUrl)) bubble.hero = { type: "image", url: n.imageUrl, size: "full", aspectRatio: "3:2", aspectMode: "cover" };
  return { type: "flex", altText: clip(alt, 400), contents: bubble };
}
