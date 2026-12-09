export interface HealthResponse {
  status: string;
  models_loaded: string[];
  trained_at: string | null;
  champion_model_id: string | null;
}

export interface BinaryMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  roc_auc: number;
  fpr: number;
  specificity: number;
}

export interface ModelComparisonRow extends BinaryMetrics {
  model_id: string;
  model_name: string;
  short_name: string;
  train_seconds: number;
}

export interface DatasetSummary {
  total_records: number;
  train_records: number;
  test_records: number;
  feature_count: number;
  categorical_features: number;
  numeric_features: number;
  train_attack_pct: number;
  test_attack_pct: number;
  attack_categories_count: number;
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
  total: number;
  normal: number;
  attack: number;
  attack_rate: number;
}

export interface ConsensusFeatureItem {
  feature: string;
  label: string;
  group: string;
  description: string;
  svm_importance_pct: number;
  knn_importance_pct: number;
  svm_auc_drop: number;
  knn_auc_drop: number;
  avg_importance_pct: number;
  effect_size: number | null;
}

export interface ImportanceMethodology {
  method_name: string;
  sample_size: number;
  n_repeats: number;
  summary: string;
  steps: {
    step: number;
    title: string;
    description: string;
  }[];
  consensus_top_features: ConsensusFeatureItem[];
}

export interface OverviewResponse {
  trained_at: string;
  total_pipeline_seconds: number;
  train_file: string;
  test_file: string;
  champion_model_id: string;
  champion_model_name: string;
  champion_metrics: BinaryMetrics;
  dataset_summary: DatasetSummary;
  model_comparison: ModelComparisonRow[];
  attack_cat_distribution: AttackCatDistribution[];
  top_features_consensus: ConsensusFeatureItem[];
}

export interface CurvePoint {
  x: number;
  y: number;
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
}

export interface FeatureImportanceItem {
  feature: string;
  label: string;
  group: string;
  description: string;
  importance: number;
  auc_drop: number;
}

export interface BinaryModelReport {
  model_id: string;
  model_name: string;
  short_name: string;
  description: string;
  how_it_works: string;
  train_seconds: number;
  metrics: BinaryMetrics;
  confusion_matrix: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  };
  roc_curve: CurvePoint[];
  threshold_analysis: ThresholdPoint[];
  feature_importances: FeatureImportanceItem[];
}

export interface ModelsMetricsResponse {
  schema_version?: string;
  trained_at: string;
  total_pipeline_seconds: number;
  champion_model_id: string;
  train_file: string;
  test_file: string;
  binary_models: Record<string, BinaryModelReport>;
  importance_methodology: ImportanceMethodology;
}

export interface BucketDistribution {
  bucket: string;
  normal: number;
  attack: number;
  attack_rate: number;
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
  effect_size: number;
}

export interface EdaResponse {
  dataset_summary: DatasetSummary;
  attack_cat_distribution: AttackCatDistribution[];
  top_protocols: CategoryTrafficStat[];
  services: CategoryTrafficStat[];
  sttl_distribution: BucketDistribution[];
  feature_stats: FeatureStatRow[];
}
