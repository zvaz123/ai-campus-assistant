/**
 * Детерминированные шаблоны ответов (kk / ru / en). Используются экспертной системой,
 * как запасной вариант при недоступности LLM и для экспертной проверки ответов ИИ.
 */
import type { Locale } from "@/lib/i18n/locales";
import { LOCALE_TAGS } from "@/lib/i18n/locales";
import { config } from "@/lib/config";
import { admissionRating, examNeeded, letterFor, SCALE, weightedGpa } from "@/lib/grading";
import type { Assignment, AttendanceSummary, CampusUser, FinanceStatus, GradeRecord, Lesson, Room, StudentRisk } from "@/lib/university/types";
import type { DataResult } from "./data-tools";
import type { Intent } from "./types";

type L<T = string> = Record<Locale, T>;

export function pluralRu(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

export function fmtDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(LOCALE_TAGS[locale], {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));
}

export function fmtDue(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(LOCALE_TAGS[locale], {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Almaty",
  }).format(new Date(iso));
}

export function fmtMoney(n: number, currency = "KZT"): string {
  const v = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(n);
  return currency === "KZT" ? `${v} ₸` : `${v} ${currency}`;
}

/** «Фамилия Имя Отчество» (формат БД вузов РК) → «Имя»; «Имя Фамилия» → «Имя». */
const firstName = (u: CampusUser) => {
  const parts = u.fullName.trim().split(/\s+/);
  return (parts.length >= 3 ? parts[1] : parts[0]) ?? u.fullName;
};

// ---------- посещаемость ----------
function absences(n: number, locale: Locale): string {
  if (locale === "ru") return `${n} ${pluralRu(n, ["пропуск", "пропуска", "пропусков"])}`;
  if (locale === "kk") return `${n} сабақ`;
  return `${n} ${n === 1 ? "absence" : "absences"}`;
}

/** Пропуски считаются в уроках (академических часах); пара = hoursPerPair уроков. «7» → «3,5 пары». */
function pairs(n: number, locale: Locale): string {
  const x = n / config.hoursPerPair;
  const whole = Number.isInteger(x);
  const num = new Intl.NumberFormat(locale === "en" ? "en-US" : "ru-RU", { maximumFractionDigits: 1 }).format(x);
  if (locale === "ru") return `${num} ${whole ? pluralRu(x, ["пара", "пары", "пар"]) : "пары"}`;
  if (locale === "kk") return `${num} пара`;
  return `${num} ${x === 1 ? "class" : "classes"}`;
}

function attendanceFocus(f: AttendanceSummary, locale: Locale): string {
  const exc = f.excused;
  const r = f.remainingBeforeLimit;
  const pa = f.absences ? ` (${pairs(f.absences, locale)})` : "";
  const pr = r ? ` (${pairs(r, locale)})` : "";
  if (locale === "ru") {
    let s = `По дисциплине «${f.courseName}» зафиксировано **${absences(f.absences, "ru")}**${pa}${exc ? `, из них ${exc} по уважительной причине` : ""}. Посещаемость — **${f.attendancePercent}%**.`;
    if (f.status === "critical") s += " ⛔ Лимит неуважительных пропусков исчерпан — обратитесь в деканат по поводу отработки.";
    else if (f.status === "warning") s += ` ⚠️ До лимита осталось всего **${r}**${pr} — постарайтесь не пропускать занятия.`;
    else s += ` До лимита ещё ${absences(r, "ru")}${pr}.`;
    return `${s} Напомним: пропуск пары — ${absences(config.hoursPerPair, "ru")}.`;
  }
  if (locale === "kk") {
    let s = `«${f.courseName}» пәні бойынша **${f.absences} сабақ қалдырылған**${pa}${exc ? `, оның ішінде ${exc} — дәлелді себеппен` : ""}. Қатысу — **${f.attendancePercent}%**.`;
    if (f.status === "critical") s += " ⛔ Дәлелсіз қалдыру шегі таусылды — пысықтау бойынша деканатқа хабарласыңыз.";
    else if (f.status === "warning") s += ` ⚠️ Шекке дейін тек **${r}**${pr} қалды.`;
    else s += ` Шекке дейін ${r} сабақ${pr} қалды.`;
    return `${s} Еске салу: бір параны қалдыру — ${config.hoursPerPair} сабақ.`;
  }
  let s = `You have **${absences(f.absences, "en")}**${pa} in “${f.courseName}”${exc ? `, ${exc} excused` : ""}. Attendance: **${f.attendancePercent}%**.`;
  if (f.status === "critical") s += " ⛔ You have reached the unexcused absence limit — contact the dean's office about make-up classes.";
  else if (f.status === "warning") s += ` ⚠️ Only **${r}**${pr} left before the limit.`;
  else s += ` ${r}${pr} more before the limit.`;
  return `${s} Note: missing one class counts as ${config.hoursPerPair} absences.`;
}

