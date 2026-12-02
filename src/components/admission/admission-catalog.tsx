"use client";

import { motion } from "framer-motion";
import { ArrowLeft, Building2, FileText, GraduationCap, MapPin, Phone, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  ADMISSION_DOCS,
  BUILDINGS,
  DORMITORIES,
  ENT_INFO,
  fmtTenge,
  pairKey,
  PROGRAM_GROUPS,
  PROGRAMS,
  SKU_INFO,
  SKU_SOURCES,
  subjectPairs,
  type Program,
  type ProgramGroup,
} from "@/lib/university/sku-data";

type Chance = "grant" | "rural" | "paid" | "below" | null;

/** Сравнение балла абитуриента с прошлогодними цифрами — ориентир, а не прогноз. */
function chanceOf(g: ProgramGroup, score: number | null): Chance {
  if (score === null) return null;
  if (g.grant && score >= g.grant[0]) return "grant";
  if (g.rural && score >= g.rural[0]) return "rural";
  if (score >= (g.threshold ?? 50)) return "paid";
  return "below";
}

const CHANCE: Record<Exclude<Chance, null>, { label: string; cls: string }> = {
  grant: { label: "Выше проходного на грант 2025", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200" },
  rural: { label: "Проходил бы по сельской квоте 2025", cls: "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-200" },
  paid: { label: "Выше порога — можно на платное", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200" },
  below: { label: "Ниже порогового балла", cls: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200" },
};

function ProgramCard({ p, score }: { p: Program; score: number | null }) {
  const g = PROGRAM_GROUPS[p.group];
  const chance = chanceOf(g, score);
  return (
    <li className="flex flex-col rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-900/60">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[12px] font-semibold text-indigo-600 dark:text-indigo-300">
            {p.code} · {g.code} {g.name}
          </p>
          <h3 className="mt-1 text-[16px] font-bold leading-snug">{p.name}</h3>
        </div>
        <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-[13px] font-bold tabular-nums dark:bg-white/5">{fmtTenge(p.price)}</span>
      </div>
      <p className="mt-2 text-[13px] text-slate-600 dark:text-slate-300">
        <span className="font-semibold">ЕНТ:</span> {g.subjects.join(" + ")}
        {p.college ? <span className="block text-slate-500 dark:text-slate-400">После колледжа: {p.college.join(" + ")}</span> : null}
      </p>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
        <div className="rounded-xl bg-slate-50 p-2 dark:bg-white/5">
          <dt className="text-slate-500">Грант 2025</dt>
          <dd className="text-[15px] font-bold tabular-nums">{g.grant ? g.grant[0] : "—"}</dd>
          {g.grant ? <dd className="text-slate-400">{g.grant[1]} мест</dd> : null}
        </div>
        <div className="rounded-xl bg-slate-50 p-2 dark:bg-white/5">
          <dt className="text-slate-500">Сельская квота</dt>
          <dd className="text-[15px] font-bold tabular-nums">{g.rural ? g.rural[0] : "—"}</dd>
          {g.rural ? <dd className="text-slate-400">{g.rural[1]} мест</dd> : null}
        </div>
        <div className="rounded-xl bg-slate-50 p-2 dark:bg-white/5">
          <dt className="text-slate-500">Порог</dt>
          <dd className="text-[15px] font-bold tabular-nums">{g.threshold ?? "—"}</dd>
          {g.thresholdShort ? <dd className="text-slate-400">колледж: {g.thresholdShort}</dd> : null}
        </div>
      </dl>
      {chance ? <p className={`mt-3 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold ${CHANCE[chance].cls}`}>{CHANCE[chance].label}</p> : null}
    </li>
  );
}

export function AdmissionCatalog() {
  const [q, setQ] = useState("");
  const [pair, setPair] = useState("");
  const [area, setArea] = useState("");
  const [scoreRaw, setScoreRaw] = useState("");
  const pairs = useMemo(subjectPairs, []);
  const areas = useMemo(() => [...new Set(PROGRAMS.map((p) => p.area))], []);
  const score = scoreRaw ? Math.min(140, Number(scoreRaw)) : null;

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return PROGRAMS.filter((p) => {
      const g = PROGRAM_GROUPS[p.group];
      if (pair && pairKey(g.subjects) !== pair) return false;
      if (area && p.area !== area) return false;
      if (needle && !`${p.code} ${p.name} ${g.code} ${g.name} ${g.subjects.join(" ")}`.toLowerCase().includes(needle)) return false;
      return true;
    }).sort((a, b) => {
      if (score === null) return 0;
      const rank = (p: Program) => ["grant", "rural", "paid", "below"].indexOf(chanceOf(PROGRAM_GROUPS[p.group], score) ?? "below");
      return rank(a) - rank(b);
    });
  }, [q, pair, area, score]);

  const field = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[14px] outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900";

  return (
    <div className="relative isolate min-h-dvh bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[10%] h-[480px] w-[480px] animate-aurora rounded-full bg-indigo-300/20 blur-[110px] dark:bg-indigo-500/10" />
        <div className="absolute -right-[10%] top-[30%] h-[420px] w-[420px] animate-aurora-slow rounded-full bg-mint-300/20 blur-[110px] dark:bg-mint-500/10" />
      </div>
      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/70 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/60 sm:px-6">
        <Link href="/login" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Вход</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle="Абитуриенту" />
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex items-center gap-4">
          <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-mint-500 text-white shadow-lg">
            <GraduationCap className="h-7 w-7" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Специальности СКУ им. М. Козыбаева</h1>
            <p className="mt-1 text-[14px] text-slate-600 dark:text-slate-400">
              {PROGRAMS.length} программ бакалавриата набора 2026–2027: предметы ЕНТ, проходные баллы на грант 2025 и стоимость. Введите свой балл — подскажем, куда вы проходили бы в прошлом году.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value.slice(0, 60))} placeholder="Поиск: IT, право, 6B06102…" className={`${field} pl-9`} />
          </label>
          <select value={pair} onChange={(e) => setPair(e.target.value)} className={field} aria-label="Предметы ЕНТ">
            <option value="">Все предметы ЕНТ</option>
            {pairs.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select value={area} onChange={(e) => setArea(e.target.value)} className={field} aria-label="Направление">
            <option value="">Все направления</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <input
            value={scoreRaw}
            onChange={(e) => setScoreRaw(e.target.value.replace(/\D/g, "").slice(0, 3))}
            inputMode="numeric"
            placeholder="Мой балл ЕНТ (из 140)"
            className={`${field} font-semibold`}
          />
        </div>

        <p className="mt-4 text-sm font-medium text-slate-500">Найдено: {list.length}</p>
        <motion.ul layout className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => (
            <ProgramCard key={p.code} p={p} score={score} />
          ))}
        </motion.ul>

        <section className="mt-10 grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Phone className="h-5 w-5 text-indigo-500" /> Приёмная комиссия
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
              {SKU_INFO.admission.address}
              <br />
              {SKU_INFO.admission.phones.join(", ")}
              <br />
              {SKU_INFO.admission.email} · {SKU_INFO.admission.hours}
              <br />
              Онлайн-подача: {SKU_INFO.admission.applyOnline}
            </p>
            <h3 className="mt-4 font-semibold">ЕНТ и сроки</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] text-slate-600 dark:text-slate-300">
              <li>{ENT_INFO.subjects}; максимум {ENT_INFO.maxScore}.</li>
              <li>{ENT_INFO.grantPeriod}; {ENT_INFO.paidPeriods}.</li>
              <li>{ENT_INFO.enrollment}.</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <FileText className="h-5 w-5 text-indigo-500" /> Документы для зачисления
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-slate-600 dark:text-slate-300">
              {ADMISSION_DOCS.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Building2 className="h-5 w-5 text-indigo-500" /> Общежития
            </h2>
            <ul className="mt-2 space-y-1 text-[13px] text-slate-600 dark:text-slate-300">
              {DORMITORIES.map((d) => (
                <li key={d.name} className="flex justify-between gap-2">
                  <span>{d.name}</span>
                  <span className="tabular-nums">
                    {d.places} мест · {fmtTenge(d.priceGrant)}/мес
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[12px] text-slate-500">Цена для обладателей гранта, 2023–2024; платно — 12 000 ₸/мес. Заявка — astra.ku.edu.kz.</p>
          </div>
        </section>

        <section className="mt-4 rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <MapPin className="h-5 w-5 text-indigo-500" /> Корпуса университета
          </h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {BUILDINGS.map((b) => (
              <li key={b.id} className="rounded-xl bg-slate-50 p-3 text-[13px] dark:bg-white/5">
                <p className="font-semibold">{b.name}</p>
                {b.address ? <p className="text-slate-500">{b.address}</p> : null}
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">{b.notes}</p>
              </li>
            ))}
          </ul>
        </section>

        <p className="mt-6 text-[12px] leading-relaxed text-slate-500">
          Источники: {SKU_SOURCES.programs}; {SKU_SOURCES.scores}. Проходные баллы прошлых лет — ориентир, а не гарантия: каждый год они меняются. Перед подачей документов сверьте данные на {SKU_INFO.site} и testcenter.kz. Значения
          (KZ), (KZ-US), (IP) в названиях — как на сайте университета.
        </p>
      </main>
    </div>
  );
}
