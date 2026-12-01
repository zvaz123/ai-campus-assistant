import "server-only";
/**
 * Общее хранилище для живого опроса, QR-отметки и демо-журнала посещаемости.
 *
 * На Vercel сайт работает сразу на нескольких серверах, и память одного сервера
 * не видна другим. Поэтому, если подключён Redis (Upstash: UPSTASH_REDIS_REST_URL /
 * UPSTASH_REDIS_REST_TOKEN или KV_REST_API_URL / KV_REST_API_TOKEN), данные хранятся там.
 * Без Redis (локальная разработка, один сервер) — в памяти процесса.
 *
 * Операции с хешами (HSETNX) атомарны: одновременные ответы студентов не теряются.
 */

const URL_ = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;

export const kvBackend = (): "redis" | "memory" => (URL_ && TOKEN ? "redis" : "memory");

type Cmd = (string | number)[];

async function redis<T>(cmds: Cmd[]): Promise<T[]> {
  const res = await fetch(`${URL_!.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds.map((c) => c.map(String))),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
  const out = (await res.json()) as { result?: T; error?: string }[];
  return out.map((r) => {
    if (r.error) throw new Error(`Redis: ${r.error}`);
    return r.result as T;
  });
}

// ---------- память (локально) ----------
type Entry = { v: string | Map<string, string>; exp: number };
const g = globalThis as unknown as { __kv?: Map<string, Entry> };
const mem = (g.__kv ??= new Map<string, Entry>());

function live(key: string): Entry | undefined {
  const e = mem.get(key);
  if (e && e.exp && e.exp < Date.now()) {
    mem.delete(key);
    return undefined;
  }
  return e;
}
function hash(key: string, ttl: number): Map<string, string> {
  const e = live(key);
  if (e && e.v instanceof Map) return e.v;
  const m = new Map<string, string>();
  mem.set(key, { v: m, exp: ttl ? Date.now() + ttl * 1000 : 0 });
  return m;
}

// ---------- публичный API (значения — JSON) ----------
export const kv = {
  async get<T>(key: string): Promise<T | null> {
    if (kvBackend() === "redis") {
      const [r] = await redis<string | null>([["GET", key]]);
      return r ? (JSON.parse(r) as T) : null;
    }
    const e = live(key);
    return e && typeof e.v === "string" ? (JSON.parse(e.v) as T) : null;
  },

  async set(key: string, value: unknown, ttlSec: number): Promise<void> {
    const s = JSON.stringify(value);
    if (kvBackend() === "redis") {
      await redis([["SET", key, s, "EX", ttlSec]]);
      return;
    }
    mem.set(key, { v: s, exp: Date.now() + ttlSec * 1000 });
  },

  async del(...keys: string[]): Promise<void> {
    if (!keys.length) return;
    if (kvBackend() === "redis") {
      await redis([["DEL", ...keys]]);
      return;
    }
    keys.forEach((k) => mem.delete(k));
  },

  /** Записать поле хеша (перезаписывает). */
  async hset(key: string, field: string, value: unknown, ttlSec: number): Promise<void> {
    const s = JSON.stringify(value);
    if (kvBackend() === "redis") {
      await redis([
        ["HSET", key, field, s],
        ["EXPIRE", key, ttlSec],
      ]);
      return;
    }
    hash(key, ttlSec).set(field, s);
  },

  /** Записать поле, только если его ещё нет. true — записано. Атомарно. */
  async hsetnx(key: string, field: string, value: unknown, ttlSec: number): Promise<boolean> {
    const s = JSON.stringify(value);
    if (kvBackend() === "redis") {
      const [ok] = await redis<number>([
        ["HSETNX", key, field, s],
        ["EXPIRE", key, ttlSec],
      ]);
      return ok === 1;
    }
    const h = hash(key, ttlSec);
    if (h.has(field)) return false;
    h.set(field, s);
    return true;
  },

  async hget<T>(key: string, field: string): Promise<T | null> {
    if (kvBackend() === "redis") {
      const [r] = await redis<string | null>([["HGET", key, field]]);
      return r ? (JSON.parse(r) as T) : null;
    }
    const e = live(key);
    const v = e && e.v instanceof Map ? e.v.get(field) : undefined;
    return v ? (JSON.parse(v) as T) : null;
  },

  async hgetall<T>(key: string): Promise<Record<string, T>> {
    if (kvBackend() === "redis") {
      const [arr] = await redis<string[]>([["HGETALL", key]]);
      const out: Record<string, T> = {};
      for (let i = 0; i + 1 < (arr ?? []).length; i += 2) out[arr[i]] = JSON.parse(arr[i + 1]) as T;
      return out;
    }
    const e = live(key);
    if (!e || !(e.v instanceof Map)) return {};
    return Object.fromEntries([...e.v].map(([k, v]) => [k, JSON.parse(v) as T]));
  },

  async hdel(key: string, field: string): Promise<void> {
    if (kvBackend() === "redis") {
      await redis([["HDEL", key, field]]);
      return;
    }
    const e = live(key);
    if (e && e.v instanceof Map) e.v.delete(field);
  },
};
