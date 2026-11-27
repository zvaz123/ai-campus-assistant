/**
 * ДЕМО-провайдер: реалистичные тестовые данные, чтобы приложение работало сразу
 * после запуска. В продакшене установите DATA_PROVIDER=postgres или rest.
 * Все данные здесь вымышленные и помечаются в интерфейсе бейджем «Демо-данные».
 */
import bcrypt from "bcryptjs";
import { config } from "@/lib/config";
import { addDays, campusNow, weekdayOf, weekParity } from "./time";
import { buildAttendanceSummary, letterFromScore } from "./attendance-math";
import type {
  Assignment,
  AttendanceRecord,
  AttendanceSummary,
  CampusUser,
  FinanceStatus,
  GradeRecord,
  Lesson,
  Room,
  StudentRisk,
  UniversityProvider,
} from "./types";

const DEMO_PASSWORD = "Demo2026!";

interface DemoUserRecord extends CampusUser {
  passwordHash: string;
}

let usersCache: DemoUserRecord[] | null = null;
function users(): DemoUserRecord[] {
  if (usersCache) return usersCache;
  const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  usersCache = [
    {
      id: "demo-student-1",
      email: "student@ku.edu.kz",
      passwordHash: hash,
      fullName: "Айдана Нурланова",
      role: "student",
      groupCode: "ИС-22",
      faculty: "Инженерно-цифровой факультет (демо)",
      program: "Информационные системы",
      studyYear: 3,
    },
    // ещё несколько студентов — чтобы на показе отмечались с разных телефонов
    ...DEMO_CLASSMATES.map((s) => ({
      id: s.id,
      email: s.email,
      passwordHash: hash,
      fullName: s.studentName,
      role: "student" as const,
      groupCode: s.groupCode,
      faculty: "Инженерно-цифровой факультет (демо)",
      program: s.groupCode === "ИС-22" ? "Информационные системы" : "Вычислительная техника",
      studyYear: s.groupCode === "ИС-22" ? 3 : 2,
    })),
    {
      id: "demo-teacher-1",
      email: "teacher@ku.edu.kz",
      passwordHash: hash,
      fullName: "Данияр Касымов",
      role: "teacher",
      groupCode: null,
      faculty: "Инженерно-цифровой факультет (демо)",
    },
  ];
  return usersCache;
}

/**
 * Звонки СКУ: пара = 2 урока по 50 минут, между уроками и парами — перемена 10 минут,
 * обед 12:20–12:50. В скобках — уроки внутри пары.
 */
const BELLS: Record<number, [string, string]> = {
  1: ["08:30", "10:20"], // 08:30–09:20, 09:30–10:20
  2: ["10:30", "12:20"], // 10:30–11:20, 11:30–12:20 → обед до 12:50
  3: ["12:50", "14:40"], // 12:50–13:40, 13:50–14:40
  4: ["14:50", "16:40"], // 14:50–15:40, 15:50–16:40
  5: ["16:50", "18:40"], // 16:50–17:40, 17:50–18:40
};

interface Slot {
  group: string;
  weekday: number;
  period: number;
  course: string;
  type: string;
  teacher: string;
  room: string;
  building: string;
  week?: "all" | "odd" | "even";
}

