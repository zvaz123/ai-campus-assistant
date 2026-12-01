import "server-only";
/**
 * ИИ-планировщик подготовки к сессии. Смотрит экзамены, оценки (слабые предметы — больше занятий),
 * дедлайны заданий и свободные окна в расписании, раскладывает занятия по дням.
 * Если подключён Gemini — подбирает темы занятий по каждой дисциплине; без него — понятные шаблоны.
 */
import { generate, isGeminiConfigured, parseJson } from "@/lib/ai/gemini";
import { BELLS, PERIODS } from "@/lib/bells";
import { admissionRating } from "@/lib/grading";
import type { Locale } from "@/lib/i18n/locales";
import { addDays, campusNow, toMinutes, weekdayOf } from "@/lib/university/time";
import type { Assignment, CampusUser, Exam, UniversityProvider } from "@/lib/university/types";

export type PlanKind = "study" | "task" | "review" | "exam";

export interface PlanItem {
  date: string;
  start: string;
  end: string;
  kind: PlanKind;
  courseName: string;
  title: string;
}

export interface StudyPlan {
  today: string;
  exams: Exam[];
  days: { date: string; items: PlanItem[] }[];
  sessions: number;
  hours: number;
  /** темы подобраны ИИ */
  ai: boolean;
}

/** Окна для самостоятельной подготовки (кроме воскресенья — после пар и вечером). */
const EVENING: [string, string] = ["19:00", "20:40"];
const SUNDAY: [string, string][] = [BELLS[2], BELLS[4]];
const MAX_PER_DAY = { weekday: 2, sunday: 3 };

type L = Record<Locale, string>;

function sessionsFor(adm: number | null): number {
  if (adm === null) return 3;
  if (adm < 60) return 6;
  if (adm < 75) return 5;
  if (adm < 85) return 4;
  return 3;
}

/** Темы занятий от Gemini: [{ course, topics[] }]. */
async function aiTopics(courses: { course: string; n: number }[], locale: Locale): Promise<Map<string, string[]> | null> {
  if (!isGeminiConfigured() || !courses.length) return null;
  const lang = { ru: "Russian", kk: "Kazakh", en: "English" }[locale];
  try {
    const { text } = await generate({
      system: `You plan exam preparation for a university student in Kazakhstan. For each course give exactly the requested number of short study-session topics (3–7 words each), from fundamentals to practice, the last one is a mock exam. Keep the courses in the same order and copy each "course" value exactly as given. Reply in ${lang}. Typical first/second-year syllabus.`,
      contents: [{ role: "user", parts: [{ text: JSON.stringify(courses) }] }],
      temperature: 0.4,
      maxOutputTokens: 1500,
      json: {
        type: "ARRAY",
        items: { type: "OBJECT", properties: { course: { type: "STRING" }, topics: { type: "ARRAY", items: { type: "STRING" } } }, required: ["course", "topics"] },
      },
      timeoutMs: 12_000,
      attemptTimeoutMs: 8_000,
    });
    const arr = parseJson<{ course: string; topics: string[] }[]>(text);
    if (!Array.isArray(arr)) return null;
    const items = arr.filter((x) => x && Array.isArray(x.topics));
    // модель может перевести или переписать название курса (особенно в kk/en) —
    // сначала ищем по точному названию, иначе берём ответ по тому же порядку
    const map = new Map<string, string[]>();
    courses.forEach((c, i) => {
      const hit = items.find((x) => x.course === c.course) ?? (items.length === courses.length ? items[i] : undefined);
      const topics = hit?.topics.map((t) => String(t).trim().slice(0, 80)).filter(Boolean);
      if (topics?.length) map.set(c.course, topics);
    });
    return map.size ? map : null;
  } catch {
    return null;
  }
}

