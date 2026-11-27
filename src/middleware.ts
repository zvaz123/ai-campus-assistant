import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

/** Защита маршрутов: чат и API доступны только после входа. */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname.startsWith("/api/chat")) {
    if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.next();
  }
  if (pathname === "/login") {
    if (!session) return NextResponse.next();
    // уже вошли — сразу туда, куда шли (например, на QR-отметку)
    const next = req.nextUrl.searchParams.get("next");
    return NextResponse.redirect(new URL(safeNext(next), req.url));
  }
  if (pathname === "/" || pathname.startsWith("/chat")) {
    if (!session) return NextResponse.redirect(new URL("/login", req.url));
    if (pathname === "/") return NextResponse.redirect(new URL("/chat", req.url));
  }
  return NextResponse.next();
}

/** Только внутренние пути: защита от перенаправления на чужие сайты. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/chat";
}

export const config = {
  matcher: ["/", "/login", "/chat/:path*", "/api/chat/:path*"],
};
