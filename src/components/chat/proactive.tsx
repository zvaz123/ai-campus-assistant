"use client";

import { AlarmClock, ArrowRight, CalendarClock, CircleCheck, ClipboardCheck, GraduationCap, LoaderCircle, Sun, UsersRound, Wallet } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/brand";
import { useI18n } from "@/lib/i18n/provider";
import type { Insight } from "@/lib/insights";

const KIND_ICON: Record<Insight["kind"], React.ElementType> = {
  absences: ClipboardCheck,
  grades: GraduationCap,
  deadline: AlarmClock,
  exam: CalendarClock,
  finance: Wallet,
  students: UsersRound,
};

/** Цвет только у того, что требует внимания. */
const LEVEL_TONE: Record<Insight["level"], string> = {
  critical: "text-red-600 dark:text-red-400",
  warning: "text-amber-700 dark:text-amber-300",
  info: "text-slate-600 dark:text-slate-400",
};

/** «Бот пишет первым»: найденные риски с кнопками действий. */
export function ProactiveMessage({ onAsk, busy }: { onAsk: (q: string) => void; busy: boolean }) {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<Insight[] | null>(null);

  useEffect(() => {
    let alive = true;
    setItems(null);
    fetch(`/api/insights?locale=${locale}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { items: Insight[] }) => alive && setItems(d.items))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [locale]);

  if (!items) {
    return (
      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
        <BrandMark size={30} />
        <span className="text-shimmer animate-shimmer font-medium">{t.proactive.checking}</span>
      </div>
    );
  }

  const urgent = items.some((i) => i.level !== "info");

  return (
    <section className={`rounded-2xl border p-4 sm:p-5 ${urgent ? "border-amber-300 bg-amber-50 dark:border-amber-400/40 dark:bg-amber-400/[0.07]" : "border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/[0.03]"}`}>
        {items.length ? (
          <>
            <h2 className="font-display text-2xl font-bold tracking-tight">{urgent ? t.proactive.title : t.proactive.titleInfo}</h2>
            <ul className="mt-1 divide-y divide-slate-900/10 dark:divide-white/10">
              {items.map((it) => {
                const Icon = KIND_ICON[it.kind];
                return (
                  <li key={it.id} className="flex gap-3 py-3 last:pb-0">
                    <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${LEVEL_TONE[it.level]}`} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">{it.text}</p>
                      {it.action ? (
                        it.action.href ? (
                          <Link href={it.action.href} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300">
                            {it.action.label} <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : it.action.query ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onAsk(it.action!.query!)}
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-50 dark:text-indigo-300"
                          >
                            {it.action.label} <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        ) : null
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <CircleCheck className="h-5 w-5 text-emerald-500" /> {t.proactive.allGood}
          </p>
        )}
    </section>
  );
}

/** Кнопка «Доброе утро»: сводка дня голосом. */
export function MorningButton({ onBriefing, disabled }: { onBriefing: (text: string) => void; disabled: boolean }) {
  const { t, locale } = useI18n();
  const [loading, setLoading] = useState(false);
  const hour = new Date().getHours();
  const label = hour < 12 ? t.proactive.morning : t.proactive.briefing;

  async function run() {
    setLoading(true);
    try {
      const res = await fetch(`/api/insights?locale=${locale}&briefing=1`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { text: string };
      onBriefing(d.text);
    } catch {
      /* сеть — просто ничего не делаем */
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={run}
      disabled={disabled || loading}
      className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-3.5 text-sm font-medium transition hover:bg-slate-100 disabled:opacity-60 dark:border-white/15 dark:hover:bg-white/5"
    >
      {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sun className="h-4 w-4 transition" />}
      {loading ? t.proactive.briefingLoading : label}
    </button>
  );
}
