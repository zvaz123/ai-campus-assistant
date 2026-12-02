/**
 * Декоративная сцена с фирменным кристаллом для фона чата: большой гранёный кристалл
 * с мягким свечением и лучами, вокруг — три разных кристалла (призма, октаэдр, друза) и искры. Только фон:
 * pointer-events-none, низкая прозрачность, чтобы не мешать читать сообщения.
 */

/** Грани кристалла из логотипа (исходные координаты 1200×1200). */
const FACETS: [string, string][] = [
  ["M600 133 404 301 600 329Z", "#6c97f2"],
  ["M600 133 796 301 600 329Z", "#abc6fe"],
  ["M404 301 600 329 460 540Z", "#2c57c0"],
  ["M796 301 600 329 740 540Z", "#4570e0"],
  ["M600 329 460 540 600 540Z", "#52b7a9"],
  ["M600 329 600 540 740 540Z", "#88dccb"],
  ["M460 540 600 540 600 778Z", "#1f5baa"],
  ["M600 540 740 540 600 778Z", "#2f82d2"],
];

function Crystal({ className = "", style, outline = true }: { className?: string; style?: React.CSSProperties; outline?: boolean }) {
  return (
    <svg viewBox="390 120 420 670" className={className} style={style} fill="none">
      <g stroke="#b9c8ee" strokeOpacity={outline ? 0.6 : 0} strokeWidth="3" strokeLinejoin="round">
        {FACETS.map(([d, fill]) => (
          <path key={d} d={d} fill={fill} />
        ))}
      </g>
      {/* блик на верхней грани */}
      <path d="M600 150 470 285 560 300Z" fill="white" fillOpacity="0.35" />
    </svg>
  );
}

/** Шестигранная призма (вытянутый кварц) — бирюзовая. */
function Prism({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 40 100" width={size * 0.4} height={size} fill="none">
      <g stroke="#c7f0e8" strokeOpacity="0.55" strokeWidth="1" strokeLinejoin="round">
        <path d="M20 0 8 18 8 82 20 100Z" fill="#52b7a9" />
        <path d="M20 0 32 18 32 82 20 100Z" fill="#88dccb" />
        <path d="M20 0 8 18 20 24 32 18Z" fill="#c7f0e8" fillOpacity="0.8" />
      </g>
    </svg>
  );
}

/** Октаэдр («алмаз») — фиолетовый. */
function Octahedron({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 60 80" width={size * 0.75} height={size} fill="none">
      <g stroke="#ddd6fe" strokeOpacity="0.55" strokeWidth="1" strokeLinejoin="round">
        <path d="M30 0 6 40 30 48Z" fill="#a78bfa" />
        <path d="M30 0 54 40 30 48Z" fill="#c4b5fd" />
        <path d="M6 40 30 48 30 80Z" fill="#6d28d9" />
        <path d="M54 40 30 48 30 80Z" fill="#8b5cf6" />
      </g>
    </svg>
  );
}

/** Друза — три кристалла из одного основания, синие. */
function Cluster({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 80 80" width={size} height={size} fill="none">
      <g stroke="#b9c8ee" strokeOpacity="0.5" strokeWidth="1" strokeLinejoin="round">
        <path d="M22 78 12 40 20 30 28 40Z" fill="#2c57c0" />
        <path d="M58 78 52 46 60 36 68 46Z" fill="#2f82d2" />
        <path d="M40 78 32 22 40 4 48 22Z" fill="#4570e0" />
        <path d="M40 4 48 22 40 30Z" fill="#abc6fe" />
      </g>
    </svg>
  );
}

/** Осколки: у каждого своя форма, цвет, размер и ритм — без повторов логотипа. */
const SHARDS = [
  { left: "7%", top: "22%", Shape: Prism, size: 46, delay: "0s", dur: "12s", rot: -16, op: 0.4 },
  { left: "40%", top: "84%", Shape: Octahedron, size: 30, delay: "-4s", dur: "10s", rot: 14, op: 0.35 },
  { left: "54%", top: "8%", Shape: Cluster, size: 34, delay: "-7s", dur: "14s", rot: 0, op: 0.3 },
];

const SPARKS = [
  { left: "16%", top: "48%", delay: "0s" },
  { left: "48%", top: "30%", delay: "-1.6s" },
  { left: "74%", top: "78%", delay: "-2.8s" },
  { left: "90%", top: "22%", delay: "-0.8s" },
];

export function CrystalScene() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* главный кристалл справа: свечение, вращающиеся лучи, сам кристалл */}
      <div className="absolute right-[-6%] top-1/2 hidden h-[min(78vh,620px)] w-[min(42vw,460px)] -translate-y-1/2 md:block">
        <div className="absolute inset-[-10%] animate-glow-pulse rounded-full bg-[radial-gradient(circle,rgba(69,112,224,0.35),rgba(82,183,169,0.14)_45%,transparent_70%)] blur-2xl" />
        <div className="absolute left-1/2 top-1/2 h-[140%] w-[140%] -translate-x-1/2 -translate-y-1/2 animate-spin-slower opacity-40 [background:repeating-conic-gradient(from_0deg,rgba(171,198,254,0.16)_0deg_4deg,transparent_4deg_30deg)] [mask-image:radial-gradient(circle,black_25%,transparent_65%)]" />
        <Crystal className="relative h-full w-full animate-drift opacity-[0.22] drop-shadow-[0_0_40px_rgba(69,112,224,0.55)] dark:opacity-[0.28]" />
        {/* орбита с маленьким кристаллом */}
        <div className="absolute inset-[8%] animate-spin-slower rounded-full border border-dashed border-indigo-400/20 dark:border-indigo-300/15">
          <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 rounded-[3px] bg-gradient-to-br from-mint-300 to-indigo-400 opacity-70 shadow-[0_0_12px_2px_rgba(136,220,203,0.6)]" />
        </div>
      </div>

      {/* плавающие осколки */}
      {SHARDS.map(({ Shape, ...s }, i) => (
        <div key={i} className="absolute animate-drift" style={{ left: s.left, top: s.top, animationDelay: s.delay, animationDuration: s.dur }}>
          <div className="drop-shadow-[0_0_12px_rgba(108,151,242,0.5)]" style={{ transform: `rotate(${s.rot}deg)`, opacity: s.op }}>
            <Shape size={s.size} />
          </div>
        </div>
      ))}

      {/* искры */}
      {SPARKS.map((s, i) => (
        <span key={i} className="absolute h-1.5 w-1.5 animate-sparkle rounded-full bg-white shadow-[0_0_10px_3px_rgba(171,198,254,0.8)]" style={{ left: s.left, top: s.top, animationDelay: s.delay }} />
      ))}
    </div>
  );
}
