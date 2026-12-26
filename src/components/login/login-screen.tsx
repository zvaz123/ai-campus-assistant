"use client";

import { ArrowRight, Eye, EyeOff, GraduationCap, LoaderCircle, Lock, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { Crystal, Facets } from "@/components/crystal";
import { launchCrystal } from "@/components/crystal-flight";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { useI18n } from "@/lib/i18n/provider";

type ErrorKey = keyof ReturnType<typeof useI18n>["t"]["login"]["errors"];

const DEMO_ACCOUNTS = [
  { email: "student@ku.edu.kz", role: "student" as const },
  { email: "teacher@ku.edu.kz", role: "teacher" as const },
];
const DEMO_PASSWORD = "Demo2026!";

const AUTHORS = ["Степан Григорьев", "Роман Беев", "Влад Пахомов"];

/** Левая часть: три вопроса, на каждый кристалл поворачивается и показывает ответ. */
function Showcase({ entering }: { entering: boolean }) {
  const { t } = useI18n();
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const ask = t.login.asks[i];

  // вопросы сменяются сами, пока посетитель не выберет свой
  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((n) => (n + 1) % 3), 5000);
    return () => clearInterval(id);
  }, [auto]);

  return (
    <section
      onPointerEnter={() => setAuto(false)}
      onFocus={() => setAuto(false)}
      className="dark relative isolate flex flex-col overflow-hidden px-5 pb-10 pt-5 text-white [clip-path:polygon(0_0,100%_0,100%_calc(100%-28px),0_100%)] sm:px-10 lg:sticky lg:top-0 lg:h-dvh lg:min-h-[640px] lg:p-10 lg:pr-24 lg:[clip-path:polygon(0_0,100%_0,calc(100%-84px)_100%,0_100%)]"
    >
      <Facets className="-z-10" />
      <Crystal name="login" turn={i} speed={entering ? 8 : 1} className="absolute right-2 top-2 -z-10 h-36 w-28 sm:right-10 sm:h-72 sm:w-52 lg:bottom-[5vh] lg:right-[88px] lg:top-auto lg:h-[min(60vh,600px)] lg:w-[min(27vw,400px)]" />

      <Brand subtitle={t.meta.university} />

      <h1 className="mt-10 min-h-[4.2em] max-w-[14ch] text-balance text-hero font-extrabold lg:mt-[5vh]">
        <span className="block">{t.login.heroLead}</span>
        <span key={i} className="block animate-reveal text-indigo-300">
          {ask.q}
        </span>
      </h1>

      <div key={`a${i}`} className="mt-4 flex animate-reveal items-end gap-4 lg:mt-auto lg:block" aria-live={auto ? "off" : "polite"}>
        <p className="font-display text-numeral font-black tracking-tighter">{ask.value}</p>
        <p className="max-w-[17rem] pb-2 text-sm text-slate-200 lg:mt-5 lg:pb-0 lg:text-lg">{ask.note}</p>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
        {t.login.asks.map((a, n) => (
          <button
            key={a.tab}
            type="button"
            aria-pressed={n === i}
            onClick={() => {
              setAuto(false);
              setI(n);
            }}
            className={`min-h-11 border-b-2 text-sm font-semibold transition ${n === i ? "border-mint-300 text-white" : "border-transparent text-slate-300 hover:border-white/40 hover:text-white"}`}
          >
            {a.tab}
          </button>
        ))}
        <span className="text-xs text-slate-300">{t.login.sampleNote}</span>
      </div>
    </section>
  );
}

