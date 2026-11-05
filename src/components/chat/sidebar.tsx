"use client";

import { Database, LogOut, SquarePen, X } from "lucide-react";
import { Brand } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Engine } from "@/lib/ai/types";
import { useI18n } from "@/lib/i18n/provider";
import type { CampusUser } from "@/lib/university/types";
import { EngineSelector } from "./engine-switch";
import { MODULE_ICONS, modulesFor } from "./modules";

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

interface Props {
  user: CampusUser;
  demo: boolean;
  engine: Engine;
  onEngine: (e: Engine) => void;
  llmReady: boolean;
  onAsk: (q: string) => void;
  onNewChat: () => void;
  onLogout: () => void;
  onClose?: () => void;
  busy: boolean;
}

export function Sidebar({ user, demo, engine, onEngine, llmReady, onAsk, onNewChat, onLogout, onClose, busy }: Props) {
  const { t } = useI18n();
  const roleLabel = user.role === "teacher" ? t.common.teacher : t.common.student;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-4">
        <Brand subtitle={t.meta.university} />
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={onNewChat}
          className="flex h-11 w-full items-center gap-2.5 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
        >
          <SquarePen className="h-[18px] w-[18px] text-slate-500 dark:text-slate-400" aria-hidden />
          {t.chat.newChat}
        </button>
      </div>

      <div className="thin-scroll mt-4 flex-1 space-y-6 overflow-y-auto px-3 pb-4">
        <section>
          <h2 className="mb-2 px-1 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-500">{t.chat.engine}</h2>
          <EngineSelector value={engine} onChange={onEngine} llmReady={llmReady} />
        </section>

        <section>
          <h2 className="mb-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-500">{t.modules.title}</h2>
          <ul className="space-y-0.5">
            {modulesFor(user.role).map((key) => {
              const Icon = MODULE_ICONS[key];
              const m = t.modules[key];
              return (
                <li key={key}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onAsk(m.query)}
                    className="flex w-full items-start gap-3 rounded-lg px-2 py-2.5 text-left transition hover:bg-slate-100 disabled:opacity-60 dark:hover:bg-white/5"
                  >
                    <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-indigo-500 dark:text-indigo-400" aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">{m.title}</span>
                      <span className="block text-[12.5px] leading-snug text-slate-500 dark:text-slate-400">{m.desc}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className="space-y-3 border-t border-slate-200 p-3 dark:border-white/10">
        {demo ? (
          <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] font-medium text-amber-800 dark:bg-amber-400/10 dark:text-amber-200">
            <Database className="h-4 w-4 shrink-0" aria-hidden />
            {t.chat.demoNotice}
          </p>
        ) : null}

        <div className="flex items-center gap-3 px-1">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
            {initials(user.fullName)}
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{user.fullName}</p>
            <p className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">
              {roleLabel}
              {user.groupCode ? ` · ${t.common.group} ${user.groupCode}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitcher className="flex-1" />
          <ThemeToggle />
          <button
            type="button"
            onClick={onLogout}
            aria-label={t.common.logout}
            title={t.common.logout}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-white/10 dark:text-slate-300 dark:hover:border-red-400/30 dark:hover:bg-red-500/10 dark:hover:text-red-300"
          >
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
    </div>
  );
}
