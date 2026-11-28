import {
  Bell, Building2, Calculator, CalendarDays, Compass, Download, Heart, House, LogIn, MessageCircle,
  Palette, Plus, Scale, Search, ShieldCheck, ToggleRight, User, Users, Video, type LucideIcon,
} from "lucide-react";
import type { NavIcon as NavIconName } from "@/config/nav";

const ICONS: Record<NavIconName, LucideIcon> = {
  home: House, search: Search, compass: Compass, heart: Heart, message: MessageCircle, calendar: CalendarDays,
  bell: Bell, plus: Plus, building: Building2, scale: Scale, calculator: Calculator, video: Video, user: User,
  users: Users, download: Download, shield: ShieldCheck, palette: Palette, toggle: ToggleRight, login: LogIn,
};

export function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  const I = ICONS[name];
  return <I aria-hidden className={className ?? "size-5"} strokeWidth={1.75} />;
}
