"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, LoaderCircle, Mic, MicOff, Paperclip, Square, X } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { AttachmentMeta, AttachmentPayload } from "./types";
import { useVoice } from "./use-voice";

export interface ComposerHandle {
  focus: () => void;
}

export interface SendOptions {
  voice?: boolean;
  attachment?: { payload: AttachmentPayload; meta: AttachmentMeta };
}

const MAX_LEN = 1000;
const MAX_PDF_MB = 3;
const MAX_IMAGE_SIDE = 1600;

/** base64 без префикса data: */
function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Фото сжимаем в браузере (до 1600 px, JPEG): быстрее отправка и укладываемся в лимит сервера. */
async function prepareImage(file: File): Promise<{ payload: AttachmentPayload; meta: AttachmentMeta }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const draw = (w: number, h: number) => {
    const c = document.createElement("canvas");
    c.width = Math.round(w);
    c.height = Math.round(h);
    c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
    return c;
  };
  const big = draw(bitmap.width * scale, bitmap.height * scale);
  const blob = await new Promise<Blob>((res, rej) => big.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
  const ts = 240 / Math.max(bitmap.width, bitmap.height);
  const thumb = draw(bitmap.width * ts, bitmap.height * ts).toDataURL("image/jpeg", 0.7);
  bitmap.close();
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return { payload: { name, mime: "image/jpeg", data: await toBase64(blob) }, meta: { name, kind: "image", thumb } };
}

