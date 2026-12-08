import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Play, RotateCcw } from "lucide-react";
import { ChartCard } from "../components/ChartCard";
import { api } from "../services/api";
import type { FlowSample, PredictionResponse, SamplesResponse } from "../types/api";

interface SimulatorPageProps {
  samplesData: SamplesResponse;
}

const MAIN_NUMERIC_FIELDS: { key: string; label: string }[] = [
  { key: "sttl", label: "TTL de Origem (sttl)" },
  { key: "dttl", label: "TTL de Destino (dttl)" },
  { key: "dur", label: "Duração em seg (dur)" },
  { key: "rate", label: "Taxa de Pacotes (rate)" },
  { key: "sbytes", label: "Bytes Origem (sbytes)" },
  { key: "dbytes", label: "Bytes Destino (dbytes)" },
  { key: "spkts", label: "Pacotes Origem (spkts)" },
  { key: "dpkts", label: "Pacotes Destino (dpkts)" },
  { key: "sload", label: "Carga Origem (sload)" },
  { key: "dload", label: "Carga Destino (dload)" },
  { key: "ct_state_ttl", label: "Índice Estado/TTL" },
  { key: "ct_srv_dst", label: "Conexões Serviço/Dest." },
];

function modelLabelPt(id: string): string {
  if (id === "lightgbm") return "LightGBM";
  if (id === "random_forest") return "Floresta Aleatória";
  if (id === "logistic_regression") return "Regressão Logística";
  return id;
}

