import { NextResponse } from "next/server";
import { getSession, sessionToUser } from "@/lib/auth/server";
import { buildBriefing } from "@/lib/briefing";
import { isLocale } from "@/lib/i18n/locales";
import { buildInsights } from "@/lib/insights";
import { getProvider } from "@/lib/university";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET ?locale=ru — риски («бот пишет первым»).
 * GET ?locale=ru&briefing=1 — утренняя сводка (текст для озвучки + погода + риски).
 */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = sessionToUser(session);
  const url = new URL(req.url);
  const l = url.searchParams.get("locale");
  const locale = isLocale(l) ? l : "ru";
  try {
    if (url.searchParams.get("briefing")) {
      return NextResponse.json(await buildBriefing(user, getProvider(), locale), { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ items: await buildInsights(user, getProvider(), locale) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[insights] error:", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
