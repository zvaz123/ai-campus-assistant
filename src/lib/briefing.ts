import "server-only";
/**
 * Утренняя сводка: пары на сегодня (или завтра), ближайшие дедлайны, главный риск и погода.
 * Текст сразу подходит для озвучки.
 */
import type { Locale } from "@/lib/i18n/locales";
import { buildInsights } from "@/lib/insights";
import { addDays, campusNow, toMinutes } from "@/lib/university/time";
import type { CampusUser, UniversityProvider } from "@/lib/university/types";

// Петропавловск
const LAT = 54.8667;
const LON = 69.15;

export interface Weather {
  temp: number;
  code: number;
  wind: number;
}

/** Текущая погода (Open-Meteo, без ключа). Не ответил за 3 секунды — сводка без погоды. */
async function weather(): Promise<Weather | null> {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,weather_code,wind_speed_10m&timezone=Asia%2FAlmaty`,
      { next: { revalidate: 900 }, signal: AbortSignal.timeout(3000) },
    );
    if (!res.ok) return null;
    const d = (await res.json()) as { current?: { temperature_2m: number; weather_code: number; wind_speed_10m: number } };
    if (!d.current) return null;
    return { temp: Math.round(d.current.temperature_2m), code: d.current.weather_code, wind: Math.round(d.current.wind_speed_10m) };
  } catch {
    return null;
  }
}

type L = Record<Locale, string>;

function sky(code: number): L {
  if (code === 0) return { ru: "ясно", kk: "ашық", en: "clear" };
  if (code <= 3) return { ru: "облачно", kk: "бұлтты", en: "cloudy" };
  if (code <= 48) return { ru: "туман", kk: "тұман", en: "foggy" };
  if (code <= 67 || (code >= 80 && code <= 82)) return { ru: "дождь", kk: "жаңбыр", en: "rain" };
  if (code <= 77 || code === 85 || code === 86) return { ru: "снег", kk: "қар", en: "snow" };
  return { ru: "гроза", kk: "найзағай", en: "thunderstorm" };
}

function advice(w: Weather): L {
  const rain = (w.code >= 51 && w.code <= 67) || (w.code >= 80 && w.code <= 82);
  if (rain) return { ru: "Возьми зонт.", kk: "Қолшатыр ала жүр.", en: "Take an umbrella." };
  if (w.temp <= -20) return { ru: "Очень холодно — шапка, шарф и тёплые перчатки обязательно.", kk: "Өте суық — бас киім, шарф және жылы қолғап міндетті.", en: "Very cold — hat, scarf and warm gloves are a must." };
  if (w.temp <= -5) return { ru: "Одевайся теплее.", kk: "Жылырақ киін.", en: "Dress warmly." };
  if (w.temp <= 5) return { ru: "Прохладно — нужна тёплая куртка.", kk: "Салқын — жылы күрте керек.", en: "Chilly — wear a warm jacket." };
  if (w.temp <= 15) return { ru: "Лёгкая куртка не помешает.", kk: "Жеңіл күрте артық болмайды.", en: "A light jacket won't hurt." };
  return { ru: "На улице тепло.", kk: "Далада жылы.", en: "It's warm outside." };
}

const firstName = (u: CampusUser) => {
  const p = u.fullName.trim().split(/\s+/);
  return (p.length >= 3 ? p[1] : p[0]) ?? u.fullName;
};

export async function buildBriefing(user: CampusUser, provider: UniversityProvider, locale: Locale) {
  const now = campusNow();
  const [w, insights, todayLessons, assignments] = await Promise.all([
    weather(),
    buildInsights(user, provider, locale).catch(() => []),
    provider.getSchedule(user, now.date),
    provider.getAssignments(user).catch(() => []),
  ]);

  const name = firstName(user);
  const hour = Math.floor(now.minutes / 60);
  const hello: L =
    hour < 12
      ? { ru: `Доброе утро, ${name}!`, kk: `Қайырлы таң, ${name}!`, en: `Good morning, ${name}!` }
      : hour < 18
        ? { ru: `Добрый день, ${name}!`, kk: `Қайырлы күн, ${name}!`, en: `Good afternoon, ${name}!` }
        : { ru: `Добрый вечер, ${name}!`, kk: `Қайырлы кеш, ${name}!`, en: `Good evening, ${name}!` };
  const parts: string[] = [hello[locale]];

  // Пары: сегодня, а если уже закончились — завтра
  const active = todayLessons.filter((l) => !l.cancelled);
  const left = active.filter((l) => toMinutes(l.end) > now.minutes);
  let lessons = left;
  let tomorrow = false;
  if (!left.length) {
    lessons = (await provider.getSchedule(user, addDays(now.date, 1))).filter((l) => !l.cancelled);
    tomorrow = true;
  }
  const n = lessons.length;
  const ruPairs = (k: number) => (k % 10 === 1 && k % 100 !== 11 ? "пара" : [2, 3, 4].includes(k % 10) && ![12, 13, 14].includes(k % 100) ? "пары" : "пар");
  if (n) {
    const f = lessons[0];
    const changed = lessons.find((l) => l.changed && l.note);
    parts.push(
      ({
        ru: `${tomorrow ? "Завтра" : active.length === left.length ? "Сегодня" : "Сегодня ещё"} ${n} ${ruPairs(n)}, ${tomorrow || active.length === left.length ? "первая" : "ближайшая"} — «${f.courseName}» в ${f.start}, аудитория ${f.room}${f.building ? `, ${f.building}` : ""}.${changed ? ` Внимание: «${changed.courseName}» — ${changed.note?.toLowerCase()}.` : ""}`,
        kk: `${tomorrow ? "Ертең" : "Бүгін"} ${n} сабақ, ${tomorrow ? "біріншісі" : "жақыны"} — «${f.courseName}», ${f.start}, ${f.room} аудитория.${changed ? ` Назар аударыңыз: «${changed.courseName}» — ${changed.note}.` : ""}`,
        en: `${tomorrow ? "Tomorrow" : "Today"} you have ${n} class${n === 1 ? "" : "es"}; ${tomorrow ? "the first" : "the next"} is “${f.courseName}” at ${f.start} in room ${f.room}.${changed ? ` Note: “${changed.courseName}” — ${changed.note}.` : ""}`,
      } as L)[locale],
    );
  } else {
    parts.push(({ ru: "Сегодня и завтра пар нет — можно отдохнуть или подготовиться к сессии.", kk: "Бүгін де, ертең де сабақ жоқ — демалуға немесе сессияға дайындалуға болады.", en: "No classes today or tomorrow — rest or get ready for exams." } as L)[locale]);
  }

  // Дедлайны в ближайшие 48 часов
  const soon = assignments
    .filter((a) => a.dueAt && a.status !== "submitted" && a.status !== "graded")
    .filter((a) => {
      const h = (new Date(a.dueAt!).getTime() - Date.now()) / 3_600_000;
      return h > 0 && h <= 48;
    })
    .sort((a, b) => a.dueAt!.localeCompare(b.dueAt!));
  if (soon.length) {
    const dueDay = (iso: string) => (new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Almaty" }).format(new Date(iso)) === now.date ? "today" : "tomorrow");
    const a = soon[0];
    const when = dueDay(a.dueAt!);
    parts.push(
      ({
        ru: `Дедлайн по «${a.courseName}» ${when === "today" ? "сегодня" : "завтра"}${soon.length > 1 ? `, и ещё ${soon.length - 1} в ближайшие два дня` : ""}.`,
        kk: `«${a.courseName}» бойынша дедлайн ${when === "today" ? "бүгін" : "ертең"}${soon.length > 1 ? `, жақын екі күнде тағы ${soon.length - 1}` : ""}.`,
        en: `The “${a.courseName}” deadline is ${when}${soon.length > 1 ? `, plus ${soon.length - 1} more within two days` : ""}.`,
      } as L)[locale],
    );
  }

  // Главный риск (пропуски / оценки)
  const risk = insights.find((i) => i.kind === "absences" || (i.kind === "grades" && i.level === "critical"));
  if (risk) parts.push(risk.text);

  // Погода
  if (w) {
    const t = `${w.temp > 0 ? "+" : ""}${w.temp}`;
    parts.push(
      ({
        ru: `В Петропавловске ${t}°, ${sky(w.code).ru}. ${advice(w).ru}`,
        kk: `Петропавлда ${t}°, ${sky(w.code).kk}. ${advice(w).kk}`,
        en: `It's ${t}°C and ${sky(w.code).en} in Petropavlovsk. ${advice(w).en}`,
      } as L)[locale],
    );
  }
  parts.push(({ ru: "Хорошего дня!", kk: "Күніңіз сәтті өтсін!", en: "Have a great day!" } as L)[locale]);

  return { text: parts.join(" "), weather: w, insights };
}
