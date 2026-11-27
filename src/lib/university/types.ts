/**
 * Единый «контракт данных» ассистента. Любой источник (демо, PostgreSQL, REST API,
 * Moodle) приводит свои данные к этим типам — ИИ-слой не знает, откуда пришли данные.
 */

export type Role = "student" | "teacher";

export interface CampusUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  groupCode?: string | null;
  faculty?: string | null;
  program?: string | null;
  studyYear?: number | null;
}

export interface Lesson {
  date: string; // YYYY-MM-DD
  period: number; // номер пары
  start: string; // HH:MM
  end: string; // HH:MM
  courseName: string;
  lessonType?: string | null; // лекция / практика / лаб.
  teacher?: string | null;
  group?: string | null;
  room: string;
  building?: string | null;
  changed?: boolean; // была замена
  cancelled?: boolean;
  note?: string | null;
}

export interface AttendanceSummary {
  courseName: string;
  totalLessons: number; // всего занятий в семестре
  held: number; // проведено на текущий момент
  absences: number; // всего пропусков
  excused: number; // из них по уважительной причине
  attendancePercent: number;
  maxAbsences: number; // лимит неуважительных пропусков
  remainingBeforeLimit: number;
  status: "ok" | "warning" | "critical";
}

export interface GradeRecord {
  courseName: string;
  rk1?: number | null;
  rk2?: number | null;
  admission?: number | null; // рейтинг допуска
  exam?: number | null;
  total?: number | null;
  letter?: string | null;
  gpa?: number | null;
  /** кредиты дисциплины (для взвешенного GPA) */
  credits?: number | null;
}

export interface Material {
  title: string;
  url?: string | null;
}

export interface Assignment {
  id: string;
  courseName: string;
  title: string;
  description?: string | null;
  dueAt?: string | null; // ISO 8601
  source: "platonus" | "moodle" | "lms";
  url?: string | null;
  materials?: Material[];
  status?: "pending" | "submitted" | "graded" | null;
}

export interface Room {
  code: string;
  building: string;
  floor?: number | null;
  description?: string | null;
  mapUrl?: string | null;
}

export interface FinanceStatus {
  paymentType: "grant" | "paid";
  contractAmount: number;
  paidAmount: number;
  debt: number;
  nextDueDate?: string | null;
  currency: string;
}

/** Студент, приближающийся к лимиту пропусков (для преподавателя). */
export interface StudentRisk {
  studentName: string;
  groupCode: string | null;
  courseName: string;
  absences: number;
  excused: number;
  maxAbsences: number;
  remainingBeforeLimit: number;
  attendancePercent: number;
  status: "warning" | "critical";
}

/**
 * Итог одной пары для студента (из QR-отметки). Пропуски считаются в академических часах:
 * пара = 2 урока, поэтому пропуск всей пары = 2, половины пары = 1, присутствие = 0.
 */
export interface AttendanceRecord {
  studentId: string;
  courseName: string;
  date: string; // YYYY-MM-DD
  /** сколько уроков пары пропущено: 0 … hoursPerPair */
  missedHours: number;
}

export interface ProviderHealth {
  ok: boolean;
  provider: string;
  details?: string;
}

export interface UniversityProvider {
  readonly name: string;
  /** Проверка логина и пароля по базе университета. null — неверные данные. */
  authenticate(email: string, password: string): Promise<CampusUser | null>;
  getSchedule(user: CampusUser, date: string): Promise<Lesson[]>;
  getAttendance(user: CampusUser): Promise<AttendanceSummary[]>;
  getGrades(user: CampusUser): Promise<GradeRecord[]>;
  getAssignments(user: CampusUser): Promise<Assignment[]>;
  findRooms(query: string): Promise<Room[]>;
  getFinance(user: CampusUser): Promise<FinanceStatus | null>;
  /** Список дисциплин пользователя — нужен NLU для распознавания предмета в вопросе. */
  getCourseNames(user: CampusUser): Promise<string[]>;
  /** Для преподавателя: студенты его групп и дисциплин, близкие к лимиту пропусков (необязательно). */
  getStudentsAtRisk?(teacher: CampusUser): Promise<StudentRisk[]>;
  /** Список студентов группы — для QR-отметки (необязательно). */
  getGroupRoster?(groupCode: string): Promise<{ id: string; name: string }[]>;
  /** Запись результата QR-отметки в журнал посещаемости (необязательно). */
  recordAttendance?(entries: AttendanceRecord[]): Promise<void>;
  health(): Promise<ProviderHealth>;
}
