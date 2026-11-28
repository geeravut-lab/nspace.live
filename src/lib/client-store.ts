"use client";
// รายการเปรียบเทียบ / ดูล่าสุด เก็บในเบราว์เซอร์ (localStorage) — ไม่ส่งข้อมูลการเข้าชมไปเก็บที่เซิร์ฟเวอร์
import { useSyncExternalStore } from "react";

export const COMPARE_KEY = "ns_compare";
export const RECENT_KEY = "ns_recent";
export const COMPARE_MAX = 5;
export const RECENT_MAX = 20;

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: string[] }>();

function read(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const hit = cache.get(key);
    if (hit && hit.raw === raw) return hit.value; // useSyncExternalStore ต้องได้อ้างอิงเดิมเมื่อค่าไม่เปลี่ยน
    const v = raw ? (JSON.parse(raw) as unknown) : [];
    const value = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 50) : [];
    cache.set(key, { raw, value });
    return value;
  } catch {
    return [];
  }
}
function write(key: string, value: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
  listeners.forEach((l) => l());
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
};
const EMPTY: string[] = [];

export function useStored(key: string): string[] {
  return useSyncExternalStore(subscribe, () => read(key), () => EMPTY);
}
export const getStored = read;

export function toggleCompare(id: string): "added" | "removed" | "full" {
  const cur = read(COMPARE_KEY);
  if (cur.includes(id)) {
    write(COMPARE_KEY, cur.filter((x) => x !== id));
    return "removed";
  }
  if (cur.length >= COMPARE_MAX) return "full";
  write(COMPARE_KEY, [...cur, id]);
  return "added";
}
export function removeCompare(id: string) { write(COMPARE_KEY, read(COMPARE_KEY).filter((x) => x !== id)); }
export function clearCompare() { write(COMPARE_KEY, []); }
export function pushRecent(id: string) { write(RECENT_KEY, [id, ...read(RECENT_KEY).filter((x) => x !== id)].slice(0, RECENT_MAX)); }
export function clearRecent() { write(RECENT_KEY, []); }
