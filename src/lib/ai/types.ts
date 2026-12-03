import type { Locale } from "@/lib/i18n/locales";
import type {
  Assignment,
  AttendanceSummary,
  FinanceStatus,
  GradeRecord,
  Lesson,
  Room,
  SemesterAttendance,
  StudentRisk,
} from "@/lib/university/types";

export type Engine = "rules" | "llm";

export const INTENTS = [
  "greeting",
  "help",
  "attendance",
  "grades",
  "schedule",
  "current_class",
  "room_location",
  "homework",
  "finance",
  "admin_info",
  "study_plan",
  "general",
] as const;
export type Intent = (typeof INTENTS)[number];

export const DATA_INTENTS: Intent[] = [
  "attendance",
  "grades",
  "schedule",
  "current_class",
  "room_location",
  "homework",
  "finance",
  "study_plan",
];

export interface Entities {
  day?: string | null;
  course?: string | null;
  room?: string | null;
}

export interface NluResult {
  intent: Intent;
  entities: Entities;
  confidence: number;
  searchQuery: string;
  method: "rules" | "llm";
  matched?: string[];
}

export type Card =
  | { type: "attendance"; items: AttendanceSummary[]; focus?: string | null; semester?: SemesterAttendance }
  | { type: "grades"; items: GradeRecord[]; focus?: string | null }
  | { type: "schedule"; date: string; lessons: Lesson[]; highlightPeriod?: number | null; role: "student" | "teacher" }
  | {
      type: "current_class";
      status: "now" | "next" | "done" | "none";
      lesson?: Lesson | null;
      minutes?: number | null;
      /** ближайшее занятие не сегодня (показываем дату) */
      otherDay?: boolean;
    }
  | { type: "homework"; items: Assignment[]; focus?: string | null }
  | { type: "rooms"; items: Room[]; query: string }
  | { type: "finance"; data: FinanceStatus }
  | { type: "at_risk"; items: StudentRisk[] }
  | { type: "plan"; exams: { courseName: string; date: string; start: string }[]; preview: { date: string; start: string; end: string; kind: string; courseName: string; title: string }[]; sessions: number; hours: number };

export interface Source {
  n: number;
  title: string;
  heading: string;
  source: string;
  /** "data" — ответ из данных университета (расписание, журнал), иначе — документ базы знаний */
  kind?: "data" | "doc";
  /** номер раздела в документе: «Регламент, разд. 4» */
  section?: number | null;
}

export type TraceKey = "nlu" | "rules" | "data" | "rag" | "generation" | "template" | "verify";

export interface TraceStep {
  key: TraceKey;
  detail: string;
  ms: number;
  status: "ok" | "skipped" | "fallback" | "error";
}

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantResponse {
  id: string;
  engine: Engine;
  intent: Intent;
  reply: string;
  cards: Card[];
  sources: Source[];
  trace: TraceStep[];
  model?: string | null;
  notice?: "llm_unavailable" | "llm_not_configured" | null;
  totalMs: number;
  /** ответ остановлен пользователем (только на клиенте) */
  stopped?: boolean;
  /** в базе знаний не нашлось ответа — вопрос попадает в разбор «чего не хватает» */
  miss?: boolean;
}

/** События потоковой выдачи ответа (NDJSON). */
export type StreamEvent =
  | { type: "stage"; key: TraceKey }
  | { type: "delta"; text: string }
  | { type: "reset" }
  | { type: "done"; response: AssistantResponse }
  | { type: "error" };

export interface EngineContext {
  message: string;
  locale: Locale;
  history: ChatHistoryItem[];
  lastIntent?: Intent | null;
  /** Если задан — движок сообщает о ходе работы и отдаёт текст по частям. */
  onEvent?: (e: StreamEvent) => void;
}
