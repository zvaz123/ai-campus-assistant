"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, CircleCheck, Clock, Info, LoaderCircle, MapPin, Maximize2, QrCode, RotateCcw, Square, UsersRound, X } from "lucide-react";
import Link from "next/link";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import type { CheckinOverview, CheckinView, ManualMark } from "@/lib/checkin/types";
import { formatDay } from "@/lib/i18n/dates";
import { useI18n } from "@/lib/i18n/provider";
import type { Lesson } from "@/lib/university/types";

const POLL_MS = 2000;

function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");

/** QR-код как SVG (генерируется в браузере). */
function Qr({ value }: { value: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0c1224", light: "#ffffff" } })
      .then((s) => alive && setSvg(s))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [value]);
  return <div className="aspect-square w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Кольцо обратного отсчёта до смены кода. */
function RefreshRing({ fraction }: { fraction: number }) {
  const r = 9;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 -rotate-90" aria-hidden>
      <circle cx="12" cy="12" r={r} fill="none" strokeWidth="3" className="stroke-slate-200 dark:stroke-white/15" />
      <circle cx="12" cy="12" r={r} fill="none" strokeWidth="3" strokeLinecap="round" className="stroke-indigo-500" strokeDasharray={c} strokeDashoffset={c * (1 - fraction)} />
    </svg>
  );
}

function LessonPicker({ overview, onStart, starting }: { overview: CheckinOverview; onStart: (l: Lesson) => void; starting: string | null }) {
  const { t, fmt, locale } = useI18n();
  const isToday = overview.lessonsDate === new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Almaty" }).format(new Date());
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-2xl">
      <div className="mb-6 flex items-center gap-4">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-lg shadow-indigo-600/30">
          <QrCode className="h-7 w-7" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.qr.title}</h1>
          <p className="mt-1 text-[15px] text-slate-600 dark:text-slate-400">
            {overview.lessons.length && !isToday && overview.lessonsDate
              ? fmt(t.qr.otherDay, { date: formatDay(overview.lessonsDate, locale) })
              : overview.lessons.length
                ? t.qr.choose
                : t.qr.noLessons}
          </p>
        </div>
      </div>
      <ul className="space-y-3">
        {overview.lessons.map((l, i) => {
          const key = `${l.period}-${l.group}`;
          return (
            <motion.li key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.06 }}>
              <button
                type="button"
                disabled={Boolean(starting)}
                onClick={() => onStart(l)}
                className="group flex w-full items-center gap-4 rounded-2xl border border-slate-200/80 bg-white/75 p-4 text-left shadow-sm backdrop-blur-md transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-lg disabled:opacity-60 dark:border-white/10 dark:bg-slate-900/55 dark:hover:border-indigo-400/40"
              >
                <div className="w-16 shrink-0 text-center">
                  <div className="font-mono text-lg font-semibold tabular-nums">{l.start}</div>
                  <div className="font-mono text-xs tabular-nums text-slate-400">{l.end}</div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-semibold">{l.courseName}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <UsersRound className="h-3.5 w-3.5" /> {t.qr.group} {l.group}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {t.qr.room} {l.room}
                    </span>
                    {l.lessonType ? <span>{l.lessonType}</span> : null}
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/30">
                  {starting === key ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
                  <span className="hidden sm:inline">{starting === key ? t.qr.starting : t.qr.start}</span>
                </span>
              </button>
            </motion.li>
          );
        })}
      </ul>
    </motion.div>
  );
}

