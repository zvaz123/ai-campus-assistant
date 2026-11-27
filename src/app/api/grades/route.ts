import { NextResponse } from "next/server";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { getProvider } from "@/lib/university";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Оценки студента для калькулятора GPA. */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = sessionToUser(session);
  if (user.role !== "student") return NextResponse.json({ error: "student_only" }, { status: 403 });
  try {
    const items = await getProvider().getGrades(user);
    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[grades] error:", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
