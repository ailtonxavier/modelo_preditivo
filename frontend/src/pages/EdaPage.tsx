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
import { StatsGuide } from "../components/StatsGuide";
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
            label: "Base de Treino",
            value: data.dataset_summary.train_records.toLocaleString("pt-BR"),
            detail: `${data.dataset_summary.train_attack_pct}% são ataques`,
            emphasis: "navy",
          },
          {
            label: "Base de Teste",
            value: data.dataset_summary.test_records.toLocaleString("pt-BR"),
            detail: `${data.dataset_summary.test_attack_pct}% são ataques`,
            emphasis: "navy",
          },
          {
            label: "Total de Variáveis",
            value: String(data.dataset_summary.feature_count),
            detail: "39 numéricas e 3 categóricas",
            emphasis: "neutral",
          },
          {
            label: "Valores Ausentes",
            value: String(data.dataset_summary.missing_values),
            detail: "Base completa e limpa",
            emphasis: "teal",
          },
        ]}
      />

      <StatsGuide
        title="Por que olhar Média e Mediana juntas nesta base?"
        subtitle="Conceito essencial para interpretar estatísticas de tráfego de rede"
        defaultOpen
        items={[
          {
            term: "Média Aritmética",
            explanation:
              "Soma de todos os valores dividida pela quantidade de registros. Em dados de rede, poucos fluxos gigantes (outliers) podem puxar a média fortemente para cima.",
          },
          {
            term: "Mediana (Percentil 50)",
            explanation:
              "Valor central que divide os registros ordenados ao meio (50% abaixo, 50% acima). É resistente a valores extremos e mostra o comportamento típico de uma conexão comum.",
          },
          {
            term: "Diferença Normal vs Ataque",
            explanation:
              "Quando a mediana ou a distribuição de uma variável muda drasticamente entre tráfego Normal e Ataque (como ocorre em sttl e rate), essa variável tende a ter alto poder preditivo.",
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <ChartCard
          figureNumber="GRÁFICO 1"
          title="Principais Protocolos de Rede e Percentual de Ataques"
          subtitle="Quantidade de conexões normais e maliciosas nos 10 protocolos mais frequentes"
          footnote="As barras empilhadas mostram o volume total de fluxos (eixo esquerdo) e a linha amarela mostra a porcentagem de ataques dentro de cada protocolo (eixo direito). Protocolos menos comuns como unas e ospf têm altíssima proporção de ataques nesta base."
          className="xl:col-span-7"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.top_protocols} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" vertical={false} />
                <XAxis dataKey="name" stroke="#9FB0C3" fontSize={11} />
                <YAxis yAxisId="left" stroke="#9FB0C3" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" stroke="#FBBF24" fontSize={11} unit="%" domain={[0, 100]} />
                <Tooltip
                  formatter={(value: number, name: string) =>
                    name === "Taxa de Ataque" ? [`${value}%`, name] : [value.toLocaleString("pt-BR"), name]
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="left" dataKey="normal" name="Normal" stackId="a" fill="#2DD4BF" />
                <Bar yAxisId="left" dataKey="attack" name="Ataque" stackId="a" fill="#F87171" radius={[2, 2, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="attack_rate" name="Taxa de Ataque" stroke="#FBBF24" strokeWidth={2.2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          figureNumber="GRÁFICO 2"
          title="Distribuição do TTL de Origem (sttl)"
          subtitle="Uma das variáveis que melhor separa tráfego normal de ataques na base UNSW-NB15"
          footnote="TTL (Time-to-Live) indica o tempo de vida de um pacote na rede. Na faixa de 254–255 há grande concentração de ataques, enquanto na faixa de 0–31 predomina tráfego normal — por isso o sttl aparece no topo da importância dos modelos."
          className="xl:col-span-5"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.sttl_distribution} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" vertical={false} />
                <XAxis dataKey="bucket" stroke="#9FB0C3" fontSize={11} />
                <YAxis stroke="#9FB0C3" fontSize={11} />
                <Tooltip formatter={(v: number) => v.toLocaleString("pt-BR")} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="normal" name="Normal" fill="#2DD4BF" radius={[2, 2, 0, 0]} />
                <Bar dataKey="attack" name="Ataque" fill="#F87171" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <ChartCard
        figureNumber="GRÁFICO 3"
        title="Volume de Tráfego por Serviço de Rede"
        subtitle="Comparação entre conexões normais e maliciosas por serviço (DNS, HTTP, SMTP, FTP, entre outros)"
        footnote="A categoria 'nao_identificado' (originalmente '-' no CSV) representa fluxos sem protocolo de aplicação reconhecido. Serviços como DNS apresentam altíssima taxa de ataque devido ao grande volume de ataques da família Generic."
      >
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data.services.slice(0, 9)} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1F2735" vertical={false} />
              <XAxis dataKey="name" stroke="#9FB0C3" fontSize={11} />
              <YAxis yAxisId="left" stroke="#9FB0C3" fontSize={11} />
              <YAxis yAxisId="right" orientation="right" stroke="#FBBF24" fontSize={11} unit="%" domain={[0, 100]} />
              <Tooltip
                formatter={(value: number, name: string) =>
                  name === "Taxa de Ataque" ? [`${value}%`, name] : [value.toLocaleString("pt-BR"), name]
                }
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="left" dataKey="normal" name="Normal" stackId="a" fill="#2DD4BF" />
              <Bar yAxisId="left" dataKey="attack" name="Ataque" stackId="a" fill="#F87171" radius={[2, 2, 0, 0]} />
              <Line yAxisId="right" type="monotone" dataKey="attack_rate" name="Taxa de Ataque" stroke="#FBBF24" strokeWidth={2.2} dot={{ r: 3 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* Tabela descritiva simplificada */}
      <ChartCard
        figureNumber="TABELA 1"
        title="Médias e Medianas das Variáveis Numéricas (Normal vs Ataque)"
        subtitle="Resumo estatístico das 39 variáveis numéricas da base de dados"
        footnote="As variáveis estão ordenadas da maior para a menor separação relativa entre tráfego Normal e Ataque. Compare sempre a Média com a Mediana para identificar variáveis com valores extremos (cauda longa)."
        rightSlot={
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#8B949E]" />
            <input
              type="text"
              placeholder="Buscar variável..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="border border-[#2B3545] bg-[#0D121B] py-1.5 pr-3 pl-8 text-xs text-[#E6EDF3] placeholder:text-[#6B7280]"
            />
          </div>
        }
      >
        <div className="max-h-96 overflow-auto">
          <table className="table-booktabs">
            <thead className="sticky top-0 bg-[#111622]">
              <tr>
                <th className="text-left">Variável</th>
                <th className="text-left">Categoria</th>
                <th className="text-right">Média (Normal)</th>
                <th className="text-right">Média (Ataque)</th>
                <th className="text-right">Mediana (Normal)</th>
                <th className="text-right">Mediana (Ataque)</th>
              </tr>
            </thead>
            <tbody>
              {filteredStats.map((row) => (
                <tr key={row.feature}>
                  <td>
                    <p className="font-mono-num font-semibold text-[#F3F6FA]">{row.feature}</p>
                    <p className="text-[11px] text-[#8B949E]">{row.label}</p>
                  </td>
                  <td className="text-[#9FB0C3]">{row.group}</td>
                  <td className="font-mono-num text-right text-[#2DD4BF]">
                    {row.normal_mean.toLocaleString("pt-BR")}
                  </td>
                  <td className="font-mono-num text-right text-[#F87171]">
                    {row.attack_mean.toLocaleString("pt-BR")}
                  </td>
                  <td className="font-mono-num text-right text-[#E6EDF3]">
                    {row.normal_median.toLocaleString("pt-BR")}
                  </td>
                  <td className="font-mono-num text-right text-[#E6EDF3]">
                    {row.attack_median.toLocaleString("pt-BR")}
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
