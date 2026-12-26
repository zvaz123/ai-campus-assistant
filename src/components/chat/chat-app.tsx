"use client";

import { Crystal, Facets } from "@/components/crystal";
import { CrystalLanding } from "@/components/crystal-flight";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BarChart3, Calculator, CalendarDays, CornerDownRight, Menu, NotebookPen, Presentation, QrCode, SquarePen, Trophy, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand";
import { useInstall } from "@/components/use-install";
import type { AssistantResponse, ChatHistoryItem, Engine, Intent, StreamEvent, TraceKey } from "@/lib/ai/types";
import type { DashboardData } from "@/lib/dashboard";
import { useI18n } from "@/lib/i18n/provider";
import type { CampusUser } from "@/lib/university/types";
import { Composer, type ComposerHandle, type SendOptions } from "./composer";
import { Dashboard } from "./dashboard";
import { EngineSwitchCompact } from "./engine-switch";
import { clearHistory, loadActive, loadChats, MAX_MESSAGES, saveActive, saveChats, titleFrom, type ChatSession } from "./history";
import { AssistantMessage, ErrorMessage, StreamingMessage, ThinkingMessage, UserBubble } from "./message";
import { MODULE_ICONS, modulesFor } from "./modules";
import { MorningButton, ProactiveMessage } from "./proactive";
import { QuickChips } from "./quick-chips";
import { Sidebar } from "./sidebar";
import type { AttachmentPayload, ChatError, ChatMessage } from "./types";
import { useDashboard } from "./use-dashboard";
import { useNotifications } from "./use-notifications";
import { speak, stopSpeaking } from "./use-speech";

const ENGINE_KEY = "campus_engine";
const TICK_MS = 24;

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

/** Ответ, который сейчас «печатается»: target растёт по мере прихода текста, shown догоняет его. */
interface Live {
  target: string;
  shown: number;
  stage: TraceKey | null;
  final: AssistantResponse | null;
  voice: boolean;
}

