"use client";

import { motion } from "framer-motion";
import {
  ArrowLeft,
  Atom,
  Baby,
  Beef,
  BookOpen,
  BookOpenText,
  Bot,
  Brain,
  Building2,
  Calculator,
  CodeXml,
  Cog,
  Croissant,
  Dna,
  Dumbbell,
  Earth,
  Feather,
  FileText,
  FlaskConical,
  FlaskRound,
  GraduationCap,
  HardHat,
  HeartHandshake,
  Landmark,
  Languages,
  Laptop,
  type LucideIcon,
  MapPin,
  Megaphone,
  Mic,
  Microscope,
  Mountain,
  Music,
  Palette,
  PartyPopper,
  Phone,
  Pill,
  Plane,
  RadioTower,
  Recycle,
  Ruler,
  Scale,
  Search,
  Sigma,
  SmilePlus,
  Sprout,
  Stethoscope,
  Telescope,
  TestTubes,
  TrainFront,
  Trees,
  Wallet,
  Zap,
} from "lucide-react";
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

/** Иконка профессии для каждой группы программ. */
const GROUP_ICON: Record<string, LucideIcon> = {
  B001: Brain, B002: Baby, B003: BookOpen, B005: Dumbbell, B006: Music, B009: Sigma, B010: Atom, B011: CodeXml,
  B012: FlaskConical, B013: Microscope, B014: Earth, B015: Landmark, B016: BookOpenText, B017: BookOpenText, B018: Languages,
  B020: HeartHandshake, B031: Palette, B036: Languages, B037: Feather, B042: Mic, B045: Calculator, B046: Wallet, B047: Megaphone,
  B049: Scale, B050: Dna, B051: Recycle, B052: Mountain, B053: TestTubes, B054: Telescope, B057: Laptop, B059: RadioTower,
  B060: FlaskRound, B062: Zap, B063: Bot, B064: Cog, B065: TrainFront, B068: Croissant, B074: HardHat, B076: Ruler,
  B077: Sprout, B078: Beef, B079: Trees, B085: Pill, B086: Stethoscope, B087: SmilePlus, B091: Plane, B092: PartyPopper,
};

/** Цвет направления: шапка карточки, иконка и акценты. */
const AREA_STYLE: Record<string, { grad: string; text: string }> = {
  "Педагогические науки": { grad: "from-indigo-500 via-violet-500 to-fuchsia-500", text: "text-indigo-600 dark:text-indigo-300" },
  "Искусство и гуманитарные науки": { grad: "from-pink-500 via-rose-500 to-orange-400", text: "text-rose-600 dark:text-rose-300" },
  "Журналистика и информация": { grad: "from-orange-500 via-amber-500 to-yellow-400", text: "text-orange-600 dark:text-orange-300" },
  "Бизнес, управление и право": { grad: "from-amber-500 via-orange-500 to-red-500", text: "text-amber-700 dark:text-amber-300" },
  "Естественные науки, математика и статистика": { grad: "from-emerald-500 via-teal-500 to-cyan-500", text: "text-emerald-600 dark:text-emerald-300" },
  "Информационно-коммуникационные технологии": { grad: "from-sky-500 via-blue-500 to-indigo-600", text: "text-sky-600 dark:text-sky-300" },
  "Инженерные, обрабатывающие и строительные отрасли": { grad: "from-slate-600 via-cyan-700 to-cyan-500", text: "text-cyan-700 dark:text-cyan-300" },
  "Сельское хозяйство и биоресурсы": { grad: "from-lime-500 via-green-500 to-emerald-600", text: "text-green-700 dark:text-green-300" },
  Здравоохранение: { grad: "from-rose-500 via-red-500 to-pink-600", text: "text-red-600 dark:text-red-300" },
  Услуги: { grad: "from-teal-400 via-cyan-500 to-sky-500", text: "text-teal-600 dark:text-teal-300" },
};
const DEFAULT_STYLE = { grad: "from-indigo-500 to-mint-500", text: "text-indigo-600 dark:text-indigo-300" };

/** Название без пометок (KZ), (IP) — они показываются отдельными значками. */
const TAG_RE = /\s*\((KZ-US|KZ|IP)\)\s*$/;
const TAG_HINT: Record<string, string> = { "KZ-US": "KZ-US", KZ: "KZ", IP: "IP" };

