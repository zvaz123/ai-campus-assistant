import type { Lesson } from "@/lib/university/types";

export interface RosterEntry {
  id: string;
  name: string;
}

/** Состояние QR-отметки для экрана преподавателя (GET /api/checkin/session). */
export interface CheckinView {
  id: string;
  courseName: string;
  groupCode: string;
  lessonDate: string;
  period: number;
  start: string;
  end: string;
  room: string;
  building: string | null;
  startedAt: number;
  closesAt: number;
  closed: boolean;
  /** текущий код для QR (null — отметка закрыта) */
  token: string | null;
  /** когда код сменится (мс, по часам сервера) */
  refreshAt: number | null;
  serverNow: number;
  /** at — время отметки (null — не отметился); missed — пропущено уроков пары (0, 1 = полпары); manual — отметил преподаватель */
  roster: (RosterEntry & { at: number | null; missed: number; manual: boolean })[];
  present: number;
  /** уроков в паре (пропуск пары = столько пропусков) */
  hoursPerPair: number;
}

/** Ручная отметка преподавателем: присутствовал / полпары / отсутствовал. */
export type ManualMark = "present" | "half" | "absent";

export interface CheckinOverview {
  active: CheckinView | null;
  /** пары, на которые можно запустить отметку */
  lessons: Lesson[];
  lessonsDate: string | null;
}
