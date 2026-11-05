/**
 * Форматирование дат для интерфейса.
 * Для казахского языка названия месяцев/дней недели заданы вручную: в части браузеров
 * (урезанные сборки ICU) Intl для «kk-KZ» выдаёт «M11 7» вместо «7 қараша».
 */
import { LOCALE_TAGS, type Locale } from "./locales";

const KK_MONTHS = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
const KK_WEEKDAYS = ["жексенбі", "дүйсенбі", "сейсенбі", "сәрсенбі", "бейсенбі", "жұма", "сенбі"];

function parts(date: Date, timeZone: string) {
  const p = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).formatToParts(date);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { day: Number(get("day")), month: Number(get("month")) - 1, weekday: wd, time: `${get("hour")}:${get("minute")}` };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Календарная дата «YYYY-MM-DD» → «Четверг, 5 ноября» / «5 қараша, бейсенбі» / «Thursday 5 November». */
export function formatDay(iso: string, locale: Locale): string {
  const date = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (locale === "kk") {
    const x = parts(date, "UTC");
    return `${x.day} ${KK_MONTHS[x.month]}, ${KK_WEEKDAYS[x.weekday]}`;
  }
  return cap(new Intl.DateTimeFormat(LOCALE_TAGS[locale], { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(date));
}

/** Момент времени (дедлайн) → «7 нояб., 23:59» / «7 қараша, 23:59» / «7 Nov, 23:59». */
export function formatDue(isoDateTime: string, locale: Locale, timeZone = "Asia/Almaty"): string {
  const date = new Date(isoDateTime);
  if (locale === "kk") {
    const x = parts(date, timeZone);
    return `${x.day} ${KK_MONTHS[x.month]}, ${x.time}`;
  }
  return new Intl.DateTimeFormat(LOCALE_TAGS[locale], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone }).format(date);
}
