import { NextResponse } from "next/server";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { isLocale } from "@/lib/i18n/locales";
import { buildPlan } from "@/lib/planner";
import { getProvider } from "@/lib/university";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GET ?locale=ru — план подготовки к сессии (для студента). */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = sessionToUser(session);
  if (user.role !== "student") return NextResponse.json({ error: "student_only" }, { status: 403 });
  const l = new URL(req.url).searchParams.get("locale");
  try {
    return NextResponse.json(await buildPlan(user, getProvider(), isLocale(l) ? l : "ru"), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[planner] error:", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