const T_PHYS = "Данияр Касымов";
const SLOTS: Slot[] = [
  // ИС-22
  { group: "ИС-22", weekday: 1, period: 1, course: "Математический анализ", type: "лекция", teacher: "Ербол Ахметов", room: "301", building: "Главный корпус" },
  { group: "ИС-22", weekday: 1, period: 2, course: "Физика", type: "практика", teacher: T_PHYS, room: "234", building: "Корпус Б" },
  { group: "ИС-22", weekday: 1, period: 3, course: "Программирование на Python", type: "лаб.", teacher: "Анна Ковалёва", room: "412", building: "IT-корпус" },
  { group: "ИС-22", weekday: 2, period: 1, course: "Английский язык", type: "практика", teacher: "Сара Жумабекова", room: "215", building: "Главный корпус" },
  { group: "ИС-22", weekday: 2, period: 2, course: "Базы данных", type: "лекция", teacher: "Игорь Ли", room: "105", building: "IT-корпус" },
  { group: "ИС-22", weekday: 2, period: 3, course: "Физика", type: "лекция", teacher: T_PHYS, room: "234", building: "Корпус Б" },
  { group: "ИС-22", weekday: 3, period: 2, course: "Математический анализ", type: "практика", teacher: "Ербол Ахметов", room: "303", building: "Главный корпус" },
  { group: "ИС-22", weekday: 3, period: 3, course: "Физика", type: "лаб.", teacher: T_PHYS, room: "234", building: "Корпус Б" },
  { group: "ИС-22", weekday: 3, period: 4, course: "Казахский язык", type: "практика", teacher: "Гульнар Серикова", room: "118", building: "Главный корпус" },
  { group: "ИС-22", weekday: 4, period: 1, course: "Программирование на Python", type: "лекция", teacher: "Анна Ковалёва", room: "401", building: "IT-корпус" },
  { group: "ИС-22", weekday: 4, period: 2, course: "Базы данных", type: "лаб.", teacher: "Игорь Ли", room: "410", building: "IT-корпус" },
  { group: "ИС-22", weekday: 4, period: 3, course: "История Казахстана", type: "лекция", teacher: "Марат Байжанов", room: "220", building: "Главный корпус", week: "odd" },
  { group: "ИС-22", weekday: 4, period: 3, course: "Казахский язык", type: "практика", teacher: "Гульнар Серикова", room: "118", building: "Главный корпус", week: "even" },
  { group: "ИС-22", weekday: 5, period: 1, course: "Физика", type: "практика", teacher: T_PHYS, room: "234", building: "Корпус Б" },
  { group: "ИС-22", weekday: 5, period: 2, course: "Математический анализ", type: "лекция", teacher: "Ербол Ахметов", room: "301", building: "Главный корпус" },
  { group: "ИС-22", weekday: 5, period: 3, course: "Английский язык", type: "практика", teacher: "Сара Жумабекова", room: "215", building: "Главный корпус" },
  { group: "ИС-22", weekday: 6, period: 1, course: "Базы данных", type: "практика", teacher: "Игорь Ли", room: "410", building: "IT-корпус" },
  { group: "ИС-22", weekday: 6, period: 2, course: "Физическая культура", type: "практика", teacher: "Асхат Нуртаев", room: "Спортзал", building: "Спорткомплекс" },
  // ВТ-23 (для расписания преподавателя)
  { group: "ВТ-23", weekday: 1, period: 4, course: "Физика", type: "лекция", teacher: T_PHYS, room: "236", building: "Корпус Б" },
  { group: "ВТ-23", weekday: 2, period: 4, course: "Физика", type: "лаб.", teacher: T_PHYS, room: "234", building: "Корпус Б" },
  { group: "ВТ-23", weekday: 4, period: 4, course: "Физика", type: "практика", teacher: T_PHYS, room: "236", building: "Корпус Б" },
  { group: "ВТ-23", weekday: 5, period: 4, course: "Физика", type: "лекция", teacher: T_PHYS, room: "236", building: "Корпус Б" },
];

/** Замены считаются относительно текущей даты, чтобы демо всегда показывало «живое» расписание. */
function scheduleChanges(): { date: string; group: string; period: number; room?: string; building?: string; cancelled?: boolean; note: string }[] {
  const today = campusNow().date;
  return [
    { date: today, group: "ИС-22", period: 2, room: "210", building: "Корпус Б", note: "Замена аудитории" },
    { date: addDays(today, 1), group: "ИС-22", period: 3, cancelled: true, note: "Пара отменена: преподаватель на конференции" },
  ];
}

