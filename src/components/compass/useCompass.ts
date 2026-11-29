"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { circMean } from "@/lib/fengshui/compass";

type OrientationEvt = DeviceOrientationEvent & { webkitCompassHeading?: number };
type IOSOrientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

/**
 * เข็มทิศมือถือ (ค่าอ่านอยู่บนเครื่องผู้ใช้เท่านั้น ไม่ส่งไปที่ใด): ค่าเฉลี่ยวงกลมของ 12 ตัวอย่างล่าสุด
 * iOS ต้องขอสิทธิ์ก่อน; ไม่มี event ภายใน 2.5 วินาที = เครื่องไม่มีเซนเซอร์/ไม่อนุญาต
 */
export function useCompass() {
  const [on, setOn] = useState(false);
  const [deg, setDeg] = useState<number | null>(null);
  const [problem, setProblem] = useState<"denied" | "unsupported" | null>(null);
  const buf = useRef<number[]>([]);
  const denied = useRef(false);

  useEffect(() => {
    if (!on) return;
    const handler = (e: Event) => {
      const ev = e as OrientationEvt;
      let h: number | null = null;
      if (typeof ev.webkitCompassHeading === "number") h = ev.webkitCompassHeading;
      else if (ev.absolute && typeof ev.alpha === "number") h = (360 - ev.alpha) % 360;
      if (h == null || Number.isNaN(h)) return;
      buf.current = [...buf.current.slice(-11), h];
      const m = circMean(buf.current);
      setDeg(m == null ? null : Math.round(m) % 360);
    };
    window.addEventListener("deviceorientationabsolute", handler, true);
    window.addEventListener("deviceorientation", handler, true);
    const timeout = window.setTimeout(() => {
      if (buf.current.length === 0) { setProblem(denied.current ? "denied" : "unsupported"); setOn(false); }
    }, 2500);
    return () => {
      window.removeEventListener("deviceorientationabsolute", handler, true);
      window.removeEventListener("deviceorientation", handler, true);
      window.clearTimeout(timeout);
    };
  }, [on]);

  const start = useCallback(async () => {
    setProblem(null);
    buf.current = [];
    setDeg(null);
    const D = (typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : null) as IOSOrientation | null;
    if (!D) { setProblem("unsupported"); return; }
    denied.current = false;
    if (typeof D.requestPermission === "function") {
      try { denied.current = (await D.requestPermission()) !== "granted"; } catch { denied.current = true; }
    }
    setOn(true);
  }, []);
  const stop = useCallback(() => setOn(false), []);
  return { on, deg, problem, start, stop };
}
