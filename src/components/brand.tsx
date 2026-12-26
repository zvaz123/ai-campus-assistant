/* eslint-disable @next/next/no-img-element */

/** Логотип университета (public/logo.svg). */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-flex shrink-0" style={{ width: size, height: size }} aria-hidden>
      <img
        src="/logo.svg"
        alt=""
        width={size}
        height={size}
        draggable={false}
        className="h-full w-full select-none rounded-[22%] ring-1 ring-black/5 dark:ring-white/10"
      />
    </span>
  );
}

export function Brand({ subtitle, compact = false }: { subtitle?: string; compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <BrandMark size={compact ? 32 : 38} />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-sm font-semibold tracking-tight">
          <span className="text-indigo-600 dark:text-indigo-400">AI</span> Campus Assistant
        </div>
        {subtitle ? <div className="truncate text-xs text-slate-600 dark:text-slate-400">{subtitle}</div> : null}
      </div>
    </div>
  );
}
