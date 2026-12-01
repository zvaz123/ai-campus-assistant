/**
 * Этап 02 — «Database API Query». Для каждого интента вызывается строго определённая,
 * заранее написанная функция провайдера. Все запросы ограничены текущим пользователем.
 * LLM не формирует запросы к БД — это исключает SQL-инъекции и утечки чужих данных.
 */
import { config } from "@/lib/config";
import { admissionRating, examNeeded, letterFor, SCALE, weightedGpa } from "@/lib/grading";
import { courseContexts, forecastGrade } from "@/lib/forecast";
import { semesterSummary } from "@/lib/university/attendance-math";
import type { Locale } from "@/lib/i18n/locales";
import { buildPlan } from "@/lib/planner";
import type { CampusUser, Lesson, UniversityProvider } from "@/lib/university/types";
import { addDays, campusNow, resolveDay, toMinutes, weekdayOf } from "@/lib/university/time";
import type { Card, Entities, Intent } from "./types";

export interface DataResult {
  facts: Record<string, unknown> | null;
  cards: Card[];
  detail: string;
  studentOnly?: boolean;
}

const EMPTY: DataResult = { facts: null, cards: [], detail: "—" };

export function findCurrent(lessons: Lesson[], nowMin: number) {
  const active = lessons.filter((l) => !l.cancelled);
  const now = active.find((l) => toMinutes(l.start) <= nowMin && nowMin < toMinutes(l.end));
  if (now) return { status: "now" as const, lesson: now, minutes: toMinutes(now.end) - nowMin };
  const next = active.find((l) => toMinutes(l.start) > nowMin);
  if (next) return { status: "next" as const, lesson: next, minutes: toMinutes(next.start) - nowMin };
  return { status: active.length ? ("done" as const) : ("none" as const), lesson: null, minutes: null };
}

