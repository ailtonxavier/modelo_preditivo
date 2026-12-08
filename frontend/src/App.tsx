import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Layout, type NavTab } from "./components/Layout";
import { BatchScoringPage } from "./pages/BatchScoringPage";
import { EdaPage } from "./pages/EdaPage";
import { ModelLabPage } from "./pages/ModelLabPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SimulatorPage } from "./pages/SimulatorPage";
import { api } from "./services/api";
import type {
  EdaResponse,
  HealthResponse,
  ModelsMetricsResponse,
  OverviewResponse,
  SamplesResponse,
} from "./types/api";

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [eda, setEda] = useState<EdaResponse | null>(null);
  const [metrics, setMetrics] = useState<ModelsMetricsResponse | null>(null);
  const [samples, setSamples] = useState<SamplesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, ov, ed, mt, sm] = await Promise.all([
        api.getHealth(),
        api.getOverview(),
        api.getEda(),
        api.getModelMetrics(),
        api.getSamples(),
      ]);
      setHealth(h);
      setOverview(ov);
      setEda(ed);
      setMetrics(mt);
      setSamples(sm);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível estabelecer conexão com a API preditiva. Verifique se o serviço backend está ativo."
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
        <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-[#9FB0C3]">
          <Loader2 className="h-7 w-7 animate-spin text-[#60A5FA]" />
          <p className="font-serif-editorial text-base font-medium text-[#F3F6FA]">
            Carregando artefatos estatísticos e modelos preditivos...
          </p>
          <p className="text-xs text-[#8B949E]">
            Aguardando inicialização do pipeline LightGBM, Random Forest e Logistic Regression sobre UNSW-NB15.
          </p>
        </div>
      )}

      {error && (
        <div className="mx-auto max-w-xl border border-[#F87171]/40 bg-[#111622] p-6 text-center">
          <AlertCircle className="mx-auto h-7 w-7 text-[#F87171]" />
          <h3 className="font-serif-editorial mt-3 text-base font-semibold text-[#F3F6FA]">
            Falha na comunicação com o motor preditivo
          </h3>
          <p className="mt-1.5 text-xs text-[#9FB0C3]">{error}</p>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="mt-4 border border-[#3B82F6] bg-[#1D4ED8] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#2563EB]"
          >
            Tentar Novamente
          </button>
        </div>
      )}

      {!error && overview && eda && metrics && samples && (
        <>
          {activeTab === "overview" && (
            <OverviewPage
              data={overview}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}
          {activeTab === "models" && (
            <ModelLabPage data={metrics} onRetrained={loadAll} />
          )}
          {activeTab === "eda" && <EdaPage data={eda} />}
          {activeTab === "simulator" && <SimulatorPage samplesData={samples} />}
          {activeTab === "batch" && <BatchScoringPage />}
        </>
      )}
    </Layout>
  );
}
