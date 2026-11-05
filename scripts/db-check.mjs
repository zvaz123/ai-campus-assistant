#!/usr/bin/env node
/**
 * Проверка подключения к базе университета.
 *   npm run db:check                       — проверить структуру и данные
 *   npm run db:check -- name@ku.edu.kz     — дополнительно проверить, найден ли пользователь
 *
 * Читает .env.local / .env (DATA_PROVIDER, DATABASE_URL, DB_SCHEMA, UNIVERSITY_API_URL, MOODLE_URL …).
 */
import { loadEnv } from "./load-env.mjs";

loadEnv();
const ok = (s) => console.log(`  \x1b[32m✓\x1b[0m ${s}`);
const bad = (s) => console.log(`  \x1b[31m✗\x1b[0m ${s}`);
const info = (s) => console.log(`  • ${s}`);
let failures = 0;

const CONTRACT = {
  users: ["id", "email", "password_hash", "full_name", "role", "group_code", "faculty", "program", "study_year", "is_active"],
  schedule: ["group_code", "weekday", "period", "start_time", "end_time", "course_name", "lesson_type", "teacher_name", "teacher_email", "room", "building", "week_type", "valid_from", "valid_to"],
  schedule_changes: ["id", "change_date", "group_code", "period", "new_room", "new_building", "new_teacher_name", "new_course_name", "new_start_time", "new_end_time", "is_cancelled", "note"],
  attendance: ["user_id", "course_name", "status"],
  course_limits: ["group_code", "course_name", "total_lessons", "max_absences"],
  grades: ["user_id", "course_name", "rk1", "rk2", "exam", "total", "letter"],
  assignments: ["id", "group_code", "teacher_email", "course_name", "title", "description", "due_at", "source", "url", "materials"],
  rooms: ["code", "building", "floor", "description", "map_url", "aliases"],
  finance: ["user_id", "payment_type", "contract_amount", "paid_amount", "next_due_date", "currency"],
};

function hashKind(h) {
  if (!h) return "пусто";
  if (/^\$2[aby]\$\d\d\$/.test(h)) return "bcrypt ✓";
  if (/^[a-f0-9]{64}$/i.test(h)) return "sha256 (устаревший, но поддерживается)";
  if (/^[a-f0-9]{40}$/i.test(h)) return "sha1 (устаревший, но поддерживается)";
  if (/^[a-f0-9]{32}$/i.test(h)) return "md5 (устаревший, но поддерживается)";
  return "НЕИЗВЕСТНЫЙ формат — вход не сработает (см. README, раздел про пароли)";
}

async function checkPostgres(email) {
  const { default: pg } = await import("pg");
  const url = process.env.DATABASE_URL;
  const schema = process.env.DB_SCHEMA ?? "campus";
  if (!url) return bad("DATABASE_URL не задан"), failures++;
  if (!/^[a-z_][a-z0-9_]*$/i.test(schema)) return bad(`DB_SCHEMA "${schema}" недопустим`), failures++;
  const client = new pg.Client({
    connectionString: url,
    ssl: (process.env.DATABASE_SSL ?? "false") === "true" ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 8000,
  });
  try {
    await client.connect();
  } catch (e) {
    bad(`Нет подключения: ${e.message}`);
    info("Проверьте хост/порт, firewall, pg_hba.conf, логин/пароль и DATABASE_SSL.");
    failures++;
    return;
  }
  const v = await client.query("SELECT current_user, version()");
  ok(`Подключено как "${v.rows[0].current_user}" — ${v.rows[0].version.split(",")[0]}`);
  const ro = await client.query("SHOW default_transaction_read_only");
  if (ro.rows[0].default_transaction_read_only === "on") ok("Сессия только для чтения (read-only)");
  else info("Рекомендация: сделайте пользователя read-only (см. sql/03_views_example.sql)");

  const cols = await client.query(
    "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = $1",
    [schema],
  );
  const have = new Map();
  for (const r of cols.rows) {
    if (!have.has(r.table_name)) have.set(r.table_name, new Set());
    have.get(r.table_name).add(r.column_name);
  }
  console.log(`\n  Контракт данных в схеме "${schema}":`);
  for (const [table, required] of Object.entries(CONTRACT)) {
    const set = have.get(table);
    if (!set) {
      bad(`${table}: не найдена (таблица или VIEW)`);
      failures++;
      continue;
    }
    const missing = required.filter((c) => !set.has(c));
    if (missing.length) {
      bad(`${table}: нет колонок ${missing.join(", ")}`);
      failures++;
      continue;
    }
    try {
      const c = await client.query(`SELECT count(*)::int AS n FROM ${schema}.${table}`);
      ok(`${table.padEnd(17)} ${String(c.rows[0].n).padStart(7)} строк`);
    } catch (e) {
      bad(`${table}: ошибка чтения — ${e.message}`);
      failures++;
    }
  }

  if (email) {
    console.log(`\n  Пользователь ${email}:`);
    const u = await client.query(
      `SELECT id::text, full_name, role, group_code, password_hash, COALESCE(is_active, true) AS active
         FROM ${schema}.users WHERE lower(email) = lower($1) LIMIT 1`,
      [email],
    );
    const row = u.rows[0];
    if (!row) bad("не найден"), failures++;
    else {
      ok(`${row.full_name} · ${row.role}${row.group_code ? ` · ${row.group_code}` : ""} · id=${row.id}`);
      info(`Формат пароля: ${hashKind(row.password_hash)}`);
      if (!row.active) bad("Учётная запись неактивна (is_active = false)");
      if (row.role === "student" && !row.group_code) bad("У студента не указана группа — расписание будет пустым");
    }
  }
  await client.end();
}

