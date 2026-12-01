import { NextResponse } from "next/server";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { courseContexts } from "@/lib/forecast";
import { getProvider } from "@/lib/university";
import type { Assignment } from "@/lib/university/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Оценки студента для калькулятора GPA + пропуски и задания по предметам (для прогноза итога). */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = sessionToUser(session);
  if (user.role !== "student") return NextResponse.json({ error: "student_only" }, { status: 403 });
  try {
    const provider = getProvider();
    const [items, attendance, assignments] = await Promise.all([
      provider.getGrades(user),
      provider.getAttendance(user).catch(() => []),
      provider.getAssignments(user).catch(() => [] as Assignment[]),
    ]);
    return NextResponse.json({ items, context: courseContexts(attendance, assignments) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[grades] error:", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
