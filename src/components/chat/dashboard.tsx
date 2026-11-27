"use client";

import { motion } from "framer-motion";
import { BookOpen, CalendarClock, ChevronRight, CircleCheck, ClipboardCheck, MapPin, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { formatDay } from "@/lib/i18n/dates";
import { useI18n } from "@/lib/i18n/provider";
import type { DashboardData } from "@/lib/dashboard";
import type { Role } from "@/lib/university/types";

type T = ReturnType<typeof useI18n>["t"];

function duration(min: number, t: T) {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} ${t.dash.m}`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} ${t.dash.h} ${r} ${t.dash.m}` : `${h} ${t.dash.h}`;
}

function until(ms: number, t: T) {
  const min = ms / 60_000;
  if (min < 60) return `${Math.max(1, Math.round(min))} ${t.dash.m}`;
  if (min < 48 * 60) return `${Math.round(min / 60)} ${t.dash.h}`;
  return `${Math.round(min / 1440)} ${t.dash.d}`;
}

/** Кольцевой индикатор (пропуски: использовано из лимита). */
function Ring({ value, tone }: { value: number; tone: string }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14 shrink-0 -rotate-90" aria-hidden>
      <circle cx="28" cy="28" r={r} fill="none" strokeWidth="6" className="stroke-slate-200 dark:stroke-white/10" />
      <motion.circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        strokeWidth="6"
        strokeLinecap="round"
        className={tone}
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - Math.min(1, Math.max(0.04, value))) }}
        transition={{ duration: 1, ease: "easeOut", delay: 0.3 }}
      />
    </svg>
  );
}

const tile =
  "group relative flex min-h-[150px] w-[80%] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border p-4 text-left shadow-sm transition-[box-shadow,border-color] hover:shadow-lg disabled:opacity-60 sm:w-auto";
const glass = "border-slate-200/80 bg-white/75 backdrop-blur-md dark:border-white/10 dark:bg-slate-900/55";

function Skeleton() {
  return (
    <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`${tile} ${glass} animate-pulse`}>
          <div className="h-3 w-24 rounded bg-slate-200 dark:bg-white/10" />
          <div className="mt-4 h-5 w-3/4 rounded bg-slate-200 dark:bg-white/10" />
          <div className="mt-2 h-3 w-1/2 rounded bg-slate-200 dark:bg-white/10" />
        </div>
      ))}
    </div>
  );
}