export function ChatApp({ user, demo, llmReady }: { user: CampusUser; demo: boolean; llmReady: boolean }) {
  const { t, locale } = useI18n();
  const router = useRouter();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [engine, setEngine] = useState<Engine>(llmReady ? "llm" : "rules");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<Live | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<ComposerHandle>(null);
  const abortRef = useRef<AbortController | null>(null);
  const liveRef = useRef<Live | null>(null);
  const payloads = useRef(new Map<string, AttachmentPayload>());

  const dashboard = useDashboard();
  const notify = useNotifications(dashboard.data);
  const installer = useInstall();

  const working = busy || live !== null;

  // ---------- Восстановление истории и движка ----------
  useEffect(() => {
    const all = loadChats(user.id);
    setChats(all);
    const active = loadActive(user.id);
    const chat = active ? all.find((c) => c.id === active) : null;
    if (chat) {
      setActiveId(chat.id);
      setMessages(chat.messages);
    }
    try {
      const saved = localStorage.getItem(ENGINE_KEY);
      if (saved === "rules" || saved === "llm") setEngine(saved);
    } catch {
      /* хранилище недоступно (приватный режим) */
    }
    setHydrated(true);
  }, [user.id]);

  // Текущая переписка → в историю
  useEffect(() => {
    if (!hydrated || !activeId) return;
    const clean = messages.filter((m) => m.role !== "error").slice(-MAX_MESSAGES);
    if (!clean.length) return;
    setChats((prev) => {
      const existing = prev.find((c) => c.id === activeId);
      // просто открыли диалог — ничего не изменилось, порядок в списке не трогаем
      const sig = (list: ChatMessage[]) => list.map((m) => `${m.id}${m.role === "assistant" ? (m.rating ?? "") : ""}`).join("|");
      if (existing && sig(existing.messages) === sig(clean)) return prev;
      const updated: ChatSession = existing
        ? { ...existing, messages: clean, updatedAt: Date.now(), title: existing.customTitle ? existing.title : titleFrom(clean, t.chat.untitled) }
        : { id: activeId, title: titleFrom(clean, t.chat.untitled), createdAt: Date.now(), updatedAt: Date.now(), messages: clean };
      return [updated, ...prev.filter((c) => c.id !== activeId)];
    });
  }, [messages, activeId, hydrated, t.chat.untitled]);

  useEffect(() => {
    if (hydrated) saveChats(user.id, chats);
  }, [chats, hydrated, user.id]);

  useEffect(() => {
    if (hydrated) saveActive(user.id, activeId);
  }, [activeId, hydrated, user.id]);

  // ---------- «Печать» ответа ----------
  useEffect(() => {
    liveRef.current = live;
    if (!live) return;
    if (live.shown < live.target.length) {
      const id = setTimeout(() => {
        setLive((l) => {
          if (!l) return l;
          const left = l.target.length - l.shown;
          return { ...l, shown: Math.min(l.target.length, l.shown + Math.max(2, Math.ceil(left / 16))) };
        });
      }, TICK_MS);
      return () => clearTimeout(id);
    }
    if (live.final) {
      // текст допечатан — превращаем в обычное сообщение с карточками
      const final = live.final;
      setMessages((prev) => [...prev, { id: final.id || uid(), role: "assistant", response: final, at: Date.now() }]);
      if (live.voice) speak(final.id, final.reply, locale);
      setLive(null);
      if (window.matchMedia("(pointer: fine)").matches) composerRef.current?.focus();
    }
  }, [live, locale]);

  // ---------- Автопрокрутка ----------
  const restored = useRef(false);
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || !hydrated) return;
    if (!messages.length && !working) {
      box.scrollTop = 0;
      return;
    }
    if (!restored.current) {
      restored.current = true;
      box.scrollTop = box.scrollHeight;
      return;
    }
    const last = messages[messages.length - 1];
    if (!working && last && last.role === "assistant") {
      const el = document.getElementById(`msg-${last.id}`);
      if (el && el.offsetHeight > box.clientHeight * 0.8) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }
    bottomRef.current?.scrollIntoView({ behavior: live ? "auto" : "smooth", block: "end" });
  }, [messages, working, hydrated, live]);

  const changeEngine = useCallback((e: Engine) => {
    setEngine(e);
    try {
      localStorage.setItem(ENGINE_KEY, e);
    } catch {
      /* ignore */
    }
  }, []);

  // ---------- Отправка вопроса (потоковый ответ) ----------
  async function send(
    text: string,
    opts: { retry?: boolean; voice?: boolean; attachment?: SendOptions["attachment"]; base?: ChatMessage[] } = {},
  ) {
    const q = text.trim();
    if (!q || working) return;
    setDrawer(false);
    stopSpeaking();
    if (!activeId) setActiveId(uid());

    // base — переписка, на которую отвечаем (для «Перегенерировать» — без последнего ответа)
    const base = (opts.base ?? messages).filter((m) => m.role !== "error");
    const prior = opts.retry ? base.slice(0, -1) : base;
    const history: ChatHistoryItem[] = prior
      .slice(-8)
      .map((m) =>
        m.role === "user"
          ? { role: "user" as const, content: `${m.content}${m.attachment ? ` [${m.attachment.name}]` : ""}`.slice(0, 4000) }
          : { role: "assistant" as const, content: m.role === "assistant" ? m.response.reply.slice(0, 4000) : "" },
      );
    const lastAssistant = [...prior].reverse().find((m) => m.role === "assistant");
    const lastIntent: Intent | null = lastAssistant && lastAssistant.role === "assistant" ? lastAssistant.response.intent : null;

    // файл помним до конца сессии вкладки — чтобы «Перегенерировать» мог отправить его снова
    const userId = uid();
    if (!opts.retry && opts.attachment) payloads.current.set(userId, opts.attachment.payload);
    const attachment = opts.attachment?.payload;

    setMessages(opts.retry ? base : [...base, { id: userId, role: "user", content: q, at: Date.now(), attachment: opts.attachment?.meta }]);
    setBusy(true);
    setLive({ target: "", shown: 0, stage: null, final: null, voice: Boolean(opts.voice) });

    const fail = (error: ChatError) => {
      setLive(null);
      setMessages((prev) => [...prev, { id: uid(), role: "error", error, retryText: q, at: Date.now() }]);
    };

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q, engine, locale, lastIntent, history, stream: true, attachment }),
        signal: ctrl.signal,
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
      if (!res.ok || !res.body) return fail("generic");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let finished = false;
      const handle = (e: StreamEvent) => {
        if (e.type === "stage") setLive((l) => (l ? { ...l, stage: e.key } : l));
        else if (e.type === "delta") setLive((l) => (l ? { ...l, target: l.target + e.text } : l));
        else if (e.type === "reset") setLive((l) => (l ? { ...l, target: "", shown: 0 } : l));
        else if (e.type === "done") {
          finished = true;
          // итоговый (проверенный экспертной системой) текст; если потока не было — «печатаем» его
          setLive((l) => (l ? { ...l, target: e.response.reply, shown: Math.min(l.shown, e.response.reply.length), final: e.response } : l));
        } else if (e.type === "error") {
          finished = true;
          fail("generic");
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          try {
            handle(JSON.parse(line) as StreamEvent);
          } catch {
            /* битая строка — пропускаем */
          }
        }
      }
      if (buf.trim()) {
        try {
          handle(JSON.parse(buf) as StreamEvent);
        } catch {
          /* ignore */
        }
      }
      if (!finished) fail("generic");
    } catch (e) {
      if ((e as Error).name !== "AbortError") fail("generic");
      else setLive(null);
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  // ---------- Остановить / перегенерировать / оценить ----------
  function stop() {
    const l = liveRef.current;
    abortRef.current?.abort();
    if (l?.final) {
      // ответ уже пришёл целиком — просто показываем его без «печати»
      const final = l.final;
      setMessages((prev) => [...prev, { id: final.id || uid(), role: "assistant", response: final, at: Date.now() }]);
    } else if (l && l.target.trim()) {
      const partial: AssistantResponse = {
        id: uid(),
        engine,
        intent: "general",
        reply: l.target.slice(0, Math.max(l.shown, 1)).trimEnd(),
        cards: [],
        sources: [],
        trace: [],
        model: null,
        totalMs: 0,
        stopped: true,
      };
      setMessages((prev) => [...prev, { id: partial.id, role: "assistant", response: partial, at: Date.now() }]);
    }
    setLive(null);
    setBusy(false);
  }

  function regenerate() {
    if (working) return;
    const idx = messages.map((m) => m.role).lastIndexOf("assistant");
    const question = idx > 0 ? messages[idx - 1] : null;
    if (!question || question.role !== "user") return;
    const base = messages.slice(0, idx); // заканчивается вопросом пользователя
    const payload = payloads.current.get(question.id);
    send(question.content, {
      retry: true,
      base,
      attachment: payload && question.attachment ? { payload, meta: question.attachment } : undefined,
    });
  }

  /** Утренняя сводка: появляется в чате как сообщение бота и сразу озвучивается. */
  function addBriefing(text: string) {
    const resp: AssistantResponse = { id: uid(), engine: "rules", intent: "greeting", reply: text, cards: [], sources: [], trace: [], model: null, totalMs: 0 };
    if (!activeId) setActiveId(uid());
    setMessages((prev) => [...prev, { id: resp.id, role: "assistant", response: resp, at: Date.now() }]);
    speak(resp.id, text, locale);
  }

  /** «Повторить» после ошибки — вместе с файлом, если он был. */
  function retryLast(text: string) {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const payload = lastUser ? payloads.current.get(lastUser.id) : undefined;
    send(text, {
      retry: true,
      attachment: payload && lastUser && lastUser.role === "user" && lastUser.attachment ? { payload, meta: lastUser.attachment } : undefined,
    });
  }

  function rate(id: string, value: 1 | -1 | 0) {
    const msg = messages.find((m) => m.id === id);
    if (!msg || msg.role !== "assistant") return;
    const resp = msg.response;
    setMessages((prev) => prev.map((m) => (m.id === id && m.role === "assistant" ? { ...m, rating: value === 0 ? undefined : value } : m)));
    if (resp.stopped) return; // оценки остановленных ответов не отправляем
    // для 👎 — вопрос и ответ, чтобы в разборе было видно, что пошло не так
    const idx = messages.findIndex((m) => m.id === id);
    const question = [...messages.slice(0, idx)].reverse().find((m) => m.role === "user");
    const extra =
      value === -1
        ? {
            question: question && question.role === "user" ? question.content.slice(0, 1000) : null,
            answer: resp.reply.slice(0, 8000),
            sources: resp.sources.map((s) => [s.title, s.heading].filter(Boolean).join(" — ").slice(0, 200)).slice(0, 6),
          }
        : {};
    fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, rating: value, intent: resp.intent, engine: resp.engine, model: resp.model ?? null, locale, ...extra }),
    }).catch(() => {});
  }

  function resetView() {
    abortRef.current?.abort();
    stopSpeaking();
    setLive(null);
    setDrawer(false);
    restored.current = false;
  }

  function newChat() {
    resetView();
    setActiveId(null);
    setMessages([]);
  }

  function openChat(id: string) {
    const chat = chats.find((c) => c.id === id);
    if (!chat || working) return;
    resetView();
    setActiveId(chat.id);
    setMessages(chat.messages);
  }

  function renameChat(id: string, title: string) {
    setChats((prev) => prev.map((c) => (c.id === id ? { ...c, title, customTitle: true } : c)));
  }

  function deleteChat(id: string) {
    setChats((prev) => prev.filter((c) => c.id !== id));
    if (id === activeId) newChat();
  }

  async function logout() {
    try {
      // на общих компьютерах история не должна оставаться после выхода
      clearHistory(user.id);
      stopSpeaking();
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
    busy: working,
    chats,
    activeId,
    onOpenChat: openChat,
    onRenameChat: renameChat,
    onDeleteChat: deleteChat,
    notify,
    install: { mode: installer.mode, install: () => void installer.install() },
  };

  const empty = messages.length === 0 && !live;
  const stageLabel = live?.stage ? t.chat.stages[live.stage] : t.chat.thinking[0];

  return (
    <div className="stone flex h-dvh overflow-hidden bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
      <aside className="hidden w-[300px] shrink-0 border-r border-slate-200 bg-indigo-50/80 dark:border-white/10 dark:bg-indigo-950/40 lg:block">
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

      <main className="relative isolate flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* в разговоре кристалл ждёт на полях и ускоряется, пока ассистент ищет ответ */}
        {!empty ? <Crystal className="absolute bottom-52 right-4 -z-10 hidden h-60 w-36 min-[1400px]:block" speed={working ? 9 : 1} turn={messages.length} /> : null}
        <header className="relative z-10 flex h-16 shrink-0 items-center gap-2 border-b border-slate-200/70 bg-white/60 px-2 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/50 sm:px-4">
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
              <p className="truncate text-sm font-semibold tracking-tight">
                <span className="hidden min-[400px]:inline lg:hidden">AI Campus</span>
                <span className="hidden lg:inline">{engine === "llm" ? t.chat.engineLlm : t.chat.engineRules}</span>
              </p>
              <p className="hidden truncate text-xs text-slate-600 dark:text-slate-400 lg:block">
                {engine === "llm" ? t.chat.engineLlmDesc : t.chat.engineRulesDesc}
              </p>
            </div>
          </div>
          {demo ? (
            <span className="hidden shrink-0 items-center rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-400/10 dark:text-amber-300 sm:inline-flex">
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
              <Welcome user={user} name={displayName(user.fullName)} onAsk={(q) => send(q)} onBriefing={addBriefing} busy={working} dashboard={dashboard} />
            ) : (
              <div className="space-y-6">
                {messages.map((m, i) => {
                  const isLast = i === messages.length - 1;
                  return (
                    <div key={m.id} id={`msg-${m.id}`} className="scroll-mt-4">
                      {m.role === "user" ? (
                        <UserBubble content={m.content} attachment={m.attachment} />
                      ) : m.role === "assistant" ? (
                        <>
                          <AssistantMessage
                            response={m.response}
                            rating={m.rating}
                            onRate={m.response.stopped ? undefined : (v) => rate(m.id, v)}
                            onRegenerate={isLast && !working ? regenerate : undefined}
                          />
                          {isLast && !working && !m.response.stopped ? (
                            <FollowUps
                              intent={m.response.intent}
                              role={user.role}
                              asked={(() => {
                                const prev = messages[i - 1];
                                return prev && prev.role === "user" ? prev.content : undefined;
                              })()}
                              onPick={(q) => send(q)}
                            />
                          ) : null}
                        </>
                      ) : (
                        <ErrorMessage error={m.error} onRetry={() => retryLast(m.retryText)} />
                      )}
                    </div>
                  );
                })}
                {live ? (
                  live.target ? (
                    <StreamingMessage text={live.target.slice(0, live.shown)} label={stageLabel} />
                  ) : (
                    <ThinkingMessage label={stageLabel} />
                  )
                ) : null}
              </div>
            )}
            <div ref={bottomRef} className="h-px" />
          </div>
        </div>

        <div className="relative z-10 shrink-0 border-t border-slate-200/70 bg-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/60">
          <div className="pb-safe mx-auto w-full max-w-3xl space-y-2.5 px-4 pt-3 sm:px-6">
            {!empty ? <QuickChips role={user.role} onPick={(q) => send(q)} disabled={working} /> : null}
            <Composer ref={composerRef} onSend={(q, o) => send(q, { voice: o?.voice, attachment: o?.attachment })} onStop={stop} busy={working} />
            <p className="pb-2 text-center text-xs leading-snug text-slate-600 dark:text-slate-400">{t.chat.disclaimer}</p>
          </div>
        </div>
      </main>
    </div>
  );
}