export async function fetchData(
  intent: Intent,
  entities: Entities,
  user: CampusUser,
  provider: UniversityProvider,
  locale: Locale = "ru",
): Promise<DataResult> {
  const now = campusNow();
  const course = entities.course ?? null;

  if (intent === "study_plan") {
    if (user.role !== "student") return { ...EMPTY, studentOnly: true, detail: "student_only" };
    // в чате — быстрый план без ИИ-тем; полный (с темами от ИИ) — на странице /planner
    const plan = await buildPlan(user, provider, locale, { ai: false });
    const preview = plan.days.flatMap((d) => d.items).filter((i) => i.kind !== "exam").slice(0, 4);
    return {
      facts: {
        exams: plan.exams,
        studySessions: plan.sessions,
        studyHours: plan.hours,
        firstSessions: preview,
        note: "The full day-by-day plan (exportable to a calendar) is on the /planner page — tell the student to open it.",
      },
      cards: plan.exams.length ? [{ type: "plan", exams: plan.exams, preview, sessions: plan.sessions, hours: plan.hours }] : [],
      detail: `buildPlan(user) → ${plan.exams.length} exams · ${plan.sessions} sessions`,
    };
  }

  switch (intent) {
    case "attendance": {
      if (user.role !== "student") {
        // Преподаватель: студенты его групп, близкие к лимиту пропусков
        if (!provider.getStudentsAtRisk) return { ...EMPTY, studentOnly: true, detail: "student_only" };
        const all = await provider.getStudentsAtRisk(user);
        const items = course ? all.filter((s) => s.courseName === course) : all;
        return {
          facts: {
            legend: `studentsAtRisk = students of the teacher's groups close to (warning) or over (critical) the semester limit of ${config.semesterAbsenceLimit} unexcused absences across ALL courses. Counts are in academic hours: one class period = ${config.hoursPerPair} lessons. courseName = the course with most absences.`,
            course,
            critical: items.filter((s) => s.status === "critical").length,
            warning: items.filter((s) => s.status === "warning").length,
            studentsAtRisk: items.slice(0, 15),
          },
          cards: [{ type: "at_risk", items }],
          detail: `getStudentsAtRisk(teacher) → ${all.length}${course ? ` · filter=${course} → ${items.length}` : ""}`,
        };
      }
      const items = await provider.getAttendance(user);
      const focus = course ? items.find((i) => i.courseName === course) ?? null : null;
      const sorted = focus ? [focus, ...items.filter((i) => i !== focus)] : items;
      const totals = items.reduce((a, i) => ({ absences: a.absences + i.absences, excused: a.excused + i.excused }), {
        absences: 0,
        excused: 0,
      });
      const semester = semesterSummary(items);
      // по дисциплинам — только статистика; лимит общий на семестр
      const perCourse = (i: (typeof items)[number]) => ({
        courseName: i.courseName,
        absences: i.absences,
        excused: i.excused,
        unexcused: Math.max(0, i.absences - i.excused),
        held: i.held,
        totalLessons: i.totalLessons,
        attendancePercent: i.attendancePercent,
      });
      return {
        facts: {
          legend:
            `All counts are in academic hours (lessons): one class period ("пара") = ${config.hoursPerPair} lessons, so missing a whole class = ${config.hoursPerPair} absences and missing half a class = 1. ` +
            `There is NO per-course limit: the limit is ${semester.limit} UNEXCUSED absences for the whole semester across ALL courses (semester.remaining = how many are still allowed). ` +
            "absences = all missed lessons (excused included); excused = with a valid reason (not counted toward the limit).",
          semester,
          focus: focus ? perCourse(focus) : null,
          totals,
          items: focus ? undefined : items.map(perCourse),
        },
        cards: items.length ? [{ type: "attendance", items: sorted, focus: focus?.courseName ?? null, semester }] : [],
        detail: `getAttendance(user) → ${items.length} rows${focus ? ` · focus=${focus.courseName}` : ""}`,
      };
    }

    case "grades": {
      if (user.role !== "student") return { ...EMPTY, studentOnly: true, detail: "student_only" };
      const [items, attendance, assignments] = await Promise.all([
        provider.getGrades(user),
        provider.getAttendance(user).catch(() => []),
        provider.getAssignments(user).catch(() => []),
      ]);
      const focus = course ? items.find((i) => i.courseName === course) ?? null : null;
      const sorted = focus ? [focus, ...items.filter((i) => i !== focus)] : items;
      // прогноз экзамена для выбранной дисциплины: сколько нужно на A / B / C / D
      const adm = focus ? admissionRating(focus.rk1, focus.rk2) : null;
      const examForecast =
        adm === null ? undefined : ["A", "B", "C", "D"].map((l) => ({ letter: l, ...examNeeded(adm, SCALE.find((s) => s.letter === l)!) }));
      // прогноз итога «если всё пойдёт так же» (РК1 + посещаемость + задания)
      const ctx = courseContexts(attendance, assignments);
      const trend = Object.fromEntries(
        items.map((g) => {
          const f = forecastGrade({ ...(ctx[g.courseName] ?? { absences: 0, held: 0, submitted: 0, pending: 0, overdue: 0 }), rk1: g.rk1, rk2: g.rk2 });
          return [g.courseName, f ? { final: f.final, letter: f.letter.letter, factors: f.factors } : null];
        }),
      );
      const trendGpa = weightedGpa(
        items.filter((g) => trend[g.courseName]).map((g) => ({ gpa: letterFor(trend[g.courseName]!.final).gpa, credits: g.credits })),
      );
      return {
        facts: {
          rules:
            "admission = (RK1 + RK2) / 2 (if RK2 is missing it is assumed equal to RK1); exam admission needs admission >= 50; final = 0.6 × admission + 0.4 × exam; the exam itself must be >= 50. examForecast gives the exam score needed for each letter (kind=need → exam, impossible → out of reach, not_admitted). trend = forecast of the final grade if things continue as now (attendance and assignments affect RK2 and the exam); factors are points added/removed; say it is an estimate.",
          focus,
          examForecast,
          trend: focus ? { [focus.courseName]: trend[focus.courseName] } : trend,
          trendGpa,
          items: focus ? undefined : items,
        },
        cards: items.length ? [{ type: "grades", items: sorted, focus: focus?.courseName ?? null }] : [],
        detail: `getGrades(user) → ${items.length} rows`,
      };
    }

    case "schedule": {
      const date = resolveDay(entities.day, now.date);
      const lessons = await provider.getSchedule(user, date);
      return {
        facts: { date, weekday: weekdayOf(date), isToday: date === now.date, lessons },
        cards: [{ type: "schedule", date, lessons, role: user.role }],
        detail: `getSchedule(user, ${date}) → ${lessons.length} lessons`,
      };
    }

    case "current_class": {
      const lessons = await provider.getSchedule(user, now.date);
      // «Где пара по физике?» — текущее/ближайшее занятие именно по этому предмету
      if (course) {
        const todayCur = findCurrent(lessons.filter((l) => l.courseName === course), now.minutes);
        if (todayCur.lesson) {
          return {
            facts: { now: now.time, date: now.date, course, ...todayCur },
            cards: [
              { type: "current_class", status: todayCur.status, lesson: todayCur.lesson, minutes: todayCur.minutes },
              { type: "schedule", date: now.date, lessons, highlightPeriod: todayCur.lesson.period, role: user.role },
            ],
            detail: `getSchedule(user, today) → ${lessons.length} lessons · course=${course} · status=${todayCur.status}`,
          };
        }
        for (let i = 1; i <= 7; i++) {
          const date = addDays(now.date, i);
          const dayLessons = await provider.getSchedule(user, date);
          const lesson = dayLessons.find((l) => l.courseName === course && !l.cancelled);
          if (lesson) {
            return {
              facts: { now: now.time, date: now.date, course, status: "next", lesson, minutes: null },
              cards: [
                { type: "current_class", status: "next", lesson, minutes: null, otherDay: true },
                { type: "schedule", date, lessons: dayLessons, highlightPeriod: lesson.period, role: user.role },
              ],
              detail: `next "${course}" lesson → ${date} period ${lesson.period}`,
            };
          }
        }
      }
      const cur = findCurrent(lessons, now.minutes);
      return {
        facts: { now: now.time, date: now.date, ...cur },
        cards: [
          { type: "current_class", status: cur.status, lesson: cur.lesson, minutes: cur.minutes },
          ...(lessons.length ? [{ type: "schedule" as const, date: now.date, lessons, highlightPeriod: cur.lesson?.period ?? null, role: user.role }] : []),
        ],
        detail: `getSchedule(user, today) → ${lessons.length} lessons · status=${cur.status}`,
      };
    }

    case "room_location": {
      let query = entities.room ?? "";
      // «Где пара по физике?» — ищем аудиторию ближайшего занятия по предмету
      if (!query && course) {
        // ближайшее занятие по предмету: сегодня (ещё не закончилось) или в следующие 7 дней
        for (let i = 0; i < 8 && !query; i++) {
          const date = addDays(now.date, i);
          const lessons = await provider.getSchedule(user, date);
          const lesson = lessons.find((l) => l.courseName === course && !l.cancelled && (i > 0 || toMinutes(l.end) > now.minutes));
          if (lesson) query = lesson.room;
        }
      }
      const items = query ? await provider.findRooms(query) : [];
      return {
        facts: { query, rooms: items },
        cards: items.length ? [{ type: "rooms", items, query }] : [],
        detail: `findRooms("${query}") → ${items.length}`,
      };
    }

    case "homework": {
      const all = await provider.getAssignments(user);
      const items = course ? all.filter((a) => a.courseName === course) : all;
      const ordered = [...items].sort((a, b) => {
        const pa = a.status === "submitted" || a.status === "graded" ? 1 : 0;
        const pb = b.status === "submitted" || b.status === "graded" ? 1 : 0;
        return pa - pb || (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999");
      });
      return {
        facts: { course, now: new Date().toISOString(), items: ordered.slice(0, 8) },
        cards: ordered.length ? [{ type: "homework", items: ordered, focus: course }] : [],
        detail: `getAssignments(user) → ${all.length}${course ? ` · filter=${course} → ${items.length}` : ""}`,
      };
    }

    case "finance": {
      if (user.role !== "student") return { ...EMPTY, studentOnly: true, detail: "student_only" };
      const data = await provider.getFinance(user);
      return {
        facts: { finance: data },
        cards: data ? [{ type: "finance", data }] : [],
        detail: `getFinance(user) → ${data ? "1 row" : "no data"}`,
      };
    }

    default:
      return EMPTY;
  }
}
