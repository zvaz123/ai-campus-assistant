"use client";

import { ShieldCheck, Sparkles } from "lucide-react";
import type { Engine } from "@/lib/ai/types";
import { useI18n } from "@/lib/i18n/provider";

interface Props {
  value: Engine;
  onChange: (e: Engine) => void;
  llmReady: boolean;
}

/** Компактный сегментный переключатель (шапка на мобильных). */
export function EngineSwitchCompact({ value, onChange, llmReady }: Props) {
  const { t } = useI18n();
  const options = [
    { id: "rules" as const, icon: ShieldCheck, label: t.chat.engineRulesShort, title: t.chat.engineRules },
    { id: "llm" as const, icon: Sparkles, label: t.chat.engineLlmShort, title: llmReady ? t.chat.engineLlm : `${t.chat.engineLlm} — ${t.chat.llmOffline}` },
  ];
  return (
    <div role="radiogroup" aria-label={t.chat.engine} className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-slate-100/70 p-1 dark:border-white/10 dark:bg-white/5">
      {options.map((o) => {
        const active = value === o.id;
        const Icon = o.icon;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.id)}
            className={`relative inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition ${
              active
                ? "bg-white text-slate-900 shadow-sm dark:bg-indigo-600 dark:text-white"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Icon className={`h-4 w-4 ${active ? "text-indigo-600 dark:text-white" : ""}`} aria-hidden />
            {o.label}
            {o.id === "llm" && !llmReady ? <span aria-hidden className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500" /> : null}
          </button>
        );
      })}
    </div>
  );
}

/** Развёрнутый выбор движка с описаниями (боковая панель). */
export function EngineSelector({ value, onChange, llmReady }: Props) {
  const { t } = useI18n();
  const options = [
    { id: "rules" as const, icon: ShieldCheck, title: t.chat.engineRules, desc: t.chat.engineRulesDesc },
    { id: "llm" as const, icon: Sparkles, title: t.chat.engineLlm, desc: t.chat.engineLlmDesc },
  ];
  return (
    <div role="radiogroup" aria-label={t.chat.engine} className="grid gap-2">
      {options.map((o) => {
        const active = value === o.id;
        const Icon = o.icon;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.id)}
            className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
              active
                ? "border-indigo-500 bg-indigo-50 ring-1 ring-inset ring-indigo-500 dark:border-indigo-400/60 dark:bg-indigo-500/10 dark:ring-indigo-400/60"
                : "border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:hover:border-white/20 dark:hover:bg-white/[0.03]"
            }`}
          >
            <span
              className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                active ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{o.title}</span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-500 dark:text-slate-400">{o.desc}</span>
              {o.id === "llm" && !llmReady ? (
                <span className="mt-1.5 inline-flex items-center gap-1.5 text-[11.5px] font-medium text-amber-700 dark:text-amber-400">
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {t.chat.llmOffline}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
