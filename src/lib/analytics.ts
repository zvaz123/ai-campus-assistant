import "server-only";
/**
 * Аналитика преподавателя: тепловая карта посещаемости групп (день недели × пара)
 * и список студентов, которые, вероятно, не сдадут — по прогнозу итога и пропускам за семестр.
 */
import { config } from "@/lib/config";
import { forecastGrade } from "@/lib/forecast";
import type { CampusUser, HeatCell, UniversityProvider } from "@/lib/university/types";

export type RiskReason = "not_admitted" | "low_forecast" | "semester_limit" | "semester_near" | "course_absences" | "overdue" | "low_rk";

export interface StudentOutlook {
  studentName: string;
  groupCode: string;
  courseName: string;
  final: number;
  letter: string;
  risk: "high" | "medium";
  reasons: RiskReason[];
  semesterUnexcused: number;
}

export interface TeacherAnalytics {
  groups: { groupCode: string; cells: HeatCell[]; average: number; worst: HeatCell | null; best: HeatCell | null }[];
  students: StudentOutlook[];
  limit: number;
}

export async function buildTeacherAnalytics(user: CampusUser, provider: UniversityProvider): Promise<TeacherAnalytics> {
  const limit = config.semesterAbsenceLimit;
  if (!provider.getTeacherAnalytics) return { groups: [], students: [], limit };
  const { cells, students } = await provider.getTeacherAnalytics(user);

  const groupCodes = [...new Set(cells.map((c) => c.groupCode))].sort();
  const groups = groupCodes.map((g) => {
    const list = cells.filter((c) => c.groupCode === g);
    const weighted = list.reduce((s, c) => s + c.rate * Math.max(1, c.lessons), 0) / Math.max(1, list.reduce((s, c) => s + Math.max(1, c.lessons), 0));
    const sorted = [...list].sort((a, b) => a.rate - b.rate);
    return { groupCode: g, cells: list, average: Math.round(weighted * 10) / 10, worst: sorted[0] ?? null, best: sorted[sorted.length - 1] ?? null };
  });

  const warnAt = Math.max(config.hoursPerPair * 2, Math.round(limit * 0.2));
  const outlook: StudentOutlook[] = [];
  for (const s of students) {
    const f = forecastGrade({ rk1: s.rk1, rk2: s.rk2, absences: s.absences, held: s.held, submitted: s.submitted, pending: 0, overdue: s.overdue });
    const reasons: RiskReason[] = [];
    const semLeft = limit - s.semesterUnexcused;
    if (f && f.admission < 50) reasons.push("not_admitted");
    else if (f && f.final < 50) reasons.push("low_forecast");
    if (semLeft <= 0) reasons.push("semester_limit");
    else if (semLeft <= warnAt) reasons.push("semester_near");
    if (s.held > 0 && s.absences / s.held >= 0.15) reasons.push("course_absences");
    if (s.overdue > 0) reasons.push("overdue");
    if (s.rk1 !== null && s.rk1 < 60) reasons.push("low_rk");
    const high = reasons.some((r) => r === "not_admitted" || r === "low_forecast" || r === "semester_limit");
    const medium = !high && (reasons.length >= 2 || (f !== null && f.final < 65));
    if (!high && !medium) continue;
    outlook.push({
      studentName: s.studentName,
      groupCode: s.groupCode,
      courseName: s.courseName,
      final: f?.final ?? 0,
      letter: f?.letter.letter ?? "—",
      risk: high ? "high" : "medium",
      reasons,
      semesterUnexcused: s.semesterUnexcused,
    });
  }
  outlook.sort((a, b) => (a.risk === b.risk ? a.final - b.final : a.risk === "high" ? -1 : 1));
  return { groups, students: outlook, limit };
}
