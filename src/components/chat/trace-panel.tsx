"use client";

import type { TraceStep } from "@/lib/ai/types";
import { useI18n } from "@/lib/i18n/provider";

const DOT: Record<TraceStep["status"], string> = {
  ok: "bg-emerald-500",
  skipped: "bg-slate-300 dark:bg-slate-600",
  fallback: "bg-amber-500",
  error: "bg-red-500",
};

const STATUS_TEXT: Record<TraceStep["status"], string> = {
  ok: "text-emerald-700 dark:text-emerald-400",
  skipped: "text-slate-600 dark:text-slate-400",
  fallback: "text-amber-700 dark:text-amber-400",
  error: "text-red-700 dark:text-red-400",
};

/** Прозрачность ответа: какие этапы конвейера отработали и сколько заняли. */
export function TracePanel({ trace, totalMs }: { trace: TraceStep[]; totalMs: number }) {
  const { t, fmt } = useI18n();
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-slate-900/40">
      <ol className="relative space-y-3">
        {trace.map((step, i) => (
          <li key={`${step.key}-${i}`} className="relative flex gap-3">
            {i < trace.length - 1 ? (
              <span aria-hidden className="absolute left-[4px] top-4 h-[calc(100%+4px)] w-px bg-slate-200 dark:bg-white/10" />
            ) : null}
            <span aria-hidden className={`relative mt-1.5 h-[9px] w-[9px] shrink-0 rounded-full ring-4 ring-slate-50 dark:ring-slate-900 ${DOT[step.status]}`} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200">{t.trace[step.key]}</span>
                <span className="flex items-center gap-2 text-xs">
                  <span className={STATUS_TEXT[step.status]}>{t.trace.status[step.status]}</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">{fmt(t.chat.ms, { ms: step.ms })}</span>
                </span>
              </div>
              {step.detail ? (
                <p className="mt-0.5 break-words font-mono text-xs leading-relaxed text-slate-600 dark:text-slate-400">{step.detail}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-3 border-t border-slate-200 pt-2 text-right font-mono text-xs tabular-nums text-slate-600 dark:border-white/10 dark:text-slate-400">
        Σ {fmt(t.chat.ms, { ms: totalMs })}
      </p>
    </div>
  );
}
