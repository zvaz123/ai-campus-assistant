/**
 * ДЕМО-провайдер: реалистичные тестовые данные, чтобы приложение работало сразу
 * после запуска. В продакшене установите DATA_PROVIDER=postgres или rest.
 * Все данные здесь вымышленные и помечаются в интерфейсе бейджем «Демо-данные».
 */
import bcrypt from "bcryptjs";
import { config } from "@/lib/config";
import { BELLS } from "@/lib/bells";
import { kv, kvShared } from "@/lib/kv";
import { BUILDINGS } from "./sku-data";
import { matchRooms } from "./rooms-search";
import { admissionRating, finalScore } from "@/lib/grading";
import { addDays, campusNow, weekdayOf, weekParity } from "./time";
import { buildAttendanceSummary, letterFromScore, semesterSummary } from "./attendance-math";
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

export const DEMO_PASSWORD = "Demo2026!";

interface DemoUserRecord extends CampusUser {
  passwordHash: string;
}

let usersCache: DemoUserRecord[] | null = null;
export function users(): DemoUserRecord[] {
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

// звонки СКУ — общие для всего приложения (src/lib/bells.ts)

export interface Slot {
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
export const SLOTS: Slot[] = [
  // ИС-22
  { group: "ИС-22", weekday: 1, period: 1, course: "Математический анализ", type: "лекция", teacher: "Ербол Ахметов", room: "301", building: "Учебный корпус №1" },
  { group: "ИС-22", weekday: 1, period: 2, course: "Физика", type: "практика", teacher: T_PHYS, room: "234", building: "Учебный корпус №2" },
  { group: "ИС-22", weekday: 1, period: 3, course: "Программирование на Python", type: "лаб.", teacher: "Анна Ковалёва", room: "412", building: "УЛК" },
  { group: "ИС-22", weekday: 2, period: 1, course: "Английский язык", type: "практика", teacher: "Сара Жумабекова", room: "215", building: "Учебный корпус №1" },
  { group: "ИС-22", weekday: 2, period: 2, course: "Базы данных", type: "лекция", teacher: "Игорь Ли", room: "105", building: "УЛК" },
  { group: "ИС-22", weekday: 2, period: 3, course: "Физика", type: "лекция", teacher: T_PHYS, room: "234", building: "Учебный корпус №2" },
  { group: "ИС-22", weekday: 3, period: 2, course: "Математический анализ", type: "практика", teacher: "Ербол Ахметов", room: "303", building: "Учебный корпус №1" },
  { group: "ИС-22", weekday: 3, period: 3, course: "Физика", type: "лаб.", teacher: T_PHYS, room: "234", building: "Учебный корпус №2" },
  { group: "ИС-22", weekday: 3, period: 4, course: "Казахский язык", type: "практика", teacher: "Гульнар Серикова", room: "118", building: "Учебный корпус №1" },
  { group: "ИС-22", weekday: 4, period: 1, course: "Программирование на Python", type: "лекция", teacher: "Анна Ковалёва", room: "401", building: "УЛК" },
  { group: "ИС-22", weekday: 4, period: 2, course: "Базы данных", type: "лаб.", teacher: "Игорь Ли", room: "410", building: "УЛК" },
  { group: "ИС-22", weekday: 4, period: 3, course: "История Казахстана", type: "лекция", teacher: "Марат Байжанов", room: "220", building: "Учебный корпус №1", week: "odd" },
  { group: "ИС-22", weekday: 4, period: 3, course: "Казахский язык", type: "практика", teacher: "Гульнар Серикова", room: "118", building: "Учебный корпус №1", week: "even" },
  { group: "ИС-22", weekday: 5, period: 1, course: "Физика", type: "практика", teacher: T_PHYS, room: "234", building: "Учебный корпус №2" },
  { group: "ИС-22", weekday: 5, period: 2, course: "Математический анализ", type: "лекция", teacher: "Ербол Ахметов", room: "301", building: "Учебный корпус №1" },
  { group: "ИС-22", weekday: 5, period: 3, course: "Английский язык", type: "практика", teacher: "Сара Жумабекова", room: "215", building: "Учебный корпус №1" },
  { group: "ИС-22", weekday: 6, period: 1, course: "Базы данных", type: "практика", teacher: "Игорь Ли", room: "410", building: "УЛК" },
  { group: "ИС-22", weekday: 6, period: 2, course: "Физическая культура", type: "практика", teacher: "Асхат Нуртаев", room: "Спортзал", building: "Спорткомплекс" },
  // ВТ-23 (для расписания преподавателя)
  { group: "ВТ-23", weekday: 1, period: 4, course: "Физика", type: "лекция", teacher: T_PHYS, room: "236", building: "Учебный корпус №2" },
  { group: "ВТ-23", weekday: 2, period: 4, course: "Физика", type: "лаб.", teacher: T_PHYS, room: "234", building: "Учебный корпус №2" },
  { group: "ВТ-23", weekday: 4, period: 4, course: "Физика", type: "практика", teacher: T_PHYS, room: "236", building: "Учебный корпус №2" },
  { group: "ВТ-23", weekday: 5, period: 4, course: "Физика", type: "лекция", teacher: T_PHYS, room: "236", building: "Учебный корпус №2" },
];

/** Замены считаются относительно текущей даты, чтобы демо всегда показывало «живое» расписание. */
export function scheduleChanges(): { date: string; group: string; period: number; room?: string; building?: string; cancelled?: boolean; note: string }[] {
  const today = campusNow().date;
  return [
    { date: today, group: "ИС-22", period: 2, room: "210", building: "Учебный корпус №2", note: "Замена аудитории" },
    { date: addDays(today, 1), group: "ИС-22", period: 3, cancelled: true, note: "Пара отменена: преподаватель на конференции" },
  ];
}

export const ROOMS: Room[] = [
  { code: "105", building: "УЛК", floor: 1, description: "Лекционная аудитория. От главного входа УЛК прямо по коридору, вторая дверь слева." },
  { code: "118", building: "Учебный корпус №1", floor: 1, description: "Первый этаж, левое крыло, рядом с гардеробом." },
  { code: "210", building: "Учебный корпус №2", floor: 2, description: "Второй этаж, от лестницы налево, напротив кафедры физики." },
  { code: "215", building: "Учебный корпус №1", floor: 2, description: "Второй этаж, центральная лестница, затем направо." },
  { code: "220", building: "Учебный корпус №1", floor: 2, description: "Второй этаж, конец правого крыла, большая лекционная аудитория." },
  { code: "234", building: "Учебный корпус №2", floor: 2, description: "Второй этаж, лаборатория физики. От лестницы направо, в конце коридора." },
  { code: "236", building: "Учебный корпус №2", floor: 2, description: "Второй этаж, рядом с лабораторией 234." },
  { code: "301", building: "Учебный корпус №1", floor: 3, description: "Третий этаж, большая поточная аудитория над главным входом." },
  { code: "303", building: "Учебный корпус №1", floor: 3, description: "Третий этаж, рядом с аудиторией 301." },
  { code: "401", building: "УЛК", floor: 4, description: "Четвёртый этаж, лифт — налево." },
  { code: "410", building: "УЛК", floor: 4, description: "Компьютерный класс, четвёртый этаж, правое крыло." },
  { code: "412", building: "УЛК", floor: 4, description: "Компьютерный класс (лаборатория программирования), рядом с 410." },
  { code: "Спортзал", building: "Спорткомплекс", floor: 1, description: "Спортзал для занятий физкультурой (демо-аудитория расписания)." },
  // ---- службы СКУ (по открытым данным ku.edu.kz) ----
  { code: "Приёмная комиссия", building: "Учебный корпус №6 (ул. Жумабаева, 114)", floor: 1, description: "Ауд. 118. Тел. 8 (7152) 49-30-37, call-центр 8 (7152) 35-00-09, admission@ku.edu.kz. Часы: 09:00–18:00, в период приёма документов — без выходных." },
  { code: "Департамент по работе со студентами", building: "Учебный корпус №1", floor: 1, description: "Каб. 152. Заселение в общежитие, студенческие вопросы, соглашения о проживании." },
  { code: "Военная кафедра", building: "Учебный корпус №7", floor: null, description: "Военная кафедра университета, вход через вахту корпуса №7." },
  { code: "Столовая", building: "Учебный корпус №4", floor: 1, description: "Столовая на 1 этаже. Пн–пт 09:00–18:00, сб 09:00–15:00. Оплата картой или наличными. Также столовые есть в общежитиях №1 и №2." },
  { code: "Буфет", building: "Учебные корпуса №5 и №6", floor: 1, description: "Буфеты на 1 этаже корпусов №5 и №6; в корпусе №5 в холле — кофейня, в №6 — COFFEE/TEA." },
  { code: "Кофейня", building: "Учебный корпус №2", floor: 1, description: "Фамильная кофейня-пекарня на 1 этаже. Пн–пт 09:00–18:00, сб 09:00–15:00." },
  { code: "Бассейн", building: "Бассейн СКУ", floor: null, description: "Плавательный бассейн университета: физкультура и спортивные секции (спортклуб «Сұңқар»)." },
  { code: "Профилакторий", building: "Учебный корпус №8", floor: null, description: "Студенческий профилакторий (вахта корпуса №8)." },
  { code: "Общежитие №1", building: "Общежития СКУ", floor: null, description: "302 места, есть столовая и полицейский опорный пункт. Заявка на заселение — astra.ku.edu.kz." },
  { code: "Общежитие №2", building: "Общежития СКУ", floor: null, description: "445 мест, столовая, зал борьбы, гиревой зал, лыжная база. Заявка — astra.ku.edu.kz." },
  { code: "Общежитие №3", building: "Общежития СКУ", floor: null, description: "360 мест. Заявка на заселение — astra.ku.edu.kz." },
  { code: "Библиотека", building: "Научная библиотека СКУ", floor: null, description: "Читальные залы, учебники, электронные ресурсы. Тел. +7 (7152) 46-21-12. Для записи нужен студенческий билет." },
  // ---- демо-расположение (в открытых источниках место не указано) ----
  { code: "Офис регистратора", building: "Учебный корпус №1", floor: 1, description: "Справки, транскрипты, заявления (тел. 8 (7152) 49-32-33). Кабинет — демо, уточните на ku.edu.kz." },
  { code: "Деканат", building: "Учебный корпус №1", floor: 2, description: "Деканат вашего факультета. Кабинет — демо, уточните в своём деканате." },
  { code: "Бухгалтерия", building: "Учебный корпус №1", floor: 1, description: "Оплата обучения и расчёты со студентами (тел. 8 (7152) 49-32-52). Кабинет — демо, уточните." },
  { code: "Медпункт", building: "Учебный корпус №1", floor: 1, description: "Первая помощь; университетская клиника — UniMed. Кабинет — демо, уточните." },
  // ---- корпуса ----
  ...BUILDINGS.map((b) => ({ code: b.name, building: b.address ?? "Kozybayev University, Петропавловск", floor: null, description: b.notes })),
];

const DORM = ["общежит", "общаг", "жатақхана", "dorm"];
export const ROOM_ALIASES: Record<string, string[]> = {
  Библиотека: ["библиотек", "кітапхана", "library"],
  "Офис регистратора": ["регистратор", "тіркеу", "registrar", "транскрипт"],
  Деканат: ["деканат", "dean"],
  Бухгалтерия: ["бухгалтер", "accounting", "касса"],
  Медпункт: ["медпункт", "медицин", "дәрігер", "медбике", "medical", "nurse", "unimed"],
  Столовая: ["столов", "асхана", "canteen", "cafeteria"],
  Буфет: ["буфет"],
  Кофейня: ["кофе", "кофейн", "пекарн", "coffee"],
  Спортзал: ["спортзал", "gym"],
  Бассейн: ["бассейн", "жүзу", "pool", "swimming"],
  "Приёмная комиссия": ["приемн", "приёмн", "абитуриент", "қабылдау", "admission"],
  "Департамент по работе со студентами": ["департамент", "заселен", "student affairs"],
  "Военная кафедра": ["военн", "әскери", "military"],
  Профилакторий: ["профилактор"],
  "Общежитие №1": DORM,
  "Общежитие №2": DORM,
  "Общежитие №3": DORM,
  ...Object.fromEntries(BUILDINGS.map((b) => [b.name, b.aliases])),
};

/** Пропуски Айданы по дисциплинам (в уроках). Итого за семестр: 37, из них 4 уважительных → 33 из 40. */
export const ATTENDANCE_RAW = [
  { courseName: "Физика", totalLessons: 75, held: 56, absences: 12, excused: 1 },
  { courseName: "Математический анализ", totalLessons: 60, held: 44, absences: 6, excused: 0 },
  { courseName: "Программирование на Python", totalLessons: 45, held: 33, absences: 2, excused: 0 },
  { courseName: "Базы данных", totalLessons: 45, held: 30, absences: 7, excused: 2 },
  { courseName: "Английский язык", totalLessons: 45, held: 28, absences: 3, excused: 0 },
  { courseName: "Казахский язык", totalLessons: 30, held: 20, absences: 6, excused: 0 },
  { courseName: "История Казахстана", totalLessons: 15, held: 8, absences: 0, excused: 0 },
  { courseName: "Физическая культура", totalLessons: 30, held: 10, absences: 1, excused: 1 },
];

/**
 * Журнал групп для преподавателя (вымышленные студенты): пропуски по физике
 * + пропуски по остальным дисциплинам (others / othersExcused) — для общего лимита за семестр.
 */
export const GROUP_ATTENDANCE_RAW = [
  { id: "demo-student-1", studentName: "Айдана Нурланова", groupCode: "ИС-22", courseName: "Физика", totalLessons: 75, held: 56, absences: 12, excused: 1, others: 25, othersExcused: 3 }, // 33/40 — предупреждение
  { id: "demo-student-2", studentName: "Ерлан Сапаров", groupCode: "ИС-22", courseName: "Физика", totalLessons: 75, held: 56, absences: 10, excused: 1, others: 31, othersExcused: 0 }, // 40/40 — лимит
  { id: "demo-student-3", studentName: "Мария Ким", groupCode: "ИС-22", courseName: "Физика", totalLessons: 75, held: 56, absences: 2, excused: 0, others: 8, othersExcused: 0 }, // 10/40
  { id: "demo-student-4", studentName: "Тимур Абенов", groupCode: "ИС-22", courseName: "Физика", totalLessons: 75, held: 56, absences: 6, excused: 0, others: 28, othersExcused: 2 }, // 32/40 — предупреждение
  { id: "demo-student-5", studentName: "Алина Жакупова", groupCode: "ВТ-23", courseName: "Физика", totalLessons: 60, held: 40, absences: 8, excused: 2, others: 20, othersExcused: 0 }, // 26/40
  { id: "demo-student-6", studentName: "Денис Орлов", groupCode: "ВТ-23", courseName: "Физика", totalLessons: 60, held: 40, absences: 9, excused: 0, others: 33, othersExcused: 1 }, // 41/40 — лимит
  { id: "demo-student-7", studentName: "Асель Муратова", groupCode: "ВТ-23", courseName: "Физика", totalLessons: 60, held: 40, absences: 1, excused: 1, others: 4, othersExcused: 0 }, // 4/40
];

/** Успеваемость студентов по физике (для аналитики преподавателя): РК1, сданные и просроченные задания. */
export const PHYSICS_PROGRESS: Record<string, { rk1: number; submitted: number; overdue: number }> = {
  "demo-student-1": { rk1: 74, submitted: 0, overdue: 0 },
  "demo-student-2": { rk1: 48, submitted: 0, overdue: 2 },
  "demo-student-3": { rk1: 91, submitted: 3, overdue: 0 },
  "demo-student-4": { rk1: 61, submitted: 1, overdue: 1 },
  "demo-student-5": { rk1: 66, submitted: 2, overdue: 0 },
  "demo-student-6": { rk1: 43, submitted: 0, overdue: 2 },
  "demo-student-7": { rk1: 88, submitted: 3, overdue: 0 },
};

/** Детерминированный «шум» 0…1 по строке — чтобы демо-карта выглядела живой, но не менялась. */
function noise(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/** Распределяет total по строкам пропорционально весам (метод наибольших остатков). */
export function distribute(total: number, weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0) || 1;
  const raw = weights.map((w) => (w / sum) * total);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((s, n) => s + n, 0);
  raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac)
    .forEach(({ i }) => {
      if (left-- > 0) out[i] += 1;
    });
  return out;
}

/** Пропуски студента по всем дисциплинам (с учётом QR-отметок). */
export function studentRows(studentId: string) {
  const own = GROUP_ATTENDANCE_RAW.find((g) => g.id === studentId);
  if (!own || own.id === "demo-student-1") return ATTENDANCE_RAW.map((r) => withLog(studentId, r.courseName, r));
  const others = ATTENDANCE_RAW.filter((r) => r.courseName !== own.courseName);
  const abs = distribute(own.others, others.map((r) => r.absences));
  const exc = distribute(own.othersExcused, others.map((r) => r.excused || 0.01));
  return ATTENDANCE_RAW.map((r) => {
    if (r.courseName === own.courseName) return withLog(studentId, r.courseName, { ...r, held: own.held, totalLessons: own.totalLessons, absences: own.absences, excused: own.excused });
    const i = others.indexOf(r);
    return withLog(studentId, r.courseName, { ...r, absences: abs[i], excused: Math.min(abs[i], exc[i]) });
  });
}

/** Демо-аккаунты одногруппников (пароль тот же: Demo2026!). */
const DEMO_CLASSMATES = GROUP_ATTENDANCE_RAW.filter((s) => s.id !== "demo-student-1").map((s, i) => ({
  ...s,
  email: `student${i + 2}@ku.edu.kz`,
}));

/**
 * Журнал QR-отметок в демо-режиме. Хранится в общем хранилище (Redis на Vercel),
 * а здесь — копия, которую подгружаем перед расчётами (loadLog).
 */
const gDemo = globalThis as unknown as { __demoAttendanceLog?: Map<string, AttendanceRecord> };
const attendanceLog = (gDemo.__demoAttendanceLog ??= new Map<string, AttendanceRecord>());
const LOG_KEY = "demo:attendance";
const LOG_TTL = 30 * 86_400;

async function loadLog() {
  if (!kvShared()) return; // локально всё и так в памяти одного процесса
  try {
    const all = await kv.hgetall<AttendanceRecord>(LOG_KEY);
    attendanceLog.clear();
    for (const [k, v] of Object.entries(all)) attendanceLog.set(k, v);
  } catch (e) {
    console.error("[demo] load attendance log:", (e as Error).message);
  }
}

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

export const GRADES_RAW = [
  { courseName: "Физика", rk1: 74, rk2: null, credits: 5 },
  { courseName: "Математический анализ", rk1: 88, rk2: null, credits: 5 },
  { courseName: "Программирование на Python", rk1: 96, rk2: null, credits: 5 },
  { courseName: "Базы данных", rk1: 82, rk2: null, credits: 5 },
  { courseName: "Английский язык", rk1: 91, rk2: null, credits: 3 },
  { courseName: "Казахский язык", rk1: 79, rk2: null, credits: 3 },
  { courseName: "История Казахстана", rk1: 85, rk2: null, credits: 3 },
];

export function assignments(): Assignment[] {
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

/** Правки преподавателя в демо-режиме: хранятся поверх исходных данных в KV. */
const GRADES_KEY = "demo:grades";
const CHANGES_KEY = "demo:changes";
const HISTORY_KEY = "demo:grade-history";
type Change = { date: string; group: string; period: number; room?: string; building?: string; cancelled?: boolean; note: string | null; removed?: boolean };
const changeKey = (c: { date: string; group: string; period: number }) => `${c.date}|${c.group}|${c.period}`;

async function allChanges(): Promise<Change[]> {
  const map = new Map<string, Change>(scheduleChanges().map((c) => [changeKey(c), c]));
  for (const [k, v] of Object.entries(await kv.hgetall<Change>(CHANGES_KEY))) map.set(k, v);
  return [...map.values()].filter((c) => !c.removed);
}

/** Баллы студента по дисциплине: исходные демо-значения или то, что выставил преподаватель. */
async function marksOf(studentId: string): Promise<(courseName: string) => Marks> {
  const saved = await kv.hgetall<Marks>(GRADES_KEY);
  return (courseName) => {
    const own = saved[`${studentId}|${courseName}`];
    if (own) return own;
    const base = GRADES_RAW.find((g) => g.courseName === courseName);
    const physics = courseName === "Физика" ? PHYSICS_PROGRESS[studentId]?.rk1 : undefined;
    return { rk1: physics ?? base?.rk1 ?? null, rk2: base?.rk2 ?? null, exam: null };
  };
}

function lessonsFor(user: CampusUser, date: string, allDayChanges: Change[]): Lesson[] {
  const weekday = weekdayOf(date);
  const parity = weekParity(date);
  const changes = allDayChanges.filter((c) => c.date === date);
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
    return lessonsFor(user, date, await allChanges());
  }

  async getAttendance(user: CampusUser): Promise<AttendanceSummary[]> {
    if (user.role !== "student") return [];
    return studentRows(user.id).map(buildAttendanceSummary);
  }

  /**
   * Аналитика преподавателя. Посещаемость по слотам с реальными закономерностями:
   * первая пара в понедельник и вечерние пары посещают хуже, суббота — тоже.
   */
  async getTeacherAnalytics(teacher: CampusUser): Promise<{ cells: HeatCell[]; students: StudentOutlookInput[] }> {
    if (teacher.role !== "teacher") return { cells: [], students: [] };
    const slots = SLOTS.filter((s) => s.teacher === teacher.fullName);
    // учебных недель с начала семестра
    const weeks = Math.max(1, Math.round((Date.now() - new Date(`${config.semesterStart}T00:00:00Z`).getTime()) / (7 * 86_400_000)));

    const cells: HeatCell[] = [];
    // демо: преподаватель видит все слоты своих групп (весь день недели), а не только свои
    const groups = [...new Set(slots.map((s) => s.group))];
    for (const group of groups) {
      for (let weekday = 1; weekday <= 6; weekday++) {
        for (let period = 1; period <= 5; period++) {
          const s = SLOTS.find((x) => x.group === group && x.weekday === weekday && x.period === period);
          if (!s) continue;
          let rate = 90 - noise(`${group}${weekday}${period}`) * 8;
          if (weekday === 1 && period === 1) rate -= 30; // понедельник, 08:30
          else if (period === 1) rate -= 9;
          if (period >= 4) rate -= 7;
          if (weekday === 6) rate -= 14;
          if (s.course === "Физическая культура") rate -= 6;
          if (group === "ВТ-23") rate -= 3;
          cells.push({ groupCode: group, courseName: s.course, weekday, period, rate: Math.round(Math.max(35, Math.min(99, rate)) * 10) / 10, lessons: weeks });
        }
      }
    }

    const saved = await kv.hgetall<Marks>(GRADES_KEY);
    const taught = new Set(slots.map((s) => `${s.group}|${s.course}`));
    const students: StudentOutlookInput[] = GROUP_ATTENDANCE_RAW.filter((r) => taught.has(`${r.groupCode}|${r.courseName}`)).map((r) => {
      const rows = studentRows(r.id);
      const course = rows.find((x) => x.courseName === r.courseName)!;
      const sem = semesterSummary(rows);
      const p = PHYSICS_PROGRESS[r.id] ?? { rk1: 70, submitted: 1, overdue: 0 };
      const marks = saved[`${r.id}|${r.courseName}`];
      return {
        studentName: r.studentName,
        groupCode: r.groupCode,
        courseName: r.courseName,
        rk1: marks ? marks.rk1 : p.rk1,
        rk2: marks ? marks.rk2 : null,
        absences: course.absences,
        held: course.held,
        semesterUnexcused: sem.unexcused,
        submitted: p.submitted,
        overdue: p.overdue,
      };
    });
    return { cells, students };
  }

  /** Сессия начинается через 18 дней: экзамен раз в 3 дня, в 09:00. */
  async getExams(user: CampusUser): Promise<Exam[]> {
    if (user.role !== "student") return [];
    const start = addDays(campusNow().date, 18);
    const rooms = ["301", "234", "412", "105", "215", "118", "220"];
    return GRADES_RAW.map((g, i) => ({
      courseName: g.courseName,
      date: addDays(start, i * 3),
      start: "09:00",
      room: rooms[i % rooms.length],
      building: i % 3 === 1 ? "Учебный корпус №2" : i % 3 === 2 ? "УЛК" : "Учебный корпус №1",
    }));
  }

  /** Серия дней без пропусков: базовое значение + QR-отметки (присутствие продлевает, пропуск обнуляет). */
  async getPresenceStreak(user: CampusUser): Promise<number> {
    const base: Record<string, number> = {
      "demo-student-1": 4,
      "demo-student-2": 0,
      "demo-student-3": 12,
      "demo-student-4": 2,
      "demo-student-5": 6,
      "demo-student-6": 0,
      "demo-student-7": 21,
    };
    let streak = base[user.id] ?? 3;
    const days = new Map<string, number>();
    for (const r of attendanceLog.values()) if (r.studentId === user.id) days.set(r.date, Math.max(days.get(r.date) ?? 0, r.missedHours));
    for (const [, missed] of [...days].sort(([a], [b]) => a.localeCompare(b))) streak = missed > 0 ? 0 : streak + 1;
    return streak;
  }

  /** Рейтинг групп факультета по посещаемости (демо: две «живые» группы + три условные). */
  async getGroupRanking(): Promise<{ groupCode: string; attendancePercent: number; students: number }[]> {
    const live = ["ИС-22", "ВТ-23"].map((groupCode) => {
      const members = GROUP_ATTENDANCE_RAW.filter((s) => s.groupCode === groupCode);
      const pct = members.map((m) => {
        const rows = studentRows(m.id);
        const held = rows.reduce((s, r) => s + r.held, 0);
        const abs = rows.reduce((s, r) => s + r.absences, 0);
        return held ? ((held - abs) / held) * 100 : 100;
      });
      return { groupCode, attendancePercent: Math.round((pct.reduce((s, p) => s + p, 0) / pct.length) * 10) / 10, students: members.length };
    });
    return [...live, { groupCode: "ИС-23", attendancePercent: 91.4, students: 24 }, { groupCode: "ПИ-22", attendancePercent: 88.2, students: 21 }, { groupCode: "ВТ-22", attendancePercent: 84.7, students: 19 }].sort(
      (a, b) => b.attendancePercent - a.attendancePercent,
    );
  }

  async getGroupRoster(groupCode: string): Promise<{ id: string; name: string }[]> {
    return GROUP_ATTENDANCE_RAW.filter((s) => s.groupCode === groupCode).map((s) => ({ id: s.id, name: s.studentName }));
  }

  async recordAttendance(entries: AttendanceRecord[]): Promise<void> {
    for (const e of entries) {
      const key = `${e.studentId}|${e.courseName}|${e.date}`;
      attendanceLog.set(key, e);
      if (kvShared()) await kv.hset(LOG_KEY, key, e, LOG_TTL);
    }
  }

  async getGrades(user: CampusUser): Promise<GradeRecord[]> {
    if (user.role !== "student") return [];
    const marks = await marksOf(user.id);
    return GRADES_RAW.map((g) => {
      const { rk1, rk2, exam } = marks(g.courseName);
      const admission = admissionRating(rk1, rk2);
      const total = admission !== null && rk2 !== null && exam !== null ? finalScore(admission, exam) : null;
      const l = letterFromScore(total ?? admission);
      return { courseName: g.courseName, credits: g.credits, rk1, rk2, admission, exam, total, letter: l?.letter ?? null, gpa: l?.gpa ?? null };
    });
  }

  async getGradebook(group: string, course: string): Promise<GradebookRow[]> {
    const rows = GROUP_ATTENDANCE_RAW.filter((s) => s.groupCode === group);
    return Promise.all(rows.map(async (s) => ({ studentId: s.id, name: s.studentName, ...(await marksOf(s.id))(course) }))).then((r) =>
      r.sort((a, b) => a.name.localeCompare(b.name, "ru")),
    );
  }

  async saveGrade(studentId: string, course: string, marks: Marks, author: CampusUser): Promise<void> {
    const key = `${studentId}|${course}`;
    const { rk1, rk2, exam } = (await marksOf(studentId))(course);
    await kv.hset(GRADES_KEY, key, marks, LOG_TTL);
    if (rk1 === marks.rk1 && rk2 === marks.rk2 && exam === marks.exam) return;
    const entry: GradeChange = { at: new Date().toISOString(), by: author.fullName, before: { rk1, rk2, exam }, after: marks };
    await kv.hset(HISTORY_KEY, key, [entry, ...(await this.getGradeHistory(studentId, course))].slice(0, 20), LOG_TTL);
  }

  async getGradeHistory(studentId: string, course: string): Promise<GradeChange[]> {
    return (await kv.hgetall<GradeChange[]>(HISTORY_KEY))[`${studentId}|${course}`] ?? [];
  }

  async listClassrooms(): Promise<string[]> {
    return ROOMS.filter((r) => /^\d/.test(r.code)).map((r) => r.code).sort();
  }

  async isRoomBusy(date: string, period: number, room: string, exceptGroup: string): Promise<boolean> {
    const changes = await allChanges();
    return SLOTS.some((s) => {
      if (s.group === exceptGroup || s.period !== period || s.weekday !== weekdayOf(date)) return false;
      if (s.week && s.week !== "all" && s.week !== weekParity(date)) return false;
      const c = changes.find((x) => x.date === date && x.group === s.group && x.period === period);
      return !c?.cancelled && (c?.room ?? s.room) === room;
    });
  }

  async saveScheduleChange(c: ScheduleChangeInput): Promise<void> {
    const change: Change = { date: c.date, group: c.group, period: c.period, cancelled: c.cancelled, note: c.note };
    if (c.room) Object.assign(change, { room: c.room, building: ROOMS.find((r) => r.code === c.room)?.building });
    await kv.hset(CHANGES_KEY, changeKey(c), change, LOG_TTL);
  }

  async removeScheduleChange(date: string, group: string, period: number): Promise<void> {
    // пометка, а не удаление: иначе вернулась бы встроенная демо-замена на эту же пару
    await kv.hset(CHANGES_KEY, changeKey({ date, group, period }), { date, group, period, note: null, removed: true }, LOG_TTL);
  }

  async getAssignments(user: CampusUser): Promise<Assignment[]> {
    if (user.role === "teacher") return assignments().filter((a) => a.courseName === "Физика");
    return assignments();
  }

  async findRooms(query: string): Promise<Room[]> {
    return matchRooms(query, ROOMS, (r) => ROOM_ALIASES[r.code] ?? []);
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
    // студенты групп, у которых преподаватель ведёт занятия; лимит — общий за семестр
    const groups = new Set(SLOTS.filter((s) => s.teacher === teacher.fullName).map((s) => s.group));
    return GROUP_ATTENDANCE_RAW.filter((r) => groups.has(r.groupCode))
      .map((r) => {
        const rows = studentRows(r.id);
        const sem = semesterSummary(rows);
        const held = rows.reduce((s, x) => s + x.held, 0);
        const top = [...rows].sort((a, b) => b.absences - a.absences)[0];
        return { r, sem, held, top };
      })
      .filter(({ sem }) => sem.status !== "ok")
      .map(({ r, sem, held, top }) => ({
        studentName: r.studentName,
        groupCode: r.groupCode,
        courseName: top?.courseName ?? null,
        absences: sem.absences,
        excused: sem.excused,
        maxAbsences: sem.limit,
        remainingBeforeLimit: sem.remaining,
        attendancePercent: held ? Math.round(((held - sem.absences) / held) * 1000) / 10 : 100,
        status: sem.status as StudentRisk["status"],
      }))
      .sort((a, b) => a.remainingBeforeLimit - b.remainingBeforeLimit);
  }

  async health() {
    return { ok: true, provider: this.name, details: "Демо-данные (вымышленные)" };
  }
}
