import { NextResponse } from "next/server";
import { buildTeacherAnalytics } from "@/lib/analytics";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { getProvider } from "@/lib/university";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — тепловая карта посещаемости и прогноз «кто, вероятно, не сдаст» (только преподаватель). */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = sessionToUser(session);
  if (user.role !== "teacher") return NextResponse.json({ error: "teacher_only" }, { status: 403 });
  try {
    return NextResponse.json(await buildTeacherAnalytics(user, getProvider()), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[analytics] error:", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
