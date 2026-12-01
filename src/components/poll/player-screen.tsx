"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, LoaderCircle, PartyPopper, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { BrandMark } from "@/components/brand";
import { useI18n } from "@/lib/i18n/provider";
import { OPTION_STYLE } from "./options";

const DEVICE_KEY = "campus_device_id";
const NAME_KEY = "campus_poll_name";

interface PlayerView {
  code: string;
  title: string;
  current: number;
  total: number;
  revealed: boolean;
  finished: boolean;
  joined: boolean;
  name: string | null;
  question: { question: string; options: string[]; answer: number | null } | null;
  myAnswer: number | null;
  score: number;
  graded: number;
}

function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return `nostore-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }
}

export function PollPlayer({ code }: { code: string }) {
  const { t, fmt } = useI18n();
  const [view, setView] = useState<PlayerView | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [pid, setPid] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const pidKey = `campus_poll_${code}`;

  useEffect(() => {
    try {
      setName(localStorage.getItem(NAME_KEY) ?? "");
      setPid(sessionStorage.getItem(pidKey));
    } catch {
      /* ignore */
    }
  }, [pidKey]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/poll/${code}${pid ? `?p=${pid}` : ""}`, { cache: "no-store" });
      if (res.status === 404) return setNotFound(true);
      if (res.ok) setView(await res.json());
    } catch {
      /* следующий опрос */
    }
  }, [code, pid]);

  useEffect(() => {
    load();
    const id = setInterval(load, 1200);
    return () => clearInterval(id);
  }, [load]);

  async function join() {
    const n = name.trim().slice(0, 30);
    if (!n) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/poll/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "join", name: n, device: deviceId() }) });
      if (!res.ok) return;
      const d = (await res.json()) as PlayerView & { pid: string };
      setPid(d.pid);
      setView(d);
      try {
        sessionStorage.setItem(pidKey, d.pid);
        localStorage.setItem(NAME_KEY, n);
      } catch {
        /* ignore */
      }
    } finally {
      setBusy(false);
    }
  }

  async function answer(option: number) {
    if (!pid || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/poll/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "answer", pid, option }) });
      const d = await res.json().catch(() => null);
      if (d && d.code) setView(d as PlayerView);
      if (navigator.vibrate) navigator.vibrate(30);
    } finally {
      setBusy(false);
    }
  }

  const shell = (children: React.ReactNode) => (
    <div className="relative isolate flex min-h-dvh flex-col items-center overflow-hidden bg-slate-950 px-5 py-8 text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-[30%] -top-[10%] h-[380px] w-[380px] animate-aurora rounded-full bg-indigo-600/30 blur-[100px]" />
        <div className="absolute -right-[30%] bottom-[-10%] h-[380px] w-[380px] animate-aurora-slow rounded-full bg-rose-500/20 blur-[100px]" />
      </div>
      <div className="flex w-full max-w-md items-center justify-between">
        <BrandMark size={34} />
        {view?.joined ? (
          <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">
            {view.name}
            {view.graded ? ` · ${fmt(t.live.points, { n: view.score })}` : ""}
          </span>
        ) : null}
      </div>
      <div className="flex w-full max-w-md flex-1 flex-col justify-center py-6">{children}</div>
    </div>
  );

  if (notFound) return shell(<p className="text-center text-lg font-semibold">{t.live.notFound}</p>);
  if (!view) return shell(<LoaderCircle className="mx-auto h-8 w-8 animate-spin" />);

  if (!view.joined) {
    return shell(
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center">
        <p className="text-sm font-semibold uppercase tracking-wider text-white/60">{t.live.title}</p>
        <h1 className="mt-2 text-2xl font-bold">{view.title || t.live.title}</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            join();
          }}
          className="mt-8 space-y-3"
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 30))}
            placeholder={t.live.namePlaceholder}
            autoFocus
            className="h-14 w-full rounded-2xl border border-white/15 bg-white/10 px-4 text-center text-lg font-semibold text-white outline-none placeholder:text-white/40 focus:border-indigo-400"
          />
          <button type="submit" disabled={!name.trim() || busy} className="h-14 w-full rounded-2xl bg-gradient-to-r from-indigo-500 to-indigo-700 text-lg font-bold shadow-lg disabled:opacity-50">
            {busy ? <LoaderCircle className="mx-auto h-6 w-6 animate-spin" /> : t.live.enter}
          </button>
        </form>
      </motion.div>,
    );
  }

  if (view.finished) {
    return shell(
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
        <PartyPopper className="mx-auto h-16 w-16 text-amber-300" />
        <h1 className="mt-4 text-3xl font-bold">{t.live.thanks}</h1>
        {view.graded ? <p className="mt-3 text-xl">{fmt(t.live.yourScore, { n: view.score, total: view.graded })}</p> : null}
      </motion.div>,
    );
  }

  if (view.current < 0 || !view.question) {
    return shell(
      <div className="text-center">
        <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 1.6, repeat: Infinity }} className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-full bg-white/10">
          <Check className="h-10 w-10 text-emerald-300" />
        </motion.div>
        <h1 className="mt-5 text-2xl font-bold">{t.live.youreIn}</h1>
        <p className="mt-2 text-white/70">{t.live.waitStart}</p>
      </div>,
    );
  }

  const q = view.question;
  const answered = view.myAnswer !== null;
  const right = view.revealed && q.answer !== null && view.myAnswer === q.answer;
  const wrong = view.revealed && q.answer !== null && answered && view.myAnswer !== q.answer;

  return shell(
    <div>
      <p className="text-center text-sm font-semibold text-white/60">{fmt(t.live.questionN, { n: view.current + 1, total: view.total })}</p>
      <h1 className="mt-2 text-center text-xl font-bold leading-snug">{q.question}</h1>

      <AnimatePresence mode="wait">
        {view.revealed && q.answer !== null ? (
          <motion.div
            key="fb"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`mt-6 flex flex-col items-center rounded-3xl p-6 ${right ? "bg-emerald-500" : wrong ? "bg-rose-500" : "bg-white/10"}`}
          >
            {right ? <Check className="h-14 w-14" strokeWidth={3} /> : wrong ? <X className="h-14 w-14" strokeWidth={3} /> : null}
            <p className="mt-2 text-2xl font-bold">{right ? t.live.correct : wrong ? t.live.wrong : t.live.noAnswer}</p>
            {!right ? <p className="mt-1 text-center text-white/90">{fmt(t.live.rightWas, { a: q.options[q.answer] })}</p> : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="mt-6 grid grid-cols-1 gap-3">
        {q.options.map((o, i) => {
          const st = OPTION_STYLE[i];
          const mine = view.myAnswer === i;
          return (
            <motion.button
              key={i}
              type="button"
              disabled={answered || view.revealed || busy}
              onClick={() => answer(i)}
              whileTap={{ scale: 0.96 }}
              className={`flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 text-left text-[17px] font-semibold shadow-lg transition ${st.bg} ${
                answered && !mine ? "opacity-35" : ""
              } ${mine ? `ring-4 ${st.ring}` : ""}`}
            >
              <span className="text-2xl">{st.shape}</span>
              <span className="min-w-0 flex-1">{o}</span>
              {mine ? <Check className="h-6 w-6 shrink-0" strokeWidth={3} /> : null}
            </motion.button>
          );
        })}
      </div>
      {answered && !view.revealed ? <p className="mt-5 text-center font-semibold text-white/80">{t.live.accepted}</p> : null}
    </div>,
  );
}

/** Ввод кода опроса вручную (если QR не сканируется). */
export function PollCodeEntry() {
  const { t } = useI18n();
  const [code, setCode] = useState("");
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-950 px-5 text-white">
      <BrandMark size={44} />
      <h1 className="mt-6 text-2xl font-bold">{t.live.enterCode}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{6}$/.test(code)) location.href = `/poll/${code}`;
        }}
        className="mt-6 w-full max-w-xs space-y-3"
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          placeholder="123456"
          autoFocus
          className="h-16 w-full rounded-2xl border border-white/15 bg-white/10 text-center font-mono text-3xl font-bold tracking-[0.3em] outline-none focus:border-indigo-400"
        />
        <button type="submit" disabled={code.length !== 6} className="h-14 w-full rounded-2xl bg-gradient-to-r from-indigo-500 to-indigo-700 text-lg font-bold disabled:opacity-50">
          {t.live.enter}
        </button>
      </form>
    </div>
  );
}
