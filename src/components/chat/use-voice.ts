"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n/locales";

/* Минимальные типы Web Speech API (в lib.dom их нет). */
interface SpeechAlternative {
  transcript: string;
}
interface SpeechResult {
  isFinal: boolean;
  0: SpeechAlternative;
}
interface SpeechEvent {
  resultIndex: number;
  results: ArrayLike<SpeechResult>;
}
interface Recognizer {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognizerCtor = new () => Recognizer;

const LANGS: Record<Locale, string> = { ru: "ru-RU", kk: "kk-KZ", en: "en-US" };

function getCtor(): RecognizerCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type VoiceError = "denied" | "failed" | null;

/**
 * Голосовой ввод через встроенное распознавание речи браузера (Chrome, Edge, Safari).
 * onInterim — промежуточный текст во время речи, onFinal — итоговая фраза.
 */
export function useVoice({ locale, onInterim, onFinal }: { locale: Locale; onInterim: (text: string) => void; onFinal: (text: string) => void }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<VoiceError>(null);
  const rec = useRef<Recognizer | null>(null);
  const finalText = useRef("");
  const handlers = useRef({ onInterim, onFinal });
  handlers.current = { onInterim, onFinal };

  useEffect(() => setSupported(getCtor() !== null), []);
  useEffect(() => () => rec.current?.abort(), []);

  // Сообщение об ошибке исчезает само
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(id);
  }, [error]);

  const stop = useCallback(() => rec.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor || rec.current) return;
    const r = new Ctor();
    r.lang = LANGS[locale];
    r.interimResults = true;
    r.continuous = false; // одна фраза — пауза завершает запись
    r.maxAlternatives = 1;
    finalText.current = "";

    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText.current += res[0].transcript;
        else interim += res[0].transcript;
      }
      handlers.current.onInterim((finalText.current + interim).trim());
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setError("denied");
      else if (e.error !== "aborted" && e.error !== "no-speech") setError("failed");
    };
    r.onend = () => {
      rec.current = null;
      setListening(false);
      const text = finalText.current.trim();
      if (text) handlers.current.onFinal(text);
    };

    try {
      r.start();
      rec.current = r;
      setError(null);
      setListening(true);
    } catch {
      setError("failed");
    }
  }, [locale]);

  const toggle = useCallback(() => (rec.current ? stop() : start()), [start, stop]);

  return { supported, listening, error, toggle, stop };
}