function LiveSession({
  session,
  offset,
  onFinish,
  finishing,
  onMark,
  busyId,
}: {
  session: CheckinView;
  offset: number;
  onFinish: () => void;
  finishing: boolean;
  onMark: (studentId: string, mark: ManualMark) => void;
  busyId: string | null;
}) {
  const { t, fmt } = useI18n();
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), 250);
    return () => clearInterval(id);
  }, [offset]);

  const url = session.token && typeof window !== "undefined" ? `${window.location.origin}/check-in?s=${session.id}&t=${session.token}` : "";
  const refreshLeft = session.refreshAt ? Math.max(0, session.refreshAt - now) : 0;
  const total = session.roster.length;
  const present = session.roster.filter((r) => r.at).sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const missing = session.roster.filter((r) => !r.at);
  const pct = total ? Math.round((present.length / total) * 100) : 0;

  return (
    <div className="grid w-full gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start">
      {/* QR */}
      <motion.section initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="relative mx-auto w-full max-w-[560px]">
        <div aria-hidden className="absolute -inset-6 animate-glow-pulse rounded-[40px] bg-[radial-gradient(circle,rgba(69,112,224,0.35),rgba(82,183,169,0.15)_50%,transparent_72%)] blur-2xl" />
        <div className="relative rounded-[28px] bg-white p-5 shadow-2xl shadow-indigo-900/20 ring-1 ring-slate-200 sm:p-7">
          <AnimatePresence mode="wait">
            <motion.div key={session.token ?? "closed"} initial={{ opacity: 0.4, scale: 0.985 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.25 }}>
              {url ? <Qr value={url} /> : <div className="aspect-square w-full" />}
            </motion.div>
          </AnimatePresence>
          <div className="mt-4 flex items-center justify-between gap-3 text-slate-600">
            <span className="text-[15px] font-semibold text-slate-800">{t.qr.scan}</span>
            <span className="inline-flex items-center gap-2 text-sm tabular-nums">
              <RefreshRing fraction={refreshLeft / 15000} />
              {fmt(t.qr.refresh, { n: Math.ceil(refreshLeft / 1000) })}
            </span>
          </div>
        </div>
      </motion.section>

      {/* Информация и список */}
      <section className="space-y-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-900/55">
          <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{session.courseName}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <UsersRound className="h-4 w-4 text-indigo-500" /> {t.qr.group} {session.groupCode}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-indigo-500" /> {session.start}–{session.end}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-indigo-500" /> {t.qr.room} {session.room}
            </span>
          </div>

          <div className="mt-5 flex items-end justify-between gap-4">
            <div>
              <div className="text-[13px] font-medium uppercase tracking-wider text-slate-500">{t.qr.present}</div>
              <div className="mt-1 text-5xl font-bold tabular-nums tracking-tight">
                <motion.span key={present.length} initial={{ scale: 1.25, color: "#52b7a9" }} animate={{ scale: 1, color: "inherit" }} className="inline-block">
                  {present.length}
                </motion.span>
                {total ? <span className="text-2xl font-semibold text-slate-400"> / {total}</span> : null}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[13px] text-slate-500">{fmt(t.qr.closesIn, { n: mmss(session.closesAt - now) })}</div>
              <button
                type="button"
                onClick={onFinish}
                disabled={finishing}
                className="mt-2 inline-flex h-11 items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
              >
                {finishing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Square className="h-3.5 w-3.5 fill-current" />}
                {t.qr.finish}
              </button>
            </div>
          </div>
          {total ? (
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-mint-400" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
            </div>
          ) : null}
          <p className="mt-3 flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
            <Info className="h-3.5 w-3.5 shrink-0" /> {fmt(t.qr.pairRule, { h: session.hoursPerPair })}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-4 backdrop-blur-md dark:border-white/10 dark:bg-slate-900/55">
            <p className="mb-3 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <CircleCheck className="h-4 w-4" /> {t.qr.present} · {present.length}
            </p>
            {present.length ? (
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {present.map((r) => {
                    const half = r.missed > 0;
                    return (
                      <motion.li key={r.id} layout initial={{ opacity: 0, x: -16, scale: 0.95 }} animate={{ opacity: 1, x: 0, scale: 1 }} className="flex items-center gap-2.5">
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${half ? "bg-gradient-to-br from-amber-400 to-orange-500" : "bg-gradient-to-br from-emerald-400 to-teal-600"}`}
                        >
                          {initials(r.name)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-medium">{r.name}</span>
                          <span className="block font-mono text-[10.5px] tabular-nums text-slate-400">
                            {new Date(r.at!).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                            {r.manual ? ` · ${t.qr.manual}` : ""}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => onMark(r.id, half ? "present" : "half")}
                          aria-pressed={half}
                          title={half ? t.qr.fullHint : t.qr.halfHint}
                          className={`inline-flex h-8 shrink-0 items-center rounded-lg px-2 text-[12px] font-semibold transition disabled:opacity-50 ${
                            half
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300"
                              : "border border-slate-200 text-slate-500 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 dark:border-white/10 dark:text-slate-400 dark:hover:bg-amber-500/10"
                          }`}
                        >
                          {t.qr.half}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => onMark(r.id, "absent")}
                          aria-label={t.qr.markAbsent}
                          title={t.qr.markAbsent}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-500/10 dark:hover:text-red-300"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            ) : (
              <p className="text-[13px] text-slate-500">{t.qr.empty}</p>
            )}
          </div>
          {missing.length ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-4 backdrop-blur-md dark:border-white/10 dark:bg-slate-900/55">
              <p className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                {t.qr.missing} · {missing.length}
              </p>
              <ul className="space-y-2">
                {missing.map((r) => (
                  <li key={r.id} className="group flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-600 opacity-70 dark:bg-white/10 dark:text-slate-300">{initials(r.name)}</span>
                    <span className="min-w-0 flex-1 truncate text-[14px] opacity-70">{r.name}</span>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => onMark(r.id, "present")}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[12px] font-medium text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 dark:border-white/10 dark:text-slate-300 dark:hover:border-emerald-400/40 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
                    >
                      <Check className="h-3.5 w-3.5" /> {t.qr.markPresent}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function Finished({ session, onAgain }: { session: CheckinView; onAgain: () => void }) {
  const { t, fmt } = useI18n();
  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/80 p-8 text-center shadow-xl backdrop-blur-md dark:border-white/10 dark:bg-slate-900/60">
      <motion.span
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 14 }}
        className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-lg shadow-emerald-500/30"
      >
        <Check className="h-8 w-8" strokeWidth={3} />
      </motion.span>
      <h1 className="mt-5 text-2xl font-bold tracking-tight">{t.qr.finished}</h1>
      <p className="mt-1 text-[15px] font-medium">
        {session.courseName} · {session.groupCode}
      </p>
      <p className="mt-3 text-[14px] text-slate-600 dark:text-slate-400">{fmt(t.qr.finishedText, { n: session.present, total: session.roster.length || session.present, h: session.hoursPerPair })}</p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <button type="button" onClick={onAgain} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 px-5 text-sm font-semibold text-white shadow-md shadow-indigo-600/30">
          <RotateCcw className="h-4 w-4" /> {t.qr.again}
        </button>
        <Link href="/chat" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
          {t.qr.back}
        </Link>
      </div>
    </motion.div>
  );
}

export function TeacherCheckin() {
  const { t } = useI18n();
  const [overview, setOverview] = useState<CheckinOverview | null>(null);
  const [session, setSession] = useState<CheckinView | null>(null);
  const [offset, setOffset] = useState(0);
  const [starting, setStarting] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const apply = useCallback((v: CheckinView) => {
    setSession(v);
    setOffset(v.serverNow - Date.now());
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/checkin/session", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as CheckinOverview;
      setOverview(data);
      if (data.active) apply(data.active);
      setError(false);
    } catch {
      setError(true);
    }
  }, [apply]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Живое обновление: новый код и список отметившихся
  const activeId = session && !session.closed ? session.id : null;
  useEffect(() => {
    if (!activeId) return;
    const tick = async () => {
      try {
        const res = await fetch(`/api/checkin/session?id=${activeId}`, { cache: "no-store" });
        if (res.ok) apply((await res.json()) as CheckinView);
      } catch {
        /* сеть мигнула — следующий опрос */
      }
    };
    pollRef.current = setInterval(tick, POLL_MS);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [activeId, apply]);

  async function start(l: Lesson) {
    setStarting(`${l.period}-${l.group}`);
    try {
      const res = await fetch("/api/checkin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: l.date, period: l.period, group: l.group }),
      });
      if (!res.ok) throw new Error();
      apply((await res.json()) as CheckinView);
    } catch {
      setError(true);
    } finally {
      setStarting(null);
    }
  }

  const [busyId, setBusyId] = useState<string | null>(null);
  async function mark(studentId: string, m: ManualMark) {
    if (!session) return;
    setBusyId(studentId);
    try {
      const res = await fetch("/api/checkin/session", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: session.id, studentId, mark: m }),
      });
      if (res.ok) apply((await res.json()) as CheckinView);
    } finally {
      setBusyId(null);
    }
  }

  async function finish() {
    if (!session) return;
    setFinishing(true);
    try {
      const res = await fetch(`/api/checkin/session?id=${session.id}`, { method: "DELETE" });
      if (res.ok) apply((await res.json()) as CheckinView);
    } finally {
      setFinishing(false);
    }
  }

  function again() {
    setSession(null);
    loadOverview();
  }

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[20%] h-[560px] w-[560px] animate-aurora rounded-full bg-indigo-400/25 blur-[110px] dark:bg-indigo-600/25" />
        <div className="absolute -right-[10%] bottom-[-10%] h-[480px] w-[480px] animate-aurora-slow rounded-full bg-mint-300/25 blur-[110px] dark:bg-mint-400/10" />
        <div className="bg-grid absolute inset-0" />
      </div>

      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-200/70 bg-white/60 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/50 sm:px-6">
        <Link href="/chat" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t.qr.back}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle={t.qr.title} />
        </div>
        {session && !session.closed ? (
          <button
            type="button"
            onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
            className="hidden h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5 sm:inline-flex"
          >
            <Maximize2 className="h-4 w-4" /> {t.qr.fullscreen}
          </button>
        ) : null}
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-8 sm:px-8 lg:items-center">
        {error && !overview ? (
          <p className="text-slate-500">{t.qr.loadError}</p>
        ) : !overview && !session ? (
          <LoaderCircle className="mt-20 h-8 w-8 animate-spin text-indigo-500" />
        ) : session && session.closed ? (
          <Finished session={session} onAgain={again} />
        ) : session ? (
          <LiveSession session={session} offset={offset} onFinish={finish} finishing={finishing} onMark={mark} busyId={busyId} />
        ) : overview ? (
          <LessonPicker overview={overview} onStart={start} starting={starting} />
        ) : null}
      </main>
    </div>
  );
}

