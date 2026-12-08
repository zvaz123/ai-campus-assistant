/** Наполнение базы вымышленными демо-данными — теми же, что показывает demo.ts. */
import bcrypt from "bcryptjs";
import { BELLS } from "@/lib/bells";
import {
  assignments,
  DEMO_PASSWORD,
  DemoProvider,
  GRADES_RAW,
  PHYSICS_PROGRESS,
  ROOM_ALIASES,
  ROOMS,
  scheduleChanges,
  SLOTS,
  studentRows,
  users,
} from "@/lib/university/demo";
import { BUILDINGS } from "@/lib/university/sku-data";
import { addDays, campusNow, weekdayOf, weekParity } from "@/lib/university/time";

/** Часы посещаемости студента: по датам расписания назад от вчера, пропуски — до «чистой» серии. */
function attendanceRows(studentId: string, groupCode: string, streak: number) {
  const today = campusNow().date;
  const pairs = studentRows(studentId).map((course, index) => {
    const slots = SLOTS.filter((s) => s.group === groupCode && s.course === course.courseName);
    const days: { date: string; hours: number }[] = [];
    let left = course.held;
    for (let back = 1; left > 0 && back < 400; back++) {
      const date = addDays(today, -back);
      const wd = weekdayOf(date);
      const hit = slots.length
        ? slots.some((s) => s.weekday === wd && (!s.week || s.week === "all" || s.week === weekParity(date)))
        : wd === (index % 5) + 1 || wd === ((index + 2) % 5) + 1; // у группы нет этого слота в демо
      if (!hit) continue;
      const hours = Math.min(2, left);
      days.push({ date, hours });
      left -= hours;
    }
    return { course, days };
  });

  const allDays = [...new Set(pairs.flatMap((p) => p.days.map((d) => d.date)))].sort().reverse();
  const lastMiss = allDays[Math.min(streak, allDays.length - 1)];
  const rows: { course: string; date: string; hour: number; status: string }[] = [];
  let anchored = false;
  for (const { course, days } of pairs) {
    const hours = days.flatMap((d) => Array.from({ length: d.hours }, (_, h) => ({ date: d.date, hour: h + 1, status: "present" })));
    const older = hours.filter((h) => h.date <= lastMiss);
    const unexcused = course.absences - course.excused;
    // равномерно по семестру; первый неуважительный — в день, после которого начинается серия
    const picked: typeof hours = [];
    const first = !anchored && unexcused > 0 ? older.find((h) => h.date === lastMiss) : undefined;
    if (first) {
      anchored = true;
      picked.push(first);
    }
    const rest = older.filter((h) => h !== first);
    const need = course.absences - picked.length;
    for (let i = 0; i < need && i < rest.length; i++) picked.push(rest[Math.floor((i * rest.length) / need)]);
    picked.forEach((h, i) => (h.status = i < unexcused ? "absent" : "excused"));
    rows.push(...hours.map((h) => ({ course: course.courseName, ...h })));
  }
  return rows;
}

export interface SeedClient {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
}

