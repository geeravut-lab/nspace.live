"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, Square } from "lucide-react";
import type { Dict, UiLang } from "@/lib/i18n/dict";

/** ปุ่มพูดแทนพิมพ์ — ใช้ Web Speech API ของเบราว์เซอร์ (ไม่มีเซิร์ฟเวอร์ของเราเกี่ยวกับเสียง ไม่เก็บเสียง) · ไม่รองรับ = ไม่แสดงปุ่ม */
type Rec = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onstart: (() => void) | null; onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
};
type RecCtor = new () => Rec;
const ctorOf = (): RecCtor | null => {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const noopSubscribe = () => () => {};
export const VOICE_LOCALE: Record<UiLang, string> = { th: "th-TH", en: "en-US", zh: "zh-CN" };

export function VoiceButton({ t, lang, value, onChange, max = 600, disabled, testId = "voice" }: { t: Dict; lang: UiLang; value: string; onChange: (v: string) => void; max?: number; disabled?: boolean; testId?: string }) {
  const supported = useSyncExternalStore(noopSubscribe, () => ctorOf() !== null, () => false);
  const [state, setState] = useState<"idle" | "starting" | "listening">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  const rec = useRef<Rec | null>(null);
  const base = useRef("");
  useEffect(() => () => { try { rec.current?.abort(); } catch { /* ignore */ } }, []);
  if (!supported) return null;

  const stop = () => { try { rec.current?.stop(); } catch { /* ignore */ } };
  const start = () => {
    const C = ctorOf();
    if (!C) return;
    setMsg(null); setState("starting");
    base.current = value.trim() ? value.trimEnd() + " " : "";
    const r = new C();
    r.lang = VOICE_LOCALE[lang]; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    r.onstart = () => setState("listening");
    r.onresult = (e) => {
      let s = "";
      for (let i = 0; i < e.results.length; i++) s += e.results[i][0]?.transcript ?? "";
      onChange((base.current + s).slice(0, max));
    };
    r.onerror = (e) => {
      const m = e.error === "not-allowed" || e.error === "service-not-allowed" ? t.vc_denied : e.error === "no-speech" ? t.vc_nospeech : e.error === "audio-capture" ? t.vc_nomic : e.error === "aborted" ? null : t.vc_network;
      setMsg(m);
    };
    r.onend = () => { setState("idle"); rec.current = null; };
    rec.current = r;
    try { r.start(); } catch { setState("idle"); setMsg(t.vc_network); }
  };
  const busy = state !== "idle";
  return (
    <div className="flex flex-col items-center gap-1" data-testid={`${testId}-wrap`}>
      <button
        type="button" data-nobusy="true" disabled={disabled}
        aria-pressed={state === "listening"} aria-label={busy ? t.vc_stop : t.vc_start} title={busy ? t.vc_stop : t.vc_start}
        onClick={() => (busy ? stop() : start())}
        className={`btn min-h-11 min-w-11 shrink-0 px-3 ${state === "listening" ? "border border-danger bg-danger/10 text-danger" : "btn-outline"}`}
        data-testid={testId} data-state={state}
      >
        {state === "starting" ? <span className="ns-spinner size-4" aria-hidden /> : state === "listening" ? <><span className="size-2 animate-pulse rounded-full bg-danger" aria-hidden /><Square aria-hidden className="size-4" /></> : <Mic aria-hidden className="size-5" />}
      </button>
      <span role="status" aria-live="polite" className={msg ? "max-w-40 text-center text-[11px] leading-tight text-danger" : "sr-only"} data-testid={`${testId}-status`}>
        {msg ?? (state === "starting" ? t.vc_starting : state === "listening" ? t.vc_listening : "")}
      </span>
    </div>
  );
}
