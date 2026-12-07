import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/auth/rate-limit";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { JournalRefusal, statusOf } from "@/lib/journal";
import type { CampusUser } from "@/lib/university/types";

/** Общая проверка для методов журнала: вход, роль, частота; отказы журнала → коды HTTP. */
export async function asTeacher(run: (teacher: CampusUser) => Promise<unknown>) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = sessionToUser(session);
  if (user.role !== "teacher") return NextResponse.json({ error: "teacher_only" }, { status: 403 });
  if (!rateLimit(`journal:${user.id}`, 120, 60_000).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  try {
    const result = await run(user);
    if (result instanceof NextResponse) return result;
    return NextResponse.json(result ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof JournalRefusal) return NextResponse.json({ error: e.code }, { status: statusOf(e.code) });
    console.error("[journal]", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
