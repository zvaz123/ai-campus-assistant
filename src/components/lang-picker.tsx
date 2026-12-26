"use client";

import { Languages } from "lucide-react";
import { LOCALE_NAMES, LOCALE_SHORT, LOCALES, type Locale } from "@/lib/i18n/locales";

/** Переключатель языка контента (вопросов, голоса) — независимо от языка интерфейса. */
export function LangPicker({ value, onChange, label, compact = false }: { value: Locale; onChange: (l: Locale) => void; label?: string; compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      {label ? (
        <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          <Languages className="h-3.5 w-3.5" /> {label}
        </span>
      ) : null}
      <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
        {LOCALES.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={value === l}
            title={LOCALE_NAMES[l]}
            onClick={() => onChange(l)}
            className={`${compact ? "h-7 px-2 text-xs" : "h-9 px-3 text-sm"} rounded-lg font-semibold transition ${
              value === l ? "bg-indigo-600 text-white shadow" : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
            }`}
          >
            {LOCALE_SHORT[l]}
          </button>
        ))}
      </div>
    </div>
  );
}
