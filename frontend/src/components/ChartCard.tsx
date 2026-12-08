import type { ReactNode } from "react";

interface ChartCardProps {
  figureNumber?: string;
  title: string;
  subtitle?: string;
  footnote?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function ChartCard({
  figureNumber,
  title,
  subtitle,
  footnote,
  rightSlot,
  children,
  className = "",
}: ChartCardProps) {
  return (
    <section
      className={`border border-[#1F2735] bg-[#111622] shadow-[0_2px_10px_rgba(0,0,0,0.28)] ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1C2432] px-5 py-4">
        <div className="min-w-0">
          {figureNumber && (
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-[#60A5FA]">
              {figureNumber}
            </p>
          )}
          <h3 className="font-serif-editorial mt-0.5 text-base font-semibold leading-snug text-[#F3F6FA]">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-xs leading-relaxed text-[#8B949E]">{subtitle}</p>
          )}
        </div>
        {rightSlot && <div className="flex shrink-0 items-center gap-2">{rightSlot}</div>}
      </div>

      <div className="p-5">{children}</div>

      {footnote && (
        <div className="border-t border-[#1C2432] bg-[#0D121B] px-5 py-2.5 text-[11px] leading-relaxed text-[#9FB0C3]">
          <span className="font-semibold text-[#E6EDF3]">Nota metodológica: </span>
          {footnote}
        </div>
      )}
    </section>
  );
}
