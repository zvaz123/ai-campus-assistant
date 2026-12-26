"use client";

import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowLeftRight,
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
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Crystal, Facets } from "@/components/crystal";
import { Brand } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { CampusMap } from "./campus-map";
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
        className="inline-flex items-center gap-1 rounded-md bg-slate-900/80 px-1.5 py-0.5 font-sans text-xs font-bold text-white dark:bg-white/15"
      >
        {tag} <Info className="h-3 w-3" />
      </button>
      {open ? (
        <span role="tooltip" className="absolute left-0 top-full z-20 mt-1.5 w-64 rounded-xl bg-slate-900 p-2.5 font-sans text-xs font-normal leading-snug text-white shadow-xl ring-1 ring-black/5 dark:bg-slate-700 dark:ring-white/20">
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


/** Сетка строки на широком экране: программа · грант · квота · порог · цена · действия. */
const ROW = "lg:grid lg:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_5.5rem_8rem_11rem] lg:gap-x-4";

function Stat({ label, value, sub, main }: { label: string; value?: number; sub?: string; main?: boolean }) {
  const d = useAdm();
  return (
    <div>
      <dt className="text-xs text-slate-600 dark:text-slate-400 lg:sr-only">{label}</dt>
      {value ? (
        <>
          <dd className={`tabular-nums ${main ? "text-2xl font-semibold" : "text-lg"}`}>{value}</dd>
          {sub ? <dd className="text-xs text-slate-600 dark:text-slate-400">{sub}</dd> : null}
        </>
      ) : (
        <dd className="text-slate-600 dark:text-slate-400" title={d.noData}>
          <span aria-hidden>—</span>
          <span className="sr-only">{d.noData}</span>
        </dd>
      )}
    </div>
  );
}

function ProgramRow({ p, score, fav, onFav, cmp, onCmp, cmpFull }: { p: Program; score: number | null; fav: boolean; onFav: () => void; cmp: boolean; onCmp: () => void; cmpFull: boolean }) {
  const d = useAdm();
  const g = PROGRAM_GROUPS[p.group];
  const chance = chanceOf(g, score);
  const note = grantNote(g, d);
  const Icon = GROUP_ICON[g.code] ?? GraduationCap;
  const tag = p.name.match(TAG_RE)?.[1] as "KZ-US" | "KZ" | "IP" | undefined;
  const title = p.name.replace(TAG_RE, "");
  return (
    <li className={`py-5 ${ROW}`}>
      <div className="flex min-w-0 gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden />
        <div className="min-w-0">
          <h3 className="text-lg font-semibold tracking-tight">
            {title} {tag ? <TagHint tag={tag} /> : null}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">{g.subjects.map((s) => trSubject(d, s)).join(" + ")}</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            <span title={fmt(d.groupTitle, { code: g.code, name: g.name })}>
              {p.code} · {g.code}
            </span>
            {sameName(title, g.name) ? null : ` · ${g.name}`}
          </p>
          {p.college ? <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{fmt(d.afterCollege, { s: p.college.join(" + ") })}</p> : null}
          {note ? <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{note}</p> : null}
          {chance ? <p className={`mt-2 w-fit rounded-md px-2 py-1 text-xs font-semibold ${CHANCE[chance].cls}`}>{d.chance[chance]}</p> : null}
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-3 pl-8 lg:contents">
        <Stat main label={d.statGrant} value={g.grant?.[0]} sub={g.grant ? d.places(g.grant[1]) : undefined} />
        <Stat label={d.statRural} value={g.rural?.[0]} sub={g.rural ? d.places(g.rural[1]) : undefined} />
        <Stat label={d.statThreshold} value={g.threshold} sub={g.thresholdShort ? fmt(d.college, { n: g.thresholdShort }) : undefined} />
      </dl>

      <div className="mt-3 flex items-center gap-2 pl-8 lg:contents">
        <p className="flex-1 whitespace-nowrap text-lg font-semibold tabular-nums">{fmtTenge(p.price)}</p>
        <div className="flex items-start justify-end gap-1.5">
          <button
            type="button"
            onClick={onCmp}
            disabled={!cmp && cmpFull}
            aria-pressed={cmp}
            title={!cmp && cmpFull ? d.cmp.limit : undefined}
            className={`h-10 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              cmp ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 hover:border-indigo-400 dark:border-white/15"
            }`}
          >
            {cmp ? d.cmp.added : d.cmp.add}
          </button>
          <button
            type="button"
            onClick={onFav}
            aria-pressed={fav}
            aria-label={fav ? d.favRemove : d.favAdd}
            title={fav ? d.favRemove : d.favAdd}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition hover:bg-slate-100 dark:hover:bg-white/5 ${fav ? "text-indigo-600 dark:text-indigo-300" : "text-slate-600 dark:text-slate-400"}`}
          >
            <Heart className={`h-5 w-5 ${fav ? "fill-current" : ""}`} />
          </button>
        </div>
      </div>
    </li>
  );
}

const PAGE = 20;
const MAX_CMP = 3;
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

/** Таблица сравнения 2–3 программ; лучшее значение в строке подсвечено. */
function CompareDialog({ codes, score, onClose, onRemove }: { codes: string[]; score: number | null; onClose: () => void; onRemove: (code: string) => void }) {
  const d = useAdm();
  const progs = codes.map((c) => PROGRAMS.find((p) => p.code === c)!).filter(Boolean);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  // «лучше» = меньше (цена и баллы: ниже порог — проще поступить)
  const bestOf = (vals: (number | undefined)[]) => {
    const nums = vals.filter((v): v is number => typeof v === "number");
    return nums.length > 1 && new Set(nums).size > 1 ? Math.min(...nums) : null;
  };
  type Row = { label: string; cells: React.ReactNode[]; best?: (number | undefined)[]; bestLabel?: string };
  const groups = progs.map((p) => PROGRAM_GROUPS[p.group]);
  const num = (v: number | undefined, sub?: string) => (v === undefined ? <span className="text-slate-600 dark:text-slate-400">{d.noData}</span> : <span><b className="text-lg tabular-nums">{v}</b>{sub ? <span className="block text-xs text-slate-600 dark:text-slate-400">{sub}</span> : null}</span>);
  const rows: Row[] = [
    { label: d.cmp.price, cells: progs.map((p) => <b key={p.code} className="tabular-nums">{fmtTenge(p.price)}</b>), best: progs.map((p) => p.price), bestLabel: d.cmp.cheaper },
    { label: d.cmp.subjects, cells: groups.map((g, i) => <span key={i}>{trSubject(d, g.subjects.join(" + "))}</span>) },
    { label: d.cmp.grant, cells: groups.map((g) => num(g.grant?.[0], g.grant ? d.places(g.grant[1]) : undefined)), best: groups.map((g) => g.grant?.[0]), bestLabel: d.cmp.easier },
    { label: d.cmp.rural, cells: groups.map((g) => num(g.rural?.[0], g.rural ? d.places(g.rural[1]) : undefined)), best: groups.map((g) => g.rural?.[0]), bestLabel: d.cmp.easier },
    { label: d.cmp.threshold, cells: groups.map((g) => num(g.threshold, g.thresholdShort ? fmt(d.college, { n: g.thresholdShort }) : undefined)), best: groups.map((g) => g.threshold), bestLabel: d.cmp.easier },
    {
      label: d.cmp.chance,
      cells: groups.map((g, i) => {
        const c = chanceOf(g, score);
        return c ? (
          <span key={i} className={`inline-block rounded-lg px-2 py-1 text-xs font-semibold ${CHANCE[c].cls}`}>{d.chance[c]}</span>
        ) : (
          <span key={i} className="text-xs text-slate-600 dark:text-slate-400">{d.cmp.enterScore}</span>
        );
      }),
    },
    { label: d.cmp.group, cells: groups.map((g) => <span key={g.code} className="text-xs text-slate-600 dark:text-slate-300">{g.code} · {g.name}</span>) },
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={d.cmp.title}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900 sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/10">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <ArrowLeftRight className="h-5 w-5 text-indigo-500" /> {d.cmp.title}
          </h2>
          <button type="button" onClick={onClose} aria-label={d.cmp.close} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-40 bg-white p-3 dark:bg-slate-900" />
                {progs.map((p) => {
                  const Icon = GROUP_ICON[p.group] ?? GraduationCap;
                  return (
                    <th key={p.code} className="p-3 align-top font-normal">
                      <div className="flex items-start gap-2">
                        <Icon className="mt-0.5 h-5 w-5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-xs opacity-80">{p.code}</p>
                          <p className="text-sm font-bold leading-snug">{p.name}</p>
                        </div>
                        <button type="button" onClick={() => onRemove(p.code)} aria-label={d.cmp.remove} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-white/10">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const best = row.best ? bestOf(row.best) : null;
                return (
                  <tr key={row.label} className="border-t border-slate-100 dark:border-white/5">
                    <th scope="row" className="sticky left-0 z-10 bg-white p-3 align-top text-xs font-semibold text-slate-600 dark:text-slate-400 dark:bg-slate-900">
                      {row.label}
                    </th>
                    {row.cells.map((cell, i) => {
                      const isBest = best !== null && row.best?.[i] === best;
                      return (
                        <td key={i} className={`p-3 align-top ${isBest ? "bg-emerald-50/70 dark:bg-emerald-500/10" : ""}`}>
                          {cell}
                          {isBest ? <span className="ml-1.5 rounded bg-emerald-100 px-1 py-0.5 text-xs font-bold uppercase text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">{row.bestLabel}</span> : null}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}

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
  const [cmp, setCmp] = useState<string[]>([]);
  const [cmpOpen, setCmpOpen] = useState(false);
  const toggleCmp = (code: string) => setCmp((l) => (l.includes(code) ? l.filter((c) => c !== code) : l.length >= MAX_CMP ? l : [...l, code]));
  useEffect(() => {
    if (cmp.length < 2) setCmpOpen(false);
  }, [cmp.length]);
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

  const field = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900";

  return (
    <div className="relative isolate min-h-dvh stone bg-white text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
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
        <div className="relative isolate overflow-hidden rounded-3xl text-white">
          <Facets className="-z-10" />
          <Crystal className="absolute -right-6 top-1/2 h-[92%] w-40 -translate-y-1/2 opacity-40 sm:right-10 sm:w-56 sm:opacity-100" turn={cmp.length + favs.length} />
          <div className="relative max-w-2xl px-6 py-9 sm:px-10 sm:py-12">
            <h1 className="text-3xl font-bold sm:text-4xl">{d.title}</h1>
            <p className="mt-3 max-w-xl text-sm text-slate-200">
              {fmt(d.intro, { n: PROGRAMS.length })}
              {d.namesNote ? <span className="mt-1 block text-xs text-slate-300">{d.namesNote}</span> : null}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600 dark:text-slate-400" />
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
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-slate-900" aria-label={d.sortAria}>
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
            className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition ${
              onlyFav ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
            }`}
          >
            <Heart className={`h-4 w-4 ${onlyFav ? "fill-current" : ""}`} /> {d.favorites}{favs.length ? ` (${favs.length})` : ""}
          </button>
          <p className="ml-auto text-sm font-medium text-slate-600 dark:text-slate-400">{fmt(d.found, { n: list.length })}</p>
        </div>
        {onlyFav && !list.length ? (
          <p className="mt-6 rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600 dark:text-slate-400 dark:border-white/15">
            {d.favEmpty}
          </p>
        ) : null}
        {list.length ? (
          <div aria-hidden className={`mt-4 hidden border-b border-slate-300 pb-2 text-xs font-semibold text-slate-600 dark:border-white/20 dark:text-slate-400 ${ROW}`}>
            <span />
            <span>{d.statGrant}</span>
            <span>{d.statRural}</span>
            <span>{d.statThreshold}</span>
            <span>{d.cmp.price}</span>
          </div>
        ) : null}
        <ul className="divide-y divide-slate-200 dark:divide-white/10">
          {list.slice(0, shown).map((p) => (
            <ProgramRow
              key={p.code}
              p={p}
              score={score}
              fav={favs.includes(p.code)}
              onFav={() => toggleFav(p.code)}
              cmp={cmp.includes(p.code)}
              cmpFull={cmp.length >= MAX_CMP}
              onCmp={() => toggleCmp(p.code)}
            />
          ))}
        </ul>
        {list.length > shown ? (
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE)}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-5 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900/60 dark:hover:bg-white/5"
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
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {d.officeAddress}
              <br />
              {d.officePhones.join(", ")}
              <br />
              {SKU_INFO.admission.email} · {d.officeHours}
              <br />
              {fmt(d.applyOnline, { url: SKU_INFO.admission.applyOnline })}
            </p>
            <h3 className="mt-4 font-semibold">{d.entTitle}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">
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
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">
              {d.docs.map((doc) => (
                <li key={doc}>{doc}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-white/10 dark:bg-slate-900/60">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Building2 className="h-5 w-5 text-indigo-500" /> {d.dormsTitle}
            </h2>
            <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {DORMITORIES.map((dorm) => (
                <li key={dorm.name} className="flex justify-between gap-2">
                  <span>{fmt(d.dormName, { n: dorm.name.replace(/\D/g, "") })}</span>
                  <span className="tabular-nums">{fmt(d.dormLine, { p: dorm.places, price: fmtTenge(dorm.priceGrant) })}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{d.dormNote}</p>
          </div>
        </section>

        <CampusMap />

        <p className="mt-6 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {fmt(d.sources, { src: `${SKU_SOURCES.programs}; ${SKU_SOURCES.scores}`, site: SKU_INFO.site })}
        </p>
        {/* место под нижнюю панель сравнения */}
        {cmp.length ? <div className="h-20" /> : null}
      </main>

      {cmp.length ? (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200/80 bg-white/90 px-4 py-3 shadow-[0_-8px_30px_rgba(15,23,42,0.08)] backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/85"
        >
          <div className="mx-auto flex max-w-6xl items-center gap-2">
            <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
              {cmp.map((code) => {
                const p = PROGRAMS.find((x) => x.code === code)!;
                return (
                  <span key={code} className="inline-flex max-w-[13rem] shrink-0 items-center gap-1 rounded-lg bg-indigo-50 py-1 pl-2 pr-1 text-xs font-medium text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200">
                    <span className="truncate">{p.name}</span>
                    <button type="button" onClick={() => toggleCmp(code)} aria-label={d.cmp.remove} className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md hover:bg-indigo-100 dark:hover:bg-white/10">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                );
              })}
            </div>
            <button type="button" onClick={() => setCmp([])} className="hidden h-10 shrink-0 rounded-xl px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 sm:inline-flex sm:items-center">
              {d.cmp.clear}
            </button>
            <button
              type="button"
              onClick={() => setCmpOpen(true)}
              disabled={cmp.length < 2}
              title={cmp.length < 2 ? d.cmp.pickMore : undefined}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              <ArrowLeftRight className="h-4 w-4" /> {fmt(d.cmp.open, { n: cmp.length })}
            </button>
          </div>
        </motion.div>
      ) : null}

      {cmpOpen ? <CompareDialog codes={cmp} score={score} onClose={() => setCmpOpen(false)} onRemove={toggleCmp} /> : null}
    </div>
  );
}