function attendanceAll(items: AttendanceSummary[], locale: Locale): string {
  const total = items.reduce((a, i) => a + i.absences, 0);
  const exc = items.reduce((a, i) => a + i.excused, 0);
  const risky = items.filter((i) => i.status !== "ok").map((i) => `«${i.courseName}» (${i.absences})`);
  const t: L = {
    ru: `Всего пропусков за семестр: **${total}** (по уважительной причине — ${exc}).${risky.length ? ` ⚠️ Близко к лимиту: ${risky.join(", ")}.` : " Все дисциплины в пределах нормы ✅"} Подробности по каждому предмету — в карточке ниже.`,
    kk: `Семестр бойы барлығы **${total}** сабақ қалдырылған (дәлелді себеппен — ${exc}).${risky.length ? ` ⚠️ Шекке жақын: ${risky.join(", ")}.` : " Барлық пәндер бойынша норма сақталған ✅"} Әр пән бойынша толығырақ — төмендегі карточкада.`,
    en: `Total absences this semester: **${total}** (${exc} excused).${risky.length ? ` ⚠️ Close to the limit: ${risky.join(", ")}.` : " All courses are within the limit ✅"} See the card below for details.`,
  };
  return t[locale];
}

// ---------- расписание ----------
/** «6 ноября (пятница)» — для русского «на …» без проблем с падежом дня недели. */
function ruOnDate(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  const dm = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" }).format(date);
  const wd = new Intl.DateTimeFormat("ru-RU", { weekday: "long", timeZone: "UTC" }).format(date);
  return `${dm} (${wd})`;
}

/**
 * Краткая сводка по расписанию. Сами пары показываются карточкой «Расписание»,
 * поэтому в тексте — только итог, первая/последняя пара и изменения (без дублирования списка).
 */
function scheduleText(date: string, lessons: Lesson[], locale: Locale, role: CampusUser["role"]): string {
  const d = locale === "ru" ? ruOnDate(date) : fmtDate(date, locale);
  if (!lessons.length) return ({ ru: `На ${d} пар нет 🎉`, kk: `${d} — сабақ жоқ 🎉`, en: `No classes on ${d} 🎉` } as L)[locale];
  const active = lessons.filter((l) => !l.cancelled);
  const n = active.length;
  const c = lessons.length - n;
  const cancelled: L = {
    ru: c ? ` (ещё ${c} ${pluralRu(c, ["отменена", "отменены", "отменены"])})` : "",
    kk: c ? ` (${c} сабақ болмайды)` : "",
    en: c ? ` (${c} cancelled)` : "",
  };
  const first = active[0];
  const last = active[active.length - 1];
  const room = (l: Lesson, loc: Locale) =>
    loc === "kk" ? `${l.room} ауд.${l.building ? `, ${l.building}` : ""}` : loc === "en" ? `room ${l.room}${l.building ? `, ${l.building}` : ""}` : `ауд. ${l.room}${l.building ? `, ${l.building}` : ""}`;
  const group = (l: Lesson) => (role === "teacher" && l.group ? `, ${l.group}` : "");
  const span: L = first
    ? {
        ru: ` Первая — **${first.courseName}** в ${first.start} (${room(first, "ru")}${group(first)})${last && last !== first ? `, последняя заканчивается в ${last.end}` : ""}.`,
        kk: ` Алғашқысы — **${first.courseName}**, ${first.start}-де (${room(first, "kk")}${group(first)})${last && last !== first ? `, соңғысы ${last.end}-де аяқталады` : ""}.`,
        en: ` First: **${first.courseName}** at ${first.start} (${room(first, "en")}${group(first)})${last && last !== first ? `; the last one ends at ${last.end}` : ""}.`,
      }
    : { ru: " Все пары отменены.", kk: " Барлық сабақ болмайды.", en: " All classes are cancelled." };
  const head: L = {
    ru: `Расписание на ${d} — ${n} ${pluralRu(n, ["пара", "пары", "пар"])}${cancelled.ru}.`,
    kk: `${d} күнгі кесте — ${n} сабақ${cancelled.kk}.`,
    en: `Schedule for ${d} — ${n} ${n === 1 ? "class" : "classes"}${cancelled.en}.`,
  };
  const changes = lessons
    .filter((l) => l.cancelled || (l.changed && l.note))
    .map((l) => {
      const what = l.cancelled
        ? ({ ru: "отменена", kk: "болмайды", en: "cancelled" } as L)[locale]
        : ({ ru: "изменение", kk: "өзгеріс", en: "change" } as L)[locale];
      const note = l.note?.trim();
      // Примечание из БД часто уже содержит «Пара отменена…» — не дублируем статус.
      const detail = note ? (/отмен|болмайды|өзгер|замен|cancel|change|moved/i.test(note) ? note : `${what}: ${note.charAt(0).toLowerCase()}${note.slice(1)}`) : what;
      return `- ${l.cancelled ? "❌" : "⚠️"} **${l.courseName}** (${l.start}) — ${detail}`;
    });
  const changesHead: L = { ru: "Изменения:", kk: "Өзгерістер:", en: "Changes:" };
  return [head[locale] + span[locale], ...(changes.length ? ["", changesHead[locale], ...changes] : [])].join("\n");
}

