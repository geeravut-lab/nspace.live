"use client";

import type { ToolKey } from "./keys";

function send(kind: "nav" | "tool", key: string) {
  try {
    const body = JSON.stringify({ kind, key });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      if (navigator.sendBeacon("/api/usage", new Blob([body], { type: "application/json" }))) return;
    }
    void fetch("/api/usage", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true });
  } catch { /* ไม่กระทบผู้ใช้ */ }
}

export const trackNav = (key: string) => send("nav", key);

/** เครื่องมือที่ผู้ใช้ "ใช้จริง" — กันนับซ้ำ: คีย์เดียวกันภายใน 10 นาทีในเบราว์เซอร์เดียวกันนับครั้งเดียว */
export function trackTool(key: ToolKey) {
  try {
    const k = `ns_tool_${key}`;
    const last = Number(sessionStorage.getItem(k) ?? 0);
    if (Date.now() - last < 600_000) return;
    sessionStorage.setItem(k, String(Date.now()));
  } catch { /* ไม่มี sessionStorage = นับทุกครั้ง */ }
  send("tool", key);
}
