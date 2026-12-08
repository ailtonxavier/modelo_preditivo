import { useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, FileUp, Play } from "lucide-react";
import { ChartCard } from "../components/ChartCard";
import { MetricStrip } from "../components/MetricStrip";
import { api } from "../services/api";
import type { BatchScoringResponse } from "../types/api";

export function BatchScoringPage() {
  const [modelId, setModelId] = useState("lightgbm");
  const [threshold, setThreshold] = useState(0.5);
  const [sampleSize, setSampleSize] = useState(500);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BatchScoringResponse | null>(null);
  const [verdictFilter, setVerdictFilter] = useState<"all" | "threat" | "normal">("all");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function runSampleBatch() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.predictBatchSample({
        size: sampleSize,
        model_id: modelId,
        threshold,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao processar amostra.");
    } finally {
      setLoading(false);
    }
  }

  async function handleFileUpload(file: File | undefined) {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.predictBatchUpload(file, modelId, threshold);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao processar arquivo CSV.");
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const filteredRecords = useMemo(() => {
    if (!result) return [];
    return result.records.filter((r) => {
      if (verdictFilter === "threat") return r.predicted_label === 1;
      if (verdictFilter === "normal") return r.predicted_label === 0;
      return true;
    });
  }, [result, verdictFilter]);

  function exportCsv() {
    if (!result) return;
    const headers = [
      "id",
      "proto",
      "service",
      "state",
      "sttl",
      "sbytes",
      "dbytes",
      "probabilidade_ataque",
      "classificacao",
      "categoria_prevista",
      "categoria_real",
    ];
    const rows = result.records.map((r) =>
      [
        r.row_index,
        r.proto,
        r.service,
        r.state,
        r.sttl,
        r.sbytes,
        r.dbytes,
        r.attack_probability,
        r.predicted_label === 1 ? "Ataque" : "Normal",
        r.predicted_attack_cat,
        r.true_attack_cat ?? "",
      ].join(",")
    );
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `resultado_lote_${result.model_id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <ChartCard
        figureNumber="CLASSIFICAÇÃO EM LOTE"
        title="Analisar Múltiplos Fluxos de uma Vez"
        subtitle="Teste rapidamente com uma amostra aleatória do conjunto de teste ou envie seu próprio arquivo CSV no formato UNSW-NB15"
      >
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="block font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#8B949E]">
                Modelo
              </label>
              <select
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className="mt-1 border border-[#2B3545] bg-[#0D121B] px-3 py-1.5 text-xs text-[#E6EDF3]"
              >
                <option value="lightgbm">LightGBM</option>
                <option value="random_forest">Floresta Aleatória</option>
                <option value="logistic_regression">Regressão Logística</option>
              </select>
            </div>

            <div>
              <label className="block font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#8B949E]">
                Ponto de Corte ({Math.round(threshold * 100)}%)
              </label>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.05}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="mt-2 w-32 accent-[#60A5FA]"
              />
            </div>

            <div>
              <label className="block font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#8B949E]">
                Tamanho da Amostra
              </label>
              <select
                value={sampleSize}
                onChange={(e) => setSampleSize(Number(e.target.value))}
                className="font-mono-num mt-1 border border-[#2B3545] bg-[#0D121B] px-3 py-1.5 text-xs text-[#E6EDF3]"
              >
                <option value={200}>200 registros</option>
                <option value={500}>500 registros</option>
                <option value={1000}>1.000 registros</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => void runSampleBatch()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 border border-[#3B82F6] bg-[#1D4ED8] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {loading ? "Analisando..." : "Testar com Amostra"}
            </button>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={(e) => void handleFileUpload(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className="inline-flex items-center gap-2 border border-[#2B3545] bg-[#0D121B] px-4 py-1.5 text-xs font-medium text-[#E6EDF3] hover:border-[#60A5FA] hover:text-[#60A5FA] disabled:opacity-50"
            >
              <FileUp className="h-3.5 w-3.5" />
              Enviar Arquivo CSV
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 border border-[#F87171]/40 bg-[#F87171]/10 p-3 text-xs text-[#F87171]">
            {error}
          </div>
        )}
      </ChartCard>

      {!result && (
        <div className="border border-dashed border-[#2B3545] bg-[#111622]/70 p-12 text-center">
          <p className="font-serif-editorial text-base font-semibold text-[#F3F6FA]">
            Nenhum lote processado ainda
          </p>
          <p className="mt-1 text-xs text-[#8B949E]">
            Clique em Testar com Amostra para avaliar registros reais do conjunto de teste ou envie um arquivo CSV.
          </p>
        </div>
      )}

      {result && (
        <>
          <MetricStrip
            items={[
              {
                label: "Total Analisado",
                value: result.summary.total_flows.toLocaleString("pt-BR"),
                detail: result.source_name,
                emphasis: "navy",
              },
              {
                label: "Ataques Detectados",
                value: result.summary.attack_count.toLocaleString("pt-BR"),
                detail: `${result.summary.attack_rate_pct}% do lote`,
                emphasis: "crimson",
              },
              {
                label: "Tráfego Normal",
                value: result.summary.normal_count.toLocaleString("pt-BR"),
                detail: `Risco médio: ${(result.summary.mean_probability * 100).toFixed(1)}%`,
                emphasis: "teal",
              },
              {
                label: result.ground_truth_metrics ? "Acurácia no Lote" : "Alertas Críticos",
                value: result.ground_truth_metrics
                  ? `${(result.ground_truth_metrics.accuracy * 100).toFixed(2)}%`
                  : String(result.summary.critical_alerts),
                detail: result.ground_truth_metrics
                  ? `F1-Score: ${(result.ground_truth_metrics.f1 * 100).toFixed(2)}%`
                  : "Probabilidade acima de 80%",
                emphasis: "navy",
              },
            ]}
          />

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <ChartCard
              figureNumber="GRÁFICO 1"
              title="Distribuição das Probabilidades de Ataque"
              subtitle={`Faixas acima do ponto de corte (${Math.round(result.threshold * 100)}%) em vermelho`}
              footnote="Um classificador bem ajustado concentra a maioria dos fluxos nas pontas do histograma (0–10% para conexões claramente normais e 90–100% para ataques evidentes), deixando poucos registros na faixa intermediária de incerteza."
              className="xl:col-span-6"
            >
              <div className="h-68 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={result.score_histogram} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" vertical={false} />
                    <XAxis dataKey="range" stroke="#9FB0C3" fontSize={11} />
                    <YAxis stroke="#9FB0C3" fontSize={11} />
                    <Tooltip formatter={(v: number) => [v.toLocaleString("pt-BR"), "Registros"]} />
                    <Bar dataKey="count" name="Registros" radius={[2, 2, 0, 0]}>
                      {result.score_histogram.map((entry, idx) => (
                        <Cell
                          key={`hist-${idx}`}
                          fill={entry.is_threat_zone ? "#F87171" : "#2DD4BF"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              figureNumber="GRÁFICO 2"
              title="Quantidade por Tipo de Tráfego Previsto"
              subtitle="Classificação multiclasse dos registros do lote"
              footnote="A classificação multiclasse complementa a detecção binária indicando qual família de ataque mais se assemelha a cada fluxo sinalizado, facilitando a triagem."
              className="xl:col-span-6"
            >
              <div className="h-68 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={result.category_breakdown}
                    layout="vertical"
                    margin={{ top: 6, right: 20, left: 16, bottom: 6 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" horizontal={false} />
                    <XAxis type="number" stroke="#9FB0C3" fontSize={11} />
                    <YAxis dataKey="category" type="category" stroke="#E6EDF3" fontSize={11} width={104} tickLine={false} />
                    <Tooltip formatter={(v: number) => [v.toLocaleString("pt-BR"), "Registros"]} />
                    <Bar dataKey="count" name="Registros" fill="#60A5FA" radius={[0, 2, 2, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <ChartCard
            figureNumber="TABELA 1"
            title="Registros Classificados"
            subtitle={
              result.preview_truncated
                ? `Mostrando os primeiros ${result.records.length} de ${result.summary.total_flows.toLocaleString("pt-BR")} registros`
                : `${result.records.length} registros listados`
            }
            rightSlot={
              <div className="flex items-center gap-2">
                <div className="flex border border-[#2B3545] bg-[#0D121B] text-xs">
                  {(["all", "threat", "normal"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setVerdictFilter(f)}
                      className={`px-2.5 py-1 font-medium ${
                        verdictFilter === f ? "bg-[#1D4ED8] text-white" : "text-[#9FB0C3]"
                      }`}
                    >
                      {f === "all" ? "Todos" : f === "threat" ? "Ataques" : "Normais"}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1.5 border border-[#2B3545] bg-[#0D121B] px-3 py-1 text-xs font-medium text-[#E6EDF3] hover:border-[#60A5FA] hover:text-[#60A5FA]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar CSV
                </button>
              </div>
            }
          >
            <div className="max-h-[400px] overflow-auto">
              <table className="table-booktabs">
                <thead className="sticky top-0 bg-[#111622]">
                  <tr>
                    <th className="text-left">ID</th>
                    <th className="text-left">Protocolo</th>
                    <th className="text-left">Serviço</th>
                    <th className="text-left">Estado</th>
                    <th className="text-right">STTL</th>
                    <th className="text-right">Probabilidade</th>
                    <th className="text-left">Classificação</th>
                    <th className="text-left">Tipo Previsto</th>
                    <th className="text-left">Tipo Real</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map((row) => (
                    <tr key={`${row.row_index}-${row.sbytes}-${row.rate}`}>
                      <td className="font-mono-num text-[#8B949E]">{row.row_index}</td>
                      <td className="font-mono-num text-[#F3F6FA]">{row.proto}</td>
                      <td className="font-mono-num text-[#9FB0C3]">{row.service}</td>
                      <td className="font-mono-num text-[#9FB0C3]">{row.state}</td>
                      <td className="font-mono-num text-right text-[#9FB0C3]">{row.sttl}</td>
                      <td className="font-mono-num text-right font-semibold text-[#60A5FA]">
                        {(row.attack_probability * 100).toFixed(1)}%
                      </td>
                      <td>
                        <span
                          className={`font-mono-num text-[10px] font-semibold uppercase ${
                            row.predicted_label === 1 ? "text-[#F87171]" : "text-[#2DD4BF]"
                          }`}
                        >
                          {row.predicted_label === 1 ? "Ataque" : "Normal"}
                        </span>
                      </td>
                      <td className="text-[#E6EDF3]">{row.predicted_attack_cat}</td>
                      <td className="text-[#8B949E]">{row.true_attack_cat ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ChartCard>
        </>
      )}
    </div>
  );
}