function currentText(status: string, lesson: Lesson | null | undefined, minutes: number | null | undefined, locale: Locale, today = ""): string {
  const note = lesson?.changed && lesson.note ? ` ⚠️ ${lesson.note}.` : "";
  if (status === "next" && lesson && today && lesson.date !== today) {
    const d = locale === "ru" ? ruOnDate(lesson.date) : fmtDate(lesson.date, locale);
    const place = { ru: `аудитория **${lesson.room}**`, kk: `**${lesson.room}** аудитория`, en: `room **${lesson.room}**` }[locale];
    const b = lesson.building ? `, ${lesson.building}` : "";
    return ({
      ru: `Сегодня пар по «${lesson.courseName}» больше нет. Ближайшая — на ${d}, в ${lesson.start} (${lesson.period} пара), ${place}${b}.${note}`,
      kk: `Бүгін «${lesson.courseName}» сабағы жоқ. Ең жақыны — ${d}, ${lesson.start}-де (${lesson.period}-сабақ), ${place}${b}.${note}`,
      en: `No more «${lesson.courseName}» classes today. Next one: ${d} at ${lesson.start} (period ${lesson.period}), ${place}${b}.${note}`,
    } as L)[locale];
  }
  const where = (l: Lesson): L => ({
    ru: `аудитория **${l.room}**${l.building ? `, ${l.building}` : ""}`,
    kk: `**${l.room}** аудитория${l.building ? `, ${l.building}` : ""}`,
    en: `room **${l.room}**${l.building ? `, ${l.building}` : ""}`,
  });
  if (status === "now" && lesson) {
    return ({
      ru: `Сейчас идёт **${lesson.courseName}**${lesson.lessonType ? ` (${lesson.lessonType})` : ""} — ${where(lesson).ru}. Пара закончится в ${lesson.end} (через ${minutes} мин).${note}`,
      kk: `Қазір **${lesson.courseName}** сабағы жүріп жатыр — ${where(lesson).kk}. Сабақ ${lesson.end}-де аяқталады (${minutes} мин қалды).${note}`,
      en: `Right now: **${lesson.courseName}**${lesson.lessonType ? ` (${lesson.lessonType})` : ""} in ${where(lesson).en}. Ends at ${lesson.end} (${minutes} min left).${note}`,
    } as L)[locale];
  }
  if (status === "next" && lesson) {
    const soon = minutes !== null && minutes !== undefined && minutes <= 120;
    return ({
      ru: `Сейчас пары нет. Следующая — **${lesson.courseName}** в ${lesson.start} (${lesson.period} пара${soon ? `, через ${minutes} мин` : ""}), ${where(lesson).ru}.${note}`,
      kk: `Қазір сабақ жоқ. Келесі сабақ — **${lesson.courseName}**, ${lesson.start}-де (${lesson.period}-сабақ${soon ? `, ${minutes} мин кейін` : ""}), ${where(lesson).kk}.${note}`,
      en: `No class right now. Next: **${lesson.courseName}** at ${lesson.start} (period ${lesson.period}${soon ? `, in ${minutes} min` : ""}), ${where(lesson).en}.${note}`,
    } as L)[locale];
  }
  if (status === "done") return ({ ru: "На сегодня пары закончились ✅", kk: "Бүгінгі сабақтар аяқталды ✅", en: "You're done for today ✅" } as L)[locale];
  return ({ ru: "Сегодня пар нет 🎉", kk: "Бүгін сабақ жоқ 🎉", en: "No classes today 🎉" } as L)[locale];
}

