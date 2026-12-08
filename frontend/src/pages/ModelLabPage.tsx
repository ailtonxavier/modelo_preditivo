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
import { ChartCard } from "../components/ChartCard";
import { BinaryConfusionMatrix } from "../components/ConfusionMatrixHeatmap";
import type { ModelsMetricsResponse } from "../types/api";

interface ModelLabPageProps {
  data: ModelsMetricsResponse;
  onRetrained: () => Promise<void>;
}

const pct = (v?: number | null) => (v !== undefined && v !== null ? `${(v * 100).toFixed(2)}%` : "—");

function modelLabelPt(id: string): string {
  if (id === "lightgbm") return "LightGBM";
  if (id === "random_forest") return "Floresta Aleatória";
  if (id === "logistic_regression") return "Regressão Logística";
  return id;
}

export function ModelLabPage({ data }: ModelLabPageProps) {
  const [selectedModelId, setSelectedModelId] = useState<string>(data.champion_model_id || "lightgbm");
  const [threshold, setThreshold] = useState<number>(0.5);

  const activeModel = data.binary_models[selectedModelId] || data.binary_models.lightgbm;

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
    return grid.map((fpr) => ({
      fpr,
      lightgbm: interp(data.binary_models.lightgbm.roc_curve, fpr),
      random_forest: interp(data.binary_models.random_forest.roc_curve, fpr),
      logistic_regression: interp(data.binary_models.logistic_regression.roc_curve, fpr),
      baseline: fpr,
    }));
  }, [data]);

  const featureImpData = activeModel.feature_importances.slice(0, 12).map((f) => ({
    name: f.feature,
    label: f.label,
    importancePct: Number((f.importance * 100).toFixed(2)),
  }));

  const multiclassBarData = data.multiclass_model.per_class.map((c) => ({
    category: c.category,
    Precisão: Number((c.precision * 100).toFixed(1)),
    Sensibilidade: Number((c.recall * 100).toFixed(1)),
    "F1-Score": Number((c.f1 * 100).toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      {/* Seletor de modelo */}
      <div className="flex flex-wrap items-center gap-2 border border-[#1F2735] bg-[#111622] px-5 py-3.5">
        <span className="mr-2 font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#8B949E]">
          Selecionar Modelo:
        </span>
        {Object.values(data.binary_models).map((m) => {
          const active = m.model_id === selectedModelId;
          return (
            <button
              key={m.model_id}
              type="button"
              onClick={() => setSelectedModelId(m.model_id)}
              className={`border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-[#60A5FA] bg-[#1D4ED8] text-white"
                  : "border-[#2B3545] bg-[#0D121B] text-[#9FB0C3] hover:border-[#60A5FA] hover:text-[#E6EDF3]"
              }`}
            >
              {modelLabelPt(m.model_id)}
              <span className="font-mono-num ml-2 text-[11px] opacity-85">
                AUC {pct(m.metrics.roc_auc)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Curva ROC + Importância das Variáveis */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ChartCard
          figureNumber="GRÁFICO 1"
          title="Curva ROC Comparativa"
          subtitle="Quanto mais próxima do canto superior esquerdo, maior a capacidade do modelo de separar tráfego normal de ataques"
          footnote="O eixo horizontal mostra a Taxa de Falsos Alarmes e o eixo vertical mostra a Taxa de Detecção (Sensibilidade). A linha tracejada representa um classificador aleatório (50%). A área sob cada curva é o valor de AUC-ROC."
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rocComparison} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" />
                <XAxis
                  dataKey="fpr"
                  stroke="#9FB0C3"
                  fontSize={11}
                  label={{ value: "Taxa de Falsos Alarmes", position: "insideBottomRight", offset: -4, fill: "#9FB0C3", fontSize: 11 }}
                />
                <YAxis domain={[0, 1]} stroke="#9FB0C3" fontSize={11} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                <Line type="monotone" dataKey="lightgbm" name="LightGBM" stroke="#60A5FA" strokeWidth={2.4} dot={false} />
                <Line type="monotone" dataKey="random_forest" name="Floresta Aleatória" stroke="#2DD4BF" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="logistic_regression" name="Regressão Logística" stroke="#FBBF24" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="baseline" name="Referência Aleatória" stroke="#64748B" strokeDasharray="5 5" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          figureNumber="GRÁFICO 2"
          title={`Variáveis Mais Importantes — ${modelLabelPt(activeModel.model_id)}`}
          subtitle="As 12 colunas da base de dados que mais ajudaram o modelo a tomar decisões (%)"
          footnote="Nos modelos de árvore (LightGBM e Floresta Aleatória), a importância mede quanto cada variável reduziu o erro ao dividir os dados. Na Regressão Logística, reflete a magnitude relativa dos pesos (coeficientes) após padronização."
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={featureImpData} layout="vertical" margin={{ top: 4, right: 20, left: 16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" horizontal={false} />
                <XAxis type="number" stroke="#9FB0C3" fontSize={11} unit="%" />
                <YAxis dataKey="name" type="category" stroke="#E6EDF3" fontSize={11} width={110} tickLine={false} />
                <Tooltip formatter={(v: number) => [`${v.toFixed(2)}%`, "Importância"]} />
                <Bar dataKey="importancePct" name="Importância (%)" fill="#60A5FA" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Ponto de Corte + Matriz de Confusão */}
      <ChartCard
        figureNumber="GRÁFICO 3"
        title={`Ajuste do Ponto de Corte e Matriz de Confusão — ${modelLabelPt(activeModel.model_id)}`}
        subtitle="Arraste o controle para testar diferentes pontos de corte: valores menores detectam mais ataques, mas geram mais falsos alarmes"
        footnote="A Matriz de Confusão cruza a classe real com a previsão do modelo: VN (Acerto Normal) e VP (Ataque Detectado) são acertos; FP (Falso Alarme) bloqueia tráfego legítimo; FN (Ataque Perdido) deixa uma intrusão passar. Reduzir o ponto de corte diminui FN, mas tende a aumentar FP."
        rightSlot={
          <div className="flex items-center gap-3 border border-[#2B3545] bg-[#0D121B] px-3 py-1.5">
            <span className="font-mono-num text-[11px] text-[#9FB0C3]">Ponto de corte:</span>
            <input
              type="range"
              min={0.05}
              max={0.95}
              step={0.05}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-36 accent-[#60A5FA]"
            />
            <span className="font-mono-num w-11 text-right text-xs font-semibold text-[#60A5FA]">
              {Math.round(threshold * 100)}%
            </span>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="h-72 xl:col-span-7">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activeModel.threshold_analysis} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" />
                <XAxis dataKey="threshold" stroke="#9FB0C3" fontSize={11} />
                <YAxis domain={[0, 1]} stroke="#9FB0C3" fontSize={11} />
                <Tooltip formatter={(v: number) => `${(v * 100).toFixed(2)}%`} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                <ReferenceLine x={activeThresholdPoint.threshold} stroke="#60A5FA" strokeDasharray="3 3" strokeWidth={2} />
                <Line type="monotone" dataKey="precision" name="Precisão" stroke="#3B82F6" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="recall" name="Sensibilidade (Recall)" stroke="#2DD4BF" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="f1" name="F1-Score" stroke="#60A5FA" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="fpr" name="Falsos Alarmes" stroke="#F87171" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-4 xl:col-span-5">
            <div className="grid grid-cols-4 divide-x divide-[#1F2735] border border-[#1F2735] bg-[#0D121B]">
              <div className="p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase text-[#8B949E]">F1-Score</p>
                <p className="font-mono-num mt-0.5 text-sm font-semibold text-[#60A5FA]">
                  {pct(activeThresholdPoint.f1)}
                </p>
              </div>
              <div className="p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase text-[#8B949E]">Precisão</p>
                <p className="font-mono-num mt-0.5 text-sm font-semibold text-[#3B82F6]">
                  {pct(activeThresholdPoint.precision)}
                </p>
              </div>
              <div className="p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase text-[#8B949E]">Recall</p>
                <p className="font-mono-num mt-0.5 text-sm font-semibold text-[#2DD4BF]">
                  {pct(activeThresholdPoint.recall)}
                </p>
              </div>
              <div className="p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase text-[#8B949E]">Falsos Al.</p>
                <p className="font-mono-num mt-0.5 text-sm font-semibold text-[#F87171]">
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

      {/* Desempenho por tipo de ataque */}
      <ChartCard
        figureNumber="GRÁFICO 4"
        title="Desempenho na Classificação por Tipo de Ataque (10 Categorias)"
        subtitle={`Modelo LightGBM Multiclasse — Acurácia global: ${pct(data.multiclass_model.accuracy)}. Categorias raras como Worms e Shellcode têm menos exemplos na base, o que explica a menor pontuação.`}
        footnote="Classes com alto volume e assinatura distinta (como Normal e Generic) atingem F1 elevado. Já ataques minoritários (Worms, Analysis, Backdoor) possuem poucos exemplos no treino e comportamento semelhante a Exploits ou DoS, gerando maior confusão entre si."
      >
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={multiclassBarData} margin={{ top: 8, right: 16, left: 0, bottom: 34 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" vertical={false} />
              <XAxis dataKey="category" stroke="#9FB0C3" fontSize={11} angle={-24} textAnchor="end" interval={0} />
              <YAxis domain={[0, 100]} stroke="#9FB0C3" fontSize={11} unit="%" />
              <Tooltip formatter={(v: number) => [`${v}%`, ""]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Precisão" fill="#3B82F6" radius={[2, 2, 0, 0]} />
              <Bar dataKey="Sensibilidade" fill="#2DD4BF" radius={[2, 2, 0, 0]} />
              <Bar dataKey="F1-Score" fill="#60A5FA" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>
    </div>
  );
}
