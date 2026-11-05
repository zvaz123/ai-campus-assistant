import { GraduationCap } from "lucide-react";

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm shadow-indigo-600/30"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <GraduationCap style={{ width: size * 0.58, height: size * 0.58 }} strokeWidth={2} />
    </span>
  );
}

export function Brand({ subtitle, compact = false }: { subtitle?: string; compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <BrandMark size={compact ? 32 : 36} />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[15px] font-semibold tracking-tight">AI Campus Assistant</div>
        {subtitle ? <div className="truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</div> : null}
      </div>
    </div>
  );
}
