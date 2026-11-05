#!/usr/bin/env node
// Генерация bcrypt-хеша пароля для таблицы campus.users (колонка password_hash).
//   npm run hash-password -- "МойПароль123"
//   или без аргумента — пароль будет запрошен (ввод не отображается в истории команд).
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline";

async function ask() {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  return new Promise((res) => rl.question("Пароль: ", (a) => (rl.close(), res(a))));
}

const password = process.argv[2] ?? (await ask());
if (!password || password.length < 6) {
  console.error("Пароль должен быть не короче 6 символов.");
  process.exit(1);
}
console.log(bcrypt.hashSync(password, 12));
