import type { ReactNode } from "react";
import { Lightbulb } from "lucide-react";

interface ChartCardProps {
  title: string;
  subtitle?: string;
  tip?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  subtitle,
  tip,
  rightSlot,
  children,
  className = "",
}: ChartCardProps) {
  return (
    <section
      className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
          )}
        </div>
        {rightSlot && <div className="flex shrink-0 items-center gap-2">{rightSlot}</div>}
      </div>

      <div className="p-6">{children}</div>

      {tip && (
        <div className="flex items-start gap-2.5 border-t border-slate-100 bg-slate-50/80 px-6 py-3.5 text-xs leading-relaxed text-slate-600">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <p>{tip}</p>
        </div>
      )}
    </section>
  );
}
