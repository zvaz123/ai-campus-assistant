"use client";

import { useEffect, useState } from "react";

/**
 * Обратный отсчёт по времени сервера: сервер присылает «осталось N мс»,
 * а не абсолютное время — так часы телефона не влияют на таймер.
 */
export function useDeadline(key: string | number | null, remainingMs: number): number {
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  // пересчитываем срок при каждом ответе сервера, но не даём таймеру «прыгать» вверх больше чем на 0,5 с
  useEffect(() => {
    if (key === null) return;
    const next = Date.now() + remainingMs;
    setDeadline((d) => (d && Math.abs(d - next) < 500 ? d : next));
  }, [key, remainingMs]);

  useEffect(() => {
    if (key === null) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [key]);

  return Math.max(0, deadline - now);
}

/** Круговой таймер. */
export function Countdown({ leftMs, totalSec, size = 72, className = "" }: { leftMs: number; totalSec: number; size?: number; className?: string }) {
  const sec = Math.ceil(leftMs / 1000);
  const frac = totalSec ? Math.min(1, leftMs / (totalSec * 1000)) : 0;
  const r = 44;
  const c = 2 * Math.PI * r;
  const color = sec <= 3 ? "#f43f5e" : sec <= Math.max(5, totalSec / 3) ? "#f59e0b" : "#4570E0";
  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center ${className}`} style={{ width: size, height: size }} role="timer" aria-live="off">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="8" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke-dashoffset 0.2s linear, stroke 0.3s" }} />
      </svg>
      <span className="relative font-bold tabular-nums" style={{ fontSize: size * 0.36, color: sec <= 3 ? color : undefined }}>
        {sec}
      </span>
    </div>
  );
}
