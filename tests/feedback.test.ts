import { describe, expect, it } from "vitest";
import { clearFeedback, listFeedback, normQuestion, recordFeedback, resolveFeedback, safeAnswer, summarize } from "@/lib/feedback-log";

const base = { engine: "rules" as const, model: null, locale: "ru" as const, role: "student" as const, sources: [] };

describe("журнал качества ответов", () => {
  it("личные данные не сохраняются: ответ про оценки — без текста", () => {
    expect(safeAnswer("grades", "Физика: РК1 74")).toBeNull();
    expect(safeAnswer("admin_info", "FX — пересдача")).toBe("FX — пересдача");
  });

  it("повторы вопроса объединяются без учёта регистра и знаков", () => {
    expect(normQuestion("Можно ли сдать экзамен ОНЛАЙН?!")).toBe(normQuestion("можно ли сдать экзамен онлайн"));
  });

  it("👍 без текста, 👎 и «не нашёл» — с вопросом; сводка и решённые", async () => {
    await recordFeedback({ ...base, id: "a1", kind: "miss", intent: "admin_info", question: "Есть ли бассейн?", answer: "нет ответа" });
    await recordFeedback({ ...base, id: "a2", kind: "miss", intent: "admin_info", question: "есть ли бассейн" });
    await recordFeedback({ ...base, id: "a3", kind: "down", intent: "grades", question: "Мои оценки", answer: "Физика 74" });
    await recordFeedback({ ...base, id: "a4", kind: "up", intent: "schedule", question: "Расписание", answer: "..." });
    // «не нашёл» не затирает уже поставленную оценку
    await recordFeedback({ ...base, id: "a3", kind: "miss", intent: "grades", question: "Мои оценки" });

    const items = await listFeedback();
    const byId = Object.fromEntries(items.map((x) => [x.id, x]));
    expect(byId.a4.question).toBeNull();
    expect(byId.a3.kind).toBe("down");
    expect(byId.a3.answer).toBeNull();

    const s = summarize(items);
    expect([s.up, s.down, s.miss, s.satisfaction]).toEqual([1, 1, 2, 50]);
    expect(s.groups[0]).toMatchObject({ count: 2, kinds: ["miss"], resolved: false });

    await resolveFeedback("a1", true);
    await resolveFeedback("a2", true);
    const after = summarize(await listFeedback());
    expect(after.groups.at(-1)).toMatchObject({ count: 2, resolved: true });

    await clearFeedback("a4");
    expect((await listFeedback()).some((x) => x.id === "a4")).toBe(false);
  });
});
