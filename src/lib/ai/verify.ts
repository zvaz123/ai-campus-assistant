/**
 * Экспертная проверка ответа LLM (как на схеме архитектуры: Expert System проверяет ответы AI Core).
 * 1) Ключевые факты из БД обязаны присутствовать в ответе — иначе добавляется точная справка.
 * 2) Ссылки, которых нет в данных/регламентах, удаляются (защита от «галлюцинаций»).
 */
import type { Locale } from "@/lib/i18n/locales";
import type { AttendanceSummary, FinanceStatus, Lesson, Room } from "@/lib/university/types";
import type { DataResult } from "./data-tools";
import type { Intent } from "./types";

const squash = (s: string) => s.replace(/[\s\u00a0\u202f]/g, "").toLowerCase();
/** «525,000» / «525 000» / «525.000» → «525000» — разделители разрядов не считаются ошибкой. */
const digitsNormalized = (s: string) => squash(s.replace(/(\d)[\s,.\u00a0\u202f'’](?=\d{3}(?!\d))/g, "$1"));

function requiredFacts(intent: Intent, data: DataResult): string[] {
  const f = (data.facts ?? {}) as Record<string, unknown>;
  switch (intent) {
    case "attendance": {
      const focus = f.focus as AttendanceSummary | null;
      if (focus) return [String(focus.absences)];
      // главный факт — неуважительные пропуски за семестр (лимит общий на все дисциплины)
      const semester = f.semester as { unexcused: number } | undefined;
      return semester ? [String(semester.unexcused)] : [];
    }
    case "current_class": {
      const lesson = f.lesson as Lesson | null;
      return lesson ? [lesson.room] : [];
    }
    case "room_location": {
      const rooms = (f.rooms as Room[]) ?? [];
      return rooms[0] ? [rooms[0].code] : [];
    }
    case "finance": {
      const fin = f.finance as FinanceStatus | null;
      return fin && fin.paymentType === "paid" && fin.debt > 0 ? [String(Math.round(fin.debt))] : [];
    }
    default:
      return [];
  }
}

export function expertCheck(params: {
  intent: Intent;
  data: DataResult;
  answer: string;
  deterministic: string;
  allowedText: string;
  locale: Locale;
}): { answer: string; corrected: boolean; detail: string } {
  let answer = params.answer;
  const notes: string[] = [];

  // Удаляем ссылки, которых нет в источниках
  const allowed = squash(params.allowedText);
  answer = answer.replace(/https?:\/\/[^\s)\]]+/g, (url) => {
    const host = url.replace(/^https?:\/\//, "").split("/")[0];
    if (allowed.includes(squash(url)) || /(^|\.)ku\.edu\.kz$/.test(host)) return url;
    notes.push(`removed_url:${host}`);
    return "";
  });

  const normalizedAnswer = digitsNormalized(answer);
  const missing = requiredFacts(params.intent, params.data).filter((fact) => !normalizedAnswer.includes(squash(fact)));
  let corrected = notes.length > 0;
  if (missing.length && params.deterministic) {
    const label: Record<Locale, string> = { ru: "Точные данные из БД", kk: "ДҚ-дан нақты деректер", en: "Exact data from the database" };
    answer = `${answer.trim()}\n\n✅ **${label[params.locale]}:** ${params.deterministic}`;
    corrected = true;
    notes.push(`missing:${missing.join(",")}`);
  }
  const checked = requiredFacts(params.intent, params.data).length;
  return {
    answer,
    corrected,
    detail: corrected ? `corrected (${notes.join("; ")})` : checked ? `facts verified: ${checked}` : "no hard facts to verify",
  };
}
