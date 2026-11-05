"use client";

import { LOCALES, LOCALE_NAMES, LOCALE_SHORT } from "@/lib/i18n/locales";
import { useI18n } from "@/lib/i18n/provider";

export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <div
      role="radiogroup"
      aria-label={t.common.language}
      className={`inline-flex h-11 items-center rounded-lg border border-slate-200 p-1 dark:border-white/10 ${className}`}
    >
      {LOCALES.map((l) => {
        const active = l === locale;
        return (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={active}
            title={LOCALE_NAMES[l]}
            onClick={() => setLocale(l)}
            className={`h-9 min-w-11 flex-1 rounded-md px-2 text-xs font-semibold tracking-wide transition ${
              active
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
            }`}
          >
            {LOCALE_SHORT[l]}
          </button>
        );
      })}
    </div>
  );
}
