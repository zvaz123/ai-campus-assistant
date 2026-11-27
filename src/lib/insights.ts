import "server-only";
/**
 * Раннее предупреждение: бот сам находит риски, сводя вместе пропуски за семестр,
 * оценки, дедлайны, экзамены и оплату. Тексты — на языке интерфейса.
 */
import { absences, pairs } from "@/lib/ai/render";
import { admissionRating, examNeeded, SCALE } from "@/lib/grading";
import type { Locale } from "@/lib/i18n/locales";
import { semesterSummary } from "@/lib/university/attendance-math";
import { campusNow } from "@/lib/university/time";
import type { Assignment, CampusUser, UniversityProvider } from "@/lib/university/types";

export type InsightLevel = "critical" | "warning" | "info";

export interface Insight {
  id: string;
  level: InsightLevel;
  kind: "absences" | "grades" | "deadline" | "exam" | "finance" | "students";
  text: string;
  /** действие: вопрос в чат или ссылка на страницу */
  action?: { label: string; query?: string; href?: string };
}

type L = Record<Locale, string>;
const pick = (l: L, locale: Locale) => l[locale];

function hoursLeft(iso: string) {
  return (new Date(iso).getTime() - Date.now()) / 3_600_000;
}

function daysUntil(date: string, today: string) {
  return Math.round((new Date(`${date}T12:00:00Z`).getTime() - new Date(`${today}T12:00:00Z`).getTime()) / 86_400_000);
}

function inHours(h: number, locale: Locale) {
  const n = Math.max(1, Math.round(h));
  if (locale === "ru") return n < 48 ? `через ${n} ч` : `через ${Math.round(n / 24)} дн.`;
  if (locale === "kk") return n < 48 ? `${n} сағ кейін` : `${Math.round(n / 24)} күннен кейін`;
  return n < 48 ? `in ${n} h` : `in ${Math.round(n / 24)} days`;
}

