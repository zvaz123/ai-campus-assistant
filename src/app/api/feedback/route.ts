import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/server";
import { rateLimit } from "@/lib/auth/rate-limit";
import { INTENTS } from "@/lib/ai/types";
import { clearFeedback, listFeedback, recordFeedback, resolveFeedback, summarize } from "@/lib/feedback-log";
import { LOCALES } from "@/lib/i18n/locales";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  id: z.string().min(1).max(80),
  rating: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
  intent: z.enum(INTENTS),
  engine: z.enum(["rules", "llm"]),
  model: z.string().max(80).nullish(),
  locale: z.enum(LOCALES).nullish(),
  /** только для 👎: вопрос и ответ — чтобы понять, что пошло не так */
  question: z.string().max(1000).nullish(),
  answer: z.string().max(8000).nullish(),
  sources: z.array(z.string().max(200)).max(6).default([]),
});

/** POST — оценка ответа 👍/👎 (0 — оценку сняли). */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rl = rateLimit(`feedback:${session.sub}`, 60, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const { id, rating, intent, engine, model, locale, question, answer, sources } = parsed.data;
  if (rating === 0) await clearFeedback(id);
  else
    await recordFeedback({ id, kind: rating === 1 ? "up" : "down", intent, engine, model: model ?? null, locale: locale ?? null, role: session.role, question, answer, sources });
  return NextResponse.json({ ok: true });
}

/** GET — журнал и сводка (только преподаватели). */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (session.role !== "teacher") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const items = await listFeedback();
  return NextResponse.json({ summary: summarize(items), items: items.filter((x) => x.kind !== "up").slice(0, 300) }, { headers: { "Cache-Control": "no-store" } });
}

const Patch = z.object({ ids: z.array(z.string().min(1).max(80)).min(1).max(100), resolved: z.boolean() });

/** PATCH — отметить вопросы решёнными (ответ добавлен в базу знаний). */
export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (session.role !== "teacher") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const parsed = Patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  await Promise.all(parsed.data.ids.map((id) => resolveFeedback(id, parsed.data.resolved)));
  return NextResponse.json({ ok: true });
}
