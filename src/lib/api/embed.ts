import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const secret = () => process.env.PII_ENC_KEY || process.env.CRON_SECRET || "";
export type Brand = { name?: string; color?: string; logo_url?: string; powered_by?: boolean };

/** โทเคนเซสชันของ widget: เซ็นด้วย HMAC (partner + หมดอายุ) — ออกให้เฉพาะเมื่อ Referer อยู่ใน allowed_origins */
export function signEmbedSession(partnerId: string, ttlSec = 1800, now = Date.now()): string {
  const body = `${partnerId}.${Math.floor(now / 1000) + ttlSec}`;
  const sig = createHmac("sha256", secret()).update(`embed:${body}`).digest("hex").slice(0, 32);
  return `${body}.${sig}`;
}
export function verifyEmbedSession(token: string, now = Date.now()): string | null {
  const m = /^([0-9a-f-]{36})\.(\d{9,12})\.([0-9a-f]{32})$/.exec(token ?? "");
  if (!m || !secret()) return null;
  const sig = createHmac("sha256", secret()).update(`embed:${m[1]}.${m[2]}`).digest("hex").slice(0, 32);
  const a = Buffer.from(sig), b = Buffer.from(m[3]);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return Number(m[2]) * 1000 > now ? m[1] : null;
}

/** Referer ของ iframe → origin ที่อนุญาต (https เท่านั้น ตรงทั้งโดเมนและพอร์ต) */
export function originAllowed(referer: string | null, allowed: readonly string[]): boolean {
  if (!referer) return false;
  try { const o = new URL(referer); return o.protocol === "https:" && allowed.includes(o.origin); } catch { return false; }
}

export function cleanOrigins(raw: string): { ok: true; origins: string[] } | { ok: false } {
  const out: string[] = [];
  for (const part of raw.split(/[\s,]+/).filter(Boolean)) {
    try { const u = new URL(part); if (u.protocol !== "https:" || u.username || u.password || /^(localhost|\d+\.\d+\.\d+\.\d+)$/.test(u.hostname)) return { ok: false }; out.push(u.origin); } catch { return { ok: false }; }
  }
  return out.length <= 20 ? { ok: true, origins: [...new Set(out)] } : { ok: false };
}

export function cleanBrand(b: Brand): Brand {
  const out: Brand = {};
  if (b.name) out.name = String(b.name).slice(0, 40).replace(/[<>]/g, "");
  if (b.color && /^#[0-9a-fA-F]{6}$/.test(b.color)) out.color = b.color;
  if (b.logo_url) { try { const u = new URL(b.logo_url); if (u.protocol === "https:") out.logo_url = u.href.slice(0, 300); } catch { /* ไม่รับ */ } }
  out.powered_by = b.powered_by !== false;
  return out;
}
