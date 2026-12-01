/** Цвета и фигуры вариантов ответа (как в игровых опросах): узнаются издалека на проекторе. */
export const OPTION_STYLE = [
  { bg: "bg-rose-500", bar: "bg-rose-500", ring: "ring-rose-300", shape: "▲" },
  { bg: "bg-sky-500", bar: "bg-sky-500", ring: "ring-sky-300", shape: "◆" },
  { bg: "bg-amber-500", bar: "bg-amber-500", ring: "ring-amber-300", shape: "●" },
  { bg: "bg-emerald-500", bar: "bg-emerald-500", ring: "ring-emerald-300", shape: "■" },
] as const;

export const LETTERS = ["A", "B", "C", "D"] as const;

/** Секунд на вопрос: стандарт и варианты выбора в редакторе. */
export const DEFAULT_TIME = 10;
export const TIME_CHOICES = [5, 10, 15, 20, 30, 45, 60, 90, 120] as const;
