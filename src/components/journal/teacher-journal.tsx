"use client";

import { ArrowLeft, NotebookPen } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { useI18n } from "@/lib/i18n/provider";
import { GradesTab } from "./grades-tab";
import { LessonsTab } from "./lessons-tab";

export function TeacherJournal() {
  const { t } = useI18n();
  const j = t.journal;
  const [tab, setTab] = useState<"grades" | "lessons">("grades");

  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[15%] h-[520px] w-[520px] animate-aurora rounded-full bg-emerald-300/20 blur-[110px] dark:bg-emerald-500/10" />
        <div className="absolute -right-[10%] top-[30%] h-[420px] w-[420px] animate-aurora-slow rounded-full bg-indigo-400/25 blur-[110px] dark:bg-indigo-600/20" />
        <div className="bg-grid absolute inset-0" />
      </div>
      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/60 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/50 sm:px-6">
        <Link href="/chat" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t.gpa.back}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle={j.title} />
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-4">
          <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/30">
            <NotebookPen className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{j.title}</h1>
            <p className="mt-1 text-[14px] leading-snug text-slate-600 dark:text-slate-400">{j.intro}</p>
          </div>
        </div>

        <div className="mt-6 inline-flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
          {(["grades", "lessons"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              aria-pressed={tab === k}
              className={`h-9 rounded-lg px-4 text-[14px] font-semibold transition ${tab === k ? "bg-white text-slate-900 shadow dark:bg-slate-800 dark:text-white" : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}
            >
              {k === "grades" ? j.tabGrades : j.tabLessons}
            </button>
          ))}
        </div>

        {tab === "grades" ? <GradesTab /> : <LessonsTab />}
      </main>
    </div>
  );
}
