import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { rateLimit } from "@/lib/auth/rate-limit";
import { checkIn } from "@/lib/checkin/store";
import { verifyToken } from "@/lib/checkin/token";
import { getProvider } from "@/lib/university";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  s: z.string().min(6).max(40),
  t: z.string().min(1).max(64),
  d: z.string().min(8).max(64), // id устройства (случайный, хранится в браузере)
});

/** POST — студент отмечается по отсканированному QR. */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const user = sessionToUser(session);
  if (user.role !== "student") return NextResponse.json({ ok: false, error: "student_only" }, { status: 403 });

  const rl = rateLimit(`checkin:${user.id}`, 10, 60_000);
  if (!rl.ok) return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "not_found" }, { status: 400 });
  const { s, t, d } = parsed.data;

  const result = await checkIn(
      {
        sessionId: s,
        tokenOk: verifyToken(s, t),
        studentId: user.id,
        studentName: user.fullName,
        groupCode: user.groupCode ?? null,
        deviceId: d,
      },
      getProvider(),
    );
  return NextResponse.json(result, { status: result.ok ? 200 : 409, headers: { "Cache-Control": "no-store" } });
}
