"use client";

import { LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { LOCALE_TAGS } from "@/lib/i18n/locales";
import { useI18n } from "@/lib/i18n/provider";
import type { Lesson } from "@/lib/university/types";
import { call, card, field, useErrorText } from "./api";

const keyOf = (l: Lesson) => `${l.date}|${l.group}|${l.period}`;

export function LessonsTab() {
  const { t, locale } = useI18n();
  const j = t.journal;
  const errorText = useErrorText();
  const [data, setData] = useState<{ lessons: Lesson[]; rooms: string[] } | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      call<{ lessons: Lesson[]; rooms: string[] }>("/api/teacher/schedule")
        .then(setData)
        .catch((e) => setError(errorText(e))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => void load(), [load]);

  if (!data) return error ? <p className="mt-6 text-sm text-rose-600">{error}</p> : <LoaderCircle className="mx-auto mt-10 h-7 w-7 animate-spin text-slate-600 dark:text-slate-400" aria-label={j.loading} />;
  if (!data.lessons.length) return <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">{j.noLessons}</p>;

  const days = [...new Set(data.lessons.map((l) => l.date))];
  const dayName = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(LOCALE_TAGS[locale], { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="mt-4 space-y-5">
      {days.map((day) => (
        <section key={day}>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{dayName(day)}</h2>
          <ul className="mt-2 space-y-2">
            {data.lessons
              .filter((l) => l.date === day)
              .map((l) => {
                const key = keyOf(l);
                const open = openKey === key;
                return (
                  <li key={key} className={`${card} p-3`}>
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="w-24 text-sm font-bold tabular-nums">
                        {l.start}–{l.end}
                      </p>
                      <div className="min-w-[12rem] flex-1">
                        <p className={`text-sm font-semibold ${l.cancelled ? "text-slate-400 line-through" : ""}`}>
                          {l.courseName} · {l.group}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {l.room}
                          {l.building ? `, ${l.building}` : ""}
                          {l.note ? ` — ${l.note}` : ""}
                        </p>
                      </div>
                      {l.changed ? (
                        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${l.cancelled ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"}`}>
                          {l.cancelled ? j.cancelled : j.changed}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setOpenKey(open ? null : key)}
                        aria-expanded={open}
                        className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
                      >
                        {open ? j.close : j.edit}
                      </button>
                    </div>
                    {open ? (
                      <Editor
                        lesson={l}
                        rooms={data.rooms}
                        onDone={async () => {
                          await load();
                          setOpenKey(null);
                        }}
                      />
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Editor({ lesson, rooms, onDone }: { lesson: Lesson; rooms: string[]; onDone: () => Promise<void> }) {
  const { t } = useI18n();
  const j = t.journal;
  const errorText = useErrorText();
  const [room, setRoom] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = { date: lesson.date, group: lesson.group, period: lesson.period };

  async function send(method: "PUT" | "DELETE", body: object) {
    setBusy(true);
    setError(null);
    try {
      await call("/api/teacher/schedule", method, body);
      await onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 border-t border-slate-100 pt-3 dark:border-white/5">
      <div className="flex flex-wrap gap-3">
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
          {j.changeRoom}
          <select value={room} onChange={(e) => setRoom(e.target.value)} className={`${field} mt-1 block w-44`}>
            <option value="">{j.keepRoom}</option>
            {rooms.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-[14rem] flex-1 text-xs font-semibold text-slate-600 dark:text-slate-400">
          {j.note}
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={j.notePlaceholder} className={`${field} mt-1 block w-full font-normal`} />
        </label>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={() => send("PUT", { ...id, cancelled: false, room: room || null, note: note.trim() || null })} className="h-9 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
          {j.apply}
        </button>
        <button type="button" disabled={busy} onClick={() => send("PUT", { ...id, cancelled: true, room: null, note: note.trim() || null })} className="h-9 rounded-lg border border-rose-200 px-4 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-500/30 dark:hover:bg-rose-500/10">
          {j.cancel}
        </button>
        {lesson.changed ? (
          <button type="button" disabled={busy} onClick={() => send("DELETE", id)} className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold hover:bg-slate-50 disabled:opacity-60 dark:border-white/10 dark:hover:bg-white/5">
            {j.restore}
          </button>
        ) : null}
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin text-slate-600 dark:text-slate-400" /> : null}
      </div>
    </div>
  );
}
