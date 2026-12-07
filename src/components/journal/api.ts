"use client";

import { useI18n } from "@/lib/i18n/provider";

/** Запрос к API журнала; при отказе бросает код ошибки сервера. */
export async function call<T = { ok: true }>(url: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "internal");
  return data as T;
}

export function useErrorText() {
  const { t } = useI18n();
  const j = t.journal;
  const known: Record<string, string> = {
    not_admitted: j.not_admitted,
    room_busy: j.room_busy,
    not_your_group: j.not_your_group,
    lesson_not_found: j.lesson_not_found,
    empty_change: j.empty_change,
    read_only: j.read_only,
  };
  return (e: unknown) => known[(e as Error).message] ?? j.error;
}

export const card = "rounded-2xl border border-slate-200/80 bg-white/85 dark:border-white/10 dark:bg-slate-900/70";
export const field =
  "h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-slate-950/60";