const ROOMS: Room[] = [
  { code: "105", building: "IT-корпус", floor: 1, description: "Лекционная аудитория. От входа IT-корпуса прямо по коридору, вторая дверь слева." },
  { code: "118", building: "Главный корпус", floor: 1, description: "Первый этаж, левое крыло, рядом с гардеробом." },
  { code: "210", building: "Корпус Б", floor: 2, description: "Второй этаж, от лестницы налево, напротив кафедры физики." },
  { code: "215", building: "Главный корпус", floor: 2, description: "Второй этаж, центральная лестница, затем направо." },
  { code: "220", building: "Главный корпус", floor: 2, description: "Второй этаж, конец правого крыла, большая лекционная аудитория." },
  { code: "234", building: "Корпус Б", floor: 2, description: "Второй этаж, лаборатория физики. От лестницы направо, в конце коридора." },
  { code: "236", building: "Корпус Б", floor: 2, description: "Второй этаж, рядом с лабораторией 234." },
  { code: "301", building: "Главный корпус", floor: 3, description: "Третий этаж, большая поточная аудитория над главным входом." },
  { code: "303", building: "Главный корпус", floor: 3, description: "Третий этаж, рядом с аудиторией 301." },
  { code: "401", building: "IT-корпус", floor: 4, description: "Четвёртый этаж, лифт — налево." },
  { code: "410", building: "IT-корпус", floor: 4, description: "Компьютерный класс, четвёртый этаж, правое крыло." },
  { code: "412", building: "IT-корпус", floor: 4, description: "Компьютерный класс (лаборатория программирования), рядом с 410." },
  { code: "Спортзал", building: "Спорткомплекс", floor: 1, description: "Отдельное здание за главным корпусом. Вход со стороны стадиона." },
  { code: "Библиотека", building: "Главный корпус", floor: 1, description: "Правое крыло. Читальный зал и выдача учебников." },
  { code: "Офис регистратора", building: "Главный корпус", floor: 1, description: "Первый этаж, напротив главного входа. Справки, транскрипты, заявления." },
  { code: "Деканат", building: "Главный корпус", floor: 2, description: "Второй этаж, левое крыло." },
  { code: "Бухгалтерия", building: "Главный корпус", floor: 1, description: "Первый этаж, левое крыло. Вопросы оплаты обучения." },
  { code: "Медпункт", building: "Главный корпус", floor: 1, description: "Первый этаж, торец левого крыла." },
  { code: "Столовая", building: "Главный корпус", floor: 0, description: "Цокольный этаж, вход с центральной лестницы." },
];

const ROOM_ALIASES: Record<string, string[]> = {
  Библиотека: ["библиотек", "кітапхана", "library"],
  "Офис регистратора": ["регистратор", "тіркеу", "registrar"],
  Деканат: ["деканат", "dean"],
  Бухгалтерия: ["бухгалтер", "accounting", "касса"],
  Медпункт: ["медпункт", "медицин", "дәрігер", "медбике", "medical", "nurse"],
  Столовая: ["столов", "буфет", "асхана", "canteen", "cafeteria"],
  Спортзал: ["спортзал", "спорт", "gym", "спортзал"],
};

const ATTENDANCE_RAW = [
  { courseName: "Физика", totalLessons: 75, held: 56, absences: 7, excused: 1, maxAbsences: 8 },
  { courseName: "Математический анализ", totalLessons: 60, held: 44, absences: 2, excused: 0, maxAbsences: 12 },
  { courseName: "Программирование на Python", totalLessons: 45, held: 33, absences: 0, excused: 0, maxAbsences: 9 },
  { courseName: "Базы данных", totalLessons: 45, held: 30, absences: 4, excused: 2, maxAbsences: 9 },
  { courseName: "Английский язык", totalLessons: 45, held: 28, absences: 1, excused: 0, maxAbsences: 9 },
  { courseName: "Казахский язык", totalLessons: 30, held: 20, absences: 4, excused: 0, maxAbsences: 6 },
  { courseName: "История Казахстана", totalLessons: 15, held: 8, absences: 0, excused: 0, maxAbsences: 3 },
  { courseName: "Физическая культура", totalLessons: 30, held: 10, absences: 1, excused: 1, maxAbsences: 6 },
];

