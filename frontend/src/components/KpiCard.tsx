import type { LucideIcon } from "lucide-react";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  accent?: "cyan" | "emerald" | "amber" | "rose" | "blue";
}

const ACCENT_MAP = {
  cyan: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
  emerald: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  amber: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  rose: "text-rose-400 bg-rose-500/10 border-rose-500/20",
  blue: "text-blue-400 bg-blue-500/10 border-blue-500/20",
};

export function KpiCard({ title, value, subtitle, icon: Icon, accent = "cyan" }: KpiCardProps) {
  return (
    <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-4 backdrop-blur-sm transition-colors hover:border-slate-700">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</p>
          <p className="font-mono-num mt-2 text-2xl font-semibold tracking-tight text-slate-50">
            {value}
          </p>
          {subtitle && <p className="mt-1 text-xs text-slate-400">{subtitle}</p>}
        </div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${ACCENT_MAP[accent]}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}
