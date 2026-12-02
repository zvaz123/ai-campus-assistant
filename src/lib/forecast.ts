/**
 * Прогноз итоговой оценки «если всё пойдёт так же». Прозрачная модель, а не «чёрный ящик»:
 *   РК2 ≈ РК1 + влияние посещаемости + влияние сданных заданий − просрочки;
 *   экзамен ≈ рейтинг допуска + влияние посещаемости − 4 (экзамен обычно чуть ниже РК);
 *   итог = 0,5 × допуск + 0,5 × экзамен (правило СКУ).
 * Каждый фактор показывается отдельно — видно, что именно тянет оценку вниз или вверх.
 * Используется и на сервере (бот, аналитика преподавателя), и в браузере (калькулятор GPA).
 */
import { ADMISSION_WEIGHT, EXAM_WEIGHT, letterFor, round1, type LetterGrade } from "./grading";

export interface ForecastInput {
  rk1: number | null | undefined;
  rk2?: number | null;
  /** пропуски по предмету и проведено уроков (для доли посещённых) */
  absences: number;
  held: number;
  /** задания по предмету */
  submitted: number;
  pending: number;
  overdue: number;
}

export type FactorKey = "attendance" | "assignments" | "overdue" | "exam_gap";

export interface Forecast {
  rk2: number;
  rk2Predicted: boolean;
  admission: number;
  exam: number;
  final: number;
  letter: LetterGrade;
  /** вклад факторов в итог, баллы (+ помогает, − мешает) */
  factors: { key: FactorKey; points: number }[];
  /** вероятный риск: не допустят или итог ниже 50 */
  atRisk: boolean;
}

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

export type CourseContext = Omit<ForecastInput, "rk1" | "rk2">;

/** Пропуски и задания по каждой дисциплине — вход для прогноза. */
export function courseContexts(
  attendance: { courseName: string; absences: number; held: number }[],
  assignments: { courseName: string; status?: string | null; dueAt?: string | null }[],
  now = Date.now(),
): Record<string, CourseContext> {
  const out: Record<string, CourseContext> = {};
  const get = (c: string) => (out[c] ??= { absences: 0, held: 0, submitted: 0, pending: 0, overdue: 0 });
  for (const a of attendance) {
    const x = get(a.courseName);
    x.absences += a.absences;
    x.held += a.held;
  }
  for (const a of assignments) {
    const x = get(a.courseName);
    if (a.status === "submitted" || a.status === "graded") x.submitted += 1;
    else if (a.dueAt && new Date(a.dueAt).getTime() < now) x.overdue += 1;
    else x.pending += 1;
  }
  return out;
}

export function forecastGrade(i: ForecastInput): Forecast | null {
  if (i.rk1 === null || i.rk1 === undefined) return null;
  const attendance = i.held > 0 ? clamp((i.held - i.absences) / i.held, 0, 1) : 1;
  // доля сданных — только среди заданий, срок которых уже прошёл (будущие не штрафуем)
  const due = i.submitted + i.overdue;
  const submission = due > 0 ? i.submitted / due : 0.7;

  // влияние на РК2 (баллы)
  const attRk = (attendance - 0.9) * 40; // 80% посещаемости → −4, 100% → +4
  const subRk = (submission - 0.7) * 10;
  const overRk = -3 * i.overdue;
  const delta = clamp(attRk + subRk + overRk, -12, 12);

  const rk2Predicted = i.rk2 === null || i.rk2 === undefined;
  const rk2 = rk2Predicted ? clamp(Math.round(i.rk1 + delta)) : (i.rk2 as number);
  const admission = round1((i.rk1 + rk2) / 2);

  const attExam = (attendance - 0.9) * 30;
  const exam = clamp(Math.round(admission + attExam - 4));
  const final = round1(ADMISSION_WEIGHT * admission + EXAM_WEIGHT * exam);

  // вклад в итог: доля РК2 в допуске (0,5) × вес допуска (0,5) + вклад в экзамен × 0,5
  const share = rk2Predicted ? 0.5 * ADMISSION_WEIGHT : 0;
  const factors: Forecast["factors"] = [
    { key: "attendance" as const, points: round1(attRk * share + attExam * EXAM_WEIGHT) },
    { key: "assignments" as const, points: round1(subRk * share) },
    { key: "overdue" as const, points: round1(overRk * share) },
    { key: "exam_gap" as const, points: round1(-4 * EXAM_WEIGHT) },
  ].filter((f) => Math.abs(f.points) >= 0.5);

  return { rk2, rk2Predicted, admission, exam, final, letter: letterFor(final), factors, atRisk: admission < 50 || final < 50 };
}
