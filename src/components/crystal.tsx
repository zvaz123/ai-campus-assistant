"use client";

import { useEffect, useRef } from "react";

/**
 * Кристалл из логотипа, собранный как настоящий многогранник: две вершины и два кольца по шесть точек.
 * Каждый кадр считаем поворот и освещение граней, дальние грани просвечивают сквозь ближние.
 * Свет идёт за курсором. При «уменьшить движение» рисуется один неподвижный кадр.
 */
type V3 = [number, number, number];
type RGB = [number, number, number];

const N = 6;
const ring = (r: number, y: number, shift: number): V3[] =>
  Array.from({ length: N }, (_, i) => {
    const a = ((i + shift) / N) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
// пропорции сняты с public/logo.svg
const TOP: V3 = [0, 1.02, 0];
const BOTTOM: V3 = [0, -1.02, 0];
const UPPER = ring(0.62, 0.48, 0);
const LOWER = ring(0.5, -0.24, 0.5);

const FACES: { p: V3[]; part: 0 | 1 | 2 | 3 }[] = [];
for (let i = 0; i < N; i++) {
  const j = (i + 1) % N;
  FACES.push({ p: [TOP, UPPER[i], UPPER[j]], part: 0 });
  FACES.push({ p: [UPPER[i], UPPER[j], LOWER[i]], part: 1 });
  FACES.push({ p: [UPPER[j], LOWER[j], LOWER[i]], part: 2 });
  FACES.push({ p: [LOWER[i], LOWER[j], BOTTOM], part: 3 });
}

/** Для каждой части — цвет в тени и на свету. */
const PALETTE: [RGB, RGB][] = [
  [[44, 87, 192], [196, 216, 255]],
  [[31, 72, 168], [108, 151, 242]],
  [[38, 120, 128], [150, 232, 214]],
  [[22, 62, 140], [70, 150, 226]],
];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// порядок сборки: от нижней вершины к верхней
const ORDER = FACES.map((f, i) => ({ i, part: f.part })).sort((a, b) => b.part - a.part || a.i - b.i);
const RANK: number[] = [];
ORDER.forEach(({ i }, rank) => (RANK[i] = rank));

export const FACETS_TOTAL = FACES.length;
/** Сколько граней собрать для n из total: первая — сразу, последняя — только когда собраны все. */
export function facetsFor(n: number, total: number) {
  if (n <= 0 || total <= 0) return 0;
  if (n >= total) return FACETS_TOTAL;
  return Math.max(1, Math.min(FACETS_TOTAL - 1, Math.round((n / total) * FACETS_TOTAL)));
}

/** Общий угол: новый кристалл на странице продолжает поворот предыдущего. */
let sharedAngle = 0.35;

export function Crystal({
  className = "",
  speed = 1,
  turn = 0,
  lit,
  name,
}: {
  className?: string;
  /** во сколько раз быстрее обычного: растёт, пока ассистент думает */
  speed?: number;
  /** при смене значения кристалл резко доворачивается */
  turn?: number;
  /** сколько граней собрано (0–24); остальные видны контуром. Без значения кристалл целый */
  lit?: number;
  /** метка для перелёта между экранами */
  name?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ speed, kick: 0, lit });
  live.current.speed = speed;
  live.current.lit = lit;

  useEffect(() => {
    if (turn) live.current.kick = 7;
  }, [turn]);

  const redraw = useRef<(() => void) | null>(null);
  useEffect(() => redraw.current?.(), [lit]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let angle = sharedAngle;
    // насколько каждая грань встала на место (0–1) и вспышка в момент, когда она встала
    const placed: number[] = FACES.map(() => (live.current.lit === undefined ? 1 : 0));
    const flash: number[] = FACES.map(() => 0);
    const settle = (dt: number) => {
      const want = live.current.lit ?? FACETS_TOTAL;
      for (let r = 0; r < ORDER.length; r++) {
        const i = ORDER[r].i;
        flash[i] *= Math.exp(-dt * 3);
        if (r < want) {
          // следующая грань вылетает, когда предыдущая уже близко
          if (placed[i] < 1 && (r === 0 || placed[ORDER[r - 1].i] > 0.18)) {
            placed[i] = Math.min(1, placed[i] + dt * 1.7);
            if (placed[i] === 1) flash[i] = 1;
          }
        } else if (placed[i] > 0) placed[i] = Math.max(0, placed[i] - dt * 2.5);
      }
    };
    let mx = -0.35;
    let my = 0.5;
    let tx = mx;
    let ty = my;
    let frame = 0;
    let last = 0;
    let visible = true;

    const draw = (time: number) => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const scale = Math.min(h / 2.24, w / 1.42);
      const bob = still ? 0 : Math.sin(time / 1700) * 0.025;
      const tilt = 0.16 + (my - 0.5) * 0.12;
      const [ca, sa, ct, st] = [Math.cos(angle), Math.sin(angle), Math.cos(tilt), Math.sin(tilt)];
      const spin = ([x, y, z]: V3): V3 => {
        const X = x * ca + z * sa;
        const Z = -x * sa + z * ca;
        return [X, y * ct - Z * st, y * st + Z * ct];
      };
      const light = norm([mx * 1.6, 0.35 + my, 0.85]);
      const faces = FACES.map(({ p, part }, i) => {
        const q = p.map(spin);
        let n = norm(
          ((a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]])(sub(q[1], q[0]), sub(q[2], q[0])),
        );
        const c: V3 = [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3, (q[0][2] + q[1][2] + q[2][2]) / 3];
        if (dot(n, c) < 0) n = [-n[0], -n[1], -n[2]];
        return { q, n, part, i, front: n[2] > 0 };
      }).sort((a, b) => Number(a.front) - Number(b.front));

      ctx.lineJoin = "round";
      for (const { q, n, part, i, front } of faces) {
        const on = placed[i];
        const away = Math.pow(1 - on, 3) * 0.9;
        const diffuse = Math.max(0, dot(n, light));
        // блик: отражение света в сторону зрителя
        const spec = front ? Math.pow(Math.max(0, 2 * dot(n, light) * n[2] - light[2]), 14) : 0;
        const k = Math.min(1, 0.08 + diffuse * 0.92);
        const [dark, lit] = PALETTE[part];
        const rgb = dark.map((d, ch) => Math.round(Math.min(255, d + (lit[ch] - d) * k + spec * 120 + flash[i] * 90)));
        const trace = (shift: number) => {
          ctx.beginPath();
          q.forEach(([x, y], k) => {
            const px = w / 2 + (x + n[0] * shift) * scale;
            const py = h / 2 - (y + n[1] * shift + bob) * scale;
            if (k) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
          });
          ctx.closePath();
        };
        if (on < 1) {
          // пустое место грани: только контур
          trace(0);
          ctx.fillStyle = "rgba(150,185,255,0.035)";
          ctx.fill();
          ctx.strokeStyle = front ? "rgba(190,212,255,0.42)" : "rgba(170,200,255,0.12)";
          ctx.lineWidth = Math.max(0.6, scale / 260);
          ctx.stroke();
          if (!on) continue;
        }
        trace(away);
        ctx.globalAlpha = Math.min(1, on * 2);
        ctx.fillStyle = `rgba(${rgb.join(",")},${front ? 0.86 : 0.9})`;
        ctx.fill();
        ctx.strokeStyle = front ? `rgba(226,238,255,${0.22 + spec * 0.6})` : "rgba(170,200,255,0.12)";
        ctx.lineWidth = Math.max(0.6, scale / 260);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    };

    const loop = (time: number) => {
      frame = requestAnimationFrame(loop);
      if (!visible) return;
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      live.current.kick *= Math.exp(-dt * 3.2);
      angle += dt * (0.32 * live.current.speed + live.current.kick);
      sharedAngle = angle;
      settle(dt);
      mx += (tx - mx) * Math.min(1, dt * 4);
      my += (ty - my) * Math.min(1, dt * 4);
      draw(time);
    };
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (window.innerWidth / 2)));
      ty = Math.max(0, Math.min(1, 1 - e.clientY / window.innerHeight));
    };

    if (still) {
      const paint = () => {
        for (let k = 0; k < 60; k++) settle(1);
        flash.fill(0);
        draw(0);
      };
      paint();
      redraw.current = paint;
      const ro = new ResizeObserver(paint);
      ro.observe(canvas);
      return () => ro.disconnect();
    }
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    window.addEventListener("pointermove", onMove, { passive: true });
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return <canvas ref={ref} data-crystal={name} aria-hidden className={`pointer-events-none block ${className}`} />;
}

/** Тёмный фон из крупных граней: тот же камень, увиденный вблизи. */
export function Facets({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}>
      <rect width="1000" height="700" fill="#0f1a3a" />
      <path d="M0 0H430L250 260Z" fill="#13224c" />
      <path d="M430 0 690 330 250 260Z" fill="#182b60" />
      <path d="M430 0H820L690 330Z" fill="#1d3676" />
      <path d="M820 0H1000V240L690 330Z" fill="#172a5c" />
      <path d="M1000 240V560L690 330Z" fill="#1b3d73" />
      <path d="M690 330 1000 560V700H640Z" fill="#16305f" />
      <path d="M690 330 640 700 330 520Z" fill="#132650" />
      <path d="M250 260 690 330 330 520Z" fill="#101d42" />
      <path d="M0 0 250 260 0 430Z" fill="#0d1733" />
      <path d="M0 430 250 260 330 520 120 700H0Z" fill="#0c152f" />
      <path d="M330 520 640 700H120Z" fill="#0f1c3f" />
    </svg>
  );
}
