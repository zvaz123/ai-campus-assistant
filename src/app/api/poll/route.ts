import { NextResponse } from "next/server";
import { z } from "zod";
import { LOCALES } from "@/lib/i18n/locales";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { createPoll, DEFAULT_TIME, hostView, TIME_CHOICES } from "@/lib/poll/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  title: z.string().trim().max(120).default(""),
  questions: z
    .array(
      z.object({
        question: z.string().trim().min(1).max(400),
        options: z.array(z.string().trim().min(1).max(200)).min(2).max(4),
        answer: z.number().int().min(0).max(3).nullish(),
        time: z
          .number()
          .int()
          .refine((n) => (TIME_CHOICES as readonly number[]).includes(n))
          .default(DEFAULT_TIME),
      }),
    )
    .min(1)
    .max(30),
  strict: z.boolean().default(true),
  lang: z.enum(LOCALES).optional(),
});

/** POST — создать живой опрос (только преподаватель). */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = sessionToUser(session);
  if (user.role !== "teacher") return NextResponse.json({ error: "teacher_only" }, { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const questions = parsed.data.questions.map((q) => ({ ...q, answer: typeof q.answer === "number" && q.answer < q.options.length ? q.answer : null }));
  const p = await createPoll(user.id, parsed.data.title, questions, parsed.data.strict, parsed.data.lang);
  return NextResponse.json(await hostView(p), { headers: { "Cache-Control": "no-store" } });
}
