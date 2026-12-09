import type { ReactNode } from "react";
import { BarChart3, Database, LayoutDashboard, RefreshCw, ShieldCheck } from "lucide-react";
import type { HealthResponse } from "../types/api";

export type NavTab = "overview" | "models" | "eda";

interface LayoutProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  health: HealthResponse | null;
  onRefresh: () => void;
  isRefreshing: boolean;
  children: ReactNode;
}

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}[] = [
  {
    id: "overview",
    label: "Resumo",
    subtitle: "Visão geral dos resultados e comparação direta entre SVM e KNN",
    icon: LayoutDashboard,
  },
  {
    id: "models",
    label: "KNN vs SVM",
    subtitle: "Desempenho detalhado, variáveis mais importantes e ajuste de sensibilidade",
    icon: BarChart3,
  },
  {
    id: "eda",
    label: "Explorar Dados",
    subtitle: "Características da base UNSW-NB15, protocolos, serviços e TTL",
    icon: Database,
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
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Cabeçalho amigável */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                Detecção de Intrusões em Redes
              </h1>
              <p className="text-xs text-slate-500">
                Base UNSW-NB15 · Modelos <span className="font-semibold text-blue-700">SVM</span> e{" "}
                <span className="font-semibold text-emerald-700">KNN</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                isHealthy
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                  : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isHealthy ? "bg-emerald-500" : "animate-pulse bg-amber-500"
                }`}
              />
              {isHealthy ? "Online" : "Carregando"}
            </span>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              Atualizar
            </button>
          </div>
        </div>

        {/* Navegação em abas simples */}
        <div className="border-t border-slate-100 bg-slate-50/70">
          <nav className="mx-auto flex max-w-6xl gap-1.5 overflow-x-auto px-5 py-2">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all ${
                    active
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Conteúdo principal */}
      <main className="mx-auto max-w-6xl px-5 py-7">
        <div className="mb-6">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {currentNav.label}
          </h2>
          <p className="mt-1 text-sm text-slate-500">{currentNav.subtitle}</p>
        </div>

        {children}
      </main>

      <footer className="mt-12 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-4 text-xs text-slate-500">
          <span>Análise Preditiva UNSW-NB15 — KNN e SVM (Python · Scikit-Learn · React)</span>
          <span>Treinado em unsw_train.csv · Avaliado em unsw_test.csv</span>
        </div>
      </footer>
    </div>
  );
}
