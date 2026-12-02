// ตรวจไฟล์/ลิงก์ส่งมอบ (บริสุทธิ์ — ใช้ใน server action และ unit test)
export const LINK_HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "drive.google.com", "photos.google.com", "dropbox.com", "onedrive.live.com", "1drv.ms", "matterport.com", "my.matterport.com", "kuula.co", "wetransfer.com"];
export const MIME_BY_EXT: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", zip: "application/zip" };
/** ตรวจชนิดไฟล์จากไบต์แรก (ไม่เชื่อนามสกุล/ MIME ที่ client ส่ง) — docx/xlsx/zip เป็นคอนเทนเนอร์ PK */
export function sniffDeliverable(b: Buffer, ext: string): string | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ["jpg", "jpeg"].includes(ext) ? "image/jpeg" : null;
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ext === "png" ? "image/png" : null;
  if (b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return ext === "webp" ? "image/webp" : null;
  if (b.subarray(0, 5).toString("ascii") === "%PDF-") return ext === "pdf" ? "application/pdf" : null;
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return ["docx", "xlsx", "zip"].includes(ext) ? MIME_BY_EXT[ext] : null;
  return null;
}
export const deliverableLinkOk = (raw: string): string | null => {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.username || u.password) return null;
    const h = u.hostname.toLowerCase();
    return LINK_HOSTS.some((d) => h === d || h.endsWith(`.${d}`)) ? u.toString() : null;
  } catch { return null; }
};

