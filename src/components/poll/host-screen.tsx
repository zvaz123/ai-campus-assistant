"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Flag, LoaderCircle, Maximize2, Plus, Presentation, ShieldAlert, Timer, Trash2, Trophy, Users } from "lucide-react";
import Link from "next/link";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { Crystal, Facets, facetsFor, FACETS_TOTAL } from "@/components/crystal";
import { ThemeToggle } from "@/components/theme-toggle";
import { LangPicker } from "@/components/lang-picker";
import { isLocale, type Locale } from "@/lib/i18n/locales";
import { useI18n } from "@/lib/i18n/provider";
import { Countdown, useDeadline } from "./countdown";
import { DEFAULT_TIME, LETTERS, OPTION_STYLE, TIME_CHOICES } from "./options";

export const IMPORT_KEY = "campus_live_import";

interface DraftQ {
  question: string;
  options: string[];
  answer: number | null;
  time: number;
}

interface HostView {
  code: string;
  title: string;
  current: number;
  total: number;
  revealed: boolean;
  finished: boolean;
  strict: boolean;
  graded: boolean;
  participants: string[];
  question: { question: string; options: string[]; answer: number | null; time: number } | null;
  remainingMs: number;
  counts: number[];
  answered: number;
  leaderboard: { name: string; score: number; gain: number; correct: number; leaves: number }[];
  leavers: { name: string; n: number }[];
  summary: { question: string; answered: number; correct: number | null }[];
}

const emptyQ = (time = DEFAULT_TIME): DraftQ => ({ question: "", options: ["", "", "", ""], answer: 0, time });

function Qr({ value, size = 220 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0c1224", light: "#ffffff" } })
      .then(setSvg)
      .catch(() => {});
  }, [value]);
  return <div style={{ width: size, height: size }} className="[&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}