export const Composer = forwardRef<ComposerHandle, { onSend: (text: string, opts?: SendOptions) => void; onStop?: () => void; busy: boolean }>(
  function Composer({ onSend, onStop, busy }, ref) {
    const { t, fmt, locale } = useI18n();
    const [value, setValue] = useState("");
    const [file, setFile] = useState<SendOptions["attachment"] | null>(null);
    const [preparing, setPreparing] = useState(false);
    const [fileError, setFileError] = useState<string | null>(null);
    const area = useRef<HTMLTextAreaElement>(null);
    const picker = useRef<HTMLInputElement>(null);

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
        onSend(text.slice(0, MAX_LEN), { voice: true, attachment: file ?? undefined }); // ответ на голосовой вопрос будет озвучен
        setValue("");
        setFile(null);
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

    useEffect(() => {
      if (!fileError) return;
      const id = setTimeout(() => setFileError(null), 4000);
      return () => clearTimeout(id);
    }, [fileError]);

    async function pick(f: File | undefined) {
      if (!f) return;
      setFileError(null);
      setPreparing(true);
      try {
        if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
          if (f.size > MAX_PDF_MB * 1024 * 1024) return setFileError(fmt(t.chat.attachTooBig, { mb: MAX_PDF_MB }));
          setFile({ payload: { name: f.name, mime: "application/pdf", data: await toBase64(f) }, meta: { name: f.name, kind: "pdf" } });
        } else if (f.type.startsWith("image/")) {
          setFile(await prepareImage(f));
        } else {
          setFileError(t.chat.attachType);
        }
      } catch {
        setFileError(t.chat.attachType); // например, HEIC в браузере без поддержки
      } finally {
        setPreparing(false);
        if (picker.current) picker.current.value = "";
      }
    }

    const canSend = (value.trim().length > 0 || Boolean(file)) && !busy && !preparing;

    function submit() {
      if (!canSend) return;
      voice.stop();
      onSend(value.trim() || t.chat.attachDefault, { attachment: file ?? undefined });
      setValue("");
      setFile(null);
    }

    const iconBtn = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition";
    const banner = voice.listening ? "listening" : fileError ? "file" : voice.error ? "voice" : null;

    return (
      <div className="relative">
        <AnimatePresence>
          {banner ? (
            <motion.p
              key={banner}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              role="status"
              aria-live="polite"
              className={`absolute -top-9 left-1/2 z-10 inline-flex max-w-[95%] -translate-x-1/2 items-center gap-2 truncate whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] font-medium shadow-lg ${
                banner === "listening" ? "bg-red-500 text-white shadow-red-500/30" : "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              }`}
            >
              {banner === "listening" ? (
                <>
                  <span className="flex h-3 items-end gap-[2px]" aria-hidden>
                    {[0, 1, 2, 3].map((i) => (
                      <span key={i} className="w-[3px] animate-pulse-dot rounded-full bg-white" style={{ height: `${[60, 100, 75, 45][i]}%`, animationDelay: `${i * 120}ms` }} />
                    ))}
                  </span>
                  {t.chat.voiceListening}
                </>
              ) : banner === "file" ? (
                fileError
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
          className={`rounded-2xl border bg-white p-1.5 shadow-md shadow-indigo-900/5 transition focus-within:shadow-xl focus-within:shadow-indigo-500/15 focus-within:ring-4 dark:bg-slate-900/90 ${
            voice.listening
              ? "border-red-400 ring-4 ring-red-500/15 dark:border-red-400/60"
              : "border-slate-300/80 focus-within:border-indigo-500 focus-within:ring-indigo-500/15 dark:border-white/10 dark:focus-within:border-indigo-400"
          }`}
        >
          <AnimatePresence initial={false}>
            {file || preparing ? (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden px-1.5 pt-1">
                <div className="mb-1.5 inline-flex max-w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5 pr-1 dark:border-white/10 dark:bg-white/5">
                  {preparing ? (
                    <LoaderCircle className="m-2 h-5 w-5 animate-spin text-indigo-500" />
                  ) : file?.meta.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={file.meta.thumb} alt="" className="h-10 w-10 rounded-lg object-cover" />
                  ) : (
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-red-500 text-[10px] font-bold text-white">PDF</span>
                  )}
                  <span className="min-w-0 max-w-[200px] truncate text-[13px] font-medium">{preparing ? t.chat.attachReading : file?.meta.name}</span>
                  {file ? (
                    <button
                      type="button"
                      onClick={() => setFile(null)}
                      aria-label={t.chat.attachRemove}
                      title={t.chat.attachRemove}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div className="flex items-end gap-1">
            <input
              ref={picker}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
              className="hidden"
              onChange={(e) => pick(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => picker.current?.click()}
              disabled={busy || preparing}
              aria-label={t.chat.attach}
              title={t.chat.attach}
              className={`${iconBtn} text-slate-500 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-indigo-300`}
            >
              <Paperclip className="h-5 w-5" />
            </button>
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
              onPaste={(e) => {
                const img = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
                if (img) {
                  e.preventDefault();
                  pick(img);
                }
              }}
              placeholder={voice.listening ? t.chat.voiceListening : t.chat.placeholder}
              className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-1 py-2.5 text-base leading-6 outline-none focus-visible:outline-none placeholder:truncate placeholder:text-slate-400 dark:placeholder:text-slate-500"
              enterKeyHint="send"
            />

            {voice.supported && !busy ? (
              <button
                type="button"
                onClick={voice.toggle}
                aria-pressed={voice.listening}
                aria-label={voice.listening ? t.chat.voiceStop : t.chat.voiceStart}
                title={voice.listening ? t.chat.voiceStop : t.chat.voiceStart}
                className={`relative ${iconBtn} ${
                  voice.listening
                    ? "bg-red-500 text-white shadow-md shadow-red-500/40"
                    : voice.error === "denied"
                      ? "text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                      : "text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-indigo-300"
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

            {busy && onStop ? (
              <button
                type="button"
                onClick={onStop}
                aria-label={t.chat.stop}
                title={t.chat.stop}
                className={`${iconBtn} bg-slate-900 text-white shadow-md transition hover:scale-105 active:scale-95 dark:bg-white dark:text-slate-900`}
              >
                <Square className="h-4 w-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSend}
                aria-label={t.chat.send}
                title={t.chat.send}
                className={`${iconBtn} bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-md shadow-indigo-600/30 hover:scale-105 hover:shadow-lg hover:shadow-indigo-500/40 active:scale-95 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:hover:scale-100 dark:disabled:bg-white/10 dark:disabled:text-slate-500`}
              >
                {busy ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" strokeWidth={2.25} />}
              </button>
            )}
          </div>
        </form>
      </div>
    );
  },
);
