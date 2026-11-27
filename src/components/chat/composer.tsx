"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, LoaderCircle, Mic, MicOff, Square } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { useVoice } from "./use-voice";

export interface ComposerHandle {
  focus: () => void;
}

const MAX_LEN = 1000;

export const Composer = forwardRef<ComposerHandle, { onSend: (text: string, opts?: { voice?: boolean }) => void; busy: boolean }>(function Composer({ onSend, busy }, ref) {
  const { t, locale } = useI18n();
  const [value, setValue] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);

  useImperativeHandle(ref, () => ({ focus: () => area.current?.focus() }), []);

  // Голос: промежуточный текст видно в поле, итоговая фраза сразу отправляется
  const voice = useVoice({
    locale,
    onInterim: (text) => setValue(text.slice(0, MAX_LEN)),
    onFinal: (text) => {
      if (busy) {
        setValue(text.slice(0, MAX_LEN));
        return;
      }
      onSend(text.slice(0, MAX_LEN), { voice: true }); // ответ на голосовой вопрос будет озвучен
      setValue("");
    },
  });

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    // Пустое поле — всегда одна строка (длинный placeholder не раздувает высоту на мобильных).
    if (!value) return;
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const canSend = value.trim().length > 0 && !busy;

  function submit() {
    if (!canSend) return;
    voice.stop();
    onSend(value.trim());
    setValue("");
  }

  const iconBtn = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition";

  return (
    <div className="relative">
      <AnimatePresence>
        {voice.listening || voice.error ? (
          <motion.p
            key={voice.listening ? "listening" : "error"}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            role="status"
            aria-live="polite"
            className={`absolute -top-9 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] font-medium shadow-lg ${
              voice.listening
                ? "bg-red-500 text-white shadow-red-500/30"
                : "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
            }`}
          >
            {voice.listening ? (
              <>
                <span className="flex h-3 items-end gap-[2px]" aria-hidden>
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className="w-[3px] animate-pulse-dot rounded-full bg-white" style={{ height: `${[60, 100, 75, 45][i]}%`, animationDelay: `${i * 120}ms` }} />
                  ))}
                </span>
                {t.chat.voiceListening}
              </>
            ) : voice.error === "denied" ? (
              t.chat.voiceDenied
            ) : (
              t.chat.voiceError
            )}
          </motion.p>
        ) : null}
      </AnimatePresence>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className={`flex items-end gap-1.5 rounded-2xl border bg-white p-1.5 pl-4 shadow-md shadow-indigo-900/5 transition focus-within:shadow-xl focus-within:shadow-indigo-500/15 focus-within:ring-4 dark:bg-slate-900/90 ${
          voice.listening
            ? "border-red-400 ring-4 ring-red-500/15 dark:border-red-400/60"
            : "border-slate-300/80 focus-within:border-indigo-500 focus-within:ring-indigo-500/15 dark:border-white/10 dark:focus-within:border-indigo-400"
        }`}
      >
        <label htmlFor="composer" className="sr-only">
          {t.chat.placeholder}
        </label>
        <textarea
          id="composer"
          ref={area}
          rows={1}
          value={value}
          maxLength={MAX_LEN}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={voice.listening ? t.chat.voiceListening : t.chat.placeholder}
          className="max-h-40 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-base leading-6 outline-none focus-visible:outline-none placeholder:truncate placeholder:text-slate-400 dark:placeholder:text-slate-500"
          enterKeyHint="send"
        />

        {voice.supported ? (
          <button
            type="button"
            onClick={voice.toggle}
            disabled={busy && !voice.listening}
            aria-pressed={voice.listening}
            aria-label={voice.listening ? t.chat.voiceStop : t.chat.voiceStart}
            title={voice.listening ? t.chat.voiceStop : t.chat.voiceStart}
            className={`relative ${iconBtn} ${
              voice.listening
                ? "bg-red-500 text-white shadow-md shadow-red-500/40"
                : voice.error === "denied"
                  ? "text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                  : "text-slate-500 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-indigo-300"
            }`}
          >
            {voice.listening ? (
              <>
                <span aria-hidden className="absolute inset-0 animate-ping rounded-xl bg-red-500/40" />
                <Square className="relative h-4 w-4 fill-current" />
              </>
            ) : voice.error === "denied" ? (
              <MicOff className="h-5 w-5" />
            ) : (
              <Mic className="h-5 w-5" />
            )}
          </button>
        ) : null}

        <button
          type="submit"
          disabled={!canSend}
          aria-label={t.chat.send}
          title={t.chat.send}
          className={`${iconBtn} bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-md shadow-indigo-600/30 hover:scale-105 hover:shadow-lg hover:shadow-indigo-500/40 active:scale-95 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:hover:scale-100 dark:disabled:bg-white/10 dark:disabled:text-slate-500`}
        >
          {busy ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" strokeWidth={2.25} />}
        </button>
      </form>
    </div>
  );
});
