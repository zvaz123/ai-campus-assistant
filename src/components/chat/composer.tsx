"use client";

import { ArrowUp, LoaderCircle } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";

export interface ComposerHandle {
  focus: () => void;
}

const MAX_LEN = 1000;

export const Composer = forwardRef<ComposerHandle, { onSend: (text: string) => void; busy: boolean }>(function Composer({ onSend, busy }, ref) {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);

  useImperativeHandle(ref, () => ({ focus: () => area.current?.focus() }), []);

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
    onSend(value.trim());
    setValue("");
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-white p-1.5 pl-4 shadow-sm transition focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900 dark:focus-within:border-indigo-400"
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
        placeholder={t.chat.placeholder}
        className="max-h-40 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-base leading-6 outline-none focus-visible:outline-none placeholder:truncate placeholder:text-slate-400 dark:placeholder:text-slate-500"
        enterKeyHint="send"
      />
      <button
        type="submit"
        disabled={!canSend}
        aria-label={t.chat.send}
        title={t.chat.send}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-white/10 dark:disabled:text-slate-500"
      >
        {busy ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" strokeWidth={2.25} />}
      </button>
    </form>
  );
});
