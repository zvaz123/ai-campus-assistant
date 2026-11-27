import "server-only";
import { randomBytes } from "node:crypto";
import { config } from "@/lib/config";
import type { UniversityProvider } from "@/lib/university/types";
import { currentToken } from "./token";
import type { CheckinView, ManualMark, RosterEntry } from "./types";

/**
 * Сессии QR-отметки. Хранятся в памяти сервера: для пилота и демо этого достаточно
 * (отметка длится 15 минут). Итоговые отметки сразу пишутся в БД через провайдер
 * (recordAttendance). Для нескольких серверов сессии нужно перенести в Redis / БД.
 */
export const SESSION_MINUTES = 15;

interface Session {
  id: string;
  teacherId: string;
  courseName: string;
  groupCode: string;
  lessonDate: string;
  period: number;
  start: string;
  end: string;
  room: string;
  building: string | null;
  startedAt: number;
  closesAt: number;
  closedAt: number | null;
  roster: RosterEntry[];
  /** отметившиеся: missed — пропущено уроков пары (0 — вся пара, 1 — полпары) */
  checkins: Map<string, { name: string; at: number; missed: number; manual: boolean }>;
  /** устройство → студент: с одного телефона отмечается только один человек */
  devices: Map<string, string>;
  absentRecorded: boolean;
}

const g = globalThis as unknown as { __checkinSessions?: Map<string, Session> };
const sessions = (g.__checkinSessions ??= new Map<string, Session>());

function cleanup() {
  const cutoff = Date.now() - 12 * 3600_000;
  for (const [id, s] of sessions) if (s.startedAt < cutoff) sessions.delete(id);
}

/** Закрывает сессию и отмечает отсутствующих (один раз). */
async function finalize(s: Session, provider: UniversityProvider) {
  if (!s.closedAt) s.closedAt = Math.min(Date.now(), s.closesAt);
  if (s.absentRecorded) return;
  s.absentRecorded = true;
  const absent = s.roster.filter((r) => !s.checkins.has(r.id));
  // пропуск всей пары = hoursPerPair пропусков (по умолчанию 2)
  if (absent.length) await record(s, provider, absent.map((r) => ({ id: r.id, missed: config.hoursPerPair })));
}

async function record(s: Session, provider: UniversityProvider, items: { id: string; missed: number }[]) {
  if (!provider.recordAttendance || !items.length) return;
  await provider
    .recordAttendance(items.map((i) => ({ studentId: i.id, courseName: s.courseName, date: s.lessonDate, missedHours: i.missed })))
    .catch((e) => console.error("[checkin] record:", (e as Error).message));
}

async function refresh(s: Session, provider: UniversityProvider) {
  if (!s.closedAt && Date.now() >= s.closesAt) await finalize(s, provider);
}

export function view(s: Session): CheckinView {
  const closed = Boolean(s.closedAt);
  const { token, refreshAt } = currentToken(s.id);
  const known = new Set(s.roster.map((r) => r.id));
  const entry = (id: string, name: string) => {
    const c = s.checkins.get(id);
    return { id, name, at: c?.at ?? null, missed: c ? c.missed : config.hoursPerPair, manual: c?.manual ?? false };
  };
  const roster = [
    ...s.roster.map((r) => entry(r.id, r.name)),
    // отметились, но нет в загруженном списке группы
    ...[...s.checkins].filter(([id]) => !known.has(id)).map(([id, c]) => entry(id, c.name)),
  ];
  return {
    id: s.id,
    courseName: s.courseName,
    groupCode: s.groupCode,
    lessonDate: s.lessonDate,
    period: s.period,
    start: s.start,
    end: s.end,
    room: s.room,
    building: s.building,
    startedAt: s.startedAt,
    closesAt: s.closesAt,
    closed,
    token: closed ? null : token,
    refreshAt: closed ? null : refreshAt,
    serverNow: Date.now(),
    roster,
    present: s.checkins.size,
    hoursPerPair: config.hoursPerPair,
  };
}

