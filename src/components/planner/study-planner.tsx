"use client";

import { motion } from "framer-motion";
import { ArrowLeft, BookOpenCheck, CalendarDays, CalendarPlus, ClipboardList, GraduationCap, LoaderCircle, RefreshCw, Repeat, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { formatDay } from "@/lib/i18n/dates";
import { useI18n } from "@/lib/i18n/provider";
import type { PlanItem, PlanKind, StudyPlan } from "@/lib/planner";

const KIND: Record<PlanKind, { icon: React.ElementType; tone: string; bar: string }> = {
  study: { icon: BookOpenCheck, tone: "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200", bar: "bg-indigo-500" },
  task: { icon: ClipboardList, tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200", bar: "bg-emerald-500" },
  review: { icon: Repeat, tone: "bg-amber-50 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200", bar: "bg-amber-500" },
  exam: { icon: GraduationCap, tone: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-200", bar: "bg-red-500" },
};

/** Время кампуса (UTC+5) → UTC для .ics. */
function icsTime(date: string, hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h - 5, m));
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

function toIcs(plan: StudyPlan, kindLabel: Record<PlanKind, string>): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AI Campus Assistant//Study plan//RU", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  plan.days.forEach((d) =>
    d.items.forEach((it, i) => {
      lines.push(
        "BEGIN:VEVENT",
        `UID:${d.date}-${i}-${it.start.replace(":", "")}@ai-campus`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${icsTime(d.date, it.start)}`,
        `DTEND:${icsTime(d.date, it.end)}`,
        `SUMMARY:${esc(`${kindLabel[it.kind]}: ${it.courseName}`)}`,
        `DESCRIPTION:${esc(it.title)}`,
        ...(it.kind === "exam" ? [] : ["BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", `DESCRIPTION:${esc(it.courseName)}`, "END:VALARM"]),
        "END:VEVENT",
      );
    }),
  );
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function Item({ it, i }: { it: PlanItem; i: number }) {
  const k = KIND[it.kind];
  const Icon = k.icon;
  return (
    <motion.li initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }} className="flex items-stretch gap-3">
      <div className="w-14 shrink-0 pt-0.5 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
        {it.start}
        <div className="text-xs text-slate-600 dark:text-slate-400">{it.end}</div>
      </div>
      <span className={`w-1 shrink-0 rounded-full ${k.bar}`} />
      <div className="min-w-0 flex-1 pb-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${k.tone}`}>
            <Icon className="h-3.5 w-3.5" /> {it.courseName}
          </span>
        </div>
        <div className="mt-1 text-sm font-medium leading-snug">{it.title}</div>
      </div>
    </motion.li>
  );
}

export function StudyPlanner() {
  const { t, fmt, locale } = useI18n();
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(`/api/planner?locale=${locale}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setPlan((await res.json()) as StudyPlan);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    load();
  }, [load]);

  const kindLabel: Record<PlanKind, string> = { study: t.planner.kindStudy, task: t.planner.kindTask, review: t.planner.kindReview, exam: t.planner.kindExam };

  function download() {
    if (!plan) return;
    const blob = new Blob([toIcs(plan, kindLabel)], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "study-plan.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  return (
    <div className="relative isolate min-h-dvh overflow-hidden stone bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">

      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/60 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/50 sm:px-6">
        <Link href="/chat" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t.gpa.back}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle={t.planner.title} />
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-4">
          <span className="gem inline-flex h-16 w-16 shrink-0 items-center justify-center text-white">
            <CalendarDays className="h-7 w-7" />
          </span>
          <div>
            <h1 className="text-3xl font-bold sm:text-4xl">{t.planner.title}</h1>
            <p className="mt-1 text-sm leading-snug text-slate-600 dark:text-slate-400">{t.planner.intro}</p>
          </div>
        </div>

        {loading ? (
          <div className="mt-16 flex flex-col items-center gap-3 text-slate-600 dark:text-slate-400">
            <LoaderCircle className="h-8 w-8 animate-spin text-indigo-500" />
            <span className="text-shimmer animate-shimmer text-sm font-medium">{t.planner.building}</span>
          </div>
        ) : error || !plan ? (
          <p className="mt-10 text-slate-600 dark:text-slate-400">{t.planner.error}</p>
        ) : !plan.exams.length ? (
          <p className="mt-10 text-slate-600 dark:text-slate-400">{t.planner.noExams}</p>
        ) : (
          <>
            <div className="mt-7 grid grid-cols-3 gap-3">
              {[
                { v: plan.exams.length, l: t.planner.exams },
                { v: plan.sessions, l: t.planner.sessions },
                { v: plan.hours, l: t.planner.hours },
              ].map((s, i) => (
                <div key={s.l} className={`rounded-2xl border p-4 shadow-sm ${i === 1 ? "border-indigo-400/30 bg-indigo-600 text-white" : "border-slate-200/80 bg-white dark:border-white/10 dark:bg-slate-900/55"}`}>
                  <div className="text-3xl font-bold tabular-nums">{s.v}</div>
                  <div className={`mt-0.5 text-xs ${i === 1 ? "text-white" : "text-slate-600 dark:text-slate-400"}`}>{s.l}</div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={download}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition"
              >
                <CalendarPlus className="h-4 w-4" /> {t.planner.download}
              </button>
              <button type="button" onClick={load} className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
                <RefreshCw className="h-4 w-4" /> {t.planner.rebuild}
              </button>
              {plan.ai ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-mint-100 px-3 py-1 text-xs font-semibold text-mint-600 dark:bg-mint-500/15 dark:text-mint-300">
                  <Sparkles className="h-3.5 w-3.5" /> {t.planner.aiTopics}
                </span>
              ) : null}
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {plan.exams.map((e) => (
                <span key={e.courseName} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs dark:border-white/15">
                  <GraduationCap className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-300" />
                  <span className="font-medium">{e.courseName}</span>
                  <span className="text-slate-600 dark:text-slate-400">· {formatDay(e.date, locale)}</span>
                </span>
              ))}
            </div>

            <ol className="mt-6 space-y-4">
              {plan.days.map((d) => {
                const exam = d.items.some((i) => i.kind === "exam");
                return (
                  <li
                    key={d.date}
                    className={`rounded-2xl border p-4 shadow-sm ${
                      exam ? "border-red-200 bg-red-50/60 dark:border-red-500/25 dark:bg-red-500/[0.07]" : "border-slate-200/80 bg-white dark:border-white/10 dark:bg-slate-900/55"
                    }`}
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold first-letter:uppercase">{formatDay(d.date, locale)}</h2>
                      {d.date === plan.today ? <span className="rounded-full bg-indigo-700 px-2 py-0.5 text-xs font-semibold text-white">{t.planner.today}</span> : null}
                    </div>
                    <ul className="space-y-3">
                      {d.items.map((it, i) => (
                        <Item key={`${it.start}-${i}`} it={it} i={i} />
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ol>
            <p className="mt-6 text-xs text-slate-600 dark:text-slate-400">{fmt(t.planner.note, { n: plan.sessions })}</p>
          </>
        )}
      </main>
    </div>
  );
}
