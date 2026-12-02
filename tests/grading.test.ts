import { describe, expect, it } from "vitest";
import { admissionRating, examNeeded, finalScore, letterFor, SCALE } from "@/lib/grading";

const grade = (letter: string) => SCALE.find((s) => s.letter === letter)!;

describe("итоговая оценка 50/50", () => {
  it("итог = 0,5 × допуск + 0,5 × экзамен", () => {
    expect(finalScore(80, 60)).toBe(70);
    expect(finalScore(100, 50)).toBe(75);
    expect(finalScore(73, 88)).toBe(80.5);
  });

  it("допуск — среднее РК1 и РК2, без РК2 берётся РК1", () => {
    expect(admissionRating(70, 90)).toBe(80);
    expect(admissionRating(65, null)).toBe(65);
    expect(admissionRating(null, 90)).toBeNull();
  });

  it("буквенная шкала", () => {
    expect(letterFor(95).letter).toBe("A");
    expect(letterFor(94.9).letter).toBe("A-");
    expect(letterFor(50).letter).toBe("D");
    expect(letterFor(49).letter).toBe("FX");
    expect(letterFor(10).letter).toBe("F");
  });
});

describe("сколько нужно на экзамене", () => {
  it("на A при допуске 90 нужно 100", () => {
    expect(examNeeded(90, grade("A"))).toEqual({ kind: "need", exam: 100 });
  });

  it("на B при допуске 80 нужно 80", () => {
    expect(examNeeded(80, grade("B"))).toEqual({ kind: "need", exam: 80 });
  });

  it("на экзамене всегда нужно не меньше 50", () => {
    expect(examNeeded(100, grade("D"))).toEqual({ kind: "need", exam: 50 });
  });

  it("недостижимая оценка — лучшая возможная", () => {
    const r = examNeeded(60, grade("A"));
    expect(r.kind).toBe("impossible");
    if (r.kind === "impossible") {
      expect(r.bestScore).toBe(80);
      expect(r.best.letter).toBe("B");
    }
  });

  it("с допуском ниже 50 к экзамену не допускают", () => {
    expect(examNeeded(49, grade("D"))).toEqual({ kind: "not_admitted" });
  });
});
