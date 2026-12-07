#!/usr/bin/env node
/** npm run db:migrate — применяет новые файлы из db/migrations. */
import { connect } from "./db-client.mjs";
import { migrate } from "./db-migrations.mjs";

const client = await connect();
try {
  const applied = await migrate({ exec: (sql) => client.query(sql), query: (sql, params) => client.query(sql, params) });
  for (const name of applied) console.log(`  ✓ ${name}`);
  console.log(applied.length ? "Миграции применены." : "База уже актуальна.");
} catch (e) {
  console.error(`Ошибка: ${e.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
