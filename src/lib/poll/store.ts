import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { DEFAULT_TIME } from "@/components/poll/options";
import type { Locale } from "@/lib/i18n/locales";
import { archivePoll } from "@/lib/db/app-data";
import { kv } from "@/lib/kv";

/**
 * Живой опрос на лекции (как Kahoot): преподаватель показывает вопросы, студенты отвечают с телефонов.
 * Хранится в общем хранилище (Redis на Vercel, память локально), живёт 6 часов.
 *   poll:{code}         — состояние (меняет только преподаватель)
 *   poll:{code}:p       — участники: pid → { name, device }
 *   poll:{code}:d       — устройство → pid (один участник с телефона)
 *   poll:{code}:a:{i}   — ответы на вопрос i: pid → { o: вариант, ms: за сколько ответил } (HSETNX — повторно нельзя)
 *   poll:{code}:l       — уходы со страницы во время вопроса: "{pid}:{i}" → 1
 *
 * Очки: за верный ответ 500…1000 — чем быстрее, тем больше (как в игровых викторинах),
 * поэтому места почти не делятся; при равенстве очков выше тот, кто суммарно отвечал быстрее.
 */
const TTL = 6 * 3600;
/** запас на задержку сети: ответ, отправленный в последнюю секунду, всё равно засчитывается */
const GRACE_MS = 1500;
export { DEFAULT_TIME, TIME_CHOICES } from "@/components/poll/options";

export interface PollQuestion {
  question: string;
  options: string[];
  /** правильный вариант (необязательно — бывают опросы мнений) */
  answer?: number | null;
  /** секунд на ответ */
  time: number;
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
  /** когда открыт текущий вопрос (время сервера) */
  startedAt?: number | null;
  /** строгий режим: ушёл со страницы во время вопроса — ответ на него не засчитывается */
  strict?: boolean;
  /** язык вопросов — на нём же интерфейс у участников */
  lang?: Locale;
}

type Participant = { name: string; device: string };
/** o = -1 — ответить нельзя (ушёл со страницы) */
type Ans = { o: number; ms: number };

const K = {
  poll: (c: string) => `poll:${c}`,
  people: (c: string) => `poll:${c}:p`,
  devices: (c: string) => `poll:${c}:d`,
  answers: (c: string, i: number) => `poll:${c}:a:${i}`,
  leaves: (c: string) => `poll:${c}:l`,
};

/** старые опросы хранили просто номер варианта */
const norm = (v: Ans | number | null | undefined): Ans | null => (v == null ? null : typeof v === "number" ? { o: v, ms: 0 } : v);

const timeOf = (q: PollQuestion | undefined) => (q?.time && q.time > 0 ? q.time : DEFAULT_TIME);

export function points(q: PollQuestion, a: Ans | null): number {
  if (!a || typeof q.answer !== "number" || a.o !== q.answer) return 0;
  const frac = Math.min(1, Math.max(0, a.ms / (timeOf(q) * 1000)));
  return Math.round(1000 * (1 - frac / 2));
}

/** Сколько миллисекунд осталось на текущий вопрос (0 — время вышло). */
function remainingMs(p: Poll, now = Date.now()): number {
  if (p.current < 0 || p.revealed || p.finished || !p.startedAt) return 0;
  return Math.max(0, p.startedAt + timeOf(p.questions[p.current]) * 1000 - now);
}

export async function createPoll(teacherId: string, title: string, questions: PollQuestion[], strict: boolean, lang?: Locale): Promise<Poll> {
  let code = "";
  for (let i = 0; i < 10; i++) {
    code = String(randomInt(100000, 999999));
    if (!(await kv.get(K.poll(code)))) break;
  }
  const p: Poll = { code, teacherId, title, questions, current: -1, revealed: false, finished: false, createdAt: Date.now(), startedAt: null, strict, lang };
  await kv.set(K.poll(code), p, TTL);
  return p;
}

export const getPoll = (code: string) => kv.get<Poll>(K.poll(code));

async function allAnswers(p: Poll, upTo: number): Promise<Record<string, Ans>[]> {
  return Promise.all(
    p.questions.map(async (_, i) => {
      if (i > upTo) return {};
      const raw = await kv.hgetall<Ans | number>(K.answers(p.code, i));
      return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, norm(v)!]));
    }),
  );
}

