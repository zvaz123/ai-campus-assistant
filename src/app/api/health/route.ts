import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { getProvider } from "@/lib/university";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import { knowledgeStats } from "@/lib/ai/rag";
import { isMoodleConfigured } from "@/lib/university/moodle";
import { kvBackend } from "@/lib/kv";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Диагностика без секретов: какой источник данных подключён и доступен ли он. */
export async function GET() {
  const health = await getProvider().health();
  return NextResponse.json({
    status: health.ok ? "ok" : "degraded",
    dataProvider: health.provider,
    dataProviderOk: health.ok,
    dataProviderDetails: health.ok ? health.details ?? null : "unavailable — see server logs",
    demo: config.isDemo,
    gemini: isGeminiConfigured() ? { configured: true, model: config.geminiModel } : { configured: false },
    moodle: isMoodleConfigured(),
    // общее хранилище для QR-отметки и живого опроса: redis — работает на нескольких серверах Vercel
    sharedStore: kvBackend(),
    knowledge: knowledgeStats(),
    time: new Date().toISOString(),
  });
}
