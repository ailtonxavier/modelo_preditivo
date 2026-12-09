import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, Sparkles } from "lucide-react";
import { ChartCard } from "../components/ChartCard";
import { BinaryConfusionMatrix } from "../components/ConfusionMatrixHeatmap";
import type { ModelsMetricsResponse } from "../types/api";

interface ModelLabPageProps {
  data: ModelsMetricsResponse;
}

const pct = (v?: number | null) => (v !== undefined && v !== null ? `${(v * 100).toFixed(2)}%` : "—");

export function ModelLabPage({ data }: ModelLabPageProps) {
  const [selectedModelId, setSelectedModelId] = useState<string>(data.champion_model_id || "svm");
  const [threshold, setThreshold] = useState<number>(0.5);

  const models = Object.values(data.binary_models);
  const activeModel = data.binary_models[selectedModelId] || models[0];
  const methodology = data.importance_methodology;

  const activeThresholdPoint = useMemo(() => {
    const pts = activeModel.threshold_analysis;
    return (
      pts.reduce((prev, curr) =>
        Math.abs(curr.threshold - threshold) < Math.abs(prev.threshold - threshold) ? curr : prev
      ) || pts[0]
    );
  }, [activeModel, threshold]);

  const rocComparison = useMemo(() => {
    const grid = Array.from({ length: 41 }, (_, i) => Number((i * 0.025).toFixed(3)));
    const interp = (curve: { x: number; y: number }[], targetX: number) => {
      if (!curve.length) return 0;
      for (let i = 1; i < curve.length; i++) {
        if (curve[i].x >= targetX) {
          const x0 = curve[i - 1].x;
          const y0 = curve[i - 1].y;
          const x1 = curve[i].x;
          const y1 = curve[i].y;
          if (x1 === x0) return y1;
          return Number((y0 + ((targetX - x0) / (x1 - x0)) * (y1 - y0)).toFixed(4));
        }
      }
      return curve[curve.length - 1].y;
    };
    const svmCurve = data.binary_models.svm?.roc_curve || [];
    const knnCurve = data.binary_models.knn?.roc_curve || [];
    return grid.map((fpr) => ({
      fpr,
      svm: interp(svmCurve, fpr),
      knn: interp(knnCurve, fpr),
      baseline: fpr,
    }));
  }, [data]);

  const featureImpData = activeModel.feature_importances.slice(0, 10).map((f) => ({
    name: f.feature,
    label: f.label,
    importancePct: Number((f.importance * 100).toFixed(1)),
    aucDropPp: Number((f.auc_drop * 100).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      {/* Cartões clicáveis explicando SVM e KNN */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {models.map((m) => {
          const active = m.model_id === selectedModelId;
          const isSvm = m.model_id === "svm";
          return (
            <button
              key={m.model_id}
              type="button"
              onClick={() => setSelectedModelId(m.model_id)}
              className={`rounded-2xl border p-5 text-left transition-all ${
                active
                  ? "border-blue-500 bg-white ring-2 ring-blue-100 shadow-sm"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block h-2.5 w-2.5 rounded-full ${
                        isSvm ? "bg-blue-600" : "bg-emerald-500"
                      }`}
                    />
                    <h3 className="text-base font-bold text-slate-900">{m.model_name}</h3>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{m.description}</p>
                </div>
                {active && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Selecionado
                  </span>
                )}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                <div>
                  <p className="text-[11px] text-slate-500">AUC-ROC</p>
                  <p className="font-mono-num text-sm font-bold text-blue-600">
                    {pct(m.metrics.roc_auc)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Acurácia</p>
                  <p className="font-mono-num text-sm font-bold text-slate-800">
                    {pct(m.metrics.accuracy)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">F1-Score</p>
                  <p className="font-mono-num text-sm font-bold text-emerald-600">
                    {pct(m.metrics.f1)}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[11px] text-slate-500">{m.how_it_works}</p>
            </button>
          );
        })}
      </div>

      {/* Curva ROC + Variáveis mais importantes do modelo */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Curva ROC: SVM vs KNN"
          subtitle="Quanto mais próxima do canto superior esquerdo, melhor o modelo distingue normal de ataque"
          tip="A linha tracejada representa um palpite aleatório (50%). Tanto o SVM (azul) quanto o KNN (verde) ficam bem próximos do topo esquerdo."
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rocComparison} margin={{ top: 8, right: 16, left: 0, bottom: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="fpr"
                  stroke="#64748b"
                  fontSize={11}
                  label={{
                    value: "Taxa de Falsos Alarmes",
                    position: "insideBottom",
                    offset: -6,
                    fill: "#64748b",
                    fontSize: 11,
                  }}
                />
                <YAxis domain={[0, 1]} stroke="#64748b" fontSize={11} />
                <Tooltip formatter={(v: number) => `${(v * 100).toFixed(1)}%`} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                <Line type="monotone" dataKey="svm" name="SVM" stroke="#2563eb" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="knn" name="KNN" stroke="#10b981" strokeWidth={2.5} dot={false} />
                <Line
                  type="monotone"
                  dataKey="baseline"
                  name="Aleatório (50%)"
                  stroke="#94a3b8"
                  strokeDasharray="5 5"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title={`Top 10 Variáveis Mais Importantes — ${activeModel.short_name}`}
          subtitle="Participação relativa (%) medida pela queda no AUC-ROC ao embaralhar cada coluna"
          tip="Valores mais altos indicam que o modelo depende fortemente daquela variável. Se ela for embaralhada, a qualidade das previsões cai de forma imediata."
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={featureImpData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" stroke="#64748b" fontSize={11} unit="%" />
                <YAxis dataKey="name" type="category" stroke="#334155" fontSize={11} width={108} tickLine={false} />
                <Tooltip
                  formatter={(_val: number, _name: string, props: { payload?: { label?: string; importancePct?: number; aucDropPp?: number } }) => [
                    `${props.payload?.importancePct ?? 0}% (queda de ${props.payload?.aucDropPp ?? 0} p.p. no AUC)`,
                    props.payload?.label || "Importância",
                  ]}
                />
                <Bar
                  dataKey="importancePct"
                  name="Importância (%)"
                  fill={activeModel.model_id === "svm" ? "#2563eb" : "#10b981"}
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Explicação clara de COMO chegamos nas variáveis mais importantes */}
      <ChartCard
        title="Como chegamos na conclusão das variáveis mais importantes?"
        subtitle={methodology.method_name}
        tip="Usar Importância por Permutação garante uma comparação 100% justa entre KNN (que não tem coeficientes) e SVM (que usa fronteira linear), sempre confirmada pelas estatísticas reais da base."
        rightSlot={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
            <Sparkles className="h-3.5 w-3.5" />
            Metodologia Transparente
          </span>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">{methodology.summary}</p>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {methodology.steps.map((s) => (
            <div
              key={s.step}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                {s.step}
              </span>
              <h4 className="mt-2.5 text-sm font-semibold text-slate-900">{s.title}</h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{s.description}</p>
            </div>
          ))}
        </div>

        {/* Tabela consenso entre SVM, KNN e Dados Brutos */}
        <div className="mt-6 overflow-x-auto">
          <table className="table-friendly">
            <thead>
              <tr>
                <th className="text-left">Variável</th>
                <th className="text-left">O que representa</th>
                <th className="text-right">Peso no SVM</th>
                <th className="text-right">Peso no KNN</th>
                <th className="text-right">Separação nos Dados</th>
              </tr>
            </thead>
            <tbody>
              {methodology.consensus_top_features.map((item) => (
                <tr key={item.feature}>
                  <td>
                    <span className="font-mono-num font-semibold text-slate-900">{item.feature}</span>
                    <p className="text-xs text-slate-500">{item.label}</p>
                  </td>
                  <td className="max-w-xs text-xs text-slate-600">{item.description}</td>
                  <td className="font-mono-num text-right font-semibold text-blue-600">
                    {item.svm_importance_pct.toFixed(1)}%
                  </td>
                  <td className="font-mono-num text-right font-semibold text-emerald-600">
                    {item.knn_importance_pct.toFixed(1)}%
                  </td>
                  <td className="font-mono-num text-right text-slate-700">
                    {item.effect_size !== null ? item.effect_size.toFixed(2) : "Categórica"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      {/* Ponto de corte + Matriz de Confusão */}
      <ChartCard
        title={`Sensibilidade (Ponto de Corte) e Matriz de Confusão — ${activeModel.short_name}`}
        subtitle="Mova o controle para ver o equilíbrio entre detectar mais ataques e evitar falsos alarmes"
        tip="Um ponto de corte menor deixa o sistema mais rígido (detecta mais ataques, mas gera mais falsos alarmes). Um ponto de corte maior reduz falsos alarmes, mas pode deixar ataques passarem."
        rightSlot={
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
            <span className="text-xs font-medium text-slate-600">Ponto de corte:</span>
            <input
              type="range"
              min={0.1}
              max={0.9}
              step={0.05}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-32 accent-blue-600"
            />
            <span className="font-mono-num w-10 text-right text-xs font-bold text-blue-700">
              {Math.round(threshold * 100)}%
            </span>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-72 lg:col-span-7">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activeModel.threshold_analysis} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="threshold"
                  stroke="#64748b"
                  fontSize={11}
                  tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
                />
                <YAxis
                  domain={[0, 1]}
                  stroke="#64748b"
                  fontSize={11}
                  tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
                />
                <Tooltip formatter={(v: number) => `${(v * 100).toFixed(1)}%`} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                <ReferenceLine x={activeThresholdPoint.threshold} stroke="#2563eb" strokeDasharray="3 3" strokeWidth={2} />
                <Line type="monotone" dataKey="precision" name="Precisão" stroke="#0ea5e9" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="recall" name="Recall (Detecção)" stroke="#10b981" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="f1" name="F1-Score" stroke="#2563eb" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="fpr" name="Falsos Alarmes" stroke="#f43f5e" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="grid grid-cols-4 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">F1</p>
                <p className="font-mono-num mt-0.5 text-sm font-bold text-blue-600">
                  {pct(activeThresholdPoint.f1)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">Precisão</p>
                <p className="font-mono-num mt-0.5 text-sm font-bold text-sky-600">
                  {pct(activeThresholdPoint.precision)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">Recall</p>
                <p className="font-mono-num mt-0.5 text-sm font-bold text-emerald-600">
                  {pct(activeThresholdPoint.recall)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">Falsos Al.</p>
                <p className="font-mono-num mt-0.5 text-sm font-bold text-rose-600">
                  {pct(activeThresholdPoint.fpr)}
                </p>
              </div>
            </div>

            <BinaryConfusionMatrix
              tp={activeThresholdPoint.tp}
              fp={activeThresholdPoint.fp}
              tn={activeThresholdPoint.tn}
              fn={activeThresholdPoint.fn}
            />
          </div>
        </div>
      </ChartCard>
    </div>
  );
}
