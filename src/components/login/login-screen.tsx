"use client";

import { motion } from "framer-motion";
import { ArrowRight, Database, Eye, EyeOff, LoaderCircle, Lock, Mail, MessageSquareText, Brain } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Brand, BrandMark } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { useI18n } from "@/lib/i18n/provider";

type ErrorKey = keyof ReturnType<typeof useI18n>["t"]["login"]["errors"];

const DEMO_ACCOUNTS = [
  { email: "student@ku.edu.kz", role: "student" as const },
  { email: "teacher@ku.edu.kz", role: "teacher" as const },
];
const DEMO_PASSWORD = "Demo2026!";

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
      router.replace("/chat");
      router.refresh();
    } catch {
      setError({ key: "network" });
      setLoading(false);
    }
  }

  const errorText = error ? fmt(t.login.errors[error.key], { domains: domainList, sec: error.sec ?? 60 }) : null;
  const pipelineIcons = [Brain, Database, MessageSquareText];

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Левая панель — концепция проекта */}
      <section className="relative hidden overflow-hidden bg-slate-950 text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-indigo-600/25 blur-3xl"
        />
        <div aria-hidden className="pointer-events-none absolute -bottom-48 right-[-120px] h-[460px] w-[460px] rounded-full bg-sky-500/10 blur-3xl" />
        <div className="relative">
          <Brand subtitle={t.meta.university} />
        </div>

        <div className="relative max-w-xl">
          <span className="inline-flex items-center rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-indigo-300 ring-1 ring-inset ring-indigo-400/20">
            {t.login.badge}
          </span>
          <h1 className="mt-6 text-4xl font-semibold leading-[1.1] tracking-tight xl:text-5xl">{t.login.heroTitle}</h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-300">{t.login.heroText}</p>

          <ol className="mt-10 grid gap-3">
            {t.login.pipeline.map((step, i) => {
              const Icon = pipelineIcons[i];
              return (
                <li key={step} className="flex items-center gap-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <span className="font-mono text-sm font-semibold text-indigo-300">0{i + 1}</span>
                  <Icon className="h-5 w-5 text-slate-400" aria-hidden />
                  <span className="text-[15px] text-slate-200">{step}</span>
                </li>
              );
            })}
          </ol>
        </div>

        <dl className="relative grid grid-cols-3 gap-6 border-t border-white/10 pt-8">
          {t.login.stats.map((s) => (
            <div key={s.label}>
              <dt className="sr-only">{s.label}</dt>
              <dd className="text-2xl font-semibold tracking-tight text-white">{s.value}</dd>
              <dd className="mt-1 text-sm text-slate-400">{s.label}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Правая панель — форма входа */}
      <section className="flex flex-col px-5 pb-8 pt-5 sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <BrandMark size={36} />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="w-full max-w-[400px]"
          >
            <div className="mb-8">
              <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400 lg:hidden">{t.meta.university}</p>
              <h2 className="mt-1 text-[28px] font-semibold tracking-tight">{t.login.title}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{t.login.subtitle}</p>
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
                    className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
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
                className="group inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-[15px] font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-80"
              >
                {loading ? <LoaderCircle className="h-5 w-5 animate-spin" /> : null}
                {loading ? t.login.submitting : t.login.submit}
                {!loading ? <ArrowRight className="h-[18px] w-[18px] transition group-hover:translate-x-0.5" /> : null}
              </button>

              <p className="flex items-start gap-2 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                {t.login.secure}
              </p>
            </form>

            {demo ? (
              <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-400/20 dark:bg-amber-400/[0.06]">
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">{t.login.demoTitle}</p>
                <p className="mt-1 text-[13px] text-amber-800/90 dark:text-amber-200/80">
                  {t.login.demoText} <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[12px] dark:bg-amber-400/10">{DEMO_PASSWORD}</code>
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
                        <span className="block truncate font-mono text-xs text-slate-500 dark:text-slate-400">{a.email}</span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-amber-700 dark:text-amber-300">{t.login.useAccount}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </motion.div>
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-slate-500">{t.meta.universityFull}</p>
      </section>
    </div>
  );
}