// ---------- навигация ----------
function roomsText(rooms: Room[], query: string, locale: Locale): string {
  if (!query) {
    return ({
      ru: "Уточните, какую аудиторию или службу ищете — например, «где аудитория 234» или «где библиотека».",
      kk: "Қай аудиторияны немесе бөлімді іздеп жүргеніңізді нақтылаңыз — мысалы, «234 аудитория қайда» немесе «кітапхана қайда».",
      en: "Which room or office are you looking for? For example, “where is room 234” or “where is the library”.",
    } as L)[locale];
  }
  if (!rooms.length) {
    return ({
      ru: `Не нашёл «${query}» в справочнике аудиторий. Проверьте номер или спросите на вахте главного корпуса.`,
      kk: `«${query}» аудиториялар анықтамалығында табылмады. Нөмірді тексеріңіз немесе бас корпустың күзетінен сұраңыз.`,
      en: `Couldn't find “${query}” in the room directory. Check the number or ask at the main building's front desk.`,
    } as L)[locale];
  }
  return rooms
    .map((r) => {
      const floorInDesc = /этаж|қабат|floor/i.test(r.description ?? "");
      const floor = r.floor === null || r.floor === undefined || floorInDesc ? "" : ({ ru: `, ${r.floor === 0 ? "цокольный" : r.floor} этаж`, kk: `, ${r.floor}-қабат`, en: `, floor ${r.floor}` } as L)[locale];
      const label = /^\d/.test(r.code) ? ({ ru: `Аудитория **${r.code}**`, kk: `**${r.code}** аудитория`, en: `Room **${r.code}**` } as L)[locale] : `**${r.code}**`;
      return `${label} — ${r.building}${floor}.${r.description ? ` ${r.description}` : ""}`;
    })
    .join("\n\n");
}

