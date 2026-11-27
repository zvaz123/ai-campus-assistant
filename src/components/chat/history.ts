"use client";

import type { ChatMessage } from "./types";

/** Диалог в истории. Хранится только в браузере пользователя (localStorage). */
export interface ChatSession {
  id: string;
  title: string;
  /** название задано пользователем вручную */
  customTitle?: boolean;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export const MAX_CHATS = 30;
export const MAX_MESSAGES = 60;

const key = (userId: string) => `campus_chats_v1_${userId}`;
const activeKey = (userId: string) => `campus_chat_active_${userId}`;

export function loadChats(userId: string): ChatSession[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key(userId)) ?? "[]") as ChatSession[];
    return Array.isArray(raw) ? raw.filter((c) => c && c.id && Array.isArray(c.messages)) : [];
  } catch {
    return [];
  }
}

export function saveChats(userId: string, chats: ChatSession[]) {
  const trimmed = [...chats].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CHATS);
  try {
    localStorage.setItem(key(userId), JSON.stringify(trimmed));
  } catch {
    // переполнение — сохраняем половину самых свежих
    try {
      localStorage.setItem(key(userId), JSON.stringify(trimmed.slice(0, Math.ceil(trimmed.length / 2))));
    } catch {
      /* хранилище недоступно */
    }
  }
}

/** Активный диалог текущей вкладки — чтобы после перезагрузки открылся тот же. */
export function loadActive(userId: string): string | null {
  try {
    return sessionStorage.getItem(activeKey(userId));
  } catch {
    return null;
  }
}
export function saveActive(userId: string, id: string | null) {
  try {
    if (id) sessionStorage.setItem(activeKey(userId), id);
    else sessionStorage.removeItem(activeKey(userId));
  } catch {
    /* ignore */
  }
}

export function clearHistory(userId: string) {
  try {
    localStorage.removeItem(key(userId));
    sessionStorage.removeItem(activeKey(userId));
  } catch {
    /* ignore */
  }
}

export function titleFrom(messages: ChatMessage[], fallback: string): string {
  const first = messages.find((m) => m.role === "user");
  if (!first || first.role !== "user") return fallback;
  const text = first.content.replace(/\s+/g, " ").trim();
  return text.length > 48 ? `${text.slice(0, 46).trimEnd()}…` : text;
}

/** Группы для списка: сегодня / вчера / ранее. */
export function groupChats(chats: ChatSession[]): { key: "today" | "yesterday" | "earlier"; items: ChatSession[] }[] {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  const yesterday = today - 86_400_000;
  const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt);
  const groups = [
    { key: "today" as const, items: sorted.filter((c) => c.updatedAt >= today) },
    { key: "yesterday" as const, items: sorted.filter((c) => c.updatedAt >= yesterday && c.updatedAt < today) },
    { key: "earlier" as const, items: sorted.filter((c) => c.updatedAt < yesterday) },
  ];
  return groups.filter((g) => g.items.length);
}
