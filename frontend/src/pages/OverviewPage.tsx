import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, Award } from "lucide-react";
import { ChartCard } from "../components/ChartCard";
import { MetricStrip } from "../components/MetricStrip";
import { StatsGuide } from "../components/StatsGuide";
import type { OverviewResponse } from "../types/api";

interface OverviewPageProps {
  data: OverviewResponse;
  onNavigate: (tab: "models" | "eda") => void;
}

const pct = (v?: number) => (v !== undefined && v !== null ? `${(v * 100).toFixed(2)}%` : "—");

export function OverviewPage({ data, onNavigate }: OverviewPageProps) {
  const { champion_metrics, dataset_summary, model_comparison, attack_cat_distribution } = data;

  const modelChartData = model_comparison.map((m) => ({
    name: m.short_name,
    "AUC-ROC": Number((m.roc_auc * 100).toFixed(2)),
    Acurácia: Number((m.accuracy * 100).toFixed(2)),
    Precisão: Number((m.precision * 100).toFixed(2)),
    Recall: Number((m.recall * 100).toFixed(2)),
    "F1-Score": Number((m.f1 * 100).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <MetricStrip
        items={[
          {
            label: "Melhor Modelo (AUC-ROC)",
            value: pct(champion_metrics.roc_auc),
            detail: data.champion_model_id.toUpperCase(),
            tone: "blue",
          },
          {
            label: "Acurácia no Teste",
            value: pct(champion_metrics.accuracy),
            detail: `${dataset_summary.test_records.toLocaleString("pt-BR")} conexões avaliadas`,
            tone: "slate",
          },
          {
            label: "Precisão dos Alertas",
            value: pct(champion_metrics.precision),
            detail: "Acertos quando sinaliza ataque",
            tone: "emerald",
          },
          {
            label: "Ataques Detectados (Recall)",
            value: pct(champion_metrics.recall),
            detail: `F1-Score de ${pct(champion_metrics.f1)}`,
            tone: "amber",
          },
        ]}
      />

      {/* Comparação direta SVM vs KNN */}
      <ChartCard
        title="Comparação Direta: SVM vs KNN"
        subtitle={`Treinados em ${dataset_summary.train_records.toLocaleString("pt-BR")} conexões (${data.train_file}) e testados em ${dataset_summary.test_records.toLocaleString("pt-BR")} conexões (${data.test_file}).`}
        tip="O SVM alcança maior AUC-ROC e detecta mais ataques (maior Recall), enquanto o KNN entrega Precisão muito alta (menos falsos alarmes). Ambos usam exatamente o mesmo pré-processamento."
        rightSlot={
          <button
            type="button"
            onClick={() => onNavigate("models")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700"
          >
            Ver detalhes e variáveis
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        }
      >
        <div className="overflow-x-auto">
          <table className="table-friendly">
            <thead>
              <tr>
                <th className="text-left">Modelo</th>
                <th className="text-right">AUC-ROC</th>
                <th className="text-right">Acurácia</th>
                <th className="text-right">Precisão</th>
                <th className="text-right">Recall</th>
                <th className="text-right">F1-Score</th>
                <th className="text-right">Falsos Alarmes</th>
              </tr>
            </thead>
            <tbody>
              {model_comparison.map((row) => {
                const isChamp = row.model_id === data.champion_model_id;
                return (
                  <tr key={row.model_id} className={isChamp ? "bg-blue-50/50" : ""}>
                    <td className="font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{row.model_name}</span>
                        {isChamp && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                            <Award className="h-3 w-3" />
                            Melhor
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="font-mono-num text-right font-semibold text-blue-600">
                      {pct(row.roc_auc)}
                    </td>
                    <td className="font-mono-num text-right text-slate-800">
                      {pct(row.accuracy)}
                    </td>
                    <td className="font-mono-num text-right text-slate-800">
                      {pct(row.precision)}
                    </td>
                    <td className="font-mono-num text-right text-slate-800">
                      {pct(row.recall)}
                    </td>
                    <td className="font-mono-num text-right font-semibold text-emerald-600">
                      {pct(row.f1)}
                    </td>
                    <td className="font-mono-num text-right text-rose-600">
                      {pct(row.fpr)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ChartCard>

      {/* Gráficos lado a lado */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Desempenho Lado a Lado (%)"
          subtitle="Comparação visual das 5 métricas principais no conjunto de teste"
          tip="Quanto mais altas as barras, melhor o resultado. Note o bom equilíbrio dos dois modelos clássicos."
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" stroke="#64748b" fontSize={12} tickLine={false} />
                <YAxis domain={[70, 100]} stroke="#64748b" fontSize={11} unit="%" tickLine={false} />
                <Tooltip formatter={(value: number) => [`${value.toFixed(2)}%`, ""]} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                <Bar dataKey="AUC-ROC" fill="#2563eb" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Acurácia" fill="#64748b" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Precisão" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Recall" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                <Bar dataKey="F1-Score" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Tipos de Tráfego na Base UNSW-NB15"
          subtitle="Volume de registros por categoria no treino e no teste"
          tip="A base reúne tráfego normal e 9 famílias de ataques. Generic e Exploits representam a maior parte dos ataques observados."
          rightSlot={
            <button
              type="button"
              onClick={() => onNavigate("eda")}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Explorar base →
            </button>
          }
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={attack_cat_distribution}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis dataKey="category" type="category" stroke="#334155" fontSize={11} width={92} tickLine={false} />
                <Tooltip formatter={(val: number) => val.toLocaleString("pt-BR")} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="train_count" name="Treino" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                <Bar dataKey="test_count" name="Teste" fill="#f43f5e" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Glossário opcional recolhido para não poluir a tela */}
      <StatsGuide
        title="O que significa cada métrica?"
        subtitle="Guia rápido em linguagem simples"
        defaultOpen={false}
        items={[
          {
            term: "AUC-ROC",
            explanation:
              "Mede o quanto o modelo consegue separar conexões normais de ataques. Quanto mais perto de 100%, melhor a separação.",
          },
          {
            term: "Acurácia",
            explanation:
              "Percentual total de acertos (conexões normais e ataques somados) em toda a base de teste.",
          },
          {
            term: "Precisão",
            explanation:
              "Quando o modelo dispara um alerta de ataque, qual a chance de ser realmente um ataque (poucos falsos alarmes).",
          },
          {
            term: "Recall (Sensibilidade)",
            explanation:
              "Percentual de ataques reais que o modelo conseguiu detectar sem deixar passar.",
          },
          {
            term: "F1-Score",
            explanation:
              "Resumo equilibrado entre Precisão e Recall em um único número.",
          },
          {
            term: "Falsos Alarmes (FPR)",
            explanation:
              "Percentual de conexões normais que foram marcadas por engano como ataque. Quanto menor, melhor.",
          },
        ]}
      />
    </div>
  );
}
