"use client";

import { Check, History, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { admissionRating, finalScore, letterFor } from "@/lib/grading";
import { useI18n } from "@/lib/i18n/provider";
import type { GradeChange, GradebookRow, Marks } from "@/lib/university/types";
import { call, card, field, useErrorText } from "./api";

type Unit = { group: string; course: string };
type Draft = { rk1: string; rk2: string; exam: string };

const text = (n: number | null) => (n === null ? "" : String(n));
const draftOf = (r: GradebookRow): Draft => ({ rk1: text(r.rk1), rk2: text(r.rk2), exam: text(r.exam) });
/** "" → null; не число или вне 0…100 → undefined */
const parse = (s: string): number | null | undefined => {
  if (!s.trim()) return null;
  const n = Number(s.replace(",", "."));
  return n >= 0 && n <= 100 ? n : undefined;
};

export function GradesTab() {
  const { t } = useI18n();
  const j = t.journal;
  const errorText = useErrorText();
  const [units, setUnits] = useState<Unit[] | null>(null);
  const [unit, setUnit] = useState<Unit | null>(null);
  const [rows, setRows] = useState<GradebookRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<{ units: Unit[] }>("/api/teacher/grades")
      .then((d) => {
        setUnits(d.units);
        setUnit(d.units[0] ?? null);
      })
      .catch((e) => setError(errorText(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!unit) return;
    let current = true;
    setRows(null);
    call<{ rows: GradebookRow[] }>(`/api/teacher/grades?${new URLSearchParams(unit)}`)
      .then((d) => current && setRows(d.rows))
      .catch((e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit]);

  if (error) return <p className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>;
  if (units && !units.length) return <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">{j.noUnits}</p>;

  return (
    <section className="mt-4">
      <div className="flex flex-wrap gap-2">
        {units?.map((u) => {
          const on = u.group === unit?.group && u.course === unit.course;
          return (
            <button
              key={`${u.group}|${u.course}`}
              type="button"
              onClick={() => setUnit(u)}
              aria-pressed={on}
              className={`h-9 rounded-full border px-3.5 text-xs font-semibold transition ${on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"}`}
            >
              {u.group} · {u.course}
            </button>
          );
        })}
      </div>
      {!rows ? (
        <LoaderCircle className="mx-auto mt-10 h-7 w-7 animate-spin text-slate-600 dark:text-slate-400" aria-label={j.loading} />
      ) : (
        <ul className="mt-4 space-y-2">
          {rows.map((r) => (
            <Row key={`${unit!.group}|${unit!.course}|${r.studentId}`} row={r} unit={unit!} />
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{j.hint}</p>
    </section>
  );
}

function Row({ row, unit }: { row: GradebookRow; unit: Unit }) {
  const { t } = useI18n();
  const j = t.journal;
  const errorText = useErrorText();
  const [saved, setSaved] = useState<Draft>(() => draftOf(row));
  const [draft, setDraft] = useState<Draft>(saved);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** null — история свёрнута */
  const [history, setHistory] = useState<GradeChange[] | null>(null);

  const loadHistory = () =>
    call<{ history: GradeChange[] }>(`/api/teacher/grades?${new URLSearchParams({ ...unit, student: row.studentId })}`)
      .then((d) => setHistory(d.history))
      .catch((e) => setError(errorText(e)));

  const dirty = (["rk1", "rk2", "exam"] as const).some((k) => draft[k] !== saved[k]);
  const rk1 = parse(draft.rk1);
  const rk2 = parse(draft.rk2);
  const exam = parse(draft.exam);
  const valid = rk1 !== undefined && rk2 !== undefined && exam !== undefined;
  const total = valid && rk1 !== null && rk2 !== null && exam !== null ? finalScore(admissionRating(rk1, rk2)!, exam) : null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return setError(j.badScore);
    setBusy(true);
    setError(null);
    try {
      await call("/api/teacher/grades", "PUT", { ...unit, studentId: row.studentId, rk1, rk2, exam });
      setSaved(draft);
      setDone(true);
      if (history) await loadHistory();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={`${card} p-3`}>
      <form onSubmit={save} className="flex flex-wrap items-end gap-x-3 gap-y-2">
        <p className="min-w-[11rem] flex-1 self-center text-sm font-semibold">{row.name}</p>
        {(["rk1", "rk2", "exam"] as const).map((k) => (
          <label key={k} className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            {j[k]}
            <input
              inputMode="decimal"
              value={draft[k]}
              onChange={(e) => {
                setDraft({ ...draft, [k]: e.target.value });
                setDone(false);
                setError(null);
              }}
              aria-label={`${j[k]} — ${row.name}`}
              className={`${field} mt-1 block w-[4.5rem] text-center tabular-nums ${parse(draft[k]) === undefined ? "!border-rose-500" : ""}`}
            />
          </label>
        ))}
        <p className="w-16 text-center text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
          {j.total}
          <span className="mt-1 flex h-9 items-center justify-center text-sm font-bold normal-case tabular-nums text-slate-900 dark:text-white">
            {total === null ? "—" : `${total} ${letterFor(total).letter}`}
          </span>
        </p>
        <button
          type="submit"
          disabled={busy || !dirty}
          className="inline-flex h-9 w-28 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:bg-white/5"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : done && !dirty ? <><Check className="h-4 w-4" /> {j.saved}</> : j.save}
        </button>
        <button
          type="button"
          onClick={() => (history ? setHistory(null) : loadHistory())}
          aria-expanded={!!history}
          aria-label={`${j.history} — ${row.name}`}
          title={j.history}
          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition ${history ? "border-indigo-600 text-indigo-600" : "border-slate-200 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"}`}
        >
          <History className="h-4 w-4" />
        </button>
      </form>
      {history ? <Changes items={history} /> : null}
      {error ? (
        <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : null}
    </li>
  );
}

function Changes({ items }: { items: GradeChange[] }) {
  const { t, locale } = useI18n();
  const j = t.journal;
  const when = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : locale === "kk" ? "kk-KZ" : "ru-RU", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Almaty" });
  const changed = (before: Marks, after: Marks) =>
    (["rk1", "rk2", "exam"] as const)
      .filter((k) => before[k] !== after[k])
      .map((k) => `${j[k]}: ${before[k] ?? "—"} → ${after[k] ?? "—"}`)
      .join(" · ");

  return (
    <div className="mt-2 border-t border-slate-200/80 pt-2 text-xs dark:border-white/10">
      {items.length ? (
        <ul className="space-y-1">
          {items.map((c) => (
            <li key={c.at} className="flex flex-wrap justify-between gap-x-3">
              <span className="font-semibold tabular-nums">{changed(c.before, c.after)}</span>
              <span className="text-slate-600 dark:text-slate-400">
                {c.by ?? "—"}, {when.format(new Date(c.at))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-slate-600 dark:text-slate-400">{j.noHistory}</p>
      )}
    </div>
  );
}
