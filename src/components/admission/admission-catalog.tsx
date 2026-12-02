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
  Heart,
  Info,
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
import { useEffect, useMemo, useState } from "react";
import { Brand } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  BUILDINGS,
  DORMITORIES,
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
import { ADMISSION_DICT, trArea, trSubject, type AdmissionDict } from "@/lib/i18n/admission";
import { fmt } from "@/lib/i18n/dictionaries";
import { useI18n } from "@/lib/i18n/provider";

/** Словарь страницы на текущем языке интерфейса. */
function useAdm(): AdmissionDict {
  return ADMISSION_DICT[useI18n().locale];
}

type Chance = "grant" | "rural" | "paid" | "below" | null;

/** Сравнение балла абитуриента с прошлогодними цифрами — ориентир, а не прогноз. */
function chanceOf(g: ProgramGroup, score: number | null): Chance {
  if (score === null) return null;
  if (g.grant && score >= g.grant[0]) return "grant";
  if (g.rural && score >= g.rural[0]) return "rural";
  if (score >= (g.threshold ?? 50)) return "paid";
  return "below";
}

const CHANCE: Record<Exclude<Chance, null>, { cls: string }> = {
  grant: { cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200" },
  rural: { cls: "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-200" },
  paid: { cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200" },
  below: { cls: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200" },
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

/** Пометка (KZ / KZ-US / IP) с подсказкой по наведению или касанию. */
function TagHint({ tag }: { tag: "KZ-US" | "KZ" | "IP" }) {
  const d = useAdm();
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-expanded={open}
        aria-label={fmt(d.tagWhat, { tag })}
        className="inline-flex items-center gap-1 rounded-md bg-slate-900/80 px-1.5 py-0.5 font-sans text-[11px] font-bold text-white dark:bg-white/15"
      >
        {tag} <Info className="h-3 w-3" />
      </button>
      {open ? (
        <span role="tooltip" className="absolute left-0 top-full z-20 mt-1.5 w-64 rounded-xl bg-slate-900 p-2.5 font-sans text-[12px] font-normal leading-snug text-white shadow-xl ring-1 ring-black/5 dark:bg-slate-700 dark:ring-white/20">
          {d.tags[tag]}
        </span>
      ) : null}
    </span>
  );
}

/** Название группы показываем, только если оно не повторяет название программы. */
const norm = (x: string) => x.toLowerCase().replace(/[^a-zа-яёәіңғүұқөһ]/g, "");
function sameName(a: string, b: string) {
  const x = norm(a);
  const y = norm(b);
  return x.includes(y) || y.includes(x);
}

/** Пояснение к странным на вид цифрам: 1–3 гранта по общему конкурсу → высокий балл. */
function grantNote(g: ProgramGroup, d: AdmissionDict): string | null {
  if (!g.grant || g.grant[1] > 3) return null;
  const quota = g.rural && g.rural[1] > g.grant[1] ? fmt(d.grantNoteQuota, { n: g.rural[1] }) : "";
  return d.grantNote(g.grant[1]) + quota;
}


function Stat({ label, value, sub }: { label: string; value?: number; sub?: string }) {
  const d = useAdm();
  return (
    <div className={`rounded-xl p-2 text-center ${value ? "bg-slate-50 dark:bg-white/5" : "bg-transparent ring-1 ring-inset ring-slate-200/70 dark:ring-white/10"}`}>
      <dt className="text-[11px] text-slate-500">{label}</dt>
      {value ? (
        <>
          <dd className="text-[17px] font-bold tabular-nums leading-tight">{value}</dd>
          {sub ? <dd className="text-[11px] text-slate-400">{sub}</dd> : null}
        </>
      ) : (
        <dd className="mt-1 text-[11px] text-slate-400">{d.noData}</dd>
      )}
    </div>
  );
}

function ProgramCard({ p, score, i, fav, onFav }: { p: Program; score: number | null; i: number; fav: boolean; onFav: () => void }) {
  const d = useAdm();
  const g = PROGRAM_GROUPS[p.group];
  const chance = chanceOf(g, score);
  const note = grantNote(g, d);
  const Icon = GROUP_ICON[g.code] ?? GraduationCap;
  const style = AREA_STYLE[p.area] ?? DEFAULT_STYLE;
  const tag = p.name.match(TAG_RE)?.[1] as "KZ-US" | "KZ" | "IP" | undefined;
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
          <div className="flex items-start gap-1.5">
            <span className="rounded-lg bg-white/95 px-2 py-1 text-[13px] font-bold tabular-nums text-slate-900 shadow">{fmtTenge(p.price)}</span>
            <button
              type="button"
              onClick={onFav}
              aria-pressed={fav}
              aria-label={fav ? d.favRemove : d.favAdd}
              title={fav ? d.favRemove : d.favAdd}
              className={`inline-flex h-[30px] w-[30px] items-center justify-center rounded-lg shadow transition active:scale-90 ${fav ? "bg-white text-rose-500" : "bg-white/25 text-white hover:bg-white/40"}`}
            >
              <Heart className={`h-4 w-4 ${fav ? "fill-current" : ""}`} />
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className={`flex items-center gap-2 font-mono text-[11px] font-semibold ${style.text}`}>
          <span title={fmt(d.groupTitle, { code: g.code, name: g.name })}>
            {p.code} · {g.code}
          </span>
          {tag ? <TagHint tag={tag} /> : null}
        </p>
        <h3 className="mt-0.5 text-[16px] font-bold leading-snug">{title}</h3>
        {sameName(title, g.name) ? null : <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">{fmt(d.group, { name: g.name })}</p>}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {g.subjects.map((s, k) => (
            <span key={k} className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] font-medium text-slate-700 dark:bg-white/10 dark:text-slate-200">
              {trSubject(d, s)}
            </span>
          ))}
        </div>
        {p.college ? <p className="mt-2 text-[12px] leading-snug text-slate-500 dark:text-slate-400">{fmt(d.afterCollege, { s: p.college.join(" + ") })}</p> : null}

        <dl className="mt-auto grid grid-cols-3 gap-2 pt-4">
          <Stat label={d.statGrant} value={g.grant?.[0]} sub={g.grant ? d.places(g.grant[1]) : undefined} />
          <Stat label={d.statRural} value={g.rural?.[0]} sub={g.rural ? d.places(g.rural[1]) : undefined} />
          <Stat label={d.statThreshold} value={g.threshold} sub={g.thresholdShort ? fmt(d.college, { n: g.thresholdShort }) : undefined} />
        </dl>
        {note ? (
          <p className="mt-2 flex gap-1.5 text-[11.5px] leading-snug text-slate-500 dark:text-slate-400">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" /> {note}
          </p>
        ) : null}
        {chance ? <p className={`mt-3 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold ${CHANCE[chance].cls}`}>{d.chance[chance]}</p> : null}
      </div>
    </motion.li>
  );
}

