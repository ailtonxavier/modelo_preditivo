import io
import logging
import math
import threading
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from app.config import (
    ALL_FEATURES,
    CATEGORICAL_FEATURES,
    FEATURE_METADATA,
    NUMERIC_FEATURES,
    TEST_CSV,
)
from app.ml.pipeline import load_dataset, load_or_train_artifacts, train_and_save_artifacts

logger = logging.getLogger("unsw.predictor")

MODEL_DISPLAY_NAMES = {
    "lightgbm": "LightGBM Gradient Boosting",
    "random_forest": "Random Forest Ensemble",
    "logistic_regression": "Logistic Regression (Baseline)",
}


def _safe_float(val: Any, digits: int = 6) -> float:
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return 0.0
        return round(f, digits)
    except Exception:
        return 0.0


def _risk_level(prob: float) -> str:
    if prob >= 0.80:
        return "Critico"
    if prob >= 0.50:
        return "Alto"
    if prob >= 0.25:
        return "Moderado"
    return "Baixo"


class PredictiveEngine:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.bundle: Optional[Dict[str, Any]] = None
        self.metrics_report: Optional[Dict[str, Any]] = None
        self.eda_report: Optional[Dict[str, Any]] = None
        self.samples: Optional[List[Dict[str, Any]]] = None
        self._test_df_cache: Optional[pd.DataFrame] = None
        self.is_training: bool = False

    def initialize(self) -> None:
        with self._lock:
            loaded = load_or_train_artifacts()
            self.bundle = loaded["bundle"]
            self.metrics_report = loaded["metrics_report"]
            self.eda_report = loaded["eda_report"]
            self.samples = loaded["samples"]

    def retrain(self, random_state: int = 42, lgbm_estimators: int = 250, rf_estimators: int = 140) -> Dict[str, Any]:
        with self._lock:
            self.is_training = True
            try:
                loaded = train_and_save_artifacts(
                    random_state=random_state,
                    lgbm_estimators=lgbm_estimators,
                    rf_estimators=rf_estimators,
                )
                self.bundle = loaded["bundle"]
                self.metrics_report = loaded["metrics_report"]
                self.eda_report = loaded["eda_report"]
                self.samples = loaded["samples"]
                return self.metrics_report
            finally:
                self.is_training = False

    def _get_test_df(self) -> pd.DataFrame:
        if self._test_df_cache is None:
            self._test_df_cache = load_dataset(TEST_CSV)
        return self._test_df_cache

    def _normalize_single_features(self, raw_features: Dict[str, Any]) -> Dict[str, Any]:
        assert self.bundle is not None
        defaults = self.bundle["feature_defaults"]
        normalized: Dict[str, Any] = {}
        for col in CATEGORICAL_FEATURES:
            val = raw_features.get(col, defaults[col])
            normalized[col] = str(val).strip() if val is not None and str(val).strip() != "" else str(defaults[col])
        for col in NUMERIC_FEATURES:
            val = raw_features.get(col, defaults[col])
            try:
                fval = float(val)
                if math.isnan(fval) or math.isinf(fval):
                    fval = float(defaults[col])
            except Exception:
                fval = float(defaults[col])
            normalized[col] = fval
        return normalized

    def _prepare_frames(self, df: pd.DataFrame) -> tuple[pd.DataFrame, np.ndarray]:
        assert self.bundle is not None
        defaults = self.bundle["feature_defaults"]
        ordinal_encoder = self.bundle["ordinal_encoder"]

        raw_df = pd.DataFrame(index=df.index)
        for col in CATEGORICAL_FEATURES:
            if col in df.columns:
                raw_df[col] = df[col].fillna(defaults[col]).astype(str).str.strip()
            else:
                raw_df[col] = str(defaults[col])
        for col in NUMERIC_FEATURES:
            if col in df.columns:
                raw_df[col] = pd.to_numeric(df[col], errors="coerce").fillna(float(defaults[col])).astype(np.float64)
            else:
                raw_df[col] = float(defaults[col])

        tree_df = raw_df.copy()
        tree_df[CATEGORICAL_FEATURES] = ordinal_encoder.transform(raw_df[CATEGORICAL_FEATURES])
        tree_np = tree_df[ALL_FEATURES].to_numpy(dtype=np.float64)
        return raw_df[ALL_FEATURES], tree_np

    def predict_single(
        self,
        raw_features: Dict[str, Any],
        model_id: str = "lightgbm",
        threshold: float = 0.5,
    ) -> Dict[str, Any]:
        with self._lock:
            assert self.bundle is not None
            if model_id not in self.bundle["binary_models"]:
                model_id = "lightgbm"

            normalized = self._normalize_single_features(raw_features)
            input_df = pd.DataFrame([normalized])
            raw_df, tree_np = self._prepare_frames(input_df)

            # Consensus across all 3 binary models
            consensus = []
            selected_prob = 0.0
            for m_id, m_obj in self.bundle["binary_models"].items():
                if m_id == "logistic_regression":
                    prob = float(m_obj.predict_proba(raw_df)[0, 1])
                else:
                    prob = float(m_obj.predict_proba(tree_np)[0, 1])
                pred_lbl = 1 if prob >= threshold else 0
                consensus.append(
                    {
                        "model_id": m_id,
                        "model_name": MODEL_DISPLAY_NAMES.get(m_id, m_id),
                        "attack_probability": _safe_float(prob, 4),
                        "predicted_label": pred_lbl,
                        "verdict": "Ameaca Detectada" if pred_lbl == 1 else "Trafego Normal",
                    }
                )
                if m_id == model_id:
                    selected_prob = prob

            predicted_label = 1 if selected_prob >= threshold else 0

            # Multiclass prediction
            multi_model = self.bundle["multiclass_model"]
            class_names: List[str] = self.bundle["class_names"]
            multi_probs = multi_model.predict_proba(tree_np)[0]
            cat_probs = [
                {"category": cname, "probability": _safe_float(p, 4)}
                for cname, p in zip(class_names, multi_probs)
            ]
            cat_probs.sort(key=lambda x: x["probability"], reverse=True)
            predicted_cat = cat_probs[0]["category"] if predicted_label == 1 else (
                "Normal" if cat_probs[0]["category"] == "Normal" else cat_probs[0]["category"]
            )

            # Local SHAP explainability via LightGBM pred_contrib
            lgbm_bin = self.bundle["binary_models"]["lightgbm"]
            contribs_raw = lgbm_bin.booster_.predict(tree_np, pred_contrib=True)[0]
            base_val = _safe_float(contribs_raw[-1], 4)
            feat_contribs = []
            for idx, feat in enumerate(ALL_FEATURES):
                c_val = float(contribs_raw[idx])
                meta = FEATURE_METADATA.get(feat, {})
                feat_contribs.append(
                    {
                        "feature": feat,
                        "label": meta.get("label", feat),
                        "value": normalized[feat],
                        "contribution": _safe_float(c_val, 4),
                        "direction": "risco" if c_val >= 0 else "normal",
                    }
                )
            feat_contribs.sort(key=lambda x: abs(x["contribution"]), reverse=True)

            return {
                "model_id": model_id,
                "model_name": MODEL_DISPLAY_NAMES.get(model_id, model_id),
                "threshold": threshold,
                "predicted_label": predicted_label,
                "verdict": "Ameaca Detectada" if predicted_label == 1 else "Trafego Normal",
                "risk_level": _risk_level(selected_prob),
                "attack_probability": _safe_float(selected_prob, 4),
                "normal_probability": _safe_float(1.0 - selected_prob, 4),
                "predicted_attack_cat": predicted_cat,
                "attack_cat_probabilities": cat_probs,
                "feature_contributions": feat_contribs[:12],
                "base_value": base_val,
                "model_consensus": consensus,
                "normalized_features": normalized,
            }

    def predict_batch_dataframe(
        self,
        df: pd.DataFrame,
        model_id: str = "lightgbm",
        threshold: float = 0.5,
        source_name: str = "uploaded.csv",
    ) -> Dict[str, Any]:
        with self._lock:
            assert self.bundle is not None
            if model_id not in self.bundle["binary_models"]:
                model_id = "lightgbm"

            df = df.copy()
            df.columns = [c.strip().lstrip("\ufeff") for c in df.columns]
            if len(df) == 0:
                raise ValueError("O arquivo CSV nao contem registros para inferencia.")
            if len(df) > 25000:
                df = df.head(25000)

            raw_df, tree_np = self._prepare_frames(df)
            model_obj = self.bundle["binary_models"][model_id]
            if model_id == "logistic_regression":
                probs = model_obj.predict_proba(raw_df)[:, 1]
            else:
                probs = model_obj.predict_proba(tree_np)[:, 1]

            preds = (probs >= threshold).astype(int)

            multi_model = self.bundle["multiclass_model"]
            class_names: List[str] = self.bundle["class_names"]
            multi_pred_idx = multi_model.predict(tree_np)
            multi_cats = [class_names[int(i)] for i in multi_pred_idx]

            total = len(df)
            attack_count = int(preds.sum())
            normal_count = total - attack_count
            critical_count = int((probs >= 0.80).sum())
            high_count = int(((probs >= 0.50) & (probs < 0.80)).sum())

            # Probability histogram (10 bins)
            hist_counts, bin_edges = np.histogram(probs, bins=np.linspace(0.0, 1.0, 11))
            score_histogram = []
            for i in range(len(hist_counts)):
                lo = int(round(bin_edges[i] * 100))
                hi = int(round(bin_edges[i + 1] * 100))
                score_histogram.append(
                    {
                        "range": f"{lo}-{hi}%",
                        "count": int(hist_counts[i]),
                        "is_threat_zone": bool(bin_edges[i + 1] > threshold),
                    }
                )

            # Predicted category breakdown
            cat_series = pd.Series(multi_cats).value_counts()
            category_breakdown = [
                {
                    "category": str(cat),
                    "count": int(cnt),
                    "pct": _safe_float(100.0 * cnt / total, 2),
                }
                for cat, cnt in cat_series.items()
            ]

            # Optional ground-truth evaluation if label exists in CSV
            ground_truth_metrics = None
            has_label = "label" in df.columns
            if has_label:
                y_true = pd.to_numeric(df["label"], errors="coerce")
                if y_true.notna().all():
                    y_true_arr = y_true.astype(int).to_numpy()
                    tp = int(((y_true_arr == 1) & (preds == 1)).sum())
                    fp = int(((y_true_arr == 0) & (preds == 1)).sum())
                    tn = int(((y_true_arr == 0) & (preds == 0)).sum())
                    fn = int(((y_true_arr == 1) & (preds == 0)).sum())
                    prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
                    rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
                    f1 = 2 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0
                    ground_truth_metrics = {
                        "accuracy": _safe_float((tp + tn) / total, 4),
                        "precision": _safe_float(prec, 4),
                        "recall": _safe_float(rec, 4),
                        "f1": _safe_float(f1, 4),
                        "tp": tp,
                        "fp": fp,
                        "tn": tn,
                        "fn": fn,
                    }

            # Detailed preview rows (up to 250)
            preview_limit = min(total, 250)
            records = []
            for idx in range(preview_limit):
                p = float(probs[idx])
                pr = int(preds[idx])
                rec_item: Dict[str, Any] = {
                    "row_index": int(df.iloc[idx]["id"]) if "id" in df.columns else idx + 1,
                    "proto": str(raw_df.iloc[idx]["proto"]),
                    "service": str(raw_df.iloc[idx]["service"]),
                    "state": str(raw_df.iloc[idx]["state"]),
                    "sttl": int(round(float(raw_df.iloc[idx]["sttl"]))),
                    "sbytes": int(round(float(raw_df.iloc[idx]["sbytes"]))),
                    "dbytes": int(round(float(raw_df.iloc[idx]["dbytes"]))),
                    "rate": _safe_float(raw_df.iloc[idx]["rate"], 2),
                    "attack_probability": _safe_float(p, 4),
                    "predicted_label": pr,
                    "verdict": "Ameaca" if pr == 1 else "Normal",
                    "risk_level": _risk_level(p),
                    "predicted_attack_cat": multi_cats[idx],
                }
                if has_label:
                    try:
                        rec_item["true_label"] = int(df.iloc[idx]["label"])
                    except Exception:
                        rec_item["true_label"] = None
                if "attack_cat" in df.columns:
                    rec_item["true_attack_cat"] = str(df.iloc[idx]["attack_cat"])
                records.append(rec_item)

            return {
                "source_name": source_name,
                "model_id": model_id,
                "model_name": MODEL_DISPLAY_NAMES.get(model_id, model_id),
                "threshold": threshold,
                "summary": {
                    "total_flows": total,
                    "attack_count": attack_count,
                    "normal_count": normal_count,
                    "attack_rate_pct": _safe_float(100.0 * attack_count / total, 2),
                    "mean_probability": _safe_float(float(np.mean(probs)), 4),
                    "critical_alerts": critical_count,
                    "high_alerts": high_count,
                },
                "ground_truth_metrics": ground_truth_metrics,
                "score_histogram": score_histogram,
                "category_breakdown": category_breakdown,
                "records": records,
                "preview_truncated": total > preview_limit,
            }

    def predict_batch_csv_bytes(
        self,
        content: bytes,
        filename: str,
        model_id: str = "lightgbm",
        threshold: float = 0.5,
    ) -> Dict[str, Any]:
        df = pd.read_csv(io.BytesIO(content), encoding="utf-8-sig", low_memory=False)
        return self.predict_batch_dataframe(
            df=df,
            model_id=model_id,
            threshold=threshold,
            source_name=filename,
        )

    def predict_batch_test_sample(
        self,
        size: int = 500,
        model_id: str = "lightgbm",
        threshold: float = 0.5,
        seed: Optional[int] = None,
    ) -> Dict[str, Any]:
        test_df = self._get_test_df()
        sample_size = min(size, len(test_df))
        sampled = test_df.sample(n=sample_size, random_state=seed)
        return self.predict_batch_dataframe(
            df=sampled,
            model_id=model_id,
            threshold=threshold,
            source_name=f"unsw_test.csv (amostra de {sample_size} fluxos)",
        )


engine = PredictiveEngine()