/** Ручная отметка преподавателем (студент без телефона, ушёл после первого урока, ошибка). */
export async function setMark(teacherId: string, id: string, studentId: string, mark: ManualMark, provider: UniversityProvider) {
  const s = sessions.get(id);
  if (!s || s.teacherId !== teacherId) return null;
  const student = s.roster.find((r) => r.id === studentId) ?? (s.checkins.has(studentId) ? { id: studentId, name: s.checkins.get(studentId)!.name } : null);
  if (!student) return null;
  const prev = s.checkins.get(studentId);
  if (mark === "absent") {
    s.checkins.delete(studentId);
    // если отметка уже закрыта или студент был отмечен — сразу записываем пропуск пары
    if (s.closedAt || prev) await record(s, provider, [{ id: studentId, missed: config.hoursPerPair }]);
  } else {
    const missed = mark === "half" ? Math.floor(config.hoursPerPair / 2) : 0;
    s.checkins.set(studentId, { name: student.name, at: prev?.at ?? Date.now(), missed, manual: prev ? prev.manual : true });
    await record(s, provider, [{ id: studentId, missed }]);
  }
  return s;
}

export async function getTeacherSession(teacherId: string, id: string | null, provider: UniversityProvider) {
  cleanup();
  const s = id
    ? sessions.get(id)
    : [...sessions.values()].filter((x) => x.teacherId === teacherId && !x.closedAt).sort((a, b) => b.startedAt - a.startedAt)[0];
  if (!s || s.teacherId !== teacherId) return null;
  await refresh(s, provider);
  return s;
}

export async function startSession(
  params: Omit<Session, "id" | "startedAt" | "closesAt" | "closedAt" | "checkins" | "devices" | "absentRecorded">,
  provider: UniversityProvider,
) {
  cleanup();
  // у преподавателя одновременно одна активная отметка
  for (const s of sessions.values()) if (s.teacherId === params.teacherId && !s.closedAt) await finalize(s, provider);
  const now = Date.now();
  const s: Session = {
    ...params,
    id: randomBytes(9).toString("base64url"),
    startedAt: now,
    closesAt: now + SESSION_MINUTES * 60_000,
    closedAt: null,
    checkins: new Map(),
    devices: new Map(),
    absentRecorded: false,
  };
  sessions.set(s.id, s);
  return s;
}

export async function closeSession(teacherId: string, id: string, provider: UniversityProvider) {
  const s = sessions.get(id);
  if (!s || s.teacherId !== teacherId) return null;
  await finalize(s, provider);
  return s;
}

export type CheckinResult =
  | { ok: true; already: boolean; courseName: string; start: string; end: string; room: string; building: string | null; groupCode: string }
  | { ok: false; error: "not_found" | "closed" | "expired" | "not_in_group" | "device" };

export async function checkIn(
  args: { sessionId: string; tokenOk: boolean; studentId: string; studentName: string; groupCode: string | null; deviceId: string },
  provider: UniversityProvider,
): Promise<CheckinResult> {
  const s = sessions.get(args.sessionId);
  if (!s) return { ok: false, error: "not_found" };
  await refresh(s, provider);
  const info = { courseName: s.courseName, start: s.start, end: s.end, room: s.room, building: s.building, groupCode: s.groupCode };
  if (s.checkins.has(args.studentId)) return { ok: true, already: true, ...info };
  if (s.closedAt) return { ok: false, error: "closed" };
  if (!args.tokenOk) return { ok: false, error: "expired" };
  const inRoster = s.roster.some((r) => r.id === args.studentId);
  if (!inRoster && args.groupCode !== s.groupCode) return { ok: false, error: "not_in_group" };
  const owner = s.devices.get(args.deviceId);
  if (owner && owner !== args.studentId) return { ok: false, error: "device" };

  s.devices.set(args.deviceId, args.studentId);
  s.checkins.set(args.studentId, { name: args.studentName, at: Date.now(), missed: 0, manual: false });
  await record(s, provider, [{ id: args.studentId, missed: 0 }]);
  return { ok: true, already: false, ...info };
}
