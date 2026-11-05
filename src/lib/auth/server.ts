import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken, type SessionPayload } from "./session";
import type { CampusUser } from "@/lib/university/types";

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

export function sessionToUser(s: SessionPayload): CampusUser {
  return {
    id: s.sub,
    email: s.email,
    fullName: s.name,
    role: s.role,
    groupCode: s.group ?? null,
    faculty: s.faculty ?? null,
  };
}
