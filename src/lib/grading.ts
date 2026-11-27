/**
 * Бально-рейтинговая буквенная система (кредитная технология РК, Академическая политика СКУ):
 *   рейтинг допуска (РД) = (РК1 + РК2) / 2, допуск к экзамену — РД ≥ 50;
 *   итог = 0,6 × РД + 0,4 × экзамен; на экзамене нужно не меньше 50.
 * Используется и на сервере (ответы бота), и в браузере (калькулятор GPA).
 */

export const ADMISSION_WEIGHT = 0.6;
export const EXAM_WEIGHT = 0.4;
export const MIN_ADMISSION = 50;
export const MIN_EXAM = 50;

export interface LetterGrade {
  letter: string;
  min: number;
  gpa: number;
}

export const SCALE: LetterGrade[] = [
  { letter: "A", min: 95, gpa: 4.0 },
  { letter: "A-", min: 90, gpa: 3.67 },
  { letter: "B+", min: 85, gpa: 3.33 },
  { letter: "B", min: 80, gpa: 3.0 },
  { letter: "B-", min: 75, gpa: 2.67 },
  { letter: "C+", min: 70, gpa: 2.33 },
  { letter: "C", min: 65, gpa: 2.0 },
  { letter: "C-", min: 60, gpa: 1.67 },
  { letter: "D+", min: 55, gpa: 1.33 },
  { letter: "D", min: 50, gpa: 1.0 },
  { letter: "FX", min: 25, gpa: 0.5 },
  { letter: "F", min: 0, gpa: 0 },
];

/** Положительные оценки — цели в калькуляторе. */
export const TARGETS = SCALE.filter((s) => s.min >= 50);

export const round1 = (n: number) => Math.round(n * 10) / 10;

export function letterFor(score: number): LetterGrade {
  return SCALE.find((s) => score >= s.min) ?? SCALE[SCALE.length - 1];
}

/** РД по рубежным контролям; если РК2 ещё нет — берём РК1 (как прогноз). */
export function admissionRating(rk1: number | null | undefined, rk2: number | null | undefined): number | null {
  if (rk1 === null || rk1 === undefined) return null;
  return round1((rk1 + (rk2 ?? rk1)) / 2);
}

export function finalScore(admission: number, exam: number): number {
  return round1(ADMISSION_WEIGHT * admission + EXAM_WEIGHT * exam);
}

export type ExamNeed =
  | { kind: "not_admitted" } // РД < 50 — к экзамену не допустят
  | { kind: "need"; exam: number } // нужно набрать exam (уже с учётом минимума 50)
  | { kind: "impossible"; best: LetterGrade; bestScore: number }; // даже 100 на экзамене не хватит

/** Сколько нужно набрать на экзамене, чтобы получить оценку не ниже target. */
export function examNeeded(admission: number, target: LetterGrade): ExamNeed {
  if (admission < MIN_ADMISSION) return { kind: "not_admitted" };
  // небольшой допуск на округление итога до десятых
  const raw = Math.ceil((target.min - ADMISSION_WEIGHT * admission - 1e-9) / EXAM_WEIGHT);
  const exam = Math.max(MIN_EXAM, raw);
  if (exam > 100) {
    const bestScore = finalScore(admission, 100);
    return { kind: "impossible", best: letterFor(bestScore), bestScore };
  }
  return { kind: "need", exam };
}

/** GPA, взвешенный по кредитам (без кредитов — простое среднее). */
export function weightedGpa(items: { gpa: number; credits?: number | null }[]): number | null {
  if (!items.length) return null;
  const w = items.reduce((s, i) => s + (i.credits && i.credits > 0 ? i.credits : 1), 0);
  const sum = items.reduce((s, i) => s + i.gpa * (i.credits && i.credits > 0 ? i.credits : 1), 0);
  return Math.round((sum / w) * 100) / 100;
}