/** Журнал групп для преподавателя (вымышленные студенты). */
const GROUP_ATTENDANCE_RAW = [
  { id: "demo-student-1", studentName: "Айдана Нурланова", groupCode: "ИС-22", courseName: "Физика", totalLessons: 75, held: 56, absences: 7, excused: 1, maxAbsences: 8 },
  { id: "demo-student-2", studentName: "Ерлан Сапаров", groupCode: "ИС-22", courseName: "Физика", totalLessons: 75, held: 56, absences: 10, excused: 1, maxAbsences: 8 },
  { id: "demo-student-3", studentName: "Мария Ким", groupCode: "ИС-22", courseName: "Физика", totalLessons: 75, held: 56, absences: 2, excused: 0, maxAbsences: 8 },
  { id: "demo-student-4", studentName: "Тимур Абенов", groupCode: "ИС-22", courseName: "Физика", totalLessons: 75, held: 56, absences: 6, excused: 0, maxAbsences: 8 },
  { id: "demo-student-5", studentName: "Алина Жакупова", groupCode: "ВТ-23", courseName: "Физика", totalLessons: 60, held: 40, absences: 8, excused: 2, maxAbsences: 8 },
  { id: "demo-student-6", studentName: "Денис Орлов", groupCode: "ВТ-23", courseName: "Физика", totalLessons: 60, held: 40, absences: 9, excused: 0, maxAbsences: 8 },
  { id: "demo-student-7", studentName: "Асель Муратова", groupCode: "ВТ-23", courseName: "Физика", totalLessons: 60, held: 40, absences: 1, excused: 1, maxAbsences: 8 },
];

/** Демо-аккаунты одногруппников (пароль тот же: Demo2026!). */
const DEMO_CLASSMATES = GROUP_ATTENDANCE_RAW.filter((s) => s.id !== "demo-student-1").map((s, i) => ({
  ...s,
  email: `student${i + 2}@ku.edu.kz`,
}));

/** Журнал QR-отметок в демо-режиме (живёт в памяти сервера). */
const gDemo = globalThis as unknown as { __demoAttendanceLog?: Map<string, AttendanceRecord> };
const attendanceLog = (gDemo.__demoAttendanceLog ??= new Map<string, AttendanceRecord>());

/** Добавляет к сводке отметки, сделанные через QR (в уроках: пара = 2 урока). */
function withLog<T extends { held: number; absences: number }>(studentId: string, courseName: string, base: T): T {
  let held = base.held;
  let absences = base.absences;
  for (const r of attendanceLog.values()) {
    if (r.studentId !== studentId || r.courseName !== courseName) continue;
    held += config.hoursPerPair;
    absences += Math.min(config.hoursPerPair, Math.max(0, r.missedHours));
  }
  return { ...base, held, absences };
}

const GRADES_RAW = [
  { courseName: "Физика", rk1: 74, rk2: null, credits: 5 },
  { courseName: "Математический анализ", rk1: 88, rk2: null, credits: 5 },
  { courseName: "Программирование на Python", rk1: 96, rk2: null, credits: 5 },
  { courseName: "Базы данных", rk1: 82, rk2: null, credits: 5 },
  { courseName: "Английский язык", rk1: 91, rk2: null, credits: 3 },
  { courseName: "Казахский язык", rk1: 79, rk2: null, credits: 3 },
  { courseName: "История Казахстана", rk1: 85, rk2: null, credits: 3 },
];