export function SimulatorPage({ samplesData }: SimulatorPageProps) {
  const [selectedSample, setSelectedSample] = useState<FlowSample | null>(
    samplesData.samples[0] || null
  );
  const [features, setFeatures] = useState<Record<string, string | number>>(
    samplesData.samples[0]?.features || samplesData.feature_defaults
  );
  const [modelId, setModelId] = useState<string>("lightgbm");
  const [threshold, setThreshold] = useState<number>(0.5);
  const [result, setResult] = useState<PredictionResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  async function runPrediction(
    feats: Record<string, string | number>,
    mId: string,
    thr: number
  ) {
    setLoading(true);
    setError(null);
    try {
      const res = await api.predictSingle({
        model_id: mId,
        threshold: thr,
        features: feats,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao executar predição.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void runPrediction(features, modelId, threshold);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSelectSample(sampleId: string) {
    const found = samplesData.samples.find((s) => s.sample_id === sampleId) || null;
    setSelectedSample(found);
    if (found) {
      const next = { ...samplesData.feature_defaults, ...found.features };
      setFeatures(next);
      void runPrediction(next, modelId, threshold);
    }
  }

  function handleResetDefaults() {
    setSelectedSample(null);
    const next = { ...samplesData.feature_defaults };
    setFeatures(next);
    void runPrediction(next, modelId, threshold);
  }

  function updateField(key: string, val: string) {
    setSelectedSample(null);
    const isCat = key === "proto" || key === "service" || key === "state";
    setFeatures((prev) => ({
      ...prev,
      [key]: isCat ? val : val === "" ? 0 : Number(val),
    }));
  }

  const shapChartData = (result?.feature_contributions || []).slice(0, 10).map((c) => ({
    feature: c.feature,
    label: c.label,
    contribution: c.contribution,
    value: c.value,
  }));

  const isThreat = result?.predicted_label === 1;

  return (
    <div className="space-y-6">
      {/* Barra de controles */}
      <div className="flex flex-wrap items-end justify-between gap-4 border border-[#1F2735] bg-[#111622] px-5 py-4">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#8B949E]">
              Exemplo Real do Conjunto de Teste
            </label>
            <select
              value={selectedSample?.sample_id || ""}
              onChange={(e) => handleSelectSample(e.target.value)}
              className="mt-1 w-76 border border-[#2B3545] bg-[#0D121B] px-3 py-1.5 text-xs text-[#E6EDF3]"
            >
              <option value="">Valores editados manualmente</option>
              {samplesData.samples.map((s) => (
                <option key={s.sample_id} value={s.sample_id}>
                  {s.name} — Real: {s.true_attack_cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#8B949E]">
              Modelo
            </label>
            <select
              value={modelId}
              onChange={(e) => {
                const m = e.target.value;
                setModelId(m);
                void runPrediction(features, m, threshold);
              }}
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
              onChange={(e) => {
                const t = Number(e.target.value);
                setThreshold(t);
                void runPrediction(features, modelId, t);
              }}
              className="mt-2 w-32 accent-[#60A5FA]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 border border-[#2B3545] bg-[#0D121B] px-3 py-1.5 text-xs font-medium text-[#9FB0C3] hover:border-[#60A5FA] hover:text-[#E6EDF3]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Valores Padrão
          </button>
          <button
            type="button"
            onClick={() => void runPrediction(features, modelId, threshold)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 border border-[#3B82F6] bg-[#1D4ED8] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {loading ? "Calculando..." : "Fazer Predição"}
          </button>
        </div>
      </div>

      {error && (
        <div className="border border-[#F87171]/40 bg-[#F87171]/10 p-3 text-xs text-[#F87171]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Esquerda: Parâmetros */}
        <div className="xl:col-span-5">
          <ChartCard
            figureNumber="ENTRADA"
            title="Características do Fluxo de Rede"
            subtitle="Edite os campos abaixo para testar como o modelo reage a diferentes padrões de tráfego"
          >
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#9FB0C3]">Protocolo (proto)</label>
                  <select
                    value={String(features.proto ?? "tcp")}
                    onChange={(e) => updateField("proto", e.target.value)}
                    className="font-mono-num mt-1 w-full border border-[#2B3545] bg-[#0D121B] px-2 py-1.5 text-xs text-[#E6EDF3]"
                  >
                    {samplesData.categorical_options.proto.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#9FB0C3]">Serviço (service)</label>
                  <select
                    value={String(features.service ?? "-")}
                    onChange={(e) => updateField("service", e.target.value)}
                    className="font-mono-num mt-1 w-full border border-[#2B3545] bg-[#0D121B] px-2 py-1.5 text-xs text-[#E6EDF3]"
                  >
                    {samplesData.categorical_options.service.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#9FB0C3]">Estado (state)</label>
                  <select
                    value={String(features.state ?? "FIN")}
                    onChange={(e) => updateField("state", e.target.value)}
                    className="font-mono-num mt-1 w-full border border-[#2B3545] bg-[#0D121B] px-2 py-1.5 text-xs text-[#E6EDF3]"
                  >
                    {samplesData.categorical_options.state.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-[#1C2432] pt-4">
                {MAIN_NUMERIC_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="block truncate text-[11px] text-[#9FB0C3]">
                      {field.label}
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={features[field.key] ?? 0}
                      onChange={(e) => updateField(field.key, e.target.value)}
                      className="font-mono-num mt-1 w-full border border-[#2B3545] bg-[#0D121B] px-2.5 py-1.5 text-xs text-[#F3F6FA] focus:border-[#60A5FA] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          </ChartCard>
        </div>

        {/* Direita: Resultado + Explicação + Comparação dos 3 modelos */}
        <div className="space-y-6 xl:col-span-7">
          {result && (
            <>
              <div
                className={`border-l-4 border border-[#1F2735] bg-[#111622] p-5 ${
                  isThreat ? "border-l-[#F87171]" : "border-l-[#2DD4BF]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8B949E]">
                      RESULTADO DA PREDIÇÃO ({modelLabelPt(result.model_id).toUpperCase()})
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2.5">
                      <h3 className="font-serif-editorial text-2xl font-semibold text-[#F3F6FA]">
                        {isThreat ? "Ataque Detectado" : "Tráfego Normal"}
                      </h3>
                      <span
                        className={`border px-2 py-0.5 font-mono-num text-[10px] font-semibold uppercase ${
                          isThreat
                            ? "border-[#F87171]/40 bg-[#F87171]/15 text-[#F87171]"
                            : "border-[#2DD4BF]/40 bg-[#2DD4BF]/15 text-[#2DD4BF]"
                        }`}
                      >
                        Risco {result.risk_level}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#9FB0C3]">
                      Categoria prevista:{" "}
                      <strong className="font-mono-num text-[#60A5FA]">
                        {result.predicted_attack_cat}
                      </strong>
                      {selectedSample && (
                        <span className="ml-3 border-l border-[#2B3545] pl-3">
                          Classe real na base:{" "}
                          <strong className="font-mono-num text-[#F3F6FA]">
                            {selectedSample.true_attack_cat} (
                            {selectedSample.true_label === 1 ? "Ataque" : "Normal"})
                          </strong>
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#8B949E]">
                      Chance de Ataque
                    </p>
                    <p
                      className={`font-mono-num text-3xl font-semibold ${
                        isThreat ? "text-[#F87171]" : "text-[#2DD4BF]"
                      }`}
                    >
                      {(result.attack_probability * 100).toFixed(2)}%
                    </p>
                  </div>
                </div>
              </div>

              <ChartCard
                figureNumber="EXPLICAÇÃO"
                title="Fatores que Mais Influenciaram esta Decisão"
                subtitle="Barras em vermelho empurraram a classificação para Ataque; barras em verde favoreceram Tráfego Normal"
                footnote="Este gráfico mostra a explicabilidade local (calculada via contribuição das árvores do LightGBM / SHAP): em vez de olhar apenas a média geral da base, ele revela exatamente quais atributos deste fluxo específico aumentaram ou reduziram a probabilidade de ataque."
              >
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={shapChartData}
                      layout="vertical"
                      margin={{ top: 6, right: 24, left: 20, bottom: 6 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" horizontal={false} />
                      <XAxis type="number" stroke="#9FB0C3" fontSize={11} />
                      <YAxis dataKey="feature" type="category" stroke="#E6EDF3" fontSize={11} width={110} tickLine={false} />
                      <Tooltip
                        formatter={(value: number, _name, item) => [
                          `${value >= 0 ? "+" : ""}${value.toFixed(3)} (valor: ${item.payload.value})`,
                          item.payload.label,
                        ]}
                      />
                      <ReferenceLine x={0} stroke="#8B949E" strokeWidth={1.2} />
                      <Bar dataKey="contribution" name="Peso na decisão" radius={[2, 2, 2, 2]}>
                        {shapChartData.map((entry, idx) => (
                          <Cell
                            key={`cell-${idx}`}
                            fill={entry.contribution >= 0 ? "#F87171" : "#2DD4BF"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>

              <ChartCard
                figureNumber="COMPARAÇÃO"
                title="Resposta dos Três Modelos para este Registro"
                subtitle={`Comparação usando ponto de corte de ${Math.round(result.threshold * 100)}%`}
                footnote="Quando os três modelos concordam com probabilidades extremas (próximas de 0% ou 100%), há maior segurança na classificação. Divergências entre a Regressão Logística e os modelos de árvore geralmente indicam padrões não-lineares."
              >
                <table className="table-booktabs">
                  <thead>
                    <tr>
                      <th className="text-left">Modelo</th>
                      <th className="text-right">Probabilidade de Ataque</th>
                      <th className="text-right">Classificação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.model_consensus.map((m) => {
                      const threat = m.predicted_label === 1;
                      return (
                        <tr key={m.model_id}>
                          <td className="font-medium text-[#E6EDF3]">
                            {modelLabelPt(m.model_id)}
                          </td>
                          <td
                            className={`font-mono-num text-right font-semibold ${
                              threat ? "text-[#F87171]" : "text-[#2DD4BF]"
                            }`}
                          >
                            {(m.attack_probability * 100).toFixed(2)}%
                          </td>
                          <td className="text-right">
                            <span
                              className={`font-mono-num text-[10px] font-semibold uppercase ${
                                threat ? "text-[#F87171]" : "text-[#2DD4BF]"
                              }`}
                            >
                              {threat ? "Ataque" : "Normal"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ChartCard>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
