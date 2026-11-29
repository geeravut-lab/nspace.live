"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Bell, ChevronDown, ChevronUp, LogOut, Menu, X } from "lucide-react";
import { activeKey, primaryItems, SECTION_LABEL, type NavItem, type NavSection } from "@/config/nav";
import type { Dict, UiLang } from "@/lib/i18n/dict";
import { NavIcon } from "./NavIcon";
import { Preferences } from "./Preferences";
import { InstallMenuButton } from "./InstallPrompt";
import { RoleSwitcher, type RoleOpt } from "./RoleSwitcher";

export type ShellProps = {
  items: NavItem[];
  disabled: string[];
  t: Dict;
  lang: "th" | "en";
  ui: UiLang;
  logoUrl: string;
  markUrl: string;
  brandName: string;
  tagline: string;
  signedIn: boolean;
  userLabel: string | null;
  unread?: number;
  /** บทบาทที่ผู้ใช้มี + บทบาทที่เลือกอยู่ (ใช้ตัวสลับในเมนู) */
  roleOptions?: RoleOpt[];
  activeRole?: string | null;
  children: ReactNode;
};

const SECTIONS: NavSection[] = ["explore", "mine", "app", "admin"];

export function AppShell(p: ShellProps) {
  const pathname = usePathname() ?? "/";
  const active = activeKey(pathname, p.items);
  const primary = primaryItems(p.items);
  const inPrimary = primary.some((i) => i.key === active);
  const [sheetOpen, setSheetOpen] = useState(false);
  // widget ฝังเว็บพาร์ตเนอร์: ไม่มีเมนู/แถบล่างของ NSpace
  if (pathname.startsWith("/embed/")) return <main id="main" className="min-h-dvh">{p.children}</main>;

  return (
    <div className="min-h-dvh md:flex">
      {/* ───────── Desktop sidebar ───────── */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col border-r border-line bg-surface md:flex" aria-label="sidebar">
        <Link href="/" className="navy-hero flex flex-col items-center gap-1 px-5 py-5 [@media(max-height:900px)]:py-3" aria-label={p.brandName}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.logoUrl} alt={p.brandName} className="h-24 w-auto object-contain [@media(max-height:900px)]:h-14" />
        </Link>
        {p.signedIn && (p.roleOptions?.length ?? 0) > 1 && (
          <div className="border-b border-line px-2 py-3"><RoleSwitcher t={p.t} roles={p.roleOptions ?? []} active={p.activeRole ?? null} testId="role-switcher" /></div>
        )}
        <SidebarScroll t={p.t}>
          <NavList {...p} active={active} />
        </SidebarScroll>
        <div className="space-y-1.5 border-t border-line p-2.5">
          <Preferences t={p.t} lang={p.ui} compact />
          <div className="flex items-center gap-1.5">
            {p.signedIn && <BellLink t={p.t} unread={p.unread ?? 0} testId="sidebar-bell" className="size-10 shrink-0 bg-surface-2 text-navy" />}
            <div className="min-w-0 flex-1"><AuthLink t={p.t} signedIn={p.signedIn} /></div>
          </div>
        </div>
      </aside>

      {/* ───────── Mobile header ───────── */}
      <header className="navy-hero sticky top-0 z-30 flex h-14 items-center justify-between px-4 md:hidden">
        <Link href="/" className="flex items-center gap-2" aria-label={p.brandName}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.markUrl} alt="" className="h-8 w-auto" />
          <span className="font-display text-xl font-semibold tracking-wide text-gold-light">{p.brandName}</span>
        </Link>
        {p.signedIn ? (
          <div className="flex items-center gap-2">
            <BellLink t={p.t} unread={p.unread ?? 0} testId="header-bell" className="size-10 bg-white/10 text-gold-light" />
            <Link href="/account" aria-label={p.t.navAccount} data-testid="header-account" className="grid size-10 place-items-center rounded-full bg-gold-light text-sm font-bold text-navy">
              {(p.userLabel ?? "U").slice(0, 1).toUpperCase()}
            </Link>
          </div>
        ) : (
          <Link href="/login" data-testid="header-login" className="inline-flex min-h-10 items-center rounded-full border border-gold/60 px-4 text-sm font-semibold text-gold-light">
            {p.t.navLogin}
          </Link>
        )}
      </header>

      <main className="min-w-0 flex-1 pb-[calc(76px+env(safe-area-inset-bottom))] md:pb-0">{p.children}</main>

      {/* ───────── Mobile bottom bar ───────── */}
      <nav
        aria-label="bottom-bar"
        data-testid="bottom-bar"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="grid grid-cols-5 gap-1 px-2 py-1.5">
          {primary.map((i) => {
            const on = i.key === active && !sheetOpen;
            const off = p.disabled.includes(i.key);
            return (
              <li key={i.key}>
                <Link
                  href={off ? "#" : i.href}
                  aria-current={on ? "page" : undefined}
                  aria-disabled={off || undefined}
                  data-active={on ? "true" : undefined}
                  className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium leading-tight transition-colors ${
                    on ? "bg-primary text-on-primary shadow-sm" : off ? "pointer-events-none text-muted/50" : "text-muted hover:text-ink"
                  }`}
                >
                  <NavIcon name={i.icon} className="size-5" />
                  <span>{p.t[i.label]}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              data-nobusy="true"
              data-testid="more-button"
              aria-expanded={sheetOpen}
              data-active={(!inPrimary && active) || sheetOpen ? "true" : undefined}
              onClick={() => setSheetOpen(true)}
              className={`flex min-h-[52px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium leading-tight transition-colors ${
                (!inPrimary && active) || sheetOpen ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              <span className="relative">
                <Menu aria-hidden className="size-5" strokeWidth={1.75} />
                {(p.unread ?? 0) > 0 && <span aria-hidden className="absolute -right-1.5 -top-1 size-2.5 rounded-full bg-gold ring-2 ring-surface" data-testid="more-dot" />}
              </span>
              <span>{p.t.navMore}</span>
            </button>
          </li>
        </ul>
      </nav>

      {sheetOpen && <MoreSheet {...p} active={active} onClose={() => setSheetOpen(false)} />}
    </div>
  );
}

function NavList(p: ShellProps & { active: string | null; onNavigate?: () => void; activeRef?: (el: HTMLElement | null) => void }) {
  return (
    <div className="space-y-5">
      {SECTIONS.map((s) => {
        const list = p.items.filter((i) => i.section === s);
        if (!list.length) return null;
        return (
          <div key={s}>
            <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-gold-ink">{p.t[SECTION_LABEL[s]]}</p>
            <ul className="space-y-0.5">
              {list.map((i) => {
                const on = i.key === p.active;
                const off = p.disabled.includes(i.key);
                return (
                  <li key={i.key}>
                    <Link
                      ref={on ? p.activeRef : undefined}
                      href={off ? "#" : i.href}
                      onClick={p.onNavigate}
                      aria-current={on ? "page" : undefined}
                      aria-disabled={off || undefined}
                      data-active={on ? "true" : undefined}
                      data-key={i.key}
                      className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors ${
                        on
                          ? "bg-primary font-semibold text-on-primary"
                          : off
                            ? "pointer-events-none text-muted/50"
                            : "text-ink hover:bg-primary-soft"
                      }`}
                    >
                      <NavIcon name={i.icon} />
                      <span className="truncate">{p.t[i.label]}</span>
                      {i.key === "notifications" && (p.unread ?? 0) > 0 && <CountBadge n={p.unread ?? 0} testId="nav-unread" className={on ? "ml-auto bg-gold-light text-navy" : "ml-auto bg-primary text-on-primary"} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/**
 * รายการเมนูใน sidebar เดสก์ท็อป: เลื่อนในตัว · เปิดหน้าแล้วเลื่อนให้เมนูที่เปิดอยู่เห็น
 * · ปุ่ม ▲/▼ บอกว่ายังมีเมนูด้านบน/ล่างที่มองไม่เห็น (แตะเพื่อเลื่อน) — เหมือนแผ่น "เพิ่มเติม" บนมือถือ (กฎข้อ 8)
 */
function SidebarScroll({ t, children }: { t: Dict; children: ReactNode }) {
  const scroller = useRef<HTMLElement>(null);
  const [edges, setEdges] = useState({ up: false, down: false });
  const pathname = usePathname();

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setEdges({ up: el.scrollTop > 4, down: el.scrollTop + el.clientHeight < el.scrollHeight - 4 });
  }, []);

  useLayoutEffect(() => {
    const el = scroller.current;
    const a = el?.querySelector<HTMLElement>('[data-active="true"]');
    if (el && a) {
      const target = a.offsetTop - el.clientHeight / 2 + a.offsetHeight / 2;
      el.scrollTop = Math.max(0, Math.min(target, el.scrollHeight - el.clientHeight));
    }
    measure();
  }, [measure, pathname]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [measure]);

  const nudge = (dir: 1 | -1) => scroller.current?.scrollBy({ top: dir * scroller.current.clientHeight * 0.6, behavior: "smooth" });
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {edges.up && (
        <button type="button" data-nobusy="true" data-testid="sidebar-up" onClick={() => nudge(-1)} className="absolute inset-x-0 top-0 z-10 flex h-9 items-start justify-center bg-gradient-to-b from-surface via-surface/90 to-transparent text-xs font-medium text-primary">
          <span className="flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1"><ChevronUp aria-hidden className="size-4" />{t.navMoreUp}</span>
        </button>
      )}
      <nav ref={scroller} onScroll={measure} className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3" data-testid="sidebar-nav">
        {children}
      </nav>
      {edges.down && (
        <button type="button" data-nobusy="true" data-testid="sidebar-down" onClick={() => nudge(1)} className="absolute inset-x-0 bottom-0 z-10 flex h-10 items-end justify-center bg-gradient-to-t from-surface via-surface/90 to-transparent pb-1 text-xs font-medium text-primary">
          <span className="flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1"><ChevronDown aria-hidden className="size-4" />{t.navMoreDown}</span>
        </button>
      )}
    </div>
  );
}

function AuthLink({ t, signedIn, onNavigate }: { t: Dict; signedIn: boolean; onNavigate?: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  if (signedIn) {
    return (
      <form action="/auth/signout" method="post">
        <button className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[15px] text-ink hover:bg-primary-soft">
          <LogOut aria-hidden className="size-5" strokeWidth={1.75} />
          {t.navLogout}
        </button>
      </form>
    );
  }
  return (
    <Link href="/login" onClick={onNavigate} className="btn btn-primary w-full">
      <NavIcon name="login" />
      {t.navLogin}
    </Link>
  );
}

/**
 * แผ่น "เพิ่มเติม": สูงไม่เกิน 85dvh เลื่อนในตัว · เปิดแล้วเลื่อนให้เมนูที่เปิดอยู่มาอยู่กลางแผ่น
 * · ลูกศร ▲/▼ บอกว่ายังมีเมนูด้านบน/ล่าง (แตะเพื่อเลื่อน; data-nobusy กันตัวบอกกำลังทำงานบังการแตะ)
 * · จอง history 1 รายการ → ปุ่ม Back ของเครื่องปิดแผ่น
 */
function MoreSheet(p: ShellProps & { active: string | null; onClose: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const activeEl = useRef<HTMLElement | null>(null);
  const [edges, setEdges] = useState({ up: false, down: false });
  const closedByPop = useRef(false);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setEdges({ up: el.scrollTop > 4, down: el.scrollTop + el.clientHeight < el.scrollHeight - 4 });
  }, []);

  useLayoutEffect(() => {
    const el = scroller.current;
    const a = activeEl.current;
    if (el && a) {
      const target = a.offsetTop - el.clientHeight / 2 + a.offsetHeight / 2;
      el.scrollTop = Math.max(0, Math.min(target, el.scrollHeight - el.clientHeight));
    }
    measure();
  }, [measure]);

  useEffect(() => {
    history.pushState({ nsSheet: true }, "");
    const onPop = () => {
      closedByPop.current = true;
      p.onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", measure);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", measure);
      document.body.style.overflow = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function close() {
    if (!closedByPop.current && history.state?.nsSheet) history.back();
    else p.onClose();
  }

  /** กดลิงก์ในแผ่น: ถอยรายการของแผ่นก่อน แล้วค่อยไปหน้าใหม่ */
  function onNavigate(e: React.MouseEvent<HTMLAnchorElement>) {
    const href = e.currentTarget.getAttribute("href");
    if (!href || href === "#") return;
    e.preventDefault();
    closedByPop.current = true;
    const go = () => {
      window.removeEventListener("popstate", go);
      p.onClose();
      window.dispatchEvent(new CustomEvent("ns:navigate", { detail: href }));
    };
    if (history.state?.nsSheet) {
      window.addEventListener("popstate", go);
      history.back();
    } else go();
  }

  const nudge = (dir: 1 | -1) => scroller.current?.scrollBy({ top: dir * scroller.current.clientHeight * 0.6, behavior: "smooth" });

  return (
    <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={p.t.navMoreTitle} data-testid="more-sheet">
      <button aria-label={p.t.close} data-nobusy="true" className="absolute inset-0 bg-navy-deep/55 backdrop-blur-[2px]" style={{ animation: "ns-fade-in .2s" }} onClick={close} />
      <div
        className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-3xl bg-surface pb-[env(safe-area-inset-bottom)] shadow-2xl"
        style={{ animation: "ns-sheet-in .25s ease-out" }}
      >
        <div className="flex items-center justify-between px-5 pt-3 pb-2">
          <span className="font-display text-xl font-semibold">{p.t.navMoreTitle}</span>
          <button onClick={close} data-nobusy="true" className="grid size-11 place-items-center rounded-full hover:bg-primary-soft" aria-label={p.t.close}>
            <X aria-hidden className="size-5" />
          </button>
        </div>
        {p.signedIn && (p.roleOptions?.length ?? 0) > 1 && (
          <div className="border-b border-line px-4 pb-3"><RoleSwitcher t={p.t} roles={p.roleOptions ?? []} active={p.activeRole ?? null} testId="role-switcher-m" /></div>
        )}
        <div className="relative flex min-h-0 flex-1 flex-col">
          {edges.up && (
            <button
              type="button"
              data-nobusy="true"
              data-testid="more-up"
              onClick={() => nudge(-1)}
              className="absolute inset-x-0 top-0 z-10 flex h-9 items-start justify-center bg-gradient-to-b from-surface via-surface/90 to-transparent text-xs font-medium text-primary"
            >
              <span className="flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1"><ChevronUp aria-hidden className="size-4" />{p.t.navMoreUp}</span>
            </button>
          )}
          <div ref={scroller} onScroll={measure} className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-1 pb-4" data-testid="more-scroll">
            <NavList {...p} onNavigate={onNavigate as unknown as () => void} activeRef={(el) => { activeEl.current = el; }} />
            <div className="mt-5 space-y-2 border-t border-line pt-4">
              <InstallMenuButton t={p.t} onNavigate={onNavigate} />
              <Preferences t={p.t} lang={p.ui} />
              <AuthLink t={p.t} signedIn={p.signedIn} onNavigate={onNavigate} />
            </div>
          </div>
          {edges.down && (
            <button
              type="button"
              data-nobusy="true"
              data-testid="more-down"
              onClick={() => nudge(1)}
              className="absolute inset-x-0 bottom-0 z-10 flex h-10 items-end justify-center bg-gradient-to-t from-surface via-surface/90 to-transparent pb-1 text-xs font-medium text-primary"
            >
              <span className="flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1"><ChevronDown aria-hidden className="size-4" />{p.t.navMoreDown}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const countText = (n: number) => (n > 99 ? "99+" : String(n));
function CountBadge({ n, className = "", testId }: { n: number; className?: string; testId?: string }) {
  return <span className={`grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold leading-5 ${className}`} data-testid={testId} data-count={n}>{countText(n)}</span>;
}
/** กระดิ่งแจ้งเตือน: กดไปหน้า "การแจ้งเตือน"; มีเลขจำนวนที่ยังไม่อ่านเมื่อมี */
function BellLink({ t, unread, testId, className = "" }: { t: Dict; unread: number; testId: string; className?: string }) {
  return (
    <Link href="/notifications" data-testid={testId} data-unread={unread} className={`relative grid place-items-center rounded-full ${className}`}>
      <Bell aria-hidden className="size-5" strokeWidth={1.9} />
      <span className="sr-only">{unread > 0 ? `${t.navNotifications} ${unread}` : t.navNotifications}</span>
      {unread > 0 && <span aria-hidden className="absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[10px] font-bold leading-[18px] text-navy-deep ring-2 ring-navy" data-testid={`${testId}-count`}>{countText(unread)}</span>}
    </Link>
  );
}
