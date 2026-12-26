"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Crystal, Facets } from "./crystal";

/** Перелёт кристалла с экрана входа в шапку чата: вход запоминает место, чат продолжает движение с него. */
type Spot = { cx: number; cy: number; w: number; h: number };
let takeoff: { spot: Spot; at: number } | null = null;

const FRESH_MS = 20_000;
const FLIGHT_MS = 1100;

function spotOf(name: string): Spot | null {
  const r = document.querySelector(`[data-crystal="${name}"]`)?.getBoundingClientRect();
  return r && r.width && r.height ? { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height } : null;
}
/** Видимый размер фигуры внутри холста — та же формула, что в Crystal. */
const fit = (s: Spot) => Math.min(s.h / 2.24, s.w / 1.42);

/** Вызвать прямо перед переходом в чат. */
export function launchCrystal() {
  const spot = spotOf("login");
  takeoff = spot ? { spot, at: Date.now() } : null;
}

export function CrystalLanding() {
  const [flight, setFlight] = useState<{ from: Spot; to: Spot } | null>(null);
  const cover = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);

  // до первой отрисовки, чтобы чат не мелькнул без кристалла
  useLayoutEffect(() => {
    if (!takeoff || Date.now() - takeoff.at > FRESH_MS || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const to = spotOf("hero");
    if (to) setFlight({ from: takeoff.spot, to });
  }, []);

  useEffect(() => {
    if (!flight || !cover.current || !body.current) return;
    const { from, to } = flight;
    const hero = document.querySelector<HTMLElement>('[data-crystal="hero"]');
    if (hero) hero.style.visibility = "hidden";
    const ease = "cubic-bezier(0.65, 0, 0.2, 1)";
    cover.current.animate([{ clipPath: "polygon(0 0, 130% 0, 100% 100%, 0 100%)" }, { clipPath: "polygon(0 0, 0 0, -30% 100%, 0 100%)" }], { duration: FLIGHT_MS * 0.85, easing: ease, fill: "forwards" });
    body.current.animate(
      [{ transform: "none" }, { transform: `translate(${to.cx - from.cx}px, ${to.cy - from.cy}px) scale(${fit(to) / fit(from)})` }],
      { duration: FLIGHT_MS, easing: ease, fill: "forwards" },
    );
    const land = () => {
      if (hero) hero.style.visibility = "";
    };
    const id = setTimeout(() => {
      takeoff = null;
      land();
      setFlight(null);
    }, FLIGHT_MS);
    return () => {
      clearTimeout(id);
      land();
    };
  }, [flight]);

  if (!flight) return null;
  const { from } = flight;
  return createPortal(
    <div aria-hidden data-flight className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
      <div ref={cover} className="absolute inset-0">
        <Facets />
      </div>
      <div ref={body} className="absolute" style={{ left: from.cx - from.w / 2, top: from.cy - from.h / 2, width: from.w, height: from.h }}>
        <Crystal className="h-full w-full" />
      </div>
    </div>,
    document.body,
  );
}
