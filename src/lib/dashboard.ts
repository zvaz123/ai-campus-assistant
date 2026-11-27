import type { Assignment, AttendanceSummary, Lesson, StudentRisk } from "@/lib/university/types";

/** Сводка для главного экрана и уведомлений (ответ GET /api/dashboard). */
export interface DashboardData {
  now: string; // ISO — момент расчёта
  nextClass: {
    status: "now" | "next" | "none";
    lesson: Lesson | null;
    /** минут до начала (next) или до конца (now); null, если пара не сегодня */
    minutes: number | null;
    /** дата занятия, если оно не сегодня */
    date: string | null;
  };
  todayCount: number;
  attendance: { totalAbsences: number; atRisk: number; worst: AttendanceSummary | null } | null;
  deadlines: Assignment[];
  studentsAtRisk: StudentRisk[] | null;
}