function Editor({ onStart, busy }: { onStart: (title: string, qs: DraftQ[], strict: boolean, lang: Locale) => void; busy: boolean }) {
  const { t, locale } = useI18n();
  const [lang, setLang] = useState<Locale>(locale);
  const [title, setTitle] = useState("");
  const [qs, setQs] = useState<DraftQ[]>([emptyQ()]);
  const [imported, setImported] = useState(false);
  const [strict, setStrict] = useState(true);
  const { fmt } = useI18n();

  // вопросы из ИИ-генератора тестов
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(IMPORT_KEY);
      if (!raw) return;
      sessionStorage.removeItem(IMPORT_KEY);
      const d = JSON.parse(raw) as { title?: string; lang?: string; questions: { question: string; options: string[]; answer: number }[] };
      if (Array.isArray(d.questions) && d.questions.length) {
        setTitle(d.title ?? "");
        setQs(d.questions.slice(0, 30).map((q) => ({ question: q.question, options: [...q.options, "", "", "", ""].slice(0, 4), answer: q.answer, time: DEFAULT_TIME })));
        if (isLocale(d.lang)) setLang(d.lang);
        setImported(true);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const set = (i: number, patch: Partial<DraftQ>) => setQs((list) => list.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const valid = qs.filter((q) => q.question.trim() && q.options.filter((o) => o.trim()).length >= 2);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="flex items-center gap-4">
        <span className="gem inline-flex h-16 w-16 shrink-0 items-center justify-center text-white">
          <Presentation className="h-7 w-7" />
        </span>
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{t.live.title}</h1>
          <p className="mt-1 text-sm leading-snug text-slate-600 dark:text-slate-400">{t.live.intro}</p>
        </div>
      </div>

      {imported ? <p className="mt-5 rounded-xl bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">{t.live.imported}</p> : null}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <LangPicker value={lang} onChange={setLang} label={t.live.lang} />
        <span className="text-xs text-slate-600 dark:text-slate-400">{t.live.langHint}</span>
      </div>

      <input
        value={title}
        onChange={(e) => setTitle(e.target.value.slice(0, 120))}
        placeholder={t.live.titlePlaceholder}
        className="mt-3 h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-base font-semibold outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900"
      />

      <ol className="mt-4 space-y-3">
        {qs.map((q, i) => (
          <li key={i} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/55">
            <div className="flex items-center gap-2">
              <span className="font-bold text-indigo-600 dark:text-indigo-300">{i + 1}.</span>
              <input
                value={q.question}
                onChange={(e) => set(i, { question: e.target.value.slice(0, 400) })}
                placeholder={t.live.questionPlaceholder}
                className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={() => setQs((l) => (l.length > 1 ? l.filter((_, j) => j !== i) : l))}
                aria-label={t.chat.remove}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {q.options.map((o, j) => (
                <label key={j} className="flex items-center gap-2">
                  <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white ${OPTION_STYLE[j].bg}`}>{OPTION_STYLE[j].shape}</span>
                  <input
                    value={o}
                    onChange={(e) => set(i, { options: q.options.map((x, k) => (k === j ? e.target.value.slice(0, 200) : x)) })}
                    placeholder={`${t.live.option} ${LETTERS[j]}`}
                    className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => set(i, { answer: q.answer === j ? null : j })}
                    title={t.live.markCorrect}
                    aria-pressed={q.answer === j}
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
                      q.answer === j ? "border-emerald-700 bg-emerald-700 text-white" : "border-slate-200 text-slate-300 hover:text-emerald-500 dark:border-white/10"
                    }`}
                  >
                    <Check className="h-4 w-4" />
                  </button>
                </label>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <Timer className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              <span className="mr-1 text-xs font-medium text-slate-600 dark:text-slate-400">{t.live.timeLabel}:</span>
              {TIME_CHOICES.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => set(i, { time: sec })}
                  aria-pressed={q.time === sec}
                  className={`h-8 rounded-lg px-2.5 text-xs font-semibold tabular-nums transition ${
                    q.time === sec ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                  }`}
                >
                  {fmt(t.live.sec, { n: sec })}
                </button>
              ))}
              {qs.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setQs((l) => l.map((x) => ({ ...x, time: q.time })))}
                  className="ml-1 h-8 rounded-lg px-2 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
                >
                  {t.live.applyAll}
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ol>

      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200/80 bg-white/75 p-4 dark:border-white/10 dark:bg-slate-900/55">
        <input type="checkbox" checked={strict} onChange={(e) => setStrict(e.target.checked)} className="mt-1 h-4 w-4 accent-indigo-600" />
        <span>
          <span className="flex items-center gap-1.5 font-semibold">
            <ShieldAlert className="h-4 w-4 text-indigo-500" /> {t.live.strict}
          </span>
          <span className="mt-0.5 block text-xs leading-snug text-slate-600 dark:text-slate-400">{t.live.strictHint}</span>
        </span>
      </label>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setQs((l) => [...l, emptyQ(l[l.length - 1]?.time ?? DEFAULT_TIME)])} className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
          <Plus className="h-4 w-4" /> {t.live.addQuestion}
        </button>
        <Link href={`/quiz-gen?lang=${lang}`} className="inline-flex h-11 items-center gap-2 rounded-xl border border-indigo-200 px-4 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-400/30 dark:text-indigo-300 dark:hover:bg-indigo-500/10">
          {t.live.fromAi}
        </Link>
        <button
          type="button"
          disabled={!valid.length || busy}
          onClick={() =>
            onStart(
              title,
              valid.map((q) => {
                const opts = q.options.map((o) => o.trim()).filter(Boolean);
                return { question: q.question.trim(), options: opts, answer: q.answer !== null && q.answer < opts.length && q.options[q.answer]?.trim() ? q.answer : null, time: q.time };
              }),
              strict,
              lang,
            )
          }
          className="ml-auto inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Presentation className="h-4 w-4" />} {t.live.start}
        </button>
      </div>
    </div>
  );
}

function Board({ v, title }: { v: HostView; title: string }) {
  const { fmt, t } = useI18n();
  return (
    <ol className="space-y-2">
      <AnimatePresence initial>
        {v.leaderboard.map((l, i) => (
          <motion.li
            key={l.name + i}
            layout
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.08 * i }}
            className={`flex items-center gap-4 rounded-2xl p-4 text-lg font-semibold shadow-sm ${
              i === 0 ? "bg-indigo-600 text-white" : "bg-white/80 dark:bg-slate-900/60"
            }`}
          >
            <span className="w-8 text-center text-2xl">{["🥇", "🥈", "🥉"][i] ?? i + 1}</span>
            <span className="min-w-0 flex-1 truncate">
              {l.name}
              {v.strict && l.leaves ? (
                <span title={t.live.leavers} className="ml-2 inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 align-middle text-xs font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-200">
                  <EyeOff className="h-3 w-3" /> {l.leaves}
                </span>
              ) : null}
            </span>
            {!v.finished && l.gain ? <span className={`text-base tabular-nums ${i === 0 ? "text-white/90" : "text-emerald-600 dark:text-emerald-300"}`}>{fmt(t.live.gain, { n: l.gain })}</span> : null}
            <span className="w-24 text-right tabular-nums">{l.score}</span>
          </motion.li>
        ))}
      </AnimatePresence>
      {!v.leaderboard.length ? <li className="text-slate-600 dark:text-slate-400">{title}</li> : null}
    </ol>
  );
}

