import "server-only";
/**
 * Достижения студента: серия дней без пропусков, значки и рейтинг групп по посещаемости.
 * Значки считаются по реальным данным: пропуски за семестр, оценки, задания.
 */
import { admissionRating } from "@/lib/grading";
import { semesterSummary } from "@/lib/university/attendance-math";
import type { Assignment, CampusUser, UniversityProvider } from "@/lib/university/types";

export type BadgeId =
  | "streak5"
  | "streak10"
  | "streak20"
  | "discipline"
  | "farFromLimit"
  | "excellent"
  | "admittedAll"
  | "noDebts"
  | "onTime";

export interface Badge {
  id: BadgeId;
  earned: boolean;
  /** прогресс к значку (для незаработанных) */
  value: number;
  target: number;
}

export interface Achievements {
  streak: number;
  bestPossible: number;
  badges: Badge[];
  ranking: { groupCode: string; attendancePercent: number; students: number; mine: boolean }[];
  myRank: number | null;
}

export async function buildAchievements(user: CampusUser, provider: UniversityProvider): Promise<Achievements> {
  const [streak, attendance, grades, assignments, ranking] = await Promise.all([
    provider.getPresenceStreak ? provider.getPresenceStreak(user).catch(() => 0) : Promise.resolve(0),
    provider.getAttendance(user).catch(() => []),
    provider.getGrades(user).catch(() => []),
    provider.getAssignments(user).catch(() => [] as Assignment[]),
    provider.getGroupRanking ? provider.getGroupRanking(user).catch(() => []) : Promise.resolve([]),
  ]);

  const sem = semesterSummary(attendance);
  const adms = grades.map((g) => admissionRating(g.rk1, g.rk2)).filter((x): x is number => x !== null);
  const excellent = adms.filter((a) => a >= 90).length;
  const overdue = assignments.filter((a) => a.dueAt && a.status !== "submitted" && a.status !== "graded" && new Date(a.dueAt).getTime() < Date.now()).length;
  const submitted = assignments.filter((a) => a.status === "submitted" || a.status === "graded").length;

  const badge = (id: BadgeId, value: number, target: number, earned = value >= target): Badge => ({ id, earned, value: Math.min(value, target), target });
  const badges: Badge[] = [
    badge("streak5", streak, 5),
    badge("streak10", streak, 10),
    badge("streak20", streak, 20),
    // «Дисциплина»: не больше 10 неуважительных пропусков за семестр
    badge("discipline", Math.max(0, sem.limit - sem.unexcused), sem.limit - 10, sem.unexcused <= 10),
    badge("farFromLimit", sem.remaining, 20),
    badge("excellent", excellent, 3),
    badge("admittedAll", adms.filter((a) => a >= 50).length, Math.max(1, adms.length), adms.length > 0 && adms.every((a) => a >= 50)),
    badge("noDebts", overdue === 0 ? 1 : 0, 1),
    badge("onTime", submitted, 1),
  ];

  const rows = ranking.map((r) => ({ ...r, mine: r.groupCode === user.groupCode }));
  const idx = rows.findIndex((r) => r.mine);
  return { streak, bestPossible: 20, badges, ranking: rows, myRank: idx >= 0 ? idx + 1 : null };
}
