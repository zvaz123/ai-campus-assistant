"use client";

import { motion } from "framer-motion";
import { Check, Clock, LoaderCircle, MapPin, ScanLine, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand";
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
    <div className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-white px-6 py-10 text-slate-900 dark:bg-[#060b18] dark:text-slate-100">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-[20%] -top-[10%] h-[420px] w-[420px] animate-aurora rounded-full bg-indigo-400/25 blur-[100px] dark:bg-indigo-600/25" />
        <div className="absolute -right-[20%] bottom-[-10%] h-[380px] w-[380px] animate-aurora-slow rounded-full bg-mint-300/25 blur-[100px] dark:bg-mint-400/10" />
      </div>

      <BrandMark size={44} />

      <div className="mt-12 w-full max-w-sm text-center">
        {!result ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center">
            <span className="relative inline-flex h-24 w-24 items-center justify-center rounded-3xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              <ScanLine className="h-10 w-10" />
              <span className="absolute inset-x-4 top-4 h-0.5 animate-[float_1.4s_ease-in-out_infinite] rounded-full bg-indigo-500 shadow-[0_0_12px_2px_rgba(69,112,224,0.6)]" />
            </span>
            <p className="mt-6 inline-flex items-center gap-2 text-lg font-semibold">
              <LoaderCircle className="h-5 w-5 animate-spin" /> {t.qr.checking}
            </p>
          </motion.div>
        ) : result.ok ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center">
            <div className="relative">
              <motion.span
                aria-hidden
                initial={{ scale: 0.6, opacity: 0.7 }}
                animate={{ scale: 1.6, opacity: 0 }}
                transition={{ duration: 1.2, repeat: 2, ease: "easeOut" }}
                className="absolute inset-0 rounded-full bg-emerald-400"
              />
              <motion.span
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 13 }}
                className="relative inline-flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-2xl shadow-emerald-500/40"
              >
                <Check className="h-14 w-14" strokeWidth={3} />
              </motion.span>
            </div>
            <h1 className="mt-7 text-3xl font-bold tracking-tight">{result.already ? t.qr.already : t.qr.success}</h1>
            <div className="mt-5 w-full rounded-2xl border border-slate-200/80 bg-white/80 p-4 text-left shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-[17px] font-semibold">{result.courseName}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-slate-600 dark:text-slate-300">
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
            className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-indigo-500 to-indigo-700 text-[15px] font-semibold text-white shadow-lg shadow-indigo-600/30"
          >
            {t.qr.toChat}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
