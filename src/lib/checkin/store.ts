import "server-only";
import { randomBytes } from "node:crypto";
import { config } from "@/lib/config";
import { kv } from "@/lib/kv";
import type { UniversityProvider } from "@/lib/university/types";
import { currentToken } from "./token";
import type { CheckinView, ManualMark, RosterEntry } from "./types";

/**
 * Сессии QR-отметки в общем хранилище (Redis на Vercel, память локально) — чтобы отметка
 * работала, даже когда запросы студентов попадают на разные серверы.
 *   ci:{id}          — сессия (меняет только преподаватель)
 *   ci:{id}:c        — отметившиеся: id студента → { name, at, missed, manual }
 *   ci:{id}:d        — устройство → id студента (HSETNX: с одного телефона — один студент)
 *   ci:t:{teacherId} — активная сессия преподавателя
 * Итоговые отметки сразу пишутся в журнал через провайдер (recordAttendance).
 */
export const SESSION_MINUTES = 15;
const TTL = 12 * 3600;

export interface Session {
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
  absentRecorded: boolean;
}

/** missed — пропущено уроков пары (0 — вся пара, 1 — полпары) */
type Checkin = { name: string; at: number; missed: number; manual: boolean };

const K = {
  s: (id: string) => `ci:${id}`,
  c: (id: string) => `ci:${id}:c`,
  d: (id: string) => `ci:${id}:d`,
  t: (teacherId: string) => `ci:t:${teacherId}`,
};

const save = (s: Session) => kv.set(K.s(s.id), s, TTL);

async function record(s: Session, provider: UniversityProvider, items: { id: string; missed: number }[]) {
  if (!provider.recordAttendance || !items.length) return;
  await provider
    .recordAttendance(items.map((i) => ({ studentId: i.id, courseName: s.courseName, date: s.lessonDate, missedHours: i.missed })))
    .catch((e) => console.error("[checkin] record:", (e as Error).message));
}

/** Закрывает сессию и отмечает отсутствующих (пропуск пары = hoursPerPair). */
async function finalize(s: Session, provider: UniversityProvider): Promise<Session> {
  if (s.closedAt && s.absentRecorded) return s;
  const next: Session = { ...s, closedAt: s.closedAt ?? Math.min(Date.now(), s.closesAt), absentRecorded: true };
  await save(next);
  if (!s.absentRecorded) {
    const checkins = await kv.hgetall<Checkin>(K.c(s.id));
    const absent = s.roster.filter((r) => !checkins[r.id]);
    // запись идемпотентна: повторное закрытие перезапишет ту же дату
    if (absent.length) await record(next, provider, absent.map((r) => ({ id: r.id, missed: config.hoursPerPair })));
  }
  return next;
}

async function refresh(s: Session, provider: UniversityProvider): Promise<Session> {
  return !s.closedAt && Date.now() >= s.closesAt ? finalize(s, provider) : s;
}

export async function view(s: Session): Promise<CheckinView> {
  const checkins = await kv.hgetall<Checkin>(K.c(s.id));
  const closed = Boolean(s.closedAt);
  const { token, refreshAt } = currentToken(s.id);
  const known = new Set(s.roster.map((r) => r.id));
  const entry = (id: string, name: string) => {
    const c = checkins[id];
    return { id, name, at: c?.at ?? null, missed: c ? c.missed : config.hoursPerPair, manual: c?.manual ?? false };
  };
  const roster = [
    ...s.roster.map((r) => entry(r.id, r.name)),
    // отметились, но нет в загруженном списке группы
    ...Object.entries(checkins)
      .filter(([id]) => !known.has(id))
      .map(([id, c]) => entry(id, c.name)),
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
    present: Object.keys(checkins).length,
    hoursPerPair: config.hoursPerPair,
  };
}

