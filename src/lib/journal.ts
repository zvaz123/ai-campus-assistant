/**
 * Журнал преподавателя: права и правила проверяются здесь, на сервере.
 * Преподаватель меняет только те группы и дисциплины, которые сам ведёт по расписанию.
 */
import "server-only";
import { admissionRating, MIN_ADMISSION } from "@/lib/grading";
import { addDays, campusNow } from "@/lib/university/time";
import type { CampusUser, GradeChange, GradebookRow, Lesson, Marks, ScheduleChangeInput, UniversityProvider } from "@/lib/university/types";

/** на сколько дней вперёд можно переносить и отменять пары */
export const HORIZON_DAYS = 14;

export type JournalError = "read_only" | "not_your_group" | "not_admitted" | "lesson_not_found" | "room_unknown" | "room_busy" | "empty_change";

export class JournalRefusal extends Error {
  constructor(readonly code: JournalError) {
    super(code);
  }
}

const STATUS: Record<JournalError, number> = {
  read_only: 501,
  not_your_group: 403,
  not_admitted: 422,
  lesson_not_found: 404,
  room_unknown: 422,
  room_busy: 409,
  empty_change: 422,
};
export const statusOf = (code: JournalError) => STATUS[code];

function need<K extends keyof UniversityProvider>(p: UniversityProvider, method: K): NonNullable<UniversityProvider[K]> {
  const fn = p[method];
  if (typeof fn !== "function") throw new JournalRefusal("read_only");
  return fn.bind(p) as NonNullable<UniversityProvider[K]>;
}

/** Пары преподавателя на ближайшие дни, начиная с сегодняшнего. */
export async function upcomingLessons(provider: UniversityProvider, teacher: CampusUser): Promise<Lesson[]> {
  const today = campusNow().date;
  const days = await Promise.all(Array.from({ length: HORIZON_DAYS }, (_, i) => provider.getSchedule(teacher, addDays(today, i))));
  return days.flat();
}

/** Пары «группа + дисциплина», которые преподаватель ведёт (по двум неделям расписания). */
export async function teachingUnits(provider: UniversityProvider, teacher: CampusUser): Promise<{ group: string; course: string }[]> {
  const units = new Map<string, { group: string; course: string }>();
  for (const l of await upcomingLessons(provider, teacher)) {
    if (l.group) units.set(`${l.group}|${l.courseName}`, { group: l.group, course: l.courseName });
  }
  return [...units.values()].sort((a, b) => a.group.localeCompare(b.group, "ru") || a.course.localeCompare(b.course, "ru"));
}

async function assertTeaches(provider: UniversityProvider, teacher: CampusUser, group: string, course: string) {
  const units = await teachingUnits(provider, teacher);
  if (!units.some((u) => u.group === group && u.course === course)) throw new JournalRefusal("not_your_group");
}

export async function gradebook(provider: UniversityProvider, teacher: CampusUser, group: string, course: string): Promise<GradebookRow[]> {
  await assertTeaches(provider, teacher, group, course);
  return need(provider, "getGradebook")(group, course);
}

async function assertStudent(provider: UniversityProvider, teacher: CampusUser, group: string, course: string, studentId: string) {
  const rows = await gradebook(provider, teacher, group, course);
  if (!rows.some((r) => r.studentId === studentId)) throw new JournalRefusal("not_your_group");
}

export async function gradeHistory(provider: UniversityProvider, teacher: CampusUser, group: string, course: string, studentId: string): Promise<GradeChange[]> {
  await assertStudent(provider, teacher, group, course, studentId);
  return need(provider, "getGradeHistory")(studentId, course);
}

export async function setGrade(
  provider: UniversityProvider,
  teacher: CampusUser,
  input: { group: string; course: string; studentId: string } & Marks,
): Promise<void> {
  await assertStudent(provider, teacher, input.group, input.course, input.studentId);
  const { rk1, rk2, exam } = input;
  // к экзамену допускают только с обоими рубежными контролями и рейтингом допуска не ниже 50
  if (exam !== null && (rk1 === null || rk2 === null || admissionRating(rk1, rk2)! < MIN_ADMISSION)) throw new JournalRefusal("not_admitted");
  await need(provider, "saveGrade")(input.studentId, input.course, { rk1, rk2, exam }, teacher);
}

async function findLesson(provider: UniversityProvider, teacher: CampusUser, date: string, group: string, period: number): Promise<Lesson> {
  const today = campusNow().date;
  const inRange = date >= today && date < addDays(today, HORIZON_DAYS);
  const lesson = inRange ? (await provider.getSchedule(teacher, date)).find((l) => l.group === group && l.period === period) : undefined;
  if (!lesson) throw new JournalRefusal("lesson_not_found");
  return lesson;
}

export async function changeLesson(provider: UniversityProvider, teacher: CampusUser, input: ScheduleChangeInput): Promise<void> {
  await findLesson(provider, teacher, input.date, input.group, input.period);
  const room = input.cancelled ? null : input.room;
  if (!input.cancelled && !room && !input.note) throw new JournalRefusal("empty_change");
  if (room) {
    if (!(await need(provider, "listClassrooms")()).includes(room)) throw new JournalRefusal("room_unknown");
    if (await need(provider, "isRoomBusy")(input.date, input.period, room, input.group)) throw new JournalRefusal("room_busy");
  }
  await need(provider, "saveScheduleChange")({ ...input, room });
}

export async function restoreLesson(provider: UniversityProvider, teacher: CampusUser, date: string, group: string, period: number): Promise<void> {
  await findLesson(provider, teacher, date, group, period);
  await need(provider, "removeScheduleChange")(date, group, period);
}