// ---------- задания ----------
function homeworkText(items: Assignment[], course: string | null, locale: Locale, role: CampusUser["role"] = "student"): string {
  const active = items
    .filter((a) => a.status !== "submitted" && a.status !== "graded")
    .sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"));
  if (!active.length)
    return (course
      ? { ru: `По дисциплине «${course}» активных заданий нет ✅`, kk: `«${course}» пәні бойынша белсенді тапсырмалар жоқ ✅`, en: `No active assignments for “${course}” ✅` }
      : { ru: "Активных заданий нет ✅", kk: "Белсенді тапсырмалар жоқ ✅", en: "No active assignments ✅" })[locale];
  const src = (a: Assignment) => (a.source === "moodle" ? "Moodle" : a.source === "platonus" ? "Platonus" : "");
  const a = active[0];
  const due = a.dueAt ? fmtDue(a.dueAt, locale) : null;
  const n = active.length;
  const nRu = `${n} ${pluralRu(n, ["активное задание", "активных задания", "активных заданий"])}`;
  const where = src(a);
  if (course) {
    return ({
      ru: `По дисциплине «${course}» ${n > 1 ? `— ${nRu}, ближайшее` : "одно активное задание"}: **${a.title}**${due ? `, срок — до ${due}` : ""}${where ? ` (${where})` : ""}. Описание и материалы — в карточке ниже.`,
      kk: `«${course}» пәні бойынша ${n > 1 ? `${n} белсенді тапсырма, ең жақыны` : "бір белсенді тапсырма"}: **${a.title}**${due ? `, мерзімі — ${due} дейін` : ""}${where ? ` (${where})` : ""}. Сипаттамасы мен материалдары — төмендегі карточкада.`,
      en: `${n > 1 ? `“${course}” has ${n} active assignments; next up` : `One active assignment for “${course}”`}: **${a.title}**${due ? `, due ${due}` : ""}${where ? ` (${where})` : ""}. Description and materials are in the card below.`,
    } as L)[locale];
  }
  if (role === "teacher") {
    return ({
      ru: `В ваших группах ${nRu}. Ближайший дедлайн — **${a.title}** («${a.courseName}»)${due ? `, до ${due}` : ""}.`,
      kk: `Сіздің топтарыңызда ${n} белсенді тапсырма. Ең жақын мерзім — **${a.title}** («${a.courseName}»)${due ? `, ${due} дейін` : ""}.`,
      en: `Your groups have ${n} active ${n === 1 ? "assignment" : "assignments"}. Nearest deadline: **${a.title}** (“${a.courseName}”)${due ? `, due ${due}` : ""}.`,
    } as L)[locale];
  }
  return ({
    ru: `У вас ${nRu}. Ближайший дедлайн — **${a.title}** («${a.courseName}»)${due ? `, до ${due}` : ""}.`,
    kk: `Сізде ${n} белсенді тапсырма бар. Ең жақын мерзім — **${a.title}** («${a.courseName}»)${due ? `, ${due} дейін` : ""}.`,
    en: `You have ${n} active ${n === 1 ? "assignment" : "assignments"}. Nearest deadline: **${a.title}** (“${a.courseName}”)${due ? `, due ${due}` : ""}.`,
  } as L)[locale];
}

// ---------- оценки ----------
function gradesText(items: GradeRecord[], focus: GradeRecord | null, locale: Locale): string {
  if (!items.length) return ({ ru: "Оценки пока не выставлены.", kk: "Бағалар әлі қойылмаған.", en: "No grades yet." } as L)[locale];
  if (focus) {
    const rk2: L = { ru: "ещё не выставлен", kk: "әлі қойылмаған", en: "not graded yet" };
    const low = (focus.admission ?? 100) < 50;
    return `${({
      ru: `«${focus.courseName}»: РК1 — **${focus.rk1 ?? "—"}**, РК2 — ${focus.rk2 ?? rk2.ru}. Текущий рейтинг допуска — **${focus.admission ?? "—"}**${focus.letter ? ` (${focus.letter})` : ""}.${low ? " ⚠️ Для допуска к экзамену нужно не менее 50 баллов." : ""}`,
      kk: `«${focus.courseName}»: АБ1 — **${focus.rk1 ?? "—"}**, АБ2 — ${focus.rk2 ?? rk2.kk}. Ағымдағы рұқсат рейтингі — **${focus.admission ?? "—"}**${focus.letter ? ` (${focus.letter})` : ""}.${low ? " ⚠️ Емтиханға жіберілу үшін кемінде 50 балл қажет." : ""}`,
      en: `“${focus.courseName}”: RK1 — **${focus.rk1 ?? "—"}**, RK2 — ${focus.rk2 ?? rk2.en}. Current admission rating — **${focus.admission ?? "—"}**${focus.letter ? ` (${focus.letter})` : ""}.${low ? " ⚠️ You need at least 50 points to be admitted to the exam." : ""}`,
    } as L)[locale]}${examForecastText(focus, locale)}`;
  }
  const scored = items.filter((i) => typeof i.admission === "number") as (GradeRecord & { admission: number })[];
  if (!scored.length) return ({ ru: "Оценки пока не выставлены.", kk: "Бағалар әлі қойылмаған.", en: "No grades yet." } as L)[locale];
  const avg = Math.round((scored.reduce((a, i) => a + i.admission, 0) / scored.length) * 10) / 10;
  const best = scored.reduce((a, b) => (b.admission > a.admission ? b : a));
  const worst = scored.reduce((a, b) => (b.admission < a.admission ? b : a));
  const gpa = weightedGpa(scored.map((i) => ({ gpa: letterFor(i.admission).gpa, credits: i.credits })));
  const g = gpa === null ? "" : gpa.toFixed(2);
  return ({
    ru: `Средний текущий рейтинг: **${avg}**${g ? `, GPA по рейтингу допуска — **${g}**` : ""}. Лучший результат — «${best.courseName}» (${best.admission}), больше внимания стоит уделить дисциплине «${worst.courseName}» (${worst.admission}). Сколько нужно набрать на экзаменах — в калькуляторе GPA.`,
    kk: `Орташа ағымдағы рейтинг: **${avg}**${g ? `, рұқсат рейтингі бойынша GPA — **${g}**` : ""}. Ең жоғары — «${best.courseName}» (${best.admission}), жақсарту керек — «${worst.courseName}» (${worst.admission}). Емтиханда қанша жинау керегін GPA калькуляторынан көріңіз.`,
    en: `Average current rating: **${avg}**${g ? `, GPA by admission rating — **${g}**` : ""}. Best: “${best.courseName}” (${best.admission}); needs attention: “${worst.courseName}” (${worst.admission}). See the GPA calculator for what you need on each exam.`,
  } as L)[locale];
}

