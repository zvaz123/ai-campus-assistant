"use client";

import { motion } from "framer-motion";
import { ArrowLeft, Check, ChevronDown, CircleHelp, LoaderCircle, MessageSquareWarning, RotateCcw, ShieldCheck, ThumbsDown, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import type { FeedbackItem, FeedbackSummary } from "@/lib/feedback-log";
import { LOCALE_TAGS } from "@/lib/i18n/locales";
import { useI18n } from "@/lib/i18n/provider";

type Tab = "open" | "resolved" | "all";

/** Ответ без Markdown-разметки и ссылок [n]. */
const plain = (s: string) => s.replace(/\*\*|__|`/g, "").replace(/\s*\[\d+\]/g, "").trim();

function Kpi({ icon: Icon, label, value, sub, tone }: { icon: typeof ThumbsUp; label: string; value: string; sub?: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-900/60">
      <div className="flex items-center gap-2 text-[13px] font-medium text-slate-500 dark:text-slate-400">
        <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-4 w-4" />
        </span>
        {label}
      </div>
      <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight">{value}</p>
      {sub ? <p className="text-[12px] text-slate-500">{sub}</p> : null}
    </div>
  );
}

export function AnswerReview() {
  const { t, fmt, locale } = useI18n();
  const r = t.review;
  const [data, setData] = useState<{ summary: FeedbackSummary; items: FeedbackItem[] } | null>(null);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<Tab>("open");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/feedback", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setData)
      .catch(() => setError(true));
  }, []);
  useEffect(load, [load]);

  async function resolve(ids: string[], resolved: boolean, key: string) {
    setBusy(key);
    try {
      await fetch("/api/feedback", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, resolved }) });
      load();
    } finally {
      setBusy(null);
    }
  }

  const byId = useMemo(() => new Map((data?.items ?? []).map((x) => [x.id, x])), [data]);
  const groups = (data?.summary.groups ?? []).filter((g) => (tab === "all" ? true : tab === "resolved" ? g.resolved : !g.resolved));
  const date = (ms: number) => new Date(ms).toLocaleString(LOCALE_TAGS[locale], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const s = data?.summary;
  const maxTopic = Math.max(1, ...(s?.byIntent ?? []).map((x) => x.up + x.down + x.miss));

  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[15%] h-[520px] w-[520px] animate-aurora rounded-full bg-amber-300/20 blur-[110px] dark:bg-amber-500/10" />
        <div className="absolute -right-[10%] top-[30%] h-[420px] w-[420px] animate-aurora-slow rounded-full bg-indigo-400/25 blur-[110px] dark:bg-indigo-600/20" />
        <div className="bg-grid absolute inset-0" />
      </div>
      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/60 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/50 sm:px-6">
        <Link href="/chat" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t.gpa.back}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle={r.title} />
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-4">
          <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-rose-500 text-white shadow-lg shadow-amber-500/30">
            <MessageSquareWarning className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{r.title}</h1>
            <p className="mt-1 text-[14px] leading-snug text-slate-600 dark:text-slate-400">{r.intro}</p>
          </div>
        </div>

        {error ? <p className="mt-8 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{r.error}</p> : null}
        {!data && !error ? <LoaderCircle className="mx-auto mt-16 h-8 w-8 animate-spin text-slate-400" /> : null}

        {s ? (
          <>
            <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi icon={ShieldCheck} label={r.satisfaction} value={s.satisfaction === null ? "—" : `${s.satisfaction}%`} sub={s.satisfaction === null ? r.noRatings : undefined} tone="bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300" />
              <Kpi icon={ThumbsUp} label={r.up} value={String(s.up)} tone="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300" />
              <Kpi icon={ThumbsDown} label={r.down} value={String(s.down)} tone="bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300" />
              <Kpi icon={CircleHelp} label={r.miss} value={String(s.miss)} tone="bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" />
            </div>

            {s.byIntent.length ? (
              <section className="mt-6 rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
                <h2 className="text-lg font-bold">{r.topics}</h2>
                <ul className="mt-3 space-y-2">
                  {s.byIntent.map((x) => {
                    const total = x.up + x.down + x.miss;
                    return (
                      <li key={x.intent} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-[13px]">
                        <span className="truncate font-medium">{r.topicNames[x.intent]}</span>
                        <span className="flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/5" style={{ width: `${Math.max(8, (total / maxTopic) * 100)}%` }}>
                          <span className="bg-emerald-500" style={{ width: `${(x.up / total) * 100}%` }} />
                          <span className="bg-rose-500" style={{ width: `${(x.down / total) * 100}%` }} />
                          <span className="bg-amber-400" style={{ width: `${(x.miss / total) * 100}%` }} />
                        </span>
                        <span className="tabular-nums text-slate-500">
                          <span className="text-emerald-600 dark:text-emerald-400">{x.up}</span> · <span className="text-rose-600 dark:text-rose-400">{x.down}</span> · <span className="text-amber-600 dark:text-amber-400">{x.miss}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            <section className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">{r.questions}</h2>
                <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
                  {(["open", "resolved", "all"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTab(k)}
                      aria-pressed={tab === k}
                      className={`h-8 rounded-lg px-3 text-[13px] font-semibold transition ${tab === k ? "bg-white text-slate-900 shadow dark:bg-slate-800 dark:text-white" : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}
                    >
                      {k === "open" ? r.open : k === "resolved" ? r.resolvedTab : r.all}
                    </button>
                  ))}
                </div>
              </div>

              {!groups.length ? (
                <p className="mt-4 rounded-2xl border border-dashed border-slate-300 p-6 text-center text-[14px] text-slate-500 dark:border-white/15">{r.empty}</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {groups.map((g, i) => {
                    const key = g.ids[0];
                    const open = openKey === key;
                    const items = g.ids.map((id) => byId.get(id)).filter((x): x is FeedbackItem => Boolean(x));
                    const sample = items.find((x) => x.answer) ?? items[0];
                    return (
                      <motion.li
                        key={key}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(i, 10) * 0.03 }}
                        className={`rounded-2xl border bg-white/85 dark:bg-slate-900/70 ${g.resolved ? "border-emerald-200 dark:border-emerald-500/20" : "border-slate-200/80 dark:border-white/10"}`}
                      >
                        <button type="button" onClick={() => setOpenKey(open ? null : key)} aria-expanded={open} className="flex w-full items-start gap-3 p-4 text-left">
                          <span className={`mt-0.5 inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-1.5 text-[12px] font-bold tabular-nums ${g.count > 1 ? "bg-rose-500 text-white" : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"}`}>
                            {fmt(r.times, { n: g.count })}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={`block text-[15px] font-semibold leading-snug ${g.resolved ? "text-slate-500 line-through decoration-emerald-500/60" : ""}`}>{g.question}</span>
                            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-slate-500">
                              {g.kinds.map((k) => (
                                <span key={k} className={`rounded-md px-1.5 py-0.5 font-medium ${k === "down" ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"}`}>
                                  {k === "down" ? r.kindDown : r.kindMiss}
                                </span>
                              ))}
                              {sample ? (
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 dark:bg-white/10">
                                  {r.topicNames[sample.intent]} · {sample.engine === "llm" ? r.llm : r.rules}
                                </span>
                              ) : null}
                              <span>{date(g.lastAt)}</span>
                              {g.resolved ? (
                                <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                                  <Check className="h-3.5 w-3.5" /> {r.resolved}
                                </span>
                              ) : null}
                            </span>
                          </span>
                          <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
                        </button>

                        {open ? (
                          <div className="border-t border-slate-100 px-4 pb-4 pt-3 dark:border-white/5">
                            <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">{r.answer}</p>
                            {sample?.answer ? (
                              <p className="mt-1 whitespace-pre-line rounded-xl bg-slate-50 p-3 text-[13.5px] leading-relaxed text-slate-700 dark:bg-white/5 dark:text-slate-300">{plain(sample.answer)}</p>
                            ) : (
                              <p className="mt-1 text-[13px] italic text-slate-500">{r.answerHidden}</p>
                            )}
                            {sample?.sources.length ? (
                              <p className="mt-2 text-[12.5px] text-slate-500">
                                {r.sources}: {sample.sources.join("; ")}
                              </p>
                            ) : null}
                            <button
                              type="button"
                              disabled={busy === key}
                              onClick={() => resolve(g.ids, !g.resolved, key)}
                              className={`mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition disabled:opacity-60 ${
                                g.resolved ? "border border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5" : "bg-emerald-600 text-white shadow hover:bg-emerald-700"
                              }`}
                            >
                              {busy === key ? <LoaderCircle className="h-4 w-4 animate-spin" /> : g.resolved ? <RotateCcw className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                              {g.resolved ? r.unresolve : r.markResolved}
                            </button>
                          </div>
                        ) : null}
                      </motion.li>
                    );
                  })}
                </ul>
              )}
            </section>

            <p className="mt-6 flex items-start gap-2 text-[12px] leading-relaxed text-slate-500">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {r.privacy}
            </p>
          </>
        ) : null}
      </main>
    </div>
  );
}
