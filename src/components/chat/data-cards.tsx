"use client";

import { formatDay, formatDue } from "@/lib/i18n/dates";
import {
  Ban,
  BookOpen,
  Building2,
  Calculator,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileText,
  MapPin,
  Navigation,
  TrendingUp,
  TriangleAlert,
  UsersRound,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import type { Card } from "@/lib/ai/types";
import type { SemesterAttendance } from "@/lib/university/types";
import { useI18n } from "@/lib/i18n/provider";

function Shell({ icon: Icon, title, aside, children }: { icon: React.ElementType; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900/60">
      <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 dark:border-white/5">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <Icon className="h-4 w-4 text-indigo-500 dark:text-indigo-400" aria-hidden />
          {title}
        </h3>
        {aside}
      </header>
      <div className="px-4 py-3">{children}</div>
    </section>
  );
}

function absencesLabel(n: number, locale: string, fallback: string): string {
  if (locale === "ru") {
    const a = Math.abs(n) % 100;
    const b = a % 10;
    if (a > 10 && a < 20) return "пропусков";
    if (b === 1) return "пропуск";
    if (b > 1 && b < 5) return "пропуска";
    return "пропусков";
  }
  if (locale === "en") return n === 1 ? "absence" : "absences";
  return fallback;
}

const DURATION_UNITS: Record<string, { h: string; m: string }> = {
  ru: { h: "ч", m: "мин" },
  kk: { h: "сағ", m: "мин" },
  en: { h: "h", m: "min" },
};

function useDate() {
  const { locale } = useI18n();
  return {
    day: (iso: string) => formatDay(iso, locale),
    /** 25 → «25 мин», 378 → «6 ч 18 мин». */
    duration: (n: number) => {
      const u = DURATION_UNITS[locale];
      if (n < 60) return `${n} ${u.m}`;
      const h = Math.floor(n / 60);
      const m = n % 60;
      return m ? `${h} ${u.h} ${m} ${u.m}` : `${h} ${u.h}`;
    },
    due: (iso: string) => formatDue(iso, locale),
    money: (n: number, cur: string) => `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(n)} ${cur === "KZT" ? "₸" : cur}`,
  };
}

const statusTone = {
  ok: "bg-emerald-500",
  warning: "bg-amber-500",
  critical: "bg-red-500",
};

/** Общий счётчик пропусков за семестр: «33 / 40» с полосой. */
function SemesterBar({ sem }: { sem: SemesterAttendance }) {
  const { t, fmt } = useI18n();
  const pct = Math.min(100, Math.round((sem.unexcused / Math.max(1, sem.limit)) * 100));
  const tone = sem.status === "critical" ? "from-red-500 to-rose-600" : sem.status === "warning" ? "from-amber-400 to-orange-500" : "from-emerald-400 to-teal-500";
  return (
    <div className="mb-3 rounded-xl bg-slate-50 p-3 dark:bg-white/[0.04]">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">{t.cards.semester}</div>
          <div className="mt-0.5 text-2xl font-bold tabular-nums">
            {sem.unexcused}
            <span className="text-base font-semibold text-slate-400"> / {sem.limit}</span>
          </div>
        </div>
        <div
          className={`text-right text-[13px] font-semibold ${
            sem.status === "critical" ? "text-red-600 dark:text-red-400" : sem.status === "warning" ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"
          }`}
        >
          {sem.status === "critical" ? t.cards.limitReached : fmt(t.cards.left, { n: sem.remaining })}
          {sem.excused ? <div className="text-[11.5px] font-normal text-slate-500">{fmt(t.cards.excusedNote, { n: sem.excused })}</div> : null}
        </div>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
        <div className={`h-full rounded-full bg-gradient-to-r ${tone}`} style={{ width: `${Math.max(3, pct)}%` }} />
      </div>
      <p className="mt-1.5 text-[11.5px] text-slate-500">{t.cards.semesterRule}</p>
    </div>
  );
}

function AttendanceCard({ card }: { card: Extract<Card, { type: "attendance" }> }) {
  const { t, fmt, locale } = useI18n();
  return (
    <Shell icon={ClipboardCheck} title={t.cards.attendance}>
      {card.semester ? <SemesterBar sem={card.semester} /> : null}
      <ul className="divide-y divide-slate-100 dark:divide-white/5">
        {card.items.map((i) => {
          const focus = card.focus === i.courseName;
          return (
            <li key={i.courseName} className={`py-2.5 ${focus ? "-mx-2 rounded-lg bg-indigo-50 px-2 dark:bg-indigo-500/10" : ""}`}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[15px] font-medium text-slate-800 dark:text-slate-100">{i.courseName}</span>
                <span className="shrink-0 text-sm tabular-nums text-slate-500 dark:text-slate-400">
                  <span className="text-base font-semibold text-slate-900 dark:text-white">{i.absences}</span> {absencesLabel(i.absences, locale, t.cards.absences)}
                  {i.excused ? <span className="ml-1 text-xs">({i.excused} {t.cards.excused})</span> : null}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" role="progressbar" aria-valuenow={i.attendancePercent} aria-valuemin={0} aria-valuemax={100}>
                  <div
                    className={`h-full rounded-full ${statusTone[i.attendancePercent >= 90 ? "ok" : i.attendancePercent >= 80 ? "warning" : "critical"]}`}
                    style={{ width: `${Math.max(4, i.attendancePercent)}%` }}
                  />
                </div>
                <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">{i.attendancePercent}%</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{fmt(t.cards.held, { held: i.held, total: i.totalLessons })}</div>
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}

function ScheduleCard({ card }: { card: Extract<Card, { type: "schedule" }> }) {
  const { t, fmt } = useI18n();
  const d = useDate();
  return (
    <Shell icon={CalendarDays} title={t.cards.schedule} aside={<span className="text-xs font-medium text-slate-500 dark:text-slate-400">{d.day(card.date)}</span>}>
      {card.lessons.length === 0 ? (
        <p className="py-2 text-sm text-slate-500 dark:text-slate-400">{t.cards.noLessons} 🎉</p>
      ) : (
        <ol className="space-y-2">
          {card.lessons.map((l) => {
            const hl = card.highlightPeriod === l.period;
            return (
              <li
                key={`${l.period}-${l.group}`}
                className={`flex gap-3 rounded-lg border px-3 py-2.5 ${
                  hl ? "border-indigo-300 bg-indigo-50 dark:border-indigo-400/30 dark:bg-indigo-500/10" : "border-slate-100 dark:border-white/5"
                } ${l.cancelled ? "opacity-60" : ""}`}
              >
                <div className="w-14 shrink-0 text-center">
                  <div className="text-[11px] font-semibold uppercase text-slate-400">{fmt(t.cards.period, { n: l.period })}</div>
                  <div className="mt-0.5 font-mono text-[13px] font-medium tabular-nums text-slate-700 dark:text-slate-200">{l.start}</div>
                  <div className="font-mono text-[11px] tabular-nums text-slate-400">{l.end}</div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`text-[15px] font-medium text-slate-900 dark:text-white ${l.cancelled ? "line-through" : ""}`}>{l.courseName}</div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {[l.lessonType, card.role === "teacher" ? l.group : l.teacher].filter(Boolean).join(" · ")}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-white/5 dark:text-slate-200">
                      <MapPin className="h-3 w-3" /> {t.cards.room} {l.room}
                      {l.building ? <span className="text-slate-400">· {l.building}</span> : null}
                    </span>
                    {l.changed && !l.cancelled ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-400/10 dark:text-amber-300">
                        <TriangleAlert className="h-3 w-3" /> {t.cards.changed}
                      </span>
                    ) : null}
                    {l.cancelled ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
                        <Ban className="h-3 w-3" /> {t.cards.cancelled}
                      </span>
                    ) : null}
                  </div>
                  {l.note ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{l.note}</p> : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Shell>
  );
}

function CurrentClassCard({ card }: { card: Extract<Card, { type: "current_class" }> }) {
  const { t, fmt } = useI18n();
  const d = useDate();
  const l = card.lesson;
  if (!l) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-300">
        <CircleCheck className="h-5 w-5 text-emerald-500" />
        {card.status === "done" ? t.cards.done : t.cards.none}
      </div>
    );
  }
  const isNow = card.status === "now";
  return (
    <section className="overflow-hidden rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white dark:border-indigo-400/20 dark:from-indigo-500/15 dark:to-slate-900/60">
      <div className="flex items-stretch gap-4 p-4">
        <div className="flex w-[88px] shrink-0 flex-col items-center justify-center rounded-lg bg-indigo-600 px-2 py-3 text-white">
          <span className="text-[11px] font-medium uppercase tracking-wide text-indigo-100">{t.cards.room}</span>
          <span className="text-2xl font-bold leading-tight tabular-nums">{l.room}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${isNow ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300" : "bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-200"}`}>
              {isNow ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> : null}
              {isNow ? t.cards.now : t.cards.next}
            </span>
            {card.otherDay ? (
              <span className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">{d.day(l.date)}</span>
            ) : card.minutes !== null && card.minutes !== undefined ? (
              <span className="text-xs text-slate-500 dark:text-slate-400">{fmt(isNow ? t.cards.minLeft : t.cards.minUntil, { n: d.duration(card.minutes) })}</span>
            ) : null}
          </div>
          <div className="mt-1.5 line-clamp-2 text-[17px] font-semibold leading-snug text-slate-900 dark:text-white">{l.courseName}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {l.start}–{l.end}</span>
            {l.building ? <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> {l.building}</span> : null}
          </div>
          {l.changed && l.note ? (
            <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300"><TriangleAlert className="h-3.5 w-3.5" /> {l.note}</p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function HomeworkCard({ card }: { card: Extract<Card, { type: "homework" }> }) {
  const { t } = useI18n();
  const d = useDate();
  const now = Date.now();
  return (
    <Shell icon={BookOpen} title={t.cards.homework}>
      <ul className="divide-y divide-slate-100 dark:divide-white/5">
        {card.items.slice(0, 8).map((a) => {
          const due = a.dueAt ? new Date(a.dueAt).getTime() : null;
          const done = a.status === "submitted" || a.status === "graded";
          const overdue = !done && due !== null && due < now;
          const soon = !done && due !== null && due - now < 48 * 3600_000 && !overdue;
          return (
            <li key={a.id} className="py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-medium text-indigo-600 dark:text-indigo-400">{a.courseName}</span>
                <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 ring-1 ring-inset ring-slate-200 dark:text-slate-400 dark:ring-white/10">
                  {a.source === "moodle" ? "Moodle" : a.source === "platonus" ? "Platonus" : "LMS"}
                </span>
              </div>
              <div className={`mt-1 text-[15px] font-medium text-slate-900 dark:text-white ${done ? "text-slate-500 line-through dark:text-slate-500" : ""}`}>{a.title}</div>
              {a.description ? <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">{a.description}</p> : null}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                {done ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
                    <CircleCheck className="h-3 w-3" /> {t.cards.submitted}
                  </span>
                ) : a.dueAt ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                      overdue
                        ? "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-300"
                        : soon
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300"
                          : "bg-slate-100 text-slate-700 dark:bg-white/5 dark:text-slate-300"
                    }`}
                  >
                    <Clock className="h-3 w-3" /> {overdue ? t.cards.overdue : t.cards.due}: {d.due(a.dueAt)}
                  </span>
                ) : null}
                {a.url ? (
                  <a href={a.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                    {t.cards.open} <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
              {a.materials?.length ? (
                <ul className="mt-2 space-y-1">
                  {a.materials.map((m) => (
                    <li key={m.title} className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      {m.url ? (
                        <a href={m.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{m.title}</a>
                      ) : (
                        <span>{m.title}</span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}

function GradesCard({ card }: { card: Extract<Card, { type: "grades" }> }) {
  return (
    <div className="space-y-2">
      <GradesTable card={card} />
      <GpaLink />
    </div>
  );
}

function GpaLink() {
  const { t } = useI18n();
  return (
    <Link
      href="/gpa"
      className="group flex items-center gap-3 rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-mint-100/60 px-4 py-3 transition hover:shadow-md dark:border-indigo-400/20 dark:from-indigo-500/15 dark:to-mint-500/10"
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-mint-500 text-white shadow-md">
        <Calculator className="h-[18px] w-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold text-slate-900 dark:text-white">{t.gpa.open}</span>
        <span className="block text-[12.5px] text-slate-600 dark:text-slate-300">{t.gpa.menuDesc}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-indigo-500 transition group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

function GradesTable({ card }: { card: Extract<Card, { type: "grades" }> }) {
  const { t } = useI18n();
  const cell = "w-11 shrink-0 text-right tabular-nums";
  return (
    <Shell icon={TrendingUp} title={t.cards.grades}>
      <div className="-mx-1">
        <div className="flex items-center gap-2 px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          <span className="min-w-0 flex-1" />
          <span className={cell}>{t.cards.rk1}</span>
          <span className={cell}>{t.cards.rk2}</span>
          <span className={`${cell} w-14`}>{t.cards.admission}</span>
          <span className={`${cell} w-9`} />
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-white/5">
          {card.items.map((g) => {
            const low = (g.admission ?? 100) < 50;
            return (
              <li key={g.courseName} className={`flex items-center gap-2 px-1 py-2 text-sm ${card.focus === g.courseName ? "rounded-md bg-indigo-50 dark:bg-indigo-500/10" : ""}`}>
                <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-100">{g.courseName}</span>
                <span className={`${cell} text-slate-600 dark:text-slate-300`}>{g.rk1 ?? "—"}</span>
                <span className={`${cell} text-slate-600 dark:text-slate-300`}>{g.rk2 ?? "—"}</span>
                <span className={`${cell} w-14 font-semibold ${low ? "text-red-600 dark:text-red-400" : "text-slate-900 dark:text-white"}`}>{g.total ?? g.admission ?? "—"}</span>
                <span className={`${cell} w-9`}>
                  {g.letter ? (
                    <span className="inline-flex h-6 min-w-8 items-center justify-center rounded-md bg-slate-100 px-1 text-xs font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200">{g.letter}</span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Shell>
  );
}

function RoomsCard({ card }: { card: Extract<Card, { type: "rooms" }> }) {
  const { t, fmt } = useI18n();
  return (
    <Shell icon={Navigation} title={t.cards.rooms}>
      <ul className="space-y-3">
        {card.items.map((r) => (
          <li key={r.code} className="flex gap-3">
            <div className="flex h-12 min-w-12 shrink-0 items-center justify-center rounded-lg bg-indigo-600 px-2 text-center text-sm font-bold leading-tight text-white">
              {r.code.length > 5 ? <MapPin className="h-5 w-5" /> : r.code}
            </div>
            <div className="min-w-0">
              <div className="text-[15px] font-medium text-slate-900 dark:text-white">{r.code.length > 5 ? r.code : `${t.cards.room} ${r.code}`}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {r.building}
                {r.floor !== null && r.floor !== undefined ? ` · ${r.floor === 0 ? t.cards.basement : fmt(t.cards.floor, { n: r.floor })}` : ""}
              </div>
              {r.description ? <p className="mt-1 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">{r.description}</p> : null}
              {r.mapUrl ? (
                <a href={r.mapUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                  {t.cards.map} <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

function FinanceCard({ card }: { card: Extract<Card, { type: "finance" }> }) {
  const { t } = useI18n();
  const d = useDate();
  const f = card.data;
  if (f.paymentType === "grant") {
    return (
      <Shell icon={Wallet} title={t.cards.finance}>
        <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200"><CircleCheck className="h-4 w-4 text-emerald-500" /> {t.cards.grant}</p>
      </Shell>
    );
  }
  const pct = f.contractAmount > 0 ? Math.min(100, Math.round((f.paidAmount / f.contractAmount) * 100)) : 100;
  return (
    <Shell icon={Wallet} title={t.cards.finance}>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
        <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">{t.cards.contract}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{d.money(f.contractAmount, f.currency)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">{t.cards.paid}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{d.money(f.paidAmount, f.currency)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">{t.cards.debt}</dt>
          <dd className={`mt-0.5 font-semibold tabular-nums ${f.debt > 0 ? "text-amber-600 dark:text-amber-400" : ""}`}>{d.money(f.debt, f.currency)}</dd>
        </div>
      </dl>
      {f.nextDueDate && f.debt > 0 ? (
        <p className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-[13px] text-slate-600 dark:border-white/5 dark:text-slate-300">
          <CalendarDays className="h-4 w-4 text-slate-400" /> {t.cards.nextDue}: <span className="font-medium">{d.day(f.nextDueDate)}</span>
        </p>
      ) : null}
    </Shell>
  );
}

function PlanCard({ card }: { card: Extract<Card, { type: "plan" }> }) {
  const { t, fmt, locale } = useI18n();
  const d = useDate();
  return (
    <section className="overflow-hidden rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white dark:border-indigo-400/20 dark:from-indigo-500/15 dark:to-slate-900/60">
      <div className="flex items-center gap-3 border-b border-indigo-100 px-4 py-3 dark:border-white/5">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-mint-500 text-white shadow-md">
          <CalendarDays className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-semibold">{t.planner.title}</div>
          <div className="text-[12.5px] text-slate-500 dark:text-slate-400">{fmt(t.planner.summary, { n: card.sessions, h: card.hours, e: card.exams.length })}</div>
        </div>
      </div>
      <ul className="divide-y divide-indigo-100/70 px-4 dark:divide-white/5">
        {card.preview.map((p, i) => (
          <li key={i} className="flex items-center gap-3 py-2.5">
            <div className="w-20 shrink-0 text-[12px] text-slate-500">
              <div className="font-medium text-slate-700 first-letter:uppercase dark:text-slate-300">{d.day(p.date).split(",")[0]}</div>
              <div className="font-mono tabular-nums">{p.start}</div>
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-indigo-700 dark:text-indigo-300">{p.courseName}</div>
              <div className="truncate text-[13.5px]">{p.title}</div>
            </div>
          </li>
        ))}
      </ul>
      <Link href="/planner" className="flex items-center justify-between gap-2 border-t border-indigo-100 px-4 py-3 text-[13.5px] font-semibold text-indigo-600 transition hover:bg-indigo-50 dark:border-white/5 dark:text-indigo-300 dark:hover:bg-white/5">
        {t.planner.open}
        <ChevronRight className="h-4 w-4" />
      </Link>
      <span className="sr-only">{locale}</span>
    </section>
  );
}

function AtRiskCard({ card }: { card: Extract<Card, { type: "at_risk" }> }) {
  const { t, fmt } = useI18n();
  return (
    <Shell icon={UsersRound} title={t.cards.atRisk} aside={<span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">{card.items.length}</span>}>
      {card.items.length === 0 ? (
        <p className="flex items-center gap-2 py-1 text-sm text-slate-600 dark:text-slate-300">
          <CircleCheck className="h-4 w-4 text-emerald-500" /> {t.cards.atRiskNone}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-white/5">
          {card.items.map((s) => {
            const unexcused = Math.max(0, s.absences - s.excused);
            const pct = Math.min(100, Math.round((unexcused / Math.max(1, s.maxAbsences)) * 100));
            const critical = s.status === "critical";
            return (
              <li key={`${s.studentName}-${s.groupCode}-${s.courseName}`} className="flex items-center gap-3 py-2.5">
                <span
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${critical ? "bg-gradient-to-br from-red-500 to-rose-600" : "bg-gradient-to-br from-amber-400 to-orange-500"}`}
                >
                  {s.studentName
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join("")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[15px] font-medium text-slate-900 dark:text-white">{s.studentName}</span>
                    <span className={`shrink-0 text-xs font-semibold ${critical ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
                      {critical ? t.cards.limitReached : fmt(t.cards.remaining, { n: s.remainingBeforeLimit })}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {s.groupCode ?? "—"} · {fmt(t.cards.semesterOf, { n: unexcused, limit: s.maxAbsences })}
                    {s.courseName ? ` · ${fmt(t.cards.mostIn, { course: s.courseName })}` : ""}
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                    <div className={`h-full rounded-full ${critical ? "bg-red-500" : "bg-amber-500"}`} style={{ width: `${Math.max(6, pct)}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Shell>
  );
}

export function DataCards({ cards }: { cards: Card[] }) {
  if (!cards.length) return null;
  return (
    <div className="space-y-3">
      {cards.map((c, i) => {
        switch (c.type) {
          case "attendance":
            return <AttendanceCard key={i} card={c} />;
          case "schedule":
            return <ScheduleCard key={i} card={c} />;
          case "current_class":
            return <CurrentClassCard key={i} card={c} />;
          case "homework":
            return <HomeworkCard key={i} card={c} />;
          case "grades":
            return <GradesCard key={i} card={c} />;
          case "rooms":
            return <RoomsCard key={i} card={c} />;
          case "finance":
            return <FinanceCard key={i} card={c} />;
          case "at_risk":
            return <AtRiskCard key={i} card={c} />;
          case "plan":
            return <PlanCard key={i} card={c} />;
          default:
            return null;
        }
      })}
    </div>
  );
}
