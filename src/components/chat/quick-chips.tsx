"use client";

import { useI18n } from "@/lib/i18n/provider";
import type { Role } from "@/lib/university/types";

export function QuickChips({ role, onPick, disabled, wrap = false }: { role: Role; onPick: (q: string) => void; disabled?: boolean; wrap?: boolean }) {
  const { t } = useI18n();
  const chips = t.chips[role];
  return (
    <div
      role="list"
      aria-label={t.chat.quick}
      className={wrap ? "flex flex-wrap gap-2" : "no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0 sm:pr-8 sm:[mask-image:linear-gradient(to_right,black_calc(100%-48px),transparent)]"}
    >
      {chips.map((c) => (
        <button
          key={c}
          role="listitem"
          type="button"
          disabled={disabled}
          onClick={() => onPick(c)}
          className="inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border border-slate-200 bg-white px-3.5 text-[13.5px] text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50 dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-indigo-400/40 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-200"
        >
          {c}
        </button>
      ))}
    </div>
  );
}