/** reset=true стирает все таблицы uni.* перед наполнением. Всё в одной транзакции. */
export async function seed(client: SeedClient, reset = false): Promise<void> {
  async function one(sql: string, params: unknown[] = []): Promise<any> {
    return (await client.query(sql, params)).rows[0];
  }
  async function insert(table: string, row: Record<string, unknown>, returning?: string): Promise<any> {
    const cols = Object.keys(row);
    const sql = `INSERT INTO uni.${table} (${cols.join(", ")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")})${returning ? ` RETURNING ${returning}` : ""}`;
    const r = await one(sql, Object.values(row));
    return returning ? r[returning] : undefined;
  }

  const existing = await one("SELECT count(*)::int AS n FROM uni.users");
  if (existing.n > 0 && !reset) throw new Error("В базе уже есть данные. Чтобы стереть всё и заполнить заново: npm run db:seed -- --reset");

  await client.query("BEGIN");
  try {
  if (reset) {
    await client.query(`TRUNCATE uni.faculties, uni.programs, uni.study_groups, uni.buildings, uni.users, uni.teachers,
      uni.courses, uni.bells, uni.answer_feedback, uni.polls RESTART IDENTITY CASCADE`);
  }

  // ---- структура и люди ----
  const people = users();
  const faculty = await insert("faculties", { name: people[0].faculty }, "id");
  const groups = new Map<string, number>();
  const programs = new Map<string, number>();
  for (const u of people.filter((x) => x.role === "student")) {
    if (groups.has(u.groupCode!)) continue;
    if (!programs.has(u.program!)) programs.set(u.program!, await insert("programs", { faculty_id: faculty, name: u.program }, "id"));
    groups.set(u.groupCode!, await insert("study_groups", { program_id: programs.get(u.program!), code: u.groupCode, study_year: u.studyYear }, "id"));
  }
  for (const u of people) {
    await insert("users", { id: u.id, email: u.email, password_hash: await bcrypt.hash(DEMO_PASSWORD, 10), full_name: u.fullName, role: u.role });
    if (u.role === "student") await insert("students", { user_id: u.id, group_id: groups.get(u.groupCode!) });
  }
  const teachers = new Map<string, number>();
  for (const name of new Set(SLOTS.map((s) => s.teacher))) {
    const account = people.find((u) => u.role === "teacher" && u.fullName === name);
    teachers.set(name, await insert("teachers", { user_id: account?.id ?? null, full_name: name, faculty_id: faculty }, "id"));
  }

  // ---- корпуса и аудитории ----
  const buildings = new Map<string, number>();
  const SHORT: Record<string, string> = { ulk: "УЛК", pool: "Бассейн СКУ" };
  for (const b of BUILDINGS) {
    const short = SHORT[b.id] ?? b.name;
    const id = await insert("buildings", { short_name: short, full_name: b.name, address: b.address ?? null, description: b.notes }, "id");
    buildings.set(short, id);
    for (const alias of new Set(b.aliases)) await insert("building_aliases", { building_id: id, alias });
  }
  const rooms = new Map<string, number>();
  // в конце ROOMS — сами корпуса, они уже в таблице buildings
  for (const r of ROOMS.slice(0, ROOMS.length - BUILDINGS.length)) {
    const name = r.building.replace(/ \(.*\)$/, "").replace("Учебные корпуса №5 и №6", "Учебный корпус №5");
    if (!buildings.has(name)) buildings.set(name, await insert("buildings", { short_name: name, full_name: name }, "id"));
    const id = await insert("rooms", { building_id: buildings.get(name), code: r.code, floor: r.floor, description: r.description }, "id");
    rooms.set(r.code, id);
    if (!BUILDINGS.some((b) => b.name === r.code)) for (const alias of new Set(ROOM_ALIASES[r.code] ?? [])) await insert("room_aliases", { room_id: id, alias });
  }

  // ---- учебный план и расписание ----
  const courses = new Map<string, number>();
  const curriculum = studentRows("demo-student-1").map((r) => r.courseName);
  for (const name of curriculum) courses.set(name, await insert("courses", { name }, "id"));
  for (const [code, groupId] of groups) {
    const sample = people.find((u) => u.groupCode === code)!;
    for (const r of studentRows(sample.id)) {
      const credits = GRADES_RAW.find((g) => g.courseName === r.courseName)?.credits ?? 2;
      await insert("group_courses", { group_id: groupId, course_id: courses.get(r.courseName), total_hours: r.totalLessons, credits });
    }
  }
  for (const [period, [start, end]] of Object.entries(BELLS)) await insert("bells", { period: Number(period), start_time: start, end_time: end });
  for (const s of SLOTS) {
    await insert("schedule_slots", {
      group_id: groups.get(s.group), course_id: courses.get(s.course), teacher_id: teachers.get(s.teacher), room_id: rooms.get(s.room),
      weekday: s.weekday, period: s.period, lesson_type: s.type, week_type: s.week ?? "all",
    });
  }
  for (const c of scheduleChanges()) {
    await insert("schedule_changes", {
      group_id: groups.get(c.group), change_date: c.date, period: c.period, new_room_id: c.room ? rooms.get(c.room) : null,
      is_cancelled: Boolean(c.cancelled), note: c.note,
    });
  }

  // ---- посещаемость, баллы, оплата, экзамены ----
  const demo = new DemoProvider();
  const examsDone = new Set<string>();
  for (const u of people.filter((x) => x.role === "student")) {
    const rows = attendanceRows(u.id, u.groupCode!, await demo.getPresenceStreak(u));
    await client.query(
      `INSERT INTO uni.attendance (student_id, course_id, lesson_date, lesson_hour, status)
       SELECT $1, * FROM unnest($2::int[], $3::date[], $4::smallint[], $5::text[])`,
      [u.id, rows.map((r) => courses.get(r.course)), rows.map((r) => r.date), rows.map((r) => r.hour), rows.map((r) => r.status)],
    );
    for (const g of GRADES_RAW) {
      const rk1 = g.courseName === "Физика" ? PHYSICS_PROGRESS[u.id]?.rk1 ?? g.rk1 : g.rk1;
      await insert("grades", { student_id: u.id, course_id: courses.get(g.courseName), rk1, rk2: g.rk2 });
    }
    const finance = (await demo.getFinance(u))!;
    await insert("contracts", { student_id: u.id, payment_type: finance.paymentType, amount: finance.contractAmount, currency: finance.currency, next_due_date: finance.nextDueDate });
    await insert("payments", { student_id: u.id, amount: finance.paidAmount, paid_on: process.env.SEMESTER_START ?? "2026-09-01" });
    if (!examsDone.has(u.groupCode!)) {
      examsDone.add(u.groupCode!);
      for (const e of await demo.getExams(u))
        await insert("exams", { group_id: groups.get(u.groupCode!), course_id: courses.get(e.courseName), exam_date: e.date, start_time: e.start, room_id: rooms.get(e.room!) });
    }
  }

  // ---- задания и сдачи ----
  const teacherOf = (group: string, course: string) => teachers.get((SLOTS.find((s) => s.group === group && s.course === course) ?? SLOTS.find((s) => s.course === course))!.teacher);
  async function assignment(id: string, group: string, a: { courseName: string; title: string; description?: string | null; dueAt?: string | null; source: string; materials?: { title: string; url?: string | null }[] }) {
    await insert("assignments", {
      id, group_id: groups.get(group), course_id: courses.get(a.courseName), teacher_id: teacherOf(group, a.courseName),
      title: a.title, description: a.description ?? null, due_at: a.dueAt ?? null, source: a.source,
    });
    for (const [i, m] of (a.materials ?? []).entries()) await insert("assignment_materials", { assignment_id: id, position: i, title: m.title, url: m.url ?? null });
  }
  const members = (group: string) => people.filter((u) => u.groupCode === group);
  for (const a of assignments()) {
    await assignment(a.id, "ИС-22", a);
    if (a.status === "submitted") for (const u of members("ИС-22")) await insert("submissions", { assignment_id: a.id, student_id: u.id });
  }
  await assignment("vt1", "ВТ-23", {
    courseName: "Физика", title: "Контрольная работа: кинематика", description: "Подготовиться к контрольной: равноускоренное движение, свободное падение.",
    dueAt: `${addDays(campusNow().date, 3)}T14:00:00+05:00`, source: "moodle",
  });
  // прошедшие работы по физике — из них считаются «сдано / просрочено» в аналитике преподавателя
  for (const group of groups.keys()) {
    for (const [i, daysAgo] of [40, 30, 20].entries()) {
      const id = `ph-${groups.get(group)}-${i + 1}`;
      await assignment(id, group, {
        courseName: "Физика", title: `Лабораторная работа №${i + 2}`, source: "moodle",
        dueAt: `${addDays(campusNow().date, -daysAgo)}T23:59:00+05:00`,
      });
      for (const u of members(group)) if (i < 3 - (PHYSICS_PROGRESS[u.id]?.overdue ?? 0)) await insert("submissions", { assignment_id: id, student_id: u.id, status: "graded" });
    }
  }

  // начальные оценки из наполнения — не «изменения»
  await client.query("DELETE FROM uni.grade_history");
  await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  }
}
