/**
 * Центральная конфигурация приложения. Все значения берутся из переменных окружения
 * (.env.local локально, Environment Variables — на Vercel/сервере).
 * Секреты используются только на сервере и никогда не попадают в браузер.
 */

export type DataProviderName = "demo" | "postgres" | "rest";

function list(value: string | undefined, fallback: string[]): string[] {
  if (!value) return fallback;
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function int(value: string | undefined, fallback: number): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? n : fallback;
}

export const config = {
  get allowedEmailDomains(): string[] {
    return list(process.env.ALLOWED_EMAIL_DOMAINS, ["ku.edu.kz", "cku.edu.kz"]).map((d) =>
      d.toLowerCase().replace(/^@/, ""),
    );
  },
  get sessionHours(): number {
    return int(process.env.SESSION_HOURS, 12);
  },
  get dataProvider(): DataProviderName {
    const v = (process.env.DATA_PROVIDER ?? "demo").toLowerCase();
    return v === "postgres" || v === "rest" ? v : "demo";
  },
  get isDemo(): boolean {
    // DEMO_DATA=true — в PostgreSQL лежат вымышленные данные из db:seed, интерфейс это честно помечает
    return this.dataProvider === "demo" || (process.env.DEMO_DATA ?? "").toLowerCase() === "true";
  },
  // --- PostgreSQL (прямое подключение к БД / read-only реплике университета) ---
  get databaseUrl(): string | undefined {
    return process.env.DATABASE_URL;
  },
  get databaseSsl(): boolean {
    return (process.env.DATABASE_SSL ?? "false").toLowerCase() === "true";
  },
  get dbSchema(): string {
    const s = process.env.DB_SCHEMA ?? "campus";
    if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw new Error("DB_SCHEMA содержит недопустимые символы");
    return s;
  },
  // --- REST API шлюз университета (если прямого доступа к БД нет) ---
  get universityApiUrl(): string | undefined {
    return process.env.UNIVERSITY_API_URL?.replace(/\/$/, "");
  },
  get universityApiToken(): string | undefined {
    return process.env.UNIVERSITY_API_TOKEN;
  },
  // --- Moodle Web Services (необязательно: задания берутся напрямую из Moodle) ---
  get moodleUrl(): string | undefined {
    return process.env.MOODLE_URL?.replace(/\/$/, "");
  },
  get moodleToken(): string | undefined {
    return process.env.MOODLE_TOKEN;
  },
  // --- Gemini ---
  get geminiApiKey(): string | undefined {
    return process.env.GEMINI_API_KEY;
  },
  get geminiApiBase(): string {
    return (process.env.GEMINI_API_BASE ?? "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, "");
  },
  get geminiModel(): string {
    return process.env.GEMINI_MODEL ?? "gemini-3.5-flash";
  },
  get geminiNluModel(): string {
    return process.env.GEMINI_NLU_MODEL ?? "gemini-flash-lite-latest";
  },
  get geminiFallbackModels(): string[] {
    return list(process.env.GEMINI_FALLBACK_MODELS, [
      "gemini-flash-lite-latest",
      "gemini-flash-latest",
      "gemini-3.1-flash-lite",
    ]);
  },
  /** Уровень «размышлений» Gemini 3: minimal (быстрее всего) | low | medium | high; off — не передавать. */
  get geminiThinkingLevel(): string | null {
    const v = (process.env.GEMINI_THINKING_LEVEL ?? "minimal").trim().toLowerCase();
    return v === "" || v === "off" || v === "none" ? null : v;
  },
  // --- Кампус ---
  get timezone(): string {
    return process.env.CAMPUS_TIMEZONE ?? "Asia/Almaty";
  },
  get semesterStart(): string {
    return process.env.SEMESTER_START ?? "2026-09-01";
  },
  /** Сколько академических часов (уроков) в одной паре: пропуск пары = столько пропусков. */
  get hoursPerPair(): number {
    return Math.max(1, int(process.env.HOURS_PER_PAIR, 2));
  },
  /** Сколько неуважительных пропусков (уроков) допускается за семестр по всем дисциплинам вместе. */
  get semesterAbsenceLimit(): number {
    return Math.max(1, int(process.env.SEMESTER_ABSENCE_LIMIT, 40));
  },
  get absenceLimitPercent(): number {
    return int(process.env.ABSENCE_LIMIT_PERCENT, 20);
  },
  get chatRateLimitPerMinute(): number {
    return int(process.env.CHAT_RATE_LIMIT_PER_MINUTE, 20);
  },
};
