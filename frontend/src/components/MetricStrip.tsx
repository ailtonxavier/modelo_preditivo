export interface MetricStripItem {
  label: string;
  value: string;
  detail?: string;
  tone?: "blue" | "emerald" | "amber" | "rose" | "slate";
}

interface MetricStripProps {
  items: MetricStripItem[];
}

const VALUE_COLOR = {
  blue: "text-blue-600",
  emerald: "text-emerald-600",
  amber: "text-amber-600",
  rose: "text-rose-600",
  slate: "text-slate-900",
};

const BORDER_ACCENT = {
  blue: "border-t-blue-500",
  emerald: "border-t-emerald-500",
  amber: "border-t-amber-500",
  rose: "border-t-rose-500",
  slate: "border-t-slate-400",
};

export function MetricStrip({ items }: MetricStripProps) {
  const colsClass =
    items.length <= 3
      ? "grid-cols-1 sm:grid-cols-3"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <div className={`grid gap-4 ${colsClass}`}>
      {items.map((item) => {
        const tone = item.tone || "slate";
        return (
          <div
            key={item.label}
            className={`rounded-2xl border border-slate-200 border-t-4 bg-white p-5 shadow-xs ${BORDER_ACCENT[tone]}`}
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p
              className={`font-mono-num mt-2 text-2xl font-bold tracking-tight ${VALUE_COLOR[tone]}`}
            >
              {item.value}
            </p>
            {item.detail && (
              <p className="mt-1 text-xs text-slate-500">{item.detail}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
