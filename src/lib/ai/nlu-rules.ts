/**
 * Экспертная система, этап NLU: детерминированное распознавание интента и сущностей
 * по словарям ключевых слов на казахском, русском и английском языках.
 */
import { matchesPattern, normalize } from "./text";
import type { Entities, Intent, NluResult } from "./types";

type Patterns = Partial<Record<Intent, [string, number][]>>;

const P: Patterns = {
  attendance: [
    ["пропуск", 3], ["пропуст", 3], ["пропущ", 3], ["посещаем", 3], ["прогул", 3], ["отсутств", 2], ["нб$", 3], ["н/б", 3],
    ["қалдыр", 3], ["қатыс", 3], ["жіберіп ал", 3], ["келмеген", 2],
    ["absence", 3], ["absent", 3], ["attendance", 3], ["missed", 2], ["skipped", 2],
  ],
  grades: [
    ["оценк", 3], ["балл", 2], ["рейтинг", 2], ["рк1", 3], ["рк2", 3], ["рк$", 2], ["gpa", 3], ["успеваем", 3],
    ["набрат", 3], ["прогноз", 3], ["калькулят", 3], ["на экзамен", 3], ["жина", 3], ["forecast", 3], ["calculator", 3], ["need on", 3],
    ["баға", 3], ["бағал", 3], ["үлгерім", 3], ["аб1", 3], ["аб2", 3],
    ["grade", 3], ["marks", 3], ["score", 2], ["rating", 2],
  ],
  schedule: [
    ["расписан", 3], ["какие пары", 3], ["пары на", 3], ["пары в", 2], ["пары завтра", 3], ["пары сегодня", 3], ["занятия на", 2],
    ["кесте", 3], ["сабақтар", 2], ["қандай сабақ", 2],
    ["schedule", 3], ["timetable", 3], ["classes on", 2], ["classes tomorrow", 3], ["classes today", 3],
  ],
  room_location: [
    ["где находит", 3], ["как пройти", 1], ["как найти", 1], ["как добраться", 1], ["где аудитор", 3], ["где кабинет", 3],
    ["этаж", 1], ["корпус", 1],
    ["қайда орналас", 3], ["қалай бар", 1], ["қалай табу", 1],
    ["where is room", 3], ["how to get", 1], ["how do i get", 1], ["located", 2], ["floor", 1],
  ],
  homework: [
    ["дз$", 3], ["домашн", 3], ["задани", 3], ["задач", 2], ["дедлайн", 3], ["сдать", 2], ["материал", 2], ["методич", 3],
    ["moodle", 2], ["мудл", 2], ["platonus", 2], ["платонус", 2], ["lms", 2],
    ["үй жұмыс", 3], ["тапсырма", 3], ["тапсыру", 2],
    ["homework", 3], ["assignment", 3], ["deadline", 3], ["due", 2], ["task", 2], ["materials", 2],
  ],
  finance: [
    ["задолжен", 3], ["долг", 3], ["баланс", 3], ["сколько мне плат", 3], ["сколько я долж", 3], ["мой платеж", 3],
    ["моя оплат", 3], ["я оплатил", 3], ["остаток", 2], ["осталось оплат", 3], ["осталось заплат", 3],
    ["қарыз", 3], ["берешек", 3], ["менің төлем", 3], ["қанша төле", 2],
    ["debt", 3], ["balance", 3], ["owe", 3], ["my payment", 3], ["outstanding", 3],
    ["сколько мне остал", 3], ["сколько осталось плат", 3], ["сколько надо заплат", 3], ["сколько нужно заплат", 3],
    ["have to pay", 3], ["left to pay", 3], ["need to pay", 3], ["remaining payment", 3], ["how much do i pay", 3],
    ["қанша қалды", 3], ["төлем қанша", 3], ["төлеуім керек", 3],
  ],
  admin_info: [
    ["академ", 3], ["справк", 3], ["перевод", 2], ["перевест", 2], ["восстанов", 3], ["отчисл", 3], ["стипенд", 3],
    ["оплат", 2], ["договор", 2], ["скидк", 3], ["льгот", 3], ["общежит", 3], ["летн", 2], ["пересдач", 3], ["пересдат", 3],
    ["апелляц", 3], ["fx$", 3], ["транскрипт", 3], ["регистратор", 2], ["заявлен", 2], ["правил", 2], ["регламент", 3],
    ["грант", 2], ["экзамен", 2], ["сесси", 2], ["военн", 2], ["кредит", 1], ["допуск", 2], ["отработ", 2],
    ["академиялық", 3], ["демалыс", 3], ["анықтама", 3], ["ауыстыр", 2], ["шәкіртақы", 3], ["жатақхана", 3], ["төлем", 2],
    ["қайта тапсыр", 3], ["емтихан", 2], ["ереже", 2],
    ["academic leave", 3], ["leave", 1], ["certificate", 3], ["transfer", 2], ["scholarship", 3], ["dorm", 3], ["tuition", 3],
    ["fee", 2], ["retake", 3], ["appeal", 3], ["transcript", 3], ["exam", 2], ["grant", 2], ["policy", 2], ["rules", 2],
  ],
  greeting: [
    ["привет", 2], ["здравств", 2], ["добрый день", 2], ["добрый вечер", 2], ["доброе утро", 2], ["салем", 2], ["сәлем", 2],
    ["сәлеметсіз", 2], ["армысыз", 2], ["hello", 2], ["hi$", 2], ["hey$", 2], ["good morning", 2],
    ["спасибо", 2], ["благодар", 2], ["рахмет", 2], ["рақмет", 2], ["thank", 2], ["thanks", 2],
  ],
  study_plan: [
    ["подготов", 4], ["план подготов", 5], ["к сесси", 3], ["к экзамен", 3], ["расписание экзамен", 4], ["когда экзамен", 4], ["когда сесси", 4],
    ["дайында", 4], ["емтихан кестес", 4], ["емтихан қашан", 4],
    ["prepare", 4], ["study plan", 5], ["exam schedule", 4], ["when are my exams", 4],
  ],
  help: [
    ["что ты умеешь", 3], ["что умеешь", 3], ["помощь", 2], ["как пользоват", 2], ["не істей аласың", 3], ["көмек", 2],
    ["help", 2], ["what can you do", 3], ["помоги", 2], ["помогите", 2], ["көмектес", 2], ["что ты можешь", 3],
  ],
};

