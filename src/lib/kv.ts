import "server-only";
import { createClient } from "redis";
/**
 * Общее хранилище для живого опроса, QR-отметки и демо-журнала посещаемости.
 *
 * На Vercel сайт работает сразу на нескольких серверах, и память одного сервера
 * не видна другим. Поэтому данные хранятся в Redis — подходит любой вариант подключения:
 *   1) Upstash REST: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN или KV_REST_API_URL + KV_REST_API_TOKEN;
 *   2) обычный Redis: REDIS_URL (redis:// или rediss://), например «Redis» из Vercel Marketplace.
 * Без Redis (локальная разработка, один сервер) — в памяти процесса.
 *
 * Операции с хешами (HSETNX) атомарны: одновременные ответы студентов не теряются.
 */

const REST_URL = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
const TCP_URL = process.env.REDIS_URL ?? process.env.KV_URL;

type Backend = "redis-rest" | "redis-tcp" | "memory";
const backend = (): Backend => (REST_URL && REST_TOKEN ? "redis-rest" : TCP_URL ? "redis-tcp" : "memory");

/** Для /api/health: redis-rest | redis-tcp | memory. */
export const kvBackend = (): Backend => backend();
const usesRedis = () => backend() !== "memory";
export const kvShared = usesRedis;

type Cmd = (string | number)[];

// ---------- Redis через REST (Upstash) ----------
async function rest<T>(cmds: Cmd[]): Promise<T[]> {
  const res = await fetch(`${REST_URL!.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${REST_TOKEN}`, "Content-Type": "application/json" },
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

// ---------- Redis напрямую (REDIS_URL), одно соединение на процесс ----------
type Tcp = ReturnType<typeof createClient>;
const g = globalThis as unknown as { __kv?: Map<string, Entry>; __redis?: Promise<Tcp> };

function tcp(): Promise<Tcp> {
  if (!g.__redis) {
    const client = createClient({
      url: TCP_URL,
      socket: { connectTimeout: 5000, reconnectStrategy: (n) => Math.min(n * 200, 2000) },
    });
    client.on("error", (e) => console.error("[redis]", (e as Error).message));
    g.__redis = client.connect().then(() => client as Tcp);
    g.__redis.catch(() => {
      g.__redis = undefined; // следующая попытка подключится заново
    });
  }
  return g.__redis;
}

/** Выполнить команды (в REST — одним запросом, в TCP — транзакцией MULTI). */
async function exec<T>(cmds: Cmd[]): Promise<T[]> {
  if (backend() === "redis-rest") return rest<T>(cmds);
  const c = await tcp();
  const m = c.multi();
  for (const cmd of cmds) m.addCommand(cmd.map(String));
  return (await m.exec()) as unknown as T[];
}

// ---------- память (локально) ----------
type Entry = { v: string | Map<string, string>; exp: number };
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

/** HGETALL: REST отдаёт плоский массив, TCP — объект. */
function toRecord<T>(raw: unknown): Record<string, T> {
  const out: Record<string, T> = {};
  if (Array.isArray(raw)) {
    for (let i = 0; i + 1 < raw.length; i += 2) out[String(raw[i])] = JSON.parse(String(raw[i + 1])) as T;
  } else if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, string>)) out[k] = JSON.parse(v) as T;
  }
  return out;
}

// ---------- публичный API (значения — JSON) ----------
export const kv = {
  async get<T>(key: string): Promise<T | null> {
    if (usesRedis()) {
      const [r] = await exec<string | null>([["GET", key]]);
      return r ? (JSON.parse(String(r)) as T) : null;
    }
    const e = live(key);
    return e && typeof e.v === "string" ? (JSON.parse(e.v) as T) : null;
  },

  async set(key: string, value: unknown, ttlSec: number): Promise<void> {
    const s = JSON.stringify(value);
    if (usesRedis()) {
      await exec([["SET", key, s, "EX", ttlSec]]);
      return;
    }
    mem.set(key, { v: s, exp: Date.now() + ttlSec * 1000 });
  },

  async del(...keys: string[]): Promise<void> {
    if (!keys.length) return;
    if (usesRedis()) {
      await exec([["DEL", ...keys]]);
      return;
    }
    keys.forEach((k) => mem.delete(k));
  },

  /** Записать поле хеша (перезаписывает). */
  async hset(key: string, field: string, value: unknown, ttlSec: number): Promise<void> {
    const s = JSON.stringify(value);
    if (usesRedis()) {
      await exec([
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
    if (usesRedis()) {
      const [ok] = await exec<number | boolean>([
        ["HSETNX", key, field, s],
        ["EXPIRE", key, ttlSec],
      ]);
      return ok === 1 || ok === true;
    }
    const h = hash(key, ttlSec);
    if (h.has(field)) return false;
    h.set(field, s);
    return true;
  },

  async hget<T>(key: string, field: string): Promise<T | null> {
    if (usesRedis()) {
      const [r] = await exec<string | null>([["HGET", key, field]]);
      return r ? (JSON.parse(String(r)) as T) : null;
    }
    const e = live(key);
    const v = e && e.v instanceof Map ? e.v.get(field) : undefined;
    return v ? (JSON.parse(v) as T) : null;
  },

  async hgetall<T>(key: string): Promise<Record<string, T>> {
    if (usesRedis()) {
      const [raw] = await exec<unknown>([["HGETALL", key]]);
      return toRecord<T>(raw);
    }
    const e = live(key);
    if (!e || !(e.v instanceof Map)) return {};
    return Object.fromEntries([...e.v].map(([k, v]) => [k, JSON.parse(v) as T]));
  },

  async hdel(key: string, field: string): Promise<void> {
    if (usesRedis()) {
      await exec([["HDEL", key, field]]);
      return;
    }
    const e = live(key);
    if (e && e.v instanceof Map) e.v.delete(field);
  },
};
