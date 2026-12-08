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
import { ArrowUpRight } from "lucide-react";
import { ChartCard } from "../components/ChartCard";
import { MetricStrip } from "../components/MetricStrip";
import { StatsGuide } from "../components/StatsGuide";
import type { OverviewResponse } from "../types/api";

interface OverviewPageProps {
  data: OverviewResponse;
  onNavigate: (tab: "models" | "eda" | "simulator" | "batch") => void;
}

const pct = (v?: number) => (v !== undefined && v !== null ? `${(v * 100).toFixed(2)}%` : "—");

function modelLabelPt(id: string): string {
  if (id === "lightgbm") return "LightGBM";
  if (id === "random_forest") return "Floresta Aleatória";
  if (id === "logistic_regression") return "Regressão Logística";
  return id;
}

export function OverviewPage({ data, onNavigate }: OverviewPageProps) {
  const { champion_metrics, dataset_summary, model_comparison, attack_cat_distribution } = data;

  const modelChartData = model_comparison.map((m) => ({
    name: modelLabelPt(m.model_id),
    "AUC-ROC": Number((m.roc_auc * 100).toFixed(2)),
    Acurácia: Number((m.accuracy * 100).toFixed(2)),
    Precisão: Number((m.precision * 100).toFixed(2)),
    Sensibilidade: Number((m.recall * 100).toFixed(2)),
    "F1-Score": Number((m.f1 * 100).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <MetricStrip
        items={[
          {
            label: "Melhor Modelo (AUC-ROC)",
            value: pct(champion_metrics.roc_auc),
            detail: modelLabelPt(data.champion_model_id),
            emphasis: "navy",
          },
          {
            label: "Acurácia no Teste",
            value: pct(champion_metrics.accuracy),
            detail: `${dataset_summary.test_records.toLocaleString("pt-BR")} fluxos avaliados`,
            emphasis: "neutral",
          },
          {
            label: "Precisão",
            value: pct(champion_metrics.precision),
            detail: "Acertos entre os alertas gerados",
            emphasis: "teal",
          },
          {
            label: "Sensibilidade (Recall)",
            value: pct(champion_metrics.recall),
            detail: "Parcela de ataques detectados",
            emphasis: "ochre",
          },
          {
            label: "F1-Score",
            value: pct(champion_metrics.f1),
            detail: "Equilíbrio entre Precisão e Recall",
            emphasis: "navy",
          },
        ]}
      />

      {/* Guia rápido das métricas */}
      <StatsGuide
        title="Entenda as Métricas Estatísticas"
        subtitle="Resumo prático do que cada indicador mede na avaliação dos modelos"
        defaultOpen
        items={[
          {
            term: "AUC-ROC",
            explanation:
              "Mede a capacidade geral do modelo de separar conexões normais de ataques em todos os pontos de corte possíveis. Vai de 50% (chute aleatório) a 100% (separação perfeita).",
          },
          {
            term: "Acurácia",
            explanation:
              "Percentual total de acertos (normais e ataques somados) em relação a todos os registros avaliados. Quando a base é desbalanceada, precisa ser analisada junto com Precisão e Recall.",
          },
          {
            term: "Precisão",
            explanation:
              "Entre todos os fluxos que o modelo classificou como ataque, qual percentual realmente era ataque. Precisão alta significa poucos falsos alarmes.",
          },
          {
            term: "Sensibilidade (Recall)",
            explanation:
              "Entre todos os ataques reais presentes na base, qual percentual o modelo conseguiu detectar. Recall alto significa poucos ataques passando despercebidos.",
          },
          {
            term: "F1-Score",
            explanation:
              "Média harmônica entre Precisão e Sensibilidade. Penaliza extremos e resume em um único número o equilíbrio entre evitar falsos alarmes e capturar ataques.",
          },
          {
            term: "Taxa de Falsos Alarmes (FPR)",
            explanation:
              "Percentual de conexões legítimas (normais) que o modelo bloqueou ou sinalizou por engano como ataque. Quanto menor, melhor a operação da rede.",
          },
        ]}
      />

      {/* Tabela comparativa simples */}
      <ChartCard
        figureNumber="TABELA 1"
        title="Comparação de Desempenho dos Modelos no Conjunto de Teste"
        subtitle={`Modelos treinados em ${data.train_file} (${dataset_summary.train_records.toLocaleString("pt-BR")} registros) e testados em ${data.test_file} (${dataset_summary.test_records.toLocaleString("pt-BR")} registros), com ponto de corte padrão de 50%.`}
        footnote="Modelos baseados em árvores (LightGBM e Floresta Aleatória) superam a Regressão Logística porque conseguem capturar relações não-lineares entre atributos de rede (como combinações de protocolo, TTL e volume de pacotes)."
        rightSlot={
          <button
            type="button"
            onClick={() => onNavigate("models")}
            className="inline-flex items-center gap-1 border border-[#3B82F6] bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#2563EB]"
          >
            Ver Avaliação Detalhada
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        }
      >
        <div className="overflow-x-auto">
          <table className="table-booktabs">
            <thead>
              <tr>
                <th className="text-left">Modelo</th>
                <th className="text-right">AUC-ROC</th>
                <th className="text-right">Acurácia</th>
                <th className="text-right">Precisão</th>
                <th className="text-right">Sensibilidade</th>
                <th className="text-right">F1-Score</th>
                <th className="text-right">Falsos Alarmes</th>
                <th className="text-right">Tempo de Treino</th>
              </tr>
            </thead>
            <tbody>
              {model_comparison.map((row) => {
                const isChamp = row.model_id === data.champion_model_id;
                return (
                  <tr key={row.model_id} className={isChamp ? "bg-[#60A5FA]/[0.06]" : ""}>
                    <td className="font-medium text-[#F3F6FA]">
                      <span>{modelLabelPt(row.model_id)}</span>
                      {isChamp && (
                        <span className="ml-2 border border-[#60A5FA]/40 bg-[#60A5FA]/15 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold uppercase text-[#60A5FA]">
                          Melhor
                        </span>
                      )}
                    </td>
                    <td className="font-mono-num text-right font-semibold text-[#60A5FA]">
                      {pct(row.roc_auc)}
                    </td>
                    <td className="font-mono-num text-right text-[#E6EDF3]">
                      {pct(row.accuracy)}
                    </td>
                    <td className="font-mono-num text-right text-[#E6EDF3]">
                      {pct(row.precision)}
                    </td>
                    <td className="font-mono-num text-right text-[#E6EDF3]">
                      {pct(row.recall)}
                    </td>
                    <td className="font-mono-num text-right font-semibold text-[#2DD4BF]">
                      {pct(row.f1)}
                    </td>
                    <td className="font-mono-num text-right text-[#F87171]">
                      {pct(row.fpr)}
                    </td>
                    <td className="font-mono-num text-right text-[#8B949E]">
                      {row.train_seconds.toFixed(1)}s
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border border-[#1F2735] bg-[#0D121B] px-4 py-3 text-xs">
          <p className="text-[#9FB0C3]">
            Além da detecção binária (Normal vs Ataque), foi treinado um modelo{" "}
            <strong className="text-[#F3F6FA]">LightGBM Multiclasse</strong> para identificar os 10 tipos de tráfego, com acurácia global de{" "}
            <strong className="font-mono-num text-[#60A5FA]">
              {pct(data.multiclass_summary.accuracy)}
            </strong>.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate("simulator")}
              className="border border-[#2B3545] bg-[#141B28] px-3 py-1.5 text-xs font-medium text-[#E6EDF3] hover:border-[#60A5FA] hover:text-[#60A5FA]"
            >
              Testar Predição
            </button>
            <button
              type="button"
              onClick={() => onNavigate("batch")}
              className="border border-[#2B3545] bg-[#141B28] px-3 py-1.5 text-xs font-medium text-[#E6EDF3] hover:border-[#60A5FA] hover:text-[#60A5FA]"
            >
              Análise em Lote
            </button>
          </div>
        </div>
      </ChartCard>

      {/* Gráficos principais */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <ChartCard
          figureNumber="GRÁFICO 1"
          title="Comparação Visual entre os Modelos (%)"
          subtitle="Desempenho nas cinco métricas principais avaliadas no conjunto de teste"
          footnote="Observe que todos os modelos mantêm Precisão acima de 98%, mas os modelos de árvore entregam maior Sensibilidade (Recall), capturando mais ataques reais sem elevar os falsos alarmes."
          className="xl:col-span-6"
        >
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelChartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" vertical={false} />
                <XAxis dataKey="name" stroke="#9FB0C3" fontSize={12} tickLine={false} />
                <YAxis domain={[70, 100]} stroke="#9FB0C3" fontSize={11} unit="%" tickLine={false} />
                <Tooltip formatter={(value: number) => [`${value.toFixed(2)}%`, ""]} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Bar dataKey="AUC-ROC" fill="#60A5FA" radius={[2, 2, 0, 0]} />
                <Bar dataKey="Acurácia" fill="#94A3B8" radius={[2, 2, 0, 0]} />
                <Bar dataKey="Precisão" fill="#3B82F6" radius={[2, 2, 0, 0]} />
                <Bar dataKey="Sensibilidade" fill="#FBBF24" radius={[2, 2, 0, 0]} />
                <Bar dataKey="F1-Score" fill="#2DD4BF" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          figureNumber="GRÁFICO 2"
          title="Quantidade de Registros por Tipo de Tráfego"
          subtitle="Comparação entre a base de treino e a base de teste nas 10 categorias"
          footnote="A base apresenta forte desbalanceamento: Normal, Generic e Exploits concentram a maioria dos exemplos, enquanto Worms, Shellcode e Backdoor são raros — o que explica o desafio na classificação multiclasse."
          className="xl:col-span-6"
        >
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={attack_cat_distribution}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" horizontal={false} />
                <XAxis type="number" stroke="#9FB0C3" fontSize={11} tickLine={false} />
                <YAxis dataKey="category" type="category" stroke="#E6EDF3" fontSize={11} width={96} tickLine={false} />
                <Tooltip formatter={(val: number) => val.toLocaleString("pt-BR")} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 4 }} />
                <Bar dataKey="train_count" name="Treino" fill="#60A5FA" radius={[0, 2, 2, 0]} />
                <Bar dataKey="test_count" name="Teste" fill="#F87171" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
