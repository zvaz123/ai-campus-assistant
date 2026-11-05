import "server-only";
import bcrypt from "bcryptjs";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Проверка пароля по хэшу из БД университета.
 * Поддерживаются: bcrypt ($2a$/$2b$/$2y$) — рекомендуется;
 * устаревшие форматы sha256 / sha1 / md5 (hex) — только для совместимости со старыми системами.
 * Если в вашей системе другой алгоритм (argon2, соль и т.п.) — допишите ветку здесь.
 */
export async function verifyPassword(plain: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored || !plain) return false;
  const hash = stored.trim();

  if (/^\$2[aby]\$\d{2}\$/.test(hash)) {
    return bcrypt.compare(plain, hash.replace(/^\$2y\$/, "$2b$"));
  }

  const legacy: Record<number, string> = { 64: "sha256", 40: "sha1", 32: "md5" };
  if (/^[a-f0-9]+$/i.test(hash) && legacy[hash.length]) {
    const digest = createHash(legacy[hash.length]).update(plain, "utf8").digest("hex");
    const a = Buffer.from(digest.toLowerCase());
    const b = Buffer.from(hash.toLowerCase());
    return a.length === b.length && timingSafeEqual(a, b);
  }

  return false;
}

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}
