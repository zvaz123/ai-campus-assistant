// Применение db/migrations по порядку, каждый файл — в своей транзакции.
import { readdirSync, readFileSync } from "node:fs";

const dir = new URL("../db/migrations/", import.meta.url);

/** exec — выполнить SQL из нескольких команд; query — один запрос с параметрами. */
export async function migrate({ exec, query }) {
  await exec("CREATE TABLE IF NOT EXISTS public.schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const done = new Set((await query("SELECT name FROM public.schema_migrations")).rows.map((r) => r.name));
  const applied = [];
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    await exec("BEGIN");
    try {
      await exec(readFileSync(new URL(name, dir), "utf8"));
      await query("INSERT INTO public.schema_migrations (name) VALUES ($1)", [name]);
      await exec("COMMIT");
    } catch (e) {
      await exec("ROLLBACK");
      throw new Error(`${name}: ${e.message}`);
    }
    applied.push(name);
  }
  return applied;
}