const NOW_WORDS = ["сейчас", "текущ", "следующ", "қазір", "келесі", "now$", "next", "current", "right now"];
const CLASS_WORDS = ["пара", "пары", "занят", "урок", "лекци", "сабақ", "class", "lesson", "lecture"];
const WHERE_WORDS = ["где", "куда", "қайда", "where", "как пройти", "how to get"];
const PERSONAL = ["мой", "моя", "мое", "мне", "у меня", "я$", "менің", "маған", "my$", "i$", "me$"];
/** Вопросы абитуриента («сколько баллов нужно на IT?») — это не личные оценки студента, а база знаний. */
const ADMISSION = ["поступ", "проходн", "ент$", "ұбт", "unt$", "абитуриент", "талапкер", "специальност", "мамандық", "нужно на", "нужен на", "надо на", "баллов на", "балл на", "стоит обучение", "стоимость обучения", "грант на", "грант"];
const REMAINING = ["осталось", "остаток", "қалды", "қалдық", "left to pay", "remaining", "outstanding"];

const DAY_PATTERNS: [string, string[]][] = [
  ["day_after_tomorrow", ["послезавтра", "бүрсігүні", "day after tomorrow"]],
  ["tomorrow", ["завтра", "ертең", "tomorrow"]],
  ["today", ["сегодня", "бүгін", "today", "tonight"]],
  ["yesterday", ["вчера", "кеше", "yesterday"]],
  ["monday", ["понедельник", "пн$", "дүйсенбі", "monday"]],
  ["tuesday", ["вторник", "вт$", "сейсенбі", "tuesday"]],
  ["wednesday", ["среда", "среду", "ср$", "сәрсенбі", "wednesday"]],
  ["thursday", ["четверг", "чт$", "бейсенбі", "thursday"]],
  ["friday", ["пятниц", "пт$", "жұма", "friday"]],
  ["saturday", ["суббот", "сб$", "сенбі", "saturday"]],
  ["sunday", ["воскресен", "жексенбі", "sunday"]],
];

