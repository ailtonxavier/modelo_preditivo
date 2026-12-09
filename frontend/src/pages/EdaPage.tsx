import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Search } from "lucide-react";
import { ChartCard } from "../components/ChartCard";
import { MetricStrip } from "../components/MetricStrip";
import type { EdaResponse } from "../types/api";

interface EdaPageProps {
  data: EdaResponse;
}

export function EdaPage({ data }: EdaPageProps) {
  const [search, setSearch] = useState("");

  const filteredStats = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.feature_stats;
    return data.feature_stats.filter(
      (row) =>
        row.feature.toLowerCase().includes(q) ||
        row.label.toLowerCase().includes(q) ||
        row.group.toLowerCase().includes(q)
    );
  }, [data.feature_stats, search]);

  return (
    <div className="space-y-6">
      <MetricStrip
        items={[
          {
            label: "Registros de Treino",
            value: data.dataset_summary.train_records.toLocaleString("pt-BR"),
            detail: `${data.dataset_summary.train_attack_pct}% são ataques`,
            tone: "blue",
          },
          {
            label: "Registros de Teste",
            value: data.dataset_summary.test_records.toLocaleString("pt-BR"),
            detail: `${data.dataset_summary.test_attack_pct}% são ataques`,
            tone: "blue",
          },
          {
            label: "Variáveis Analisadas",
            value: String(data.dataset_summary.feature_count),
            detail: `${data.dataset_summary.numeric_features} numéricas e ${data.dataset_summary.categorical_features} categóricas`,
            tone: "slate",
          },
          {
            label: "Valores Ausentes",
            value: String(data.dataset_summary.missing_values),
            detail: "Base completa e sem lacunas",
            tone: "emerald",
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <ChartCard
          title="Principais Protocolos e Taxa de Ataque"
          subtitle="Volume de tráfego normal e malicioso nos protocolos mais frequentes"
          tip="As barras empilhadas mostram o total de conexões e a linha laranja mostra a porcentagem de ataques em cada protocolo."
          className="lg:col-span-7"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.top_protocols} margin={{ top: 10, right: 14, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                <YAxis yAxisId="left" stroke="#64748b" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" stroke="#d97706" fontSize={11} unit="%" domain={[0, 100]} />
                <Tooltip
                  formatter={(value: number, name: string) =>
                    name === "Taxa de Ataque" ? [`${value}%`, name] : [value.toLocaleString("pt-BR"), name]
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="left" dataKey="normal" name="Normal" stackId="a" fill="#10b981" />
                <Bar yAxisId="left" dataKey="attack" name="Ataque" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="attack_rate"
                  name="Taxa de Ataque"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Distribuição do TTL de Origem (sttl)"
          subtitle="Um dos sinais mais fortes para separar normal de ataque"
          tip="Na faixa 254–255 quase todo o tráfego é malicioso, enquanto na faixa 0–31 predomina tráfego legítimo — explicando por que TTL lidera a importância no KNN e no SVM."
          className="lg:col-span-5"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.sttl_distribution} margin={{ top: 10, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="bucket" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip formatter={(v: number) => v.toLocaleString("pt-BR")} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="normal" name="Normal" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="attack" name="Ataque" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <ChartCard
        title="Volume de Tráfego por Serviço de Rede"
        subtitle="Comparação entre conexões normais e ataques nos principais serviços"
        tip="Serviços como DNS possuem altíssima proporção de ataques nesta base. O item 'não identificado' corresponde a fluxos sem serviço de aplicação identificado ('-')."
      >
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data.services} margin={{ top: 10, right: 18, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
              <YAxis yAxisId="left" stroke="#64748b" fontSize={11} />
              <YAxis yAxisId="right" orientation="right" stroke="#d97706" fontSize={11} unit="%" domain={[0, 100]} />
              <Tooltip
                formatter={(value: number, name: string) =>
                  name === "Taxa de Ataque" ? [`${value}%`, name] : [value.toLocaleString("pt-BR"), name]
                }
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="left" dataKey="normal" name="Normal" stackId="a" fill="#10b981" />
              <Bar yAxisId="left" dataKey="attack" name="Ataque" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="attack_rate"
                name="Taxa de Ataque"
                stroke="#f59e0b"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* Tabela pesquisável das variáveis numéricas */}
      <ChartCard
        title="Médias e Medianas das Variáveis Numéricas"
        subtitle="Ordenadas da maior para a menor separação entre tráfego Normal e Ataque"
        tip="Quando a diferença entre Normal e Ataque é grande (maior Effect Size), a variável ajuda muito os modelos a identificar intrusões."
        rightSlot={
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar variável..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:outline-none"
            />
          </div>
        }
      >
        <div className="max-h-96 overflow-auto">
          <table className="table-friendly">
            <thead className="sticky top-0">
              <tr>
                <th className="text-left">Variável</th>
                <th className="text-left">Grupo</th>
                <th className="text-right">Média (Normal)</th>
                <th className="text-right">Média (Ataque)</th>
                <th className="text-right">Mediana (Normal)</th>
                <th className="text-right">Mediana (Ataque)</th>
                <th className="text-right">Separação</th>
              </tr>
            </thead>
            <tbody>
              {filteredStats.map((row) => (
                <tr key={row.feature}>
                  <td>
                    <p className="font-mono-num font-semibold text-slate-900">{row.feature}</p>
                    <p className="text-xs text-slate-500">{row.label}</p>
                  </td>
                  <td className="text-xs text-slate-600">{row.group}</td>
                  <td className="font-mono-num text-right text-emerald-700">
                    {row.normal_mean.toLocaleString("pt-BR")}
                  </td>
                  <td className="font-mono-num text-right text-rose-600">
                    {row.attack_mean.toLocaleString("pt-BR")}
                  </td>
                  <td className="font-mono-num text-right text-slate-700">
                    {row.normal_median.toLocaleString("pt-BR")}
                  </td>
                  <td className="font-mono-num text-right text-slate-700">
                    {row.attack_median.toLocaleString("pt-BR")}
                  </td>
                  <td className="font-mono-num text-right font-semibold text-blue-600">
                    {row.effect_size.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
}
