import "server-only";
import { randomBytes, randomInt } from "node:crypto";

/**
 * Живой опрос на лекции (как Kahoot): преподаватель показывает вопросы, студенты отвечают с телефонов.
 * Хранится в памяти сервера (сессия опроса живёт до 6 часов); для нескольких серверов — Redis.
 */
export interface PollQuestion {
  question: string;
  options: string[];
  /** правильный вариант (необязательно — бывают опросы мнений) */
  answer?: number | null;
}

interface Poll {
  code: string;
  teacherId: string;
  title: string;
  questions: PollQuestion[];
  /** -1 — ожидание участников */
  current: number;
  revealed: boolean;
  finished: boolean;
  createdAt: number;
  participants: Map<string, { name: string; device: string }>;
  answers: Map<number, Map<string, number>>;
}

const g = globalThis as unknown as { __polls?: Map<string, Poll> };
const polls = (g.__polls ??= new Map<string, Poll>());

function cleanup() {
  const cutoff = Date.now() - 6 * 3600_000;
  for (const [k, p] of polls) if (p.createdAt < cutoff) polls.delete(k);
}

export function createPoll(teacherId: string, title: string, questions: PollQuestion[]): Poll {
  cleanup();
  let code = "";
  do code = String(randomInt(100000, 999999));
  while (polls.has(code));
  const p: Poll = { code, teacherId, title, questions, current: -1, revealed: false, finished: false, createdAt: Date.now(), participants: new Map(), answers: new Map() };
  polls.set(code, p);
  return p;
}

export const getPoll = (code: string) => polls.get(code) ?? null;

function score(p: Poll, pid: string): number {
  let s = 0;
  p.questions.forEach((q, i) => {
    const revealed = i < p.current || (i === p.current && p.revealed) || p.finished;
    if (revealed && typeof q.answer === "number" && p.answers.get(i)?.get(pid) === q.answer) s += 1;
  });
  return s;
}

/** Состояние для экрана преподавателя (с подсчётом ответов). */
export function hostView(p: Poll) {
  const q = p.current >= 0 ? p.questions[p.current] : null;
  const ans = p.answers.get(p.current) ?? new Map<string, number>();
  const counts = q ? q.options.map((_, i) => [...ans.values()].filter((v) => v === i).length) : [];
  const graded = p.questions.some((x) => typeof x.answer === "number");
  return {
    code: p.code,
    title: p.title,
    current: p.current,
    total: p.questions.length,
    revealed: p.revealed,
    finished: p.finished,
    participants: [...p.participants.values()].map((x) => x.name),
    question: q ? { question: q.question, options: q.options, answer: q.answer ?? null } : null,
    counts,
    answered: ans.size,
    leaderboard:
      p.finished && graded
        ? [...p.participants.entries()]
            .map(([pid, x]) => ({ name: x.name, score: score(p, pid) }))
            .sort((a, b) => b.score - a.score)
            .slice(0, 5)
        : [],
    summary: p.finished
      ? p.questions.map((x, i) => {
          const a = p.answers.get(i) ?? new Map();
          const right = typeof x.answer === "number" ? [...a.values()].filter((v) => v === x.answer).length : null;
          return { question: x.question, answered: a.size, correct: right };
        })
      : [],
  };
}

/** Состояние для телефона участника (правильный ответ — только после «Показать ответ»). */
export function playerView(p: Poll, pid: string | null) {
  const q = p.current >= 0 ? p.questions[p.current] : null;
  const me = pid ? p.participants.get(pid) : undefined;
  const mine = pid ? p.answers.get(p.current)?.get(pid) : undefined;
  return {
    code: p.code,
    title: p.title,
    current: p.current,
    total: p.questions.length,
    revealed: p.revealed,
    finished: p.finished,
    joined: Boolean(me),
    name: me?.name ?? null,
    question: q ? { question: q.question, options: q.options, answer: p.revealed ? (q.answer ?? null) : null } : null,
    myAnswer: mine ?? null,
    score: pid ? score(p, pid) : 0,
    graded: p.questions.filter((x) => typeof x.answer === "number").length,
  };
}

export function join(p: Poll, name: string, device: string): string {
  for (const [pid, x] of p.participants) if (x.device === device) {
    x.name = name;
    return pid;
  }
  const pid = randomBytes(8).toString("base64url");
  p.participants.set(pid, { name, device });
  return pid;
}

export function answer(p: Poll, pid: string, option: number): "ok" | "closed" | "unknown" | "already" {
  if (!p.participants.has(pid)) return "unknown";
  const q = p.questions[p.current];
  if (!q || p.revealed || p.finished || option < 0 || option >= q.options.length) return "closed";
  const map = p.answers.get(p.current) ?? new Map<string, number>();
  if (map.has(pid)) return "already";
  map.set(pid, option);
  p.answers.set(p.current, map);
  return "ok";
}

export function control(p: Poll, op: "next" | "reveal" | "finish") {
  if (op === "reveal") p.revealed = true;
  else if (op === "finish") {
    p.finished = true;
    p.revealed = true;
  } else if (op === "next") {
    if (p.current + 1 >= p.questions.length) {
      p.finished = true;
      p.revealed = true;
    } else {
      p.current += 1;
      p.revealed = false;
    }
  }
}