/** Прогноз: сколько нужно на экзамене для A / B / C / D (итог = 0,6 × РД + 0,4 × экзамен). */
function examForecastText(g: GradeRecord, locale: Locale): string {
  const adm = admissionRating(g.rk1, g.rk2);
  if (adm === null) return "";
  if (adm < 50) return "";
  const parts = ["A", "B", "C", "D"].map((l) => {
    const need = examNeeded(adm, SCALE.find((s) => s.letter === l)!);
    if (need.kind !== "need") return locale === "ru" ? `${l} — недостижимо` : locale === "kk" ? `${l} — мүмкін емес` : `${l} — out of reach`;
    return `${l} — **≥ ${need.exam}**`;
  });
  const assumed = g.rk2 === null || g.rk2 === undefined;
  if (locale === "ru")
    return `\n\n🎯 Сколько нужно на экзамене${assumed ? " (если РК2 будет как РК1)" : ""}: ${parts.join("; ")}. Минимум для сдачи — 50.`;
  if (locale === "kk") return `\n\n🎯 Емтиханда қанша керек${assumed ? " (АБ2 АБ1 сияқты болса)" : ""}: ${parts.join("; ")}. Тапсыру үшін ең азы — 50.`;
  return `\n\n🎯 Needed on the exam${assumed ? " (if RK2 equals RK1)" : ""}: ${parts.join("; ")}. The pass minimum is 50.`;
}

// ---------- оплата ----------
function financeText(f: FinanceStatus | null, locale: Locale): string {
  if (!f) return ({ ru: "Данных об оплате не найдено — обратитесь в бухгалтерию.", kk: "Төлем туралы деректер табылмады — бухгалтерияға хабарласыңыз.", en: "No payment data found — please contact the accounting office." } as L)[locale];
  if (f.paymentType === "grant") return ({ ru: "Вы обучаетесь по государственному гранту — оплата не требуется ✅", kk: "Сіз мемлекеттік грант бойынша оқисыз — төлем талап етілмейді ✅", en: "You study on a state grant — no tuition payment is required ✅" } as L)[locale];
  const c = fmtMoney(f.contractAmount, f.currency);
  const p = fmtMoney(f.paidAmount, f.currency);
  const d = fmtMoney(f.debt, f.currency);
  const due = f.nextDueDate ? (locale === "ru" ? ruOnDate(f.nextDueDate) : fmtDate(f.nextDueDate, locale)) : null;
  if (f.debt <= 0) return ({ ru: `Сумма договора — **${c}**, оплачено полностью. Задолженности нет ✅`, kk: `Келісімшарт сомасы — **${c}**, толық төленген. Қарыз жоқ ✅`, en: `Contract amount: **${c}**, fully paid. No outstanding balance ✅` } as L)[locale];
  return ({
    ru: `Сумма договора — **${c}**, оплачено — **${p}**. Остаток к оплате — **${d}**${due ? `, срок следующего платежа — **${due}**` : ""}.`,
    kk: `Келісімшарт сомасы — **${c}**, төленгені — **${p}**. Төленуі тиіс қалдық — **${d}**${due ? `, келесі төлем мерзімі — **${due}**` : ""}.`,
    en: `Contract amount: **${c}**, paid: **${p}**. Remaining balance: **${d}**${due ? `, next payment due **${due}**` : ""}.`,
  } as L)[locale];
}

