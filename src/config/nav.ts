// เมนูชุดเดียวของทั้งระบบ → sidebar (desktop) · แถบล่าง + แผ่น "เพิ่มเติม" (มือถือ)
// ดู docs/NAVIGATION-KNOWLEDGE.md
import type { DictKey } from "@/lib/i18n/dict";
import type { FeatureFlag } from "@/lib/flags/flags";
import type { Role } from "@/lib/auth/roles";

export type NavIcon =
  | "home" | "search" | "compass" | "heart" | "message" | "calendar" | "bell" | "plus" | "building"
  | "users" | "scale" | "calculator" | "video" | "user" | "download" | "shield" | "palette" | "toggle" | "login";

export type NavSection = "explore" | "mine" | "app" | "admin";

export type NavItem = {
  key: string;
  href: string;
  label: DictKey;
  icon: NavIcon;
  section: NavSection;
  /** ลำดับในแถบล่างมือถือ (มีค่า = เมนูหลัก) */
  primary?: number;
  adminOnly?: boolean;
  signedInOnly?: boolean;
  flag?: FeatureFlag;
  /** แสดงเฉพาะเมื่อ "บทบาทที่เลือกอยู่" เป็นหนึ่งในนี้ (ไม่ระบุ = ทุกบทบาท) — ซ่อนเมนูไม่ใช่การปิดฟีเจอร์: หน้า/action ตรวจสิทธิ์ที่ server เอง */
  roles?: readonly Role[];
};

const BUYERS: readonly Role[] = ["customer", "investor"];
const LISTERS: readonly Role[] = ["owner", "agent"];
const RENTERS: readonly Role[] = ["customer", "investor", "owner", "agent"];

