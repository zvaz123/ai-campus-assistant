"use client";

import { motion } from "framer-motion";
import { ArrowLeft, BarChart3, CircleCheck, LoaderCircle, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import type { TeacherAnalytics } from "@/lib/analytics";
import { BELLS } from "@/lib/bells";
import { useI18n } from "@/lib/i18n/provider";
import type { HeatCell } from "@/lib/university/types";

/** Цвет ячейки: красный (<60) → жёлтый (75) → зелёный (90+). */
function heat(rate: number): string {
  const t = Math.max(0, Math.min(1, (rate - 55) / 40));
  const hue = Math.round(t * 130); // 0 = красный, 130 = зелёный
  return `hsl(${hue} 72% ${58 + (1 - Math.abs(t - 0.5) * 2) * 4}%)`;
}

const initials = (n: string) =>
  n
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");

export function TeacherAnalyticsScreen() {
  const { t, fmt } = useI18n();
  const [data, setData] = useState<TeacherAnalytics | null>(null);
  const [error, setError] = useState(false);
  const [group, setGroup] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/analytics", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: TeacherAnalytics) => {
        setData(d);
        setGroup(d.groups[0]?.groupCode ?? null);
      })
      .catch(() => setError(true));
  }, []);

  const g = data?.groups.find((x) => x.groupCode === group) ?? null;
  const days = useMemo(() => {
    const set = new Set((g?.cells ?? []).map((c) => c.weekday));
    return [1, 2, 3, 4, 5, 6].filter((d) => set.has(d));
  }, [g]);
  const cell = (weekday: number, period: number): HeatCell | undefined => g?.cells.find((c) => c.weekday === weekday && c.period === period);

  const dayName = (d: number) => t.analytics.days[d - 1];

  return (
    <div className="relative isolate min-h-dvh overflow-hidden stone bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">

      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/60 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/50 sm:px-6">
        <Link href="/chat" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t.gpa.back}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle={t.analytics.title} />
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-4">
          <span className="gem inline-flex h-16 w-16 shrink-0 items-center justify-center text-white">
            <BarChart3 className="h-7 w-7" />
          </span>
          <div>
            <h1 className="text-3xl font-bold sm:text-4xl">{t.analytics.title}</h1>
            <p className="mt-1 text-sm leading-snug text-slate-600 dark:text-slate-400">{t.analytics.intro}</p>
          </div>
        </div>

        {error ? (
          <p className="mt-10 text-slate-600 dark:text-slate-400">{t.analytics.error}</p>
        ) : !data ? (
          <LoaderCircle className="mx-auto mt-16 h-8 w-8 animate-spin text-indigo-500" />
        ) : (
          <>
            {/* Тепловая карта */}
            <section className="mt-7 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/55">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  {t.analytics.heatmap}
                </h2>
                {data.groups.length > 1 ? (
                  <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
                    {data.groups.map((x) => (
                      <button
                        key={x.groupCode}
                        type="button"
                        onClick={() => setGroup(x.groupCode)}
                        className={`h-9 rounded-lg px-3 text-sm font-semibold transition ${group === x.groupCode ? "bg-indigo-600 text-white shadow" : "text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-white/10"}`}
                      >
                        {x.groupCode}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              {g ? (
                <>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium dark:bg-white/5">{fmt(t.analytics.average, { n: g.average })}</span>
                    {g.worst ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1 font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
                        <TrendingDown className="h-3.5 w-3.5" />
                        {fmt(t.analytics.worst, { day: dayName(g.worst.weekday), n: g.worst.period, rate: g.worst.rate, course: g.worst.courseName })}
                      </span>
                    ) : null}
                    {g.best ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                        <TrendingUp className="h-3.5 w-3.5" />
                        {fmt(t.analytics.best, { day: dayName(g.best.weekday), n: g.best.period, rate: g.best.rate })}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[520px] border-separate border-spacing-1.5">
                      <thead>
                        <tr>
                          <th className="w-24" />
                          {days.map((d) => (
                            <th key={d} className="text-center text-xs font-semibold text-slate-600 dark:text-slate-400">
                              {dayName(d)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[1, 2, 3, 4, 5].map((p) => (
                          <tr key={p}>
                            <td className="pr-2 text-right text-xs leading-tight text-slate-600 dark:text-slate-400">
                              <div className="font-semibold text-slate-700 dark:text-slate-300">{fmt(t.cards.period, { n: p })}</div>
                              <div className="font-mono tabular-nums">{BELLS[p][0]}</div>
                            </td>
                            {days.map((d, i) => {
                              const c = cell(d, p);
                              return (
                                <td key={d} className="p-0">
                                  {c ? (
                                    <motion.div
                                      initial={{ opacity: 0, scale: 0.6 }}
                                      animate={{ opacity: 1, scale: 1 }}
                                      transition={{ delay: 0.02 * (p * 6 + i) }}
                                      title={`${c.courseName} · ${c.rate}% · ${fmt(t.analytics.lessons, { n: c.lessons })}`}
                                      className="flex h-14 flex-col items-center justify-center rounded-xl text-slate-950"
                                      style={{ background: heat(c.rate) }}
                                    >
                                      <span className="text-sm font-bold tabular-nums">{Math.round(c.rate)}%</span>
                                      <span className="max-w-full truncate px-1 text-xs font-medium">{c.courseName}</span>
                                    </motion.div>
                                  ) : (
                                    <div className="h-14 rounded-xl bg-slate-100/70 dark:bg-white/[0.03]" />
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <span>55%</span>
                    <span className="h-2 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${heat(55)}, ${heat(75)}, ${heat(95)})` }} />
                    <span>95%+</span>
                  </div>
                </>
              ) : (
                <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">{t.analytics.noData}</p>
              )}
            </section>

            {/* Кто, вероятно, не сдаст */}
            <section className="mt-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/55">
              <h2 className="text-lg font-bold">{t.analytics.atRisk}</h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t.analytics.atRiskHint}</p>
              {data.students.length ? (
                <ul className="mt-4 space-y-2.5">
                  {data.students.map((s, i) => (
                    <motion.li
                      key={`${s.studentName}-${s.courseName}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.05 * i }}
                      className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${
                        s.risk === "high" ? "border-red-200 bg-red-50/60 dark:border-red-500/25 dark:bg-red-500/[0.07]" : "border-amber-200 bg-amber-50/60 dark:border-amber-400/25 dark:bg-amber-400/[0.06]"
                      }`}
                    >
                      <span
                        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${
                          s.risk === "high" ? "bg-red-600" : "bg-amber-700"
                        }`}
                      >
                        {initials(s.studentName)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-semibold">{s.studentName}</span>
                          <span className="text-xs text-slate-600 dark:text-slate-400">
                            {s.groupCode} · {s.courseName}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {s.reasons.map((r) => (
                            <span key={r} className="rounded-md bg-white/80 px-1.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10">
                              {fmt(t.analytics.reasons[r], { n: s.semesterUnexcused, limit: data.limit })}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.analytics.forecast}</div>
                        <div className={`text-lg font-bold tabular-nums ${s.risk === "high" ? "text-red-600 dark:text-red-400" : "text-amber-700 dark:text-amber-300"}`}>
                          {s.final} · {s.letter}
                        </div>
                      </div>
                    </motion.li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <CircleCheck className="h-5 w-5 text-emerald-500" /> {t.analytics.allGood}
                </p>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
