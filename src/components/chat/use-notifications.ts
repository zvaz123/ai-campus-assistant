"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDue } from "@/lib/i18n/dates";
import { useI18n } from "@/lib/i18n/provider";
import type { DashboardData } from "@/lib/dashboard";

const PREF_KEY = "campus_notify";
const SENT_KEY = "campus_notified";
const CLASS_LEAD_MIN = 10; // за сколько минут до пары
const DEADLINE_LEAD_MS = 24 * 3600_000; // за сколько до дедлайна

export type NotifyState = "unsupported" | "denied" | "off" | "on";

function readSent(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_KEY) ?? "{}") as Record<string, number>;
    // чистим записи старше 3 дней
    const cutoff = Date.now() - 3 * 86_400_000;
    return Object.fromEntries(Object.entries(raw).filter(([, at]) => at > cutoff));
  } catch {
    return {};
  }
}

function markSent(key: string) {
  try {
    const sent = readSent();
    sent[key] = Date.now();
    localStorage.setItem(SENT_KEY, JSON.stringify(sent));
  } catch {
    /* ignore */
  }
}

async function show(title: string, body: string, tag: string) {
  const opts: NotificationOptions = { body, tag, icon: "/icon-192.png", badge: "/icon-192.png" };
  try {
    // через service worker уведомления работают и на Android
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return void (await reg.showNotification(title, opts));
  } catch {
    /* fallback ниже */
  }
  try {
    new Notification(title, opts);
  } catch {
    /* ignore */
  }
}

/**
 * Напоминания о паре (за 10 минут) и о дедлайнах (за сутки).
 * Работают, пока сайт или установленное приложение открыты (без push-сервера).
 */
export function useNotifications(data: DashboardData | null) {
  const { t, fmt, locale } = useI18n();
  const [state, setState] = useState<NotifyState>("off");

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return setState("unsupported");
    if (Notification.permission === "denied") return setState("denied");
    let pref = false;
    try {
      pref = localStorage.getItem(PREF_KEY) === "1";
    } catch {
      /* ignore */
    }
    setState(pref && Notification.permission === "granted" ? "on" : "off");
  }, []);

  const toggle = useCallback(async () => {
    if (state === "unsupported") return;
    if (state === "on") {
      setState("off");
      try {
        localStorage.setItem(PREF_KEY, "0");
      } catch {
        /* ignore */
      }
      return;
    }
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
    try {
      localStorage.setItem(PREF_KEY, "1");
    } catch {
      /* ignore */
    }
    setState("on");
  }, [state]);

  // Планируем напоминания по свежей сводке
  useEffect(() => {
    if (state !== "on" || !data) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const sent = readSent();
    const base = new Date(data.now).getTime();

    // Пара: только сегодняшняя «следующая»
    const nc = data.nextClass;
    if (nc.status === "next" && nc.lesson && nc.minutes !== null && !nc.date) {
      const l = nc.lesson;
      const key = `class:${l.date}:${l.period}`;
      const fireAt = base + (nc.minutes - CLASS_LEAD_MIN) * 60_000;
      const startAt = base + nc.minutes * 60_000;
      if (!sent[key] && startAt > Date.now()) {
        timers.push(
          setTimeout(
            () => {
              const left = Math.max(1, Math.round((startAt - Date.now()) / 60_000));
              show(
                fmt(t.chat.notifClass, { n: left, course: l.courseName }),
                fmt(t.chat.notifClassBody, { room: l.room, building: l.building ? ` · ${l.building}` : "" }),
                key,
              );
              markSent(key);
            },
            Math.max(0, fireAt - Date.now()),
          ),
        );
      }
    }

    // Дедлайны в ближайшие сутки
    for (const a of data.deadlines) {
      if (!a.dueAt) continue;
      const due = new Date(a.dueAt).getTime();
      const key = `deadline:${a.id}:${a.dueAt}`;
      if (sent[key] || due <= Date.now()) continue;
      const fireAt = due - DEADLINE_LEAD_MS;
      if (fireAt - Date.now() > 6 * 3600_000) continue; // запланируем при следующем обновлении сводки
      timers.push(
        setTimeout(
          () => {
            show(fmt(t.chat.notifDeadline, { course: a.courseName }), fmt(t.chat.notifDeadlineBody, { title: a.title, due: formatDue(a.dueAt!, locale) }), key);
            markSent(key);
          },
          Math.max(0, fireAt - Date.now()),
        ),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [state, data, t, fmt, locale]);

  return { state, toggle };
}
