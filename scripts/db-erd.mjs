#!/usr/bin/env node
/** node scripts/db-erd.mjs — перестраивает ER-диаграмму в docs/database.md по миграциям (без сервера БД). */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, writeFileSync } from "node:fs";
import { migrate } from "./db-migrations.mjs";

const db = new PGlite();
await migrate({ exec: (sql) => db.exec(sql), query: (sql, params) => db.query(sql, params) });

const columns = (
  await db.query(`
    SELECT c.relname AS "table", a.attname AS "column", replace(format_type(a.atttypid, NULL), ' ', '_') AS type,
           EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'p' AND a.attnum = ANY (k.conkey)) AS pk,
           EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'f' AND a.attnum = ANY (k.conkey)) AS fk
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'uni'
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
     WHERE c.relkind = 'r'
     ORDER BY c.oid, a.attnum`)
).rows;
const links = (
  await db.query(`
    SELECT p.relname AS parent, c.relname AS child,
           string_agg(a.attname, ', ' ORDER BY a.attnum) AS cols, bool_and(a.attnotnull) AS required
      FROM pg_constraint k
      JOIN pg_class c ON c.oid = k.conrelid
      JOIN pg_class p ON p.oid = k.confrelid
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ANY (k.conkey)
     WHERE k.contype = 'f'
     GROUP BY k.oid, p.relname, c.relname
     ORDER BY p.relname, c.relname`)
).rows;

const tables = new Map();
for (const c of columns) {
  const keys = [c.pk && "PK", c.fk && "FK"].filter(Boolean).join(", ");
  tables.set(c.table, [...(tables.get(c.table) ?? []), `    ${c.type} ${c.column}${keys ? ` ${keys}` : ""}`]);
}
const diagram = [
  "```mermaid",
  "erDiagram",
  ...links.map((l) => `  ${l.parent} ${l.required ? "||" : "|o"}--o{ ${l.child} : "${l.cols}"`),
  ...[...tables].map(([name, cols]) => `  ${name} {\n${cols.join("\n")}\n  }`),
  "```",
].join("\n");

const file = new URL("../docs/database.md", import.meta.url);
const doc = readFileSync(file, "utf8").replace(/(<!-- erd -->)[\s\S]*(<!-- \/erd -->)/, (_, a, b) => `${a}\n${diagram}\n${b}`);
writeFileSync(file, doc);
console.log(`Таблиц: ${tables.size}, внешних ключей: ${links.length}`);
await db.close();
