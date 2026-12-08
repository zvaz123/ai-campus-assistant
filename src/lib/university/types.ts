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

/** Пропуски по одной дисциплине (статистика; лимит действует на весь семестр — см. SemesterAttendance). */
export interface AttendanceSummary {
  courseName: string;
  totalLessons: number; // всего занятий в семестре
  held: number; // проведено на текущий момент
  absences: number; // всего пропусков
  excused: number; // из них по уважительной причине
  attendancePercent: number;
  /** устаревшие поля лимита по дисциплине (оставлены для совместимости REST-контракта) */
  maxAbsences: number;
  remainingBeforeLimit: number;
  status: "ok" | "warning" | "critical";
}

/**
 * Пропуски за семестр по всем дисциплинам. В СКУ лимит общий — SEMESTER_ABSENCE_LIMIT (40)
 * неуважительных пропусков за семестр (в уроках: пропуск пары = 2).
 */
export interface SemesterAttendance {
  absences: number;
  excused: number;
  unexcused: number;
  limit: number;
  remaining: number;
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

/** Студент, приближающийся к лимиту пропусков за семестр (для преподавателя). */
export interface StudentRisk {
  studentName: string;
  groupCode: string | null;
  /** дисциплина с наибольшим числом пропусков у студента (для справки) */
  courseName: string | null;
  absences: number;
  excused: number;
  maxAbsences: number;
  remainingBeforeLimit: number;
  attendancePercent: number;
  status: "warning" | "critical";
}

/** Посещаемость одного слота расписания преподавателя (день недели × пара) за семестр. */
export interface HeatCell {
  groupCode: string;
  courseName: string;
  weekday: number; // 1 = пн … 7 = вс
  period: number;
  /** доля посещённых уроков, % */
  rate: number;
  /** сколько занятий учтено */
  lessons: number;
}

/** Студент по дисциплине преподавателя — для прогноза «кто, вероятно, не сдаст». */
export interface StudentOutlookInput {
  studentName: string;
  groupCode: string;
  courseName: string;
  rk1: number | null;
  rk2: number | null;
  absences: number;
  held: number;
  /** неуважительные пропуски за семестр по всем предметам */
  semesterUnexcused: number;
  submitted: number;
  overdue: number;
}

/** Экзамен сессии. */
export interface Exam {
  courseName: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  room?: string | null;
  building?: string | null;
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

/** Строка ведомости преподавателя. */
export interface GradebookRow {
  studentId: string;
  name: string;
  rk1: number | null;
  rk2: number | null;
  exam: number | null;
}

export type Marks = Pick<GradebookRow, "rk1" | "rk2" | "exam">;

/** Одна запись истории оценки: что было и что стало. */
export interface GradeChange {
  at: string; // ISO
  /** кто изменил; null — правка не из журнала */
  by: string | null;
  before: Marks;
  after: Marks;
}

/** Замена или отмена пары на конкретную дату. */
export interface ScheduleChangeInput {
  date: string; // YYYY-MM-DD
  group: string;
  period: number;
  cancelled: boolean;
  /** новая аудитория или null — без замены */
  room: string | null;
  note: string | null;
}

export interface ProviderHealth {
  ok: boolean;
  provider: string;
  details?: string;
}

export interface UniversityProvider {
  readonly name: string;
  // --- Журнал преподавателя (необязательно: без этих методов источник доступен только для чтения) ---
  getGradebook?(group: string, course: string): Promise<GradebookRow[]>;
  saveGrade?(studentId: string, course: string, marks: Marks, author: CampusUser): Promise<void>;
  /** История изменений оценки, новые записи первыми. */
  getGradeHistory?(studentId: string, course: string): Promise<GradeChange[]>;
  listClassrooms?(): Promise<string[]>;
  isRoomBusy?(date: string, period: number, room: string, exceptGroup: string): Promise<boolean>;
  saveScheduleChange?(change: ScheduleChangeInput): Promise<void>;
  removeScheduleChange?(date: string, group: string, period: number): Promise<void>;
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
  /** Аналитика преподавателя: посещаемость по слотам расписания и данные студентов для прогноза (необязательно). */
  getTeacherAnalytics?(teacher: CampusUser): Promise<{ cells: HeatCell[]; students: StudentOutlookInput[] }>;
  /** Расписание экзаменов сессии (необязательно) — для планировщика подготовки и предупреждений. */
  getExams?(user: CampusUser): Promise<Exam[]>;
  /** Сколько учебных дней подряд без пропусков (необязательно) — для достижений. */
  getPresenceStreak?(user: CampusUser): Promise<number>;
  /** Рейтинг групп факультета по посещаемости (необязательно). */
  getGroupRanking?(user: CampusUser): Promise<{ groupCode: string; attendancePercent: number; students: number }[]>;
  /** Список студентов группы — для QR-отметки (необязательно). */
  getGroupRoster?(groupCode: string): Promise<{ id: string; name: string }[]>;
  /** Запись результата QR-отметки в журнал посещаемости (необязательно). */
  recordAttendance?(entries: AttendanceRecord[]): Promise<void>;
  health(): Promise<ProviderHealth>;
}
