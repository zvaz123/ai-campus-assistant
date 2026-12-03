"use client";

import { CrystalScene } from "@/components/crystal-scene";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BarChart3, Calculator, CalendarDays, CornerDownRight, Menu, Presentation, QrCode, Sparkles, SquarePen, Trophy, Wand2 } from "lucide-react";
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
import { MODULE_ICONS, MODULE_TONES, modulesFor } from "./modules";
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
    <div className="flex h-dvh overflow-hidden bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
      <aside className="hidden w-[300px] shrink-0 border-r border-slate-200 bg-gradient-to-b from-indigo-50/80 via-slate-50/70 to-slate-50/70 dark:border-white/10 dark:from-indigo-950/40 dark:via-slate-900/30 dark:to-slate-900/30 lg:block">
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
        <Backdrop />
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
            <p className="pb-2 text-center text-[11.5px] leading-snug text-slate-500 dark:text-slate-500">{t.chat.disclaimer}</p>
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
          className="group inline-flex min-h-9 items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50/70 px-3 text-[13px] font-medium text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-100 dark:border-indigo-400/20 dark:bg-indigo-500/10 dark:text-indigo-200 dark:hover:bg-indigo-500/20"
        >
          <CornerDownRight className="h-3.5 w-3.5 opacity-60 transition group-hover:translate-x-0.5" aria-hidden />
          {q}
        </button>
      ))}
    </motion.div>
  );
}

/** Живой фон чата: медленно плывущие пятна фирменных цветов + сетка. */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute -left-[15%] -top-[25%] h-[520px] w-[520px] animate-aurora rounded-full bg-indigo-400/25 blur-[100px] dark:bg-indigo-600/25" />
      <div className="absolute -right-[10%] top-[10%] h-[420px] w-[420px] animate-aurora-slow rounded-full bg-sky-300/25 blur-[100px] dark:bg-sky-500/10" />
      <div className="absolute bottom-[-20%] left-[30%] h-[380px] w-[380px] animate-aurora rounded-full bg-mint-300/20 blur-[110px] dark:bg-mint-400/[0.07]" />
      <div className="bg-grid absolute inset-0" />
      <CrystalScene />
    </div>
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
  // Разбиваем «Здравствуйте, {name}!» вокруг имени, чтобы подсветить его градиентом.
  const MARK = "\u0000";
  const [greetBefore, greetAfter = ""] = fmt(t.chat.greeting, { name: MARK }).split(MARK);
  return (
    <div className="pt-1 sm:pt-4">
      <div className="flex items-center gap-4 sm:gap-5">
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 220, damping: 18 }} className="animate-float">
          <BrandMark size={56} glow />
        </motion.div>
        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="text-[26px] font-bold leading-tight tracking-tight sm:text-[34px]"
        >
          {greetBefore}
          <span className="text-brand-gradient animate-gradient-x">{name}</span>
          {greetAfter}
        </motion.h1>
      </div>
      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.18 }}
        className="mt-3 max-w-xl text-[15px] leading-relaxed text-slate-600 dark:text-slate-400"
      >
        {t.chat.intro}
      </motion.p>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }} className="mt-4">
        <MorningButton onBriefing={onBriefing} disabled={isBusy} />
      </motion.div>

      <div className="mt-6">
        <ProactiveMessage onAsk={onAsk} busy={isBusy} />
      </div>

      <section className="mt-7" aria-label={t.dash.title}>
        <p className="mb-3 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">{t.dash.title}</p>
        <Dashboard data={dashboard.data} loading={dashboard.loading} error={dashboard.error} role={u.role} onAsk={onAsk} busy={isBusy} />
      </section>

      <p className="mb-3 mt-8 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">{t.tools.title}</p>
      <div className={`grid gap-2.5 sm:gap-3 ${u.role === "student" ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"}`}>
        {(u.role === "student"
          ? [
              { href: "/gpa", icon: Calculator, title: t.gpa.menu, desc: t.gpa.menuDesc, tone: "from-indigo-600 via-indigo-500 to-mint-500" },
              { href: "/planner", icon: CalendarDays, title: t.planner.menu, desc: t.planner.menuDesc, tone: "from-sky-500 via-indigo-500 to-indigo-700" },
              { href: "/achievements", icon: Trophy, title: t.ach.menu, desc: t.ach.menuDesc, tone: "from-orange-400 via-rose-500 to-fuchsia-600" },
            ]
          : [
              { href: "/attendance", icon: QrCode, title: t.qr.menu, desc: t.qr.menuDesc, tone: "from-indigo-600 via-indigo-500 to-mint-500" },
              { href: "/live", icon: Presentation, title: t.live.menu, desc: t.live.menuDesc, tone: "from-rose-500 via-amber-500 to-emerald-500" },
              { href: "/analytics", icon: BarChart3, title: t.analytics.menu, desc: t.analytics.menuDesc, tone: "from-rose-500 via-orange-500 to-amber-500" },
              { href: "/quiz-gen", icon: Wand2, title: t.quiz.menu, desc: t.quiz.menuDesc, tone: "from-fuchsia-500 via-violet-600 to-indigo-600" },
            ]
        ).map(({ href, icon: Icon, title, desc, tone }, i) => (
          <motion.div key={href} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.07 }} whileHover={{ y: -3 }}>
            <Link href={href} className={`group relative flex h-full items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-white shadow-lg shadow-indigo-600/20 transition hover:shadow-xl ${tone}`}>
              <span aria-hidden className="absolute -right-6 -top-10 h-28 w-28 rounded-full bg-white/15 blur-2xl" />
              <span className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="relative min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-tight">{title}</span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-white/85">{desc}</span>
              </span>
              <ArrowRight className="relative h-4 w-4 shrink-0 transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </motion.div>
        ))}
      </div>

      <p className="mb-3 mt-8 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">{t.modules.title}</p>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
        {modulesFor(u.role).map((key, i) => {
          const Icon = MODULE_ICONS[key];
          const tone = MODULE_TONES[key];
          const m = t.modules[key];
          return (
            <motion.button
              key={key}
              type="button"
              disabled={isBusy}
              onClick={() => onAsk(m.query)}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.35 + i * 0.07 }}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.98 }}
              className={`group relative flex flex-col items-start overflow-hidden rounded-2xl border border-slate-200/80 bg-white/70 p-3.5 text-left shadow-sm backdrop-blur-md transition-[border-color,box-shadow] hover:shadow-lg disabled:opacity-60 dark:border-white/10 dark:bg-slate-900/50 sm:p-4 ${tone.ring}`}
            >
              <span aria-hidden className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100 ${tone.glow}`} />
              <span className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl shadow-lg transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-110 ${tone.icon}`}>
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="relative mt-3.5 text-[14.5px] font-semibold leading-snug text-slate-900 dark:text-slate-100 sm:text-[15px]">{m.title}</span>
              <span className="relative mt-1 text-[12.5px] leading-snug text-slate-500 dark:text-slate-400">{m.desc}</span>
              <span className={`relative mt-3 hidden items-center gap-1 text-[12.5px] font-medium sm:inline-flex ${tone.text}`}>
                «{m.query}»
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" aria-hidden />
              </span>
            </motion.button>
          );
        })}
      </div>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.6 }}>
        <p className="mb-3 mt-9 flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">
          <Sparkles className="h-3.5 w-3.5 text-mint-500" aria-hidden />
          {t.chat.quick}
        </p>
        <QuickChips role={u.role} onPick={onAsk} disabled={isBusy} wrap />
      </motion.div>
    </div>
  );
}
