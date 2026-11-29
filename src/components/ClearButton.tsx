"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

/**
 * ปุ่ม × ท้ายกล่องข้อความทุกกล่องในระบบ (ข้อ 6: กดครั้งเดียวล้างข้อความที่เคยใส่ แทนการลบทีละตัวอักษร)
 * - ปุ่มลอยเดียวทั้งแอป วางทับปลายกล่องที่ "โฟกัสอยู่หรือเมาส์ชี้อยู่" และมีข้อความ — ไม่ต้องแก้ทุกฟอร์ม
 * - ใช้กับ input ชนิดข้อความ/ค้นหา/อีเมล/URL/โทร/ตัวเลข และ textarea ที่แก้ไขได้ (ไม่รวมรหัสผ่าน วันที่ ไฟล์ ช่องติ๊ก)
 * - ล้างผ่าน native setter + event "input" ให้ React (controlled) รับค่าใหม่ — ไม่ทะลุฟอร์มที่ใช้ state
 * - ปิดเฉพาะกล่องด้วย data-noclear
 */
const TYPES = new Set(["", "text", "search", "email", "url", "tel", "number"]);

function eligible(el: EventTarget | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return false;
  if (el instanceof HTMLInputElement && !TYPES.has(el.type)) return false;
  if (el.readOnly || el.disabled || el.hasAttribute("data-noclear") || el.closest("[data-noclear]")) return false;
  return true;
}

export function ClearButton({ label }: { label: string }) {
  const [el, setEl] = useState<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number; h: number } | null>(null);
  const [filled, setFilled] = useState(false);
  const focused = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const hovered = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const hideTimer = useRef<number | null>(null);
  const over = useRef(false);

  const pick = useCallback(() => {
    const t = focused.current ?? hovered.current;
    setEl(t);
    setFilled(Boolean(t?.value));
    if (t) t.setAttribute("data-clearable", "true"); // เว้นที่ท้ายกล่องไม่ให้ข้อความชนปุ่ม (ดู globals.css)
  }, []);

  const place = useCallback(() => {
    if (!el) return setPos(null);
    const r = el.getBoundingClientRect();
    const visible = r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
    setPos(visible ? { x: r.right, y: r.top, h: r.height } : null);
  }, [el]);

  useEffect(() => {
    const later = () => { if (hideTimer.current) window.clearTimeout(hideTimer.current); hideTimer.current = window.setTimeout(pick, 160); };
    const onFocusIn = (e: Event) => { if (eligible(e.target)) { focused.current = e.target; pick(); } };
    const onFocusOut = (e: Event) => { if (focused.current === e.target) { focused.current = null; later(); } };
    const onOver = (e: Event) => { if (eligible(e.target)) { hovered.current = e.target; pick(); } };
    const onOut = (e: Event) => { if (hovered.current === e.target && !over.current) { hovered.current = null; later(); } };
    const onInput = (e: Event) => { if (e.target === el) setFilled(Boolean((e.target as HTMLInputElement).value)); };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("input", onInput, true);
    document.addEventListener("change", onInput, true);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("change", onInput, true);
    };
  }, [el, pick]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(place); // วางตำแหน่งหลังวาดหน้า (ไม่ setState ตรง ๆ ใน effect)
    if (!el) return () => window.cancelAnimationFrame(raf);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    ro?.observe(el);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { window.cancelAnimationFrame(raf); ro?.disconnect(); window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [el, place, filled]);

  function clear() {
    if (!el) return;
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    setFilled(false);
    el.focus();
  }

  if (!el || !pos || !filled) return null;
  const multiline = el instanceof HTMLTextAreaElement;
  const size = 32;
  return (
    <button
      type="button"
      data-nobusy="true"
      data-testid="clear-input"
      aria-label={label}
      tabIndex={-1}
      onPointerDown={(e) => e.preventDefault()} // กดแล้วกล่องไม่เสียโฟกัส (บนมือถือคีย์บอร์ดไม่หุบ)
      onPointerEnter={() => { over.current = true; }}
      onPointerLeave={() => { over.current = false; }}
      onClick={clear}
      className="fixed z-[45] grid place-items-center rounded-full bg-surface-2 text-muted shadow-sm transition-colors hover:bg-primary-soft hover:text-ink"
      style={{ width: size, height: size, left: pos.x - size - 6, top: multiline ? pos.y + 6 : pos.y + (pos.h - size) / 2 }}
    >
      <X aria-hidden className="size-4" />
    </button>
  );
}
