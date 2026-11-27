/**
 * Провайдер REST API — для случая, когда прямого доступа к БД нет, а ИТ-отдел
 * университета публикует защищённый API-шлюз (например, поверх Platonus / 1С).
 * Контракт эндпоинтов описан в README (раздел «Вариант Б: REST API»).
 */
import "server-only";
import { config } from "@/lib/config";
import type {
  Assignment,
  Exam,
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

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const base = config.universityApiUrl;
  if (!base) throw new Error("UNIVERSITY_API_URL не задан");
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(config.universityApiToken ? { Authorization: `Bearer ${config.universityApiToken}` } : {}),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 401 || res.status === 404) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  if (!res.ok) throw new Error(`University API ${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

const qs = (p: Record<string, string>) => new URLSearchParams(p).toString();

export class RestProvider implements UniversityProvider {
  readonly name = "rest";

  async authenticate(email: string, password: string): Promise<CampusUser | null> {
    try {
      const data = await call<{ user: CampusUser }>("/auth/verify", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      return data.user ?? null;
    } catch (e) {
      if ((e as { status?: number }).status === 401) return null;
      throw e;
    }
  }

  async getSchedule(user: CampusUser, date: string): Promise<Lesson[]> {
    return (await call<{ lessons: Lesson[] }>(`/schedule?${qs({ user_id: user.id, date })}`)).lessons ?? [];
  }
  async getAttendance(user: CampusUser): Promise<AttendanceSummary[]> {
    return (await call<{ items: AttendanceSummary[] }>(`/attendance?${qs({ user_id: user.id })}`)).items ?? [];
  }
  async getGrades(user: CampusUser): Promise<GradeRecord[]> {
    return (await call<{ items: GradeRecord[] }>(`/grades?${qs({ user_id: user.id })}`)).items ?? [];
  }
  async getAssignments(user: CampusUser): Promise<Assignment[]> {
    return (await call<{ items: Assignment[] }>(`/assignments?${qs({ user_id: user.id })}`)).items ?? [];
  }
  async findRooms(query: string): Promise<Room[]> {
    return (await call<{ items: Room[] }>(`/rooms?${qs({ q: query })}`)).items ?? [];
  }
  async getFinance(user: CampusUser): Promise<FinanceStatus | null> {
    try {
      return (await call<{ finance: FinanceStatus | null }>(`/finance?${qs({ user_id: user.id })}`)).finance ?? null;
    } catch {
      return null;
    }
  }
  async getCourseNames(user: CampusUser): Promise<string[]> {
    return (await call<{ items: string[] }>(`/courses?${qs({ user_id: user.id })}`)).items ?? [];
  }
  async getStudentsAtRisk(teacher: CampusUser): Promise<StudentRisk[]> {
    if (teacher.role !== "teacher") return [];
    try {
      return (await call<{ items: StudentRisk[] }>(`/teacher/at-risk?${qs({ user_id: teacher.id })}`)).items ?? [];
    } catch {
      return []; // эндпоинт необязательный
    }
  }
  async getExams(user: CampusUser): Promise<Exam[]> {
    try {
      return (await call<{ items: Exam[] }>(`/exams?${qs({ user_id: user.id })}`)).items ?? [];
    } catch {
      return []; // эндпоинт необязательный
    }
  }
  async getGroupRoster(groupCode: string): Promise<{ id: string; name: string }[]> {
    try {
      return (await call<{ items: { id: string; name: string }[] }>(`/groups/roster?${qs({ group: groupCode })}`)).items ?? [];
    } catch {
      return []; // эндпоинт необязательный
    }
  }
  async recordAttendance(entries: AttendanceRecord[]): Promise<void> {
    await call("/attendance/record", { method: "POST", body: JSON.stringify({ items: entries }) });
  }
  async health() {
    try {
      await call("/health");
      return { ok: true, provider: this.name };
    } catch (e) {
      return { ok: false, provider: this.name, details: (e as Error).message };
    }
  }
}