// ---------- преподаватель: студенты в зоне риска ----------
function atRiskText(items: StudentRisk[], locale: Locale): string {
  if (!items.length) {
    return ({
      ru: "Отлично: никто из студентов ваших групп не приближается к лимиту пропусков ✅",
      kk: "Тамаша: топтарыңыздағы студенттердің ешқайсысы қалдыру шегіне жақындаған жоқ ✅",
      en: "Great news: none of your students are close to the absence limit ✅",
    } as L)[locale];
  }
  const crit = items.filter((s) => s.status === "critical");
  const warn = items.filter((s) => s.status === "warning");
  const names = (list: StudentRisk[]) =>
    list
      .slice(0, 4)
      .map((s) => `${s.studentName} (${s.groupCode ?? "—"})`)
      .join(", ") + (list.length > 4 ? "…" : "");
  if (locale === "ru") {
    let s = `В зоне риска **${items.length}** ${pluralRu(items.length, ["студент", "студента", "студентов"])}.`;
    if (crit.length) s += ` ⛔ Лимит исчерпан: ${names(crit)}.`;
    if (warn.length) s += ` ⚠️ Близко к лимиту: ${names(warn)}.`;
    return `${s} Подробности — в карточке ниже.`;
  }
  if (locale === "kk") {
    let s = `Қауіп аймағында **${items.length}** студент.`;
    if (crit.length) s += ` ⛔ Шек таусылды: ${names(crit)}.`;
    if (warn.length) s += ` ⚠️ Шекке жақын: ${names(warn)}.`;
    return `${s} Толығырақ — төмендегі карточкада.`;
  }
  let s = `**${items.length}** ${items.length === 1 ? "student is" : "students are"} at risk.`;
  if (crit.length) s += ` ⛔ Limit reached: ${names(crit)}.`;
  if (warn.length) s += ` ⚠️ Close to the limit: ${names(warn)}.`;
  return `${s} Details are in the card below.`;
}

// ---------- общие ----------
export function greetingText(user: CampusUser, locale: Locale): string {
  const n = firstName(user);
  return ({
    ru: `Здравствуйте, ${n}! 👋 Я AI Campus Assistant СКУ им. М. Козыбаева. Спросите о расписании, пропусках, заданиях или правилах университета.`,
    kk: `Сәлеметсіз бе, ${n}! 👋 Мен М. Қозыбаев атындағы СҚУ-дың AI Campus Assistant көмекшісімін. Сабақ кестесі, қалдырылған сабақтар, тапсырмалар немесе университет ережелері туралы сұраңыз.`,
    en: `Hello, ${n}! 👋 I'm the AI Campus Assistant of M. Kozybayev NKU. Ask me about your schedule, absences, assignments or university rules.`,
  } as L)[locale];
}

export function thanksText(locale: Locale): string {
  return ({
    ru: "Пожалуйста! 😊 Обращайтесь, если понадобится что-то ещё — расписание, пропуски, задания или правила СКУ.",
    kk: "Оқасы жоқ! 😊 Тағы бір нәрсе керек болса — кесте, қатысу, тапсырмалар немесе СҚУ ережелері — сұраңыз.",
    en: "You're welcome! 😊 Ask any time — schedule, absences, assignments or SKU rules.",
  } as L)[locale];
}

