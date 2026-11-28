"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, X } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type W = Window & { __nsInstall?: BIPEvent | null };

const BANNER_KEY = "ns_install_banner_dismissed";

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** ลงทะเบียน service worker + เก็บ beforeinstallprompt ไว้ใช้ภายหลัง */
export function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator && location.protocol === "https:") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      (window as W).__nsInstall = e as BIPEvent;
      window.dispatchEvent(new Event("ns:install-ready"));
    };
    const onInstalled = () => {
      (window as W).__nsInstall = null;
      window.dispatchEvent(new Event("ns:install-ready"));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

function useInstall() {
  const [state, setState] = useState<{ standalone: boolean; canPrompt: boolean; ios: boolean }>({
    standalone: false,
    canPrompt: false,
    ios: false,
  });
  useEffect(() => {
    const read = () =>
      setState({
        standalone: isStandalone(),
        canPrompt: Boolean((window as W).__nsInstall),
        ios: /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
      });
    read();
    window.addEventListener("ns:install-ready", read);
    return () => window.removeEventListener("ns:install-ready", read);
  }, []);
  async function prompt(): Promise<boolean> {
    const ev = (window as W).__nsInstall;
    if (!ev) return false;
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    (window as W).__nsInstall = null;
    window.dispatchEvent(new Event("ns:install-ready"));
    return outcome === "accepted";
  }
  return { ...state, prompt };
}

/** ปุ่มในแผ่น "เพิ่มเติม"/sidebar: กดแล้วติดตั้งทันที (Android/desktop) หรือพาไปหน้าวิธีติดตั้ง (iOS) */
export function InstallMenuButton({ t, onNavigate }: { t: Dict; onNavigate?: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  const { standalone, canPrompt, prompt } = useInstall();
  if (standalone) return null;
  if (canPrompt) {
    return (
      <button type="button" onClick={() => void prompt()} className="btn gold-bg btn-gold w-full" data-testid="install-menu-button">
        <Download aria-hidden className="size-5" />
        {t.installButton}
      </button>
    );
  }
  return (
    <Link href="/install" onClick={onNavigate} className="btn gold-bg btn-gold w-full" data-testid="install-menu-button">
      <Download aria-hidden className="size-5" />
      {t.installButton}
    </Link>
  );
}

/** ปุ่มใหญ่ในหน้า /install */
export function InstallAction({ t }: { t: Dict }) {
  const { standalone, canPrompt, prompt } = useInstall();
  const [done, setDone] = useState(false);
  if (standalone) return <p className="rounded-2xl bg-primary-soft px-4 py-3 text-primary">{t.installInApp}</p>;
  if (done) return <p className="rounded-2xl bg-primary-soft px-4 py-3 text-primary">{t.installDone}</p>;
  return (
    <button
      type="button"
      disabled={!canPrompt}
      onClick={async () => setDone(await prompt())}
      className="btn gold-bg btn-gold px-8 text-base disabled:opacity-50"
      data-testid="install-action"
    >
      <Download aria-hidden className="size-5" />
      {t.installButton}
    </button>
  );
}

const subscribeNoop = () => () => undefined;
function readBannerDismissed(): boolean {
  try {
    return localStorage.getItem(BANNER_KEY) === "1";
  } catch {
    return false;
  }
}

/** แบนเนอร์ชวนติดตั้งครั้งแรก (ปิดได้ จำไว้) */
export function InstallBanner({ t, enabled }: { t: Dict; enabled: boolean }) {
  const { standalone, canPrompt, ios, prompt } = useInstall();
  const stored = useSyncExternalStore(subscribeNoop, readBannerDismissed, () => true);
  const [dismissed, setDismissed] = useState(false);
  const hidden = stored || dismissed;
  if (!enabled || hidden || standalone || (!canPrompt && !ios)) return null;
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(BANNER_KEY, "1");
    } catch {}
  };
  return (
    <div className="fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-navy p-3 pl-4 text-on-navy shadow-2xl md:bottom-6 md:right-6 md:left-auto">
      <Download aria-hidden className="size-5 shrink-0 text-gold" />
      <p className="flex-1 text-sm">{t.installBannerText}</p>
      {canPrompt ? (
        <button type="button" onClick={() => void prompt().then(dismiss)} className="btn gold-bg btn-gold min-h-10 px-4 text-sm">
          {t.installButton}
        </button>
      ) : (
        <Link href="/install" onClick={dismiss} className="btn gold-bg btn-gold min-h-10 px-4 text-sm">
          {t.installButton}
        </Link>
      )}
      <button type="button" data-nobusy="true" onClick={dismiss} aria-label={t.installBannerLater} className="grid size-10 place-items-center rounded-full hover:bg-white/10">
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
