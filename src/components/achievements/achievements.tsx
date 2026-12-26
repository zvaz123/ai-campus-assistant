"use client";

import { motion } from "framer-motion";
import {
  ArrowLeft,
  Award,
  CalendarCheck,
  Clock4,
  Crown,
  Flame,
  GraduationCap,
  LoaderCircle,
  Lock,
  ShieldCheck,
  Star,
  Trophy,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { Crystal, Facets, facetsFor } from "@/components/crystal";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Achievements, BadgeId } from "@/lib/achievements";
import { useI18n } from "@/lib/i18n/provider";

const BADGE: Record<BadgeId, { icon: React.ElementType }> = {
  streak5: { icon: Flame },
  streak10: { icon: Zap },
  streak20: { icon: Crown },
  discipline: { icon: ShieldCheck },
  farFromLimit: { icon: CalendarCheck },
  excellent: { icon: Star },
  admittedAll: { icon: GraduationCap },
  noDebts: { icon: Award },
  onTime: { icon: Clock4 },
};

export function AchievementsScreen() {
  const { t, fmt } = useI18n();
  const [data, setData] = useState<Achievements | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch("/api/achievements", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setError(true));
  }, []);

  const earned = data?.badges.filter((b) => b.earned).length ?? 0;
  const maxPct = Math.max(...(data?.ranking.map((r) => r.attendancePercent) ?? [100]));

  return (
    <div className="relative isolate min-h-dvh overflow-hidden stone bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">

      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/60 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/50 sm:px-6">
        <Link href="/chat" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t.gpa.back}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle={t.ach.title} />
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        {error ? (
          <p className="text-slate-600 dark:text-slate-400">{t.ach.error}</p>
        ) : !data ? (
          <LoaderCircle className="mx-auto mt-16 h-8 w-8 animate-spin text-indigo-500" />
        ) : (
          <>
            {/* Серия */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="facet relative overflow-hidden rounded-3xl p-6 text-white"
            >
              <div className="relative flex items-center gap-5">
                <span className="inline-flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                  <Flame className="h-11 w-11" />
                </span>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-white">{t.ach.streak}</div>
                  <div className="font-display text-5xl font-bold tabular-nums">{fmt(t.ach.days, { n: data.streak })}</div>
                  <div className="mt-1 text-sm text-white">{data.streak ? t.ach.streakHint : t.ach.streakZero}</div>
                </div>
              </div>
              <div className="relative mt-5 h-2.5 overflow-hidden rounded-full bg-white/25">
                <motion.div
                  className="h-full rounded-full bg-white"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, (data.streak / data.bestPossible) * 100)}%` }}
                  transition={{ duration: 1, ease: "easeOut" }}
                />
              </div>
              <div className="relative mt-1.5 text-xs text-white">{fmt(t.ach.nextGoal, { n: data.bestPossible })}</div>
            </motion.section>

            {/* Значки */}
            <section className="mt-8">
              <div className="relative isolate mb-3 flex items-center gap-5 overflow-hidden rounded-3xl px-5 py-5 text-white sm:gap-10 sm:px-10">
                <Facets className="-z-10" />
                <Crystal lit={facetsFor(earned, data.badges.length)} className="h-52 w-32 shrink-0 sm:h-64 sm:w-44" />
                <div className="min-w-0">
                  <h2 className="font-display text-2xl font-bold">{t.ach.badges}</h2>
                  <p className="font-display mt-1 text-5xl font-extrabold tabular-nums">{fmt(t.ach.earned, { n: earned, total: data.badges.length })}</p>
                  <p className="mt-3 text-sm text-slate-200">{earned >= data.badges.length ? t.ach.crystalDone : fmt(t.ach.crystalHint, { n: data.badges.length - earned })}</p>
                </div>
              </div>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {data.badges.map((b, i) => {
                  const meta = BADGE[b.id];
                  const Icon = meta.icon;
                  const label = t.ach.badge[b.id];
                  return (
                    <motion.li
                      key={b.id}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.05 * i }}
                      whileHover={b.earned ? { y: -3, rotate: -1 } : undefined}
                      className={`relative flex flex-col items-center rounded-2xl border p-4 text-center shadow-sm ${
                        b.earned ? "border-slate-200/80 bg-white dark:border-white/10 dark:bg-slate-900/60" : "border-dashed border-slate-300 bg-slate-50/60 dark:border-white/10 dark:bg-white/[0.02]"
                      }`}
                    >
                      <span
                        className={`relative inline-flex h-16 w-16 items-center justify-center rounded-2xl ${
                          b.earned ? `gem text-white` : "bg-slate-200 text-slate-400 dark:bg-white/10 dark:text-slate-500"
                        }`}
                      >
                        <Icon className="h-7 w-7" />
                        {!b.earned ? (
                          <span className="absolute -bottom-1 -right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-500 text-white ring-2 ring-white dark:ring-slate-950">
                            <Lock className="h-3 w-3" />
                          </span>
                        ) : null}
                      </span>
                      <span className={`mt-3 text-sm font-semibold leading-tight ${b.earned ? "" : "text-slate-600 dark:text-slate-400"}`}>{label.title}</span>
                      <span className="mt-1 text-xs leading-snug text-slate-600 dark:text-slate-400">{label.desc}</span>
                      {!b.earned && b.target > 1 ? (
                        <span className="mt-2 w-full">
                          <span className="block h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                            <span className="block h-full rounded-full bg-indigo-500" style={{ width: `${Math.round((b.value / b.target) * 100)}%` }} />
                          </span>
                          <span className="mt-1 block font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                            {b.value}/{b.target}
                          </span>
                        </span>
                      ) : null}
                    </motion.li>
                  );
                })}
              </ul>
            </section>

            {/* Рейтинг групп */}
            {data.ranking.length ? (
              <section className="mt-8 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/55">
                <div className="mb-4 flex items-baseline justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-bold">
                    <Trophy className="h-5 w-5 text-amber-500" /> {t.ach.ranking}
                  </h2>
                  {data.myRank ? <span className="text-sm font-semibold text-indigo-600 dark:text-indigo-300">{fmt(t.ach.myPlace, { n: data.myRank })}</span> : null}
                </div>
                <ol className="space-y-2.5">
                  {data.ranking.map((r, i) => (
                    <li key={r.groupCode} className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${r.mine ? "bg-indigo-50 ring-1 ring-indigo-200 dark:bg-indigo-500/10 dark:ring-indigo-400/30" : ""}`}>
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                          i === 0 ? "bg-amber-400 text-slate-950" : i === 1 ? "bg-slate-300 text-slate-700" : i === 2 ? "bg-orange-300 text-slate-950" : "bg-slate-100 text-slate-600 dark:text-slate-400 dark:bg-white/10"
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span className="w-16 shrink-0 font-semibold">{r.groupCode}</span>
                      <span className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                        <motion.span
                          className={`block h-full rounded-full ${r.mine ? "bg-indigo-600" : "bg-slate-400 dark:bg-slate-500"}`}
                          initial={{ width: 0 }}
                          animate={{ width: `${(r.attendancePercent / maxPct) * 100}%` }}
                          transition={{ duration: 0.8, delay: 0.1 * i }}
                        />
                      </span>
                      <span className="w-14 shrink-0 text-right font-mono text-sm font-semibold tabular-nums">{r.attendancePercent}%</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{t.ach.rankingNote}</p>
              </section>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
