import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answer, control, createPoll, getPoll, hostView, join, leave, playerView, points, type PollQuestion } from "@/lib/poll/store";

const q10: PollQuestion = { question: "2 + 2?", options: ["3", "4"], answer: 1, time: 10 };

describe("очки за ответ", () => {
  it("мгновенный верный ответ — 1000", () => {
    expect(points(q10, { o: 1, ms: 0 })).toBe(1000);
  });
  it("чем дольше думал, тем меньше: на исходе времени — 500", () => {
    expect(points(q10, { o: 1, ms: 5000 })).toBe(750);
    expect(points(q10, { o: 1, ms: 10_000 })).toBe(500);
    expect(points(q10, { o: 1, ms: 99_000 })).toBe(500);
  });
  it("неверный ответ, нет ответа или опрос мнений — 0", () => {
    expect(points(q10, { o: 0, ms: 0 })).toBe(0);
    expect(points(q10, null)).toBe(0);
    expect(points({ ...q10, answer: null }, { o: 1, ms: 0 })).toBe(0);
  });
  it("заблокированный (ушёл со страницы) — 0", () => {
    expect(points(q10, { o: -1, ms: 0 })).toBe(0);
  });
});

describe("рейтинг живого опроса (хранилище в памяти)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T10:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("при равном числе верных ответов выше тот, кто ответил быстрее", async () => {
    let p = await createPoll("teacher-1", "Тест", [q10], false, "kk");
    expect(p.lang).toBe("kk");
    const fast = await join(p, "Айдана", "dev-a");
    const slow = await join(p, "Ерлан", "dev-b");
    const wrong = await join(p, "Сара", "dev-c");

    p = await control(p, "next");
    vi.setSystemTime(Date.now() + 2000);
    expect(await answer(p, fast, 1)).toBe("ok");
    vi.setSystemTime(Date.now() + 4000);
    expect(await answer(p, slow, 1)).toBe("ok");
    expect(await answer(p, wrong, 0)).toBe("ok");
    expect(await answer(p, fast, 0)).toBe("already");

    p = await control(p, "reveal");
    const host = await hostView(p);
    expect(host.lang).toBe("kk");
    expect(host.leaderboard.map((x) => x.name)).toEqual(["Айдана", "Ерлан", "Сара"]);
    expect(host.leaderboard.map((x) => x.score)).toEqual([900, 700, 0]);

    const me = await playerView(p, slow);
    expect(me.rank).toBe(2);
    expect(me.gain).toBe(700);
  });

  it("после окончания времени (с запасом) ответ не принимается", async () => {
    let p = await createPoll("teacher-1", "", [q10], false);
    const pid = await join(p, "Данияр", "dev-x");
    p = await control(p, "next");
    vi.setSystemTime(Date.now() + 12_000);
    expect(await answer(p, pid, 1)).toBe("closed");
  });

  it("строгий режим: ушёл со страницы — ответить уже нельзя", async () => {
    let p = await createPoll("teacher-1", "", [q10], true);
    const pid = await join(p, "Айгерим", "dev-y");
    p = await control(p, "next");
    await leave(p, pid, p.current);
    expect(await answer(p, pid, 1)).toBe("locked");
    expect((await getPoll(p.code))?.strict).toBe(true);
  });
});
