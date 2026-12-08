export interface MetricStripItem {
  label: string;
  value: string;
  detail?: string;
  emphasis?: "navy" | "teal" | "crimson" | "ochre" | "neutral";
}

interface MetricStripProps {
  items: MetricStripItem[];
}

const VALUE_COLOR = {
  navy: "text-[#60A5FA]",
  teal: "text-[#2DD4BF]",
  crimson: "text-[#F87171]",
  ochre: "text-[#FBBF24]",
  neutral: "text-[#F3F6FA]",
};

export function MetricStrip({ items }: MetricStripProps) {
  const colsClass =
    items.length <= 4
      ? "grid-cols-2 lg:grid-cols-4"
      : items.length === 5
      ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
      : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6";

  return (
    <div
      className={`grid divide-y divide-[#1F2735] border border-[#1F2735] bg-[#111622] lg:divide-x lg:divide-y-0 ${colsClass}`}
    >
      {items.map((item) => (
        <div key={item.label} className="px-4 py-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#8B949E]">
            {item.label}
          </p>
          <p
            className={`font-mono-num mt-1.5 text-2xl font-semibold tracking-tight ${
              VALUE_COLOR[item.emphasis || "neutral"]
            }`}
          >
            {item.value}
          </p>
          {item.detail && (
            <p className="mt-1 text-[11px] leading-tight text-[#8B949E]">{item.detail}</p>
          )}
        </div>
      ))}
    </div>
  );
}
