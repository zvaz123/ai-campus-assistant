// Подключение к PostgreSQL для служебных скриптов (db:migrate, db:seed).
import pg from "pg";
import { loadEnv } from "./load-env.mjs";

function fail(e) {
  console.error(`Не удалось подключиться: ${e.message || e.code || e.type}`);
  process.exit(1);
}

export async function connect() {
  loadEnv();
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL не задан (.env.local или переменная окружения).");
    process.exit(1);
  }
  const ssl = (process.env.DATABASE_SSL ?? "").toLowerCase() === "true" || /sslmode=(require|verify)/.test(url);
  let client = new pg.Client({ connectionString: url, ssl: ssl ? { rejectUnauthorized: false } : undefined, connectionTimeoutMillis: 15_000 });
  try {
    await client.connect();
  } catch (e) {
    // некоторые сети обрывают протокол PostgreSQL на порту 5432 — Neon доступен и по WebSocket на 443
    if (!new URL(url).hostname.endsWith(".neon.tech")) fail(e);
    console.log("Порт 5432 недоступен, подключаюсь через HTTPS (443)…");
    const { Client } = await import("@neondatabase/serverless");
    client = new Client(url);
    await client.connect().catch(fail);
  }
  const { host, pathname } = new URL(url);
  console.log(`База: ${host}${pathname}`); // без логина и пароля
  return client;
}
