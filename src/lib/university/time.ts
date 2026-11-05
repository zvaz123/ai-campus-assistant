import { config } from "@/lib/config";

/** Текущие дата/время в часовом поясе кампуса (по умолчанию Asia/Almaty, UTC+5). */
export function campusNow(date: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: config.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const isoDate = `${get("year")}-${get("month")}-${get("day")}`;
  const time = `${get("hour")}:${get("minute")}`;
  return { date: isoDate, time, weekday: weekdayOf(isoDate), minutes: toMinutes(time) };
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((x) => Number.parseInt(x, 10));
  return (h || 0) * 60 + (m || 0);
}

/** 1 = понедельник … 7 = воскресенье */
export function weekdayOf(isoDate: string): number {
  const d = new Date(`${isoDate}T12:00:00Z`);
  const js = d.getUTCDay();
  return js === 0 ? 7 : js;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Чётность недели относительно начала семестра (1-я неделя — нечётная). */
export function weekParity(isoDate: string): "odd" | "even" {
  const start = new Date(`${config.semesterStart}T12:00:00Z`);
  const startMonday = new Date(start);
  startMonday.setUTCDate(start.getUTCDate() - (weekdayOf(config.semesterStart) - 1));
  const d = new Date(`${isoDate}T12:00:00Z`);
  const weeks = Math.floor((d.getTime() - startMonday.getTime()) / (7 * 24 * 3600 * 1000));
  return weeks % 2 === 0 ? "odd" : "even";
}

const WEEKDAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/**
 * Преобразует сущность «день» (today / tomorrow / monday / 2026-11-05 / +2) в дату.
 * Дни недели — ближайшее такое число, включая сегодня.
 */
export function resolveDay(day: string | null | undefined, today = campusNow().date): string {
  if (!day) return today;
  const v = day.toLowerCase().trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  if (v === "today") return today;
  if (v === "tomorrow") return addDays(today, 1);
  if (v === "day_after_tomorrow") return addDays(today, 2);
  if (v === "yesterday") return addDays(today, -1);
  const idx = WEEKDAY_KEYS.indexOf(v);
  if (idx >= 0) {
    const target = idx + 1;
    const current = weekdayOf(today);
    return addDays(today, (target - current + 7) % 7);
  }
  return today;
}
