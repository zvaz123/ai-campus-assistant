/** Журнал преподавателя: права и правила — одинаковые для демо-данных и PostgreSQL. */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { changeLesson, gradebook, gradeHistory, restoreLesson, setGrade, teachingUnits, upcomingLessons } from "@/lib/journal";
import { DemoProvider } from "@/lib/university/demo";
import type { CampusUser, UniversityProvider } from "@/lib/university/types";
// @ts-expect-error — служебный .mjs без типов
import { migrate } from "../scripts/db-migrations.mjs";
import { seed } from "../scripts/db-seed-data";

const db = new PGlite();
const query = async (sql: string, params?: unknown[]) => ({ rows: (await db.query(sql, params)).rows as any[] });
process.env.DATABASE_URL = "postgres://pglite/in-memory";
(globalThis as any).__campusPool = { query, connect: async () => ({ query, release() {} }) };

const providers: Record<string, UniversityProvider> = {};

beforeAll(async () => {
  await migrate({ exec: (sql: string) => db.exec(sql), query });
  await seed({ query });
  const { PostgresProvider } = await import("@/lib/university/postgres");
  providers.demo = new DemoProvider();
  providers.postgres = new PostgresProvider();
}, 60_000);

afterAll(() => db.close());

describe.each(["demo", "postgres"])("журнал: %s", (name) => {
  let p: UniversityProvider;
  let teacher: CampusUser;
  let student: CampusUser;
  const physics = { group: "ИС-22", course: "Физика", studentId: "demo-student-1" };

  beforeAll(async () => {
    p = providers[name];
    teacher = (await p.authenticate("teacher@ku.edu.kz", "Demo2026!"))!;
    student = (await p.authenticate("student@ku.edu.kz", "Demo2026!"))!;
  });

  it("преподаватель видит только свои группы и дисциплины", async () => {
    expect(await teachingUnits(p, teacher)).toEqual([
      { group: "ВТ-23", course: "Физика" },
      { group: "ИС-22", course: "Физика" },
    ]);
    expect(await gradebook(p, teacher, "ИС-22", "Физика")).toHaveLength(4);
    await expect(gradebook(p, teacher, "ИС-22", "Базы данных")).rejects.toThrow("not_your_group");
    await expect(setGrade(p, teacher, { ...physics, studentId: "demo-student-5", rk1: 90, rk2: null, exam: null })).rejects.toThrow("not_your_group");
  });

  it("выставленный балл сразу виден студенту, итог считается", async () => {
    await setGrade(p, teacher, { ...physics, rk1: 80, rk2: 90, exam: 95 });
    const g = (await p.getGrades(student)).find((x) => x.courseName === "Физика");
    expect(g).toMatchObject({ rk1: 80, rk2: 90, exam: 95, total: 90, letter: "A-" });
  });

  it("в истории видно, кто и что изменил; сохранение без изменений не записывается", async () => {
    const history = () => gradeHistory(p, teacher, "ИС-22", "Физика", physics.studentId);
    await setGrade(p, teacher, { ...physics, rk1: 70, rk2: 90, exam: 95 });
    const [last] = await history();
    expect(last).toMatchObject({ by: teacher.fullName, before: { rk1: 80, rk2: 90, exam: 95 }, after: { rk1: 70, rk2: 90, exam: 95 } });

    const count = (await history()).length;
    await setGrade(p, teacher, { ...physics, rk1: 70, rk2: 90, exam: 95 });
    expect(await history()).toHaveLength(count);

    await expect(gradeHistory(p, teacher, "ИС-22", "Физика", "demo-student-5")).rejects.toThrow("not_your_group");
  });

  it("экзамен без допуска не ставится", async () => {
    await expect(setGrade(p, teacher, { ...physics, rk1: 40, rk2: 50, exam: 70 })).rejects.toThrow("not_admitted");
    await expect(setGrade(p, teacher, { ...physics, rk1: 80, rk2: null, exam: 70 })).rejects.toThrow("not_admitted");
  });

  it("отмена и замена аудитории попадают в расписание студента и откатываются", async () => {
    const lesson = (await upcomingLessons(p, teacher)).find((l) => l.group === "ИС-22" && !l.changed)!;
    const id = { date: lesson.date, group: "ИС-22", period: lesson.period };
    const seen = async () => (await p.getSchedule(student, id.date)).find((l) => l.period === id.period)!;

    await changeLesson(p, teacher, { ...id, cancelled: false, room: "303", note: "Другая аудитория" });
    expect(await seen()).toMatchObject({ room: "303", changed: true, cancelled: false, note: "Другая аудитория" });

    await changeLesson(p, teacher, { ...id, cancelled: true, room: null, note: null });
    expect(await seen()).toMatchObject({ cancelled: true });

    await restoreLesson(p, teacher, id.date, id.group, id.period);
    expect(await seen()).toMatchObject({ room: lesson.room, changed: false, cancelled: false });
  });

  it("нельзя занять чужую аудиторию или менять чужую пару", async () => {
    // понедельник, 3-я пара: у ИС-22 Python (не наш предмет); 4-я пара ВТ-23 — физика в 236
    const own = (await upcomingLessons(p, teacher)).find((l) => l.group === "ВТ-23")!;
    const id = { date: own.date, group: "ВТ-23", period: own.period };
    await expect(changeLesson(p, teacher, { ...id, cancelled: false, room: "999", note: null })).rejects.toThrow("room_unknown");
    await expect(changeLesson(p, teacher, { ...id, cancelled: false, room: null, note: null })).rejects.toThrow("empty_change");
    await expect(changeLesson(p, teacher, { ...id, period: 1, cancelled: true, room: null, note: null })).rejects.toThrow("lesson_not_found");
    expect(await p.isRoomBusy!(own.date, own.period, own.room, "ИС-22")).toBe(true);
  });
});
