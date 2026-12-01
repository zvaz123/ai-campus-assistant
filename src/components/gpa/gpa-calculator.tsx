"use client";

import { motion } from "framer-motion";
import { ArrowLeft, Calculator, Info, LoaderCircle, Target, TrendingUp, TriangleAlert } from "lucide-react";
import { forecastGrade, type CourseContext } from "@/lib/forecast";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { admissionRating, examNeeded, finalScore, letterFor, round1, TARGETS, weightedGpa, type LetterGrade } from "@/lib/grading";
import { useI18n } from "@/lib/i18n/provider";
import type { GradeRecord } from "@/lib/university/types";

interface Row {
  courseName: string;
  credits: number | null;
  rk1: string;
  rk2: string;
  rk2Official: boolean;
  target: string;
}

const num = (v: string): number | null => {
  if (v.trim() === "") return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
};

const LETTER_TONE: Record<string, string> = {
  A: "from-emerald-400 to-teal-600",
  B: "from-indigo-400 to-indigo-600",
  C: "from-amber-400 to-orange-500",
  D: "from-orange-400 to-red-500",
  F: "from-red-500 to-rose-700",
};
const tone = (letter: string) => LETTER_TONE[letter[0]] ?? LETTER_TONE.F;

function Score({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</span>
      <input
        inputMode="decimal"
        value={value}
        placeholder={hint ? "—" : ""}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, "").slice(0, 5))}
        title={hint}
        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-center font-mono text-[15px] font-semibold tabular-nums outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900"
      />
    </label>
  );
}

function GpaTile({ label, hint, value, accent }: { label: string; hint: string; value: number | null; accent?: boolean }) {
  return (
    <div
      className={`rounded-2xl border p-4 shadow-sm backdrop-blur-md ${
        accent
          ? "border-indigo-400/30 bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-indigo-600/25"
          : "border-slate-200/80 bg-white/75 dark:border-white/10 dark:bg-slate-900/55"
      }`}
    >
      <div className={`text-[12px] font-semibold uppercase tracking-wider ${accent ? "text-indigo-100" : "text-slate-500"}`}>{label}</div>
      <motion.div key={value ?? "—"} initial={{ scale: 1.15, opacity: 0.5 }} animate={{ scale: 1, opacity: 1 }} className="mt-1 text-4xl font-bold tabular-nums tracking-tight">
        {value === null ? "—" : value.toFixed(2)}
      </motion.div>
      <div className={`mt-1 text-[12.5px] ${accent ? "text-indigo-100" : "text-slate-500 dark:text-slate-400"}`}>{hint}</div>
    </div>
  );
}