const PLACE_KEYWORDS: [string, string[]][] = [
  ["библиотека", ["библиотек", "кітапхана", "library"]],
  ["регистратор", ["регистратор", "тіркеу кеңсе", "registrar"]],
  ["деканат", ["деканат", "dean"]],
  ["бухгалтерия", ["бухгалтер", "accounting"]],
  ["медпункт", ["медпункт", "медицин", "дәрігер", "medical", "nurse"]],
  ["столовая", ["столов", "буфет", "асхана", "canteen", "cafeteria"]],
  ["спортзал", ["спортзал", "спорткомплекс", "gym"]],
  ["приёмная комиссия", ["приемн", "приёмн", "қабылдау комисс", "admission office"]],
  ["военная кафедра", ["военн", "әскери кафедр", "military department"]],
  ["общежитие", ["общежит", "общаг", "жатақхана", "dormitor", "dorm"]],
  ["бассейн", ["бассейн", "жүзу", "swimming pool"]],
  ["кофейня", ["кофейн", "кофе", "пекарн", "coffee"]],
  ["департамент", ["департамент по работе", "заселени"]],
  ["профилакторий", ["профилактор"]],
  ["улк", ["улк", "учебно-лаборатор", "лабораторный комплекс", "лабораторный корпус"]],
];

const COURSE_ALIASES: [string, string[]][] = [
  ["матем", ["матан", "math", "математ", "алгебр"]],
  ["физик", ["physics", "физик"]],
  ["python", ["питон", "python", "програм", "programming", "бағдарлам"]],
  ["програм", ["питон", "python", "програм", "programming", "бағдарлам"]],
  ["данн", ["бд$", "база данных", "базы данных", "баз данных", "database", "db$", "sql", "дерекқор"]],
  ["англ", ["english", "англ", "ағылшын"]],
  ["казах", ["kazakh", "казах", "қазақ тіл"]],
  ["истор", ["history", "истор", "тарих"]],
  ["физическ", ["физкульт", "физра", "pe$", "дене шынықтыру", "sport"]],
];

export function extractDay(text: string): string | null {
  const n = normalize(text);
  const iso = n.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  for (const [key, pats] of DAY_PATTERNS) if (pats.some((p) => matchesPattern(n, p))) return key;
  return null;
}

export function extractRoom(text: string): string | null {
  const n = normalize(text);
  const m =
    n.match(/(?:ауд\p{L}*|каб\p{L}*|room|кабинет|аудитория|№)\s*№?\s*(\d{2,4}[а-яa-z]?)/u) ??
    n.match(/(\d{2,4}[а-яa-z]?)\s*(?:ауд\p{L}*|каб\p{L}*|бөлме)/u);
  if (m) return m[1];
  // «где корпус 6», «6-й корпус», «№6 ғимарат»
  const b =
    n.match(/(?:корпус\p{L}*|ғимарат\p{L}*|building)\s*№?\s*(\d{1,2})(?!\d)/u) ??
    n.match(/(?:^|\s)№?(\d{1,2})\s*(?:-?\s*(?:й|ый|ой|ші|шы))?\s*(?:корпус|ғимарат|building)/u);
  if (b) return `корпус ${b[1]}`;
  for (const [place, pats] of PLACE_KEYWORDS) if (pats.some((p) => matchesPattern(n, p))) return place;
  return null;
}

