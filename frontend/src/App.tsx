import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Layout, type NavTab } from "./components/Layout";
import { EdaPage } from "./pages/EdaPage";
import { ModelLabPage } from "./pages/ModelLabPage";
import { OverviewPage } from "./pages/OverviewPage";
import { api } from "./services/api";
import type {
  EdaResponse,
  HealthResponse,
  ModelsMetricsResponse,
  OverviewResponse,
} from "./types/api";

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [eda, setEda] = useState<EdaResponse | null>(null);
  const [metrics, setMetrics] = useState<ModelsMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, ov, ed, mt] = await Promise.all([
        api.getHealth(),
        api.getOverview(),
        api.getEda(),
        api.getModelMetrics(),
      ]);
      setHealth(h);
      setOverview(ov);
      setEda(ed);
      setMetrics(mt);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível conectar à API. Verifique se o backend está em execução."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <Layout
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      health={health}
      onRefresh={() => void loadAll()}
      isRefreshing={loading}
    >
      {loading && !overview && (
        <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-slate-500">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <p className="text-base font-semibold text-slate-800">
            Preparando análise dos modelos KNN e SVM...
          </p>
          <p className="max-w-md text-center text-sm text-slate-500">
            Carregando métricas, importância das variáveis e estatísticas da base UNSW-NB15.
          </p>
        </div>
      )}

      {error && (
        <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900">
            Não foi possível carregar os dados
          </h3>
          <p className="mt-1.5 text-sm text-slate-500">{error}</p>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="mt-5 rounded-xl bg-blue-600 px-5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {!error && overview && eda && metrics && (
        <>
          {activeTab === "overview" && (
            <OverviewPage
              data={overview}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}
          {activeTab === "models" && <ModelLabPage data={metrics} />}
          {activeTab === "eda" && <EdaPage data={eda} />}
        </>
      )}
    </Layout>
  );
}
