import { NextResponse } from "next/server";
import { z } from "zod";
import { config } from "@/lib/config";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { rateLimit } from "@/lib/auth/rate-limit";
import { getProvider } from "@/lib/university";
import { runRuleEngine } from "@/lib/ai/rule-engine";
import { runLlmEngine } from "@/lib/ai/llm-engine";
import { INTENTS } from "@/lib/ai/types";
import { LOCALES } from "@/lib/i18n/locales";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  message: z.string().trim().min(1).max(1000),
  engine: z.enum(["rules", "llm"]),
  locale: z.enum(LOCALES),
  lastIntent: z.enum(INTENTS).nullish(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .max(12)
    .default([]),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const rl = rateLimit(`chat:${session.sub}`, config.chatRateLimitPerMinute, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfterSec }, { status: 429 });

  const { message, engine, locale, history, lastIntent } = parsed.data;
  const user = sessionToUser(session);
  const provider = getProvider();
  try {
    const ctx = { message, locale, history, lastIntent: lastIntent ?? null };
    const result = engine === "llm" ? await runLlmEngine(ctx, user, provider) : await runRuleEngine(ctx, user, provider);
    return NextResponse.json(result);
  } catch (e) {
    console.error("[chat] error:", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
