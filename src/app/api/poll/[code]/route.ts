import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/server";
import { rateLimit } from "@/lib/auth/rate-limit";
import { answer, control, getPoll, hostView, join, leave, playerView } from "@/lib/poll/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { headers: { "Cache-Control": "no-store" } };

/** GET — состояние опроса: ?host=1 — для преподавателя-владельца, иначе для участника (?p=<id участника>). */
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const p = await getPoll(code);
  if (!p) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const url = new URL(req.url);
  if (url.searchParams.get("host")) {
    const s = await getSession();
    if (!s || s.sub !== p.teacherId) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    return NextResponse.json(await hostView(p), noStore);
  }
  return NextResponse.json(await playerView(p, url.searchParams.get("p")), noStore);
}

const Op = z.discriminatedUnion("op", [
  z.object({ op: z.literal("join"), name: z.string().trim().min(1).max(30), device: z.string().min(8).max(64) }),
  z.object({ op: z.literal("answer"), pid: z.string().min(4).max(40), option: z.number().int().min(0).max(3) }),
  z.object({ op: z.literal("leave"), pid: z.string().min(4).max(40), question: z.number().int().min(0).max(29) }),
  z.object({ op: z.enum(["next", "reveal", "finish"]) }),
]);

/** POST — участник: join / answer / leave (без входа в аккаунт); преподаватель: next / reveal / finish. */
export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const p = await getPoll(code);
  if (!p) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const parsed = Op.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const body = parsed.data;

  if (body.op === "join") {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!rateLimit(`poll-join:${ip}`, 30, 60_000).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    const pid = await join(p, body.name.replace(/[<>]/g, ""), body.device);
    return NextResponse.json({ pid, ...(await playerView(p, pid)) }, noStore);
  }
  if (body.op === "answer") {
    const r = await answer(p, body.pid, body.option);
    return NextResponse.json({ result: r, ...(await playerView(p, body.pid)) }, { status: r === "ok" || r === "already" ? 200 : 409, ...noStore });
  }
  if (body.op === "leave") {
    await leave(p, body.pid, body.question);
    return NextResponse.json({ ok: true }, noStore);
  }

  const s = await getSession();
  if (!s || s.sub !== p.teacherId) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json(await hostView(await control(p, body.op)), noStore);
}