function revealedQ(p: Poll, i: number) {
  return i < p.current || (i === p.current && p.revealed) || p.finished;
}

interface Standing {
  pid: string;
  name: string;
  score: number;
  /** очки за последний показанный вопрос */
  gain: number;
  correct: number;
  /** суммарное время верных ответов — для равенства очков */
  ms: number;
  leaves: number;
}

/** Рейтинг по всем вопросам, ответ на которые уже показан. */
async function standings(p: Poll, people: Record<string, Participant>): Promise<Standing[]> {
  const all = await allAnswers(p, p.current);
  const leaves = await kv.hgetall<number>(K.leaves(p.code));
  const leaveCount: Record<string, number> = {};
  for (const k of Object.keys(leaves)) {
    const pid = k.slice(0, k.lastIndexOf(":"));
    leaveCount[pid] = (leaveCount[pid] ?? 0) + 1;
  }
  const last = p.finished ? p.questions.length - 1 : p.revealed ? p.current : p.current - 1;
  return Object.entries(people)
    .map(([pid, x]) => {
      let score = 0;
      let gain = 0;
      let correct = 0;
      let ms = 0;
      p.questions.forEach((q, i) => {
        if (!revealedQ(p, i)) return;
        const a = all[i]?.[pid] ?? null;
        const pts = points(q, a);
        score += pts;
        if (pts) {
          correct++;
          ms += a!.ms;
        }
        if (i === last) gain = pts;
      });
      return { pid, name: x.name, score, gain, correct, ms, leaves: leaveCount[pid] ?? 0 };
    })
    .sort((a, b) => b.score - a.score || a.ms - b.ms || a.name.localeCompare(b.name));
}

/** Состояние для экрана преподавателя (с подсчётом ответов и рейтингом). */
export async function hostView(p: Poll) {
  const people = await kv.hgetall<Participant>(K.people(p.code));
  const q = p.current >= 0 ? p.questions[p.current] : null;
  const curRaw = q ? await kv.hgetall<Ans | number>(K.answers(p.code, p.current)) : {};
  const cur = Object.values(curRaw).map(norm).filter((a): a is Ans => Boolean(a) && a!.o >= 0);
  const counts = q ? q.options.map((_, i) => cur.filter((a) => a.o === i).length) : [];
  const graded = p.questions.some((x) => typeof x.answer === "number");
  const showBoard = graded && (p.revealed || p.finished);
  const board = showBoard ? await standings(p, people) : [];
  const all = p.finished ? await allAnswers(p, p.questions.length) : [];
  return {
    code: p.code,
    title: p.title,
    current: p.current,
    total: p.questions.length,
    revealed: p.revealed,
    finished: p.finished,
    strict: Boolean(p.strict),
    lang: p.lang ?? null,
    graded,
    participants: Object.values(people).map((x) => x.name),
    question: q ? { question: q.question, options: q.options, answer: q.answer ?? null, time: timeOf(q) } : null,
    remainingMs: remainingMs(p),
    counts,
    answered: cur.length,
    leaderboard: board.slice(0, p.finished ? 10 : 5).map(({ name, score, gain, correct, leaves }) => ({ name, score, gain, correct, leaves })),
    /** кто уходил со страницы во время вопросов */
    leavers: board.length
      ? board.filter((s) => s.leaves).map((s) => ({ name: s.name, n: s.leaves }))
      : await leaversOnly(p, people),
    summary: p.finished
      ? p.questions.map((x, i) => {
          const a = Object.values(all[i] ?? {}).filter((v) => v.o >= 0);
          return { question: x.question, answered: a.length, correct: typeof x.answer === "number" ? a.filter((v) => v.o === x.answer).length : null };
        })
      : [],
  };
}

async function leaversOnly(p: Poll, people: Record<string, Participant>) {
  const leaves = await kv.hgetall<number>(K.leaves(p.code));
  const n: Record<string, number> = {};
  for (const k of Object.keys(leaves)) {
    const pid = k.slice(0, k.lastIndexOf(":"));
    n[pid] = (n[pid] ?? 0) + 1;
  }
  return Object.entries(n)
    .filter(([pid]) => people[pid])
    .map(([pid, c]) => ({ name: people[pid].name, n: c }));
}