/** Ручная отметка преподавателем (студент без телефона, ушёл после первого урока, ошибка). */
export async function setMark(teacherId: string, id: string, studentId: string, mark: ManualMark, provider: UniversityProvider) {
  const s = await kv.get<Session>(K.s(id));
  if (!s || s.teacherId !== teacherId) return null;
  const prev = await kv.hget<Checkin>(K.c(id), studentId);
  const student = s.roster.find((r) => r.id === studentId) ?? (prev ? { id: studentId, name: prev.name } : null);
  if (!student) return null;
  if (mark === "absent") {
    await kv.hdel(K.c(id), studentId);
    // если отметка уже закрыта или студент был отмечен — сразу записываем пропуск пары
    if (s.closedAt || prev) await record(s, provider, [{ id: studentId, missed: config.hoursPerPair }]);
  } else {
    const missed = mark === "half" ? Math.floor(config.hoursPerPair / 2) : 0;
    await kv.hset(K.c(id), studentId, { name: student.name, at: prev?.at ?? Date.now(), missed, manual: prev ? prev.manual : true }, TTL);
    await record(s, provider, [{ id: studentId, missed }]);
  }
  return s;
}

export async function getTeacherSession(teacherId: string, id: string | null, provider: UniversityProvider) {
  const sid = id ?? (await kv.get<string>(K.t(teacherId)));
  if (!sid) return null;
  const s = await kv.get<Session>(K.s(sid));
  if (!s || s.teacherId !== teacherId) return null;
  // без явного id показываем только незакрытую сессию
  if (!id && s.closedAt) return null;
  return refresh(s, provider);
}

export async function startSession(
  params: Omit<Session, "id" | "startedAt" | "closesAt" | "closedAt" | "absentRecorded">,
  provider: UniversityProvider,
) {
  // у преподавателя одновременно одна активная отметка
  const activeId = await kv.get<string>(K.t(params.teacherId));
  if (activeId) {
    const prev = await kv.get<Session>(K.s(activeId));
    if (prev && !prev.closedAt) await finalize(prev, provider);
  }
  const now = Date.now();
  const s: Session = {
    ...params,
    id: randomBytes(9).toString("base64url"),
    startedAt: now,
    closesAt: now + SESSION_MINUTES * 60_000,
    closedAt: null,
    absentRecorded: false,
  };
  await save(s);
  await kv.set(K.t(params.teacherId), s.id, TTL);
  return s;
}

export async function closeSession(teacherId: string, id: string, provider: UniversityProvider) {
  const s = await kv.get<Session>(K.s(id));
  if (!s || s.teacherId !== teacherId) return null;
  return finalize(s, provider);
}

export type CheckinResult =
  | { ok: true; already: boolean; courseName: string; start: string; end: string; room: string; building: string | null; groupCode: string }
  | { ok: false; error: "not_found" | "closed" | "expired" | "not_in_group" | "device" };

export async function checkIn(
  args: { sessionId: string; tokenOk: boolean; studentId: string; studentName: string; groupCode: string | null; deviceId: string },
  provider: UniversityProvider,
): Promise<CheckinResult> {
  const found = await kv.get<Session>(K.s(args.sessionId));
  if (!found) return { ok: false, error: "not_found" };
  const s = await refresh(found, provider);
  const info = { courseName: s.courseName, start: s.start, end: s.end, room: s.room, building: s.building, groupCode: s.groupCode };
  if (await kv.hget<Checkin>(K.c(s.id), args.studentId)) return { ok: true, already: true, ...info };
  if (s.closedAt) return { ok: false, error: "closed" };
  if (!args.tokenOk) return { ok: false, error: "expired" };
  const inRoster = s.roster.some((r) => r.id === args.studentId);
  if (!inRoster && args.groupCode !== s.groupCode) return { ok: false, error: "not_in_group" };

  // устройство закрепляется за первым отметившимся студентом (атомарно)
  const claimed = await kv.hsetnx(K.d(s.id), args.deviceId, args.studentId, TTL);
  if (!claimed && (await kv.hget<string>(K.d(s.id), args.deviceId)) !== args.studentId) return { ok: false, error: "device" };

  await kv.hset(K.c(s.id), args.studentId, { name: args.studentName, at: Date.now(), missed: 0, manual: false }, TTL);
  await record(s, provider, [{ id: args.studentId, missed: 0 }]);
  return { ok: true, already: false, ...info };
}