/** Подсказки-продолжения под последним ответом («А на завтра?»). */
function FollowUps({ intent, role, asked, onPick }: { intent: Intent; role: CampusUser["role"]; asked?: string; onPick: (q: string) => void }) {
  const { t } = useI18n();
  const norm = (s: string) => s.toLowerCase().replace(/[?!.\s]+/g, " ").trim();
  // студентам — по теме ответа; преподавателю — его быстрые вопросы; без только что заданного вопроса
  const pool = role === "student" ? (t.followups[intent as keyof typeof t.followups] ?? t.followups.general) : t.chips.teacher;
  const items = pool.filter((q) => !asked || norm(q) !== norm(asked)).slice(0, 3);
  if (!items.length) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 }}
      className="mt-3 flex flex-wrap gap-2 sm:pl-[42px]"
      role="list"
      aria-label={t.chat.quick}
    >
      {items.map((q) => (
        <button
          key={q}
          type="button"
          role="listitem"
          onClick={() => onPick(q)}
          className="group inline-flex min-h-9 items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50/70 px-3 text-xs font-medium text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-100 dark:border-indigo-400/20 dark:bg-indigo-500/10 dark:text-indigo-200 dark:hover:bg-indigo-500/20"
        >
          <CornerDownRight className="h-3.5 w-3.5 opacity-60 transition group-hover:translate-x-0.5" aria-hidden />
          {q}
        </button>
      ))}
    </motion.div>
  );
}