function Leavers({ v }: { v: HostView }) {
  const { t } = useI18n();
  if (!v.strict || !v.leavers.length) return null;
  return (
    <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50/80 p-3 dark:border-rose-400/30 dark:bg-rose-500/10">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-rose-700 dark:text-rose-200">
        <EyeOff className="h-4 w-4" /> {t.live.leavers}: {v.leavers.length}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {v.leavers.map((l, i) => (
          <span key={l.name + i} className="rounded-full bg-white px-2.5 py-0.5 text-sm font-medium text-rose-800 dark:bg-rose-500/20 dark:text-rose-100">
            {l.name} ×{l.n}
          </span>
        ))}
      </div>
    </div>
  );
}

function Live({ v, onOp, busy, boardFor, onBoard }: { v: HostView; onOp: (op: "next" | "reveal" | "finish") => void; busy: boolean; boardFor: number | null; onBoard: () => void }) {
  const { t, fmt } = useI18n();
  const joinUrl = typeof window !== "undefined" ? `${window.location.origin}/poll/${v.code}` : "";
  const host = typeof window !== "undefined" ? window.location.host : "";
  const max = Math.max(1, ...v.counts);
  const left = useDeadline(v.current >= 0 && !v.revealed && !v.finished ? v.current : null, v.remainingMs);

  if (v.finished) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto w-full max-w-3xl">
        <div className="relative isolate overflow-hidden rounded-3xl px-6 py-12 text-white sm:px-10">
          <Facets className="-z-10" />
          <Crystal lit={FACETS_TOTAL} className="absolute right-3 top-1/2 h-40 w-28 -translate-y-1/2 sm:right-10 sm:h-44" />
          <h1 className="max-w-[60%] text-4xl font-extrabold">{t.live.results}</h1>
          <p className="mt-3 max-w-[60%] truncate text-2xl font-bold text-mint-300">{v.leaderboard[0]?.name ?? "\u00a0"}</p>
        </div>
        {v.leaderboard.length ? (
          <div className="mt-6">
            <Board v={v} title="" />
          </div>
        ) : null}
        <ul className="mt-6 space-y-2">
          {v.summary.map((s, i) => (
            <li key={i} className="flex items-center gap-3 rounded-xl bg-white/70 px-3 py-2 text-sm dark:bg-slate-900/50">
              <span className="font-bold text-indigo-600 dark:text-indigo-300">{i + 1}.</span>
              <span className="min-w-0 flex-1 truncate">{s.question}</span>
              <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-400">
                {s.correct === null ? fmt(t.live.answeredN, { n: s.answered }) : fmt(t.live.correctOf, { n: s.correct, total: s.answered })}
              </span>
            </li>
          ))}
        </ul>
        <Leavers v={v} />
        <button type="button" onClick={() => location.reload()} className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white">
          <Plus className="h-4 w-4" /> {t.live.newPoll}
        </button>
      </motion.div>
    );
  }

  if (v.current < 0) {
    return (
      <div className="dark relative isolate mx-auto grid w-full max-w-6xl items-center gap-8 overflow-hidden rounded-3xl p-6 text-white sm:p-10 lg:grid-cols-[auto_1fr_auto]">
        <Facets className="-z-10" />
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto rounded-[28px] bg-white p-5 shadow-2xl ring-1 ring-slate-200">
          <Qr value={joinUrl} size={300} />
        </motion.div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.live.join}</p>
          <p className="mt-1 text-xl text-slate-600 dark:text-slate-300">
            {host}/poll · {t.live.code}
          </p>
          <p className="mt-1 font-mono text-7xl font-bold tracking-[0.15em] text-indigo-600 dark:text-indigo-300">{v.code}</p>
          <p className="mt-6 flex items-center gap-2 text-2xl font-bold">
            <Users className="h-7 w-7 text-indigo-500" /> {fmt(t.live.joined, { n: v.participants.length })}
          </p>
          <div className="mt-3 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
            <AnimatePresence>
              {v.participants.map((n, i) => (
                <motion.span key={n + i} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} className="rounded-full bg-indigo-100 px-3 py-1 text-sm font-semibold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200">
                  {n}
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
          {v.strict ? (
            <p className="mt-4 flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400">
              <ShieldAlert className="h-4 w-4 text-indigo-500" /> {t.live.strict}
            </p>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => onOp("next")}
            className="mt-8 inline-flex h-14 items-center gap-2 rounded-2xl bg-indigo-600 px-8 text-lg font-bold text-white disabled:opacity-60"
          >
            {t.live.go} <ArrowRight className="h-5 w-5" />
          </button>
        </div>
        {/* каждый вошедший добавляет кристаллу две грани */}
        <Crystal lit={v.participants.length * 2} turn={v.participants.length} className="mx-auto h-72 w-48 lg:h-[26rem] lg:w-64" />
      </div>
    );
  }

  const last = v.current + 1 >= v.total;
  const nextBtn = (
    <button type="button" disabled={busy} onClick={() => onOp("next")} className="inline-flex h-12 items-center gap-2 rounded-xl bg-indigo-600 px-5 font-semibold text-white shadow-md disabled:opacity-60">
      {last ? <Flag className="h-5 w-5" /> : <ArrowRight className="h-5 w-5" />}
      {last ? t.live.finish : t.live.next}
    </button>
  );

  // рейтинг после вопроса
  if (boardFor === v.current && v.revealed) {
    return (
      <motion.div key={`board-${v.current}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-3xl">
        <h1 className="flex items-center gap-3 text-3xl font-bold">
          <Trophy className="h-8 w-8 text-amber-500" /> {fmt(t.live.leaderboard, { n: v.current + 1 })}
        </h1>
        <div className="mt-6">
          <Board v={v} title="" />
        </div>
        <Leavers v={v} />
        <div className="mt-6 flex justify-end">{nextBtn}</div>
      </motion.div>
    );
  }

  const q = v.question!;
  const timeUp = !v.revealed && left <= 0;
  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{fmt(t.live.questionN, { n: v.current + 1, total: v.total })}</p>
          <motion.h1 key={v.current} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-2 text-3xl font-bold leading-tight sm:text-4xl">
            {q.question}
          </motion.h1>
        </div>
        <div className="flex shrink-0 items-start gap-4">
          <div className="relative hidden h-32 w-24 overflow-hidden rounded-2xl bg-navy ring-1 ring-white/10 sm:block">
            <Crystal lit={facetsFor(v.answered, v.participants.length)} turn={v.answered} className="absolute left-1.5 top-1.5 h-[116px] w-[84px]" />
          </div>
          {!v.revealed ? <Countdown leftMs={left} totalSec={q.time} size={96} /> : null}
          <div className="hidden flex-col items-center rounded-2xl bg-white p-2 shadow-lg ring-1 ring-slate-200 sm:flex">
            <Qr value={joinUrl} size={96} />
            <span className="mt-1 font-mono text-sm font-bold text-slate-800">{v.code}</span>
          </div>
        </div>
      </div>

      <div className="mt-8 space-y-3">
        {q.options.map((o, i) => {
          const st = OPTION_STYLE[i];
          const n = v.counts[i] ?? 0;
          const correct = v.revealed && q.answer === i;
          const dim = v.revealed && q.answer !== null && q.answer !== i;
          return (
            <div key={i} className={`relative overflow-hidden rounded-2xl border-2 transition ${correct ? "border-emerald-400" : "border-transparent"} ${dim ? "opacity-45" : ""}`}>
              <div className="absolute inset-0 bg-slate-100 dark:bg-white/5" />
              <motion.div className={`absolute inset-y-0 left-0 ${st.bar} opacity-90`} initial={{ width: 0 }} animate={{ width: `${(n / max) * 100}%` }} transition={{ type: "spring", stiffness: 90, damping: 18 }} />
              <div className="relative flex items-center gap-4 px-4 py-4">
                <span className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white shadow ${st.bg}`}>{st.shape}</span>
                <span className="min-w-0 flex-1 text-xl font-semibold">{o}</span>
                {correct ? <Check className="h-7 w-7 shrink-0 text-emerald-600 dark:text-emerald-300" strokeWidth={3} /> : null}
                <motion.span key={n} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className="w-12 shrink-0 text-right text-2xl font-bold tabular-nums">
                  {n}
                </motion.span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <span className="mr-auto text-lg font-semibold text-slate-600 dark:text-slate-300">
          {timeUp ? <span className="text-rose-600 dark:text-rose-300">{t.live.timeUp} · </span> : null}
          {fmt(t.live.answered, { n: v.answered, total: v.participants.length })}
        </span>
        {!v.revealed && q.answer !== null ? (
          <button type="button" disabled={busy} onClick={() => onOp("reveal")} className="inline-flex h-12 items-center gap-2 rounded-xl bg-emerald-700 px-5 font-semibold text-white shadow-md disabled:opacity-60">
            <Eye className="h-5 w-5" /> {t.live.reveal}
          </button>
        ) : null}
        {v.revealed && v.graded ? (
          <button type="button" disabled={busy} onClick={onBoard} className="inline-flex h-12 items-center gap-2 rounded-xl bg-indigo-600 px-5 font-semibold text-white shadow-md disabled:opacity-60">
            <Trophy className="h-5 w-5" /> {t.live.showBoard}
          </button>
        ) : (
          nextBtn
        )}
      </div>
      <Leavers v={v} />
    </div>
  );
}

export function LiveHost() {
  const { t } = useI18n();
  const [view, setView] = useState<HostView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [boardFor, setBoardFor] = useState<number | null>(null);
  const autoRevealed = useRef(-1);

  async function start(title: string, questions: DraftQ[], strict: boolean, lang: Locale) {
    setBusy(true);
    setError(false);
    try {
      const res = await fetch("/api/poll", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, questions, strict, lang }) });
      if (!res.ok) throw new Error();
      setView(await res.json());
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const op = useCallback(
    async (o: "next" | "reveal" | "finish") => {
      if (!view) return;
      setBusy(true);
      try {
        const res = await fetch(`/api/poll/${view.code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: o }) });
        if (res.ok) setView(await res.json());
      } finally {
        setBusy(false);
      }
    },
    [view],
  );

  // живое обновление: участники и ответы
  const code = view && !view.finished ? view.code : null;
  useEffect(() => {
    if (!code) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch(`/api/poll/${code}?host=1`, { cache: "no-store" });
        if (res.ok) setView(await res.json());
      } catch {
        /* следующий опрос */
      }
    }, 1000);
    return () => clearInterval(id);
  }, [code]);

  // время вышло или ответили все — показываем правильный ответ автоматически
  const open = view && view.current >= 0 && !view.revealed && !view.finished ? view : null;
  const everyone = open ? open.participants.length > 0 && open.answered >= open.participants.length : false;
  useEffect(() => {
    if (!open || busy || autoRevealed.current === open.current) return;
    // сервер присылает остаток времени каждую секунду — по нему и закрываем вопрос
    if (open.remainingMs > 0 && !everyone) return;
    autoRevealed.current = open.current;
    op("reveal");
  }, [open, busy, everyone, op]);

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden stone bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-200/70 bg-white/60 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/50 sm:px-6">
        <Link href="/chat" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t.gpa.back}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle={view?.title || t.live.title} />
        </div>
        {view ? (
          <button type="button" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})} className="hidden h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5 sm:inline-flex">
            <Maximize2 className="h-4 w-4" /> {t.qr.fullscreen}
          </button>
        ) : null}
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-8 sm:px-8 lg:items-center">
        {error ? <p className="text-red-600">{t.live.error}</p> : null}
        {view ? <Live v={view} onOp={op} busy={busy} boardFor={boardFor} onBoard={() => setBoardFor(view.current)} /> : <Editor onStart={start} busy={busy} />}
      </main>
    </div>
  );
}
