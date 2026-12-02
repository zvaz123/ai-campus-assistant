"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Copy, Download, FileUp, LoaderCircle, Presentation, Printer, Sparkles, Wand2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import type { AttachmentMeta, AttachmentPayload } from "@/components/chat/types";
import { MAX_PDF_MB, prepareFile } from "@/components/files";
import { LangPicker } from "@/components/lang-picker";
import { ThemeToggle } from "@/components/theme-toggle";
import { isLocale, type Locale } from "@/lib/i18n/locales";
import { useI18n } from "@/lib/i18n/provider";

interface Q {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

const LETTERS = ["A", "B", "C", "D"];

export function QuizGenerator() {
  const { t, fmt, locale } = useI18n();
  const [file, setFile] = useState<{ payload: AttachmentPayload; meta: AttachmentMeta } | null>(null);
  const [text, setText] = useState("");
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState<5 | 10 | 15>(10);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<Q[] | null>(null);
  const [showAnswers, setShowAnswers] = useState(true);
  const [copied, setCopied] = useState(false);
  const [lang, setLang] = useState<Locale>(locale);

  // язык из живого опроса: /quiz-gen?lang=kk
  useEffect(() => {
    const l = new URLSearchParams(location.search).get("lang");
    if (isLocale(l)) setLang(l);
  }, []);
  const picker = useRef<HTMLInputElement>(null);

  async function pick(f?: File) {
    if (!f) return;
    setError(null);
    setPreparing(true);
    try {
      setFile(await prepareFile(f));
    } catch (e) {
      setError((e as Error).message === "too_big" ? fmt(t.chat.attachTooBig, { mb: MAX_PDF_MB }) : t.chat.attachType);
    } finally {
      setPreparing(false);
      if (picker.current) picker.current.value = "";
    }
  }

  async function run() {
    if (!file && !text.trim()) return setError(t.quiz.needSource);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/quiz-gen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count, difficulty, locale: lang, topic: topic || undefined, text: text.trim() || undefined, attachment: file?.payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error === "no_ai" ? t.quiz.noAi : data.error === "rate_limited" ? t.qr.rate : t.quiz.failed);
        return;
      }
      setQuestions(data.questions as Q[]);
    } catch {
      setError(t.quiz.failed);
    } finally {
      setBusy(false);
    }
  }

  const asText = (withAnswers: boolean) =>
    (questions ?? [])
      .map(
        (q, i) =>
          `${i + 1}. ${q.question}\n${q.options.map((o, j) => `   ${LETTERS[j]}) ${o}`).join("\n")}${withAnswers ? `\n   ${t.quiz.answer}: ${LETTERS[q.answer]}${q.explanation ? ` — ${q.explanation}` : ""}` : ""}`,
      )
      .join("\n\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(asText(true));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* без HTTPS буфер может быть недоступен */
    }
  }

  function download() {
    const head = `${t.quiz.title}${topic ? ` — ${topic}` : ""}\n\n`;
    const body = `${head}${asText(false)}\n\n\n${t.quiz.key}\n${(questions ?? []).map((q, i) => `${i + 1} — ${LETTERS[q.answer]}`).join("\n")}\n`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/plain;charset=utf-8" }));
    a.download = "test-rk.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const seg = (active: boolean) =>
    `h-9 rounded-lg px-3 text-sm font-semibold transition ${active ? "bg-indigo-600 text-white shadow" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"}`;

  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-white text-slate-900 print:bg-white print:text-black dark:bg-[#060b18] dark:text-slate-100">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden print:hidden">
        <div className="absolute -left-[10%] -top-[15%] h-[520px] w-[520px] animate-aurora rounded-full bg-violet-400/20 blur-[110px] dark:bg-violet-600/20" />
        <div className="absolute -right-[10%] top-[30%] h-[420px] w-[420px] animate-aurora-slow rounded-full bg-mint-300/25 blur-[110px] dark:bg-mint-400/10" />
        <div className="bg-grid absolute inset-0" />
      </div>

      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/60 px-3 backdrop-blur-xl print:hidden dark:border-white/10 dark:bg-slate-950/50 sm:px-6">
        <Link href="/chat" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t.gpa.back}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle={t.quiz.title} />
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-4 print:hidden">
          <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-violet-600 text-white shadow-lg shadow-violet-600/30">
            <Wand2 className="h-7 w-7" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.quiz.title}</h1>
            <p className="mt-1 text-[14px] leading-snug text-slate-600 dark:text-slate-400">{t.quiz.intro}</p>
          </div>
        </div>

        <section className="mt-7 space-y-4 rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm backdrop-blur-md print:hidden dark:border-white/10 dark:bg-slate-900/55">
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          {file ? (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-white/10 dark:bg-white/5">
              {file.meta.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={file.meta.thumb} alt="" className="h-12 w-12 rounded-lg object-cover" />
              ) : (
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-lg bg-red-500 text-[11px] font-bold text-white">PDF</span>
              )}
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{file.meta.name}</span>
              <button type="button" onClick={() => setFile(null)} aria-label={t.chat.attachRemove} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => picker.current?.click()}
              disabled={preparing}
              className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 px-4 py-6 text-slate-500 transition hover:border-violet-400 hover:bg-violet-50/50 hover:text-violet-700 dark:border-white/15 dark:hover:bg-violet-500/10 dark:hover:text-violet-300"
            >
              {preparing ? <LoaderCircle className="h-7 w-7 animate-spin" /> : <FileUp className="h-7 w-7" />}
              <span className="text-[14px] font-semibold">{t.quiz.upload}</span>
              <span className="text-[12.5px]">{t.quiz.uploadHint}</span>
            </button>
          )}

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 20000))}
            rows={4}
            placeholder={t.quiz.textPlaceholder}
            className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[14.5px] outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-500/15 dark:border-white/10 dark:bg-slate-900"
          />
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value.slice(0, 200))}
            placeholder={t.quiz.topicPlaceholder}
            className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[14.5px] outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-500/15 dark:border-white/10 dark:bg-slate-900"
          />

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-500">{t.quiz.count}</span>
              <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
                {([5, 10, 15] as const).map((n) => (
                  <button key={n} type="button" onClick={() => setCount(n)} className={seg(count === n)}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-500">{t.quiz.level}</span>
              <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
                {(["easy", "medium", "hard"] as const).map((d) => (
                  <button key={d} type="button" onClick={() => setDifficulty(d)} className={seg(difficulty === d)}>
                    {t.quiz.levels[d]}
                  </button>
                ))}
              </div>
            </div>
            <LangPicker value={lang} onChange={setLang} label={t.quiz.lang} />
          </div>

          {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">{error}</p> : null}

          <button
            type="button"
            onClick={run}
            disabled={busy || preparing}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-500 via-violet-600 to-indigo-600 text-[15px] font-semibold text-white shadow-lg shadow-violet-600/30 transition hover:shadow-xl disabled:opacity-60"
          >
            {busy ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
            {busy ? t.quiz.generating : fmt(t.quiz.generate, { n: count })}
          </button>
        </section>

        <AnimatePresence>
          {questions ? (
            <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-8">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
                <h2 className="text-lg font-bold">{fmt(t.quiz.ready, { n: questions.length })}</h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        sessionStorage.setItem("campus_live_import", JSON.stringify({ title: topic, questions, lang }));
                      } catch {
                        /* ignore */
                      }
                      location.href = "/live";
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-gradient-to-r from-rose-500 via-amber-500 to-emerald-500 px-3 text-sm font-semibold text-white shadow"
                  >
                    <Presentation className="h-4 w-4" /> {t.live.launch}
                  </button>
                  <button type="button" onClick={() => setShowAnswers((v) => !v)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
                    <Check className="h-4 w-4" /> {showAnswers ? t.quiz.hideAnswers : t.quiz.showAnswers}
                  </button>
                  <button type="button" onClick={copy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
                    {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />} {copied ? t.chat.copied : t.chat.copy}
                  </button>
                  <button type="button" onClick={download} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
                    <Download className="h-4 w-4" /> .txt
                  </button>
                  <button type="button" onClick={() => window.print()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
                    <Printer className="h-4 w-4" /> {t.quiz.print}
                  </button>
                </div>
              </div>
              <ol className="space-y-3">
                {questions.map((q, i) => (
                  <motion.li
                    key={i}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04 * i }}
                    className="break-inside-avoid rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md print:border-slate-300 print:shadow-none dark:border-white/10 dark:bg-slate-900/60"
                  >
                    <p className="text-[15px] font-semibold leading-snug">
                      <span className="mr-1.5 text-violet-600 dark:text-violet-300">{i + 1}.</span>
                      {q.question}
                    </p>
                    <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                      {q.options.map((o, j) => {
                        const right = showAnswers && j === q.answer;
                        return (
                          <li
                            key={j}
                            className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[14px] ${
                              right ? "border-emerald-300 bg-emerald-50 font-medium text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-200" : "border-slate-200 dark:border-white/10"
                            }`}
                          >
                            <span className="font-mono text-[12.5px] font-bold">{LETTERS[j]}</span>
                            <span className="min-w-0">{o}</span>
                          </li>
                        );
                      })}
                    </ul>
                    {showAnswers && q.explanation ? <p className="mt-2 text-[12.5px] text-slate-500 dark:text-slate-400">💡 {q.explanation}</p> : null}
                  </motion.li>
                ))}
              </ol>
            </motion.section>
          ) : null}
        </AnimatePresence>
      </main>
    </div>
  );
}