function Welcome({
  user: u,
  name,
  onAsk,
  onBriefing,
  busy: isBusy,
  dashboard,
}: {
  user: CampusUser;
  name: string;
  onAsk: (q: string) => void;
  onBriefing: (text: string) => void;
  busy: boolean;
  dashboard: { data: DashboardData | null; loading: boolean; error: boolean };
}) {
  const { t, fmt } = useI18n();
  // Главная цифра экрана: сколько пропусков осталось (студент) или сколько студентов в зоне риска (преподаватель)
  const semester = dashboard.data?.attendance?.semester;
  const risk = dashboard.data?.studentsAtRisk;
  const stat = semester ? { value: semester.remaining, note: t.dash.toLimit } : risk?.length ? { value: risk.length, note: t.dash.atRisk } : null;
  const tools =
    u.role === "student"
      ? [
          { href: "/gpa", icon: Calculator, title: t.gpa.menu, desc: t.gpa.menuDesc },
          { href: "/planner", icon: CalendarDays, title: t.planner.menu, desc: t.planner.menuDesc },
          { href: "/achievements", icon: Trophy, title: t.ach.menu, desc: t.ach.menuDesc },
        ]
      : [
          { href: "/journal", icon: NotebookPen, title: t.journal.menu, desc: t.journal.menuDesc },
          { href: "/attendance", icon: QrCode, title: t.qr.menu, desc: t.qr.menuDesc },
          { href: "/live", icon: Presentation, title: t.live.menu, desc: t.live.menuDesc },
          { href: "/analytics", icon: BarChart3, title: t.analytics.menu, desc: t.analytics.menuDesc },
          { href: "/quiz-gen", icon: Wand2, title: t.quiz.menu, desc: t.quiz.menuDesc },
        ];
  const heading = "font-display mb-2 mt-10 text-2xl font-bold tracking-tight";
  const row = "group flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left transition hover:bg-slate-100 disabled:opacity-60 dark:hover:bg-white/5";
  const rowBody = (Icon: React.ElementType, title: string, desc: string) => (
    <>
      <Icon className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-slate-600 dark:text-slate-400">{desc}</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5" aria-hidden />
    </>
  );
  return (
    <div className="pt-1 sm:pt-4">
      <CrystalLanding />
      <section className="dark relative isolate overflow-hidden rounded-3xl text-white">
        <Facets className="-z-10" />
        <Crystal name="hero" className="absolute -right-5 top-1/2 h-56 w-36 -translate-y-1/2 opacity-60 sm:right-8 sm:h-[15.5rem] sm:w-48 sm:opacity-100" />
        <div className="relative px-5 py-7 sm:px-8 sm:py-9">
          <h1 className="max-w-[75%] text-3xl font-bold sm:max-w-[60%]">{fmt(t.chat.greeting, { name })}</h1>
          <div className="mt-6 flex min-h-20 items-end gap-3">
            {stat ? (
              <>
                <span className="font-display text-7xl font-extrabold tabular-nums tracking-tighter">{stat.value}</span>
                <span className="max-w-[11rem] pb-1 text-sm text-slate-200">{stat.note}</span>
              </>
            ) : null}
          </div>
          <div className="mt-6">
            <MorningButton onBriefing={onBriefing} disabled={isBusy} />
          </div>
        </div>
      </section>

      <div className="mt-5">
        <ProactiveMessage onAsk={onAsk} busy={isBusy} />
      </div>

      <section aria-label={t.dash.title}>
        <h2 className={heading}>{t.dash.title}</h2>
        <Dashboard data={dashboard.data} loading={dashboard.loading} error={dashboard.error} role={u.role} onAsk={onAsk} busy={isBusy} />
      </section>

      <div className="grid gap-x-8 sm:grid-cols-2">
        <section>
          <h2 className={heading}>{t.modules.title}</h2>
          <ul className="-mx-2">
            {modulesFor(u.role).map((key) => (
              <li key={key}>
                <button type="button" disabled={isBusy} onClick={() => onAsk(t.modules[key].query)} className={row}>
                  {rowBody(MODULE_ICONS[key], t.modules[key].title, t.modules[key].desc)}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className={heading}>{t.tools.title}</h2>
          <ul className="-mx-2">
            {tools.map(({ href, icon, title, desc }) => (
              <li key={href}>
                <Link href={href} className={row}>
                  {rowBody(icon, title, desc)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <h2 className={heading}>{t.chat.quick}</h2>
      <QuickChips role={u.role} onPick={onAsk} disabled={isBusy} wrap />
    </div>
  );
}