function assignments(): Assignment[] {
  const now = new Date();
  const at = (days: number, hour = 23, minute = 59) => {
    const d = new Date(now.getTime() + days * 86400000);
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Almaty", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    return `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+05:00`;
  };
  return [
    {
      id: "a1",
      courseName: "Математический анализ",
      title: "Изучение производных",
      description: "Изучить §4.1–4.3 (определение производной, правила дифференцирования, производная сложной функции). Решить задачи №12–25.",
      dueAt: at(2),
      source: "platonus",
      materials: [{ title: "Лекция 7. Производная функции (PDF)" }, { title: "Методичка: задачи на дифференцирование" }],
      status: "pending",
    },
    {
      id: "a2",
      courseName: "Программирование на Python",
      title: "Практика: функции и рекурсия",
      description: "10 задач в Moodle: факториал, Фибоначчи, бинарный поиск, обход вложенных списков. Автопроверка тестами.",
      dueAt: at(1, 18, 0),
      source: "moodle",
      materials: [{ title: "Слайды «Функции в Python»" }],
      status: "pending",
    },
    {
      id: "a3",
      courseName: "Физика",
      title: "Лабораторная работа №5 «Законы Ньютона» — отчёт",
      description: "Оформить отчёт по шаблону: цель, схема установки, таблица измерений, расчёт погрешностей, вывод.",
      dueAt: at(4),
      source: "moodle",
      materials: [{ title: "Шаблон отчёта по лабораторной работе" }],
      status: "pending",
    },
    {
      id: "a4",
      courseName: "Английский язык",
      title: "Essay: My Future Profession (250 words)",
      description: "Write an essay about your future profession using Present Perfect and First Conditional.",
      dueAt: at(3),
      source: "platonus",
      status: "pending",
    },
    {
      id: "a5",
      courseName: "Базы данных",
      title: "Нормализация БД до 3НФ + ER-диаграмма",
      description: "Спроектировать БД «Библиотека университета», привести к 3НФ, построить ER-диаграмму (draw.io).",
      dueAt: at(6),
      source: "moodle",
      materials: [{ title: "Лекция 5. Нормальные формы" }],
      status: "pending",
    },
    {
      id: "a6",
      courseName: "Казахский язык",
      title: "«Менің университетім» мәтіні",
      description: "Мәтінді оқу, аудару және мазмұндау (1 бет).",
      dueAt: at(5),
      source: "platonus",
      status: "pending",
    },
    {
      id: "a7",
      courseName: "История Казахстана",
      title: "Эссе «Алаш Орда»",
      description: "Сдано. Ожидает проверки.",
      dueAt: at(-2),
      source: "platonus",
      status: "submitted",
    },
  ];
}

function lessonsFor(user: CampusUser, date: string): Lesson[] {
  const weekday = weekdayOf(date);
  const parity = weekParity(date);
  const changes = scheduleChanges().filter((c) => c.date === date);
  const slots = SLOTS.filter((s) => {
    if (s.weekday !== weekday) return false;
    if (s.week && s.week !== "all" && s.week !== parity) return false;
    return user.role === "teacher" ? s.teacher === user.fullName : s.group === user.groupCode;
  });
  return slots
    .map((s): Lesson => {
      const [start, end] = BELLS[s.period];
      const change = changes.find((c) => c.group === s.group && c.period === s.period);
      return {
        date,
        period: s.period,
        start,
        end,
        courseName: s.course,
        lessonType: s.type,
        teacher: s.teacher,
        group: s.group,
        room: change?.room ?? s.room,
        building: change?.building ?? s.building,
        changed: Boolean(change),
        cancelled: Boolean(change?.cancelled),
        note: change?.note ?? null,
      };
    })
    .sort((a, b) => a.period - b.period);
}

export class DemoProvider implements UniversityProvider {
  readonly name = "demo";

  async authenticate(email: string, password: string): Promise<CampusUser | null> {
    const record = users().find((u) => u.email === email.toLowerCase());
    if (!record) return null;
    const ok = await bcrypt.compare(password, record.passwordHash);
    if (!ok) return null;
    const { passwordHash: _ignored, ...user } = record;
    return user;
  }

  async getSchedule(user: CampusUser, date: string): Promise<Lesson[]> {
    return lessonsFor(user, date);
  }

