/**
 * JWT-сессии (подпись HS256 через jose). Код совместим с Edge Runtime,
 * поэтому используется и в middleware, и в API-маршрутах.
 */
import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@/lib/university/types";

export const SESSION_COOKIE = "campus_session";

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
  group?: string | null;
  faculty?: string | null;
}

const DEV_FALLBACK_SECRET = "dev-only-insecure-secret-change-me-0123456789abcdef";

function getSecret(): Uint8Array | null {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 32) return new TextEncoder().encode(secret);
  if (process.env.NODE_ENV !== "production") return new TextEncoder().encode(DEV_FALLBACK_SECRET);
  return null; // в продакшене без AUTH_SECRET вход запрещён
}

export function isAuthConfigured(): boolean {
  return getSecret() !== null;
}

export async function createSessionToken(payload: SessionPayload, hours: number): Promise<string> {
  const secret = getSecret();
  if (!secret) throw new Error("AUTH_SECRET не задан (минимум 32 символа)");
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
    group: payload.group ?? null,
    faculty: payload.faculty ?? null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setIssuer("ai-campus-assistant")
    .setExpirationTime(`${hours}h`)
    .sign(secret);
}

export async function verifySessionToken(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  const secret = getSecret();
  if (!secret) return null;
  try {
    const { payload } = await jwtVerify(token, secret, { issuer: "ai-campus-assistant" });
    if (!payload.sub || typeof payload.email !== "string") return null;
    return {
      sub: payload.sub,
      email: payload.email,
      name: String(payload.name ?? ""),
      role: payload.role === "teacher" ? "teacher" : "student",
      group: (payload.group as string | null) ?? null,
      faculty: (payload.faculty as string | null) ?? null,
    };
  } catch {
    return null;
  }
}
