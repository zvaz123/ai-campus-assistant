// Подключение к PostgreSQL для служебных скриптов (db:migrate, db:seed).
import pg from "pg";
import { loadEnv } from "./load-env.mjs";

export async function connect() {
  loadEnv();
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL не задан (.env.local или переменная окружения).");
    process.exit(1);
  }
  const ssl = (process.env.DATABASE_SSL ?? "").toLowerCase() === "true" || /sslmode=(require|verify)/.test(url);
  const client = new pg.Client({ connectionString: url, ssl: ssl ? { rejectUnauthorized: false } : undefined, connectionTimeoutMillis: 15_000 });
  try {
    await client.connect();
  } catch (e) {
    console.error(`Не удалось подключиться: ${e.message || e.code}`);
    process.exit(1);
  }
  const { host, pathname } = new URL(url);
  console.log(`База: ${host}${pathname}`); // без логина и пароля
  return client;
}