export function matchCourse(text: string, courseNames: string[]): string | null {
  const n = normalize(text);
  let best: { name: string; score: number } | null = null;
  for (const name of courseNames) {
    const lname = normalize(name);
    let score = 0;
    for (const word of lname.split(" ").filter((w) => w.length >= 4)) {
      if (matchesPattern(n, word.slice(0, 5))) score += 2;
    }
    for (const [key, aliases] of COURSE_ALIASES) {
      if (lname.includes(key) && aliases.some((a) => matchesPattern(n, a))) score += 3;
    }
    if (score > 0 && (!best || score > best.score)) best = { name, score };
  }
  return best?.name ?? null;
}

const PRIORITY: Intent[] = [
  "study_plan",
  "current_class",
  "schedule",
  "room_location",
  "attendance",
  "grades",
  "homework",
  "finance",
  "admin_info",
];

export function classifyRules(text: string, courseNames: string[], lastIntent?: Intent | null): NluResult {
  const n = normalize(text);
  const scores = new Map<Intent, number>();
  const matched: string[] = [];
  const add = (intent: Intent, w: number, label: string) => {
    scores.set(intent, (scores.get(intent) ?? 0) + w);
    matched.push(label);
  };

  for (const [intent, pats] of Object.entries(P) as [Intent, [string, number][]][]) {
    for (const [p, w] of pats) if (matchesPattern(n, p)) add(intent, w, p.replace(/\$$/, ""));
  }

  const entities: Entities = {
    day: extractDay(text),
    room: extractRoom(text),
    course: matchCourse(text, courseNames),
  };

  const hasNow = NOW_WORDS.some((w) => matchesPattern(n, w));
  const hasClass = CLASS_WORDS.some((w) => matchesPattern(n, w));
  const hasWhere = WHERE_WORDS.some((w) => matchesPattern(n, w));

  if (hasClass && hasNow) add("current_class", 4, "now+class");
  if (hasClass && hasWhere && !entities.room && !entities.day) add("current_class", 3, "where+class");
  if (hasClass && entities.day) add("schedule", 3, `class+${entities.day}`);
  if (entities.room && hasWhere) add("room_location", 4, `where+${entities.room}`);
  else if (entities.room && /^\d/.test(entities.room)) add("room_location", 2, `room ${entities.room}`);
  // «Как оплатить обучение?» — регламент (admin_info); «Сколько осталось / төлем қанша қалды?» — личные данные (finance).
  const asksRemaining = REMAINING.some((w) => matchesPattern(n, w));
  if (scores.get("finance") && !asksRemaining && !PERSONAL.some((w) => matchesPattern(n, w)) && (scores.get("admin_info") ?? 0) > 0) {
    scores.set("finance", 0);
  }

  if (ADMISSION.some((w) => matchesPattern(n, w)) && !PERSONAL.some((w) => matchesPattern(n, w))) {
    for (const i of ["grades", "finance", "attendance"] as Intent[]) scores.set(i, 0);
    matched.push("admission→knowledge");
  }

  let intent: Intent = "general";
  let top = 0;
  for (const candidate of PRIORITY) {
    const s = scores.get(candidate) ?? 0;
    if (s > top) {
      top = s;
      intent = candidate;
    }
  }
  if (top === 0) {
    if ((scores.get("help") ?? 0) > 0) intent = "help";
    else if ((scores.get("greeting") ?? 0) > 0 && n.split(" ").length <= 5) intent = "greeting";
    // Уточняющий вопрос («а завтра?», «а по физике?») — наследуем предыдущий интент
    else if (lastIntent && (entities.day || entities.course) && lastIntent !== "general" && lastIntent !== "admin_info") {
      intent = lastIntent === "current_class" && entities.day ? "schedule" : lastIntent;
      matched.push(`follow-up:${lastIntent}`);
    }
  }

  return {
    intent,
    entities,
    confidence: top === 0 ? 0.3 : Math.min(1, 0.5 + top / 10),
    searchQuery: text,
    method: "rules",
    matched,
  };
}

const THANKS = ["спасибо", "благодар", "рахмет", "рақмет", "thank"];
/** «Спасибо» / «Рахмет» / «Thanks» — отвечаем вежливо, а не приветствием. */
export function isThanks(text: string): boolean {
  const n = normalize(text);
  return THANKS.some((w) => matchesPattern(n, w));
}
