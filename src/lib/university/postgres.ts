/**
 * Провайдер PostgreSQL. Работает с «контрактными» таблицами или VIEW в схеме DB_SCHEMA
 * (по умолчанию campus): users, schedule, schedule_changes, attendance, course_limits,
 * grades, assignments, rooms, finance (необязательные: submissions, exams).
 * Наша нормализованная БД и эти VIEW — в db/migrations.
 *
 * Все запросы параметризованы и всегда ограничены текущим пользователем —
 * студент физически не может получить чужие данные. ИИ никогда не пишет SQL сам.
 */
import "server-only";
import { Pool } from "pg";
import { config } from "@/lib/config";
import { verifyPassword } from "@/lib/auth/password";
import { buildAttendanceSummary, letterFromScore, semesterSummary } from "./attendance-math";
import { matchRooms } from "./rooms-search";
import { campusNow, weekdayOf, weekParity } from "./time";
import type {
  Assignment,
  Exam,
  HeatCell,
  StudentOutlookInput,
  AttendanceRecord,
  AttendanceSummary,
  CampusUser,
  FinanceStatus,
  GradeChange,
  GradebookRow,
  GradeRecord,
  Lesson,
  Marks,
  Room,
  ScheduleChangeInput,
  StudentRisk,
  UniversityProvider,
} from "./types";

const globalForPg = globalThis as unknown as { __campusPool?: Pool };

export function pool(): Pool {
  if (!config.databaseUrl) throw new Error("DATABASE_URL не задан");
  if (!globalForPg.__campusPool) {
    globalForPg.__campusPool = new Pool({
      connectionString: config.databaseUrl,
      ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
      max: Number(process.env.DATABASE_POOL_MAX ?? 5),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
      statement_timeout: 8_000,
      application_name: "ai-campus-assistant",
    });
  }
  return globalForPg.__campusPool;
}

const DUMMY_HASH = "$2b$12$q.z25kM4nbYRTti2QkyIq.rGYf7k2dBHmqx1b3PulgmnDN2zivH1K";

export class PostgresProvider implements UniversityProvider {
  readonly name = "postgres";
  private get s() {
    return config.dbSchema;
  }