export function GpaCalculator() {
  const { t, fmt } = useI18n();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [context, setContext] = useState<Record<string, CourseContext>>({});
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch("/api/grades", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { items: GradeRecord[]; context?: Record<string, CourseContext> }) => {
        setContext(d.context ?? {});
        return d;
      })
      .then((d: { items: GradeRecord[] }) =>
        setRows(
          d.items.map((g) => {
            const adm = admissionRating(g.rk1, g.rk2);
            // цель по умолчанию — на ступень выше текущего уровня (если это достижимо)
            const cur = adm === null ? TARGETS[TARGETS.length - 1] : letterFor(adm);
            const idx = Math.max(0, TARGETS.findIndex((x) => x.letter === cur.letter) - 1);
            return {
              courseName: g.courseName,
              credits: g.credits ?? null,
              rk1: g.rk1 === null || g.rk1 === undefined ? "" : String(g.rk1),
              rk2: g.rk2 === null || g.rk2 === undefined ? "" : String(g.rk2),
              rk2Official: g.rk2 !== null && g.rk2 !== undefined,
              target: (TARGETS[idx] ?? TARGETS[0]).letter,
            };
          }),
        ),
      )
      .catch(() => setError(true));
  }, []);

  const update = (i: number, patch: Partial<Row>) => setRows((r) => (r ? r.map((x, j) => (j === i ? { ...x, ...patch } : x)) : r));

  const computed = useMemo(
    () =>
      (rows ?? []).map((r) => {
        const adm = admissionRating(num(r.rk1), num(r.rk2));
        const target = TARGETS.find((x) => x.letter === r.target) ?? TARGETS[0];
        const need = adm === null ? null : examNeeded(adm, target);
        // итог при выбранной цели (или лучший возможный, если цель недостижима)
        const final =
          adm === null || !need || need.kind === "not_admitted"
            ? null
            : need.kind === "impossible"
              ? need.bestScore
              : finalScore(adm, need.exam);
        // прогноз «если всё пойдёт так же» — по введённым РК, пропускам и заданиям предмета
        const ctx = context[r.courseName] ?? { absences: 0, held: 0, submitted: 0, pending: 0, overdue: 0 };
        const forecast = forecastGrade({ ...ctx, rk1: num(r.rk1), rk2: num(r.rk2) });
        return { adm, target, need, final, forecast };
      }),
    [rows, context],
  );

  const trendGpa = useMemo(() => {
    const items = (rows ?? [])
      .map((r, i) => ({ credits: r.credits, f: computed[i]?.forecast }))
      .filter((x) => x.f)
      .map((x) => ({ credits: x.credits, gpa: x.f!.letter.gpa }));
    return weightedGpa(items);
  }, [rows, computed]);

  const currentGpa = useMemo(() => {
    const items = (rows ?? [])
      .map((r, i) => ({ credits: r.credits, adm: computed[i]?.adm }))
      .filter((x): x is { credits: number | null; adm: number } => typeof x.adm === "number")
      .map((x) => ({ credits: x.credits, gpa: letterFor(x.adm).gpa }));
    return weightedGpa(items);
  }, [rows, computed]);

  const forecastGpa = useMemo(() => {
    const items = (rows ?? [])
      .map((r, i) => ({ credits: r.credits, final: computed[i]?.final }))
      .filter((x): x is { credits: number | null; final: number } => typeof x.final === "number")
      .map((x) => ({ credits: x.credits, gpa: letterFor(x.final).gpa }));
    return weightedGpa(items);
  }, [rows, computed]);

  const setAll = (letter: string) => setRows((r) => (r ? r.map((x) => ({ ...x, target: letter })) : r));

  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[15%] h-[520px] w-[520px] animate-aurora rounded-full bg-indigo-400/25 blur-[110px] dark:bg-indigo-600/25" />
        <div className="absolute -right-[10%] top-[30%] h-[420px] w-[420px] animate-aurora-slow rounded-full bg-mint-300/25 blur-[110px] dark:bg-mint-400/10" />
        <div className="bg-grid absolute inset-0" />
      </div>

      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/60 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/50 sm:px-6">
        <Link href="/chat" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t.gpa.back}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle={t.gpa.title} />
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-4">
          <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-mint-500 text-white shadow-lg shadow-indigo-600/30">
            <Calculator className="h-7 w-7" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.gpa.title}</h1>
            <p className="mt-1 text-[14px] leading-snug text-slate-600 dark:text-slate-400">{t.gpa.intro}</p>
          </div>
        </div>

        {error ? (
          <p className="mt-10 text-slate-500">{t.gpa.loadError}</p>
        ) : !rows ? (
          <LoaderCircle className="mx-auto mt-16 h-8 w-8 animate-spin text-indigo-500" />
        ) : !rows.length ? (
          <p className="mt-10 text-slate-500">{t.gpa.empty}</p>
        ) : (
          <>
            <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <GpaTile label={t.gpa.current} hint={t.gpa.currentHint} value={currentGpa} />
              <GpaTile label={t.gpa.trend} hint={t.gpa.trendHint} value={trendGpa} />
              <GpaTile label={t.gpa.forecast} hint={t.gpa.forecastHint} value={forecastGpa} accent />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              <span className="mr-1 inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-slate-500">
                <Target className="h-3.5 w-3.5" /> {t.gpa.setAll}
              </span>
              {["A", "A-", "B+", "B", "C+", "C", "D"].map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setAll(l)}
                  className="h-9 min-w-11 rounded-lg border border-slate-200 bg-white/70 px-2.5 text-sm font-bold transition hover:border-indigo-300 hover:bg-indigo-50 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-indigo-500/10"
                >
                  {l}
                </button>
              ))}
            </div>

            <ul className="mt-4 space-y-3">
              {rows.map((r, i) => {
                const c = computed[i];
                const need = c.need;
                const finalLetter = c.final === null ? null : letterFor(c.final);
                return (
                  <motion.li
                    key={r.courseName}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04 * i }}
                    className="rounded-2xl border border-slate-200/80 bg-white/75 p-4 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-900/55"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="min-w-0 truncate text-[16px] font-semibold">{r.courseName}</h2>
                      {r.credits ? <span className="shrink-0 text-xs text-slate-500">{fmt(t.gpa.credits, { n: r.credits })}</span> : null}
                    </div>

                    <div className="mt-3 grid grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.3fr)] items-end gap-2 sm:grid-cols-[repeat(3,5.5rem)_minmax(0,1fr)] sm:gap-3">
                      <Score label={t.gpa.rk1} value={r.rk1} onChange={(v) => update(i, { rk1: v })} />
                      <Score label={t.gpa.rk2} value={r.rk2} onChange={(v) => update(i, { rk2: v })} hint={r.rk2Official ? undefined : t.gpa.rk2Hint} />
                      <div>
                        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t.gpa.admission}</span>
                        <div
                          className={`flex h-10 items-center justify-center rounded-lg font-mono text-[15px] font-bold tabular-nums ${
                            c.adm !== null && c.adm < 50 ? "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300" : "bg-slate-100 dark:bg-white/5"
                          }`}
                        >
                          {c.adm ?? "—"}
                        </div>
                      </div>
                      <label className="block min-w-0">
                        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t.gpa.target}</span>
                        <select
                          value={r.target}
                          onChange={(e) => update(i, { target: e.target.value })}
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-[15px] font-bold outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900"
                        >
                          {TARGETS.map((x: LetterGrade) => (
                            <option key={x.letter} value={x.letter}>
                              {x.letter} · {x.min}+ · {x.gpa.toFixed(2)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {!r.rk2Official && r.rk2 === "" ? <p className="mt-1.5 text-[11.5px] text-slate-400">{t.gpa.rk2} — {t.gpa.rk2Hint}</p> : null}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-white/[0.04]">
                      <div className="min-w-0 text-[14px]">
                        {!need ? (
                          <span className="text-slate-500">—</span>
                        ) : need.kind === "not_admitted" ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-red-600 dark:text-red-400">
                            <TriangleAlert className="h-4 w-4" /> {t.gpa.notAdmitted}
                          </span>
                        ) : need.kind === "impossible" ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                            <TriangleAlert className="h-4 w-4" /> {fmt(t.gpa.impossible, { letter: need.best.letter, score: need.bestScore })}
                          </span>
                        ) : (
                          <span>
                            <span className="text-slate-500 dark:text-slate-400">{t.gpa.need}: </span>
                            <motion.span key={need.exam} initial={{ scale: 1.2 }} animate={{ scale: 1 }} className="inline-block font-mono text-lg font-bold tabular-nums text-indigo-600 dark:text-indigo-300">
                              {fmt(t.gpa.needValue, { n: need.exam })}
                            </motion.span>
                            {need.exam === 50 ? <span className="ml-2 text-[12px] text-emerald-600 dark:text-emerald-400">· {t.gpa.safe}</span> : null}
                          </span>
                        )}
                      </div>
                      {finalLetter && c.final !== null ? (
                        <span className="inline-flex items-center gap-2 text-[13px] text-slate-500">
                          {t.gpa.final}: <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">{round1(c.final)}</span>
                          <span className={`inline-flex h-7 min-w-9 items-center justify-center rounded-md bg-gradient-to-br px-1.5 text-[13px] font-bold text-white ${tone(finalLetter.letter)}`}>
                            {finalLetter.letter}
                          </span>
                        </span>
                      ) : null}
                    </div>

                    {c.forecast ? (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1 text-[12.5px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                          <TrendingUp className="h-3.5 w-3.5 text-indigo-500" />
                          {t.gpa.ifSame}:
                          <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">{c.forecast.final}</span>
                          <span className={`inline-flex h-5 min-w-7 items-center justify-center rounded bg-gradient-to-br px-1 text-[11px] font-bold text-white ${tone(c.forecast.letter.letter)}`}>
                            {c.forecast.letter.letter}
                          </span>
                        </span>
                        {c.forecast.factors.map((f) => (
                          <span
                            key={f.key}
                            className={`rounded-md px-1.5 py-0.5 font-medium ${
                              f.points >= 0 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
                            }`}
                          >
                            {t.gpa.factors[f.key]} {f.points > 0 ? "+" : ""}
                            {f.points}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </motion.li>
                );
              })}
            </ul>

            <p className="mt-6 flex items-start gap-2 text-[12.5px] text-slate-500">
              <Info className="mt-0.5 h-4 w-4 shrink-0" /> {t.gpa.note}
            </p>
          </>
        )}
      </main>
    </div>
  );
}