export const NAV: readonly NavItem[] = [
  { key: "home", href: "/", label: "navHome", icon: "home", section: "explore", primary: 1 },
  { key: "search", href: "/search", label: "navSearch", icon: "search", section: "explore", primary: 2 },
  { key: "match", href: "/match", label: "navMatch", icon: "compass", section: "explore", primary: 3, flag: "feng_shui" },
  { key: "saved", href: "/saved", label: "navSaved", icon: "heart", section: "mine", primary: 4 },
  { key: "assistant", href: "/assistant", label: "navAssistant", icon: "message", section: "explore", flag: "ai_chat" },
  { key: "auspicious", href: "/auspicious", label: "navAuspicious", icon: "calendar", section: "explore", flag: "feng_shui" },
  { key: "compare", href: "/compare", label: "navCompare", icon: "scale", section: "explore" },
  { key: "calculators", href: "/calculators", label: "navCalculators", icon: "calculator", section: "explore" },
  { key: "live", href: "/live", label: "navLive", icon: "video", section: "explore", flag: "avatar_live" },
  { key: "viewings", href: "/viewings", label: "navViewings", icon: "calendar", section: "mine", roles: RENTERS },
  { key: "messages", href: "/messages", label: "navMessages", icon: "message", section: "mine" },
  { key: "notifications", href: "/notifications", label: "navNotifications", icon: "bell", section: "mine" },
  { key: "offers", href: "/offers", label: "navOffers", icon: "scale", section: "mine", roles: BUYERS },
  { key: "owner", href: "/owner", label: "navMyListings", icon: "building", section: "mine", roles: LISTERS },
  { key: "owner-new", href: "/owner/new", label: "navListProperty", icon: "plus", section: "mine", roles: LISTERS },
  { key: "owner-leads", href: "/owner/leads", label: "navOwnerLeads", icon: "users", section: "mine", roles: LISTERS },
  { key: "owner-reverse", href: "/owner/reverse", label: "navOwnerReverse", icon: "users", section: "mine", roles: LISTERS },
  { key: "owner-live", href: "/owner/live", label: "navOwnerLive", icon: "video", section: "mine", flag: "avatar_live", roles: LISTERS },
  { key: "owner-stats", href: "/owner/stats", label: "navOwnerStats", icon: "building", section: "mine", roles: LISTERS },
  { key: "payments", href: "/payments", label: "navPayments", icon: "calculator", section: "mine", signedInOnly: true },
  { key: "contracts", href: "/contracts", label: "navContracts", icon: "scale", section: "mine", signedInOnly: true, roles: RENTERS },
  { key: "owner-income", href: "/owner/income", label: "navOwnerIncome", icon: "building", section: "mine", signedInOnly: true, roles: LISTERS },
  { key: "deals", href: "/deals", label: "navDeals", icon: "scale", section: "mine", signedInOnly: true, flag: "deals" },
  { key: "developers", href: "/developers", label: "navDevelopers", icon: "calculator", section: "app" },
  { key: "plans", href: "/plans", label: "navPlans", icon: "shield", section: "explore" },
  { key: "services", href: "/services", label: "navServices", icon: "building", section: "explore", flag: "services" },
  { key: "my-services", href: "/my-services", label: "navMyServices", icon: "calendar", section: "mine", signedInOnly: true, flag: "services" },
  { key: "provider-jobs", href: "/provider", label: "navProviderJobs", icon: "user", section: "mine", signedInOnly: true, flag: "services", roles: ["provider"] },
  { key: "experts", href: "/experts", label: "navExperts", icon: "users", section: "explore", flag: "feng_shui" },
  { key: "expert-me", href: "/expert", label: "navExpertMe", icon: "user", section: "mine", signedInOnly: true, flag: "feng_shui", roles: ["expert"] },
  { key: "account-line", href: "/account/line", label: "navAccountLine", icon: "message", section: "app", signedInOnly: true },
  { key: "verify", href: "/verify", label: "nav_verify", icon: "shield", section: "app" },
  { key: "account", href: "/account", label: "navAccount", icon: "user", section: "app" },
  { key: "install", href: "/install", label: "navInstall", icon: "download", section: "app" },
  { key: "admin", href: "/admin", label: "navAdminHome", icon: "shield", section: "admin", adminOnly: true },
  { key: "admin-branding", href: "/admin/branding", label: "navAdminBranding", icon: "palette", section: "admin", adminOnly: true },
  { key: "admin-listings", href: "/admin/listings", label: "navAdminListings", icon: "building", section: "admin", adminOnly: true },
  { key: "admin-legal", href: "/admin/legal", label: "navAdminLegal", icon: "scale", section: "admin", adminOnly: true },
  { key: "admin-trust", href: "/admin/trust", label: "navAdminTrust", icon: "shield", section: "admin", adminOnly: true },
  { key: "admin-rates", href: "/admin/rates", label: "navAdminRates", icon: "calculator", section: "admin", adminOnly: true },
  { key: "admin-places", href: "/admin/places", label: "navAdminPlaces", icon: "building", section: "admin", adminOnly: true },
  { key: "admin-line", href: "/admin/line", label: "navAdminLine", icon: "message", section: "admin", adminOnly: true },
  { key: "admin-rules", href: "/admin/rules", label: "navAdminRules", icon: "toggle", section: "admin", adminOnly: true },
  { key: "admin-ai", href: "/admin/ai", label: "navAdminAi", icon: "toggle", section: "admin", adminOnly: true },
  { key: "admin-prompts", href: "/admin/prompts", label: "navAdminPrompts", icon: "toggle", section: "admin", adminOnly: true },
  { key: "admin-avatar", href: "/admin/avatar", label: "navAdminAvatar", icon: "video", section: "admin", adminOnly: true },
  { key: "admin-feng-shui", href: "/admin/feng-shui", label: "navAdminFengShui", icon: "compass", section: "admin", adminOnly: true },
  { key: "admin-admins", href: "/admin/admins", label: "navAdminAdmins", icon: "users", section: "admin", adminOnly: true },
  { key: "admin-users", href: "/admin/users", label: "navAdminUsers", icon: "users", section: "admin", adminOnly: true },
  { key: "admin-audit", href: "/admin/audit", label: "navAdminAudit", icon: "shield", section: "admin", adminOnly: true },
  { key: "admin-analytics", href: "/admin/analytics", label: "navAdminAnalytics", icon: "building", section: "admin", adminOnly: true },
  { key: "admin-payments", href: "/admin/payments", label: "navAdminPayments", icon: "calculator", section: "admin", adminOnly: true },
  { key: "admin-pricing", href: "/admin/pricing", label: "navAdminPricing", icon: "calculator", section: "admin", adminOnly: true },
  { key: "admin-services", href: "/admin/services", label: "navAdminServices", icon: "shield", section: "admin", adminOnly: true },
  { key: "admin-deals", href: "/admin/deals", label: "navAdminDeals", icon: "calculator", section: "admin", adminOnly: true },
  { key: "admin-experts", href: "/admin/experts", label: "navAdminExperts", icon: "users", section: "admin", adminOnly: true },
  { key: "admin-partners", href: "/admin/partners", label: "navAdminPartners", icon: "users", section: "admin", adminOnly: true },
  { key: "admin-status", href: "/admin/status", label: "navAdminStatus", icon: "shield", section: "admin", adminOnly: true },
  { key: "admin-incidents", href: "/admin/incidents", label: "navAdminIncidents", icon: "shield", section: "admin", adminOnly: true },
  { key: "admin-flags", href: "/admin/flags", label: "navAdminFlags", icon: "toggle", section: "admin", adminOnly: true },
];

