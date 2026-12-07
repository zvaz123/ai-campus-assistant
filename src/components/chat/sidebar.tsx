"use client";

import { AnimatePresence, motion } from "framer-motion";
import { NotebookPen,
  BarChart3,
  MessageSquareWarning,
  Presentation,
  Bell,
  BellOff,
  BellRing,
  Calculator,
  CalendarDays,
  Check,
  ChevronRight,
  Database,
  Download,
  LogOut,
  MessageSquare,
  Pencil,
  QrCode,
  Share,
  SquarePen,
  Trash2,
  Trophy,
  Wand2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Brand } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Engine } from "@/lib/ai/types";
import { useI18n } from "@/lib/i18n/provider";
import type { CampusUser } from "@/lib/university/types";
import { EngineSelector } from "./engine-switch";
import { groupChats, type ChatSession } from "./history";
import { MODULE_ICONS, MODULE_TONES, modulesFor } from "./modules";
import type { NotifyState } from "./use-notifications";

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
  chats: ChatSession[];
  activeId: string | null;
  onOpenChat: (id: string) => void;
  onRenameChat: (id: string, title: string) => void;
  onDeleteChat: (id: string) => void;
  notify: { state: NotifyState; toggle: () => void };
  install: { mode: "prompt" | "ios" | null; install: () => void };
}

const sectionTitle = "mb-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-500";

function HistoryItem({
  chat,
  active,
  disabled,
  onOpen,
  onRename,
  onDelete,
}: {
  chat: ChatSession;
  active: boolean;
  disabled: boolean;
  onOpen: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(chat.title);

  if (editing) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const v = draft.trim();
          if (v) onRename(v);
          setEditing(false);
        }}
        className="flex items-center gap-1 rounded-lg bg-white px-1.5 py-1 shadow-sm ring-1 ring-indigo-300 dark:bg-slate-900 dark:ring-indigo-400/40"
      >
        <input
          autoFocus
          value={draft}
          maxLength={60}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
          onBlur={() => setEditing(false)}
          aria-label={t.chat.rename}
          className="min-w-0 flex-1 bg-transparent px-1 py-1 text-[13.5px] outline-none"
        />
        <button type="submit" onMouseDown={(e) => e.preventDefault()} aria-label={t.chat.rename} className="inline-flex h-8 w-8 items-center justify-center rounded-md text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-white/5">
          <Check className="h-4 w-4" />
        </button>
      </form>
    );
  }

  return (
    <div
      className={`group relative flex items-center rounded-lg transition ${
        active ? "bg-white shadow-sm ring-1 ring-slate-200 dark:bg-white/[0.07] dark:ring-white/10" : "hover:bg-white/70 dark:hover:bg-white/5"
      }`}
    >
      {active ? <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-gradient-to-b from-indigo-500 to-mint-400" /> : null}
      <button
        type="button"
        disabled={disabled}
        onClick={onOpen}
        aria-current={active ? "true" : undefined}
        className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-3 pr-1 text-left disabled:opacity-60"
      >
        <MessageSquare className={`h-4 w-4 shrink-0 ${active ? "text-indigo-500" : "text-slate-400"}`} aria-hidden />
        <span className={`truncate text-[13.5px] ${active ? "font-medium text-slate-900 dark:text-white" : "text-slate-700 dark:text-slate-300"}`}>{chat.title}</span>
      </button>
      <span className="flex shrink-0 items-center pr-1 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
        <button
          type="button"
          onClick={() => {
            setDraft(chat.title);
            setEditing(true);
          }}
          aria-label={t.chat.rename}
          title={t.chat.rename}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => window.confirm(t.chat.removeConfirm) && onDelete()}
          aria-label={t.chat.remove}
          title={t.chat.remove}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-300"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </span>
    </div>
  );
}

