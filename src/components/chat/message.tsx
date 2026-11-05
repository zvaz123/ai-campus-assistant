"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Copy, FileText, Info, RotateCcw, ShieldCheck, Sparkles, TriangleAlert, Workflow } from "lucide-react";
import { useState } from "react";
import { BrandMark } from "@/components/brand";
import { useI18n } from "@/lib/i18n/provider";
import type { AssistantResponse } from "@/lib/ai/types";
import { DataCards } from "./data-cards";
import { RichText } from "./rich-text";
import { TracePanel } from "./trace-panel";
import type { ChatError } from "./types";

const enter = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.22, ease: "easeOut" as const } };

export function UserBubble({ content }: { content: string }) {
  return (
    <motion.div {...enter} className="flex justify-end">
      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-indigo-600 px-4 py-2.5 text-[15px] leading-relaxed text-white shadow-sm sm:max-w-[75%]">
        {content}
      </div>
    </motion.div>
  );
}

function Avatar() {
  return (
    <div className="hidden shrink-0 pt-0.5 sm:block">
      <BrandMark size={30} />
    </div>
  );
}

export function AssistantMessage({ response }: { response: AssistantResponse }) {
  const { t, fmt } = useI18n();
  const [showTrace, setShowTrace] = useState(false);
  const [copied, setCopied] = useState(false);
  const r = response;
  const isRules = r.engine === "rules";

  async function copy() {
    try {
      await navigator.clipboard.writeText(r.reply);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* буфер обмена недоступен (например, без HTTPS) */
    }
  }

  const notice =
    r.notice === "llm_unavailable" ? t.chat.noticeLlmUnavailable : r.notice === "llm_not_configured" ? t.chat.noticeLlmNotConfigured : null;

  // Если ответ ссылается на источники [n] — показываем только процитированные.
  const cited = new Set(Array.from(r.reply.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)).flatMap((m) => m[1].split(/\s*,\s*/).map(Number)));
  const citedSources = r.sources.filter((s) => cited.has(s.n));
  const sources = citedSources.length ? citedSources : r.sources;

  return (
    <motion.div {...enter} className="flex gap-3">
      <Avatar />
      <div className="min-w-0 flex-1 space-y-3">
        {notice ? (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] leading-snug text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/[0.07] dark:text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {notice}
          </p>
        ) : null}

        <div className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
          <RichText text={r.reply} />
        </div>

        <DataCards cards={r.cards} />

        {sources.length ? (
          <div className="rounded-xl border border-slate-200 px-3.5 py-3 dark:border-white/10">
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t.chat.sources}</p>
            <ol className="space-y-1.5">
              {sources.map((s) => (
                <li key={s.n} className="flex items-start gap-2 text-[13px] leading-snug">
                  <span className="mt-px inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded bg-indigo-100 px-1 font-mono text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
                    {s.n}
                  </span>
                  <FileText className="mt-px h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                  <span className="min-w-0 text-slate-700 dark:text-slate-300">
                    {/^https?:\/\//.test(s.source) ? (
                      <a href={s.source} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-indigo-600 hover:underline dark:hover:text-indigo-400">
                        {s.title}
                      </a>
                    ) : (
                      <span className="font-medium">{s.title}</span>
                    )}
                    {s.heading && s.heading !== s.title ? <span className="text-slate-500 dark:text-slate-400"> — {s.heading}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-1 gap-y-1 text-[12px] text-slate-500 dark:text-slate-400">
          <span
            className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2 font-medium ${
              isRules
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"
                : "bg-indigo-50 text-indigo-700 dark:bg-indigo-400/10 dark:text-indigo-300"
            }`}
          >
            {isRules ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> : <Sparkles className="h-3.5 w-3.5" aria-hidden />}
            {isRules ? t.chat.engineRules : t.chat.engineLlm}
          </span>
          {r.model ? <span className="max-w-[160px] truncate px-1 font-mono text-[11px]">{r.model}</span> : null}
          <span className="px-1 font-mono tabular-nums">{fmt(t.chat.ms, { ms: r.totalMs })}</span>
          <span className="ml-auto flex items-center">
            <button
              type="button"
              onClick={() => setShowTrace((v) => !v)}
              aria-expanded={showTrace}
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/5 dark:hover:text-slate-200"
            >
              <Workflow className="h-4 w-4" aria-hidden />
              <span>{t.chat.trace}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition ${showTrace ? "rotate-180" : ""}`} aria-hidden />
            </button>
            <button
              type="button"
              onClick={copy}
              aria-label={copied ? t.chat.copied : t.chat.copy}
              title={copied ? t.chat.copied : t.chat.copy}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/5 dark:hover:text-slate-200"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            </button>
          </span>
        </div>

        <AnimatePresence initial={false}>
          {showTrace ? (
            <motion.div
              key="trace"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <TracePanel trace={r.trace} totalMs={r.totalMs} />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

export function ErrorMessage({ error, onRetry }: { error: ChatError; onRetry?: () => void }) {
  const { t } = useI18n();
  const text = error === "session" ? t.chat.errorSession : error === "rate" ? t.chat.errorRate : t.chat.errorGeneric;
  return (
    <motion.div {...enter} className="flex gap-3">
      <Avatar />
      <div className="flex flex-1 flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200">
        <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">{text}</span>
        {onRetry && error !== "session" ? (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-red-300 px-3 font-medium hover:bg-red-100 dark:border-red-400/30 dark:hover:bg-red-500/10"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            {t.chat.retry}
          </button>
        ) : null}
      </div>
    </motion.div>
  );
}

export function ThinkingMessage({ label }: { label: string }) {
  return (
    <motion.div {...enter} className="flex gap-3" role="status" aria-live="polite">
      <Avatar />
      <div className="inline-flex items-center gap-3 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-slate-900/60">
        <span className="flex gap-1" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-indigo-500" style={{ animationDelay: `${i * 160}ms` }} />
          ))}
        </span>
        <AnimatePresence mode="wait">
          <motion.span
            key={label}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="text-[13px] text-slate-500 dark:text-slate-400"
          >
            {label}
          </motion.span>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
