"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Menu, SquarePen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand";
import type { AssistantResponse, ChatHistoryItem, Engine, Intent } from "@/lib/ai/types";
import { useI18n } from "@/lib/i18n/provider";
import type { CampusUser } from "@/lib/university/types";
import { Composer, type ComposerHandle } from "./composer";
import { EngineSwitchCompact } from "./engine-switch";
import { AssistantMessage, ErrorMessage, ThinkingMessage, UserBubble } from "./message";
import { MODULE_ICONS, modulesFor } from "./modules";
import { QuickChips } from "./quick-chips";
import { Sidebar } from "./sidebar";
import type { ChatError, ChatMessage } from "./types";

const ENGINE_KEY = "campus_engine";
const MAX_STORED = 60;

function uid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** «Фамилия Имя Отчество» (формат БД вузов РК) → «Имя»; «Имя Фамилия» → «Имя». */
function displayName(full: string) {
  const parts = full.trim().split(/\s+/);
  return (parts.length >= 3 ? parts[1] : parts[0]) ?? full;
}

export function ChatApp({ user, demo, llmReady }: { user: CampusUser; demo: boolean; llmReady: boolean }) {
  const { t, fmt, locale } = useI18n();
  const router = useRouter();
  const storageKey = `campus_chat_${user.id}`;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [engine, setEngine] = useState<Engine>(llmReady ? "llm" : "rules");
  const [busy, setBusy] = useState(false);
  const [thinkingIdx, setThinkingIdx] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<ComposerHandle>(null);

  // Восстановление переписки текущей вкладки и выбранного движка
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatMessage[];
        if (Array.isArray(parsed)) setMessages(parsed.filter((m) => m.role !== "error").slice(-MAX_STORED));
      }
      const saved = localStorage.getItem(ENGINE_KEY);
      if (saved === "rules" || saved === "llm") setEngine(saved);
    } catch {
      /* хранилище недоступно (приватный режим) */
    }
    setHydrated(true);
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.filter((m) => m.role !== "error").slice(-MAX_STORED)));
    } catch {
      /* переполнение хранилища — не критично */
    }
  }, [messages, hydrated, storageKey]);

  // Этапы «размышления»: NLU → БД → ответ
  useEffect(() => {
    if (!busy) return;
    setThinkingIdx(0);
    const id = setInterval(() => setThinkingIdx((i) => Math.min(i + 1, t.chat.thinking.length - 1)), 900);
    return () => clearInterval(id);
  }, [busy, t.chat.thinking.length]);

  // Автопрокрутка: к низу при вопросе, к началу длинного ответа — при ответе
  const restored = useRef(false);
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || !hydrated) return;
    if (!messages.length && !busy) {
      box.scrollTop = 0;
      return;
    }
    // восстановленная переписка — сразу вниз, без анимации
    if (!restored.current) {
      restored.current = true;
      box.scrollTop = box.scrollHeight;
      return;
    }
    const last = messages[messages.length - 1];
    if (!busy && last && last.role === "assistant") {
      const el = document.getElementById(`msg-${last.id}`);
      if (el && el.offsetHeight > box.clientHeight * 0.8) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy, hydrated]);

  const changeEngine = useCallback((e: Engine) => {
    setEngine(e);
    try {
      localStorage.setItem(ENGINE_KEY, e);
    } catch {
      /* ignore */
    }
  }, []);

  async function send(text: string, retry = false) {
    const q = text.trim();
    if (!q || busy) return;
    setDrawer(false);

    const base = messages.filter((m) => m.role !== "error");
    const prior = retry ? base.slice(0, -1) : base;
    const history: ChatHistoryItem[] = prior
      .slice(-8)
      .map((m) =>
        m.role === "user"
          ? { role: "user" as const, content: m.content.slice(0, 4000) }
          : { role: "assistant" as const, content: m.role === "assistant" ? m.response.reply.slice(0, 4000) : "" },
      );
    const lastAssistant = [...prior].reverse().find((m) => m.role === "assistant");
    const lastIntent: Intent | null = lastAssistant && lastAssistant.role === "assistant" ? lastAssistant.response.intent : null;

    setMessages(retry ? base : [...base, { id: uid(), role: "user", content: q, at: Date.now() }]);
    setBusy(true);

    const fail = (error: ChatError) =>
      setMessages((prev) => [...prev, { id: uid(), role: "error", error, retryText: q, at: Date.now() }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q, engine, locale, lastIntent, history }),
      });
      if (res.status === 401) {
        fail("session");
        setTimeout(() => {
          router.replace("/login");
          router.refresh();
        }, 1500);
        return;
      }
      if (res.status === 429) return fail("rate");
      if (!res.ok) return fail("generic");
      const data = (await res.json()) as AssistantResponse;
      setMessages((prev) => [...prev, { id: data.id || uid(), role: "assistant", response: data, at: Date.now() }]);
    } catch {
      fail("generic");
    } finally {
      setBusy(false);
      if (window.matchMedia("(pointer: fine)").matches) composerRef.current?.focus();
    }
  }

  function newChat() {
    setMessages([]);
    setDrawer(false);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
  }

  async function logout() {
    try {
      sessionStorage.removeItem(storageKey);
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  // Esc закрывает мобильное меню
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const sidebarProps = {
    user,
    demo,
    engine,
    onEngine: changeEngine,
    llmReady,
    onAsk: (q: string) => send(q),
    onNewChat: newChat,
    onLogout: logout,
    busy,
  };

  const empty = messages.length === 0;

  return (
    <div className="flex h-dvh overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <aside className="hidden w-[300px] shrink-0 border-r border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-slate-900/30 lg:block">
        <Sidebar {...sidebarProps} />
      </aside>

      <AnimatePresence>
        {drawer ? (
          <>
            <motion.div
              key="overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawer(false)}
              className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
              aria-hidden
            />
            <motion.aside
              key="drawer"
              role="dialog"
              aria-modal="true"
              aria-label={t.common.menu}
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 320 }}
              className="fixed inset-y-0 left-0 z-50 w-[86%] max-w-[320px] border-r border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-950 lg:hidden"
            >
              <Sidebar {...sidebarProps} onClose={() => setDrawer(false)} />
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b border-slate-200 px-2 dark:border-white/10 sm:px-4">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            aria-label={t.common.menu}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="lg:hidden">
              <BrandMark size={30} />
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[15px] font-semibold tracking-tight">
                <span className="hidden min-[400px]:inline lg:hidden">AI Campus</span>
                <span className="hidden lg:inline">{engine === "llm" ? t.chat.engineLlm : t.chat.engineRules}</span>
              </p>
              <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 lg:block">
                {engine === "llm" ? t.chat.engineLlmDesc : t.chat.engineRulesDesc}
              </p>
            </div>
          </div>
          {demo ? (
            <span className="hidden shrink-0 items-center rounded-full bg-amber-100 px-2.5 py-1 text-[11.5px] font-semibold text-amber-800 dark:bg-amber-400/10 dark:text-amber-300 sm:inline-flex">
              {t.common.demo}
            </span>
          ) : null}
          <EngineSwitchCompact value={engine} onChange={changeEngine} llmReady={llmReady} />
          <button
            type="button"
            onClick={newChat}
            aria-label={t.chat.newChat}
            title={t.chat.newChat}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
          >
            <SquarePen className="h-5 w-5" />
          </button>
        </header>

        <div ref={scrollRef} className="thin-scroll flex-1 overflow-y-auto overscroll-contain">
          <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
            {empty ? (
              <Welcome user={user} name={displayName(user.fullName)} onAsk={(q) => send(q)} busy={busy} />
            ) : (
              <div className="space-y-6">
                {messages.map((m) => (
                  <div key={m.id} id={`msg-${m.id}`} className="scroll-mt-4">
                    {m.role === "user" ? (
                      <UserBubble content={m.content} />
                    ) : m.role === "assistant" ? (
                      <AssistantMessage response={m.response} />
                    ) : (
                      <ErrorMessage error={m.error} onRetry={() => send(m.retryText, true)} />
                    )}
                  </div>
                ))}
                {busy ? <ThinkingMessage label={t.chat.thinking[thinkingIdx] ?? t.chat.thinking[0]} /> : null}
              </div>
            )}
            {empty && busy ? (
              <div className="mt-6">
                <ThinkingMessage label={t.chat.thinking[thinkingIdx] ?? t.chat.thinking[0]} />
              </div>
            ) : null}
            <div ref={bottomRef} className="h-px" />
          </div>
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-white/10 dark:bg-slate-950/95">
          <div className="pb-safe mx-auto w-full max-w-3xl space-y-2.5 px-4 pt-3 sm:px-6">
            {!empty ? <QuickChips role={user.role} onPick={(q) => send(q)} disabled={busy} /> : null}
            <Composer ref={composerRef} onSend={(q) => send(q)} busy={busy} />
            <p className="pb-2 text-center text-[11.5px] leading-snug text-slate-500 dark:text-slate-500">{t.chat.disclaimer}</p>
          </div>
        </div>
      </main>
    </div>
  );
}

function Welcome({ user: u, name, onAsk, busy: isBusy }: { user: CampusUser; name: string; onAsk: (q: string) => void; busy: boolean }) {
  const { t, fmt } = useI18n();
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="pt-2 sm:pt-8">
      <BrandMark size={44} />
      <h1 className="mt-5 text-[26px] font-semibold leading-tight tracking-tight sm:text-3xl">{fmt(t.chat.greeting, { name })}</h1>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{t.chat.intro}</p>

      <div className="mt-7 grid grid-cols-2 gap-2.5 sm:gap-3">
        {modulesFor(u.role).map((key) => {
          const Icon = MODULE_ICONS[key];
          const m = t.modules[key];
          return (
            <button
              key={key}
              type="button"
              disabled={isBusy}
              onClick={() => onAsk(m.query)}
              className="group flex flex-col items-start rounded-xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-indigo-300 hover:shadow-sm disabled:opacity-60 dark:border-white/10 dark:bg-slate-900/50 dark:hover:border-indigo-400/40 sm:p-4"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                <Icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <span className="mt-3 text-[14.5px] font-semibold leading-snug text-slate-900 dark:text-slate-100">{m.title}</span>
              <span className="mt-1 text-[12.5px] leading-snug text-slate-500 dark:text-slate-400">{m.desc}</span>
              <span className="mt-3 hidden items-center gap-1 text-[12.5px] font-medium text-indigo-600 dark:text-indigo-400 sm:inline-flex">
                «{m.query}»
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden />
              </span>
            </button>
          );
        })}
      </div>

      <p className="mb-3 mt-8 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">{t.chat.quick}</p>
      <QuickChips role={u.role} onPick={onAsk} disabled={isBusy} wrap />
    </motion.div>
  );
}
