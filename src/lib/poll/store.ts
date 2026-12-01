import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { kv } from "@/lib/kv";

/**
 * Живой опрос на лекции (как Kahoot): преподаватель показывает вопросы, студенты отвечают с телефонов.
 * Хранится в общем хранилище (Redis на Vercel, память локально), живёт 6 часов.
 *   poll:{code}         — состояние (меняет только преподаватель)
 *   poll:{code}:p       — участники: pid → { name, device }
 *   poll:{code}:d       — устройство → pid (один участник с телефона)
 *   poll:{code}:a:{i}   — ответы на вопрос i: pid → вариант (HSETNX — повторно ответить нельзя)
 */
const TTL = 6 * 3600;

export interface PollQuestion {
  question: string;
  options: string[];
  /** правильный вариант (необязательно — бывают опросы мнений) */
  answer?: number | null;
}

export interface Poll {
  code: string;
  teacherId: string;
  title: string;
  questions: PollQuestion[];
  /** -1 — ожидание участников */
  current: number;
  revealed: boolean;
  finished: boolean;
  createdAt: number;
}

type Participant = { name: string; device: string };

const K = {
  poll: (c: string) => `poll:${c}`,
  people: (c: string) => `poll:${c}:p`,
  devices: (c: string) => `poll:${c}:d`,
  answers: (c: string, i: number) => `poll:${c}:a:${i}`,
};

export async function createPoll(teacherId: string, title: string, questions: PollQuestion[]): Promise<Poll> {
  let code = "";
  for (let i = 0; i < 10; i++) {
    code = String(randomInt(100000, 999999));
    if (!(await kv.get(K.poll(code)))) break;
  }
  const p: Poll = { code, teacherId, title, questions, current: -1, revealed: false, finished: false, createdAt: Date.now() };
  await kv.set(K.poll(code), p, TTL);
  return p;
}

export const getPoll = (code: string) => kv.get<Poll>(K.poll(code));

async function allAnswers(p: Poll): Promise<Record<string, number>[]> {
  return Promise.all(p.questions.map((_, i) => kv.hgetall<number>(K.answers(p.code, i))));
}

function revealedQ(p: Poll, i: number) {
  return i < p.current || (i === p.current && p.revealed) || p.finished;
}

/** Состояние для экрана преподавателя (с подсчётом ответов). */
export async function hostView(p: Poll) {
  const people = await kv.hgetall<Participant>(K.people(p.code));
  const q = p.current >= 0 ? p.questions[p.current] : null;
  const cur = q ? await kv.hgetall<number>(K.answers(p.code, p.current)) : {};
  const counts = q ? q.options.map((_, i) => Object.values(cur).filter((v) => v === i).length) : [];
  const graded = p.questions.some((x) => typeof x.answer === "number");
  const all = p.finished ? await allAnswers(p) : [];
  return {
    code: p.code,
    title: p.title,
    current: p.current,
    total: p.questions.length,
    revealed: p.revealed,
    finished: p.finished,
    participants: Object.values(people).map((x) => x.name),
    question: q ? { question: q.question, options: q.options, answer: q.answer ?? null } : null,
    counts,
    answered: Object.keys(cur).length,
    leaderboard:
      p.finished && graded
        ? Object.entries(people)
            .map(([pid, x]) => ({ name: x.name, score: p.questions.filter((qq, i) => typeof qq.answer === "number" && all[i]?.[pid] === qq.answer).length }))
            .sort((a, b) => b.score - a.score)
            .slice(0, 5)
        : [],
    summary: p.finished
      ? p.questions.map((x, i) => {
          const a = all[i] ?? {};
          return { question: x.question, answered: Object.keys(a).length, correct: typeof x.answer === "number" ? Object.values(a).filter((v) => v === x.answer).length : null };
        })
      : [],
  };
}

/** Состояние для телефона участника (правильный ответ — только после «Показать ответ»). */
export async function playerView(p: Poll, pid: string | null) {
  const q = p.current >= 0 ? p.questions[p.current] : null;
  const me = pid ? await kv.hget<Participant>(K.people(p.code), pid) : null;
  let mine: number | null = null;
  let score = 0;
  if (pid && me) {
    const answers = await Promise.all(p.questions.map((_, i) => (revealedQ(p, i) || i === p.current ? kv.hget<number>(K.answers(p.code, i), pid) : Promise.resolve(null))));
    mine = p.current >= 0 ? (answers[p.current] ?? null) : null;
    score = p.questions.filter((qq, i) => revealedQ(p, i) && typeof qq.answer === "number" && answers[i] === qq.answer).length;
  }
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
    myAnswer: mine,
    score,
    graded: p.questions.filter((x) => typeof x.answer === "number").length,
  };
}

export async function join(p: Poll, name: string, device: string): Promise<string> {
  let pid = await kv.hget<string>(K.devices(p.code), device);
  if (!pid) {
    const fresh = randomBytes(8).toString("base64url");
    // одновременный вход с одного устройства — побеждает первый
    pid = (await kv.hsetnx(K.devices(p.code), device, fresh, TTL)) ? fresh : await kv.hget<string>(K.devices(p.code), device);
  }
  await kv.hset(K.people(p.code), pid!, { name, device }, TTL);
  return pid!;
}

export async function answer(p: Poll, pid: string, option: number): Promise<"ok" | "closed" | "unknown" | "already"> {
  if (!(await kv.hget<Participant>(K.people(p.code), pid))) return "unknown";
  const q = p.questions[p.current];
  if (!q || p.revealed || p.finished || option < 0 || option >= q.options.length) return "closed";
  return (await kv.hsetnx(K.answers(p.code, p.current), pid, option, TTL)) ? "ok" : "already";
}

export async function control(p: Poll, op: "next" | "reveal" | "finish"): Promise<Poll> {
  const next: Poll = { ...p };
  if (op === "reveal") next.revealed = true;
  else if (op === "finish") {
    next.finished = true;
    next.revealed = true;
  } else if (op === "next") {
    if (p.current + 1 >= p.questions.length) {
      next.finished = true;
      next.revealed = true;
    } else {
      next.current = p.current + 1;
      next.revealed = false;
    }
  }
  await kv.set(K.poll(p.code), next, TTL);
  return next;
}
