import { NextResponse } from "next/server";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { findCurrent } from "@/lib/ai/data-tools";
import { getProvider } from "@/lib/university";
import { addDays, campusNow } from "@/lib/university/time";
import type { DashboardData } from "@/lib/dashboard";
import type { Assignment, AttendanceSummary, StudentRisk } from "@/lib/university/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Сводка для главного экрана и уведомлений: ближайшая пара, пропуски, дедлайны. */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = sessionToUser(session);
  const provider = getProvider();
  const now = campusNow();

  try {
    const [today, attendance, assignments, risk] = await Promise.all([
      provider.getSchedule(user, now.date),
      user.role === "student" ? provider.getAttendance(user).catch(() => [] as AttendanceSummary[]) : Promise.resolve(null),
      provider.getAssignments(user).catch(() => [] as Assignment[]),
      user.role === "teacher" && provider.getStudentsAtRisk ? provider.getStudentsAtRisk(user).catch(() => [] as StudentRisk[]) : Promise.resolve(null),
    ]);

    // Ближайшая пара: сегодня, иначе — первая в следующие 7 дней
    let nextClass: DashboardData["nextClass"] = { status: "none", lesson: null, minutes: null, date: null };
    const cur = findCurrent(today, now.minutes);
    if (cur.lesson && (cur.status === "now" || cur.status === "next")) {
      nextClass = { status: cur.status, lesson: cur.lesson, minutes: cur.minutes, date: null };
    } else {
      for (let i = 1; i <= 7; i++) {
        const date = addDays(now.date, i);
        const lesson = (await provider.getSchedule(user, date)).find((l) => !l.cancelled);
        if (lesson) {
          nextClass = { status: "next", lesson, minutes: null, date };
          break;
        }
      }
    }

    const nowMs = Date.now();
    const deadlines = assignments
      .filter((a) => a.status !== "submitted" && a.status !== "graded" && a.dueAt && new Date(a.dueAt).getTime() > nowMs - 86_400_000)
      .sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""))
      .slice(0, 5);

    const worst = attendance?.length
      ? [...attendance].sort((a, b) => a.remainingBeforeLimit - b.remainingBeforeLimit || b.absences - a.absences)[0]
      : null;

    const data: DashboardData = {
      now: new Date().toISOString(),
      nextClass,
      todayCount: today.filter((l) => !l.cancelled).length,
      attendance: attendance
        ? {
            totalAbsences: attendance.reduce((s, a) => s + a.absences, 0),
            atRisk: attendance.filter((a) => a.status !== "ok").length,
            worst,
          }
        : null,
      deadlines,
      studentsAtRisk: risk,
    };
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[dashboard] error:", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
