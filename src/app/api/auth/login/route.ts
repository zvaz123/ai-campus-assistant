import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { config } from "@/lib/config";
import { createSessionToken, isAuthConfigured, SESSION_COOKIE } from "@/lib/auth/session";
import { rateLimit } from "@/lib/auth/rate-limit";
import { getProvider } from "@/lib/university";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  email: z.string().trim().toLowerCase().min(3).max(120),
  password: z.string().min(1).max(200),
});

const EMAIL_RE = /^[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})$/i;

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "missing_fields" }, { status: 400 });
  const { email, password } = parsed.data;

  const domain = email.match(EMAIL_RE)?.[1]?.toLowerCase();
  if (!domain || !config.allowedEmailDomains.includes(domain)) {
    return NextResponse.json({ error: "domain", domains: config.allowedEmailDomains }, { status: 400 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  for (const [key, limit] of [[`login:ip:${ip}`, 20], [`login:email:${email}`, 6]] as const) {
    const rl = rateLimit(key, limit, 15 * 60_000);
    if (!rl.ok) return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfterSec }, { status: 429 });
  }

  if (!isAuthConfigured()) return NextResponse.json({ error: "server_config" }, { status: 500 });

  let user;
  try {
    user = await getProvider().authenticate(email, password);
  } catch (e) {
    console.error("[auth] provider error:", (e as Error).message);
    return NextResponse.json({ error: "provider_unavailable" }, { status: 503 });
  }
  if (!user) return NextResponse.json({ error: "invalid" }, { status: 401 });

  const token = await createSessionToken(
    { sub: user.id, email: user.email, name: user.fullName, role: user.role, group: user.groupCode, faculty: user.faculty },
    config.sessionHours,
  );
  const res = NextResponse.json({ ok: true, user: { name: user.fullName, role: user.role } });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    // Secure — когда сайт открыт по HTTPS (напрямую или через nginx/Vercel с X-Forwarded-Proto).
    // По http://IP:3000 во внутренней сети cookie без Secure, иначе браузер её не сохранит.
    secure: isHttps(req),
    sameSite: "lax",
    path: "/",
    maxAge: config.sessionHours * 3600,
  });
  return res;
}

function isHttps(req: NextRequest): boolean {
  if (process.env.COOKIE_SECURE) return process.env.COOKIE_SECURE === "true";
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return (proto ?? req.nextUrl.protocol.replace(":", "")) === "https";
}