  async getAttendance(user: CampusUser): Promise<AttendanceSummary[]> {
    if (user.role !== "student") return [];
    return ATTENDANCE_RAW.map((row) => {
      // у одногруппников своя посещаемость по физике
      const own = GROUP_ATTENDANCE_RAW.find((g) => g.id === user.id && g.courseName === row.courseName);
      const base = own ? { ...row, totalLessons: own.totalLessons, held: own.held, absences: own.absences, excused: own.excused, maxAbsences: own.maxAbsences } : row;
      return buildAttendanceSummary(withLog(user.id, row.courseName, base));
    });
  }

  async getGroupRoster(groupCode: string): Promise<{ id: string; name: string }[]> {
    return GROUP_ATTENDANCE_RAW.filter((s) => s.groupCode === groupCode).map((s) => ({ id: s.id, name: s.studentName }));
  }

  async recordAttendance(entries: AttendanceRecord[]): Promise<void> {
    for (const e of entries) attendanceLog.set(`${e.studentId}|${e.courseName}|${e.date}`, e);
  }

  async getGrades(user: CampusUser): Promise<GradeRecord[]> {
    if (user.role !== "student") return [];
    return GRADES_RAW.map((g) => {
      const admission = g.rk2 === null ? g.rk1 : Math.round(((g.rk1 + g.rk2) / 2) * 10) / 10;
      const l = letterFromScore(admission);
      return { ...g, admission, exam: null, total: null, letter: l?.letter ?? null, gpa: l?.gpa ?? null };
    });
  }

  async getAssignments(user: CampusUser): Promise<Assignment[]> {
    if (user.role === "teacher") return assignments().filter((a) => a.courseName === "Физика");
    return assignments();
  }

  async findRooms(query: string): Promise<Room[]> {
    const q = query.toLowerCase().trim();
    if (!q) return [];
    return ROOMS.filter((r) => {
      if (r.code.toLowerCase() === q || r.code.toLowerCase().includes(q)) return true;
      return (ROOM_ALIASES[r.code] ?? []).some((a) => q.includes(a) || a.includes(q));
    }).slice(0, 5);
  }

  async getFinance(user: CampusUser): Promise<FinanceStatus | null> {
    if (user.role !== "student") return null;
    return {
      paymentType: "paid",
      contractAmount: 1_050_000,
      paidAmount: 525_000,
      debt: 525_000,
      nextDueDate: addDays(campusNow().date, 24),
      currency: "KZT",
    };
  }

  async getCourseNames(user: CampusUser): Promise<string[]> {
    const names = new Set(
      SLOTS.filter((s) => (user.role === "teacher" ? s.teacher === user.fullName : s.group === user.groupCode)).map(
        (s) => s.course,
      ),
    );
    return [...names];
  }

  async getStudentsAtRisk(teacher: CampusUser): Promise<StudentRisk[]> {
    if (teacher.role !== "teacher") return [];
    const taught = new Set(SLOTS.filter((s) => s.teacher === teacher.fullName).map((s) => `${s.group}|${s.course}`));
    return GROUP_ATTENDANCE_RAW.filter((r) => taught.has(`${r.groupCode}|${r.courseName}`))
      .map((r) => ({ r, s: buildAttendanceSummary(withLog(r.id, r.courseName, r)) }))
      .filter(({ s }) => s.status !== "ok")
      .map(({ r, s }) => ({
        studentName: r.studentName,
        groupCode: r.groupCode,
        courseName: r.courseName,
        absences: s.absences,
        excused: s.excused,
        maxAbsences: s.maxAbsences,
        remainingBeforeLimit: s.remainingBeforeLimit,
        attendancePercent: s.attendancePercent,
        status: s.status as StudentRisk["status"],
      }))
      .sort((a, b) => a.remainingBeforeLimit - b.remainingBeforeLimit);
  }

  async health() {
    return { ok: true, provider: this.name, details: "Демо-данные (вымышленные)" };
  }
}