const PAGE = 12;
const FAV_KEY = "campus_admission_fav";

type SortKey = "auto" | "grantAsc" | "grantDesc" | "priceAsc" | "priceDesc" | "name";
type Cmp = (a: Program, b: Program) => number;
/** Балл на грант: общий конкурс, иначе сельская квота; без данных — в конец. */
const grantOf = (p: Program) => PROGRAM_GROUPS[p.group].grant?.[0] ?? PROGRAM_GROUPS[p.group].rural?.[0] ?? null;
const byGrant = (dir: 1 | -1): Cmp => (a, b) => {
  const x = grantOf(a);
  const y = grantOf(b);
  if (x === null || y === null) return (x === null ? 1 : 0) - (y === null ? 1 : 0);
  return (x - y) * dir;
};
const SORTS: Record<Exclude<SortKey, "auto"> | "none" | "chance", (score: number | null) => Cmp> = {
  none: () => () => 0,
  chance: (score) => {
    const rank = (p: Program) => ["grant", "rural", "paid", "below"].indexOf(chanceOf(PROGRAM_GROUPS[p.group], score) ?? "below");
    return (a, b) => rank(a) - rank(b);
  },
  grantAsc: () => byGrant(1),
  grantDesc: () => byGrant(-1),
  priceAsc: () => (a, b) => a.price - b.price,
  priceDesc: () => (a, b) => b.price - a.price,
  name: () => (a, b) => a.name.localeCompare(b.name, "ru"),
};

