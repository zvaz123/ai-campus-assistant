"use client";

import { motion } from "framer-motion";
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

const LEVEL_TONE: Record<Insight["level"], { icon: string; ring: string }> = {
  critical: { icon: "bg-gradient-to-br from-red-500 to-rose-600 text-white", ring: "border-red-200 dark:border-red-500/30" },
  warning: { icon: "bg-gradient-to-br from-amber-400 to-orange-500 text-white", ring: "border-amber-200 dark:border-amber-400/30" },
  info: { icon: "bg-gradient-to-br from-indigo-400 to-indigo-600 text-white", ring: "border-slate-200 dark:border-white/10" },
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
      <div className="flex items-center gap-3 text-[13px] text-slate-500">
        <BrandMark size={30} />
        <span className="text-shimmer animate-shimmer font-medium">{t.proactive.checking}</span>
      </div>
    );
  }

  const urgent = items.some((i) => i.level !== "info");

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
      <div className="relative hidden shrink-0 pt-0.5 sm:block">
        <BrandMark size={30} />
        {urgent ? <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-red-500 ring-2 ring-white dark:ring-slate-950" /> : null}
      </div>
      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-900/60">
        {items.length ? (
          <>
            <p className="text-[15px] font-semibold">{urgent ? t.proactive.title : t.proactive.titleInfo}</p>
            <ul className="mt-3 space-y-2.5">
              {items.map((it, i) => {
                const Icon = KIND_ICON[it.kind];
                const tone = LEVEL_TONE[it.level];
                return (
                  <motion.li
                    key={it.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 + i * 0.08 }}
                    className={`flex gap-3 rounded-xl border bg-white/60 p-3 dark:bg-white/[0.03] ${tone.ring}`}
                  >
                    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg shadow-sm ${tone.icon}`}>
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] leading-relaxed text-slate-800 dark:text-slate-200">{it.text}</p>
                      {it.action ? (
                        it.action.href ? (
                          <Link href={it.action.href} className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
                            {it.action.label} <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : it.action.query ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onAsk(it.action!.query!)}
                            className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-indigo-600 hover:underline disabled:opacity-50 dark:text-indigo-300"
                          >
                            {it.action.label} <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        ) : null
                      ) : null}
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="flex items-center gap-2 text-[14px] text-slate-700 dark:text-slate-200">
            <CircleCheck className="h-5 w-5 text-emerald-500" /> {t.proactive.allGood}
          </p>
        )}
      </div>
    </motion.div>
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
      className="group inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-orange-400 to-rose-400 px-4 text-[13.5px] font-semibold text-white shadow-lg shadow-orange-500/25 transition hover:shadow-xl hover:shadow-orange-500/30 disabled:opacity-60"
    >
      {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sun className="h-4 w-4 transition group-hover:rotate-45" />}
      {loading ? t.proactive.briefingLoading : label}
    </button>
  );
}
