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
    <div className="grid grid-cols-[105px_1fr_1fr] gap-2 text-xs">
      <div />
      <div className="border-b border-[#485364] pb-1.5 text-center font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#9FB0C3]">
        Previsto: Normal
      </div>
      <div className="border-b border-[#485364] pb-1.5 text-center font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#9FB0C3]">
        Previsto: Ataque
      </div>

      <div className="flex items-center justify-end pr-2 font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#9FB0C3]">
        Real: Normal
      </div>
      <div className="border border-[#2DD4BF]/35 bg-[#2DD4BF]/10 p-3.5 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#2DD4BF]">
          Acerto Normal (VN)
        </p>
        <p className="font-mono-num mt-1 text-lg font-semibold text-[#F3F6FA]">
          {tn.toLocaleString("pt-BR")}
        </p>
        <p className="font-mono-num mt-0.5 text-[11px] text-[#9FB0C3]">{pct(tn)}</p>
      </div>
      <div className="border border-[#FBBF24]/35 bg-[#FBBF24]/10 p-3.5 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FBBF24]">
          Falso Alarme (FP)
        </p>
        <p className="font-mono-num mt-1 text-lg font-semibold text-[#F3F6FA]">
          {fp.toLocaleString("pt-BR")}
        </p>
        <p className="font-mono-num mt-0.5 text-[11px] text-[#9FB0C3]">{pct(fp)}</p>
      </div>

      <div className="flex items-center justify-end pr-2 font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#9FB0C3]">
        Real: Ataque
      </div>
      <div className="border border-[#F87171]/35 bg-[#F87171]/10 p-3.5 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F87171]">
          Ataque Perdido (FN)
        </p>
        <p className="font-mono-num mt-1 text-lg font-semibold text-[#F3F6FA]">
          {fn.toLocaleString("pt-BR")}
        </p>
        <p className="font-mono-num mt-0.5 text-[11px] text-[#9FB0C3]">{pct(fn)}</p>
      </div>
      <div className="border border-[#60A5FA]/35 bg-[#60A5FA]/12 p-3.5 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#60A5FA]">
          Ataque Detectado (VP)
        </p>
        <p className="font-mono-num mt-1 text-lg font-semibold text-[#F3F6FA]">
          {tp.toLocaleString("pt-BR")}
        </p>
        <p className="font-mono-num mt-0.5 text-[11px] text-[#9FB0C3]">{pct(tp)}</p>
      </div>
    </div>
  );
}
