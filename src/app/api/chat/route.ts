import { NextResponse } from "next/server";
import { z } from "zod";
import { config } from "@/lib/config";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { rateLimit } from "@/lib/auth/rate-limit";
import { getProvider } from "@/lib/university";
import { runRuleEngine } from "@/lib/ai/rule-engine";
import { runLlmEngine } from "@/lib/ai/llm-engine";
import { ATTACHMENT_MIME, runAttachment } from "@/lib/ai/attachment";
import { INTENTS, type EngineContext, type StreamEvent } from "@/lib/ai/types";
import { LOCALES } from "@/lib/i18n/locales";
import { recordFeedback } from "@/lib/feedback-log";
import type { AssistantResponse } from "@/lib/ai/types";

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
  /** true — ответ приходит потоком NDJSON (этапы → текст по частям → итог) */
  stream: z.boolean().optional(),
  /** фото или PDF для разбора (base64, до ~3 МБ: лимит тела запроса на Vercel — 4,5 МБ) */
  attachment: z
    .object({
      name: z.string().trim().min(1).max(200),
      mime: z.enum(ATTACHMENT_MIME),
      data: z.string().min(16).max(4_200_000).regex(/^[A-Za-z0-9+/]+=*$/),
    })
    .optional(),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const rl = rateLimit(`chat:${session.sub}`, config.chatRateLimitPerMinute, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfterSec }, { status: 429 });

  const { message, engine, locale, history, lastIntent, stream, attachment } = parsed.data;
  const user = sessionToUser(session);
  const provider = getProvider();
  // с файлом всегда работает мультимодальная модель; без файла — выбранный движок
  const run = (ctx: EngineContext) =>
    attachment
      ? runAttachment(ctx, user, attachment)
      : engine === "llm"
        ? runLlmEngine(ctx, user, provider)
        : runRuleEngine(ctx, user, provider);
  const baseCtx: EngineContext = { message, locale, history, lastIntent: lastIntent ?? null };
  // вопрос без ответа в базе знаний — в разбор «чего не хватает» (без файла: там свой сценарий)
  const logMiss = async (r: AssistantResponse) => {
    if (!r.miss || attachment) return;
    await recordFeedback({ id: r.id, kind: "miss", intent: r.intent, engine: r.engine, model: r.model ?? null, locale, role: session.role, question: message, answer: r.reply, sources: [] }).catch((e) =>
      console.error("[feedback] miss log failed:", e),
    );
  };

  if (stream) {
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        const send = (e: StreamEvent) => {
          if (closed) return;
          try {
            controller.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
          } catch {
            closed = true; // клиент ушёл
          }
        };
        try {
          const response = await run({ ...baseCtx, onEvent: send });
          send({ type: "done", response });
          await logMiss(response);
        } catch (e) {
          console.error("[chat] stream error:", e);
          send({ type: "error" });
        }
        if (!closed) controller.close();
      },
    });
    return new Response(body, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  }

  try {
    const result = await run(baseCtx);
    await logMiss(result);
    return NextResponse.json(result);
  } catch (e) {
    console.error("[chat] error:", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
