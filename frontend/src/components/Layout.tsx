import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import type { HealthResponse } from "../types/api";

export type NavTab = "overview" | "models" | "eda" | "simulator" | "batch";

interface LayoutProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  health: HealthResponse | null;
  onRefresh: () => void;
  isRefreshing: boolean;
  children: ReactNode;
}

const NAV_ITEMS: { id: NavTab; code: string; label: string; description: string }[] = [
  {
    id: "overview",
    code: "01",
    label: "Visão Geral",
    description: "Resumo dos dados e comparação entre os modelos treinados",
  },
  {
    id: "models",
    code: "02",
    label: "Avaliação dos Modelos",
    description: "Curva ROC, ponto de corte, matriz de confusão e importância das variáveis",
  },
  {
    id: "eda",
    code: "03",
    label: "Exploração dos Dados",
    description: "Distribuição de protocolos, serviços, TTL e médias das variáveis",
  },
  {
    id: "simulator",
    code: "04",
    label: "Testar Predição",
    description: "Classificação de um fluxo individual com explicação dos fatores",
  },
  {
    id: "batch",
    code: "05",
    label: "Análise em Lote",
    description: "Classificação de múltiplos registros por amostra ou arquivo CSV",
  },
];

export function Layout({
  activeTab,
  onChangeTab,
  health,
  onRefresh,
  isRefreshing,
  children,
}: LayoutProps) {
  const isHealthy = health?.status === "healthy";
  const currentNav = NAV_ITEMS.find((i) => i.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#0B0F17] text-[#E6EDF3]">
      {/* Barra superior de informações */}
      <div className="border-b border-[#1F2735] bg-[#080B11]">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-6 py-2 text-[11px] text-[#8B949E]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-num">
            <span className="font-semibold tracking-wide text-[#60A5FA]">
              UNSW-NB15
            </span>
            <span className="text-[#2B3545]">|</span>
            <span>TREINO: 82.332 REGISTROS · TESTE: 175.341 REGISTROS</span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 font-mono-num">
              <span
                className={`h-2 w-2 rounded-full ${
                  isHealthy ? "bg-[#2DD4BF]" : "bg-[#FBBF24] animate-pulse"
                }`}
              />
              <span className="text-[#E6EDF3]">
                {isHealthy ? "API ONLINE" : "CARREGANDO"}
              </span>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 border border-[#2B3545] bg-[#121824] px-2.5 py-1 text-[11px] font-medium text-[#E6EDF3] transition-colors hover:border-[#60A5FA] hover:text-[#60A5FA] disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${isRefreshing ? "animate-spin" : ""}`} />
              Atualizar
            </button>
          </div>
        </div>
      </div>

      {/* Cabeçalho principal */}
      <header className="border-b border-[#1F2735] bg-[#0F141F]">
        <div className="mx-auto max-w-[1320px] px-6 pt-5 pb-4">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
            <div>
              <p className="font-mono-num text-[11px] font-medium uppercase tracking-[0.12em] text-[#8B949E]">
                Ciência de Dados Preditiva · Segurança de Redes
              </p>
              <h1 className="font-serif-editorial mt-1 text-2xl font-semibold tracking-tight text-[#F3F6FA] sm:text-3xl">
                Detecção Preditiva de Intrusão em Redes (UNSW-NB15)
              </h1>
            </div>
            <div className="border-l-2 border-[#60A5FA] pl-3.5 text-xs text-[#9FB0C3]">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#8B949E]">
                Modelos Comparados
              </span>
              <span className="font-mono-num text-[#E6EDF3]">
                LightGBM · Floresta Aleatória · Regressão Logística
              </span>
            </div>
          </div>
        </div>

        {/* Navegação horizontal */}
        <nav className="sticky top-0 z-30 border-t border-[#1C2432] bg-[#0F141F]/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[1320px] overflow-x-auto px-6">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-xs font-medium transition-colors ${
                    active
                      ? "border-[#60A5FA] text-[#60A5FA]"
                      : "border-transparent text-[#8B949E] hover:border-[#2B3545] hover:text-[#E6EDF3]"
                  }`}
                >
                  <span
                    className={`font-mono-num text-[11px] ${
                      active ? "font-semibold text-[#60A5FA]" : "text-[#6B7280]"
                    }`}
                  >
                    {item.code}
                  </span>
                  <span className={active ? "font-semibold" : "font-medium"}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Conteúdo */}
      <main className="mx-auto max-w-[1320px] px-6 py-7">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#1F2735] pb-3">
          <div className="flex items-baseline gap-3">
            <span className="font-mono-num text-xs font-semibold text-[#60A5FA]">
              {currentNav.code}
            </span>
            <h2 className="font-serif-editorial text-xl font-semibold text-[#F3F6FA]">
              {currentNav.label}
            </h2>
          </div>
          <p className="text-xs text-[#8B949E]">{currentNav.description}</p>
        </div>

        {children}
      </main>

      <footer className="mt-10 border-t border-[#1F2735] bg-[#080B11]">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-6 py-4 text-[11px] text-[#8B949E]">
          <span>Aplicação Preditiva UNSW-NB15 — Python (FastAPI · Scikit-Learn · LightGBM) e React (Recharts)</span>
          <span className="font-mono-num">Treinado em unsw_train.csv e avaliado em unsw_test.csv</span>
        </div>
      </footer>
    </div>
  );
}
