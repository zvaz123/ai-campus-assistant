/**
 * npm run db:seed            — заполняет пустую базу демо-данными
 * npm run db:seed -- --reset — СТИРАЕТ все таблицы uni.* и заполняет заново
 */
// @ts-expect-error — служебный .mjs без типов
import { connect } from "./db-client.mjs";
import { seed } from "./db-seed-data";

const client = await connect();
try {
  await seed(client, process.argv.includes("--reset"));
  const counts = await client.query(
    `SELECT c.relname AS t, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM uni.%I', c.relname), false, true, '')))[1]::text::int AS n
       FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
      WHERE s.nspname = 'uni' AND c.relkind = 'r' ORDER BY 1`,
  );
  console.log(counts.rows.map((r: { t: string; n: number }) => `  ${r.t}: ${r.n}`).join("\n"));
  console.log("Демо-данные загружены.");
} catch (e) {
  console.error(`Ошибка: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
