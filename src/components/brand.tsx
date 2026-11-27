/* eslint-disable @next/next/no-img-element */

/** Логотип университета (public/logo.svg). glow — мягкое фирменное свечение вокруг. */
export function BrandMark({ size = 36, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }} aria-hidden>
      {glow ? (
        <span className="absolute inset-[-35%] animate-glow-pulse rounded-full bg-[radial-gradient(circle,rgba(69,112,224,0.45),rgba(82,183,169,0.15)_45%,transparent_70%)] blur-xl" />
      ) : null}
      <img
        src="/logo.svg"
        alt=""
        width={size}
        height={size}
        draggable={false}
        className="relative h-full w-full select-none rounded-[22%] shadow-sm shadow-indigo-900/20 ring-1 ring-black/5 dark:ring-white/10"
      />
    </span>
  );
}

export function Brand({ subtitle, compact = false }: { subtitle?: string; compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <BrandMark size={compact ? 32 : 38} />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[15px] font-semibold tracking-tight">
          <span className="text-indigo-600 dark:text-indigo-400">AI</span> Campus Assistant
        </div>
        {subtitle ? <div className="truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</div> : null}
      </div>
    </div>
  );
}