  private async q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await pool().query(sql, params);
    return res.rows as T[];
  }

  /** Для необязательных объектов контракта: если их нет в базе вуза — пустой список. */
  private async optional<T>(sql: string, params: unknown[]): Promise<T[]> {
    try {
      return await this.q<T>(sql, params);
    } catch (e) {
      if ((e as { code?: string }).code === "42P01") return [];
      throw e;
    }
  }

  async authenticate(email: string, password: string): Promise<CampusUser | null> {
    const rows = await this.q<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: string;
      group_code: string | null;
      faculty: string | null;
      program: string | null;
      study_year: number | null;
    }>(
      `SELECT id::text AS id, email, password_hash, full_name, role, group_code, faculty, program, study_year
         FROM ${this.s}.users
        WHERE lower(email) = lower($1) AND COALESCE(is_active, true)
        LIMIT 1`,
      [email],
    );
    const row = rows[0];
    // Сравниваем даже при отсутствии пользователя — защита от перебора e-mail по времени ответа
    const ok = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
    if (!row || !ok) return null;
    return {
      id: row.id,
      email: row.email.toLowerCase(),
      fullName: row.full_name,
      role: row.role === "teacher" ? "teacher" : "student",
      groupCode: row.group_code,
      faculty: row.faculty,
      program: row.program,
      studyYear: row.study_year,
    };
  }

  async getSchedule(user: CampusUser, date: string): Promise<Lesson[]> {
    const byTeacher = user.role === "teacher";
    const rows = await this.q<{
      period: number;
      start: string;
      end: string;
      course_name: string;
      lesson_type: string | null;
      teacher: string | null;
      group_code: string;
      room: string;
      building: string | null;
      changed: boolean;
      cancelled: boolean;
      note: string | null;
    }>(
      `SELECT s.period,
              to_char(COALESCE(c.new_start_time, s.start_time), 'HH24:MI') AS start,
              to_char(COALESCE(c.new_end_time, s.end_time), 'HH24:MI')     AS "end",
              COALESCE(c.new_course_name, s.course_name)  AS course_name,
              s.lesson_type,
              COALESCE(c.new_teacher_name, s.teacher_name) AS teacher,
              s.group_code,
              COALESCE(c.new_room, s.room)                AS room,
              COALESCE(c.new_building, s.building)        AS building,
              (c.id IS NOT NULL)                          AS changed,
              COALESCE(c.is_cancelled, false)             AS cancelled,
              c.note
         FROM ${this.s}.schedule s
         LEFT JOIN ${this.s}.schedule_changes c
                ON c.group_code = s.group_code AND c.period = s.period AND c.change_date = $1::date
        WHERE s.weekday = $2
          AND (s.week_type = 'all' OR s.week_type = $3)
          AND (s.valid_from IS NULL OR s.valid_from <= $1::date)
          AND (s.valid_to   IS NULL OR s.valid_to   >= $1::date)
          AND ${byTeacher ? "lower(s.teacher_email) = lower($4)" : "s.group_code = $4"}
        ORDER BY s.period, s.group_code`,
      [date, weekdayOf(date), weekParity(date), byTeacher ? user.email : user.groupCode ?? ""],
    );
    return rows.map((r) => ({
      date,
      period: Number(r.period),
      start: r.start,
      end: r.end,
      courseName: r.course_name,
      lessonType: r.lesson_type,
      teacher: r.teacher,
      group: r.group_code,
      room: r.room,
      building: r.building,
      changed: r.changed,
      cancelled: r.cancelled,
      note: r.note,
    }));
  }

  async getAttendance(user: CampusUser): Promise<AttendanceSummary[]> {
    if (user.role !== "student") return [];
    const rows = await this.q<{
      course_name: string;
      held: number;
      absences: number;
      excused: number;
      total_lessons: number | null;
      max_absences: number | null;
    }>(
      `SELECT a.course_name,
              COUNT(*)::int                                          AS held,
              COUNT(*) FILTER (WHERE a.status IN ('absent','excused'))::int AS absences,
              COUNT(*) FILTER (WHERE a.status = 'excused')::int      AS excused,
              MAX(l.total_lessons)                                   AS total_lessons,
              MAX(l.max_absences)                                    AS max_absences
         FROM ${this.s}.attendance a
         LEFT JOIN ${this.s}.course_limits l
                ON l.course_name = a.course_name AND l.group_code = $2
        WHERE a.user_id::text = $1
        GROUP BY a.course_name
        ORDER BY a.course_name`,
      [user.id, user.groupCode ?? ""],
    );
    return rows.map((r) =>
      buildAttendanceSummary({
        courseName: r.course_name,
        held: Number(r.held),
        absences: Number(r.absences),
        excused: Number(r.excused),
        totalLessons: r.total_lessons === null ? null : Number(r.total_lessons),
        maxAbsences: r.max_absences === null ? null : Number(r.max_absences),
      }),
    );
  }

  /** Аналитика преподавателя: посещаемость по слотам его расписания + студенты его групп и дисциплин. */
  async getTeacherAnalytics(teacher: CampusUser): Promise<{ cells: HeatCell[]; students: StudentOutlookInput[] }> {
    if (teacher.role !== "teacher") return { cells: [], students: [] };
    const cellRows = await this.q<{ group_code: string; course_name: string; weekday: number; period: number; rate: string; lessons: number }>(
      `WITH my AS (
         SELECT DISTINCT group_code, course_name, weekday, period FROM ${this.s}.schedule WHERE lower(teacher_email) = lower($1)
       )
       SELECT m.group_code, m.course_name, m.weekday, m.period,
              ROUND(100.0 * COUNT(*) FILTER (WHERE a.status IN ('present', 'late')) / NULLIF(COUNT(*), 0), 1) AS rate,
              COUNT(DISTINCT a.lesson_date)::int AS lessons
         FROM ${this.s}.attendance a
         JOIN ${this.s}.users u ON u.id::text = a.user_id::text
         JOIN my m ON m.group_code = u.group_code AND m.course_name = a.course_name
                  AND m.weekday = EXTRACT(ISODOW FROM a.lesson_date)::int
        GROUP BY m.group_code, m.course_name, m.weekday, m.period`,
      [teacher.email],
    );
    const studentRowsDb = await this.q<{
      full_name: string;
      group_code: string;
      course_name: string;
      rk1: number | null;
      rk2: number | null;
      held: number;
      absences: number;
      unexcused: number;
    }>(
      `WITH my AS (
         SELECT DISTINCT group_code, course_name FROM ${this.s}.schedule WHERE lower(teacher_email) = lower($1)
       ), st AS (
         SELECT u.id::text AS id, u.full_name, u.group_code, m.course_name
           FROM ${this.s}.users u JOIN my m ON m.group_code = u.group_code
          WHERE u.role = 'student' AND u.is_active
       )
       SELECT st.full_name, st.group_code, st.course_name, g.rk1, g.rk2,
              (SELECT COUNT(*) FROM ${this.s}.attendance a WHERE a.user_id::text = st.id AND a.course_name = st.course_name)::int AS held,
              (SELECT COUNT(*) FROM ${this.s}.attendance a WHERE a.user_id::text = st.id AND a.course_name = st.course_name AND a.status IN ('absent', 'excused'))::int AS absences,
              (SELECT COUNT(*) FROM ${this.s}.attendance a WHERE a.user_id::text = st.id AND a.status = 'absent')::int AS unexcused
         FROM st
         LEFT JOIN ${this.s}.grades g ON g.user_id::text = st.id AND g.course_name = st.course_name
        LIMIT 500`,
      [teacher.email],
    );
    const progress = await this.optional<{ full_name: string; group_code: string; course_name: string; submitted: number; overdue: number }>(
      `SELECT u.full_name, u.group_code, a.course_name,
              COUNT(s.user_id)::int AS submitted,
              COUNT(*) FILTER (WHERE s.user_id IS NULL AND a.due_at < now())::int AS overdue
         FROM ${this.s}.assignments a
         JOIN ${this.s}.users u ON u.group_code = a.group_code AND u.role = 'student'
         LEFT JOIN ${this.s}.submissions s ON s.assignment_id = a.id AND s.user_id = u.id
        WHERE lower(a.teacher_email) = lower($1)
        GROUP BY u.full_name, u.group_code, a.course_name`,
      [teacher.email],
    );
    const progressOf = new Map(progress.map((r) => [`${r.full_name}|${r.group_code}|${r.course_name}`, r]));
    return {
      cells: cellRows.map((r) => ({
        groupCode: r.group_code,
        courseName: r.course_name,
        weekday: Number(r.weekday),
        period: Number(r.period),
        rate: Number(r.rate ?? 0),
        lessons: Number(r.lessons),
      })),
      students: studentRowsDb.map((r) => ({
        studentName: r.full_name,
        groupCode: r.group_code,
        courseName: r.course_name,
        rk1: r.rk1 === null ? null : Number(r.rk1),
        rk2: r.rk2 === null ? null : Number(r.rk2),
        absences: Number(r.absences),
        held: Number(r.held),
        semesterUnexcused: Number(r.unexcused),
        submitted: Number(progressOf.get(`${r.full_name}|${r.group_code}|${r.course_name}`)?.submitted ?? 0),
        overdue: Number(progressOf.get(`${r.full_name}|${r.group_code}|${r.course_name}`)?.overdue ?? 0),
      })),
    };
  }

  /** Учебные дни подряд без пропусков — после последнего дня с отметкой 'absent'. */
  async getPresenceStreak(user: CampusUser): Promise<number> {
    const rows = await this.q<{ streak: number }>(
      `WITH days AS (
         SELECT lesson_date, bool_or(status = 'absent') AS missed
           FROM ${this.s}.attendance WHERE user_id::text = $1 GROUP BY lesson_date
       )
       SELECT COUNT(*)::int AS streak FROM days
        WHERE lesson_date > COALESCE((SELECT MAX(lesson_date) FROM days WHERE missed), DATE '1900-01-01')`,
      [user.id],
    );
    return Number(rows[0]?.streak ?? 0);
  }

  /** Рейтинг групп факультета по доле посещённых уроков. */
  async getGroupRanking(user: CampusUser): Promise<{ groupCode: string; attendancePercent: number; students: number }[]> {
    const rows = await this.q<{ group_code: string; pct: string; students: number }>(
      `SELECT u.group_code,
              ROUND(100.0 * COUNT(*) FILTER (WHERE a.status IN ('present', 'late')) / NULLIF(COUNT(*), 0), 1) AS pct,
              COUNT(DISTINCT u.id)::int AS students
         FROM ${this.s}.attendance a
         JOIN ${this.s}.users u ON u.id::text = a.user_id::text
        WHERE u.role = 'student' AND u.group_code IS NOT NULL
          AND ($1::text IS NULL OR u.faculty = $1)
        GROUP BY u.group_code
        ORDER BY pct DESC NULLS LAST
        LIMIT 20`,
      [user.faculty ?? null],
    );
    return rows.map((r) => ({ groupCode: r.group_code, attendancePercent: Number(r.pct ?? 0), students: Number(r.students) }));
  }

  /** Список активных студентов группы (для QR-отметки). */
  async getGroupRoster(groupCode: string): Promise<{ id: string; name: string }[]> {
    const rows = await this.q<{ id: string; full_name: string }>(
      `SELECT id::text AS id, full_name FROM ${this.s}.users
        WHERE group_code = $1 AND role = 'student' AND is_active
        ORDER BY full_name`,
      [groupCode],
    );
    return rows.map((r) => ({ id: r.id, name: r.full_name }));
  }

  /**
   * Запись результатов QR-отметки в журнал: одна строка на каждый урок пары (lesson_hour 1…N),
   * пропущенные уроки — 'absent'. Повторная запись за ту же дату заменяет предыдущую.
   * Нужны права DELETE/INSERT на attendance и колонка lesson_hour (в нашей БД это делают триггеры VIEW).
   */
  async recordAttendance(entries: AttendanceRecord[]): Promise<void> {
    const hours = config.hoursPerPair;
    for (const e of entries) {
      const missed = Math.min(hours, Math.max(0, e.missedHours));
      await this.q(
        `DELETE FROM ${this.s}.attendance
          WHERE user_id::text = $1 AND course_name = $2 AND lesson_date = $3::date AND lesson_hour BETWEEN 1 AND $4`,
        [e.studentId, e.courseName, e.date, hours],
      );
      for (let h = 1; h <= hours; h++) {
        // пропущены последние уроки пары (ушёл после первого часа → 2-й урок «н/б»)
        const status = h > hours - missed ? "absent" : "present";
        await this.q(
          `INSERT INTO ${this.s}.attendance (user_id, course_name, lesson_date, lesson_hour, status) VALUES ($1, $2, $3::date, $4, $5)`,
          [e.studentId, e.courseName, e.date, h, status],
        );
      }
    }
  }

  /**
   * Студенты групп преподавателя, близкие к общему лимиту пропусков за семестр
   * (SEMESTER_ABSENCE_LIMIT, по всем дисциплинам; одна строка attendance = один урок).
   */
  async getStudentsAtRisk(teacher: CampusUser): Promise<StudentRisk[]> {
    if (teacher.role !== "teacher") return [];
    const rows = await this.q<{
      full_name: string;
      group_code: string | null;
      held: number;
      absences: number;
      excused: number;
      top_course: string | null;
    }>(
      `WITH groups AS (
         SELECT DISTINCT group_code FROM ${this.s}.schedule WHERE lower(teacher_email) = lower($1)
       ), per_course AS (
         SELECT a.user_id::text AS user_id, a.course_name,
                COUNT(*)::int                                                 AS held,
                COUNT(*) FILTER (WHERE a.status IN ('absent','excused'))::int AS absences,
                COUNT(*) FILTER (WHERE a.status = 'excused')::int             AS excused
           FROM ${this.s}.attendance a
           JOIN ${this.s}.users u ON u.id::text = a.user_id::text
          WHERE u.group_code IN (SELECT group_code FROM groups) AND u.role = 'student'
          GROUP BY a.user_id, a.course_name
       )
       SELECT u.full_name, u.group_code,
              SUM(p.held)::int AS held, SUM(p.absences)::int AS absences, SUM(p.excused)::int AS excused,
              (ARRAY_AGG(p.course_name ORDER BY p.absences DESC))[1] AS top_course
         FROM per_course p
         JOIN ${this.s}.users u ON u.id::text = p.user_id
        GROUP BY u.full_name, u.group_code`,
      [teacher.email],
    );
    return rows
      .map((r) => ({ r, sem: semesterSummary([{ absences: Number(r.absences), excused: Number(r.excused) }]) }))
      .filter(({ sem }) => sem.status !== "ok")
      .map(({ r, sem }) => ({
        studentName: r.full_name,
        groupCode: r.group_code,
        courseName: r.top_course,
        absences: sem.absences,
        excused: sem.excused,
        maxAbsences: sem.limit,
        remainingBeforeLimit: sem.remaining,
        attendancePercent: Number(r.held) ? Math.round(((Number(r.held) - sem.absences) / Number(r.held)) * 1000) / 10 : 100,
        status: sem.status as StudentRisk["status"],
      }))
      .sort((a, b) => a.remainingBeforeLimit - b.remainingBeforeLimit)
      .slice(0, 50);
  }

  async getGrades(user: CampusUser): Promise<GradeRecord[]> {
    if (user.role !== "student") return [];
    const rows = await this.q<{
      course_name: string;
      rk1: number | null;
      rk2: number | null;
      exam: number | null;
      total: number | null;
      letter: string | null;
      credits?: number | null;
    }>(
      `SELECT *
         FROM ${this.s}.grades
        WHERE user_id::text = $1
        ORDER BY course_name`,
      [user.id],
    );
    return rows.map((r) => {
      const rk1 = r.rk1 === null ? null : Number(r.rk1);
      const rk2 = r.rk2 === null ? null : Number(r.rk2);
      const admission = rk1 !== null && rk2 !== null ? Math.round(((rk1 + rk2) / 2) * 10) / 10 : rk1 ?? rk2;
      const total = r.total === null ? null : Number(r.total);
      const l = letterFromScore(total ?? admission);
      return {
        courseName: r.course_name,
        rk1,
        rk2,
        admission,
        exam: r.exam === null ? null : Number(r.exam),
        total,
        letter: r.letter ?? l?.letter ?? null,
        gpa: l?.gpa ?? null,
        credits: r.credits == null ? undefined : Number(r.credits),
      };
    });
  }

  async getAssignments(user: CampusUser): Promise<Assignment[]> {
    const byTeacher = user.role === "teacher";
    const rows = await this.q<{
      id: string;
      course_name: string;
      title: string;
      description: string | null;
      due_at: Date | null;
      source: string | null;
      url: string | null;
      materials: unknown;
    }>(
      `SELECT id::text AS id, course_name, title, description, due_at, source, url, materials
         FROM ${this.s}.assignments
        WHERE ${byTeacher ? "lower(teacher_email) = lower($1)" : "group_code = $1"}
          AND (due_at IS NULL OR due_at > now() - interval '7 days')
        ORDER BY due_at NULLS LAST
        LIMIT 40`,
      [byTeacher ? user.email : user.groupCode ?? ""],
    );
    const done = byTeacher
      ? []
      : await this.optional<{ assignment_id: string; status: "submitted" | "graded" }>(
          `SELECT assignment_id::text AS assignment_id, status FROM ${this.s}.submissions WHERE user_id::text = $1`,
          [user.id],
        );
    const statusOf = new Map(done.map((d) => [d.assignment_id, d.status]));
    return rows.map((r) => ({
      status: statusOf.get(r.id) ?? ("pending" as const),
      id: r.id,
      courseName: r.course_name,
      title: r.title,
      description: r.description,
      dueAt: r.due_at ? new Date(r.due_at).toISOString() : null,
      source: r.source === "moodle" ? "moodle" : r.source === "platonus" ? "platonus" : "lms",
      url: r.url,
      materials: Array.isArray(r.materials) ? (r.materials as Assignment["materials"]) : [],
    }));
  }

  async findRooms(query: string): Promise<Room[]> {
    if (!query.trim()) return [];
    // справочник маленький — ищем тем же алгоритмом, что и в демо (падежи, «корпус 1» ≠ «корпус 10»)
    const rows = await this.q<{
      code: string;
      building: string;
      floor: number | null;
      description: string | null;
      map_url: string | null;
      aliases: string | null;
    }>(`SELECT code, building, floor, description, map_url, aliases FROM ${this.s}.rooms LIMIT 2000`);
    return matchRooms(query, rows, (r) => (r.aliases ?? "").split(",").map((a) => a.trim()).filter(Boolean)).map((r) => ({
      code: r.code,
      building: r.building,
      floor: r.floor,
      description: r.description,
      mapUrl: r.map_url,
    }));
  }

  async getExams(user: CampusUser): Promise<Exam[]> {
    if (user.role !== "student") return [];
    const rows = await this.optional<{ course_name: string; date: string; start: string; room: string; building: string }>(
      `SELECT course_name, to_char(exam_date, 'YYYY-MM-DD') AS date, to_char(start_time, 'HH24:MI') AS start, room, building
         FROM ${this.s}.exams
        WHERE group_code = $1 AND exam_date >= $2::date
        ORDER BY exam_date`,
      [user.groupCode ?? "", campusNow().date],
    );
    return rows.map((r) => ({ courseName: r.course_name, date: r.date, start: r.start, room: r.room, building: r.building }));
  }

  async getGradebook(group: string, course: string): Promise<GradebookRow[]> {
    const rows = await this.q<{ id: string; full_name: string; rk1: string | null; rk2: string | null; exam: string | null }>(
      `SELECT u.id::text AS id, u.full_name, g.rk1, g.rk2, g.exam
         FROM ${this.s}.users u
         LEFT JOIN ${this.s}.grades g ON g.user_id::text = u.id::text AND g.course_name = $2
        WHERE u.group_code = $1 AND u.role = 'student' AND u.is_active
        ORDER BY u.full_name`,
      [group, course],
    );
    const num = (v: string | null) => (v === null ? null : Number(v));
    return rows.map((r) => ({ studentId: r.id, name: r.full_name, rk1: num(r.rk1), rk2: num(r.rk2), exam: num(r.exam) }));
  }

  /** Запись идёт через функции схемы (db/migrations/003): приложение не знает устройства таблиц. */
  async saveGrade(studentId: string, course: string, marks: Marks, author: CampusUser): Promise<void> {
    await this.q(`SELECT ${this.s}.set_grade($1, $2, $3::numeric, $4::numeric, $5::numeric, $6)`, [studentId, course, marks.rk1, marks.rk2, marks.exam, author.id]);
  }

  async getGradeHistory(studentId: string, course: string): Promise<GradeChange[]> {
    type Value = string | null;
    const rows = await this.q<{ changed_at: Date | string; changed_by_name: Value; old_rk1: Value; old_rk2: Value; old_exam: Value; new_rk1: Value; new_rk2: Value; new_exam: Value }>(
      `SELECT changed_at, changed_by_name, old_rk1, old_rk2, old_exam, new_rk1, new_rk2, new_exam
         FROM ${this.s}.grade_history
        WHERE user_id::text = $1 AND course_name = $2
        ORDER BY id DESC
        LIMIT 20`,
      [studentId, course],
    );
    const num = (v: Value) => (v === null ? null : Number(v));
    return rows.map((r) => ({
      at: new Date(r.changed_at).toISOString(),
      by: r.changed_by_name,
      before: { rk1: num(r.old_rk1), rk2: num(r.old_rk2), exam: num(r.old_exam) },
      after: { rk1: num(r.new_rk1), rk2: num(r.new_rk2), exam: num(r.new_exam) },
    }));
  }

  async listClassrooms(): Promise<string[]> {
    const rows = await this.q<{ code: string }>(`SELECT code FROM ${this.s}.rooms WHERE code ~ '^[0-9]' ORDER BY code`);
    return rows.map((r) => r.code);
  }

  async isRoomBusy(date: string, period: number, room: string, exceptGroup: string): Promise<boolean> {
    const rows = await this.q(
      `SELECT 1
         FROM ${this.s}.schedule s
         LEFT JOIN ${this.s}.schedule_changes c
                ON c.group_code = s.group_code AND c.period = s.period AND c.change_date = $1::date
        WHERE s.weekday = $2 AND (s.week_type = 'all' OR s.week_type = $3) AND s.period = $4
          AND s.group_code <> $5
          AND COALESCE(c.new_room, s.room) = $6
          AND NOT COALESCE(c.is_cancelled, false)
        LIMIT 1`,
      [date, weekdayOf(date), weekParity(date), period, exceptGroup, room],
    );
    return rows.length > 0;
  }

  async saveScheduleChange(c: ScheduleChangeInput): Promise<void> {
    await this.q(`SELECT ${this.s}.set_schedule_change($1, $2::date, $3::int, $4, $5::boolean, $6)`, [c.group, c.date, c.period, c.room, c.cancelled, c.note]);
  }

  async removeScheduleChange(date: string, group: string, period: number): Promise<void> {
    await this.q(`SELECT ${this.s}.clear_schedule_change($1, $2::date, $3::int)`, [group, date, period]);
  }

  async getFinance(user: CampusUser): Promise<FinanceStatus | null> {
    if (user.role !== "student") return null;
    const rows = await this.q<{
      payment_type: string | null;
      contract_amount: string | number;
      paid_amount: string | number;
      next_due_date: string | null;
      currency: string | null;
    }>(
      `SELECT payment_type, contract_amount, paid_amount, to_char(next_due_date, 'YYYY-MM-DD') AS next_due_date, currency
         FROM ${this.s}.finance WHERE user_id::text = $1 LIMIT 1`,
      [user.id],
    );
    const r = rows[0];
    if (!r) return null;
    const contract = Number(r.contract_amount);
    const paid = Number(r.paid_amount);
    return {
      paymentType: r.payment_type === "grant" ? "grant" : "paid",
      contractAmount: contract,
      paidAmount: paid,
      debt: Math.max(0, contract - paid),
      nextDueDate: r.next_due_date,
      currency: r.currency ?? "KZT",
    };
  }

  async getCourseNames(user: CampusUser): Promise<string[]> {
    const rows = await this.q<{ course_name: string }>(
      user.role === "teacher"
        ? `SELECT DISTINCT course_name FROM ${this.s}.schedule WHERE lower(teacher_email) = lower($1)`
        : `SELECT DISTINCT course_name FROM ${this.s}.schedule WHERE group_code = $1`,
      [user.role === "teacher" ? user.email : user.groupCode ?? ""],
    );
    return rows.map((r) => r.course_name);
  }

  async health() {
    try {
      await this.q(`SELECT 1 FROM ${this.s}.users LIMIT 1`);
      return { ok: true, provider: this.name };
    } catch (e) {
      return { ok: false, provider: this.name, details: (e as Error).message };
    }
  }
}
