import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/server";
import { rateLimit } from "@/lib/auth/rate-limit";
import { INTENTS } from "@/lib/ai/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  id: z.string().min(1).max(80),
  rating: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
  intent: z.enum(INTENTS),
  engine: z.enum(["rules", "llm"]),
  model: z.string().max(80).nullish(),
});

/** Сводка оценок в памяти сервера (для пилота); подробности — в логах Vercel по метке [feedback]. */
const g = globalThis as unknown as { __feedback?: Map<string, { up: number; down: number }> };
const stats = (g.__feedback ??= new Map());

/**
 * POST — оценка ответа 👍/👎. Сохраняется только оценка, тема (интент) и движок —
 * без текста вопроса и ответа, чтобы не собирать персональные данные.
 */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rl = rateLimit(`feedback:${session.sub}`, 60, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const { id, rating, intent, engine, model } = parsed.data;
  const key = `${engine}:${intent}`;
  const s = stats.get(key) ?? { up: 0, down: 0 };
  if (rating === 1) s.up += 1;
  if (rating === -1) s.down += 1;
  stats.set(key, s);
  console.info(`[feedback] ${JSON.stringify({ id, rating, intent, engine, model: model ?? null, role: session.role, at: new Date().toISOString() })}`);
  return NextResponse.json({ ok: true });
}

/** GET — сводка оценок по темам (только для преподавателей). */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (session.role !== "teacher") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json({ items: [...stats].map(([key, v]) => ({ key, ...v })) });
}