export const SECTION_LABEL: Record<NavSection, DictKey> = {
  explore: "navSectionExplore",
  mine: "navSectionMine",
  app: "navSectionApp",
  admin: "navSectionAdmin",
};

export const PRIMARY_MAX = 4;

/** role: บทบาทที่เลือกอยู่ของผู้ใช้ที่ล็อกอิน · null = ผู้เยี่ยมชม (ไม่เห็นเมนูเฉพาะบทบาท) · undefined = ไม่กรองตามบทบาท */
export function visibleNav(opts: { isAdmin: boolean; role?: Role | null }): NavItem[] {
  return NAV.filter((i) => (!i.adminOnly || opts.isAdmin) && (opts.role === undefined || !i.roles || (opts.role !== null && i.roles.includes(opts.role))));
}

/** เมนูไหน "เปิดอยู่": ตรงทั้งหมด หรือเป็น path ลูก — เลือกตัวที่ยาวที่สุด */
export function activeKey(pathname: string, items: readonly NavItem[]): string | null {
  let best: NavItem | null = null;
  for (const i of items) {
    const hit = i.href === "/" ? pathname === "/" : pathname === i.href || pathname.startsWith(i.href + "/");
    if (hit && (!best || i.href.length > best.href.length)) best = i;
  }
  return best?.key ?? null;
}

export function primaryItems(items: readonly NavItem[]): NavItem[] {
  return items
    .filter((i) => i.primary !== undefined)
    .sort((a, b) => (a.primary ?? 0) - (b.primary ?? 0))
    .slice(0, PRIMARY_MAX);
}

/** หน้าแม่สำหรับลิงก์ "กลับไป …" (BACK-BUTTON-KNOWLEDGE) */
export const PARENTS: { pattern: RegExp; href: string; label: DictKey }[] = [
  { pattern: /^\/p\/.+/, href: "/search", label: "navSearch" },
  { pattern: /^\/admin\/.+/, href: "/admin", label: "navAdminHome" },
  { pattern: /^\/provider\/.+/, href: "/provider", label: "navProviderJobs" },
  { pattern: /^\/my-services\/.+/, href: "/my-services", label: "navMyServices" },
  { pattern: /^\/services\/.+/, href: "/services", label: "navServices" },
  { pattern: /^\/deals\/.+/, href: "/deals", label: "navDeals" },
  { pattern: /^\/owner\/.+/, href: "/owner", label: "navMyListings" },
  { pattern: /^\/account\/.+/, href: "/account", label: "navAccount" },
  { pattern: /^\/.+/, href: "/", label: "navHome" },
];

export function parentOf(pathname: string) {
  return PARENTS.find((p) => p.pattern.test(pathname)) ?? null;
}
