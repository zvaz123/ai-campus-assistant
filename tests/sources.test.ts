import { describe, expect, it } from "vitest";
import { dataSource } from "@/lib/ai/data-source";
import type { DataResult } from "@/lib/ai/data-tools";
import { isConfidentHit, searchKnowledge } from "@/lib/ai/rag";
import { toSources } from "@/lib/ai/rule-engine";

const lesson = (room: string, courseName: string, cancelled = false) =>
  ({ courseName, room, start: "08:30", end: "10:20", cancelled }) as never;

describe("источник для ответов из данных", () => {
  it("расписание: аудитории без отменённых пар", () => {
    const data: DataResult = {
      facts: {},
      detail: "",
      cards: [{ type: "schedule", date: "2026-12-04", role: "student", lessons: [lesson("234", "Физика"), lesson("301", "Матанализ"), lesson("215", "Английский", true)] }],
    };
    expect(dataSource("schedule", data, "ru", 1)).toEqual({ n: 1, title: "Из расписания", heading: "ауд. 234, ауд. 301", source: "data", kind: "data" });
    expect(dataSource("schedule", data, "en", 2)?.heading).toBe("room 234, room 301");
  });

  it("оценки: предмет в фокусе", () => {
    const data: DataResult = { facts: {}, detail: "", cards: [{ type: "grades", items: [], focus: "Физика" }] };
    expect(dataSource("grades", data, "kk", 1)?.heading).toBe("Физика");
  });

  it("без карточек или для «только студентам» — без источника", () => {
    expect(dataSource("schedule", { facts: null, detail: "", cards: [] }, "ru", 1)).toBeNull();
    expect(dataSource("grades", { facts: null, detail: "", cards: [{ type: "grades", items: [] }], studentOnly: true }, "ru", 1)).toBeNull();
  });
});

describe("источник из базы знаний", () => {
  it("вопрос про FX — русский регламент с номером раздела", () => {
    const hits = searchKnowledge("Что будет, если получу FX?", { locale: "ru", k: 3 });
    const top = hits.find((h) => h.chunk.lang === "ru" && isConfidentHit(h));
    expect(top).toBeDefined();
    const [src] = toSources([top!]);
    expect(src.title).toBe("Оценивание, экзамены и GPA");
    expect(src.heading).toBe("Оценки FX и F, пересдача");
    expect(src.section).toBe(4);
    expect(src.kind).toBe("doc");
  });

  it("заголовок документа берётся из шапки файла, а не из имени (в т.ч. при CRLF)", () => {
    const hits = searchKnowledge("FX grade retake", { locale: "en", k: 5 });
    const en = hits.find((h) => h.chunk.lang === "en");
    expect(en?.chunk.docTitle).toBe("Frequently asked questions");
  });
});
