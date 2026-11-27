"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Locale } from "@/lib/i18n/locales";

/**
 * Озвучка ответов встроенным синтезатором речи браузера (Web Speech API).
 * Одно общее состояние на страницу: в каждый момент звучит не больше одного ответа.
 */
const LANGS: Record<Locale, string> = { ru: "ru-RU", kk: "kk-KZ", en: "en-US" };

let speakingId: string | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const ttsSupported = () => typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

/** Markdown и служебные пометки → чистый текст для чтения вслух. */
export function speakable(text: string): string {
  return text
    .replace(/\[(\d+)\](?!\()/g, "") // ссылки на источники [1]
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // [текст](url) → текст
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu, "")
    .replace(/\n{2,}/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

function pickVoice(lang: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const base = lang.slice(0, 2);
  return (
    voices.find((v) => v.lang === lang && /google|microsoft|natural|online/i.test(v.name)) ??
    voices.find((v) => v.lang === lang) ??
    voices.find((v) => v.lang.startsWith(base)) ??
    // для казахского голосов часто нет — читаем русским голосом
    (base === "kk" ? voices.find((v) => v.lang.startsWith("ru")) ?? null : null)
  );
}

export function stopSpeaking() {
  if (!ttsSupported()) return;
  window.speechSynthesis.cancel();
  speakingId = null;
  notify();
}

export function speak(id: string, text: string, locale: Locale) {
  if (!ttsSupported()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const clean = speakable(text);
  if (!clean) return;

  // Длинный текст режем на предложения: Chrome обрывает длинные фразы
  const chunks = clean.match(/[^.!?…]+[.!?…]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [clean];
  const lang = LANGS[locale];
  const voice = pickVoice(lang);
  speakingId = id;
  notify();

  chunks.forEach((chunk, i) => {
    const u = new SpeechSynthesisUtterance(chunk);
    u.lang = voice?.lang ?? lang;
    if (voice) u.voice = voice;
    u.rate = 1.03;
    if (i === chunks.length - 1) {
      u.onend = () => {
        if (speakingId === id) {
          speakingId = null;
          notify();
        }
      };
    }
    u.onerror = () => {
      if (speakingId === id) {
        speakingId = null;
        notify();
      }
    };
    synth.speak(u);
  });
}

/** Какой ответ сейчас звучит (id) — для кнопки «Прослушать / Остановить». */
export function useSpeakingId() {
  const id = useSyncExternalStore(subscribe, () => speakingId, () => null);
  // список голосов в Chrome загружается асинхронно; при уходе со страницы — тишина
  useEffect(() => {
    if (!ttsSupported()) return;
    window.speechSynthesis.getVoices();
    const stop = () => window.speechSynthesis.cancel();
    window.addEventListener("pagehide", stop);
    return () => window.removeEventListener("pagehide", stop);
  }, []);
  return id;
}
