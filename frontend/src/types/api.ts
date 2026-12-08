export interface HealthResponse {
  status: string;
  is_training: boolean;
  models_loaded: string[];
  trained_at: string | null;
  champion_model_id: string | null;
}

export interface BinaryMetrics {
  accuracy: number;
  balanced_accuracy?: number;
  precision: number;
  recall: number;
  f1: number;
  roc_auc: number;
  pr_auc: number;
  mcc?: number;
  cohen_kappa?: number;
  brier_score?: number;
  log_loss?: number;
  ece?: number;
  ks_statistic?: number;
  ks_threshold?: number;
  fpr: number;
  specificity: number;
}

export interface ModelComparisonRow extends BinaryMetrics {
  model_id: string;
  model_name: string;
  train_seconds: number;
}

export interface DatasetSummary {
  total_records: number;
  train_records: number;
  test_records: number;
  feature_count: number;
  categorical_features: number;
  numeric_features: number;
  train_attack_count: number;
  train_normal_count: number;
  train_attack_pct: number;
  test_attack_count: number;
  test_normal_count: number;
  test_attack_pct: number;
  attack_categories_count: number;
  unique_protocols: number;
  unique_services: number;
  missing_values: number;
}

export interface AttackCatDistribution {
  category: string;
  train_count: number;
  test_count: number;
  train_pct: number;
  test_pct: number;
}

export interface CategoryTrafficStat {
  name: string;
  raw_name?: string;
  total: number;
  normal: number;
  attack: number;
  attack_rate: number;
}

export interface OverviewResponse {
  trained_at: string;
  total_pipeline_seconds: number;
  train_file: string;
  test_file: string;
  champion_model_id: string;
  champion_model_name: string;
  champion_metrics: BinaryMetrics;
  multiclass_summary: {
    model_name: string;
    accuracy: number;
    macro_f1: number;
    weighted_f1: number;
  };
  dataset_summary: DatasetSummary;
  model_comparison: ModelComparisonRow[];
  attack_cat_distribution: AttackCatDistribution[];
  top_services: CategoryTrafficStat[];
}

export interface CurvePoint {
  x: number;
  y: number;
}

export interface CalibrationBin {
  bin: string;
  mean_predicted: number;
  fraction_positive: number;
  perfect: number;
  count: number;
}

export interface ScoreDensityBin {
  score: number;
  range: string;
  normal_pct: number;
  attack_pct: number;
  cdf_normal: number;
  cdf_attack: number;
  ks_gap: number;
}

export interface ThresholdPoint {
  threshold: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  fpr: number;
  specificity: number;
  alert_rate: number;
}

export interface FeatureImportanceItem {
  feature: string;
  label: string;
  group: string;
  importance: number;
  raw_importance: number;
}

export interface BinaryModelReport {
  model_id: string;
  model_name: string;
  description: string;
  train_seconds: number;
  metrics: BinaryMetrics;
  confusion_matrix: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  };
  roc_curve: CurvePoint[];
  pr_curve: CurvePoint[];
  calibration_curve?: CalibrationBin[];
  score_distribution?: ScoreDensityBin[];
  threshold_analysis: ThresholdPoint[];
  feature_importances: FeatureImportanceItem[];
}

export interface SliceMetricRow {
  slice: string;
  count: number;
  attack_rate: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  roc_auc: number | null;
}

export interface MulticlassPerClass {
  category: string;
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface MulticlassReport {
  model_name: string;
  train_seconds: number;
  accuracy: number;
  macro_f1: number;
  weighted_f1: number;
  classes: string[];
  confusion_matrix: number[][];
  per_class: MulticlassPerClass[];
}

export interface FeatureMeta {
  label: string;
  group: string;
  description: string;
}

export interface ModelsMetricsResponse {
  schema_version?: string;
  trained_at: string;
  total_pipeline_seconds: number;
  hyperparameters: {
    random_state: number;
    lgbm_estimators: number;
    rf_estimators: number;
  };
  champion_model_id: string;
  train_file: string;
  test_file: string;
  binary_models: Record<string, BinaryModelReport>;
  multiclass_model: MulticlassReport;
  slice_analysis?: {
    by_protocol: SliceMetricRow[];
    by_service: SliceMetricRow[];
  };
  feature_defaults: Record<string, string | number>;
  feature_metadata: Record<string, FeatureMeta>;
}

export interface BucketDistribution {
  bucket?: string;
  value?: string;
  normal: number;
  attack: number;
  attack_rate: number;
}

export interface ScatterPoint {
  log_sbytes: number;
  log_dbytes: number;
  log_rate: number;
  sttl: number;
  dur: number;
  attack_cat: string;
}

export interface FeatureStatRow {
  feature: string;
  label: string;
  group: string;
  description: string;
  normal_mean: number;
  attack_mean: number;
  normal_median: number;
  attack_median: number;
  p95: number;
  effect_size: number;
}

export interface EdaResponse {
  dataset_summary: DatasetSummary;
  attack_cat_distribution: AttackCatDistribution[];
  top_protocols: CategoryTrafficStat[];
  services: CategoryTrafficStat[];
  states: CategoryTrafficStat[];
  sttl_distribution: BucketDistribution[];
  ct_state_ttl_distribution: BucketDistribution[];
  scatter_normal: ScatterPoint[];
  scatter_attack: ScatterPoint[];
  feature_stats: FeatureStatRow[];
  categorical_options: {
    proto: string[];
    service: string[];
    state: string[];
  };
}

export interface FlowSample {
  sample_id: string;
  name: string;
  true_label: number;
  true_attack_cat: string;
  source_row_id: number;
  features: Record<string, string | number>;
}

export interface SamplesResponse {
  samples: FlowSample[];
  feature_defaults: Record<string, string | number>;
  feature_metadata: Record<string, FeatureMeta>;
  categorical_options: {
    proto: string[];
    service: string[];
    state: string[];
  };
}

export interface FeatureContribution {
  feature: string;
  label: string;
  value: string | number;
  contribution: number;
  direction: "risco" | "normal";
}

export interface PredictionResponse {
  model_id: string;
  model_name: string;
  threshold: number;
  predicted_label: number;
  verdict: string;
  risk_level: string;
  attack_probability: number;
  normal_probability: number;
  predicted_attack_cat: string;
  attack_cat_probabilities: { category: string; probability: number }[];
  feature_contributions: FeatureContribution[];
  base_value: number;
  model_consensus: {
    model_id: string;
    model_name: string;
    attack_probability: number;
    predicted_label: number;
    verdict: string;
  }[];
  normalized_features: Record<string, string | number>;
}

export interface BatchRecord {
  row_index: number;
  proto: string;
  service: string;
  state: string;
  sttl: number;
  sbytes: number;
  dbytes: number;
  rate: number;
  attack_probability: number;
  predicted_label: number;
  verdict: string;
  risk_level: string;
  predicted_attack_cat: string;
  true_label?: number | null;
  true_attack_cat?: string;
}

export interface BatchScoringResponse {
  source_name: string;
  model_id: string;
  model_name: string;
  threshold: number;
  summary: {
    total_flows: number;
    attack_count: number;
    normal_count: number;
    attack_rate_pct: number;
    mean_probability: number;
    critical_alerts: number;
    high_alerts: number;
  };
  ground_truth_metrics: {
    accuracy: number;
    precision: number;
    recall: number;
    f1: number;
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  } | null;
  score_histogram: {
    range: string;
    count: number;
    is_threat_zone: boolean;
  }[];
  category_breakdown: {
    category: string;
    count: number;
    pct: number;
  }[];
  records: BatchRecord[];
  preview_truncated: boolean;
}
