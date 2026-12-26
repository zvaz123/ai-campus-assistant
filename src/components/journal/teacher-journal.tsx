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
    <div className="relative isolate min-h-dvh overflow-hidden stone bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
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
          <span className="gem inline-flex h-16 w-16 shrink-0 items-center justify-center text-white">
            <NotebookPen className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-3xl font-bold sm:text-4xl">{j.title}</h1>
            <p className="mt-1 text-sm leading-snug text-slate-600 dark:text-slate-400">{j.intro}</p>
          </div>
        </div>

        <div className="mt-6 inline-flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
          {(["grades", "lessons"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              aria-pressed={tab === k}
              className={`h-9 rounded-lg px-4 text-sm font-semibold transition ${tab === k ? "bg-white text-slate-900 shadow dark:bg-slate-800 dark:text-white" : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"}`}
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
