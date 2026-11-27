import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Одноразовые коды для QR-отметки. Код = HMAC(секрет, id сессии + номер 15-секундного окна).
 * Подделать код без секрета сервера нельзя, а сфотографированный QR устаревает за 15–30 секунд.
 */
export const TOKEN_WINDOW_MS = 15_000;

const DEV_FALLBACK_SECRET = "dev-only-insecure-secret-change-me-0123456789abcdef";

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV !== "production") return DEV_FALLBACK_SECRET;
  throw new Error("AUTH_SECRET не задан (минимум 32 символа)");
}

const windowOf = (t: number) => Math.floor(t / TOKEN_WINDOW_MS);

function sign(sessionId: string, w: number): string {
  return createHmac("sha256", secret()).update(`checkin:${sessionId}:${w}`).digest("base64url").slice(0, 22);
}

/** Текущий код и момент, когда он сменится. */
export function currentToken(sessionId: string, now = Date.now()) {
  const w = windowOf(now);
  return { token: sign(sessionId, w), refreshAt: (w + 1) * TOKEN_WINDOW_MS };
}

/** Код действителен в своём окне и в следующем (запас на время сканирования). */
export function verifyToken(sessionId: string, token: string, now = Date.now()): boolean {
  if (!token || token.length !== 22) return false;
  const w = windowOf(now);
  const given = Buffer.from(token);
  return [w, w - 1].some((win) => {
    const expected = Buffer.from(sign(sessionId, win));
    return expected.length === given.length && timingSafeEqual(expected, given);
  });
}
