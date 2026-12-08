import { useState } from "react";
import { ChevronDown, ChevronUp, Info } from "lucide-react";

export interface GlossaryItem {
  term: string;
  explanation: string;
}

interface StatsGuideProps {
  title: string;
  subtitle?: string;
  items: GlossaryItem[];
  defaultOpen?: boolean;
}

export function StatsGuide({
  title,
  subtitle,
  items,
  defaultOpen = false,
}: StatsGuideProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border border-[#1F2735] bg-[#0E1420]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#131B2A]"
      >
        <div className="flex items-center gap-2.5">
          <Info className="h-4 w-4 shrink-0 text-[#60A5FA]" />
          <div>
            <span className="text-xs font-semibold text-[#F3F6FA]">{title}</span>
            {subtitle && (
              <span className="ml-2 hidden text-xs text-[#8B949E] sm:inline">
                — {subtitle}
              </span>
            )}
          </div>
        </div>
        <span className="inline-flex items-center gap-1 font-mono-num text-[11px] text-[#60A5FA]">
          {open ? "Ocultar" : "Ler explicação"}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {open && (
        <div className="grid grid-cols-1 gap-3 border-t border-[#1C2432] p-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.term}
              className="border border-[#1F2735] bg-[#111622] px-3.5 py-3"
            >
              <p className="font-mono-num text-[11px] font-semibold uppercase tracking-wide text-[#60A5FA]">
                {item.term}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#9FB0C3]">
                {item.explanation}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
