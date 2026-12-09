import { useState } from "react";
import { ChevronDown, ChevronUp, HelpCircle } from "lucide-react";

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
    <div className="overflow-hidden rounded-2xl border border-blue-100 bg-blue-50/50">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-blue-50"
      >
        <div className="flex items-center gap-2.5">
          <HelpCircle className="h-4 w-4 shrink-0 text-blue-600" />
          <div>
            <span className="text-sm font-semibold text-slate-800">{title}</span>
            {subtitle && (
              <span className="ml-2 hidden text-xs text-slate-500 sm:inline">
                — {subtitle}
              </span>
            )}
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700">
          {open ? "Ocultar" : "Ver explicação"}
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {open && (
        <div className="grid grid-cols-1 gap-3 border-t border-blue-100 bg-white/80 p-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.term}
              className="rounded-xl border border-slate-200/80 bg-white p-3.5"
            >
              <p className="text-xs font-semibold text-blue-700">{item.term}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {item.explanation}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
