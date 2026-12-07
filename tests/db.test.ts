/**
 * Схема БД целиком: миграции → наполнение → провайдер PostgreSQL поверх VIEW.
 * Вместо сервера используется PGlite (PostgreSQL, собранный в WebAssembly).
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, campusNow } from "@/lib/university/time";
import type { CampusUser } from "@/lib/university/types";
// @ts-expect-error — служебный .mjs без типов
import { migrate } from "../scripts/db-migrations.mjs";
import { seed } from "../scripts/db-seed-data";

const db = new PGlite();
const query = async (sql: string, params?: unknown[]) => ({ rows: (await db.query(sql, params)).rows as any[] });

process.env.DATA_PROVIDER = "postgres";
process.env.DATABASE_URL = "postgres://pglite/in-memory";
// провайдер берёт пул из globalThis — подставляем PGlite
(globalThis as any).__campusPool = { query, connect: async () => ({ query, release() {} }) };

let provider: import("@/lib/university/postgres").PostgresProvider;
let student: CampusUser;
let teacher: CampusUser;
const today = campusNow().date;

beforeAll(async () => {
  await db.exec("SET TIME ZONE 'UTC'");
  await migrate({ exec: (sql: string) => db.exec(sql), query });
  await seed({ query });
  const { PostgresProvider } = await import("@/lib/university/postgres");
  provider = new PostgresProvider();
  student = (await provider.authenticate("student@ku.edu.kz", "Demo2026!"))!;
  teacher = (await provider.authenticate("teacher@ku.edu.kz", "Demo2026!"))!;
}, 60_000);

afterAll(() => db.close());

describe("база данных", () => {
  it("вход и профиль собираются из связанных таблиц", async () => {
    expect(student).toMatchObject({ groupCode: "ИС-22", program: "Информационные системы", studyYear: 3 });
    expect(teacher).toMatchObject({ role: "teacher", fullName: "Данияр Касымов" });
    expect(await provider.authenticate("student@ku.edu.kz", "wrong")).toBeNull();
  });

  it("посещаемость совпадает с демо-режимом", async () => {
    const { DemoProvider } = await import("@/lib/university/demo");
    const demo = new DemoProvider();
    const key = (x: { courseName: string; held: number; absences: number; excused: number }) => `${x.courseName}:${x.held}/${x.absences}/${x.excused}`;
    expect((await provider.getAttendance(student)).map(key).sort()).toEqual((await demo.getAttendance(student)).map(key).sort());
    expect(await provider.getPresenceStreak(student)).toBe(4);
  });

  it("расписание с заменами, экзамены, задания, оценки, оплата", async () => {
    const week = (await Promise.all([0, 1, 2, 3, 4, 5, 6].map((d) => provider.getSchedule(student, addDays(today, d))))).flat();
    expect(week.length).toBeGreaterThan(10);
    expect((await provider.getExams(student)).length).toBe(7);
    const tasks = await provider.getAssignments(student);
    expect(tasks.find((a) => a.id === "a7")?.status).toBe("submitted");
    expect(tasks.find((a) => a.id === "a1")?.materials).toHaveLength(2);
    const grades = await provider.getGrades(student);
    expect(grades.find((g) => g.courseName === "Физика")).toMatchObject({ rk1: 74, credits: 5, total: null });
    expect(await provider.getFinance(student)).toMatchObject({ debt: 525_000, nextDueDate: addDays(today, 24) });
  });

  it("поиск аудиторий понимает псевдонимы", async () => {
    expect((await provider.findRooms("234"))[0]).toMatchObject({ building: "Учебный корпус №2" });
    expect((await provider.findRooms("где библиотека"))[0].code).toBe("Библиотека");
    expect((await provider.findRooms("корпус 10")).map((r) => r.code)).toEqual(["Корпус №10"]);
  });

  it("аналитика преподавателя", async () => {
    const a = await provider.getTeacherAnalytics(teacher);
    expect(a.cells.length).toBeGreaterThan(0);
    expect(a.students.find((s) => s.studentName === "Ерлан Сапаров")).toMatchObject({ rk1: 48, overdue: 2 });
    expect((await provider.getStudentsAtRisk(teacher)).map((s) => s.studentName)).toContain("Денис Орлов");
  });

  it("QR-отметка пишет в журнал через триггеры VIEW и заменяет прошлую запись", async () => {
    const physics = async () => (await provider.getAttendance(student)).find((x) => x.courseName === "Физика")!;
    const before = await physics();
    const entry = { studentId: student.id, courseName: "Физика", date: today, missedHours: 1 };
    await provider.recordAttendance([entry]);
    await provider.recordAttendance([{ ...entry, missedHours: 2 }]);
    const after = await physics();
    expect([after.held - before.held, after.absences - before.absences]).toEqual([2, 2]);
  });

  it("база не принимает неверные данные", async () => {
    await expect(query("INSERT INTO uni.students (user_id, group_id) VALUES ('нет такого', 1)")).rejects.toThrow(/foreign key/);
    await expect(query("UPDATE uni.grades SET rk1 = 150")).rejects.toThrow(/check constraint/);
    await expect(seed({ query })).rejects.toThrow(/уже есть данные/);
  });

  it("оценки ответов и итоги опроса сохраняются в таблицы", async () => {
    const log = await import("@/lib/feedback-log");
    await log.recordFeedback({ id: "m1", kind: "down", intent: "general", engine: "rules", model: null, locale: "ru", role: "student", question: "где банкомат?", answer: "не знаю", sources: ["Справочник"] });
    await log.resolveFeedback("m1", true);
    expect(await log.listFeedback()).toMatchObject([{ id: "m1", kind: "down", resolved: true, sources: ["Справочник"] }]);

    const polls = await import("@/lib/poll/store");
    let p = await polls.createPoll(teacher.id, "Проверка", [{ question: "2+2?", options: ["3", "4"], answer: 1, time: 20 }], false, "ru");
    const pid = await polls.join(p, "Айдана", "device-0001");
    p = await polls.control(p, "next");
    await polls.answer(p, pid, 1);
    await polls.control(p, "finish");
    const { rows } = await query("SELECT p.name, a.points FROM uni.poll_answers a JOIN uni.poll_participants p USING (poll_id, pid)");
    expect(rows).toHaveLength(1);
    expect(rows[0].points).toBeGreaterThan(500);
  });
});