export function Dashboard({
  data,
  loading,
  error,
  role,
  onAsk,
  busy,
}: {
  data: DashboardData | null;
  loading: boolean;
  error: boolean;
  role: Role;
  onAsk: (q: string) => void;
  busy: boolean;
}) {
  const { t, fmt, locale } = useI18n();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  if (loading && !data) return <Skeleton />;
  if (!data) return error ? <p className="text-sm text-slate-500">{t.dash.error}</p> : null;

  const elapsedMin = (Date.now() - new Date(data.now).getTime()) / 60_000;
  const nc = data.nextClass;
  const lesson = nc.lesson;
  const minutes = nc.minutes === null ? null : nc.minutes - elapsedMin;
  const isNow = nc.status === "now" && minutes !== null && minutes > 0;

  const nowMs = Date.now();
  const deadlines = data.deadlines.filter((d) => d.dueAt).slice(0, 3);

  const item = (i: number) => ({
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    whileHover: { y: -3 },
    whileTap: { scale: 0.98 },
    transition: { duration: 0.35, delay: 0.15 + i * 0.08 },
  });

  return (
    <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
      {/* Ближайшая пара */}
      <motion.button
        {...item(0)}
        type="button"
        disabled={busy}
        onClick={() => onAsk(t.modules.schedule.query)}
        className={`${tile} border-indigo-400/30 bg-gradient-to-br from-indigo-500 via-indigo-600 to-indigo-800 text-white shadow-indigo-600/25`}
      >
        <span aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-mint-300/25 blur-2xl" />
        <span className="relative flex items-center justify-between gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-indigo-100">
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5" aria-hidden /> {t.dash.nextClass}
          </span>
          {lesson ? (
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] ${isNow ? "bg-emerald-400/25 text-emerald-100" : "bg-white/15"}`}>
              {isNow ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" /> : null}
              {isNow ? t.cards.now : nc.date ? formatDay(nc.date, locale) : t.cards.next}
            </span>
          ) : null}
        </span>
        {lesson ? (
          <>
            <span className="relative mt-3 line-clamp-2 text-[17px] font-semibold leading-snug">{lesson.courseName}</span>
            <span className="relative mt-auto flex items-end justify-between gap-2 pt-3">
              <span className="text-[12.5px] leading-snug text-indigo-100">
                {lesson.start}–{lesson.end}
                {minutes !== null && minutes > 0 ? (
                  <>
                    <br />
                    <span className="font-semibold text-white">{fmt(isNow ? t.dash.left : t.dash.in, { n: duration(minutes, t) })}</span>
                  </>
                ) : null}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[15px] font-bold tabular-nums backdrop-blur">
                <MapPin className="h-3.5 w-3.5" aria-hidden />
                {lesson.room}
              </span>
            </span>
          </>
        ) : (
          <span className="relative mt-3 text-[15px] font-medium text-indigo-50">{t.dash.noClasses}</span>
        )}
      </motion.button>

      {/* Пропуски (студент) / зона риска (преподаватель) */}
      {role === "student" && data.attendance ? (
        <motion.button {...item(1)} type="button" disabled={busy} onClick={() => onAsk(t.modules.attendance.query)} className={`${tile} ${glass} hover:border-orange-300 dark:hover:border-orange-400/40`}>
          <span className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <ClipboardCheck className="h-3.5 w-3.5 text-orange-500" aria-hidden /> {t.dash.absences}
          </span>
          {data.attendance.worst && data.attendance.worst.status !== "ok" ? (
            (() => {
              const w = data.attendance.worst;
              const used = Math.max(0, w.absences - w.excused) / Math.max(1, w.maxAbsences);
              const crit = w.status === "critical";
              return (
                <span className="mt-3 flex items-center gap-3">
                  <Ring value={used} tone={crit ? "stroke-red-500" : "stroke-orange-500"} />
                  <span className="min-w-0">
                    <span className="block text-[11.5px] text-slate-500 dark:text-slate-400">{t.dash.closest}</span>
                    <span className="block truncate text-[15px] font-semibold text-slate-900 dark:text-white">{w.courseName}</span>
                    <span className={`block text-[12.5px] font-semibold ${crit ? "text-red-600 dark:text-red-400" : "text-orange-600 dark:text-orange-300"}`}>
                      {crit ? t.cards.limitReached : fmt(t.cards.remaining, { n: w.remainingBeforeLimit })}
                    </span>
                  </span>
                </span>
              );
            })()
          ) : (
            <span className="mt-3 flex items-center gap-2 text-[15px] font-medium text-slate-800 dark:text-slate-100">
              <CircleCheck className="h-5 w-5 text-emerald-500" /> {t.dash.allOk}
            </span>
          )}
          <span className="mt-auto pt-3 text-[12.5px] text-slate-500 dark:text-slate-400">{fmt(t.dash.totalAbsences, { n: data.attendance.totalAbsences })}</span>
        </motion.button>
      ) : role === "teacher" && data.studentsAtRisk ? (
        <motion.button {...item(1)} type="button" disabled={busy} onClick={() => onAsk(t.modules.students.query)} className={`${tile} ${glass} hover:border-rose-300 dark:hover:border-rose-400/40`}>
          <span className="flex items-center justify-between gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <UsersRound className="h-3.5 w-3.5 text-rose-500" aria-hidden /> {t.dash.students}
            </span>
            {data.studentsAtRisk.length ? (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                {fmt(t.dash.studentsCount, { n: data.studentsAtRisk.length })}
              </span>
            ) : null}
          </span>
          {data.studentsAtRisk.length ? (
            <ul className="mt-3 space-y-1.5">
              {data.studentsAtRisk.slice(0, 3).map((s) => (
                <li key={`${s.studentName}-${s.courseName}`} className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                    {s.studentName} <span className="font-normal text-slate-500 dark:text-slate-400">· {s.groupCode}</span>
                  </span>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${s.status === "critical" ? "bg-red-500" : "bg-amber-500"}`} />
                </li>
              ))}
            </ul>
          ) : (
            <span className="mt-3 flex items-center gap-2 text-[15px] font-medium text-slate-800 dark:text-slate-100">
              <CircleCheck className="h-5 w-5 text-emerald-500" /> {t.dash.noRisk}
            </span>
          )}
          <span className="mt-auto inline-flex items-center gap-1 pt-3 text-[12.5px] font-medium text-rose-600 dark:text-rose-300">
            {t.modules.students.title} <ChevronRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
          </span>
        </motion.button>
      ) : null}

      {/* Дедлайны */}
      <motion.button {...item(2)} type="button" disabled={busy} onClick={() => onAsk(t.modules.homework.query)} className={`${tile} ${glass} hover:border-emerald-300 dark:hover:border-emerald-400/40`}>
        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <BookOpen className="h-3.5 w-3.5 text-emerald-500" aria-hidden /> {t.dash.deadlines}
        </span>
        {deadlines.length ? (
          <ul className="mt-3 space-y-2">
            {deadlines.map((a) => {
              const left = new Date(a.dueAt!).getTime() - nowMs;
              const overdue = left <= 0;
              const urgent = !overdue && left < 24 * 3600_000;
              const soon = !overdue && left < 72 * 3600_000;
              return (
                <li key={a.id} className="flex items-start gap-2">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${overdue || urgent ? "bg-red-500" : soon ? "bg-amber-500" : "bg-emerald-500"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium leading-snug text-slate-800 dark:text-slate-100">{a.title}</span>
                    <span className="block truncate text-[11.5px] text-slate-500 dark:text-slate-400">
                      {a.courseName} ·{" "}
                      <span className={overdue || urgent ? "font-semibold text-red-600 dark:text-red-400" : ""}>
                        {overdue ? t.dash.overdue : fmt(t.dash.in, { n: until(left, t) })}
                      </span>
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <span className="mt-3 flex items-center gap-2 text-[15px] font-medium text-slate-800 dark:text-slate-100">
            <CircleCheck className="h-5 w-5 text-emerald-500" /> {t.dash.noDeadlines}
          </span>
        )}
      </motion.button>
    </div>
  );
}
