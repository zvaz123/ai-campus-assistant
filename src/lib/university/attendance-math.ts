import type { AttendanceSummary, SemesterAttendance } from "./types";
import { config } from "@/lib/config";

/**
 * Общий лимит пропусков за семестр по всем дисциплинам (неуважительные, в уроках).
 * «Предупреждение» — когда до лимита осталось не больше 4 пар (8 пропусков).
 */
export function semesterSummary(items: { absences: number; excused: number }[]): SemesterAttendance {
  const absences = items.reduce((s, i) => s + i.absences, 0);
  const excused = items.reduce((s, i) => s + i.excused, 0);
  const unexcused = Math.max(0, absences - excused);
  const limit = config.semesterAbsenceLimit;
  const remaining = Math.max(0, limit - unexcused);
  const warnAt = Math.max(config.hoursPerPair * 2, Math.round(limit * 0.2));
  return {
    absences,
    excused,
    unexcused,
    limit,
    remaining,
    status: unexcused >= limit ? "critical" : remaining <= warnAt ? "warning" : "ok",
  };
}

/** Единая формула посещаемости — используется всеми провайдерами. */
export function buildAttendanceSummary(input: {
  courseName: string;
  totalLessons?: number | null;
  held: number;
  absences: number;
  excused: number;
  maxAbsences?: number | null;
}): AttendanceSummary {
  const held = Math.max(0, input.held);
  const total = Math.max(input.totalLessons ?? held, held);
  const maxAbsences =
    input.maxAbsences ?? Math.max(1, Math.floor((total * config.absenceLimitPercent) / 100));
  const unexcused = Math.max(0, input.absences - input.excused);
  const remaining = maxAbsences - unexcused;
  const percent = held > 0 ? Math.round(((held - input.absences) / held) * 1000) / 10 : 100;
  const status: AttendanceSummary["status"] =
    remaining <= 0 ? "critical" : remaining <= 2 ? "warning" : "ok";
  return {
    courseName: input.courseName,
    totalLessons: total,
    held,
    absences: input.absences,
    excused: input.excused,
    attendancePercent: percent,
    maxAbsences,
    remainingBeforeLimit: Math.max(0, remaining),
    status,
  };
}

/** Буквенная оценка по 100-балльной шкале (кредитная технология РК). */
export function letterFromScore(score: number | null | undefined): { letter: string; gpa: number } | null {
  if (score === null || score === undefined || Number.isNaN(score)) return null;
  const table: [number, string, number][] = [
    [95, "A", 4.0],
    [90, "A-", 3.67],
    [85, "B+", 3.33],
    [80, "B", 3.0],
    [75, "B-", 2.67],
    [70, "C+", 2.33],
    [65, "C", 2.0],
    [60, "C-", 1.67],
    [55, "D+", 1.33],
    [50, "D", 1.0],
    [25, "FX", 0.5],
    [0, "F", 0],
  ];
  const row = table.find(([min]) => score >= min) ?? table[table.length - 1];
  return { letter: row[1], gpa: row[2] };
}