export function helpText(locale: Locale): string {
  return ({
    ru: "Вот что я умею:\n- **Посещаемость** — «Сколько у меня пропусков по физике?»\n- **Расписание и навигация** — «Где сейчас пара?», «Пары на завтра», «Где аудитория 234?»\n- **Задания LMS** — «Какое ДЗ по математике?»\n- **Успеваемость и оплата** — «Мои оценки», «Сколько мне осталось оплатить?»\n- **Регламенты СКУ** — академический отпуск, справки, пересдачи, стипендия, оплата.\n\nРежим «Правила» отвечает строго по базе правил, режим «ИИ» — своими словами с опорой на данные и регламенты.",
    kk: "Мен мыналарды істей аламын:\n- **Қатысу** — «Физикадан неше сабақ қалдырдым?»\n- **Кесте және навигация** — «Қазір қандай сабақ?», «Ертеңгі кесте», «234 аудитория қайда?»\n- **LMS тапсырмалары** — «Математикадан үй жұмысы қандай?»\n- **Үлгерім және төлем** — «Менің бағаларым», «Қанша төлеуім керек?»\n- **СҚУ ережелері** — академиялық демалыс, анықтамалар, қайта тапсыру, шәкіртақы, төлем.\n\n«Ережелер» режимі тек ережелер базасы бойынша жауап береді, «ЖИ» режимі — деректер мен ережелерге сүйеніп, өз сөзімен.",
    en: "Here's what I can do:\n- **Attendance** — “How many absences do I have in physics?”\n- **Schedule & navigation** — “Where is my class now?”, “Classes tomorrow”, “Where is room 234?”\n- **LMS assignments** — “What's the math homework?”\n- **Grades & payments** — “My grades”, “How much do I still owe?”\n- **SKU regulations** — academic leave, certificates, retakes, scholarships, tuition.\n\n“Rules” mode answers strictly from the rule base; “AI” mode answers in its own words using your data and regulations.",
  } as L)[locale];
}

export function studentOnlyText(locale: Locale): string {
  return ({
    ru: "Этот раздел доступен в профиле студента. Журналы групп преподаватель ведёт в Platonus.",
    kk: "Бұл бөлім студент профилінде қолжетімді. Топ журналдарын оқытушы Platonus жүйесінде жүргізеді.",
    en: "This section is available in student profiles. Teachers manage group journals in Platonus.",
  } as L)[locale];
}

export function notFoundText(locale: Locale): string {
  return ({
    ru: "В базе правил нет точного ответа на этот вопрос. Переформулируйте его или переключитесь на режим «ИИ-модель» — он ответит своими словами с опорой на регламенты СКУ. Также можно обратиться в Офис регистратора или на сайт ku.edu.kz.",
    kk: "Ережелер базасында бұл сұраққа нақты жауап жоқ. Сұрақты басқаша қойыңыз немесе «ЖИ-модель» режиміне ауысыңыз — ол СҚУ ережелеріне сүйеніп, өз сөзімен жауап береді. Сондай-ақ Тіркеу кеңсесіне немесе ku.edu.kz сайтына жүгінуге болады.",
    en: "There's no exact answer to this in the rule base. Try rephrasing, or switch to “AI model” mode — it answers in its own words based on SKU regulations. You can also contact the Registrar's Office or visit ku.edu.kz.",
  } as L)[locale];
}

/** Детерминированный ответ по данным интента. */
export function renderData(intent: Intent, data: DataResult, user: CampusUser, locale: Locale): string {
  if (data.studentOnly) return studentOnlyText(locale);
  const f = (data.facts ?? {}) as Record<string, unknown>;
  switch (intent) {
    case "attendance": {
      const risk = data.cards.find((c) => c.type === "at_risk");
      if (risk && risk.type === "at_risk") return atRiskText(risk.items, locale);
      const card = data.cards.find((c) => c.type === "attendance");
      const items = card && card.type === "attendance" ? card.items : [];
      if (!items.length) return ({ ru: "Данные о посещаемости пока не загружены.", kk: "Қатысу туралы деректер әлі жүктелмеген.", en: "Attendance data is not available yet." } as L)[locale];
      return f.focus ? attendanceFocus(f.focus as AttendanceSummary, locale) : attendanceAll(items, locale);
    }
    case "grades": {
      const card = data.cards.find((c) => c.type === "grades");
      return gradesText(card && card.type === "grades" ? card.items : [], (f.focus as GradeRecord) ?? null, locale);
    }
    case "schedule":
      return scheduleText(String(f.date), (f.lessons as Lesson[]) ?? [], locale, user.role);
    case "current_class":
      return currentText(String(f.status), f.lesson as Lesson | null, f.minutes as number | null, locale, String(f.date ?? ""));
    case "room_location":
      return roomsText((f.rooms as Room[]) ?? [], String(f.query ?? ""), locale);
    case "homework":
      return homeworkText((f.items as Assignment[]) ?? [], (f.course as string) ?? null, locale, user.role);
    case "finance":
      return financeText((f.finance as FinanceStatus) ?? null, locale);
    default:
      return "";
  }
}
