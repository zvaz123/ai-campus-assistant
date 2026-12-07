/** Поиск аудиторий и служб по коду и псевдонимам — общий для демо-данных и PostgreSQL. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Псевдоним с цифрой ищем целым словом: «корпус 1» не должен находиться по запросу «корпус 10». */
function aliasHit(q: string, alias: string): boolean {
  const a = alias.toLowerCase();
  if (/\d/.test(a)) return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(a)}($|[^\\p{L}\\p{N}])`, "u").test(q);
  return q.includes(a) || (q.length >= 4 && a.includes(q));
}

export function matchRooms<T extends { code: string }>(query: string, rooms: T[], aliases: (room: T) => string[]): T[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  return rooms
    .filter((r) => r.code.toLowerCase().includes(q) || aliases(r).some((a) => aliasHit(q, a)))
    .slice(0, 5);
}