export function AdmissionCatalog() {
  const d = useAdm();
  const [q, setQ] = useState("");
  const [pair, setPair] = useState("");
  const [area, setArea] = useState("");
  const [scoreRaw, setScoreRaw] = useState("");
  const [sort, setSort] = useState<SortKey>("auto");
  const [onlyFav, setOnlyFav] = useState(false);
  const [favs, setFavs] = useState<string[]>([]);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
      if (Array.isArray(raw)) setFavs(raw.filter((x): x is string => typeof x === "string"));
    } catch {
      /* без хранилища избранное живёт до перезагрузки */
    }
  }, []);
  const toggleFav = (code: string) =>
    setFavs((list) => {
      const next = list.includes(code) ? list.filter((c) => c !== code) : [...list, code];
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  const pairs = useMemo(subjectPairs, []);
  const areas = useMemo(() => [...new Set(PROGRAMS.map((p) => p.area))], []);
  const score = scoreRaw ? Math.min(140, Number(scoreRaw)) : null;

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return PROGRAMS.filter((p) => {
      const g = PROGRAM_GROUPS[p.group];
      if (onlyFav && !favs.includes(p.code)) return false;
      if (pair && pairKey(g.subjects) !== pair) return false;
      if (area && p.area !== area) return false;
      if (needle && !`${p.code} ${p.name} ${g.code} ${g.name} ${g.subjects.map((x) => `${x} ${trSubject(d, x)}`).join(" ")} ${trArea(d, p.area)}`.toLowerCase().includes(needle)) return false;
      return true;
    }).sort(SORTS[sort === "auto" ? (score === null ? "none" : "chance") : sort](score));
  }, [q, pair, area, score, sort, onlyFav, favs, d]);

  // новый фильтр — снова первая страница
  useEffect(() => setShown(PAGE), [q, pair, area, score, sort, onlyFav]);

  const field = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[14px] outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900";

  return (
    <div className="relative isolate min-h-dvh bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[10%] h-[480px] w-[480px] animate-aurora rounded-full bg-indigo-300/20 blur-[110px] dark:bg-indigo-500/10" />
        <div className="absolute -right-[10%] top-[30%] h-[420px] w-[420px] animate-aurora-slow rounded-full bg-mint-300/20 blur-[110px] dark:bg-mint-500/10" />
      </div>
      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/70 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/60 sm:px-6">
        <Link href="/login" className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{d.back}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Brand compact subtitle={d.subtitle} />
        </div>
        <LanguageSwitcher />
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex items-start gap-4 sm:items-center">
          <span className="hidden h-14 w-14 shrink-0 items-center justify-center sm:inline-flex rounded-2xl bg-gradient-to-br from-indigo-500 to-mint-500 text-white shadow-lg">
            <GraduationCap className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold leading-tight tracking-tight sm:text-3xl">{d.title}</h1>
            <p className="mt-1 text-[14px] text-slate-600 dark:text-slate-400">
              {fmt(d.intro, { n: PROGRAMS.length })}
              {d.namesNote ? <span className="mt-1 block text-[12.5px] text-slate-500">{d.namesNote}</span> : null}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value.slice(0, 60))} placeholder={d.search} className={`${field} pl-9`} />
          </label>
          <select value={pair} onChange={(e) => setPair(e.target.value)} className={field} aria-label={d.subjectsAria}>
            <option value="">{d.allSubjects}</option>
            {pairs.map((p) => (
              <option key={p} value={p}>
                {trSubject(d, p)}
              </option>
            ))}
          </select>
          <select value={area} onChange={(e) => setArea(e.target.value)} className={field} aria-label={d.areaAria}>
            <option value="">{d.allAreas}</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {trArea(d, a)}
              </option>
            ))}
          </select>
          <input
            value={scoreRaw}
            onChange={(e) => setScoreRaw(e.target.value.replace(/\D/g, "").slice(0, 3))}
            inputMode="numeric"
            placeholder={d.myScore}
            className={`${field} font-semibold`}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-[14px] outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900" aria-label={d.sortAria}>
            <option value="auto">{score === null ? d.sort.none : d.sort.chance}</option>
            <option value="grantAsc">{d.sort.grantAsc}</option>
            <option value="grantDesc">{d.sort.grantDesc}</option>
            <option value="priceAsc">{d.sort.priceAsc}</option>
            <option value="priceDesc">{d.sort.priceDesc}</option>
            <option value="name">{d.sort.name}</option>
          </select>
          <button
            type="button"
            onClick={() => setOnlyFav((v) => !v)}
            aria-pressed={onlyFav}
            className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3 text-[14px] font-semibold transition ${
              onlyFav ? "border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-400/30 dark:bg-rose-500/10 dark:text-rose-300" : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
            }`}
          >
            <Heart className={`h-4 w-4 ${onlyFav ? "fill-current" : ""}`} /> {d.favorites}{favs.length ? ` (${favs.length})` : ""}
          </button>
          <p className="ml-auto text-sm font-medium text-slate-500">{fmt(d.found, { n: list.length })}</p>
        </div>
        {onlyFav && !list.length ? (
          <p className="mt-6 rounded-2xl border border-dashed border-slate-300 p-6 text-center text-[14px] text-slate-500 dark:border-white/15">
            {d.favEmpty}
          </p>
        ) : null}
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.slice(0, shown).map((p, i) => (
            <ProgramCard key={p.code} p={p} score={score} i={i % PAGE} fav={favs.includes(p.code)} onFav={() => toggleFav(p.code)} />
          ))}
        </ul>
        {list.length > shown ? (
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE)}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-5 text-[14px] font-semibold hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900/60 dark:hover:bg-white/5"
            >
              {fmt(d.showMore, { n: Math.min(PAGE, list.length - shown), left: list.length - shown })}
            </button>
          </div>
        ) : null}

        <section className="mt-10 grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Phone className="h-5 w-5 text-indigo-500" /> {d.office}
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
              {d.officeAddress}
              <br />
              {d.officePhones.join(", ")}
              <br />
              {SKU_INFO.admission.email} · {d.officeHours}
              <br />
              {fmt(d.applyOnline, { url: SKU_INFO.admission.applyOnline })}
            </p>
            <h3 className="mt-4 font-semibold">{d.entTitle}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] text-slate-600 dark:text-slate-300">
              <li>
                {d.ent.subjects}; {fmt(d.ent.max, { n: 140 })}.
              </li>
              <li>
                {d.ent.grantPeriod}; {d.ent.paidPeriods}.
              </li>
              <li>{d.ent.enrollment}.</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <FileText className="h-5 w-5 text-indigo-500" /> {d.docsTitle}
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-slate-600 dark:text-slate-300">
              {d.docs.map((doc) => (
                <li key={doc}>{doc}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Building2 className="h-5 w-5 text-indigo-500" /> {d.dormsTitle}
            </h2>
            <ul className="mt-2 space-y-1 text-[13px] text-slate-600 dark:text-slate-300">
              {DORMITORIES.map((dorm) => (
                <li key={dorm.name} className="flex justify-between gap-2">
                  <span>{fmt(d.dormName, { n: dorm.name.replace(/\D/g, "") })}</span>
                  <span className="tabular-nums">{fmt(d.dormLine, { p: dorm.places, price: fmtTenge(dorm.priceGrant) })}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[12px] text-slate-500">{d.dormNote}</p>
          </div>
        </section>

        <section className="mt-4 rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <MapPin className="h-5 w-5 text-indigo-500" /> {d.buildingsTitle}
          </h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {BUILDINGS.map((b) => {
              const tr = d.buildings?.[b.id];
              const address = tr?.address ?? (tr ? undefined : b.address);
              return (
                <li key={b.id} className="rounded-xl bg-slate-50 p-3 text-[13px] dark:bg-white/5">
                  <p className="font-semibold">{tr?.name ?? b.name}</p>
                  {address ? <p className="text-slate-500">{address}</p> : null}
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{tr?.notes ?? b.notes}</p>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="mt-6 text-[12px] leading-relaxed text-slate-500">
          {fmt(d.sources, { src: `${SKU_SOURCES.programs}; ${SKU_SOURCES.scores}`, site: SKU_INFO.site })}
        </p>
      </main>
    </div>
  );
}
