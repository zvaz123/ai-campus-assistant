import { NextResponse } from "next/server";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { buildAchievements } from "@/lib/achievements";
import { getProvider } from "@/lib/university";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — серия, значки и рейтинг групп (для студента). */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = sessionToUser(session);
  if (user.role !== "student") return NextResponse.json({ error: "student_only" }, { status: 403 });
  try {
    return NextResponse.json(await buildAchievements(user, getProvider()), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[achievements] error:", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
