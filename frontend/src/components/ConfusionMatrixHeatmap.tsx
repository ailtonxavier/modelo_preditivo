interface BinaryConfusionProps {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export function BinaryConfusionMatrix({ tp, fp, tn, fn }: BinaryConfusionProps) {
  const total = tp + fp + tn + fn || 1;
  const pct = (v: number) => `${((100 * v) / total).toFixed(1)}%`;

  return (
    <div className="grid grid-cols-[96px_1fr_1fr] gap-2.5 text-xs">
      <div />
      <div className="pb-1 text-center font-semibold text-slate-500">
        Previsto: Normal
      </div>
      <div className="pb-1 text-center font-semibold text-slate-500">
        Previsto: Ataque
      </div>

      <div className="flex items-center justify-end pr-2 font-semibold text-slate-500">
        Real: Normal
      </div>
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-center">
        <p className="text-[11px] font-semibold text-emerald-700">Normal correto</p>
        <p className="font-mono-num mt-1 text-lg font-bold text-slate-900">
          {tn.toLocaleString("pt-BR")}
        </p>
        <p className="font-mono-num text-[11px] text-emerald-700">{pct(tn)}</p>
      </div>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-center">
        <p className="text-[11px] font-semibold text-amber-700">Falso alarme</p>
        <p className="font-mono-num mt-1 text-lg font-bold text-slate-900">
          {fp.toLocaleString("pt-BR")}
        </p>
        <p className="font-mono-num text-[11px] text-amber-700">{pct(fp)}</p>
      </div>

      <div className="flex items-center justify-end pr-2 font-semibold text-slate-500">
        Real: Ataque
      </div>
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-center">
        <p className="text-[11px] font-semibold text-rose-700">Ataque perdido</p>
        <p className="font-mono-num mt-1 text-lg font-bold text-slate-900">
          {fn.toLocaleString("pt-BR")}
        </p>
        <p className="font-mono-num text-[11px] text-rose-700">{pct(fn)}</p>
      </div>
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-center">
        <p className="text-[11px] font-semibold text-blue-700">Ataque detectado</p>
        <p className="font-mono-num mt-1 text-lg font-bold text-slate-900">
          {tp.toLocaleString("pt-BR")}
        </p>
        <p className="font-mono-num text-[11px] text-blue-700">{pct(tp)}</p>
      </div>
    </div>
  );
}
