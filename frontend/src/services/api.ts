import type {
  BatchScoringResponse,
  EdaResponse,
  HealthResponse,
  ModelsMetricsResponse,
  OverviewResponse,
  PredictionResponse,
  SamplesResponse,
} from "../types/api";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) {
    let detail = `Erro HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) {
        detail = typeof errBody.detail === "string" ? errBody.detail : JSON.stringify(errBody.detail);
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<HealthResponse>("/health"),
  getOverview: () => request<OverviewResponse>("/overview"),
  getEda: () => request<EdaResponse>("/eda"),
  getModelMetrics: () => request<ModelsMetricsResponse>("/models/metrics"),
  getSamples: () => request<SamplesResponse>("/samples"),

  predictSingle: (payload: {
    model_id: string;
    threshold: number;
    features: Record<string, string | number>;
  }) =>
    request<PredictionResponse>("/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  predictBatchSample: (payload: {
    size: number;
    model_id: string;
    threshold: number;
    seed?: number;
  }) =>
    request<BatchScoringResponse>("/predict/batch-sample", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  predictBatchUpload: (file: File, modelId: string, threshold: number) => {
    const form = new FormData();
    form.append("file", file);
    form.append("model_id", modelId);
    form.append("threshold", String(threshold));
    return request<BatchScoringResponse>("/predict/batch", {
      method: "POST",
      body: form,
    });
  },

  retrainModels: (payload: {
    random_state: number;
    lgbm_estimators: number;
    rf_estimators: number;
  }) =>
    request<{
      status: string;
      trained_at: string;
      total_pipeline_seconds: number;
      champion_model_id: string;
    }>("/models/retrain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};
