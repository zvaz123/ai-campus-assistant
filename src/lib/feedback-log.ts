/**
 * Журнал качества ответов: оценки 👍/👎 и вопросы, на которые бот не нашёл ответа.
 * Нужен преподавателю/администратору, чтобы видеть, чего не хватает в базе знаний.
 *
 * Приватность: текст вопроса хранится только для 👎 и «не нашёл»; ответ бота — только если
 * он не из личных данных (оценки, расписание и т. п. не сохраняются). Без имени и id пользователя.
 * Записи живут 60 дней. Хранение: таблица uni.answer_feedback (PostgreSQL) или общее KV-хранилище.
 */
import "server-only";
import { DATA_INTENTS, type Engine, type Intent } from "@/lib/ai/types";
import type { Locale } from "@/lib/i18n/locales";
import * as db from "@/lib/db/app-data";
import { kv } from "@/lib/kv";

const KEY = "fb:log";
const TTL_SEC = 60 * 24 * 3600;
const MAX_Q = 500;
const MAX_A = 1200;

export type FeedbackKind = "up" | "down" | "miss";

export interface FeedbackItem {
  /** id ответа (одна запись на ответ: оценку можно поменять) */
  id: string;
  kind: FeedbackKind;
  intent: Intent;
  engine: Engine;
  model: string | null;
  locale: Locale | null;
  role: "student" | "teacher";
  question: string | null;
  answer: string | null;
  sources: string[];
  at: number;
  resolved?: boolean;
}

const clip = (s: string | null | undefined, n: number) => (s ? s.replace(/\s+/g, " ").trim().slice(0, n) || null : null);

/** Что можно сохранить из ответа: для личных данных — ничего. */
export function safeAnswer(intent: Intent, answer: string | null | undefined): string | null {
  return DATA_INTENTS.includes(intent) ? null : clip(answer, MAX_A);
}

export async function recordFeedback(input: Omit<FeedbackItem, "at" | "question" | "answer"> & { question?: string | null; answer?: string | null }) {
  const keepText = input.kind !== "up";
  const item: FeedbackItem = {
    ...input,
    question: keepText ? clip(input.question, MAX_Q) : null,
    answer: keepText ? safeAnswer(input.intent, input.answer) : null,
    sources: input.sources.slice(0, 4),
    at: Date.now(),
  };
  if (await db.hasAppTables()) return db.saveFeedback(item);
  // «не нашёл» не затирает оценку пользователя, если она уже есть
  if (item.kind === "miss") await kv.hsetnx(KEY, item.id, item, TTL_SEC);
  else await kv.hset(KEY, item.id, item, TTL_SEC);
}

/** Оценку сняли (повторный клик) — запись «не нашёл» при этом остаётся только если была. */
export async function clearFeedback(id: string) {
  if (await db.hasAppTables()) return db.deleteRating(id);
  const cur = await kv.hget<FeedbackItem>(KEY, id);
  if (cur && cur.kind !== "miss") await kv.hdel(KEY, id);
}

export async function resolveFeedback(id: string, resolved: boolean) {
  if (await db.hasAppTables()) return db.setResolved(id, resolved);
  const cur = await kv.hget<FeedbackItem>(KEY, id);
  if (cur) await kv.hset(KEY, id, { ...cur, resolved }, TTL_SEC);
}

export async function listFeedback(now = Date.now()): Promise<FeedbackItem[]> {
  if (await db.hasAppTables()) return db.loadFeedback(new Date(now - TTL_SEC * 1000));
  const all = Object.values(await kv.hgetall<FeedbackItem>(KEY));
  return all.filter((x) => now - x.at < TTL_SEC * 1000).sort((a, b) => b.at - a.at);
}

/** Нормализация вопроса для группировки повторов: регистр, пунктуация, лишние пробелы. */
export const normQuestion = (q: string) =>
  q
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

export interface FeedbackSummary {
  up: number;
  down: number;
  miss: number;
  /** доля 👍 среди оценённых, 0…100; null — оценок нет */
  satisfaction: number | null;
  byIntent: { intent: Intent; up: number; down: number; miss: number }[];
  /** повторяющиеся проблемные вопросы */
  groups: { question: string; count: number; kinds: FeedbackKind[]; ids: string[]; lastAt: number; resolved: boolean }[];
}

export function summarize(items: FeedbackItem[]): FeedbackSummary {
  const count = (k: FeedbackKind) => items.filter((x) => x.kind === k).length;
  const up = count("up");
  const down = count("down");
  const byIntent = new Map<Intent, { intent: Intent; up: number; down: number; miss: number }>();
  for (const x of items) {
    const row = byIntent.get(x.intent) ?? { intent: x.intent, up: 0, down: 0, miss: 0 };
    row[x.kind] += 1;
    byIntent.set(x.intent, row);
  }
  const groups = new Map<string, FeedbackSummary["groups"][number]>();
  for (const x of items) {
    if (x.kind === "up" || !x.question) continue;
    const key = normQuestion(x.question);
    const g = groups.get(key) ?? { question: x.question, count: 0, kinds: [], ids: [], lastAt: 0, resolved: true };
    g.count += 1;
    if (!g.kinds.includes(x.kind)) g.kinds.push(x.kind);
    g.ids.push(x.id);
    g.lastAt = Math.max(g.lastAt, x.at);
    g.resolved &&= Boolean(x.resolved);
    groups.set(key, g);
  }
  return {
    up,
    down,
    miss: count("miss"),
    satisfaction: up + down ? Math.round((up / (up + down)) * 100) : null,
    byIntent: [...byIntent.values()].sort((a, b) => b.down + b.miss - (a.down + a.miss) || b.up - a.up),
    groups: [...groups.values()].sort((a, b) => Number(a.resolved) - Number(b.resolved) || b.count - a.count || b.lastAt - a.lastAt),
  };
}
