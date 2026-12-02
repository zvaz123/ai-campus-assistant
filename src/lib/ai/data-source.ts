/**
 * Источник для ответов из данных университета: «Из расписания · ауд. 305»,
 * «Журнал оценок · Базы данных». Показывается под ответом, чтобы было видно, откуда цифры.
 */
import type { Locale } from "@/lib/i18n/locales";
import type { DataResult } from "./data-tools";
import type { Card, Intent, Source } from "./types";

const TITLES: Record<Locale, Partial<Record<Intent, string>>> = {
  ru: {
    schedule: "Из расписания",
    current_class: "Из расписания",
    attendance: "Журнал посещаемости",
    grades: "Журнал оценок (РК1, РК2, экзамен)",
    homework: "Задания в LMS",
    room_location: "Справочник аудиторий и корпусов",
    finance: "Бухгалтерия: лицевой счёт",
    study_plan: "Расписание экзаменов",
  },
  kk: {
    schedule: "Сабақ кестесінен",
    current_class: "Сабақ кестесінен",
    attendance: "Қатысу журналы",
    grades: "Бағалар журналы (АБ1, АБ2, емтихан)",
    homework: "LMS тапсырмалары",
    room_location: "Аудиториялар мен ғимараттар анықтамалығы",
    finance: "Бухгалтерия: дербес шот",
    study_plan: "Емтихан кестесі",
  },
  en: {
    schedule: "From the timetable",
    current_class: "From the timetable",
    attendance: "Attendance register",
    grades: "Gradebook (RK1, RK2, exam)",
    homework: "LMS assignments",
    room_location: "Rooms and buildings directory",
    finance: "Accounts office: student account",
    study_plan: "Exam timetable",
  },
};

const ROOM: Record<Locale, string> = { ru: "ауд.", kk: "ауд.", en: "room" };

const uniq = (xs: (string | null | undefined)[], max = 3) => {
  const list = [...new Set(xs.filter((x): x is string => Boolean(x && x.trim())))];
  return list.length > max ? `${list.slice(0, max).join(", ")}…` : list.join(", ");
};

/** Уточнение: какие аудитории, предметы, задания стоят за ответом. */
function detailOf(card: Card | undefined, locale: Locale): string {
  if (!card) return "";
  const room = (r?: string | null) => (r ? `${ROOM[locale]} ${r}` : null);
  switch (card.type) {
    case "schedule":
      return uniq(card.lessons.filter((l) => !l.cancelled).map((l) => room(l.room)));
    case "current_class":
      return card.lesson ? uniq([card.lesson.courseName, room(card.lesson.room)]) : "";
    case "rooms":
      return uniq(card.items.map((r) => `${r.code}${r.building ? ` — ${r.building}` : ""}`), 2);
    case "grades":
    case "attendance":
      return card.focus ?? uniq(card.items.map((x) => x.courseName), 2);
    case "homework":
      return card.focus ?? uniq(card.items.map((x) => x.title), 2);
    default:
      return "";
  }
}

export function dataSource(intent: Intent, data: DataResult, locale: Locale, n: number): Source | null {
  const title = TITLES[locale][intent];
  if (!title || data.studentOnly || !data.cards.length) return null;
  return { n, title, heading: detailOf(data.cards[0], locale), source: "data", kind: "data" };
}
