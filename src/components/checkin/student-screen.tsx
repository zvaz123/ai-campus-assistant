"use client";

import { motion } from "framer-motion";
import { Check, Clock, LoaderCircle, MapPin, ScanLine, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand";
import { Crystal, Facets, FACETS_TOTAL } from "@/components/crystal";
import { useI18n } from "@/lib/i18n/provider";

const DEVICE_KEY = "campus_device_id";

type Result =
  | { ok: true; already: boolean; courseName: string; start: string; end: string; room: string; building: string | null; groupCode: string }
  | { ok: false; error: string };

/** Случайный id устройства: с одного телефона отмечается только один студент. */
function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return `nostore-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }
}

export function StudentCheckin({ s, t: token, group }: { s: string; t: string; group: string | null }) {
  const { t, fmt } = useI18n();
  const [result, setResult] = useState<Result | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    // убираем одноразовый код из адресной строки
    window.history.replaceState(null, "", "/check-in");
    if (!s || !token) return setResult({ ok: false, error: "not_found" });
    fetch("/api/checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ s, t: token, d: deviceId() }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as Result | null;
        if (res.status === 429) return setResult({ ok: false, error: "rate_limited" });
        setResult(data ?? { ok: false, error: "error" });
      })
      .catch(() => setResult({ ok: false, error: "error" }));
  }, [s, token]);

  const errorText = (code: string) =>
    ({
      expired: t.qr.expired,
      closed: t.qr.closed,
      not_found: t.qr.notFound,
      not_in_group: fmt(t.qr.notInGroup, { group: group ?? "—" }),
      device: t.qr.device,
      student_only: t.qr.studentOnly,
      rate_limited: t.qr.rate,
    })[code] ?? t.qr.error;

  return (
    <div className="dark relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-slate-950 px-6 py-10 text-white">
      <Facets className="-z-10" />

      <BrandMark size={44} />

      <div className="mt-12 w-full max-w-sm text-center">
        {!result ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center">
            <span className="relative inline-flex h-24 w-24 items-center justify-center rounded-3xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              <ScanLine className="h-10 w-10" />
              <span className="absolute inset-x-4 top-4 h-0.5 animate-pulse rounded-full bg-indigo-500" />
            </span>
            <p className="mt-6 inline-flex items-center gap-2 text-lg font-semibold">
              <LoaderCircle className="h-5 w-5 animate-spin" /> {t.qr.checking}
            </p>
          </motion.div>
        ) : result.ok ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center">
            <div className="relative">
              <Crystal lit={FACETS_TOTAL} className="h-56 w-40" />
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 13, delay: 0.5 }}
                className="absolute bottom-3 right-2 inline-flex h-14 w-14 items-center justify-center rounded-full bg-emerald-700 text-white ring-4 ring-slate-950"
              >
                <Check className="h-7 w-7" strokeWidth={3} />
              </motion.span>
            </div>
            <h1 className="mt-7 text-3xl font-bold tracking-tight">{result.already ? t.qr.already : t.qr.success}</h1>
            <div className="mt-5 w-full rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-lg font-semibold">{result.courseName}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-indigo-500" /> {result.start}–{result.end}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-indigo-500" /> {t.qr.room} {result.room}
                  {result.building ? ` · ${result.building}` : ""}
                </span>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center">
            <motion.span
              initial={{ x: 0 }}
              animate={{ x: [0, -10, 10, -6, 6, 0] }}
              transition={{ duration: 0.5 }}
              className="inline-flex h-24 w-24 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300"
            >
              <TriangleAlert className="h-11 w-11" />
            </motion.span>
            <p className="mt-6 text-lg font-semibold leading-snug">{errorText(result.error)}</p>
          </motion.div>
        )}

        {result ? (
          <Link
            href="/chat"
            className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white"
          >
            {t.qr.toChat}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