export async function buildInsights(user: CampusUser, provider: UniversityProvider, locale: Locale): Promise<Insight[]> {
  const out: Insight[] = [];
  const today = campusNow().date;

  if (user.role === "teacher") {
    const risk = provider.getStudentsAtRisk ? await provider.getStudentsAtRisk(user).catch(() => []) : [];
    const crit = risk.filter((s) => s.status === "critical");
    // в тексте — те, о ком речь: сначала исчерпавшие лимит
    const named = crit.length ? crit : risk;
    if (risk.length) {
      out.push({
        id: "students",
        level: crit.length ? "critical" : "warning",
        kind: "students",
        text: pick(
          {
            ru: `${crit.length ? `У ${crit.length} студ. лимит пропусков за семестр уже исчерпан` : `${risk.length} студ. близко к лимиту пропусков`}: ${named
              .slice(0, 3)
              .map((s) => `${s.studentName} (${s.groupCode})`)
              .join(", ")}${named.length > 3 ? "…" : ""}. Стоит поговорить с ними до сессии.`,
            kk: `${crit.length ? `${crit.length} студенттің семестрлік шегі таусылды` : `${risk.length} студент шекке жақын`}: ${named
              .slice(0, 3)
              .map((s) => `${s.studentName} (${s.groupCode})`)
              .join(", ")}${named.length > 3 ? "…" : ""}. Сессияға дейін сөйлескен жөн.`,
            en: `${crit.length ? `${crit.length} student(s) already reached the semester absence limit` : `${risk.length} student(s) are close to the absence limit`}: ${named
              .slice(0, 3)
              .map((s) => `${s.studentName} (${s.groupCode})`)
              .join(", ")}${named.length > 3 ? "…" : ""}. Worth talking to them before the exams.`,
          },
          locale,
        ),
        action: { label: pick({ ru: "Показать список", kk: "Тізімді көрсету", en: "Show the list" }, locale), query: pick({ ru: "Кто из студентов близок к лимиту пропусков?", kk: "Қай студенттер қалдыру шегіне жақын?", en: "Which students are close to the absence limit?" }, locale) },
      });
    }
    return out;
  }

  const [attendance, grades, assignments, exams, finance] = await Promise.all([
    provider.getAttendance(user).catch(() => []),
    provider.getGrades(user).catch(() => []),
    provider.getAssignments(user).catch(() => [] as Assignment[]),
    provider.getExams ? provider.getExams(user).catch(() => []) : Promise.resolve([]),
    provider.getFinance(user).catch(() => null),
  ]);

  // 1. Пропуски за семестр + самая проблемная дисциплина по оценкам
  if (attendance.length) {
    const sem = semesterSummary(attendance);
    if (sem.status !== "ok") {
      const top = [...attendance].sort((a, b) => b.absences - a.absences)[0];
      const g = grades.find((x) => x.courseName === top?.courseName);
      const rk = g?.rk1 ?? null;
      const left = sem.remaining;
      const r = absences(left, locale);
      const p = pairs(left, locale);
      const gradePart = (ru: string, kk: string, en: string) => (rk !== null && rk < 85 ? pick({ ru, kk, en }, locale) : "");
      out.push({
        id: "absences",
        level: sem.status,
        kind: "absences",
        text:
          sem.status === "critical"
            ? pick(
                {
                  ru: `Лимит пропусков за семестр исчерпан: ${sem.unexcused} из ${sem.limit}. Больше всего — по дисциплине «${top.courseName}» (${top.absences}). Срочно сходи в деканат насчёт отработки, иначе не допустят к сессии.`,
                  kk: `Семестрлік қалдыру шегі таусылды: ${sem.limit}-ден ${sem.unexcused}. Ең көбі — «${top.courseName}» (${top.absences}). Пысықтау бойынша деканатқа тез бар, әйтпесе сессияға жібермейді.`,
                  en: `Your semester absence limit is used up: ${sem.unexcused} of ${sem.limit}. Most of them in “${top.courseName}” (${top.absences}). See the dean's office about make-up classes now, or you won't be admitted to exams.`,
                },
                locale,
              )
            : pick(
                {
                  ru: `До лимита пропусков за семестр осталось всего ${r} (${p}). Больше всего пропусков — по дисциплине «${top.courseName}»: ${top.absences}${gradePart(`, а РК1 там — ${rk}`, "", "")}. Если пропустишь ещё ${p}, лимит будет исчерпан — это риск недопуска к сессии.`,
                  kk: `Семестрлік шекке дейін тек ${r} (${p}) қалды. Ең көп қалдырылғаны — «${top.courseName}», ${top.absences}${gradePart("", `, ал АБ1 — ${rk}`, "")}. Тағы ${p} қалдырсаң — сессияға жіберілмеу қаупі бар.`,
                  en: `Only ${r} (${p}) left before the semester absence limit. Most absences are in “${top.courseName}” — ${top.absences}${gradePart("", "", `, and your RK1 there is ${rk}`)}. Miss ${p} more and the limit is gone — you risk not being admitted to exams.`,
                },
                locale,
              ),
        action: { label: pick({ ru: "Мои пропуски", kk: "Менің қалдыруларым", en: "My absences" }, locale), query: pick({ ru: "Сколько у меня пропусков?", kk: "Неше сабақ қалдырдым?", en: "How many absences do I have?" }, locale) },
      });
    }
  }

  // 2. Оценки: нет допуска / слабый рейтинг
  for (const g of grades) {
    const adm = admissionRating(g.rk1, g.rk2);
    if (adm === null) continue;
    if (adm < 50) {
      out.push({
        id: `grade-${g.courseName}`,
        level: "critical",
        kind: "grades",
        text: pick(
          {
            ru: `По «${g.courseName}» рейтинг допуска — ${adm}: с таким к экзамену не допустят (нужно от 50). Поговори с преподавателем, как поднять РК2.`,
            kk: `«${g.courseName}» бойынша рұқсат рейтингі — ${adm}: емтиханға жібермейді (50-ден керек). АБ2-ні қалай көтеру керегін оқытушымен сөйлес.`,
            en: `Your admission rating in “${g.courseName}” is ${adm} — not enough for the exam (50+ needed). Talk to the teacher about improving RK2.`,
          },
          locale,
        ),
        action: { label: pick({ ru: "Калькулятор GPA", kk: "GPA калькуляторы", en: "GPA calculator" }, locale), href: "/gpa" },
      });
    } else if (adm < 70) {
      const need = examNeeded(adm, SCALE.find((s) => s.letter === "C")!);
      const n = need.kind === "need" ? need.exam : null;
      out.push({
        id: `grade-${g.courseName}`,
        level: "warning",
        kind: "grades",
        text: pick(
          {
            ru: `По «${g.courseName}» рейтинг ${adm}${n ? ` — чтобы получить хотя бы C, на экзамене нужно ≥ ${n}` : ""}. Лучше начать готовиться заранее.`,
            kk: `«${g.courseName}» бойынша рейтинг ${adm}${n ? ` — кемінде C алу үшін емтиханда ≥ ${n} керек` : ""}. Алдын ала дайындалған жөн.`,
            en: `Your rating in “${g.courseName}” is ${adm}${n ? ` — to get at least a C you need ≥ ${n} on the exam` : ""}. Better start preparing early.`,
          },
          locale,
        ),
        action: { label: pick({ ru: "План подготовки", kk: "Дайындық жоспары", en: "Study plan" }, locale), href: "/planner" },
      });
    }
  }

  // 3. Дедлайны: просрочено / в ближайшие 48 часов
  const pending = assignments.filter((a) => a.dueAt && a.status !== "submitted" && a.status !== "graded");
  const overdue = pending.filter((a) => hoursLeft(a.dueAt!) <= 0);
  const soon = pending.filter((a) => hoursLeft(a.dueAt!) > 0 && hoursLeft(a.dueAt!) <= 48).sort((a, b) => a.dueAt!.localeCompare(b.dueAt!));
  if (overdue.length) {
    out.push({
      id: "overdue",
      level: "critical",
      kind: "deadline",
      text: pick(
        {
          ru: `Просрочено: «${overdue[0].title}» (${overdue[0].courseName})${overdue.length > 1 ? ` и ещё ${overdue.length - 1}` : ""}. Сдай как можно скорее или договорись с преподавателем.`,
          kk: `Мерзімі өткен: «${overdue[0].title}» (${overdue[0].courseName})${overdue.length > 1 ? ` және тағы ${overdue.length - 1}` : ""}. Тезірек тапсыр немесе оқытушымен келіс.`,
          en: `Overdue: “${overdue[0].title}” (${overdue[0].courseName})${overdue.length > 1 ? ` and ${overdue.length - 1} more` : ""}. Submit it ASAP or talk to the teacher.`,
        },
        locale,
      ),
      action: { label: pick({ ru: "Мои задания", kk: "Тапсырмаларым", en: "My assignments" }, locale), query: pick({ ru: "Какие у меня задания?", kk: "Менің тапсырмаларым", en: "What assignments do I have?" }, locale) },
    });
  }
  if (soon.length) {
    const a = soon[0];
    out.push({
      id: "deadline",
      level: hoursLeft(a.dueAt!) <= 24 ? "warning" : "info",
      kind: "deadline",
      text: pick(
        {
          ru: `Дедлайн ${inHours(hoursLeft(a.dueAt!), "ru")}: «${a.title}» по «${a.courseName}»${soon.length > 1 ? `, и ещё ${soon.length - 1} в ближайшие 2 дня` : ""}.`,
          kk: `Дедлайн ${inHours(hoursLeft(a.dueAt!), "kk")}: «${a.courseName}» — «${a.title}»${soon.length > 1 ? `, жақын 2 күнде тағы ${soon.length - 1}` : ""}.`,
          en: `Deadline ${inHours(hoursLeft(a.dueAt!), "en")}: “${a.title}” in “${a.courseName}”${soon.length > 1 ? `, plus ${soon.length - 1} more within 2 days` : ""}.`,
        },
        locale,
      ),
      action: { label: pick({ ru: "Открыть задания", kk: "Тапсырмаларды ашу", en: "Open assignments" }, locale), query: pick({ ru: "Какие у меня задания?", kk: "Менің тапсырмаларым", en: "What assignments do I have?" }, locale) },
    });
  }

  // 4. Ближайший экзамен (≤ 21 дня)
  const next = [...exams].filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (next) {
    const d = daysUntil(next.date, today);
    if (d <= 21) {
      out.push({
        id: "exam",
        level: d <= 5 ? "warning" : "info",
        kind: "exam",
        text: pick(
          {
            ru: `Через ${d} дн. начинается сессия: первый экзамен — «${next.courseName}», ${next.date.slice(8, 10)}.${next.date.slice(5, 7)} в ${next.start}. Составлю план подготовки по свободным окнам в расписании.`,
            kk: `${d} күннен кейін сессия басталады: бірінші емтихан — «${next.courseName}», ${next.date.slice(8, 10)}.${next.date.slice(5, 7)}, ${next.start}. Кестедегі бос уақыт бойынша дайындық жоспарын құрамын.`,
            en: `Exams start in ${d} days: first is “${next.courseName}” on ${next.date.slice(8, 10)}.${next.date.slice(5, 7)} at ${next.start}. I can build a study plan around your free time.`,
          },
          locale,
        ),
        action: { label: pick({ ru: "Подготовь меня к сессии", kk: "Сессияға дайында", en: "Prepare me for exams" }, locale), href: "/planner" },
      });
    }
  }

  // 5. Оплата: платёж в ближайшие 10 дней
  if (finance && finance.paymentType === "paid" && finance.debt > 0 && finance.nextDueDate) {
    const d = daysUntil(finance.nextDueDate, today);
    if (d <= 10) {
      out.push({
        id: "finance",
        level: d <= 3 ? "warning" : "info",
        kind: "finance",
        text: pick(
          {
            ru: `Через ${Math.max(0, d)} дн. срок оплаты обучения — остаток ${new Intl.NumberFormat("ru-RU").format(finance.debt)} ₸.`,
            kk: `${Math.max(0, d)} күннен кейін оқу ақысын төлеу мерзімі — қалдық ${new Intl.NumberFormat("ru-RU").format(finance.debt)} ₸.`,
            en: `Tuition payment is due in ${Math.max(0, d)} days — ${new Intl.NumberFormat("en-US").format(finance.debt)} ₸ left.`,
          },
          locale,
        ),
        action: { label: pick({ ru: "Подробнее", kk: "Толығырақ", en: "Details" }, locale), query: pick({ ru: "Сколько мне осталось оплатить?", kk: "Қанша төлеуім керек?", en: "How much do I still owe?" }, locale) },
      });
    }
  }

  const order: Record<InsightLevel, number> = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]).slice(0, 4);
}