function Stat({ label, value, sub }: { label: string; value?: number; sub?: string }) {
  return (
    <div className={`rounded-xl p-2 text-center ${value ? "bg-slate-50 dark:bg-white/5" : "bg-transparent ring-1 ring-inset ring-slate-200/70 dark:ring-white/10"}`}>
      <dt className="text-[11px] text-slate-500">{label}</dt>
      {value ? (
        <>
          <dd className="text-[17px] font-bold tabular-nums leading-tight">{value}</dd>
          {sub ? <dd className="text-[11px] text-slate-400">{sub}</dd> : null}
        </>
      ) : (
        <dd className="mt-1 text-[11px] text-slate-400">нет данных</dd>
      )}
    </div>
  );
}

function ProgramCard({ p, score, i }: { p: Program; score: number | null; i: number }) {
  const g = PROGRAM_GROUPS[p.group];
  const chance = chanceOf(g, score);
  const Icon = GROUP_ICON[g.code] ?? GraduationCap;
  const style = AREA_STYLE[p.area] ?? DEFAULT_STYLE;
  const tag = p.name.match(TAG_RE)?.[1];
  const title = p.name.replace(TAG_RE, "");
  return (
    <motion.li
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i, 12) * 0.03 }}
      whileHover={{ y: -4 }}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-md transition-shadow hover:shadow-xl hover:shadow-indigo-500/10 dark:border-white/10 dark:bg-slate-900/70"
    >
      {/* шапка: цвет направления + крупная иконка профессии */}
      <div className={`relative h-24 overflow-hidden bg-gradient-to-br ${style.grad}`}>
        <div aria-hidden className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:14px_14px]" />
        <Icon aria-hidden className="absolute -bottom-5 -right-3 h-28 w-28 rotate-[-12deg] text-white/25 transition-transform duration-500 group-hover:rotate-0 group-hover:scale-110" strokeWidth={1.5} />
        <div className="relative flex h-full items-start justify-between gap-2 p-3">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 text-white shadow-inner ring-1 ring-white/30 backdrop-blur-sm">
            <Icon className="h-6 w-6" />
          </span>
          <div className="flex flex-col items-end gap-1">
            <span className="rounded-lg bg-white/95 px-2 py-1 text-[13px] font-bold tabular-nums text-slate-900 shadow">{fmtTenge(p.price)}</span>
            {tag ? <span className="rounded-md bg-black/25 px-1.5 py-0.5 text-[11px] font-bold text-white">{TAG_HINT[tag]}</span> : null}
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className={`font-mono text-[11px] font-semibold ${style.text}`}>
          {p.code} · {g.code}
        </p>
        <h3 className="mt-0.5 text-[16px] font-bold leading-snug">{title}</h3>
        <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">{g.name}</p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {g.subjects.map((s, k) => (
            <span key={k} className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] font-medium text-slate-700 dark:bg-white/10 dark:text-slate-200">
              {s}
            </span>
          ))}
        </div>
        {p.college ? <p className="mt-2 text-[12px] leading-snug text-slate-500 dark:text-slate-400">После колледжа: {p.college.join(" + ")}</p> : null}

        <dl className="mt-auto grid grid-cols-3 gap-2 pt-4">
          <Stat label="Грант 2025" value={g.grant?.[0]} sub={g.grant ? `${g.grant[1]} мест` : undefined} />
          <Stat label="Сельская квота" value={g.rural?.[0]} sub={g.rural ? `${g.rural[1]} мест` : undefined} />
          <Stat label="Порог" value={g.threshold} sub={g.thresholdShort ? `колледж: ${g.thresholdShort}` : undefined} />
        </dl>
        {chance ? <p className={`mt-3 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold ${CHANCE[chance].cls}`}>{CHANCE[chance].label}</p> : null}
      </div>
    </motion.li>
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
        <div className="flex items-start gap-4 sm:items-center">
          <span className="hidden h-14 w-14 shrink-0 items-center justify-center sm:inline-flex rounded-2xl bg-gradient-to-br from-indigo-500 to-mint-500 text-white shadow-lg">
            <GraduationCap className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold leading-tight tracking-tight sm:text-3xl">Специальности СКУ им. М. Козыбаева</h1>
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
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p, i) => (
            <ProgramCard key={p.code} p={p} score={score} i={i} />
          ))}
        </ul>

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
