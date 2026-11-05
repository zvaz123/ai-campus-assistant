#!/usr/bin/env node
// Первичная настройка: создаёт .env.local из .env.example, генерирует AUTH_SECRET
// и записывает ключ Gemini.
//   npm run setup                 — ключ будет запрошен
//   npm run setup -- <GEMINI_KEY> — ключ передан аргументом
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const target = ".env.local";
if (existsSync(target) && !process.argv.includes("--force")) {
  console.log(`${target} уже существует — ничего не меняю (перезаписать: npm run setup -- --force).`);
  process.exit(0);
}

async function ask(q) {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  return new Promise((res) => rl.question(q, (a) => (rl.close(), res(a.trim()))));
}

const argKey = process.argv.slice(2).find((a) => !a.startsWith("--"));
const key = argKey ?? (await ask("GEMINI_API_KEY (Enter — пропустить, режим ИИ будет выключен): "));

let env = readFileSync(".env.example", "utf8");
env = env.replace(/^AUTH_SECRET=.*$/m, `AUTH_SECRET=${randomBytes(48).toString("base64url")}`);
if (key) env = env.replace(/^GEMINI_API_KEY=.*$/m, `GEMINI_API_KEY=${key}`);
writeFileSync(target, env, { mode: 0o600 });
console.log(`✅ ${target} создан. DATA_PROVIDER=demo — запустите: npm run dev`);