/** Состояние для телефона участника (правильный ответ — только после показа). */
export async function playerView(p: Poll, pid: string | null) {
  const q = p.current >= 0 ? p.questions[p.current] : null;
  const me = pid ? await kv.hget<Participant>(K.people(p.code), pid) : null;
  let mine: number | null = null;
  let locked = false;
  let score = 0;
  let gain = 0;
  let rank: number | null = null;
  let players = 0;
  if (pid && me) {
    const cur = p.current >= 0 ? norm(await kv.hget<Ans | number>(K.answers(p.code, p.current), pid)) : null;
    mine = cur && cur.o >= 0 ? cur.o : null;
    locked = Boolean(cur && cur.o < 0);
    // рейтинг считаем только после показа ответа — телефоны опрашивают сервер каждую секунду
    if (p.questions.some((x) => typeof x.answer === "number") && (p.revealed || p.finished)) {
      const people = await kv.hgetall<Participant>(K.people(p.code));
      const board = await standings(p, people);
      const i = board.findIndex((s) => s.pid === pid);
      if (i >= 0) {
        rank = i + 1;
        score = board[i].score;
        gain = board[i].gain;
      }
      players = board.length;
    }
  }
  return {
    code: p.code,
    title: p.title,
    current: p.current,
    total: p.questions.length,
    revealed: p.revealed,
    finished: p.finished,
    strict: Boolean(p.strict),
    lang: p.lang ?? null,
    joined: Boolean(me),
    name: me?.name ?? null,
    question: q ? { question: q.question, options: q.options, answer: p.revealed ? (q.answer ?? null) : null, time: timeOf(q) } : null,
    remainingMs: remainingMs(p),
    myAnswer: mine,
    locked,
    score,
    gain,
    rank,
    players,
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

export async function answer(p: Poll, pid: string, option: number): Promise<"ok" | "closed" | "unknown" | "already" | "locked"> {
  if (!(await kv.hget<Participant>(K.people(p.code), pid))) return "unknown";
  const q = p.questions[p.current];
  if (!q || p.revealed || p.finished || option < 0 || option >= q.options.length || !p.startedAt) return "closed";
  const ms = Date.now() - p.startedAt;
  if (ms > timeOf(q) * 1000 + GRACE_MS) return "closed";
  const ok = await kv.hsetnx(K.answers(p.code, p.current), pid, { o: option, ms: Math.min(ms, timeOf(q) * 1000) } satisfies Ans, TTL);
  if (ok) return "ok";
  const cur = norm(await kv.hget<Ans | number>(K.answers(p.code, p.current), pid));
  return cur && cur.o < 0 ? "locked" : "already";
}

/** Участник ушёл со страницы (свернул, переключил вкладку) во время открытого вопроса. */
export async function leave(p: Poll, pid: string, question: number): Promise<void> {
  if (!(await kv.hget<Participant>(K.people(p.code), pid))) return;
  // учитываем только уход во время текущего открытого вопроса
  if (question !== p.current || remainingMs(p) <= 0) return;
  await kv.hsetnx(K.leaves(p.code), `${pid}:${question}`, 1, TTL);
  // строгий режим: если ещё не ответил — на этот вопрос ответить уже нельзя
  if (p.strict) await kv.hsetnx(K.answers(p.code, question), pid, { o: -1, ms: 0 } satisfies Ans, TTL);
}

/** Итоги завершённого опроса переносим из временного хранилища в PostgreSQL. */
async function saveResults(p: Poll) {
  const people = await kv.hgetall<Participant>(K.people(p.code));
  const all = await allAnswers(p, p.current);
  const answers = all.flatMap((byPid, question) =>
    Object.entries(byPid)
      .filter(([pid, a]) => people[pid] && a.o >= 0)
      .map(([pid, a]) => ({ pid, question, option: a.o, ms: a.ms, points: points(p.questions[question], a) })),
  );
  await archivePoll(p, Object.entries(people).map(([pid, x]) => ({ pid, name: x.name })), answers);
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
      next.startedAt = Date.now();
    }
  }
  await kv.set(K.poll(p.code), next, TTL);
  if (next.finished && !p.finished) await saveResults(next).catch((e) => console.error("[poll] archive:", (e as Error).message));
  return next;
}