async function checkRest() {
  const base = process.env.UNIVERSITY_API_URL?.replace(/\/$/, "");
  if (!base) return bad("UNIVERSITY_API_URL не задан"), failures++;
  try {
    const res = await fetch(`${base}/health`, {
      headers: { Authorization: `Bearer ${process.env.UNIVERSITY_API_TOKEN ?? ""}` },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) ok(`${base}/health → ${res.status}`);
    else bad(`${base}/health → HTTP ${res.status}`), failures++;
  } catch (e) {
    bad(`Шлюз недоступен: ${e.message}`);
    failures++;
  }
}

async function checkMoodle() {
  const base = process.env.MOODLE_URL?.replace(/\/$/, "");
  if (!base) return info("Moodle не настроен (необязательно)");
  if (!process.env.MOODLE_TOKEN) return bad("MOODLE_URL задан, но нет MOODLE_TOKEN"), failures++;
  try {
    const u = new URL(`${base}/webservice/rest/server.php`);
    u.searchParams.set("wstoken", process.env.MOODLE_TOKEN);
    u.searchParams.set("wsfunction", "core_webservice_get_site_info");
    u.searchParams.set("moodlewsrestformat", "json");
    const data = await (await fetch(u, { signal: AbortSignal.timeout(8000) })).json();
    if (data.exception) bad(`Moodle: ${data.message}`), failures++;
    else ok(`Moodle: ${data.sitename} (Moodle ${data.release}), сервис-пользователь ${data.username}`);
  } catch (e) {
    bad(`Moodle недоступен: ${e.message}`);
    failures++;
  }
}

async function checkGemini() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return info("GEMINI_API_KEY не задан — будет работать только экспертная система");
  const base = (process.env.GEMINI_API_BASE ?? "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/models?pageSize=5`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(8000) });
    if (res.ok) ok("Gemini API: ключ принят");
    else bad(`Gemini API: HTTP ${res.status}`), failures++;
  } catch (e) {
    bad(`Gemini API недоступен: ${e.message}`);
    failures++;
  }
}

const provider = (process.env.DATA_PROVIDER ?? "demo").toLowerCase();
console.log(`\nAI Campus Assistant — проверка подключения (DATA_PROVIDER=${provider})\n`);
if (provider === "postgres") await checkPostgres(process.argv[2]);
else if (provider === "rest") await checkRest();
else info("Демо-режим: база университета не используется. Укажите DATA_PROVIDER=postgres или rest.");
console.log("");
await checkMoodle();
await checkGemini();
console.log(failures ? `\n\x1b[31mНайдено проблем: ${failures}\x1b[0m\n` : "\n\x1b[32mВсё в порядке.\x1b[0m\n");
process.exit(failures ? 1 : 0);