export function LoginScreen({ demo, domains }: { demo: boolean; domains: string[] }) {
  const { t, fmt } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ key: ErrorKey; sec?: number } | null>(null);

  const domainList = domains.map((d) => `@${d}`).join(", ");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const value = email.trim().toLowerCase();
    if (!value || !password) return setError({ key: "missing_fields" });
    if (!domains.some((d) => value.endsWith(`@${d}`))) return setError({ key: "domain" });
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const key = (data.error as ErrorKey) in t.login.errors ? (data.error as ErrorKey) : "invalid";
        setError({ key, sec: data.retryAfter });
        setLoading(false);
        return;
      }
      // возвращаемся туда, откуда пришли (например, на QR-отметку); только внутренние пути
      const next = new URLSearchParams(window.location.search).get("next");
      const to = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/chat";
      if (to === "/chat") launchCrystal();
      router.replace(to);
      router.refresh();
    } catch {
      setError({ key: "network" });
      setLoading(false);
    }
  }

  const errorText = error ? fmt(t.login.errors[error.key], { domains: domainList, sec: error.sec ?? 60 }) : null;

  return (
    <div className="stone min-h-dvh bg-white dark:bg-[#060b18] lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(430px,1fr)]">
      <Showcase entering={loading} />

      {/* Правая панель — форма входа */}
      <section className="flex flex-col px-5 pb-8 pt-5 sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center py-6">
          <div className="w-full max-w-[400px]">
            <div className="mb-8">
              <h2 className="font-display text-3xl font-bold tracking-tight">{t.login.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{t.login.subtitle}</p>
            </div>

            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t.login.email}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden />
                  <input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.login.emailPlaceholder}
                    className="h-12 w-full rounded-lg border border-slate-300 bg-white pl-11 pr-3 text-base outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t.login.password}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden />
                  <input
                    id="password"
                    type={show ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.login.passwordPlaceholder}
                    className="h-12 w-full rounded-lg border border-slate-300 bg-white pl-11 pr-12 text-base outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900 dark:placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    aria-label={show ? t.login.hide : t.login.show}
                  >
                    {show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                  </button>
                </div>
              </div>

              {errorText ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
                  {errorText}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="group inline-flex h-12 w-full items-center justify-center gap-2 facet rounded-lg px-4 text-base font-semibold text-white transition hover:brightness-110 disabled:cursor-wait disabled:opacity-80"
              >
                {loading ? <LoaderCircle className="h-5 w-5 animate-spin" /> : null}
                <span key={loading ? "wait" : "go"}>{loading ? t.login.submitting : t.login.submit}</span>
                {!loading ? <ArrowRight className="h-[18px] w-[18px] transition group-hover:translate-x-0.5" /> : null}
              </button>

              <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                {t.login.secure}
              </p>
            </form>

            {demo ? (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-400/20 dark:bg-amber-400/[0.06]">
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">{t.login.demoTitle}</p>
                <p className="mt-1 text-xs text-amber-800/90 dark:text-amber-200/80">
                  {t.login.demoText} <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs dark:bg-amber-400/10">{DEMO_PASSWORD}</code>
                </p>
                <div className="mt-3 grid gap-2">
                  {DEMO_ACCOUNTS.map((a) => (
                    <button
                      key={a.email}
                      type="button"
                      onClick={() => {
                        setEmail(a.email);
                        setPassword(DEMO_PASSWORD);
                        setError(null);
                      }}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-amber-200/80 bg-white/70 px-3 text-left text-sm transition hover:bg-white dark:border-amber-400/15 dark:bg-slate-950/40 dark:hover:bg-slate-950/70"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium text-slate-800 dark:text-slate-100">{a.role === "student" ? t.common.student : t.common.teacher}</span>
                        <span className="block truncate font-mono text-xs text-slate-600 dark:text-slate-400">{a.email}</span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-amber-700 dark:text-amber-300">{t.login.useAccount}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-2.5 text-xs text-amber-800 dark:text-amber-200/80">{t.qr.demoAccounts}</p>
              </div>
            ) : null}
          </div>
        </div>

        <a
          href="/admission"
          className="mx-auto flex w-full max-w-[400px] items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200 dark:hover:bg-indigo-500/20"
        >
          <GraduationCap className="h-5 w-5" aria-hidden /> {t.login.applicants} <ArrowRight className="h-4 w-4" />
        </a>

        <div className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
          <p>
            {t.login.authors}: {AUTHORS.join(", ")}
          </p>
          <p className="mt-1">{t.meta.universityFull}</p>
        </div>
      </section>
    </div>
  );
}