export function Sidebar(p: Props) {
  const { user, demo, engine, onEngine, llmReady, onAsk, onNewChat, onLogout, onClose, busy, chats, activeId, notify, install } = p;
  const { t } = useI18n();
  const roleLabel = user.role === "teacher" ? t.common.teacher : t.common.student;
  const [iosHint, setIosHint] = useState(false);
  const groups = groupChats(chats.filter((c) => c.messages.length));
  const groupLabel = { today: t.chat.today, yesterday: t.chat.yesterday, earlier: t.chat.earlier };

  const bellTitle =
    notify.state === "on" ? t.chat.notifyOn : notify.state === "denied" ? t.chat.notifyDenied : `${t.chat.notifyOff}. ${t.chat.notifyHint}`;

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
          className="flex h-11 w-full items-center gap-2.5 rounded-lg border border-slate-200 bg-white/60 px-3 text-sm font-medium text-slate-700 shadow-sm transition hover:border-indigo-300 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:border-indigo-400/40 dark:hover:bg-white/5"
        >
          <SquarePen className="h-[18px] w-[18px] text-indigo-500 dark:text-indigo-400" aria-hidden />
          {t.chat.newChat}
        </button>
      </div>

      <div className="thin-scroll mt-4 flex-1 space-y-6 overflow-y-auto px-3 pb-4">
        <section aria-label={t.chat.history}>
          <h2 className={sectionTitle}>{t.chat.history}</h2>
          {groups.length ? (
            <div className="space-y-3">
              {groups.map((g) => (
                <div key={g.key}>
                  <p className="mb-1 px-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">{groupLabel[g.key]}</p>
                  <ul className="space-y-0.5">
                    <AnimatePresence initial={false}>
                      {g.items.map((c) => (
                        <motion.li key={c.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, height: 0 }}>
                          <HistoryItem
                            chat={c}
                            active={c.id === activeId}
                            disabled={busy}
                            onOpen={() => p.onOpenChat(c.id)}
                            onRename={(title) => p.onRenameChat(c.id, title)}
                            onDelete={() => p.onDeleteChat(c.id)}
                          />
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-1 text-[12.5px] text-slate-400 dark:text-slate-500">{t.chat.historyEmpty}</p>
          )}
        </section>

        <section>
          <h2 className={sectionTitle}>{t.chat.engine}</h2>
          <EngineSelector value={engine} onChange={onEngine} llmReady={llmReady} />
        </section>

        <section>
          <h2 className={sectionTitle}>{t.tools.title}</h2>
          <ul className="space-y-1.5">
            {(user.role === "student"
              ? [
                  { href: "/gpa", icon: Calculator, title: t.gpa.menu, desc: t.gpa.menuDesc, tone: "from-indigo-500 to-mint-500" },
                  { href: "/planner", icon: CalendarDays, title: t.planner.menu, desc: t.planner.menuDesc, tone: "from-sky-500 to-indigo-600" },
                  { href: "/achievements", icon: Trophy, title: t.ach.menu, desc: t.ach.menuDesc, tone: "from-orange-400 to-rose-500" },
                ]
              : [
                  { href: "/journal", icon: NotebookPen, title: t.journal.menu, desc: t.journal.menuDesc, tone: "from-emerald-500 to-teal-600" },
                  { href: "/attendance", icon: QrCode, title: t.qr.menu, desc: t.qr.menuDesc, tone: "from-indigo-500 to-indigo-700" },
                  { href: "/live", icon: Presentation, title: t.live.menu, desc: t.live.menuDesc, tone: "from-rose-500 via-amber-500 to-emerald-500" },
                  { href: "/analytics", icon: BarChart3, title: t.analytics.menu, desc: t.analytics.menuDesc, tone: "from-rose-500 to-orange-500" },
                  { href: "/review", icon: MessageSquareWarning, title: t.review.menu, desc: t.review.menuDesc, tone: "from-amber-500 to-rose-500" },
                  { href: "/quiz-gen", icon: Wand2, title: t.quiz.menu, desc: t.quiz.menuDesc, tone: "from-fuchsia-500 to-violet-600" },
                ]
            ).map(({ href, icon: Icon, title, desc, tone }) => (
              <li key={href}>
                <Link href={href} className="group flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-white hover:shadow-sm dark:hover:bg-white/5">
                  <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow-md transition-transform group-hover:scale-110 ${tone}`}>
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">{title}</span>
                    <span className="block truncate text-[12.5px] text-slate-500 dark:text-slate-400">{desc}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className={sectionTitle}>{t.modules.title}</h2>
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
                    className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-white hover:shadow-sm disabled:opacity-60 dark:hover:bg-white/5"
                  >
                    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg shadow-md transition-transform group-hover:scale-110 ${MODULE_TONES[key].icon}`}>
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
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
        {install.mode ? (
          <div>
            <button
              type="button"
              onClick={() => (install.mode === "prompt" ? install.install() : setIosHint((v) => !v))}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-500 to-indigo-700 px-3 text-[13.5px] font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:shadow-lg hover:shadow-indigo-500/30"
            >
              <Download className="h-4 w-4" aria-hidden />
              {t.chat.install}
            </button>
            {iosHint ? (
              <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-2 text-[12.5px] text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-200">
                <Share className="h-3.5 w-3.5 shrink-0" aria-hidden /> {t.chat.installIos}
              </p>
            ) : null}
          </div>
        ) : null}

        {demo ? (
          <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] font-medium text-amber-800 dark:bg-amber-400/10 dark:text-amber-200">
            <Database className="h-4 w-4 shrink-0" aria-hidden />
            {t.chat.demoNotice}
          </p>
        ) : null}

        <div className="flex items-center gap-3 px-1">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-indigo-700 text-sm font-semibold text-white shadow-md shadow-indigo-600/30 ring-2 ring-mint-300/70 ring-offset-2 ring-offset-white dark:ring-offset-slate-950">
            {initials(user.fullName)}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{user.fullName}</p>
            <p className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">
              {roleLabel}
              {user.groupCode ? ` · ${t.common.group} ${user.groupCode}` : ""}
            </p>
          </div>
          {notify.state !== "unsupported" ? (
            <button
              type="button"
              onClick={notify.toggle}
              disabled={notify.state === "denied"}
              aria-pressed={notify.state === "on"}
              aria-label={bellTitle}
              title={bellTitle}
              className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition ${
                notify.state === "on"
                  ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-200"
              }`}
            >
              {notify.state === "on" ? <BellRing className="h-[18px] w-[18px]" /> : notify.state === "denied" ? <BellOff className="h-[18px] w-[18px]" /> : <Bell className="h-[18px] w-[18px]" />}
              {notify.state === "on" ? <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-mint-400 ring-2 ring-white dark:ring-slate-950" /> : null}
            </button>
          ) : null}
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
