"use client";

import { useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Monitor, Moon, Sun } from "lucide-react";
import { UI_LANGS, type Dict, type UiLang } from "@/lib/i18n/dict";
import { setLangAction } from "@/app/actions/prefs";

type Theme = "light" | "dark" | "system";
const THEME_COOKIE = "ns_theme";

function readTheme(): Theme {
  const m = document.cookie.match(/(?:^|; )ns_theme=(light|dark|system)/);
  return (m?.[1] as Theme) ?? "system";
}

const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function writeTheme(next: Theme) {
  document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  applyTheme(next);
  listeners.forEach((fn) => fn());
}

export function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function Preferences({ t, lang, compact }: { t: Dict; lang: UiLang; compact?: boolean }) {
  const router = useRouter();
  const theme = useSyncExternalStore(subscribe, readTheme, () => "system" as Theme);
  const [pending, start] = useTransition();
  const chooseTheme = writeTheme;

  function chooseLang(next: UiLang) {
    if (next === lang) return;
    start(async () => {
      await setLangAction(next);
      router.refresh();
    });
  }

  const seg = `flex ${compact ? "min-h-9" : "min-h-10"} flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors`;
  return (
    <div className={compact ? "space-y-1.5" : "space-y-3 px-1"}>
      <div role="group" aria-label={t.langLabel} className="flex gap-1 rounded-xl bg-surface-2 p-1">
        {UI_LANGS.map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={lang === l}
            disabled={pending}
            onClick={() => chooseLang(l)}
            className={`${seg} ${lang === l ? "bg-primary text-on-primary" : "text-ink hover:bg-primary-soft"}`}
          >
            {l === "th" ? "ไทย" : l === "zh" ? "中文" : "English"}
          </button>
        ))}
      </div>
      <div role="group" aria-label={t.themeLabel} className="flex gap-1 rounded-xl bg-surface-2 p-1">
        {([
          ["light", Sun, t.themeLight],
          ["dark", Moon, t.themeDark],
          ["system", Monitor, t.themeSystem],
        ] as const).map(([v, Icon, label]) => (
          <button
            key={v}
            type="button"
            data-nobusy="true"
            aria-pressed={theme === v}
            onClick={() => chooseTheme(v)}
            className={`${seg} ${theme === v ? "bg-primary text-on-primary" : "text-ink hover:bg-primary-soft"}`}
          >
            <Icon aria-hidden className="size-4" />
            <span className={compact ? "sr-only" : ""}>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