export async function buildPlan(user: CampusUser, provider: UniversityProvider, locale: Locale, opts: { ai?: boolean } = {}): Promise<StudyPlan> {
  const now = campusNow();
  const today = now.date;
  const [exams, grades, assignments] = await Promise.all([
    provider.getExams ? provider.getExams(user).catch(() => [] as Exam[]) : Promise.resolve([] as Exam[]),
    provider.getGrades(user).catch(() => []),
    provider.getAssignments(user).catch(() => [] as Assignment[]),
  ]);
  const upcoming = exams.filter((e) => e.date > today).sort((a, b) => a.date.localeCompare(b.date));
  if (!upcoming.length) return { today, exams: [], days: [], sessions: 0, hours: 0, ai: false };
  const lastExam = upcoming[upcoming.length - 1].date;

  // Задачи: занятия по каждому экзамену (слабее рейтинг — больше занятий) + задания с дедлайном
  type Task = { key: string; course: string; deadline: string; left: number; total: number; kind: PlanKind; title?: string };
  const tasks: Task[] = upcoming.map((e) => {
    const g = grades.find((x) => x.courseName === e.courseName);
    const n = sessionsFor(g ? admissionRating(g.rk1, g.rk2) : null);
    return { key: `exam:${e.courseName}`, course: e.courseName, deadline: addDays(e.date, -1), left: n, total: n, kind: "study" };
  });
  for (const a of assignments) {
    if (!a.dueAt || a.status === "submitted" || a.status === "graded") continue;
    const due = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Almaty" }).format(new Date(a.dueAt));
    if (due < today || due > lastExam) continue;
    tasks.push({ key: `task:${a.id}`, course: a.courseName, deadline: due, left: 1, total: 1, kind: "task", title: a.title });
  }

  const topics = opts.ai === false ? null : await aiTopics(
    upcoming.map((e) => ({ course: e.courseName, n: tasks.find((t) => t.key === `exam:${e.courseName}`)!.total })),
    locale,
  );

  const studyTitle = (course: string, k: number, n: number): string => {
    const tp = topics?.get(course)?.[k - 1];
    if (tp) return tp;
    if (k === n) return ({ ru: "Пробный экзамен по билетам", kk: "Билеттер бойынша сынақ емтихан", en: "Mock exam with past questions" } as L)[locale];
    if (k === 1) return ({ ru: "Обзор курса и список тем", kk: "Курсқа шолу және тақырыптар тізімі", en: "Course overview and topic list" } as L)[locale];
    return ({ ru: `Разбор тем и задач, часть ${k - 1}`, kk: `Тақырыптар мен есептерді талдау, ${k - 1}-бөлім`, en: `Topics and problems, part ${k - 1}` } as L)[locale];
  };
  const reviewTitle = ({ ru: "Итоговое повторение: конспект и билеты", kk: "Қорытынды қайталау: конспект және билеттер", en: "Final review: notes and questions" } as L)[locale];
  const taskPrefix = ({ ru: "Сдать", kk: "Тапсыру", en: "Submit" } as L)[locale];

  const days: StudyPlan["days"] = [];
  let sessions = 0;
  let minutes = 0;
  const add = (day: PlanItem[], item: PlanItem) => {
    day.push(item);
    if (item.kind !== "exam") {
      sessions += 1;
      minutes += toMinutes(item.end) - toMinutes(item.start);
    }
  };

  for (let d = today; d <= lastExam; d = addDays(d, 1)) {
    const items: PlanItem[] = [];
    const examToday = upcoming.find((e) => e.date === d);
    if (examToday) {
      add(items, {
        date: d,
        start: examToday.start,
        end: `${String(Math.floor(toMinutes(examToday.start) / 60) + 3).padStart(2, "0")}:${examToday.start.slice(3)}`,
        kind: "exam",
        courseName: examToday.courseName,
        title: `${({ ru: "Экзамен", kk: "Емтихан", en: "Exam" } as L)[locale]}${examToday.room ? ` · ${({ ru: "ауд.", kk: "ауд.", en: "room" } as L)[locale]} ${examToday.room}` : ""}`,
      });
    }

    // Свободные окна дня
    const lessons = (await provider.getSchedule(user, d)).filter((l) => !l.cancelled);
    const busy = new Set(lessons.map((l) => l.period));
    const isSunday = weekdayOf(d) === 7;
    let slots: [string, string][] = isSunday ? SUNDAY : [...PERIODS.filter((p) => p >= 2 && !busy.has(p)).map((p) => BELLS[p]), EVENING];
    if (examToday) slots = slots.filter(([s]) => toMinutes(s) >= toMinutes(examToday.start) + 4 * 60); // после экзамена — только вечер
    if (d === today) slots = slots.filter(([s]) => toMinutes(s) > now.minutes + 15);
    // окна идут по времени, вечернее — последним
    const limit = isSunday ? MAX_PER_DAY.sunday : MAX_PER_DAY.weekday;
    let used = 0;

    // Накануне экзамена — обязательное итоговое повторение
    const examTomorrow = upcoming.find((e) => e.date === addDays(d, 1));
    if (examTomorrow && slots.length) {
      const [s, e] = slots.shift()!;
      add(items, { date: d, start: s, end: e, kind: "review", courseName: examTomorrow.courseName, title: reviewTitle });
      used += 1;
    }

    // Остальные окна — по принципу «ближайший срок первым», без повторов предмета за день
    const todayCourses = new Set(items.map((i) => i.courseName));
    while (used < limit && slots.length) {
      const candidates = tasks.filter((t) => t.left > 0 && t.deadline >= d).sort((a, b) => a.deadline.localeCompare(b.deadline));
      const task = candidates.find((t) => !todayCourses.has(t.course)) ?? candidates[0];
      if (!task) break;
      const [s, e] = slots.shift()!;
      const k = task.total - task.left + 1;
      add(items, {
        date: d,
        start: s,
        end: e,
        kind: task.kind,
        courseName: task.course,
        title: task.kind === "task" ? `${taskPrefix}: ${task.title}` : studyTitle(task.course, k, task.total),
      });
      task.left -= 1;
      todayCourses.add(task.course);
      used += 1;
    }

    if (items.length) days.push({ date: d, items: items.sort((a, b) => a.start.localeCompare(b.start)) });
  }

  return { today, exams: upcoming, days, sessions, hours: Math.round((minutes / 60) * 10) / 10, ai: Boolean(topics) };
}
